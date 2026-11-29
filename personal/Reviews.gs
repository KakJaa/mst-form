/**
 * LifePlanner OS — Reviews.gs (Sprint 3)
 * Weekly review, monthly reflection, year-end review (one record per period),
 * daily top-three priorities, and bulk carry-forward of overdue activities.
 */

var REVIEW_TYPES = Object.freeze(['week', 'month', 'year']);

function reviewPeriod_(type, anyDate) {
  var r = rangeFor_(type, anyDate);
  return { start: r.from, end: r.to };
}

/** Pure stats for a review period from the user's own tasks. */
function reviewStats_(tasks, start, end, toLocalDate, todayIso, nowHHmm) {
  var s = { completed: 0, open: 0, overdue: 0, cancelledOrSkipped: 0, actualMinutes: 0, missingActual: 0, completedTitles: [], openTitles: [] };
  tasks.forEach(function (t) {
    if (t.archived_at || t.item_type === 'goal') return;
    var d = t.due_date || t.start_date;
    var completedLocal = t.completed_at ? toLocalDate(t.completed_at) : '';
    if (t.status === 'completed' && completedLocal >= start && completedLocal <= end) {
      s.completed += 1;
      if (t.actual_minutes === null || t.actual_minutes === undefined) s.missingActual += 1; else s.actualMinutes += t.actual_minutes;
      if (s.completedTitles.length < 20) s.completedTitles.push(t.title);
    }
    if (!d || d < start || d > end) return;
    if (t.status === 'cancelled' || t.status === 'skipped') s.cancelledOrSkipped += 1;
    if (ACTIVE_STATUSES.indexOf(t.status) !== -1) {
      s.open += 1;
      if (isOverdue_(t, todayIso, nowHHmm)) s.overdue += 1;
      if (s.openTitles.length < 20) s.openTitles.push(t.title);
    }
  });
  return s;
}

function getReview_(ctx, type, date) {
  oneOf_(type, REVIEW_TYPES, 'Review type');
  var p = reviewPeriod_(type, date);
  var now = localNow_();
  var row = null;
  readAll_(openTable_(ctx.ss, 'Reviews')).forEach(function (r) { if (r.period_type === type && r.period_start === p.start) row = r; });
  return {
    type: type, start: p.start, end: p.end,
    stats: reviewStats_(loadTasks_(ctx.ss).rows, p.start, p.end, localDateOf_, now.date, now.time),
    review: row ? { reflection: row.reflection, wins: row.wins, nextPriorities: row.next_priorities, version: row.version || 1, updatedAt: row.updated_at } : null
  };
}

function saveReview_(ctx, input, requestId, expectedVersion) {
  var p = whitelist_(input, ['type', 'date', 'reflection', 'wins', 'nextPriorities'], 'Review');
  var type = oneOf_(p.type, REVIEW_TYPES, 'Review type');
  var period = reviewPeriod_(type, optionalDate_(p.date, 'Date') || localNow_().date);
  var rec = {
    reflection: cleanText_(p.reflection === undefined ? '' : p.reflection, { label: 'Reflection', max: 5000, multiline: true }),
    wins: cleanText_(p.wins === undefined ? '' : p.wins, { label: 'Wins', max: 5000, multiline: true }),
    next_priorities: cleanText_(p.nextPriorities === undefined ? '' : p.nextPriorities, { label: 'Next priorities', max: 5000, multiline: true })
  };
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'saveReview', { t: type, s: period.start, rec: rec, v: expectedVersion || null }, function () {
      var table = openTable_(ctx.ss, 'Reviews');
      var row = null;
      readAll_(table).forEach(function (r) { if (r.period_type === type && r.period_start === period.start) row = r; });
      var now = nowIso_();
      if (!row) {
        appendRecords_(table, [Object.assign({ review_id: newId_(), period_type: type, period_start: period.start, period_end: period.end,
          created_at: now, updated_at: now, version: 1 }, rec)]);
      } else {
        if (expectedVersion && (row.version || 1) !== intInRange_(expectedVersion, 1, 1e9, 'Version')) {
          fail_(ERR.CONFLICT, 'This review was changed in another window. Reload it.');
        }
        rec.updated_at = now;
        rec.version = (row.version || 1) + 1;
        updateRecordCells_(table, row._row, rec);
      }
      return { entityId: type + ':' + period.start, result: { ok: true } };
    });
  });
  return getReview_(ctx, type, period.start);
}

/* ---------- Daily top three (Settings key top3:YYYY-MM-DD) ---------- */

function getTop3_(settings, date) {
  var ids = parseJsonArray_(settings['top3:' + date]);
  return ids.filter(function (x) { return typeof x === 'string'; }).slice(0, 3);
}

function setTop3_(ctx, date, ids, requestId) {
  var d = optionalDate_(date, 'Date');
  if (!d) fail_(ERR.VALIDATION, 'Date is required.');
  if (!Array.isArray(ids) || ids.length > 3) fail_(ERR.VALIDATION, 'Choose up to three priorities.');
  var own = {};
  loadTasks_(ctx.ss).rows.forEach(function (t) { if (!t.archived_at) own[t.task_id] = true; });
  var clean = [];
  ids.forEach(function (id) {
    if (typeof id !== 'string' || !own[id]) fail_(ERR.NOT_FOUND, 'Activity not found.');
    if (clean.indexOf(id) === -1) clean.push(id);
  });
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'setTop3', { d: d, ids: clean }, function () {
      var v = {}; v['top3:' + d] = JSON.stringify(clean);
      writeSettings_(ctx.ss, v);
      return { entityId: 'top3:' + d, result: { ok: true } };
    });
  });
  return { date: d, ids: clean };
}

/** Move the given overdue/open activities to a date (same tasks, times kept). */
function carryForward_(ctx, ids, toDate, requestId) {
  var d = optionalDate_(toDate, 'Date');
  if (!d) fail_(ERR.VALIDATION, 'Choose a date.');
  if (!Array.isArray(ids) || !ids.length || ids.length > 100) fail_(ERR.VALIDATION, 'Choose 1 to 100 activities.');
  var ref = withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'carryForward', { ids: ids, d: d }, function () {
      var data = loadTasks_(ctx.ss);
      var moved = 0;
      ids.forEach(function (id) {
        var row = findTask_(data.rows, id);
        if (row.archived_at || ACTIVE_STATUSES.indexOf(row.status) === -1) return;
        var span = itemSpan_(row);
        var len = span.start && span.end ? Math.round((Date.UTC(+span.end.slice(0, 4), +span.end.slice(5, 7) - 1, +span.end.slice(8, 10)) -
          Date.UTC(+span.start.slice(0, 4), +span.start.slice(5, 7) - 1, +span.start.slice(8, 10))) / 86400000) : 0;
        var changes = { start_date: d, due_date: addDaysIso_(d, len) };
        var diff = diffFields_(row, changes);
        applyTaskChange_(data.table, row, changes);
        logActivity_(ctx.ss, id, 'carry_forward', diff.oldV, diff.newV, requestId);
        moved += 1;
      });
      return { entityId: 'carry:' + d, result: { taskId: ids[0], moved: moved } };
    });
  });
  var out = mutationResult_(ctx.ss, ref.taskId);
  out.moved = ref.moved;
  return out;
}
