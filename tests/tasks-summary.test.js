'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./harness/load');

const { app } = loadApp();
const TODAY = '2027-01-04';
const toLocal = (ts) => app.Utilities.formatDate(new Date(ts), 'Asia/Kuala_Lumpur', 'yyyy-MM-dd');

function t(over) {
  return Object.assign({
    task_id: 'id', title: '', item_type: 'task', status: 'pending', venue: '', category_id: '', priority: 'normal', due_date: '', start_date: '', all_day: false,
    start_time: '', end_time: '', archived_at: '', completed_at: ''
  }, over);
}

test('empty workspace => all zeros (real data, no demo values)', () => {
  const s = JSON.parse(JSON.stringify(app.summarizeTasks_([], TODAY, '10:00', toLocal)));
  assert.deepEqual(s, { dueToday: 0, completedToday: 0, overdue: 0, upcoming7: 0, unscheduled: 0, total: 0 });
});

test('overdue rules: past due, timed today before now; never unscheduled or all-day today', () => {
  const now = '10:00';
  assert.equal(app.isOverdue_(t({ due_date: '2027-01-03' }), TODAY, now), true);
  assert.equal(app.isOverdue_(t({ due_date: TODAY, end_time: '09:30' }), TODAY, now), true);
  assert.equal(app.isOverdue_(t({ due_date: TODAY, end_time: '11:00' }), TODAY, now), false);
  assert.equal(app.isOverdue_(t({ due_date: TODAY, all_day: true, end_time: '09:00' }), TODAY, now), false);
  assert.equal(app.isOverdue_(t({ due_date: '' }), TODAY, now), false, 'unscheduled never overdue');
  assert.equal(app.isOverdue_(t({ due_date: '2027-01-01', status: 'completed' }), TODAY, now), false);
  assert.equal(app.isOverdue_(t({ due_date: '2027-01-01', status: 'cancelled' }), TODAY, now), false);
});

test('summary counts: goals, archived, cancelled and skipped excluded; Monday window', () => {
  const tasks = [
    t({ task_id: '1', due_date: TODAY }),
    t({ task_id: '2', due_date: TODAY, status: 'completed', completed_at: '2027-01-04T02:00:00Z' }),
    t({ task_id: '3', due_date: '2027-01-02' }),
    t({ task_id: '4', due_date: '2027-01-11' }), // exactly +7 days => upcoming
    t({ task_id: '5', due_date: '2027-01-12' }), // +8 => not upcoming
    t({ task_id: '6' }),                          // unscheduled
    t({ task_id: '7', item_type: 'goal', due_date: TODAY }),
    t({ task_id: '8', due_date: TODAY, archived_at: '2027-01-01T00:00:00Z' }),
    t({ task_id: '9', due_date: TODAY, status: 'cancelled' }),
    t({ task_id: '10', due_date: '2027-01-01', status: 'skipped' }),
    t({ task_id: '11', item_type: 'event', start_date: TODAY, due_date: '2027-01-06' })
  ];
  const s = JSON.parse(JSON.stringify(app.summarizeTasks_(tasks, TODAY, '10:00', toLocal)));
  assert.deepEqual(s, { dueToday: 3, completedToday: 1, overdue: 1, upcoming7: 1, unscheduled: 1, total: 7 });
});

test('completed-today uses Asia/Kuala_Lumpur local date of the UTC timestamp', () => {
  // 2027-01-03T17:30Z is 2027-01-04 01:30 in Kuala Lumpur (UTC+8)
  const s = app.summarizeTasks_([t({ due_date: '2027-01-03', status: 'completed', completed_at: '2027-01-03T17:30:00Z' })], TODAY, '10:00', toLocal);
  assert.equal(s.completedToday, 1);
  const s2 = app.summarizeTasks_([t({ due_date: '2027-01-03', status: 'completed', completed_at: '2027-01-03T15:30:00Z' })], TODAY, '10:00', toLocal);
  assert.equal(s2.completedToday, 0);
});

test('todaysItems_ sorts all-day first then by time and returns minimal fields', () => {
  const items = JSON.parse(JSON.stringify(app.todaysItems_([
    t({ task_id: 'b', title: 'B', due_date: TODAY, start_time: '14:00' }),
    t({ task_id: 'a', title: 'A', due_date: TODAY, all_day: true }),
    t({ task_id: 'c', title: 'C', due_date: TODAY, start_time: '09:00', venue: 'Meeting Room A' }),
    t({ task_id: 'd', title: 'Tomorrow', due_date: '2027-01-05' })
  ], TODAY, '10:00')));
  assert.deepEqual(items.map((i) => i.id), ['a', 'c', 'b']);
  for (const k of ['id', 'title', 'allDay', 'startTime', 'venue', 'status', 'version', 'overdue']) assert.ok(k in items[0], k);
  for (const k of ['_row', 'task_id', 'tag_ids_json']) assert.ok(!(k in items[0]), 'internal field leaked: ' + k);
});
