/**
 * LifePlanner OS — Tasks.gs
 * Sprint 2: activities (tasks and events) — validation, create/edit, status,
 * reschedule/carry-forward, archive/restore, activity log, planner lists and
 * the read-only summary. Goals (Goals tab) arrive in Sprint 3.
 */

var TASK_STATUSES = Object.freeze(['pending', 'in_progress', 'completed', 'skipped', 'cancelled']);
var ACTIVE_STATUSES = Object.freeze(['pending', 'in_progress']);
var ITEM_TYPES = Object.freeze(['task', 'event']); // 'goal' -> Goals tab (Sprint 3)
var HORIZONS = Object.freeze(['daily', 'weekly', 'monthly', 'annual']);
var PRIORITIES = Object.freeze(['low', 'normal', 'high']);
var TASK_LIMITS = Object.freeze({ PROJECT: 100, VENUE: 200, URL: 500, NOTES: 5000, MINUTES_MAX: 10080, LIST_MAX: 500 });

var TASK_FIELDS = Object.freeze([
  'title', 'itemType', 'categoryId', 'project', 'horizon', 'unscheduled', 'startDate', 'endDate',
  'allDay', 'startTime', 'endTime', 'venue', 'meetingUrl', 'priority', 'status',
  'estimatedMinutes', 'actualMinutes', 'notes', 'completionNotes', 'parentGoalId', 'tagIds'
]);
var SAVE_EXTRA_FIELDS = Object.freeze(['repeat', 'scope']);

/* ===================== Pure helpers (unit-tested) ===================== */

/** Date used for planning: start date for events, due date for tasks (Section B). */
function effectiveDate_(t) {
  if (t.item_type === 'event') return t.start_date || t.due_date || '';
  return t.due_date || t.start_date || '';
}

/** First and last calendar date an item occupies (multi-day aware). */
function itemSpan_(t) {
  var s = t.start_date || t.due_date || '';
  var e = t.due_date || t.start_date || '';
  if (s && e && e < s) e = s;
  return { start: s, end: e };
}

/** Derived overdue state — never persisted (Section E). Unscheduled items are never overdue. */
function isOverdue_(t, todayIso, nowHHmm) {
  if (ACTIVE_STATUSES.indexOf(t.status) === -1) return false;
  var d = t.due_date || t.start_date;
  if (!d || !isIsoDate_(d)) return false;
  if (d < todayIso) return true;
  if (d > todayIso) return false;
  if (parseBool_(t.all_day)) return false;
  var dueTime = t.end_time || t.start_time;
  return !!(dueTime && isIsoTime_(dueTime) && dueTime < nowHHmm);
}

function optionalMinutes_(v, label) {
  if (v === undefined || v === null || v === '') return null; // blank = unknown, not zero
  return intInRange_(v, 0, TASK_LIMITS.MINUTES_MAX, label);
}

function optionalDate_(v, label) {
  if (v === undefined || v === null || v === '') return '';
  if (!isIsoDate_(v)) fail_(ERR.VALIDATION, label + ' must be a valid date.');
  return v;
}

function optionalTime_(v, label) {
  if (v === undefined || v === null || v === '') return '';
  if (!isIsoTime_(v)) fail_(ERR.VALIDATION, label + ' must be a valid time (HH:mm).');
  return v;
}

function optionalUrl_(v) {
  var s = cleanText_(v === undefined ? '' : v, { label: 'Meeting link', max: TASK_LIMITS.URL });
  if (!s) return '';
  if (!/^https?:\/\/[^\s<>"']+$/i.test(s)) fail_(ERR.VALIDATION, 'Meeting link must start with https:// (or http://).');
  return s;
}

/**
 * Validate a task DTO from the browser into Task record fields (pure).
 * @param {Object} input whitelisted DTO
 * @param {string[]} categoryIds active category IDs of this workspace
 */
function validateTaskInput_(input, categoryIds, goalIds, tagIds) {
  var p = whitelist_(input, TASK_FIELDS, 'Activity');
  var rec = {};
  rec.title = cleanText_(p.title, { label: 'Title', required: true, max: LIMITS.TITLE });
  rec.item_type = oneOf_(p.itemType === undefined ? 'task' : p.itemType, ITEM_TYPES, 'Type');
  rec.horizon = oneOf_(p.horizon === undefined ? 'daily' : p.horizon, HORIZONS, 'Planning horizon');
  rec.priority = oneOf_(p.priority === undefined ? 'normal' : p.priority, PRIORITIES, 'Priority');
  rec.status = oneOf_(p.status === undefined ? 'pending' : p.status, TASK_STATUSES, 'Status');
  var cat = p.categoryId === undefined || p.categoryId === null ? '' : String(p.categoryId);
  if (cat && categoryIds.indexOf(cat) === -1) fail_(ERR.VALIDATION, 'Category is not valid.');
  rec.category_id = cat;
  var goal = p.parentGoalId ? String(p.parentGoalId) : '';
  if (goal && (!goalIds || goalIds.indexOf(goal) === -1)) fail_(ERR.VALIDATION, 'Linked goal is not valid.');
  rec.parent_goal_id = goal;
  if (p.tagIds !== undefined) rec.tag_ids_json = JSON.stringify(validateTagIdList_(p.tagIds, tagIds || []));
  rec.project = cleanText_(p.project === undefined ? '' : p.project, { label: 'Project', max: TASK_LIMITS.PROJECT });
  rec.venue = cleanText_(p.venue === undefined ? '' : p.venue, { label: 'Venue', max: TASK_LIMITS.VENUE });
  rec.meeting_url = optionalUrl_(p.meetingUrl);
  rec.notes = cleanText_(p.notes === undefined ? '' : p.notes, { label: 'Notes', max: TASK_LIMITS.NOTES, multiline: true });
  rec.completion_notes = cleanText_(p.completionNotes === undefined ? '' : p.completionNotes, { label: 'Completion notes', max: TASK_LIMITS.NOTES, multiline: true });
  rec.estimated_minutes = optionalMinutes_(p.estimatedMinutes, 'Estimated minutes');
  rec.actual_minutes = optionalMinutes_(p.actualMinutes, 'Actual minutes');

  var unscheduled = p.unscheduled === true;
  var allDay = p.allDay === true;
  var startDate = optionalDate_(p.startDate, 'Date');
  var endDate = optionalDate_(p.endDate, 'Until date');
  var startTime = optionalTime_(p.startTime, 'Start time');
  var endTime = optionalTime_(p.endTime, 'End time');

  if (unscheduled) {
    startDate = ''; endDate = ''; startTime = ''; endTime = ''; allDay = false;
  } else {
    if (!startDate) fail_(ERR.VALIDATION, 'Choose a date, or tick "No date yet".');
    if (endDate && endDate < startDate) fail_(ERR.VALIDATION, 'The "until" date cannot be before the start date.');
    if (allDay) { startTime = ''; endTime = ''; }
    if (endTime && !startTime) fail_(ERR.VALIDATION, 'Add a start time before the end time.');
    var sameDay = !endDate || endDate === startDate;
    if (sameDay && startTime && endTime && endTime <= startTime) {
      fail_(ERR.VALIDATION, 'End time must be after start time (or set an "until" date for overnight items).');
    }
  }
  rec.start_date = startDate;
  rec.due_date = unscheduled ? '' : (endDate || startDate);
  rec.all_day = allDay;
  rec.start_time = startTime;
  rec.end_time = endTime;
  return rec;
}

/** Monday-based week containing iso (week starts Monday, Section B). */
function weekRange_(iso) {
  var d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), 12));
  var offset = (d.getUTCDay() + 6) % 7; // Monday=0 ... Sunday=6
  var start = addDaysIso_(iso, -offset);
  return { from: start, to: addDaysIso_(start, 6) };
}

function rangeFor_(view, anchorIso) {
  if (!isIsoDate_(anchorIso)) fail_(ERR.VALIDATION, 'Invalid date.');
  var y = +anchorIso.slice(0, 4), m = +anchorIso.slice(5, 7);
  if (view === 'day') return { from: anchorIso, to: anchorIso };
  if (view === 'week') return weekRange_(anchorIso);
  if (view === 'month') return { from: anchorIso.slice(0, 8) + '01', to: anchorIso.slice(0, 8) + pad2_(daysInMonth_(y, m)) };
  if (view === 'year') return { from: y + '-01-01', to: y + '-12-31' };
  fail_(ERR.VALIDATION, 'Unknown view.');
}

function overlaps_(t, from, to) {
  var span = itemSpan_(t);
  return !!span.start && span.start <= to && span.end >= from;
}

function sortItems_(a, b) {
  var ad = itemSpan_(a).start, bd = itemSpan_(b).start;
  if (ad !== bd) return ad < bd ? -1 : 1;
  var at = parseBool_(a.all_day) ? '' : (a.start_time || '99:99');
  var bt = parseBool_(b.all_day) ? '' : (b.start_time || '99:99');
  if (at !== bt) return at < bt ? -1 : 1;
  return a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0;
}

/** Record -> safe client object (no row numbers, no storage IDs). */
function toClientTask_(t, todayIso, nowHHmm) {
  return {
    id: t.task_id, title: t.title, itemType: t.item_type, categoryId: t.category_id, project: t.project,
    horizon: t.horizon, startDate: t.start_date, endDate: t.due_date && t.due_date !== t.start_date ? t.due_date : '',
    dueDate: t.due_date, seriesId: t.series_id || '', originalDate: slotDate_(t.original_slot_key),
    parentGoalId: t.parent_goal_id || '', tagIds: parseJsonArray_(t.tag_ids_json), unscheduled: !t.start_date && !t.due_date, allDay: parseBool_(t.all_day),
    startTime: t.start_time, endTime: t.end_time, venue: t.venue, meetingUrl: t.meeting_url, priority: t.priority,
    status: t.status, estimatedMinutes: t.estimated_minutes, actualMinutes: t.actual_minutes, notes: t.notes,
    completionNotes: t.completion_notes, completedAt: t.completed_at || '', archived: !!t.archived_at,
    overdue: todayIso ? isOverdue_(t, todayIso, nowHHmm) : false,
    createdAt: t.created_at, updatedAt: t.updated_at, version: t.version || 1
  };
}

/**
 * Pure summary for the planner header cards.
 * @param {function(string):string} toLocalDate converts a UTC ISO timestamp to local YYYY-MM-DD
 */
function summarizeTasks_(tasks, todayIso, nowHHmm, toLocalDate) {
  var weekEnd = addDaysIso_(todayIso, 7);
  var s = { dueToday: 0, completedToday: 0, overdue: 0, upcoming7: 0, unscheduled: 0, total: 0 };
  tasks.forEach(function (t) {
    if (t.archived_at) return;
    if (t.item_type === 'goal') return; // goals live in Goals; never double-count
    if (TASK_STATUSES.indexOf(t.status) === -1) return;
    if (t.status === 'cancelled' || t.status === 'skipped') return;
    s.total += 1;
    var d = effectiveDate_(t);
    if (!d) {
      if (ACTIVE_STATUSES.indexOf(t.status) !== -1) s.unscheduled += 1;
    } else {
      if (d === todayIso) s.dueToday += 1;
      if (d > todayIso && d <= weekEnd && ACTIVE_STATUSES.indexOf(t.status) !== -1) s.upcoming7 += 1;
    }
    if (t.status === 'completed' && t.completed_at && toLocalDate(t.completed_at) === todayIso) s.completedToday += 1;
    if (isOverdue_(t, todayIso, nowHHmm)) s.overdue += 1;
  });
  return s;
}

function localDateOf_(isoTimestamp) {
  return Utilities.formatDate(new Date(isoTimestamp), APP.TIMEZONE, 'yyyy-MM-dd');
}

/** Today's schedule (multi-day items included while they span today). */
function todaysItems_(tasks, todayIso, nowHHmm) {
  return tasks.filter(function (t) {
    return !t.archived_at && t.item_type !== 'goal' && overlaps_(t, todayIso, todayIso) &&
      t.status !== 'cancelled' && t.status !== 'skipped';
  }).sort(sortItems_).slice(0, 50).map(function (t) { return toClientTask_(t, todayIso, nowHHmm); });
}

/** Distinct recent venues from the user's own history (suggestions, Section B). */
function recentVenues_(tasks) {
  var seen = {};
  var out = [];
  tasks.slice().sort(function (a, b) { return a.updated_at < b.updated_at ? 1 : -1; }).forEach(function (t) {
    var v = (t.venue || '').trim();
    var k = v.toLowerCase();
    if (v && !seen[k] && out.length < 30) { seen[k] = true; out.push(v); }
  });
  return out;
}

/** Fields that differ, for the activity log (old/new values). */
function diffFields_(before, after) {
  var oldV = {}, newV = {};
  Object.keys(after).forEach(function (k) {
    var a = before ? before[k] : undefined;
    var b = after[k];
    if (String(a === null || a === undefined ? '' : a) !== String(b === null || b === undefined ? '' : b)) {
      if (before) oldV[k] = a === undefined ? '' : a;
      newV[k] = b;
    }
  });
  return { oldV: oldV, newV: newV };
}

/* ===================== Repository-backed operations ===================== */

function loadTasks_(ss) {
  var table = openTable_(ss, 'Tasks');
  return { table: table, rows: readAll_(table) };
}

function findTask_(rows, id) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(id)) fail_(ERR.NOT_FOUND, 'Activity not found.');
  for (var i = 0; i < rows.length; i++) if (rows[i].task_id === id) return rows[i];
  fail_(ERR.NOT_FOUND, 'Activity not found.'); // same answer for missing and foreign IDs
}

function activeCategoryIds_(ss) {
  return readAll_(openTable_(ss, 'Categories')).filter(function (c) { return c.active; }).map(function (c) { return c.category_id; });
}

function logActivity_(ss, taskId, action, oldV, newV, requestId) {
  try {
    appendRecords_(openTable_(ss, 'ActivityLog'), [{
      log_id: newId_(), task_id: taskId, goal_id: '', action: action, changed_at: nowIso_(),
      old_values_json: JSON.stringify(oldV || {}), new_values_json: JSON.stringify(newV || {}), request_id: requestId
    }]);
  } catch (e) {
    // Secondary write: the activity itself is already saved; never fail the user's change for the log.
    try { console.error('LifePlanner activity log write failed: ' + (e && e.name)); } catch (x) { /* ignore */ }
  }
}

/** Build the standard mutation response: the task plus refreshed header numbers. */
function mutationResult_(ss, taskId) {
  var now = localNow_();
  var rows = loadTasks_(ss).rows;
  var t = null;
  for (var i = 0; i < rows.length; i++) if (rows[i].task_id === taskId) { t = rows[i]; break; }
  return {
    task: t ? toClientTask_(t, now.date, now.time) : null,
    summary: summarizeTasks_(rows, now.date, now.time, localDateOf_),
    todayItems: todaysItems_(rows, now.date, now.time),
    venues: recentVenues_(rows)
  };
}

function checkVersion_(row, expectedVersion) {
  var expected = intInRange_(expectedVersion, 1, 1e9, 'Version');
  if ((row.version || 1) !== expected) {
    fail_(ERR.CONFLICT, 'This activity was changed in another window. Reload it to see the latest version.');
  }
}

/** Write changes to an existing row and bump version + updated_at. */
function applyTaskChange_(table, row, changes) {
  changes.updated_at = nowIso_();
  changes.version = (row.version || 1) + 1;
  updateRecordCells_(table, row._row, changes);
}

function saveTask_(ctx, input, requestId, expectedVersion, taskId) {
  var raw = whitelist_(input, TASK_FIELDS.concat(SAVE_EXTRA_FIELDS), 'Activity');
  var repeatInput = raw.repeat;
  var scope = raw.scope === undefined ? 'this' : oneOf_(raw.scope, ['this', 'future'], 'Change scope');
  delete raw.repeat; delete raw.scope;
  var rec = validateTaskInput_(raw, activeCategoryIds_(ctx.ss), activeGoalIds_(ctx.ss), activeTagIds_(ctx.ss));
  var rule = validateRule_(repeatInput, rec.start_date);
  if (repeatInput && repeatInput.frequency && repeatInput.frequency !== 'none' && !rec.start_date) {
    fail_(ERR.VALIDATION, 'A repeating activity needs a date.');
  }
  var isNew = !taskId;
  var newId = isNew ? newId_() : taskId;
  var ref = withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, isNew ? 'createTask' : 'updateTask',
      { id: taskId || null, rec: rec, rule: rule, scope: scope, v: expectedVersion || null }, function () {
      var data = loadTasks_(ctx.ss);
      var now = nowIso_();
      if (isNew && rule) {
        var seriesId = createSeries_(ctx.ss, rule, rec);
        generateOccurrences_(ctx.ss, generationTarget_(localNow_().date, rule.startDate));
        var first = null;
        loadTasks_(ctx.ss).rows.forEach(function (t) {
          if (t.series_id === seriesId && (!first || t.start_date < first.start_date)) first = t;
        });
        logActivity_(ctx.ss, first ? first.task_id : '', 'create_series', null, { series_id: seriesId, rule: describeRule_(rule) }, requestId);
        return { entityId: seriesId, result: { taskId: first ? first.task_id : null, seriesId: seriesId } };
      }
      if (isNew) {
        rec.completed_at = rec.status === 'completed' ? now : '';
        var full = Object.assign({
          task_id: newId, series_id: '', original_slot_key: '', tag_ids_json: '[]',
          reminder_offset_minutes: null, created_at: now, updated_at: now, archived_at: '', version: 1
        }, rec);
        appendRecords_(data.table, [full]);
        logActivity_(ctx.ss, newId, 'create', null, rec, requestId);
        return { entityId: newId, result: { taskId: newId } };
      }
      var row = findTask_(data.rows, taskId);
      if (row.archived_at) fail_(ERR.VALIDATION, 'Restore this activity before editing it.');
      checkVersion_(row, expectedVersion);
      if (rec.status === 'completed' && row.status !== 'completed') rec.completed_at = now;
      else if (rec.status !== 'completed') rec.completed_at = '';
      if (scope === 'future' && row.series_id) {
        // Split: old series ends before this occurrence's ORIGINAL slot; history untouched.
        var split = slotDate_(row.original_slot_key) || row.start_date;
        var archivedCount = endSeriesBefore_(ctx.ss, row.series_id, split, row.task_id);
        var newRule = rule;
        if (repeatInput === undefined) {
          newRule = ruleFromRow_(findSeries_(ctx.ss, row.series_id).row);
          newRule.startDate = rec.start_date || split;
          newRule.count = null;
        }
        var changes = rec;
        if (newRule && rec.start_date) {
          newRule.startDate = rec.start_date;
          var newSeries = createSeries_(ctx.ss, newRule, rec);
          changes = Object.assign({}, rec, { series_id: newSeries, original_slot_key: slotKey_(newSeries, rec.start_date) });
          applyTaskChange_(loadTasks_(ctx.ss).table, row, changes);
          generateOccurrences_(ctx.ss, generationTarget_(localNow_().date, rec.start_date));
        } else {
          applyTaskChange_(data.table, row, changes);
        }
        logActivity_(ctx.ss, taskId, 'update_series_future', { series_id: row.series_id }, { archived_future: archivedCount, rule: describeRule_(newRule) }, requestId);
        return { entityId: taskId, result: { taskId: taskId } };
      }
      var d = diffFields_(row, rec);
      applyTaskChange_(data.table, row, rec);
      logActivity_(ctx.ss, taskId, 'update', d.oldV, d.newV, requestId);
      return { entityId: newId, result: { taskId: newId } };
    }, {
      entityId: newId,
      recover: isNew && !rule ? function (id) {
        var rows = loadTasks_(ctx.ss).rows;
        for (var i = 0; i < rows.length; i++) if (rows[i].task_id === id) return { taskId: id };
        return null;
      } : null
    });
  });
  return mutationResult_(ctx.ss, ref.taskId);
}

/** Complete / undo / start / skip / cancel one activity. */
function setTaskStatus_(ctx, taskId, status, details, expectedVersion, requestId) {
  oneOf_(status, TASK_STATUSES, 'Status');
  var d = whitelist_(details || {}, ['actualMinutes', 'completionNotes'], 'Details');
  var actual = optionalMinutes_(d.actualMinutes, 'Actual minutes');
  var notes = cleanText_(d.completionNotes === undefined ? '' : d.completionNotes, { label: 'Completion notes', max: TASK_LIMITS.NOTES, multiline: true });
  var ref = withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'setTaskStatus', { id: taskId, status: status, actual: actual, notes: notes, v: expectedVersion }, function () {
      var data = loadTasks_(ctx.ss);
      var row = findTask_(data.rows, taskId);
      if (row.archived_at) fail_(ERR.VALIDATION, 'Restore this activity first.');
      checkVersion_(row, expectedVersion);
      var changes = { status: status };
      if (status === 'completed') {
        changes.completed_at = row.status === 'completed' && row.completed_at ? row.completed_at : nowIso_();
        if (actual !== null) changes.actual_minutes = actual;
        if (notes) changes.completion_notes = notes;
      } else {
        changes.completed_at = '';
      }
      var diff = diffFields_(row, changes);
      applyTaskChange_(data.table, row, changes);
      logActivity_(ctx.ss, taskId, 'status:' + status, diff.oldV, diff.newV, requestId);
      return { entityId: taskId, result: { taskId: taskId } };
    });
  });
  return mutationResult_(ctx.ss, ref.taskId);
}

/** Reschedule / carry forward the SAME activity (never duplicates). */
function rescheduleTask_(ctx, taskId, dates, expectedVersion, requestId) {
  var p = whitelist_(dates, ['startDate', 'endDate', 'startTime', 'endTime', 'allDay', 'unscheduled'], 'New date');
  var ref = withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'rescheduleTask', { id: taskId, p: p, v: expectedVersion }, function () {
      var data = loadTasks_(ctx.ss);
      var row = findTask_(data.rows, taskId);
      if (row.archived_at) fail_(ERR.VALIDATION, 'Restore this activity first.');
      checkVersion_(row, expectedVersion);
      // Re-validate the date fields using the same rules as the form.
      var current = toClientTask_(row);
      var merged = {
        title: row.title || 'x', unscheduled: p.unscheduled === true,
        startDate: p.startDate !== undefined ? p.startDate : current.startDate,
        endDate: p.endDate !== undefined ? p.endDate : current.endDate,
        startTime: p.startTime !== undefined ? p.startTime : current.startTime,
        endTime: p.endTime !== undefined ? p.endTime : current.endTime,
        allDay: p.allDay !== undefined ? p.allDay === true : current.allDay
      };
      var v = validateTaskInput_(merged, []);
      var changes = { start_date: v.start_date, due_date: v.due_date, start_time: v.start_time, end_time: v.end_time, all_day: v.all_day };
      var diff = diffFields_(row, changes);
      applyTaskChange_(data.table, row, changes);
      logActivity_(ctx.ss, taskId, 'reschedule', diff.oldV, diff.newV, requestId);
      return { entityId: taskId, result: { taskId: taskId } };
    });
  });
  return mutationResult_(ctx.ss, ref.taskId);
}

/** Archive hides from lists (history kept); restore brings it back. No hard delete. */
function setArchived_(ctx, taskId, archived, expectedVersion, requestId) {
  var ref = withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, archived ? 'archiveTask' : 'restoreTask', { id: taskId, v: expectedVersion }, function () {
      var data = loadTasks_(ctx.ss);
      var row = findTask_(data.rows, taskId);
      checkVersion_(row, expectedVersion);
      var changes = { archived_at: archived ? nowIso_() : '' };
      applyTaskChange_(data.table, row, changes);
      logActivity_(ctx.ss, taskId, archived ? 'archive' : 'restore', { archived_at: row.archived_at }, changes, requestId);
      return { entityId: taskId, result: { taskId: taskId } };
    });
  });
  return mutationResult_(ctx.ss, ref.taskId);
}

/** Archived activities, newest archived first (for the "Archived items" view). */
function listArchivedTasks_(ctx, query) {
  var q = whitelist_(query || {}, ['search', 'page'], 'Query');
  var search = cleanText_(q.search === undefined ? '' : q.search, { label: 'Search', max: 100 }).toLowerCase();
  var page = q.page === undefined ? 1 : intInRange_(q.page, 1, 10000, 'Page');
  var now = localNow_();
  var rows = loadTasks_(ctx.ss).rows.filter(function (t) {
    return t.archived_at && t.item_type !== 'goal' &&
      (!search || (t.title + ' ' + (t.venue || '') + ' ' + (t.notes || '')).toLowerCase().indexOf(search) !== -1);
  }).sort(function (a, b) { return a.archived_at < b.archived_at ? 1 : -1; });
  var size = LIMITS.PAGE_SIZE_DEFAULT;
  return {
    total: rows.length, page: page, pages: Math.max(1, Math.ceil(rows.length / size)),
    items: rows.slice((page - 1) * size, page * size).map(function (t) {
      var c = toClientTask_(t, now.date, now.time);
      c.archivedAt = t.archived_at;
      return c;
    })
  };
}

/**
 * Permanently delete ONE activity that is already archived (two-step safety).
 * Removes its Tasks row and unlinks its documents (files stay in Drive).
 * A deleted repeat occurrence is not regenerated (generation only moves forward).
 * The activity log keeps a minimal "deleted" entry for the audit trail.
 */
function deleteTaskPermanently_(ctx, taskId, expectedVersion, requestId) {
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'deleteTaskPermanently', { id: taskId, v: expectedVersion }, function () {
      var data = loadTasks_(ctx.ss);
      var row = findTask_(data.rows, taskId);
      if (!row.archived_at) fail_(ERR.VALIDATION, 'Archive this activity first. Only archived activities can be deleted permanently.');
      checkVersion_(row, expectedVersion);
      var links = loadLinks_(ctx.ss);
      var now = nowIso_();
      links.rows.forEach(function (l) {
        if (!l.archived_at && l.entity_type === 'task' && l.entity_id === taskId) updateRecordCells_(links.table, l._row, { archived_at: now });
      });
      deleteRecordRow_(data.table, row._row);
      logActivity_(ctx.ss, taskId, 'delete_permanent', null, { title_removed: true }, requestId);
      return { entityId: taskId, result: { taskId: taskId, deleted: true } };
    }, { entityId: taskId, recover: function (id) {
      return loadTasks_(ctx.ss).rows.some(function (t) { return t.task_id === id; }) ? null : { taskId: id, deleted: true };
    } });
  });
  var out = mutationResult_(ctx.ss, taskId);
  out.deleted = true;
  return out;
}

/** Planner list for a Day/Week/Month/Year window, plus overdue and unscheduled backlog. */
function listTasks_(ctx, query) {
  var q = whitelist_(query || {}, ['view', 'date', 'includeArchived'], 'Query');
  var view = oneOf_(q.view === undefined ? 'day' : q.view, ['day', 'week', 'month', 'year'], 'View');
  var now = localNow_();
  var range = rangeFor_(view, q.date === undefined ? now.date : q.date);
  var includeArchived = q.includeArchived === true;
  var gen = ensureOccurrences_(ctx.ss, range.to);
  var rows = loadTasks_(ctx.ss).rows.filter(function (t) {
    return t.item_type !== 'goal' && (includeArchived || !t.archived_at);
  });
  var inRange = rows.filter(function (t) { return overlaps_(t, range.from, range.to); }).sort(sortItems_);
  var truncated = inRange.length > TASK_LIMITS.LIST_MAX;
  var overdue = rows.filter(function (t) { return !t.archived_at && isOverdue_(t, now.date, now.time); }).sort(sortItems_).slice(0, 100);
  var backlog = rows.filter(function (t) {
    return !t.archived_at && !t.start_date && !t.due_date && ACTIVE_STATUSES.indexOf(t.status) !== -1;
  }).sort(function (a, b) { return a.created_at < b.created_at ? -1 : 1; }).slice(0, 100);
  var counts = linkCounts_(ctx.ss);
  var map = function (t) { var c = toClientTask_(t, now.date, now.time); c.attachments = counts['task:' + t.task_id] || 0; return c; };
  return {
    view: view, from: range.from, to: range.to, today: now.date,
    items: inRange.slice(0, TASK_LIMITS.LIST_MAX).map(map), truncated: truncated, total: inRange.length,
    overdue: overdue.map(map), backlog: backlog.map(map),
    top3: view === 'day' ? getTop3_(readSettings_(ctx.ss), range.from) : [],
    generationIncomplete: gen.incomplete
  };
}

function getTask_(ctx, taskId) {
  var now = localNow_();
  var t = toClientTask_(findTask_(loadTasks_(ctx.ss).rows, taskId), now.date, now.time);
  t.series = seriesInfo_(ctx.ss, t.seriesId);
  return t;
}
