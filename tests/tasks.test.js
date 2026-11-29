'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { loadApp, wire } = require('./harness/load');

const rid = () => crypto.randomUUID();
const plain = (v) => JSON.parse(JSON.stringify(v));

function ready(opts) {
  const ctx = loadApp(opts);
  const r = wire(ctx.app.provisionWorkspace(wire({ displayName: 'Aisyah' }), rid()));
  assert.equal(r.ok, true, JSON.stringify(r.error));
  return Object.assign(ctx, { boot: r.data, cat: (n) => r.data.categories.find((c) => c.name === n).id });
}
const MEETING = (cat) => ({ title: 'Monthly department meeting', itemType: 'event', categoryId: cat, horizon: 'daily',
  startDate: '2027-01-15', startTime: '09:00', endTime: '11:00', venue: 'Meeting Room A', meetingUrl: 'https://meet.google.com/abc-defg-hij',
  priority: 'high', notes: '70 disiplin and KPI merge' });

/* ---------- validation (pure) ---------- */
test('validateTaskInput_: L acceptance — dated event with time & venue', () => {
  const { app } = loadApp();
  const r = plain(app.validateTaskInput_(wire(MEETING('c1')), ['c1']));
  assert.equal(r.start_date, '2027-01-15'); assert.equal(r.due_date, '2027-01-15');
  assert.equal(r.start_time, '09:00'); assert.equal(r.end_time, '11:00'); assert.equal(r.venue, 'Meeting Room A');
  assert.equal(r.item_type, 'event'); assert.equal(r.all_day, false);
});

test('validateTaskInput_: rules for times, all-day, unscheduled, multi-day, minutes', () => {
  const { app } = loadApp();
  const v = (x) => plain(app.validateTaskInput_(wire(Object.assign({ title: 'T', startDate: '2027-01-04' }, x)), ['c1']));
  const bad = (x, re) => assert.throws(() => v(x), (e) => e.code === 'VALIDATION' && (!re || re.test(e.message)), JSON.stringify(x));
  bad({ startTime: '10:00', endTime: '09:00' }, /after start/);
  bad({ startTime: '10:00', endTime: '10:00' });
  bad({ endTime: '10:00' }, /start time/);
  bad({ endDate: '2027-01-03' }, /before/);
  bad({ startDate: '2027-02-29' }, /valid date/);
  bad({ startDate: '' }, /No date yet/);
  bad({ title: '   ' });
  bad({ meetingUrl: 'javascript:alert(1)' }, /https/);
  bad({ categoryId: 'someone-elses-category' });
  bad({ itemType: 'goal' });
  bad({ estimatedMinutes: -5 });
  bad({ spreadsheetId: 'x' });
  const overnight = v({ endDate: '2027-01-05', startTime: '22:00', endTime: '06:00' });
  assert.equal(overnight.due_date, '2027-01-05');
  const allDay = v({ allDay: true, startTime: '09:00', endTime: '10:00' });
  assert.equal(allDay.start_time, ''); assert.equal(allDay.end_time, '');
  const und = v({ unscheduled: true, startTime: '09:00' });
  assert.equal(und.start_date, ''); assert.equal(und.due_date, ''); assert.equal(und.start_time, '');
  assert.equal(v({ startDate: '2028-02-29' }).start_date, '2028-02-29');
  assert.equal(v({}).actual_minutes, null, 'blank minutes stay unknown, not zero');
  assert.equal(v({ actualMinutes: 0 }).actual_minutes, 0, 'explicit zero kept');
});

test('weekRange_/rangeFor_: Monday-start weeks across month/year/leap boundaries', () => {
  const { app } = loadApp();
  assert.deepEqual(plain(app.weekRange_('2027-01-04')), { from: '2027-01-04', to: '2027-01-10' }); // Monday
  assert.deepEqual(plain(app.weekRange_('2027-01-10')), { from: '2027-01-04', to: '2027-01-10' }); // Sunday
  assert.deepEqual(plain(app.weekRange_('2027-01-01')), { from: '2026-12-28', to: '2027-01-03' });
  assert.deepEqual(plain(app.rangeFor_('month', '2027-02-14')), { from: '2027-02-01', to: '2027-02-28' });
  assert.deepEqual(plain(app.rangeFor_('month', '2028-02-14')), { from: '2028-02-01', to: '2028-02-29' });
  assert.deepEqual(plain(app.rangeFor_('year', '2027-06-30')), { from: '2027-01-01', to: '2027-12-31' });
});

/* ---------- endpoints ---------- */
test('save then reload: persisted values match exactly (L acceptance)', () => {
  const { app, cat } = ready();
  const res = wire(app.saveTask(wire(MEETING(cat('Work'))), rid()));
  assert.equal(res.ok, true, JSON.stringify(res.error));
  const t = res.data.task;
  assert.equal(t.version, 1);
  const again = wire(app.getTask(t.id)).data;
  for (const k of ['title', 'startDate', 'startTime', 'endTime', 'venue', 'meetingUrl', 'notes', 'priority', 'itemType', 'categoryId']) {
    assert.equal(again[k], MEETING(cat('Work'))[k], k);
  }
  const list = wire(app.listTasks({ view: 'month', date: '2027-01-01' })).data;
  assert.equal(list.items.length, 1);
  assert.equal(list.from, '2027-01-01'); assert.equal(list.to, '2027-01-31');
});

test('duplicate save request creates ONE record (idempotent retry)', () => {
  const { app, cat } = ready();
  const id = rid();
  const a = wire(app.saveTask(wire(MEETING(cat('Work'))), id));
  const b = wire(app.saveTask(wire(MEETING(cat('Work'))), id));
  assert.equal(a.data.task.id, b.data.task.id);
  assert.equal(wire(app.listTasks({ view: 'year', date: '2027-01-01' })).data.items.length, 1);
});

test('interrupted create (stale pending journal) is recovered without a duplicate', () => {
  const { app, world, cat } = ready();
  const id = rid();
  const first = wire(app.saveTask(wire(MEETING(cat('Work'))), id));
  // Simulate a crash after the task row was written but before the journal committed.
  const ss = app.SpreadsheetApp.openById(world.userProps['alice@example.com'].LP_SPREADSHEET_ID);
  const ops = app.openTable_(ss, 'Operations');
  const row = app.readAll_(ops).find((r) => r.request_id === id);
  app.updateRecordCells_(ops, row._row, { state: 'pending', updated_at: new Date(Date.now() - 5 * 60000).toISOString() });
  const retry = wire(app.saveTask(wire(MEETING(cat('Work'))), id));
  assert.equal(retry.ok, true, JSON.stringify(retry.error));
  assert.equal(retry.data.task.id, first.data.task.id);
  assert.equal(wire(app.listTasks({ view: 'year', date: '2027-01-01' })).data.items.length, 1);
  // A fresh (non-stale) pending entry still reports BUSY.
  app.updateRecordCells_(ops, row._row, { state: 'pending', updated_at: new Date().toISOString() });
  assert.equal(wire(app.saveTask(wire(MEETING(cat('Work'))), id)).error.code, 'BUSY');
});

test('edit with version; stale version returns CONFLICT; history logged', () => {
  const { app, world, cat } = ready();
  const t = wire(app.saveTask(wire(MEETING(cat('Work'))), rid())).data.task;
  const edited = wire(app.saveTask(wire(Object.assign(MEETING(cat('Work')), { venue: 'Bilik Mesyuarat 2' })), rid(), t.id, 1));
  assert.equal(edited.ok, true, JSON.stringify(edited.error));
  assert.equal(edited.data.task.venue, 'Bilik Mesyuarat 2');
  assert.equal(edited.data.task.version, 2);
  const stale = wire(app.saveTask(wire(Object.assign(MEETING(cat('Work')), { venue: 'X' })), rid(), t.id, 1));
  assert.equal(stale.error.code, 'CONFLICT');
  const ss = app.SpreadsheetApp.openById(world.userProps['alice@example.com'].LP_SPREADSHEET_ID);
  const log = plain(app.readAll_(app.openTable_(ss, 'ActivityLog'))).filter((r) => r.task_id === t.id);
  assert.deepEqual(log.map((r) => r.action), ['create', 'update']);
  assert.deepEqual(JSON.parse(log[1].old_values_json), { venue: 'Meeting Room A' });
  assert.deepEqual(JSON.parse(log[1].new_values_json), { venue: 'Bilik Mesyuarat 2' });
});

test('complete with actual minutes, undo, cancel; summary counts follow', () => {
  const { app } = ready();
  const today = wire(app.getBootstrap()).data.today;
  let t = wire(app.saveTask(wire({ title: 'Write report', startDate: today }), rid())).data;
  assert.equal(t.summary.dueToday, 1);
  let r = wire(app.setTaskStatus(t.task.id, 'completed', wire({ actualMinutes: 45, completionNotes: 'Sent to boss' }), 1, rid()));
  assert.equal(r.ok, true, JSON.stringify(r.error));
  assert.equal(r.data.task.status, 'completed');
  assert.equal(r.data.task.actualMinutes, 45);
  assert.ok(r.data.task.completedAt);
  assert.equal(r.data.summary.completedToday, 1);
  r = wire(app.setTaskStatus(t.task.id, 'pending', null, 2, rid()));
  assert.equal(r.data.task.status, 'pending');
  assert.equal(r.data.task.completedAt, '');
  assert.equal(r.data.summary.completedToday, 0);
  r = wire(app.setTaskStatus(t.task.id, 'cancelled', null, 3, rid()));
  assert.equal(r.data.summary.dueToday, 0, 'cancelled excluded');
  assert.equal(wire(app.setTaskStatus(t.task.id, 'done', null, 4, rid())).error.code, 'VALIDATION');
});

test('reschedule/carry forward moves the SAME task (no duplicate) and keeps times', () => {
  const { app, cat } = ready();
  const t = wire(app.saveTask(wire(MEETING(cat('Work'))), rid())).data.task;
  const r = wire(app.rescheduleTask(t.id, wire({ startDate: '2027-01-22' }), 1, rid()));
  assert.equal(r.ok, true, JSON.stringify(r.error));
  assert.equal(r.data.task.id, t.id);
  assert.equal(r.data.task.startDate, '2027-01-22');
  assert.equal(r.data.task.startTime, '09:00');
  assert.equal(wire(app.listTasks({ view: 'year', date: '2027-01-01' })).data.items.length, 1);
  assert.equal(wire(app.rescheduleTask(t.id, wire({ startDate: '2027-13-01' }), 2, rid())).error.code, 'VALIDATION');
});

test('archive hides from lists but keeps history; restore brings it back', () => {
  const { app, cat } = ready();
  const t = wire(app.saveTask(wire(MEETING(cat('Work'))), rid())).data.task;
  const a = wire(app.archiveTask(t.id, 1, rid()));
  assert.equal(a.data.task.archived, true);
  assert.equal(wire(app.listTasks({ view: 'year', date: '2027-01-01' })).data.items.length, 0);
  assert.equal(wire(app.listTasks({ view: 'year', date: '2027-01-01', includeArchived: true })).data.items.length, 1);
  assert.equal(wire(app.saveTask(wire(MEETING(cat('Work'))), rid(), t.id, 2)).error.code, 'VALIDATION', 'must restore before edit');
  const r = wire(app.restoreTask(t.id, 2, rid()));
  assert.equal(r.data.task.archived, false);
  assert.equal(wire(app.listTasks({ view: 'year', date: '2027-01-01' })).data.items.length, 1);
});

test('lists: multi-day overlap, Monday weeks, overdue and unscheduled backlog', () => {
  const { app } = ready();
  const save = (x) => wire(app.saveTask(wire(Object.assign({ title: 'T' }, x)), rid())).data.task;
  save({ title: 'Penang trip', itemType: 'event', startDate: '2027-02-15', endDate: '2027-02-17', allDay: true });
  save({ title: 'Sunday', startDate: '2027-02-21' });
  save({ title: 'Next Monday', startDate: '2027-02-22' });
  save({ title: 'Someday', unscheduled: true });
  save({ title: 'Old', startDate: '2020-01-01' });
  const day = wire(app.listTasks({ view: 'day', date: '2027-02-16' })).data;
  assert.deepEqual(day.items.map((i) => i.title), ['Penang trip'], 'multi-day appears on middle day');
  const week = wire(app.listTasks({ view: 'week', date: '2027-02-17' })).data;
  assert.equal(week.from, '2027-02-15'); assert.equal(week.to, '2027-02-21');
  assert.deepEqual(week.items.map((i) => i.title), ['Penang trip', 'Sunday']);
  assert.deepEqual(day.backlog.map((i) => i.title), ['Someday']);
  assert.deepEqual(day.overdue.map((i) => i.title), ['Old']);
  assert.equal(day.overdue[0].overdue, true);
  assert.equal(day.backlog[0].overdue, false, 'unscheduled never overdue');
});

test('TWO-ACCOUNT ISOLATION for activities: guessed IDs return NOT_FOUND', () => {
  const { app, world, cat } = ready();
  const t = wire(app.saveTask(wire(MEETING(cat('Work'))), rid())).data.task;
  world.currentUser = 'bob@example.com';
  wire(app.provisionWorkspace(wire({ displayName: 'Bob' }), rid()));
  assert.equal(wire(app.getTask(t.id)).error.code, 'NOT_FOUND');
  assert.equal(wire(app.setTaskStatus(t.id, 'completed', null, 1, rid())).error.code, 'NOT_FOUND');
  assert.equal(wire(app.archiveTask(t.id, 1, rid())).error.code, 'NOT_FOUND');
  assert.equal(wire(app.saveTask(wire({ title: 'x', unscheduled: true }), rid(), t.id, 1)).error.code, 'NOT_FOUND');
  assert.equal(wire(app.listTasks({ view: 'year', date: '2027-01-01' })).data.items.length, 0);
  assert.equal(wire(app.getTask('<script>')).error.code, 'NOT_FOUND');
});

test('malicious text stays literal in the sheet and in responses', () => {
  const { app, world } = ready();
  const evil = '=IMPORTXML("http://evil.example","//a")';
  const r = wire(app.saveTask(wire({ title: evil, venue: '<img src=x onerror=alert(1)>', unscheduled: true }), rid()));
  assert.equal(r.data.task.title, evil);
  assert.equal(r.data.task.venue, '<img src=x onerror=alert(1)>');
  const ss = world.spreadsheets[world.userProps['alice@example.com'].LP_SPREADSHEET_ID];
  const flat = JSON.stringify(ss.sheets.find((s) => s.name === 'Tasks').cells);
  assert.ok(!flat.includes('"formula"'), 'no formula stored');
});

test('venue suggestions come from own history, most recent first, de-duplicated', () => {
  const { app } = ready();
  for (const v of ['Room A', 'room a', 'Dewan B']) wire(app.saveTask(wire({ title: 'x', unscheduled: true, venue: v }), rid()));
  const boot = wire(app.getBootstrap()).data;
  assert.equal(boot.venues.length, 2);
  assert.ok(boot.venues.includes('Dewan B'));
});
