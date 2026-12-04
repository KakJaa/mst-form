/**
 * WorkPlanner v2 — Tasks.gs (Module 1: My Tasks)
 * A fast daily work checklist. No planning horizon. Sections: Overdue, Today,
 * Upcoming, Unscheduled, Completed. Overdue is derived (never stored).
 * Today's progress = completed eligible tasks due today / eligible tasks due
 * today × 100 (eligible excludes cancelled, archived, deleted); no tasks → null.
 * Legacy v1 rows: item_type 'event' and rows with migrated_to are not tasks.
 */

var TASK_STATUSES = Object.freeze(['pending', 'in_progress', 'completed', 'cancelled']);
var LEGACY_STATUSES = Object.freeze(['skipped']); // v1 occurrences; read as cancelled
var ACTIVE_STATUSES = Object.freeze(['pending', 'in_progress']);
var PRIORITIES = Object.freeze(['low', 'normal', 'high']);
var TASK_FIELDS = Object.freeze(['title', 'description', 'startDate', 'dueDate', 'dueTime', 'unscheduled', 'categoryId', 'tagIds',
  'priority', 'status', 'notes', 'projectId', 'activityId', 'references']);
var SAVE_EXTRA_FIELDS = Object.freeze(['repeat', 'scope']);
var TASK_LIMITS = Object.freeze({ URL: 500, NOTES: 5000, DESCRIPTION: 2000, SECTION_MAX: 200, MINUTES_MAX: 10080 });

/* ===================== Pure helpers (unit-tested) ===================== */

/** Due date of a task (legacy rows may only have start_date). */
function effectiveDate_(t) {
  if (t.item_type === 'event') return t.start_date || t.due_date || '';
  return t.due_date || t.start_date || '';
}

function itemSpan_(t) {
  var s = t.start_date || t.due_date || '';
  var e = t.due_date || t.start_date || '';
  if (s && e && e < s) e = s;
  return { start: s, end: e };
}

function isActiveStatus_(s) { return ACTIVE_STATUSES.indexOf(s) !== -1; }

/** Derived overdue: active task whose due date (and optional due time) has passed. */
function isOverdue_(t, todayIso, nowHHmm) {
  if (!isActiveStatus_(t.status)) return false;
  var d = t.due_date || t.start_date;
  if (!d || !isIsoDate_(d)) return false;
  if (d < todayIso) return true;
  if (d > todayIso) return false;
  if (parseBool_(t.all_day)) return false;
  var dueTime = t.due_time || t.end_time || t.start_time;
  return !!(dueTime && isIsoTime_(dueTime) && dueTime < nowHHmm);
}

function optionalMinutes_(v, label) {
  if (v === undefined || v === null || v === '') return null;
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
  var s = cleanText_(v === undefined ? '' : v, { label: 'Link', max: TASK_LIMITS.URL });
  if (!s) return '';
  if (!/^https?:\/\/[^\s<>"']+$/i.test(s)) fail_(ERR.VALIDATION, 'Links must start with https:// (or http://).');
  return s;
}

/** Is this Tasks row a real "My Tasks" item? */
function isMyTaskRow_(t) {
  return t.item_type !== 'event' && t.item_type !== 'goal' && t.migrated_to !== 'activity' && !t.deleted_at;
}

/**
 * Validate a My Tasks DTO into Task columns (pure).
 * @param {Object} ids {categories, tags, projects, activities} allowed id lists
 */
function validateTaskInput_(input, ids) {
  ids = ids || {};
  var p = whitelist_(input, TASK_FIELDS, 'Task');
  var rec = {};
  rec.title = cleanText_(p.title, { label: 'Task title', required: true, max: LIMITS.TITLE });
  rec.description = cleanText_(p.description === undefined ? '' : p.description, { label: 'Description', max: TASK_LIMITS.DESCRIPTION, multiline: true });
  rec.notes = cleanText_(p.notes === undefined ? '' : p.notes, { label: 'Notes', max: TASK_LIMITS.NOTES, multiline: true });
  rec.priority = oneOf_(p.priority === undefined ? 'normal' : p.priority, PRIORITIES, 'Priority');
  rec.status = oneOf_(p.status === undefined ? 'pending' : p.status, TASK_STATUSES, 'Status');
  var cat = p.categoryId ? String(p.categoryId) : '';
  if (cat && (ids.categories || []).indexOf(cat) === -1) fail_(ERR.VALIDATION, 'Category is not valid.');
  rec.category_id = cat;
  if (p.tagIds !== undefined) rec.tag_ids_json = JSON.stringify(validateTagIdList_(p.tagIds, ids.tags || []));
  var proj = p.projectId ? String(p.projectId) : '';
  if (proj && (ids.projects || []).indexOf(proj) === -1) fail_(ERR.VALIDATION, 'Linked project is not valid.');
  rec.project_id = proj;
  var act = p.activityId ? String(p.activityId) : '';
  if (act && (ids.activities || []).indexOf(act) === -1) fail_(ERR.VALIDATION, 'Linked activity is not valid.');
  rec.activity_id = act;
  var unscheduled = p.unscheduled === true;
  var start = optionalDate_(p.startDate, 'Start date');
  var due = optionalDate_(p.dueDate, 'Due date');
  var time = optionalTime_(p.dueTime, 'Due time');
  if (unscheduled) { start = ''; due = ''; time = ''; }
  else {
    if (!due && start) due = start;
    if (!due) fail_(ERR.VALIDATION, 'Choose a due date, or tick "No date yet".');
    if (start && start > due) fail_(ERR.VALIDATION, 'The start date cannot be after the due date.');
  }
  rec.start_date = start;
  rec.due_date = due;
  rec.due_time = time;
  rec.all_day = !time;
  rec.item_type = 'task';
  rec.horizon = '';
  return { rec: rec, references: validateRefList_(p.references) };
}

function weekRange_(iso) {
  var d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), 12));
  var offset = (d.getUTCDay() + 6) % 7;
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

function localDateOf_(isoTimestamp) {
  return Utilities.formatDate(new Date(isoTimestamp), APP.TIMEZONE, 'yyyy-MM-dd');
}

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

/** Today's progress (pure). */
function todayProgress_(tasks, todayIso) {
  var total = 0, done = 0;
  tasks.forEach(function (t) {
    if (!isMyTaskRow_(t) || t.archived_at) return;
    if (t.status === 'cancelled' || t.status === 'skipped') return;
    if ((t.due_date || t.start_date) !== todayIso) return;
    total += 1;
    if (t.status === 'completed') done += 1;
  });
  return { total: total, completed: done, remaining: total - done, percent: total ? Math.round((done / total) * 100) : null };
}

/** Client shape for a task. */
function toClientTask_(t, todayIso, nowHHmm) {
  return {
    kind: 'task', id: t.task_id, title: t.title, description: t.description || '', categoryId: t.category_id || '',
    tagIds: parseJsonArray_(t.tag_ids_json), priority: t.priority || 'normal',
    status: t.status === 'skipped' ? 'cancelled' : t.status, startDate: t.start_date || '', dueDate: t.due_date || t.start_date || '',
    dueTime: t.due_time || '', unscheduled: !t.start_date && !t.due_date, notes: t.notes || '', projectId: t.project_id || '',
    activityId: t.activity_id || '', seriesId: t.series_id || '', originalDate: slotDate_(t.original_slot_key),
    legacyLink: t.meeting_url || '', completedAt: t.completed_at || '', archived: !!t.archived_at, deleted: !!t.deleted_at,
    overdue: todayIso ? isOverdue_(t, todayIso, nowHHmm) : false, createdAt: t.created_at, updatedAt: t.updated_at, version: t.version || 1
  };
}

/* ===================== Repository-backed operations ===================== */

function loadTasks_(ss) {
  var table = openTable_(ss, 'Tasks');
  return { table: table, rows: readAll_(table) };
}

function findTask_(rows, id) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(id)) fail_(ERR.NOT_FOUND, 'Task not found.');
  for (var i = 0; i < rows.length; i++) if (rows[i].task_id === id) return rows[i];
  fail_(ERR.NOT_FOUND, 'Task not found.');
}

function checkVersion_(row, expectedVersion) {
  var expected = intInRange_(expectedVersion, 1, 1e9, 'Version');
  if ((row.version || 1) !== expected) fail_(ERR.CONFLICT, 'This record was just changed (another window or tab). Reload it to see the latest version.');
}

function applyTaskChange_(table, row, changes) {
  changes.updated_at = nowIso_();
  changes.version = (row.version || 1) + 1;
  updateRecordCells_(table, row._row, changes);
}

function logActivity_(ss, taskId, action, oldV, newV, requestId) {
  auditLog_(ss, 'task', taskId, action, oldV, newV, requestId);
}

function idLists_(ss) {
  var safeIds = function (tab, idCol) {
    try { return readAll_(openTable_(ss, tab)).filter(function (r) { return !r.archived_at && !r.deleted_at; }).map(function (r) { return r[idCol]; }); }
    catch (e) { return []; }
  };
  return { categories: activeCategoryIds_(ss), tags: activeTagIds_(ss), projects: safeIds('Projects', 'project_id'), activities: safeIds('Activities', 'activity_id') };
}

function taskResult_(ss, taskId) {
  var now = localNow_();
  var rows = loadTasks_(ss).rows;
  var t = null;
  for (var i = 0; i < rows.length; i++) if (rows[i].task_id === taskId) { t = rows[i]; break; }
  var c = t ? toClientTask_(t, now.date, now.time) : null;
  if (c) c.references = refsFor_(ss, 'task', c.id);
  return { task: c, progress: todayProgress_(rows, now.date) };
}

function saveTask_(ctx, input, requestId, expectedVersion, taskId) {
  var raw = whitelist_(input, TASK_FIELDS.concat(SAVE_EXTRA_FIELDS), 'Task');
  var repeatInput = raw.repeat;
  var scope = raw.scope === undefined ? 'this' : oneOf_(raw.scope, ['this', 'future'], 'Change scope');
  delete raw.repeat; delete raw.scope;
  var v = validateTaskInput_(raw, idLists_(ctx.ss));
  var rec = v.rec;
  var rule = validateRule_(repeatInput, rec.due_date);
  var isNew = !taskId;
  var newId = isNew ? newId_() : taskId;
  var ref = withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, isNew ? 'createTask' : 'updateTask',
      { id: taskId || null, rec: rec, refs: v.references, rule: rule, scope: scope, v: expectedVersion || null }, function () {
      var data = loadTasks_(ctx.ss);
      var now = nowIso_();
      if (isNew && rule) {
        var seriesId = createSeries_(ctx.ss, rule, rec);
        generateOccurrences_(ctx.ss, generationTarget_(localNow_().date, rule.startDate));
        var first = null;
        loadTasks_(ctx.ss).rows.forEach(function (t) { if (t.series_id === seriesId && (!first || t.due_date < first.due_date)) first = t; });
        logActivity_(ctx.ss, first ? first.task_id : '', 'create_series', null, { series_id: seriesId, rule: describeRule_(rule) }, requestId);
        if (first) addRefsInternal_(ctx.ss, 'task', first.task_id, v.references);
        return { entityId: seriesId, result: { taskId: first ? first.task_id : null } };
      }
      if (isNew) {
        rec.completed_at = rec.status === 'completed' ? now : '';
        appendRecords_(data.table, [Object.assign({
          task_id: newId, series_id: '', original_slot_key: '', parent_goal_id: '', tag_ids_json: '[]', project: '',
          venue: '', meeting_url: '', end_time: '', start_time: '', estimated_minutes: null, actual_minutes: null,
          completion_notes: '', reminder_offset_minutes: null, created_at: now, updated_at: now, archived_at: '', version: 1,
          project_task_id: '', migrated_to: '', deleted_at: ''
        }, rec)]);
        addRefsInternal_(ctx.ss, 'task', newId, v.references);
        logActivity_(ctx.ss, newId, 'create', null, { title: rec.title }, requestId);
        return { entityId: newId, result: { taskId: newId } };
      }
      var row = findTask_(data.rows, taskId);
      if (!isMyTaskRow_(row)) fail_(ERR.NOT_FOUND, 'Task not found.');
      if (row.archived_at) fail_(ERR.VALIDATION, 'Restore this task before editing it.');
      checkVersion_(row, expectedVersion);
      if (rec.status === 'completed' && row.status !== 'completed') rec.completed_at = now;
      else if (rec.status !== 'completed') rec.completed_at = '';
      if (scope === 'future' && row.series_id) {
        var split = slotDate_(row.original_slot_key) || row.due_date;
        endSeriesBefore_(ctx.ss, row.series_id, split, row.task_id);
        var newRule = rule;
        if (repeatInput === undefined) { newRule = ruleFromRow_(findSeries_(ctx.ss, row.series_id).row); newRule.count = null; }
        var changes = rec;
        if (newRule && rec.due_date) {
          newRule.startDate = rec.due_date;
          var ns = createSeries_(ctx.ss, newRule, rec);
          changes = Object.assign({}, rec, { series_id: ns, original_slot_key: slotKey_(ns, rec.due_date) });
          applyTaskChange_(loadTasks_(ctx.ss).table, row, changes);
          generateOccurrences_(ctx.ss, generationTarget_(localNow_().date, rec.due_date));
        } else {
          applyTaskChange_(data.table, row, changes);
        }
      } else {
        var d = diffFields_(row, rec);
        applyTaskChange_(data.table, row, rec);
        logActivity_(ctx.ss, taskId, 'update', d.oldV, d.newV, requestId);
      }
      addRefsInternal_(ctx.ss, 'task', taskId, v.references);
      return { entityId: taskId, result: { taskId: taskId } };
    }, {
      entityId: newId,
      recover: isNew && !rule ? function (id) {
        return loadTasks_(ctx.ss).rows.some(function (t) { return t.task_id === id; }) ? { taskId: id } : null;
      } : null
    });
  });
  return taskResult_(ctx.ss, ref.taskId);
}

/** One-click complete / undo / start / cancel. */
function setTaskStatus_(ctx, taskId, status, details, expectedVersion, requestId) {
  oneOf_(status, TASK_STATUSES, 'Status');
  whitelist_(details || {}, ['note'], 'Details');
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'setTaskStatus', { id: taskId, s: status, v: expectedVersion }, function () {
      var data = loadTasks_(ctx.ss);
      var row = findTask_(data.rows, taskId);
      if (!isMyTaskRow_(row)) fail_(ERR.NOT_FOUND, 'Task not found.');
      if (row.archived_at) fail_(ERR.VALIDATION, 'Restore this task first.');
      checkVersion_(row, expectedVersion);
      var changes = { status: status, completed_at: status === 'completed' ? (row.status === 'completed' && row.completed_at ? row.completed_at : nowIso_()) : '' };
      var diff = diffFields_(row, changes);
      applyTaskChange_(data.table, row, changes);
      logActivity_(ctx.ss, taskId, 'status:' + status, diff.oldV, diff.newV, requestId);
      return { entityId: taskId, result: { taskId: taskId } };
    });
  });
  return taskResult_(ctx.ss, taskId);
}

/** Move the SAME task to a new due date (never duplicates). */
function rescheduleTask_(ctx, taskId, dates, expectedVersion, requestId) {
  var p = whitelist_(dates, ['dueDate', 'dueTime', 'unscheduled'], 'New date');
  var due = p.unscheduled === true ? '' : optionalDate_(p.dueDate, 'Due date');
  if (p.unscheduled !== true && !due) fail_(ERR.VALIDATION, 'Choose a new due date.');
  var time = p.dueTime === undefined ? null : optionalTime_(p.dueTime, 'Due time');
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'rescheduleTask', { id: taskId, d: due, t: time, v: expectedVersion }, function () {
      var data = loadTasks_(ctx.ss);
      var row = findTask_(data.rows, taskId);
      if (!isMyTaskRow_(row)) fail_(ERR.NOT_FOUND, 'Task not found.');
      if (row.archived_at) fail_(ERR.VALIDATION, 'Restore this task first.');
      checkVersion_(row, expectedVersion);
      var changes = { due_date: due };
      if (!due) changes.start_date = '';
      else if (row.start_date && row.start_date > due) changes.start_date = due;
      if (time !== null) { changes.due_time = time; changes.all_day = !time; }
      if (!due) { changes.due_time = ''; }
      var diff = diffFields_(row, changes);
      applyTaskChange_(data.table, row, changes);
      logActivity_(ctx.ss, taskId, 'reschedule', diff.oldV, diff.newV, requestId);
      return { entityId: taskId, result: { taskId: taskId } };
    });
  });
  return taskResult_(ctx.ss, taskId);
}

/** archive | restore (from archive) | delete (soft) | undelete. */
function setTaskLifecycle_(ctx, taskId, action, expectedVersion, requestId) {
  oneOf_(action, ['archive', 'restore', 'delete', 'undelete'], 'Action');
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'task:' + action, { id: taskId, v: expectedVersion }, function () {
      var data = loadTasks_(ctx.ss);
      var row = findTask_(data.rows, taskId);
      if (row.item_type === 'event' || row.migrated_to === 'activity') fail_(ERR.NOT_FOUND, 'Task not found.');
      checkVersion_(row, expectedVersion);
      var now = nowIso_();
      var changes = action === 'archive' ? { archived_at: now } : action === 'restore' ? { archived_at: '' }
        : action === 'delete' ? { deleted_at: now } : { deleted_at: '' };
      applyTaskChange_(data.table, row, changes);
      logActivity_(ctx.ss, taskId, action, null, changes, requestId);
      return { entityId: taskId, result: { taskId: taskId } };
    });
  });
  return taskResult_(ctx.ss, taskId);
}

/** Archived + recently deleted tasks (for the Archive view). */
function listArchivedTasks_(ctx, query) {
  var q = whitelist_(query || {}, ['search', 'page'], 'Query');
  var search = cleanText_(q.search === undefined ? '' : q.search, { label: 'Search', max: 100 }).toLowerCase();
  var now = localNow_();
  var rows = loadTasks_(ctx.ss).rows.filter(function (t) {
    return (t.archived_at || t.deleted_at) && t.item_type !== 'event' && t.item_type !== 'goal' && t.migrated_to !== 'activity' &&
      (!search || (t.title + ' ' + (t.notes || '') + ' ' + (t.description || '')).toLowerCase().indexOf(search) !== -1);
  }).sort(function (a, b) { return (a.deleted_at || a.archived_at) < (b.deleted_at || b.archived_at) ? 1 : -1; });
  return { total: rows.length, items: rows.slice(0, 100).map(function (t) {
    var c = toClientTask_(t, now.date, now.time);
    c.archivedAt = t.archived_at; c.deletedAt = t.deleted_at;
    return c;
  }) };
}

/** Permanently remove an archived or deleted task (two-step safety). Files stay in Drive. */
function deleteTaskPermanently_(ctx, taskId, expectedVersion, requestId) {
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'deleteTaskPermanently', { id: taskId, v: expectedVersion }, function () {
      var data = loadTasks_(ctx.ss);
      var row = findTask_(data.rows, taskId);
      if (!row.archived_at && !row.deleted_at) fail_(ERR.VALIDATION, 'Archive or delete this task first. Only archived or deleted tasks can be removed permanently.');
      checkVersion_(row, expectedVersion);
      var links = loadLinks_(ctx.ss);
      var now = nowIso_();
      links.rows.forEach(function (l) { if (!l.archived_at && l.entity_type === 'task' && l.entity_id === taskId) updateRecordCells_(links.table, l._row, { archived_at: now }); });
      var refs = loadRefs_(ctx.ss);
      refs.rows.forEach(function (r) { if (!r.archived_at && r.parent_type === 'task' && r.parent_id === taskId) updateRecordCells_(refs.table, r._row, { archived_at: now }); });
      deleteRecordRow_(data.table, row._row);
      logActivity_(ctx.ss, taskId, 'delete_permanent', null, { title_removed: true }, requestId);
      return { entityId: taskId, result: { taskId: taskId, deleted: true } };
    }, { entityId: taskId, recover: function (id) {
      return loadTasks_(ctx.ss).rows.some(function (t) { return t.task_id === id; }) ? null : { taskId: id, deleted: true };
    } });
  });
  var out = taskResult_(ctx.ss, taskId);
  out.deleted = true;
  return out;
}

/** Filters for My Tasks (pure). */
function taskMatches_(t, f, tagName, catName) {
  if (f.categories.length && f.categories.indexOf(t.category_id) === -1) return false;
  if (f.priorities.length && f.priorities.indexOf(t.priority) === -1) return false;
  if (f.statuses.length && f.statuses.indexOf(t.status === 'skipped' ? 'cancelled' : t.status) === -1) return false;
  var d = t.due_date || t.start_date;
  if ((f.from || f.to) && (!d || (f.from && d < f.from) || (f.to && d > f.to))) return false;
  var tags = parseJsonArray_(t.tag_ids_json);
  if (f.tagIds.length) {
    var ok = f.tagMode === 'all' ? f.tagIds.every(function (x) { return tags.indexOf(x) !== -1; }) : f.tagIds.some(function (x) { return tags.indexOf(x) !== -1; });
    if (!ok) return false;
  }
  if (f.search) {
    var hay = [t.title, t.description, t.notes, catName[t.category_id] || ''].concat(tags.map(function (x) { return tagName[x] || ''; })).join(' ').toLowerCase();
    if (hay.indexOf(f.search) === -1) return false;
  }
  return true;
}

function listMyTasks_(ctx, query) {
  var q = whitelist_(query || {}, ['search', 'categories', 'tagIds', 'tagMode', 'priorities', 'statuses', 'from', 'to'], 'Filters');
  var list = function (v) { return Array.isArray(v) ? v.map(String).slice(0, 100) : []; };
  var f = {
    search: cleanText_(q.search === undefined ? '' : q.search, { label: 'Search', max: 100 }).toLowerCase(),
    categories: list(q.categories), tagIds: list(q.tagIds), tagMode: q.tagMode === 'all' ? 'all' : 'any',
    priorities: list(q.priorities), statuses: list(q.statuses),
    from: optionalDate_(q.from, 'From date'), to: optionalDate_(q.to, 'To date')
  };
  var now = localNow_();
  ensureOccurrences_(ctx.ss, null);
  var rows = loadTasks_(ctx.ss).rows;
  var tagName = {};
  loadTags_(ctx.ss).rows.forEach(function (t) { tagName[t.tag_id] = t.name; });
  var catName = {};
  listCategoriesAll_(ctx.ss, true).forEach(function (c) { catName[c.category_id] = c.name; });
  var counts = linkCountsByKind_(ctx.ss);
  var tIdx = timeIndex_(ctx.ss, timeNow_().getTime());
  var refIdx = refsIndex_(ctx.ss);
  var map = function (t) {
    var c = toClientTask_(t, now.date, now.time);
    var k = counts['task:' + t.task_id] || { files: 0, links: 0 };
    c.attachments = k.files;                    // uploaded files only
    c.references = refIdx['task:' + t.task_id] || [];
    c.linkCount = c.references.length + k.links; // reference links + links saved as documents
    var tm = tIdx['task:' + t.task_id];
    c.time = tm ? { seconds: tm.totalSeconds, running: !!tm.running, adjusted: tm.adjusted, manual: tm.manual } : null;
    return c;
  };
  var mine = rows.filter(function (t) { return isMyTaskRow_(t) && !t.archived_at && taskMatches_(t, f, tagName, catName); });
  var byDue = function (a, b) {
    var da = (a.due_date || a.start_date || '9999') + (a.due_time || '99:99'), db = (b.due_date || b.start_date || '9999') + (b.due_time || '99:99');
    return da < db ? -1 : da > db ? 1 : (a.created_at < b.created_at ? -1 : 1);
  };
  var sec = { overdue: [], today: [], upcoming: [], unscheduled: [], completed: [] };
  mine.forEach(function (t) {
    var d = t.due_date || t.start_date;
    if (t.status === 'completed') { sec.completed.push(t); return; }
    if (!isActiveStatus_(t.status)) return; // cancelled hidden from the checklist
    if (isOverdue_(t, now.date, now.time)) sec.overdue.push(t);
    else if (!d) sec.unscheduled.push(t);
    else if (d === now.date) sec.today.push(t);
    else sec.upcoming.push(t);
  });
  sec.completed.sort(function (a, b) { return (a.completed_at || '') < (b.completed_at || '') ? 1 : -1; });
  var out = {};
  Object.keys(sec).forEach(function (k) {
    var arr = k === 'completed' ? sec[k] : sec[k].sort(byDue);
    out[k] = arr.slice(0, TASK_LIMITS.SECTION_MAX).map(map);
  });
  // Project tasks assigned to me (linked records, not copies) — provided by Projects module.
  if (typeof myProjectTaskItems_ === 'function') {
    var pt = myProjectTaskItems_(ctx.ss, now.date, now.time, f);
    ['overdue', 'today', 'upcoming', 'unscheduled', 'completed'].forEach(function (k) { if (pt[k]) out[k] = out[k].concat(pt[k]); });
  }
  out.progress = todayProgress_(rows, now.date);
  out.overdueCount = out.overdue.length;
  out.today = out.today;
  out.date = now.date;
  out.filters = f;
  return out;
}

function getTask_(ctx, taskId) {
  var now = localNow_();
  var row = findTask_(loadTasks_(ctx.ss).rows, taskId);
  if (row.item_type === 'event' || row.migrated_to === 'activity') fail_(ERR.NOT_FOUND, 'Task not found.');
  var t = toClientTask_(row, now.date, now.time);
  t.series = seriesInfo_(ctx.ss, t.seriesId);
  t.references = refsFor_(ctx.ss, 'task', t.id);
  t.attachments = docsFor_(ctx.ss, 'task', t.id).length;
  return t;
}

/* ---------- Public endpoints ---------- */
function listMyTasks(query) { return respond_(null, function () { return listMyTasks_(requireWorkspace_(), query); }); }
function getTask(taskId) { return respond_(null, function () { return getTask_(requireWorkspace_(), taskId); }); }
function saveTask(payload, requestId, taskId, expectedVersion) {
  return respond_(requestId, function () { return saveTask_(requireWorkspace_(), payload, requestId, taskId ? expectedVersion : null, taskId || null); });
}
function setTaskStatus(taskId, status, details, expectedVersion, requestId) {
  return respond_(requestId, function () { return setTaskStatus_(requireWorkspace_(), taskId, status, details, expectedVersion, requestId); });
}
function rescheduleTask(taskId, dates, expectedVersion, requestId) {
  return respond_(requestId, function () { return rescheduleTask_(requireWorkspace_(), taskId, dates, expectedVersion, requestId); });
}
function archiveTask(taskId, expectedVersion, requestId) { return respond_(requestId, function () { return setTaskLifecycle_(requireWorkspace_(), taskId, 'archive', expectedVersion, requestId); }); }
function restoreTask(taskId, expectedVersion, requestId) { return respond_(requestId, function () { return setTaskLifecycle_(requireWorkspace_(), taskId, 'restore', expectedVersion, requestId); }); }
function deleteTask(taskId, expectedVersion, requestId) { return respond_(requestId, function () { return setTaskLifecycle_(requireWorkspace_(), taskId, 'delete', expectedVersion, requestId); }); }
function undeleteTask(taskId, expectedVersion, requestId) { return respond_(requestId, function () { return setTaskLifecycle_(requireWorkspace_(), taskId, 'undelete', expectedVersion, requestId); }); }
function listArchivedTasks(query) { return respond_(null, function () { return listArchivedTasks_(requireWorkspace_(), query); }); }
function deleteTaskPermanently(taskId, expectedVersion, requestId) {
  return respond_(requestId, function () { return deleteTaskPermanently_(requireWorkspace_(), taskId, expectedVersion, requestId); });
}
