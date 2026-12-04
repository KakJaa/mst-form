'use strict';
/** Time motion study: timer sessions, one running timer, manual time, adjustments, truth kept. */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { loadApp, wire } = require('./harness/load');

const rid = () => crypto.randomUUID();
const ok = (res) => { const w = wire(res); assert.equal(w.ok, true, JSON.stringify(w.error)); return w.data; };
const err = (res) => { const w = wire(res); assert.equal(w.ok, false, 'expected failure'); return w.error; };

function ready() {
  const ctx = loadApp();
  ok(ctx.app.provisionWorkspace(wire({ displayName: 'Aisyah' }), rid()));
  let now = Date.parse('2027-03-01T01:00:00.000Z'); // 09:00 in Kuala Lumpur
  ctx.app.timeNow_ = () => new Date(now);
  ctx.tick = (minutes) => { now += minutes * 60000; };
  const today = '2027-03-01';
  ctx.task = ok(ctx.app.saveTask(wire({ title: 'Uji rasa HD diet', dueDate: today }), rid())).task;
  ctx.act = ok(ctx.app.saveActivity(wire({ title: 'Ward round', startDate: today }), rid())).activity;
  return ctx;
}

test('timer: start / pause / resume / stop — server clock, sessions summed, local times recorded', () => {
  const { app, task, tick } = ready();
  let s = ok(app.startTimer('task', task.id, rid()));
  assert.equal(s.state, 'running');
  assert.equal(s.entries[0].startTime, '09:00:00', 'Kuala Lumpur local time');
  tick(38);
  s = ok(app.pauseTimer('task', task.id, rid()));
  assert.equal(s.state, 'paused');
  assert.equal(s.totals.timerSeconds, 38 * 60);
  tick(60);
  ok(app.startTimer('task', task.id, rid()));
  tick(15);
  const live = ok(app.getTimeLog('task', task.id));
  assert.equal(live.totals.running.seconds, 15 * 60, 'running session counted live');
  s = ok(app.stopTimer('task', task.id, rid()));
  assert.equal(s.state, 'stopped');
  assert.equal(s.totals.sessions, 2);
  assert.equal(s.totals.totalSeconds, 53 * 60, '38 + 15 minutes');
  assert.equal(err(app.pauseTimer('task', task.id, rid())).code, 'VALIDATION', 'not running');
  assert.equal(err(app.startTimer('task', task.id + 'x', rid())).code, 'NOT_FOUND');
});

test('only one timer runs: starting another pauses the first; running timer is in bootstrap', () => {
  const { app, task, act, tick } = ready();
  ok(app.startTimer('task', task.id, rid()));
  tick(10);
  const s = ok(app.startTimer('activity', act.id, rid()));
  assert.deepEqual(s.pausedOther, { parentType: 'task', parentId: task.id });
  assert.equal(ok(app.getTimeLog('task', task.id)).state, 'paused');
  assert.equal(ok(app.getTimeLog('task', task.id)).totals.totalSeconds, 600);
  tick(5);
  const run = ok(app.getRunningTimer());
  assert.equal(run.parentType, 'activity');
  assert.equal(run.title, 'Ward round');
  assert.equal(run.sessionSeconds, 300);
  assert.equal(ok(app.getBootstrap()).runningTimer.parentId, act.id);
  assert.equal(err(app.startTimer('activity', act.id, rid())).code, 'VALIDATION', 'already running');
});

test('retry with the same request ID never starts two sessions', () => {
  const { app, task } = ready();
  const id = rid();
  ok(app.startTimer('task', task.id, id));
  ok(app.startTimer('task', task.id, id));
  assert.equal(ok(app.getTimeLog('task', task.id)).entries.length, 1);
});

test('manual time is labelled and counted separately; validated', () => {
  const { app, task } = ready();
  const s = ok(app.addManualTime('task', task.id, wire({ date: '2027-03-01', startTime: '14:10', endTime: '14:25', note: 'forgot timer' }), rid()));
  assert.equal(s.totals.manualSeconds, 900);
  assert.equal(s.totals.manual, true);
  assert.equal(s.entries[0].type, 'manual');
  assert.equal(err(app.addManualTime('task', task.id, wire({ date: '2027-03-01', startTime: '15:00', endTime: '14:00' }), rid())).code, 'VALIDATION');
  assert.equal(err(app.addManualTime('task', task.id, wire({ date: '2027-03-01', startTime: '15:00' }), rid())).code, 'VALIDATION');
});

test('adjustments need a reason, are marked, cannot make the total negative; timer sessions cannot be deleted', () => {
  const { app, task, tick } = ready();
  ok(app.startTimer('task', task.id, rid()));
  tick(90);
  ok(app.stopTimer('task', task.id, rid())); // forgot to stop earlier: 90 min recorded
  assert.equal(err(app.addTimeAdjustment('task', task.id, wire({ minutes: -40 }), rid())).code, 'VALIDATION', 'reason required');
  const s = ok(app.addTimeAdjustment('task', task.id, wire({ minutes: -40, reason: 'Forgot to press Stop' }), rid()));
  assert.equal(s.totals.timerSeconds, 90 * 60, 'recorded time is kept');
  assert.equal(s.totals.adjustSeconds, -40 * 60);
  assert.equal(s.totals.totalSeconds, 50 * 60);
  assert.equal(s.totals.adjusted, true);
  assert.equal(err(app.addTimeAdjustment('task', task.id, wire({ minutes: -60, reason: 'x' }), rid())).code, 'VALIDATION', 'no negative total');
  const timerEntry = s.entries.find((e) => e.type === 'timer');
  assert.equal(err(app.deleteTimeEntry(timerEntry.id, rid())).code, 'VALIDATION');
  const adj = s.entries.find((e) => e.type === 'adjustment');
  const after = ok(app.deleteTimeEntry(adj.id, rid()));
  assert.equal(after.totals.totalSeconds, 90 * 60);
});

test('My Tasks rows carry time totals with manual/adjusted flags', () => {
  const { app, task, tick } = ready();
  ok(app.startTimer('task', task.id, rid()));
  tick(20);
  ok(app.pauseTimer('task', task.id, rid()));
  ok(app.addTimeAdjustment('task', task.id, wire({ minutes: 5, reason: 'Prep time not timed' }), rid()));
  const all = ok(app.listMyTasks(wire({})));
  const row = [].concat(all.overdue, all.today, all.upcoming).find((t) => t.id === task.id);
  assert.deepEqual(row.time, { seconds: 25 * 60, running: false, adjusted: true, manual: false });
});

test('TWO-ACCOUNT ISOLATION: another user cannot read or time my records', () => {
  const { app, world, task } = ready();
  ok(app.startTimer('task', task.id, rid()));
  world.currentUser = 'bob@example.com';
  ok(app.provisionWorkspace(wire({ displayName: 'Bob' }), rid()));
  assert.equal(err(app.getTimeLog('task', task.id)).code, 'NOT_FOUND');
  assert.equal(err(app.pauseTimer('task', task.id, rid())).code, 'NOT_FOUND');
  assert.equal(ok(app.getRunningTimer()), null);
});

test('schema v3 workspace gains the TimeLogs tab on next use (additive)', () => {
  const { app, world } = ready();
  const ss = app.SpreadsheetApp.openById(world.userProps['alice@example.com'].LP_SPREADSHEET_ID);
  const rows = app.readAll_(app.openTable_(ss, 'Tasks')).length;
  ss.deleteSheet(ss.getSheetByName('TimeLogs'));
  app.writeSettings_(ss, { schema_version: '3' });
  const boot = ok(app.getBootstrap());
  assert.equal(boot.workspace.schemaVersion, 4);
  assert.ok(ss.getSheetByName('TimeLogs'));
  assert.equal(app.readAll_(app.openTable_(ss, 'Tasks')).length, rows, 'no rows lost');
});

test('dashboard time report keeps Timer / Manual / Adjusted separate; export has Time log', () => {
  const { app, world, task, act, tick } = ready();
  ok(app.startTimer('task', task.id, rid()));
  tick(30);
  ok(app.stopTimer('task', task.id, rid()));
  ok(app.addManualTime('activity', act.id, wire({ date: '2027-03-01', startTime: '10:00', endTime: '10:45' }), rid()));
  ok(app.addTimeAdjustment('activity', act.id, wire({ minutes: -5, reason: 'Break not excluded' }), rid()));
  const d = ok(app.getDashboard(wire({ year: 2027 }), null));
  assert.equal(d.time.timerSeconds, 30 * 60);
  assert.equal(d.time.manualSeconds, 45 * 60);
  assert.equal(d.time.adjustSeconds, -5 * 60);
  assert.equal(d.time.totalSeconds, 70 * 60);
  assert.equal(d.time.timedRecords, 2);
  assert.equal(d.time.manualRecords, 1);
  assert.equal(d.time.adjustedRecords, 1);
  const r = wire(app.exportData('dashboard', wire({ year: 2027 }), 'sheets', rid()));
  assert.equal(r.ok, true, JSON.stringify(r.error));
  const file = Object.values(world.files).find((f) => f.name === r.data.name);
  const book = world.spreadsheets[file.id];
  const log = book.sheets.find((s) => s.name === 'Time log').cells;
  assert.deepEqual(log.slice(1).map((c) => c[3]).sort(), ['Adjusted', 'Manual', 'Timer']);
  assert.ok(log.slice(1).some((c) => c[3] === 'Adjusted' && c[8] === 'Break not excluded'), 'reason exported');
});
