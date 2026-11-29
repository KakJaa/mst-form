'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { loadApp, wire } = require('./harness/load');

const rid = () => crypto.randomUUID();

function ready() {
  const ctx = loadApp();
  const r = wire(ctx.app.provisionWorkspace(wire({ displayName: 'Aisyah' }), rid()));
  assert.equal(r.ok, true, JSON.stringify(r.error));
  const cats = wire(ctx.app.listCategories({})).data;
  const cat = (n) => cats.find((c) => c.name === n).id;
  const act = (p) => {
    const res = wire(ctx.app.saveActivity(wire(p), rid()));
    assert.equal(res.ok, true, JSON.stringify(res.error));
    return res.data.activity;
  };
  const tag = (name) => wire(ctx.app.createTag(wire({ name }), rid())).data.tag.id;
  const ss = () => ctx.app.requireWorkspace_().ss;
  const insert = (tab, recs) => ctx.app.appendRecords_(ctx.app.openTable_(ss(), tab), recs);
  return Object.assign(ctx, { cat, act, tag, insert });
}

test('pure: Monday-start 6-week grid', () => {
  const { app } = loadApp();
  const g = app.calendarGrid_('2027-01'); // 1 Jan 2027 is a Friday
  assert.equal(g.from, '2026-12-28');
  assert.equal(g.to, '2027-02-07');
  const m = app.calendarGrid_('2027-03'); // 1 Mar 2027 is a Monday
  assert.equal(m.from, '2027-03-01');
  assert.equal(m.to, '2027-04-11');
  assert.throws(() => app.calendarGrid_('2027-13'), (e) => e.code === 'VALIDATION');
  assert.throws(() => app.calendarGrid_('Jan'), (e) => e.code === 'VALIDATION');
});

test('multi-day activity and leave across a month boundary appear once each with their span; archived and out-of-grid excluded', () => {
  const { app, act, cat } = ready();
  const leave = act({ title: 'Annual leave', categoryId: cat('On Leave'), startDate: '2027-01-30', endDate: '2027-02-02', allDay: true });
  const conf = act({ title: 'Conference KL', categoryId: cat('Conference'), startDate: '2026-12-20', endDate: '2026-12-29', allDay: true });
  const meet = act({ title: 'Unit meeting', categoryId: cat('Meeting'), startDate: '2027-01-12', startTime: '09:00', endTime: '10:30' });
  act({ title: 'Old meeting', categoryId: cat('Meeting'), startDate: '2026-12-01' });
  const gone = act({ title: 'Archived talk', categoryId: cat('Talk'), startDate: '2027-01-14' });
  assert.equal(wire(app.archiveActivity(gone.id, gone.version, rid())).ok, true);

  const jan = wire(app.getCalendarMonth('2027-01', {}, {}));
  assert.equal(jan.ok, true, JSON.stringify(jan.error));
  const d = jan.data;
  assert.equal(d.gridFrom, '2026-12-28');
  assert.equal(d.gridTo, '2027-02-07');
  const ids = d.items.map((x) => x.id);
  assert.deepEqual(ids.slice().sort(), [leave.id, conf.id, meet.id].sort(), 'exactly the overlapping, active activities');
  assert.equal(new Set(ids).size, ids.length, 'each activity once');
  const l = d.items.find((x) => x.id === leave.id);
  assert.equal(l.kind, 'activity');
  assert.equal(l.startDate, '2027-01-30');
  assert.equal(l.spanEnd, '2027-02-02');
  assert.equal(l.categoryName, 'On Leave');
  assert.equal(l.categoryIcon, 'palm');
  assert.match(l.categoryColor, /^#[0-9A-F]{6}$/i);
  assert.equal(l.attendanceStatus, 'not_applicable');
  assert.ok(d.legend.some((x) => x.name === 'On Leave' && x.count === 1));
  assert.equal(d.legend.length, 3);

  const feb = wire(app.getCalendarMonth('2027-02', {}, {})).data;
  assert.deepEqual(feb.items.map((x) => x.id), [leave.id], 'leave continues into February grid');
});

test('filters (search, category, tags any/all, attendance, completion, project) use the shared cohort', () => {
  const { app, act, cat, tag, insert } = ready();
  const t1 = tag('Alpha'), t2 = tag('Bravo');
  const projId = crypto.randomUUID();
  insert('Projects', [{ project_id: projId, name: 'Menu revamp', status: 'active', target_date: '2027-01-20', created_at: 'x', updated_at: 'x', version: 1 }]);
  const a = act({ title: 'Ward round 5A', categoryId: cat('Ward Round'), startDate: '2027-01-05', tagIds: [t1, t2], attendanceStatus: 'attended', completionStatus: 'completed', projectId: projId });
  const b = act({ title: 'Tasting session', categoryId: cat('Food Tasting'), startDate: '2027-01-06', tagIds: [t1] });
  const only = (filters) => wire(app.getCalendarMonth('2027-01', wire(filters), {})).data.items.map((x) => x.id).sort();
  assert.deepEqual(only({ search: 'tasting' }), [b.id]);
  assert.deepEqual(only({ categories: [cat('Ward Round')] }), [a.id]);
  assert.deepEqual(only({ tagIds: [t1, t2], tagMode: 'any' }), [a.id, b.id].sort());
  assert.deepEqual(only({ tagIds: [t1, t2], tagMode: 'all' }), [a.id]);
  assert.deepEqual(only({ attendance: ['attended'] }), [a.id]);
  assert.deepEqual(only({ completion: ['not_started'] }), [b.id]);
  assert.deepEqual(only({ projectId: projId }), [a.id]);
  const bad = wire(app.getCalendarMonth('2027-01', { month: '2027-05' }, {}));
  assert.equal(bad.ok, false, 'the date window comes from the grid only');
  assert.equal(bad.error.code, 'VALIDATION');
  assert.equal(wire(app.getCalendarMonth('2027-01', {}, { evil: true })).error.code, 'VALIDATION');
});

test('toggles add task deadlines, project deadlines and milestones (marked by kind); Calendar creates no records', () => {
  const { app, world, act, insert } = ready();
  act({ title: 'Briefing', startDate: '2027-01-08' });
  const task = wire(app.saveTask(wire({ title: 'Submit report', dueDate: '2027-01-15' }), rid()));
  assert.equal(task.ok, true, JSON.stringify(task.error));
  const done = wire(app.saveTask(wire({ title: 'Done already', dueDate: '2027-01-16', status: 'completed' }), rid()));
  assert.equal(done.ok, true, JSON.stringify(done.error));
  const p1 = crypto.randomUUID(), p2 = crypto.randomUUID(), p3 = crypto.randomUUID();
  insert('Projects', [
    { project_id: p1, name: 'Menu revamp', status: 'active', target_date: '2027-01-25', created_at: 'x', updated_at: 'x', version: 1 },
    { project_id: p2, name: 'Closed project', status: 'completed', target_date: '2027-01-26', created_at: 'x', updated_at: 'x', version: 1 },
    { project_id: p3, name: 'Archived project', status: 'active', target_date: '2027-01-27', archived_at: '2027-01-01T00:00:00Z', created_at: 'x', updated_at: 'x', version: 1 }
  ]);
  const m1 = crypto.randomUUID();
  insert('ProjectTasks', [
    { project_task_id: m1, project_id: p1, title: 'Go-live', deadline: '2027-01-22', is_milestone: true, status: 'not_started', created_at: 'x', updated_at: 'x', version: 1 },
    { project_task_id: crypto.randomUUID(), project_id: p1, title: 'Not a milestone', deadline: '2027-01-23', is_milestone: false, status: 'not_started', created_at: 'x', updated_at: 'x', version: 1 },
    { project_task_id: crypto.randomUUID(), project_id: p1, title: 'Deleted milestone', deadline: '2027-01-24', is_milestone: true, deleted_at: '2027-01-01T00:00:00Z', created_at: 'x', updated_at: 'x', version: 1 }
  ]);
  const before = JSON.stringify(Object.values(world.spreadsheets).map((s) => s.sheets.map((sh) => [sh.name, sh.cells.length])));

  const none = wire(app.getCalendarMonth('2027-01', {}, {})).data;
  assert.deepEqual(none.items.map((x) => x.kind), ['activity']);

  const all = wire(app.getCalendarMonth('2027-01', {}, { taskDeadlines: true, projectDeadlines: true, milestones: true })).data;
  const byKind = (k) => all.items.filter((x) => x.kind === k);
  assert.deepEqual(byKind('task_deadline').map((x) => [x.title, x.date]), [['Submit report', '2027-01-15']]);
  assert.deepEqual(byKind('project_deadline').map((x) => [x.title, x.date]), [['Menu revamp', '2027-01-25']]);
  assert.deepEqual(byKind('milestone').map((x) => [x.title, x.date, x.projectName]), [['Go-live', '2027-01-22', 'Menu revamp']]);
  assert.equal(all.counts.activities, 1);
  assert.equal(all.counts.milestones, 1);

  const onlyTasks = wire(app.getCalendarMonth('2027-01', {}, { taskDeadlines: true })).data;
  assert.deepEqual(onlyTasks.items.map((x) => x.kind).sort(), ['activity', 'task_deadline']);
  const after = JSON.stringify(Object.values(world.spreadsheets).map((s) => s.sheets.map((sh) => [sh.name, sh.cells.length])));
  assert.equal(after, before, 'reading the calendar writes nothing');
});

test('isolation: another account never sees the first account\'s activities', () => {
  const ctx = ready();
  ctx.act({ title: 'Alice only', startDate: '2027-01-08' });
  ctx.world.currentUser = 'bob@example.com';
  assert.equal(wire(ctx.app.provisionWorkspace(wire({ displayName: 'Bob' }), rid())).ok, true);
  const b = wire(ctx.app.getCalendarMonth('2027-01', {}, { taskDeadlines: true, projectDeadlines: true, milestones: true })).data;
  assert.equal(b.items.length, 0);
});
