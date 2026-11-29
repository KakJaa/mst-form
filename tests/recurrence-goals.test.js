'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { loadApp, wire } = require('./harness/load');

const rid = () => crypto.randomUUID();
const plain = (v) => JSON.parse(JSON.stringify(v));
const { app: P } = loadApp();
const rule = (r, start) => P.validateRule_(wire(r), start);
const exp = (r, start, from, to, n) => plain(P.expandRule_(rule(r, start), from || start, to, n));

function ready() {
  const ctx = loadApp();
  const r = wire(ctx.app.provisionWorkspace(wire({ displayName: 'Aisyah' }), rid()));
  assert.equal(r.ok, true, JSON.stringify(r.error));
  return Object.assign(ctx, { boot: r.data });
}
function seriesTasks(app, world, seriesId) {
  const ss = app.SpreadsheetApp.openById(world.userProps['alice@example.com'].LP_SPREADSHEET_ID);
  return plain(app.readAll_(app.openTable_(ss, 'Tasks'))).filter((t) => !seriesId || t.series_id === seriesId);
}

/* ---------- pure rule expansion (L acceptance) ---------- */
test('daily with interval, count and end date', () => {
  assert.deepEqual(exp({ frequency: 'daily', interval: 2 }, '2027-02-26', null, '2027-03-04'), ['2027-02-26', '2027-02-28', '2027-03-02', '2027-03-04']);
  assert.deepEqual(exp({ frequency: 'daily', count: 3 }, '2027-12-30', null, '2028-12-31'), ['2027-12-30', '2027-12-31', '2028-01-01']);
  assert.deepEqual(exp({ frequency: 'daily', endDate: '2027-01-03' }, '2027-01-01', null, '2027-12-31'), ['2027-01-01', '2027-01-02', '2027-01-03']);
});

test('weekly on Monday; selected weekdays; every 2 weeks; Monday-start weeks', () => {
  assert.deepEqual(exp({ frequency: 'weekly' }, '2027-01-04', null, '2027-01-25'), ['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25']);
  assert.deepEqual(exp({ frequency: 'weekly', weekdays: [1, 3, 5] }, '2027-01-06', null, '2027-01-15'), ['2027-01-06', '2027-01-08', '2027-01-11', '2027-01-13', '2027-01-15']);
  assert.deepEqual(exp({ frequency: 'weekly', interval: 2, weekdays: [7] }, '2027-01-04', null, '2027-02-07'), ['2027-01-10', '2027-01-24', '2027-02-07']);
});

test('monthly on the 31st: clamp to last valid day (default) vs skip', () => {
  assert.deepEqual(exp({ frequency: 'monthly' }, '2027-01-31', null, '2027-05-31'), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31']);
  assert.deepEqual(exp({ frequency: 'monthly', invalidDayPolicy: 'skip' }, '2027-01-31', null, '2027-05-31'), ['2027-01-31', '2027-03-31', '2027-05-31']);
  assert.deepEqual(exp({ frequency: 'monthly' }, '2028-01-31', null, '2028-03-01'), ['2028-01-31', '2028-02-29'], 'leap 2028');
});

test('monthly ordinal weekday (2nd Tuesday, last Friday)', () => {
  assert.deepEqual(exp({ frequency: 'monthly', monthMode: 'ordinal', ordinal: 2, ordinalWeekday: 2 }, '2027-01-12', null, '2027-03-31'), ['2027-01-12', '2027-02-09', '2027-03-09']);
  assert.deepEqual(exp({ frequency: 'monthly', monthMode: 'ordinal', ordinal: -1, ordinalWeekday: 5 }, '2027-01-29', null, '2027-04-30'), ['2027-01-29', '2027-02-26', '2027-03-26', '2027-04-30']);
});

test('yearly leap day: clamp to 28 Feb or skip non-leap years', () => {
  assert.deepEqual(exp({ frequency: 'yearly' }, '2028-02-29', null, '2032-12-31'), ['2028-02-29', '2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29']);
  assert.deepEqual(exp({ frequency: 'yearly', invalidDayPolicy: 'skip' }, '2028-02-29', null, '2032-12-31'), ['2028-02-29', '2032-02-29']);
});

test('count includes dates before the requested window; from/to window', () => {
  assert.deepEqual(exp({ frequency: 'daily', count: 5 }, '2027-01-01', '2027-01-04', '2027-12-31'), ['2027-01-04', '2027-01-05']);
});

test('rule validation', () => {
  const bad = (r, s) => assert.throws(() => rule(r, s === undefined ? '2027-01-01' : s), (e) => e.code === 'VALIDATION', JSON.stringify(r));
  bad({ frequency: 'hourly' });
  bad({ frequency: 'daily', interval: 0 });
  bad({ frequency: 'daily', endDate: '2026-12-31' });
  bad({ frequency: 'daily', endDate: '2027-02-01', count: 3 });
  bad({ frequency: 'weekly', weekdays: [8] });
  bad({ frequency: 'daily' }, '');
  assert.equal(rule({ frequency: 'none' }, '2027-01-01'), null);
  assert.equal(P.describeRule_(rule({ frequency: 'weekly', weekdays: [1, 3] }, '2027-01-04')), 'Every week on Mon, Wed');
});

/* ---------- series lifecycle through endpoints ---------- */
test('save repeating task: occurrences generated once with stable slot keys; re-run adds none', () => {
  const { app, world } = ready();
  const today = wire(app.getBootstrap()).data.today;
  const r = wire(app.saveTask(wire({ title: 'Weekly review', startDate: today, repeat: { frequency: 'weekly' } }), rid()));
  assert.equal(r.ok, true, JSON.stringify(r.error));
  assert.ok(r.data.task.seriesId);
  const occ = seriesTasks(app, world, r.data.task.seriesId);
  assert.ok(occ.length >= 13 && occ.length <= 15, 'about 90 days of weekly occurrences: ' + occ.length);
  assert.equal(new Set(occ.map((t) => t.original_slot_key)).size, occ.length, 'unique slot keys');
  wire(app.listTasks({ view: 'week', date: today }));
  wire(app.getBootstrap());
  assert.equal(seriesTasks(app, world, r.data.task.seriesId).length, occ.length, 're-running generation creates no duplicates');
  // Viewing a later year extends generation (bounded).
  const later = wire(app.listTasks({ view: 'month', date: occ[occ.length - 1].start_date.slice(0, 8) + '01' })).data;
  assert.ok(later.items.length >= 1);
});

test('complete one occurrence leaves others pending; reschedule keeps original slot', () => {
  const { app, world } = ready();
  const r = wire(app.saveTask(wire({ title: 'Gym', startDate: '2027-01-04', repeat: { frequency: 'daily', count: 5 } }), rid()));
  const occ = seriesTasks(app, world, r.data.task.seriesId).sort((a, b) => (a.start_date < b.start_date ? -1 : 1));
  assert.equal(occ.length, 5);
  wire(app.setTaskStatus(occ[0].task_id, 'completed', null, 1, rid()));
  const mv = wire(app.rescheduleTask(occ[1].task_id, wire({ startDate: '2027-01-20' }), 1, rid()));
  assert.equal(mv.data.task.originalDate, '2027-01-05');
  assert.equal(mv.data.task.startDate, '2027-01-20');
  const after = seriesTasks(app, world, r.data.task.seriesId);
  assert.equal(after.filter((t) => t.status === 'completed').length, 1);
  assert.equal(after.filter((t) => t.status === 'pending').length, 4);
  wire(app.listTasks({ view: 'month', date: '2027-01-01' }));
  assert.equal(seriesTasks(app, world, r.data.task.seriesId).length, 5, 'rescheduled slot not regenerated');
  assert.equal(wire(app.setTaskStatus(occ[2].task_id, 'skipped', null, 1, rid())).data.task.status, 'skipped');
});

test('edit "this and following": split preserves completed history; old future archived; new series continues', () => {
  const { app, world } = ready();
  const r = wire(app.saveTask(wire({ title: 'Class', startDate: '2027-01-04', startTime: '09:00', repeat: { frequency: 'weekly', count: 6 } }), rid()));
  const s1 = r.data.task.seriesId;
  const occ = seriesTasks(app, world, s1).sort((a, b) => (a.start_date < b.start_date ? -1 : 1));
  wire(app.setTaskStatus(occ[0].task_id, 'completed', null, 1, rid()));
  const third = occ[2];
  const ed = wire(app.saveTask(wire({ title: 'Class (new room)', startDate: third.start_date, startTime: '10:00', scope: 'future',
    repeat: { frequency: 'weekly' } }), rid(), third.task_id, 1));
  assert.equal(ed.ok, true, JSON.stringify(ed.error));
  const all = seriesTasks(app, world);
  const old = all.filter((t) => t.series_id === s1);
  assert.equal(old.find((t) => t.task_id === occ[0].task_id).status, 'completed', 'history kept');
  assert.equal(old.filter((t) => !t.archived_at).length, 2, 'two old occurrences before split remain');
  const edited = all.find((t) => t.task_id === third.task_id);
  assert.notEqual(edited.series_id, s1);
  assert.equal(edited.title, 'Class (new room)');
  const newOcc = all.filter((t) => t.series_id === edited.series_id && !t.archived_at);
  assert.ok(newOcc.length > 1 && newOcc.every((t) => t.start_time === '10:00'));
  assert.equal(new Set(newOcc.map((t) => t.start_date)).size, newOcc.length, 'no duplicate on the split date');
});

test('edit "this occurrence" only changes one', () => {
  const { app, world } = ready();
  const r = wire(app.saveTask(wire({ title: 'Walk', startDate: '2027-01-04', repeat: { frequency: 'daily', count: 3 } }), rid()));
  const occ = seriesTasks(app, world, r.data.task.seriesId).sort((a, b) => (a.start_date < b.start_date ? -1 : 1));
  wire(app.saveTask(wire({ title: 'Long walk', startDate: occ[1].start_date }), rid(), occ[1].task_id, 1));
  const titles = seriesTasks(app, world, r.data.task.seriesId).map((t) => t.title).sort();
  assert.deepEqual(titles, ['Long walk', 'Walk', 'Walk']);
});

test('previewRepeat endpoint', () => {
  const { app } = ready();
  const p = wire(app.previewRepeat(wire({ frequency: 'monthly' }), '2027-01-31')).data;
  assert.deepEqual(p.dates.slice(0, 3), ['2027-01-31', '2027-02-28', '2027-03-31']);
  assert.equal(p.summary, 'Every month on day 31');
});

/* ---------- goals ---------- */
test('goals: manual vs linked-task progress kept separate; not counted as tasks', () => {
  const { app } = ready();
  const g1 = wire(app.saveGoal(wire({ title: 'Read 12 books', targetDate: '2027-12-31', targetValue: 12, currentValue: 3, unit: 'books', progressMode: 'manual' }), rid())).data.goal;
  assert.equal(g1.progress.percent, 25);
  assert.equal(g1.progress.label, '3 / 12 books');
  const g2 = wire(app.saveGoal(wire({ title: 'Publish paper', targetDate: '2027-06-30' }), rid())).data.goal;
  const t1 = wire(app.saveTask(wire({ title: 'Draft', unscheduled: true, parentGoalId: g2.id }), rid())).data.task;
  wire(app.saveTask(wire({ title: 'Submit', unscheduled: true, parentGoalId: g2.id }), rid()));
  wire(app.setTaskStatus(t1.id, 'completed', null, 1, rid()));
  const goals = wire(app.listGoals({})).data;
  const pg = goals.find((g) => g.id === g2.id);
  assert.equal(pg.progress.percent, 50);
  assert.equal(wire(app.getBootstrap()).data.summary.total, 2, 'goals are not tasks');
  assert.equal(wire(app.saveTask(wire({ title: 'x', unscheduled: true, parentGoalId: 'not-my-goal-id' }), rid())).error.code, 'VALIDATION');
  assert.equal(wire(app.saveGoal(wire({ title: 'Bad', progressMode: 'manual' }), rid())).error.code, 'VALIDATION');
  const up = wire(app.saveGoal(wire({ title: 'Read 12 books', targetDate: '2027-12-31', targetValue: 12, currentValue: 6, unit: 'books', progressMode: 'manual' }), rid(), g1.id, 1));
  assert.equal(up.data.goal.progress.percent, 50);
  assert.equal(wire(app.saveGoal(wire({ title: 'x', progressMode: 'tasks' }), rid(), g1.id, 1)).error.code, 'CONFLICT');
  assert.equal(wire(app.archiveGoal(g1.id, 2, rid())).data.goal.archived, true);
});

/* ---------- reviews, top 3, carry forward ---------- */
test('weekly review stats + upsert per period', () => {
  const { app } = ready();
  const today = wire(app.getBootstrap()).data.today;
  const t = wire(app.saveTask(wire({ title: 'Done thing', startDate: today }), rid())).data.task;
  wire(app.setTaskStatus(t.id, 'completed', wire({ actualMinutes: 30 }), 1, rid()));
  wire(app.saveTask(wire({ title: 'Open thing', startDate: today }), rid()));
  const r = wire(app.getReview('week', today)).data;
  assert.equal(r.stats.completed, 1);
  assert.equal(r.stats.open, 1);
  assert.equal(r.stats.actualMinutes, 30);
  assert.equal(r.review, null);
  const s1 = wire(app.saveReview(wire({ type: 'week', date: today, reflection: 'Good week', nextPriorities: 'Finish report' }), rid())).data;
  assert.equal(s1.review.reflection, 'Good week');
  const s2 = wire(app.saveReview(wire({ type: 'week', date: today, reflection: 'Great week' }), rid(), 1)).data;
  assert.equal(s2.review.version, 2);
  assert.equal(wire(app.saveReview(wire({ type: 'week', date: today, reflection: 'x' }), rid(), 1)).error.code, 'CONFLICT');
});

test('top 3: max three own tasks; shown in day list', () => {
  const { app } = ready();
  const today = wire(app.getBootstrap()).data.today;
  const ids = [1, 2, 3, 4].map((i) => wire(app.saveTask(wire({ title: 'P' + i, startDate: today }), rid())).data.task.id);
  assert.equal(wire(app.setTop3(today, ids.slice(0, 3), rid())).ok, true);
  assert.deepEqual(wire(app.listTasks({ view: 'day', date: today })).data.top3, ids.slice(0, 3));
  assert.equal(wire(app.setTop3(today, ids, rid())).error.code, 'VALIDATION');
  assert.equal(wire(app.setTop3(today, ['someone-elses-task-id'], rid())).error.code, 'NOT_FOUND');
});

test('carry forward moves overdue tasks to today (same IDs, no duplicates)', () => {
  const { app } = ready();
  const today = wire(app.getBootstrap()).data.today;
  const a = wire(app.saveTask(wire({ title: 'Late 1', startDate: '2026-01-05' }), rid())).data.task;
  const b = wire(app.saveTask(wire({ title: 'Late 2', startDate: '2026-01-06', endDate: '2026-01-07' }), rid())).data.task;
  const r = wire(app.carryForward([a.id, b.id], today, rid()));
  assert.equal(r.ok, true, JSON.stringify(r.error));
  assert.equal(r.data.moved, 2);
  const day = wire(app.listTasks({ view: 'day', date: today })).data;
  assert.equal(day.overdue.length, 0);
  const moved = wire(app.getTask(b.id)).data;
  assert.equal(moved.startDate, today);
  assert.ok(moved.endDate > today, 'multi-day length kept');
  assert.equal(wire(app.listTasks({ view: 'year', date: today })).data.items.length, 2);
});

/* ---------- tags (R3 acceptance) ---------- */
test('tags: Meeting / meeting / #MEETING return one canonical ID; similar plural asks to confirm', () => {
  const { app } = ready(); // starter tags include "Meeting"
  const meeting = wire(app.listTags({})).data.find((t) => t.name === 'Meeting');
  for (const n of ['meeting', '#MEETING', '  Meeting ']) {
    const r = wire(app.createTag(wire({ name: n }), rid())).data;
    assert.equal(r.status, 'existing', n);
    assert.equal(r.tag.id, meeting.id, n);
  }
  const sim = wire(app.createTag(wire({ name: 'Meetings' }), rid())).data;
  assert.equal(sim.status, 'similar');
  assert.equal(sim.similar[0].id, meeting.id);
  const forced = wire(app.createTag(wire({ name: 'Meetings', confirmSimilar: true }), rid())).data;
  assert.equal(forced.status, 'created');
});

test('tags: rename keeps ID, old name becomes alias; alias resolves; archive/reactivate; clashes rejected', () => {
  const { app } = ready();
  const audit = wire(app.listTags({})).data.find((t) => t.name === 'Audit');
  const ren = wire(app.updateTag(audit.id, wire({ name: 'Clinical Audit' }), 1, rid())).data.tag;
  assert.equal(ren.id, audit.id);
  assert.deepEqual(ren.aliases, ['Audit']);
  assert.equal(wire(app.createTag(wire({ name: 'audit' }), rid())).data.tag.id, audit.id, 'old name resolves via alias');
  assert.equal(wire(app.updateTag(audit.id, wire({ aliases: ['Meeting'] }), 2, rid())).error.code, 'CONFLICT');
  const t = wire(app.saveTask(wire({ title: 'Tagged', unscheduled: true, tagIds: [audit.id] }), rid())).data.task;
  assert.deepEqual(t.tagIds, [audit.id]);
  const arch = wire(app.archiveTag(audit.id, 2, rid())).data;
  assert.equal(arch.tag.archived, true);
  assert.equal(arch.tag.usage.tasks, 1, 'history kept');
  assert.equal(wire(app.createTag(wire({ name: 'Clinical Audit' }), rid())).data.status, 'archived_match');
  assert.equal(wire(app.saveTask(wire({ title: 'New', unscheduled: true, tagIds: [audit.id] }), rid())).error.code, 'VALIDATION', 'archived tag not selectable');
  assert.equal(wire(app.reactivateTag(audit.id, 3, rid())).data.tag.archived, false);
});

test('tags: 500+ labels; concurrent duplicate create returns same tag; isolation per user', () => {
  const { app, world } = ready();
  for (let i = 0; i < 500; i++) wire(app.createTag(wire({ name: 'Label ' + i + ' x' }), rid()));
  assert.ok(wire(app.listTags({})).data.length >= 510);
  const a = wire(app.createTag(wire({ name: 'Project Alpha' }), rid())).data.tag.id;
  const b = wire(app.createTag(wire({ name: 'project  alpha' }), rid())).data.tag.id;
  assert.equal(a, b);
  world.currentUser = 'bob@example.com';
  wire(app.provisionWorkspace(wire({ displayName: 'Bob' }), rid()));
  const bobs = wire(app.createTag(wire({ name: 'Project Alpha' }), rid())).data;
  assert.equal(bobs.status, 'created');
  assert.notEqual(bobs.tag.id, a);
  assert.equal(wire(app.archiveTag(a, 1, rid())).error.code, 'NOT_FOUND');
});
