/**
 * WorkPlanner — TimeLog.gs (time motion study)
 *
 * Every timed record (task, activity, project task) can have time entries in the
 * TimeLogs tab. Three entry types, always reported SEPARATELY so the truth is kept:
 *  - timer:      Start / Pause / Stop buttons. Times come from the SERVER clock
 *                (never the user's device). A running timer has no ended_at.
 *  - manual:     times typed by the user (date + start + end). Labelled "Manual".
 *  - adjustment: +/- minutes with a REQUIRED reason (e.g. "forgot to press Stop").
 * Timer entries can never be edited or deleted; corrections are made with an
 * adjustment, so the recorded time always survives. Manual entries and
 * adjustments can be removed (soft delete, kept in the Sheet with deleted_at).
 * Only ONE timer runs per user: starting another pauses the running one.
 */

var TIME_PARENT_TYPES = Object.freeze(['task', 'activity', 'project_task']);
var TIME_LIMITS = Object.freeze({ MAX_MANUAL_SECONDS: 24 * 3600, MAX_ADJUST_MINUTES: 24 * 60, NOTE: 300 });

/** Server clock (a function so tests can control time). */
function timeNow_() { return new Date(); }
function timeLocal_(d) {
  return { date: Utilities.formatDate(d, APP.TIMEZONE, 'yyyy-MM-dd'), time: Utilities.formatDate(d, APP.TIMEZONE, 'HH:mm:ss') };
}

function loadTimeLogs_(ss) {
  var table = openTable_(ss, 'TimeLogs');
  return { table: table, rows: readAll_(table) };
}

/** Pure: totals for a list of (non-deleted) entries of one record. `nowMs` closes a running timer. */
function timeTotals_(entries, nowMs) {
  var t = { timerSeconds: 0, manualSeconds: 0, adjustSeconds: 0, totalSeconds: 0, sessions: 0, running: null, adjusted: false, manual: false };
  entries.forEach(function (e) {
    if (e.deleted_at) return;
    if (e.entry_type === 'timer') {
      t.sessions += 1;
      if (!e.ended_at) {
        var run = Math.max(0, Math.round((nowMs - Date.parse(e.started_at)) / 1000));
        t.timerSeconds += run;
        t.running = { logId: e.log_id, startedAt: e.started_at, seconds: run };
      } else t.timerSeconds += Number(e.seconds) || 0;
    } else if (e.entry_type === 'manual') { t.manualSeconds += Number(e.seconds) || 0; t.manual = true; }
    else if (e.entry_type === 'adjustment') { t.adjustSeconds += Number(e.seconds) || 0; t.adjusted = true; }
  });
  t.totalSeconds = Math.max(0, t.timerSeconds + t.manualSeconds + t.adjustSeconds);
  return t;
}

/** Timer state from the newest timer entry: running | paused | stopped | idle. */
function timerState_(entries) {
  var last = null;
  entries.forEach(function (e) {
    if (e.deleted_at || e.entry_type !== 'timer') return;
    if (!last || e.started_at > last.started_at) last = e;
  });
  if (!last) return 'idle';
  if (!last.ended_at) return 'running';
  return last.ended_by === 'stop' ? 'stopped' : 'paused';
}

function toClientTimeEntry_(e) {
  return {
    id: e.log_id, type: e.entry_type, date: e.date, startTime: e.start_time, endTime: e.end_time,
    startedAt: e.started_at, endedAt: e.ended_at, seconds: Number(e.seconds) || 0, endedBy: e.ended_by || '',
    note: e.note || '', running: e.entry_type === 'timer' && !e.ended_at, version: e.version || 1
  };
}

function timeSummaryFor_(ss, parentType, parentId, nowMs) {
  var entries = loadTimeLogs_(ss).rows.filter(function (e) { return e.parent_type === parentType && e.parent_id === parentId; });
  var live = entries.filter(function (e) { return !e.deleted_at; });
  var totals = timeTotals_(live, nowMs);
  return {
    parentType: parentType, parentId: parentId, state: timerState_(live), totals: totals,
    entries: live.sort(function (a, b) { return (a.started_at || a.created_at) < (b.started_at || b.created_at) ? -1 : 1; }).map(toClientTimeEntry_)
  };
}

/** Index parentKey -> totals (for lists, dashboard, export). */
function timeIndex_(ss, nowMs) {
  var by = {};
  loadTimeLogs_(ss).rows.forEach(function (e) {
    if (e.deleted_at) return;
    (by[e.parent_type + ':' + e.parent_id] = by[e.parent_type + ':' + e.parent_id] || []).push(e);
  });
  var out = {};
  Object.keys(by).forEach(function (k) { out[k] = timeTotals_(by[k], nowMs); });
  return out;
}

/** The single running timer of this user (or null), with the record title. */
function runningTimer_(ss, nowMs) {
  var run = null;
  loadTimeLogs_(ss).rows.forEach(function (e) { if (!e.deleted_at && e.entry_type === 'timer' && !e.ended_at && (!run || e.started_at > run.started_at)) run = e; });
  if (!run) return null;
  var title = '';
  try { var p = checkParent_(ss, run.parent_type, run.parent_id); title = p.title || p.name || ''; } catch (x) { title = ''; }
  var sum = timeSummaryFor_(ss, run.parent_type, run.parent_id, nowMs);
  return { parentType: run.parent_type, parentId: run.parent_id, title: title, startedAt: run.started_at, totalSeconds: sum.totals.totalSeconds, sessionSeconds: sum.totals.running ? sum.totals.running.seconds : 0 };
}

function checkTimedParent_(ss, parentType, parentId, forWrite) {
  oneOf_(parentType, TIME_PARENT_TYPES, 'Record type');
  var row = checkParent_(ss, parentType, parentId);
  if (forWrite && row.archived_at) fail_(ERR.VALIDATION, 'Restore this record before recording time.');
  return row;
}

/** Close an open timer entry (inside the lock). */
function closeTimerEntry_(table, e, now, endedBy) {
  var secs = Math.max(0, Math.round((now.getTime() - Date.parse(e.started_at)) / 1000));
  updateRecordCells_(table, e._row, { ended_at: now.toISOString(), end_time: timeLocal_(now).time, seconds: secs, ended_by: endedBy,
    updated_at: nowIso_(), version: (e.version || 1) + 1 });
  return secs;
}

/* ===================== Operations ===================== */

function startTimer_(ctx, parentType, parentId, requestId) {
  checkTimedParent_(ctx.ss, parentType, parentId, true);
  var ref = withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'startTimer', { t: parentType, p: parentId }, function () {
      var data = loadTimeLogs_(ctx.ss);
      var now = timeNow_();
      var paused = null;
      data.rows.forEach(function (e) {
        if (e.deleted_at || e.entry_type !== 'timer' || e.ended_at) return;
        if (e.parent_type === parentType && e.parent_id === parentId) fail_(ERR.VALIDATION, 'The timer is already running for this record.');
        closeTimerEntry_(data.table, e, now, 'pause'); // one timer at a time
        paused = { parentType: e.parent_type, parentId: e.parent_id };
      });
      var loc = timeLocal_(now);
      var id = newId_();
      appendRecords_(data.table, [{ log_id: id, parent_type: parentType, parent_id: parentId, entry_type: 'timer', date: loc.date,
        start_time: loc.time, end_time: '', started_at: now.toISOString(), ended_at: '', seconds: null, ended_by: '', note: '',
        created_at: nowIso_(), updated_at: nowIso_(), deleted_at: '', version: 1 }]);
      auditLog_(ctx.ss, 'time', id, 'timer:start', null, { parent: parentType + ':' + parentId }, requestId);
      return { entityId: id, result: { paused: paused } };
    });
  });
  var out = timeSummaryFor_(ctx.ss, parentType, parentId, timeNow_().getTime());
  out.pausedOther = ref.paused;
  return out;
}

function endTimer_(ctx, parentType, parentId, endedBy, requestId) {
  oneOf_(endedBy, ['pause', 'stop'], 'Action');
  checkTimedParent_(ctx.ss, parentType, parentId, false);
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, endedBy + 'Timer', { t: parentType, p: parentId }, function () {
      var data = loadTimeLogs_(ctx.ss);
      var now = timeNow_();
      var open = data.rows.filter(function (e) { return !e.deleted_at && e.entry_type === 'timer' && !e.ended_at && e.parent_type === parentType && e.parent_id === parentId; });
      if (!open.length) {
        if (endedBy === 'stop') {
          // Stop while paused: mark the last session as the final one (no time added).
          var last = null;
          data.rows.forEach(function (e) { if (!e.deleted_at && e.entry_type === 'timer' && e.parent_type === parentType && e.parent_id === parentId && (!last || e.started_at > last.started_at)) last = e; });
          if (!last) fail_(ERR.VALIDATION, 'The timer has not been started for this record.');
          if (last.ended_by !== 'stop') updateRecordCells_(data.table, last._row, { ended_by: 'stop', updated_at: nowIso_(), version: (last.version || 1) + 1 });
          return { entityId: last.log_id, result: { ok: true } };
        }
        fail_(ERR.VALIDATION, 'The timer is not running for this record.');
      }
      open.forEach(function (e) { closeTimerEntry_(data.table, e, now, endedBy); });
      auditLog_(ctx.ss, 'time', open[0].log_id, 'timer:' + endedBy, null, { parent: parentType + ':' + parentId }, requestId);
      return { entityId: open[0].log_id, result: { ok: true } };
    });
  });
  return timeSummaryFor_(ctx.ss, parentType, parentId, timeNow_().getTime());
}

/** Manual time: {date, startTime 'HH:mm', endTime 'HH:mm', note}. Same day; end after start. */
function addManualTime_(ctx, parentType, parentId, input, requestId) {
  checkTimedParent_(ctx.ss, parentType, parentId, true);
  var p = whitelist_(input || {}, ['date', 'startTime', 'endTime', 'note'], 'Manual time');
  var date = optionalDate_(p.date, 'Date');
  if (!date) fail_(ERR.VALIDATION, 'Choose the date.');
  var st = optionalTime_(p.startTime, 'Start time'), et = optionalTime_(p.endTime, 'End time');
  if (!st || !et) fail_(ERR.VALIDATION, 'Enter both start and end time.');
  var secs = ((+et.slice(0, 2) * 60 + +et.slice(3, 5)) - (+st.slice(0, 2) * 60 + +st.slice(3, 5))) * 60;
  if (secs <= 0) fail_(ERR.VALIDATION, 'End time must be after start time.');
  var note = cleanText_(p.note === undefined ? '' : p.note, { label: 'Note', max: TIME_LIMITS.NOTE });
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'addManualTime', { t: parentType, p: parentId, d: date, s: st, e: et, n: note }, function () {
      var id = newId_();
      appendRecords_(loadTimeLogs_(ctx.ss).table, [{ log_id: id, parent_type: parentType, parent_id: parentId, entry_type: 'manual', date: date,
        start_time: st, end_time: et, started_at: '', ended_at: '', seconds: secs, ended_by: '', note: note,
        created_at: nowIso_(), updated_at: nowIso_(), deleted_at: '', version: 1 }]);
      auditLog_(ctx.ss, 'time', id, 'time:manual', null, { parent: parentType + ':' + parentId, seconds: secs }, requestId);
      return { entityId: id, result: { id: id } };
    });
  });
  return timeSummaryFor_(ctx.ss, parentType, parentId, timeNow_().getTime());
}

/** Adjustment: {minutes (+/- integer, not 0), reason (required)}. */
function addTimeAdjustment_(ctx, parentType, parentId, input, requestId) {
  checkTimedParent_(ctx.ss, parentType, parentId, true);
  var p = whitelist_(input || {}, ['minutes', 'reason'], 'Adjustment');
  var mins = intInRange_(p.minutes, -TIME_LIMITS.MAX_ADJUST_MINUTES, TIME_LIMITS.MAX_ADJUST_MINUTES, 'Minutes');
  if (!mins) fail_(ERR.VALIDATION, 'Enter the minutes to add (+) or remove (−).');
  var reason = cleanText_(p.reason, { label: 'Reason', required: true, max: TIME_LIMITS.NOTE });
  var current = timeSummaryFor_(ctx.ss, parentType, parentId, timeNow_().getTime()).totals.totalSeconds;
  if (current + mins * 60 < 0) fail_(ERR.VALIDATION, 'The total time cannot go below zero.');
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'addTimeAdjustment', { t: parentType, p: parentId, m: mins, r: reason }, function () {
      var id = newId_();
      var loc = timeLocal_(timeNow_());
      appendRecords_(loadTimeLogs_(ctx.ss).table, [{ log_id: id, parent_type: parentType, parent_id: parentId, entry_type: 'adjustment', date: loc.date,
        start_time: '', end_time: '', started_at: '', ended_at: '', seconds: mins * 60, ended_by: '', note: reason,
        created_at: nowIso_(), updated_at: nowIso_(), deleted_at: '', version: 1 }]);
      auditLog_(ctx.ss, 'time', id, 'time:adjust', null, { parent: parentType + ':' + parentId, minutes: mins, reason: reason }, requestId);
      return { entityId: id, result: { id: id } };
    });
  });
  return timeSummaryFor_(ctx.ss, parentType, parentId, timeNow_().getTime());
}

/** Remove a manual entry or an adjustment (timer entries are permanent). */
function deleteTimeEntry_(ctx, logId, requestId) {
  var row = null;
  loadTimeLogs_(ctx.ss).rows.forEach(function (e) { if (e.log_id === logId && !e.deleted_at) row = e; });
  if (!row) fail_(ERR.NOT_FOUND, 'Time entry not found.');
  checkTimedParent_(ctx.ss, row.parent_type, row.parent_id, false);
  if (row.entry_type === 'timer') fail_(ERR.VALIDATION, 'Timer sessions are kept as recorded. Use "Adjust total" to correct them.');
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'deleteTimeEntry', { id: logId }, function () {
      var data = loadTimeLogs_(ctx.ss);
      var r = data.rows.filter(function (e) { return e.log_id === logId; })[0];
      if (r && !r.deleted_at) updateRecordCells_(data.table, r._row, { deleted_at: nowIso_(), updated_at: nowIso_(), version: (r.version || 1) + 1 });
      auditLog_(ctx.ss, 'time', logId, 'time:remove', { type: row.entry_type, seconds: row.seconds, note: row.note }, null, requestId);
      return { entityId: logId, result: { ok: true } };
    });
  });
  return timeSummaryFor_(ctx.ss, row.parent_type, row.parent_id, timeNow_().getTime());
}

/* ===================== Public endpoints ===================== */
function getTimeLog(parentType, parentId) {
  return respond_(null, function () { var ctx = requireWorkspace_(); checkTimedParent_(ctx.ss, parentType, parentId, false); return timeSummaryFor_(ctx.ss, parentType, parentId, timeNow_().getTime()); });
}
function getRunningTimer() { return respond_(null, function () { return runningTimer_(requireWorkspace_().ss, timeNow_().getTime()); }); }
function startTimer(parentType, parentId, requestId) { return respond_(requestId, function () { return startTimer_(requireWorkspace_(), parentType, parentId, requestId); }); }
function pauseTimer(parentType, parentId, requestId) { return respond_(requestId, function () { return endTimer_(requireWorkspace_(), parentType, parentId, 'pause', requestId); }); }
function stopTimer(parentType, parentId, requestId) { return respond_(requestId, function () { return endTimer_(requireWorkspace_(), parentType, parentId, 'stop', requestId); }); }
function addManualTime(parentType, parentId, payload, requestId) { return respond_(requestId, function () { return addManualTime_(requireWorkspace_(), parentType, parentId, payload, requestId); }); }
function addTimeAdjustment(parentType, parentId, payload, requestId) { return respond_(requestId, function () { return addTimeAdjustment_(requireWorkspace_(), parentType, parentId, payload, requestId); }); }
function deleteTimeEntry(logId, requestId) { return respond_(requestId, function () { return deleteTimeEntry_(requireWorkspace_(), logId, requestId); }); }
