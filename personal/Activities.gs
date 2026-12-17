/**
 * WorkPlanner v2 — Activities.gs (Module 2: Activities, the work logbook)
 * One row per activity (single- or multi-day). Attendance and completion are
 * separate. Future activities are never auto-classified as not attended.
 * filterActivities_ / validateActivityFilters_ / activityIndex_ are the SHARED
 * cohort used by Activities, Calendar, Dashboard and Export so counts agree.
 */

var ATTENDANCE = Object.freeze(['scheduled', 'attended', 'not_attended', 'cancelled', 'not_applicable']);
var COMPLETION = Object.freeze(['not_started', 'in_progress', 'completed', 'cancelled', 'not_applicable']);
var ACTIVITY_FIELDS = Object.freeze(['title', 'categoryId', 'tagIds', 'startDate', 'endDate', 'allDay', 'startTime', 'endTime',
  'venue', 'organizer', 'role', 'attendanceStatus', 'completionStatus', 'notes', 'projectId', 'references']);
var ACTIVITY_SORTS = Object.freeze(['date_desc', 'date_asc', 'created_desc', 'title', 'category', 'attendance', 'completion']);

/* ===================== Pure helpers ===================== */

function validateActivityInput_(input, ids, onLeaveCategoryId) {
  ids = ids || {};
  var p = whitelist_(input, ACTIVITY_FIELDS, 'Activity');
  var rec = {};
  rec.title = cleanText_(p.title, { label: 'Activity title', required: true, max: LIMITS.TITLE });
  var cat = p.categoryId ? String(p.categoryId) : '';
  if (cat && (ids.categories || []).indexOf(cat) === -1) fail_(ERR.VALIDATION, 'Category is not valid.');
  rec.category_id = cat;
  rec.tag_ids_json = JSON.stringify(validateTagIdList_(p.tagIds === undefined ? [] : p.tagIds, ids.tags || []));
  var start = optionalDate_(p.startDate, 'Start date');
  if (!start) fail_(ERR.VALIDATION, 'Choose the activity date.');
  var end = optionalDate_(p.endDate, 'End date') || start;
  if (end < start) fail_(ERR.VALIDATION, 'The end date cannot be before the start date.');
  var allDay = p.allDay === true;
  var st = optionalTime_(p.startTime, 'Start time');
  var et = optionalTime_(p.endTime, 'End time');
  if (allDay) { st = ''; et = ''; }
  if (et && !st) fail_(ERR.VALIDATION, 'Add a start time before the end time.');
  if (start === end && st && et && et <= st) fail_(ERR.VALIDATION, 'End time must be after start time.');
  rec.start_date = start; rec.end_date = end; rec.all_day = allDay || (!st && !et); rec.start_time = st; rec.end_time = et;
  rec.venue = cleanText_(p.venue === undefined ? '' : p.venue, { label: 'Venue', max: 200 });
  rec.organizer = cleanText_(p.organizer === undefined ? '' : p.organizer, { label: 'Organizer', max: 200 });
  rec.role = cleanText_(p.role === undefined ? '' : p.role, { label: 'Role', max: 100 });
  rec.notes = cleanText_(p.notes === undefined ? '' : p.notes, { label: 'Notes', max: 10000, multiline: true });
  var defaultAttendance = cat && onLeaveCategoryId && cat === onLeaveCategoryId ? 'not_applicable' : 'scheduled';
  rec.attendance_status = oneOf_(p.attendanceStatus === undefined || p.attendanceStatus === '' ? defaultAttendance : p.attendanceStatus, ATTENDANCE, 'Attendance status');
  rec.completion_status = oneOf_(p.completionStatus === undefined || p.completionStatus === ''
    ? (defaultAttendance === 'not_applicable' ? 'not_applicable' : 'not_started') : p.completionStatus, COMPLETION, 'Completion status');
  var proj = p.projectId ? String(p.projectId) : '';
  if (proj && (ids.projects || []).indexOf(proj) === -1) fail_(ERR.VALIDATION, 'Linked project is not valid.');
  rec.project_id = proj;
  return { rec: rec, references: validateRefList_(p.references) };
}

function validateActivityFilters_(input) {
  var p = whitelist_(input || {}, ['search', 'date', 'from', 'to', 'month', 'year', 'categories', 'tagIds', 'tagMode', 'attendance',
    'completion', 'projectId', 'hasAttachments', 'hasLinks', 'state', 'sort', 'page', 'pageSize'], 'Filters');
  var list = function (v, allowed, label) {
    if (v === undefined || v === null) return [];
    if (!Array.isArray(v) || v.length > 200) fail_(ERR.VALIDATION, label + ' must be a list.');
    return v.map(function (x) { var s = String(x); if (allowed && allowed.indexOf(s) === -1) fail_(ERR.VALIDATION, label + ' contains an unknown value.'); return s; });
  };
  var f = {
    search: cleanText_(p.search === undefined ? '' : p.search, { label: 'Search', max: 100 }).toLowerCase(),
    date: optionalDate_(p.date, 'Date'), from: optionalDate_(p.from, 'From date'), to: optionalDate_(p.to, 'To date'),
    month: '', year: '',
    categories: list(p.categories, null, 'Category'), tagIds: list(p.tagIds, null, 'Tags'),
    tagMode: p.tagMode === 'all' ? 'all' : 'any',
    attendance: list(p.attendance, ATTENDANCE, 'Attendance'), completion: list(p.completion, COMPLETION, 'Completion'),
    projectId: p.projectId ? String(p.projectId) : '',
    hasAttachments: p.hasAttachments === true ? true : p.hasAttachments === false ? false : null,
    hasLinks: p.hasLinks === true ? true : p.hasLinks === false ? false : null,
    state: oneOf_(p.state === undefined ? 'active' : p.state, ['active', 'archived', 'deleted', 'all'], 'Record state'),
    sort: oneOf_(p.sort === undefined ? 'date_desc' : p.sort, ACTIVITY_SORTS, 'Sort'),
    page: p.page === undefined ? 1 : intInRange_(p.page, 1, 100000, 'Page'),
    pageSize: p.pageSize === undefined ? 50 : intInRange_(p.pageSize, 1, 500, 'Page size')
  };
  if (p.month !== undefined && p.month !== '') {
    if (!/^\d{4}-\d{2}$/.test(String(p.month)) || +String(p.month).slice(5) < 1 || +String(p.month).slice(5) > 12) fail_(ERR.VALIDATION, 'Month must look like 2027-01.');
    f.month = String(p.month);
  }
  if (p.year !== undefined && p.year !== '') f.year = String(intInRange_(p.year, 1990, 2100, 'Year'));
  if (f.from && f.to && f.to < f.from) fail_(ERR.VALIDATION, 'The "to" date is before the "from" date.');
  return f;
}

/** Date window implied by date/from/to/month/year filters (null = no window). */
function activityWindow_(f) {
  var from = '', to = '';
  if (f.year) { from = f.year + '-01-01'; to = f.year + '-12-31'; }
  if (f.month) { from = f.month + '-01'; to = f.month + '-' + pad2_(daysInMonth_(+f.month.slice(0, 4), +f.month.slice(5, 7))); }
  if (f.from && (!from || f.from > from)) from = f.from;
  if (f.to && (!to || f.to < to)) to = f.to;
  if (f.date) { from = f.date; to = f.date; }
  return from || to ? { from: from || '0000-01-01', to: to || '9999-12-31' } : null;
}

/**
 * Policy (documented): an activity matches a date window when [start,end]
 * OVERLAPS it; it is counted ONCE (not once per day). Monthly charts bucket by
 * START month.
 */
function activityInWindow_(a, w) {
  if (!w) return true;
  var s = a.start_date, e = a.end_date || a.start_date;
  return !!s && s <= w.to && e >= w.from;
}

/** Lookups for filtering/searching/display (one pass over related tabs). */
function activityIndex_(ss) {
  var idx = { tagName: {}, catName: {}, projectName: {}, docs: {}, refs: refsIndex_(ss) };
  loadTags_(ss).rows.forEach(function (t) { idx.tagName[t.tag_id] = t.name; });
  listCategoriesAll_(ss, true).forEach(function (c) { idx.catName[c.category_id] = c.name; });
  try { readAll_(openTable_(ss, 'Projects')).forEach(function (p) { idx.projectName[p.project_id] = p.name; }); } catch (e) { /* ignore */ }
  var docs = {};
  loadDocs_(ss).rows.forEach(function (d) { if (!d.archived_at && d.state === 'ready') docs[d.document_id] = d; });
  loadLinks_(ss).rows.forEach(function (l) {
    if (l.archived_at || l.entity_type !== 'activity' || !docs[l.document_id]) return;
    (idx.docs[l.entity_id] = idx.docs[l.entity_id] || []).push(docs[l.document_id]);
  });
  return idx;
}

/** THE shared activity cohort (pure over rows + index). */
function filterActivities_(rows, f, idx) {
  var w = activityWindow_(f);
  return rows.filter(function (a) {
    if (f.state === 'active' && (a.archived_at || a.deleted_at)) return false;
    if (f.state === 'archived' && (!a.archived_at || a.deleted_at)) return false;
    if (f.state === 'deleted' && !a.deleted_at) return false;
    if (!activityInWindow_(a, w)) return false;
    if (f.categories.length && f.categories.indexOf(a.category_id) === -1) return false;
    if (f.attendance.length && f.attendance.indexOf(a.attendance_status) === -1) return false;
    if (f.completion.length && f.completion.indexOf(a.completion_status) === -1) return false;
    if (f.projectId && a.project_id !== f.projectId) return false;
    var docs = idx.docs[a.activity_id] || [];
    var refs = idx.refs['activity:' + a.activity_id] || [];
    if (f.hasAttachments === true && !docs.length) return false;
    if (f.hasAttachments === false && docs.length) return false;
    if (f.hasLinks === true && !refs.length) return false;
    if (f.hasLinks === false && refs.length) return false;
    var tags = parseJsonArray_(a.tag_ids_json);
    if (f.tagIds.length) {
      var ok = f.tagMode === 'all' ? f.tagIds.every(function (x) { return tags.indexOf(x) !== -1; }) : f.tagIds.some(function (x) { return tags.indexOf(x) !== -1; });
      if (!ok) return false;
    }
    if (f.search) {
      var hay = [a.title, a.notes, a.venue, a.organizer, a.role, idx.catName[a.category_id] || '', idx.projectName[a.project_id] || '']
        .concat(tags.map(function (x) { return idx.tagName[x] || ''; }))
        .concat(docs.map(function (d) { return (d.title || '') + ' ' + (d.original_filename || '') + ' ' + (d.external_url || ''); }))
        .concat(refs.map(function (r) { return r.label + ' ' + r.url; })).join(' ').toLowerCase();
      if (hay.indexOf(f.search) === -1) return false;
    }
    return true;
  });
}

function sortActivities_(rows, sort, idx) {
  var key = {
    date_desc: function (a) { return a.start_date + (a.start_time || '00:00'); },
    date_asc: function (a) { return a.start_date + (a.start_time || '00:00'); },
    created_desc: function (a) { return a.created_at || ''; },
    title: function (a) { return String(a.title || '').toLowerCase(); },
    category: function (a) { return (idx.catName[a.category_id] || '~').toLowerCase(); },
    attendance: function (a) { return a.attendance_status || ''; },
    completion: function (a) { return a.completion_status || ''; }
  }[sort];
  var desc = sort === 'date_desc' || sort === 'created_desc';
  return rows.slice().sort(function (x, y) {
    var a = key(x), b = key(y);
    if (a !== b) return (a < b ? -1 : 1) * (desc ? -1 : 1);
    return x.activity_id < y.activity_id ? -1 : 1;
  });
}

function toClientActivity_(a, idx) {
  var docs = idx && idx.docs[a.activity_id] ? idx.docs[a.activity_id] : [];
  return {
    kind: 'activity', id: a.activity_id, title: a.title, categoryId: a.category_id || '', tagIds: parseJsonArray_(a.tag_ids_json),
    startDate: a.start_date, endDate: a.end_date && a.end_date !== a.start_date ? a.end_date : '', allDay: parseBool_(a.all_day),
    startTime: a.start_time || '', endTime: a.end_time || '', venue: a.venue || '', organizer: a.organizer || '', role: a.role || '',
    attendanceStatus: a.attendance_status || 'scheduled', completionStatus: a.completion_status || 'not_started', notes: a.notes || '',
    projectId: a.project_id || '', projectName: idx ? (idx.projectName[a.project_id] || '') : '',
    attachments: docs.map(function (d) { return { id: d.document_id, title: d.title || d.original_filename, isLink: !!d.external_url && !d.drive_file_id,
      isImage: /^image\//.test(d.mime_type || ''), filename: d.original_filename || '' }; }),
    references: idx ? (idx.refs['activity:' + a.activity_id] || []) : [],
    archived: !!a.archived_at, deleted: !!a.deleted_at, createdAt: a.created_at, updatedAt: a.updated_at, version: a.version || 1
  };
}

/* ===================== Operations ===================== */

function loadActivities_(ss) {
  var table = openTable_(ss, 'Activities');
  return { table: table, rows: readAll_(table) };
}

function findActivity_(rows, id) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(id)) fail_(ERR.NOT_FOUND, 'Activity not found.');
  for (var i = 0; i < rows.length; i++) if (rows[i].activity_id === id) return rows[i];
  fail_(ERR.NOT_FOUND, 'Activity not found.');
}

function onLeaveCategoryId_(ss) {
  var id = '';
  listCategoriesAll_(ss, true).forEach(function (c) { if (normalizeCategoryName_(c.name) === 'on leave' && !c.merged_into_category_id) id = c.category_id; });
  return id;
}

function activityResult_(ss, id) {
  var idx = activityIndex_(ss);
  var a = null;
  loadActivities_(ss).rows.forEach(function (r) { if (r.activity_id === id) a = r; });
  return { activity: a ? toClientActivity_(a, idx) : null };
}

function saveActivity_(ctx, input, requestId, activityId, expectedVersion) {
  var v = validateActivityInput_(input, idLists_(ctx.ss), onLeaveCategoryId_(ctx.ss));
  var isNew = !activityId;
  var id = isNew ? newId_() : activityId;
  var ref = withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, isNew ? 'createActivity' : 'updateActivity', { id: activityId || null, rec: v.rec, refs: v.references, ev: expectedVersion || null }, function () {
      var data = loadActivities_(ctx.ss);
      var now = nowIso_();
      if (isNew) {
        appendRecords_(data.table, [Object.assign({ activity_id: id, legacy_task_id: '', created_at: now, updated_at: now, archived_at: '', deleted_at: '', version: 1 }, v.rec)]);
        auditLog_(ctx.ss, 'activity', id, 'create', null, { title: v.rec.title }, requestId);
      } else {
        var row = findActivity_(data.rows, activityId);
        if (row.archived_at || row.deleted_at) fail_(ERR.VALIDATION, 'Restore this activity before editing it.');
        checkVersion_(row, expectedVersion);
        var d = diffFields_(row, v.rec);
        v.rec.updated_at = now; v.rec.version = (row.version || 1) + 1;
        updateRecordCells_(data.table, row._row, v.rec);
        auditLog_(ctx.ss, 'activity', activityId, 'update', d.oldV, d.newV, requestId);
      }
      addRefsInternal_(ctx.ss, 'activity', id, v.references);
      return { entityId: id, result: { id: id } };
    }, { entityId: id, recover: isNew ? function (x) { return loadActivities_(ctx.ss).rows.some(function (r) { return r.activity_id === x; }) ? { id: x } : null; } : null });
  });
  return activityResult_(ctx.ss, ref.id);
}

/** Quick status change from the board (attendance and/or completion). */
function setActivityStatus_(ctx, id, attendance, completion, expectedVersion, requestId) {
  var ch = {};
  if (attendance) ch.attendance_status = oneOf_(attendance, ATTENDANCE, 'Attendance status');
  if (completion) ch.completion_status = oneOf_(completion, COMPLETION, 'Completion status');
  if (!Object.keys(ch).length) fail_(ERR.VALIDATION, 'Nothing to change.');
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'setActivityStatus', { id: id, ch: ch, ev: expectedVersion }, function () {
      var data = loadActivities_(ctx.ss);
      var row = findActivity_(data.rows, id);
      if (row.archived_at || row.deleted_at) fail_(ERR.VALIDATION, 'Restore this activity first.');
      checkVersion_(row, expectedVersion);
      var d = diffFields_(row, ch);
      ch.updated_at = nowIso_(); ch.version = (row.version || 1) + 1;
      updateRecordCells_(data.table, row._row, ch);
      auditLog_(ctx.ss, 'activity', id, 'status', d.oldV, d.newV, requestId);
      return { entityId: id, result: { id: id } };
    });
  });
  return activityResult_(ctx.ss, id);
}

function setActivityLifecycle_(ctx, id, action, expectedVersion, requestId) {
  oneOf_(action, ['archive', 'restore', 'delete', 'undelete'], 'Action');
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'activity:' + action, { id: id, ev: expectedVersion }, function () {
      var data = loadActivities_(ctx.ss);
      var row = findActivity_(data.rows, id);
      checkVersion_(row, expectedVersion);
      var now = nowIso_();
      var ch = action === 'archive' ? { archived_at: now } : action === 'restore' ? { archived_at: '' } : action === 'delete' ? { deleted_at: now } : { deleted_at: '' };
      ch.updated_at = now; ch.version = (row.version || 1) + 1;
      updateRecordCells_(data.table, row._row, ch);
      auditLog_(ctx.ss, 'activity', id, action, null, null, requestId);
      return { entityId: id, result: { id: id } };
    });
  });
  return activityResult_(ctx.ss, id);
}

/** Permanently remove an archived/deleted activity. Files stay in Drive (unlinked). */
function deleteActivityPermanently_(ctx, id, expectedVersion, requestId) {
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'deleteActivityPermanently', { id: id, ev: expectedVersion }, function () {
      var data = loadActivities_(ctx.ss);
      var row = findActivity_(data.rows, id);
      if (!row.archived_at && !row.deleted_at) fail_(ERR.VALIDATION, 'Archive or delete this activity first.');
      checkVersion_(row, expectedVersion);
      var now = nowIso_();
      var links = loadLinks_(ctx.ss);
      links.rows.forEach(function (l) { if (!l.archived_at && l.entity_type === 'activity' && l.entity_id === id) updateRecordCells_(links.table, l._row, { archived_at: now }); });
      var refs = loadRefs_(ctx.ss);
      refs.rows.forEach(function (r) { if (!r.archived_at && r.parent_type === 'activity' && r.parent_id === id) updateRecordCells_(refs.table, r._row, { archived_at: now }); });
      deleteRecordRow_(data.table, row._row);
      auditLog_(ctx.ss, 'activity', id, 'delete_permanent', null, { title_removed: true }, requestId);
      return { entityId: id, result: { id: id } };
    }, { entityId: id, recover: function (x) { return loadActivities_(ctx.ss).rows.some(function (r) { return r.activity_id === x; }) ? null : { id: x }; } });
  });
  return { deleted: true, id: id };
}

function listActivities_(ctx, filters) {
  var f = validateActivityFilters_(filters);
  var idx = activityIndex_(ctx.ss);
  var rows = sortActivities_(filterActivities_(loadActivities_(ctx.ss).rows, f, idx), f.sort, idx);
  var start = (f.page - 1) * f.pageSize;
  return {
    total: rows.length, page: f.page, pageSize: f.pageSize, pages: Math.max(1, Math.ceil(rows.length / f.pageSize)),
    items: rows.slice(start, start + f.pageSize).map(function (a) { return toClientActivity_(a, idx); }), filters: f
  };
}

function getActivity_(ctx, id) {
  var row = findActivity_(loadActivities_(ctx.ss).rows, id);
  var a = toClientActivity_(row, activityIndex_(ctx.ss));
  a.receipts = receiptSummaryFor_(ctx.ss, 'activity', id);
  return a;
}

/** Receipt totals for one record (per currency; blanks counted separately). */
function receiptSummaryFor_(ss, type, id) {
  var docs = docsFor_(ss, type, id).filter(function (d) { return d.documentType === 'Receipt'; });
  var tot = {}, missing = 0;
  docs.forEach(function (d) {
    if (d.receiptAmountMinor === null || d.receiptAmountMinor === undefined || d.receiptAmountMinor === '') { missing += 1; return; }
    var c = d.receiptCurrency || 'MYR';
    tot[c] = (tot[c] || 0) + d.receiptAmountMinor;
  });
  return { count: docs.length, missingAmount: missing,
    totals: Object.keys(tot).sort().map(function (c) { return { currency: c, minor: tot[c], text: formatMoneyMinor_(tot[c], c) }; }) };
}

/* ---------- Public endpoints ---------- */
/**
 * Move a My Task to Activities (owner request): the activity keeps the SAME id,
 * title, category, tags, notes, reference links, attached files and time-motion
 * sessions. The task row is kept in the Sheet (migrated_to='activity') so nothing
 * is lost; it simply leaves My Tasks. input: {date, startTime, endTime, allDay}.
 */
var TASK_TO_ATTENDANCE_ = Object.freeze({ completed: 'attended', cancelled: 'cancelled', skipped: 'cancelled' });
function convertTaskToActivity_(ctx, taskId, input, expectedVersion, requestId) {
  var p = whitelist_(input || {}, ['date', 'startTime', 'endTime', 'allDay'], 'Move to Activities');
  var date = optionalDate_(p.date, 'Date');
  var st = p.allDay === true ? '' : optionalTime_(p.startTime, 'Start time');
  var et = p.allDay === true ? '' : optionalTime_(p.endTime, 'End time');
  if (et && !st) fail_(ERR.VALIDATION, 'Add a start time before the end time.');
  if (st && et && et <= st) fail_(ERR.VALIDATION, 'End time must be after start time.');
  var ref = withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'convertTaskToActivity', { id: taskId, d: date, s: st, e: et, v: expectedVersion }, function () {
      var data = loadTasks_(ctx.ss);
      var row = findTask_(data.rows, taskId);
      if (!isMyTaskRow_(row)) fail_(ERR.NOT_FOUND, 'Task not found.');
      if (row.archived_at) fail_(ERR.VALIDATION, 'Restore this task before moving it.');
      checkVersion_(row, expectedVersion);
      var day = date || row.due_date || row.start_date;
      if (!day) fail_(ERR.VALIDATION, 'Choose the activity date.');
      var acts = loadActivities_(ctx.ss);
      if (acts.rows.some(function (a) { return a.activity_id === taskId; })) fail_(ERR.CONFLICT, 'This task was already moved to Activities.');
      var now = nowIso_();
      var status = row.status === 'skipped' ? 'cancelled' : row.status;
      appendRecords_(acts.table, [{
        activity_id: taskId, title: row.title, category_id: row.category_id || '', tag_ids_json: row.tag_ids_json || '[]',
        start_date: day, end_date: day, all_day: !st && !et, start_time: st || '', end_time: et || '', venue: row.venue || '', organizer: '', role: '',
        attendance_status: TASK_TO_ATTENDANCE_[status] || 'scheduled', completion_status: TASK_TO_COMPLETION_[status] || 'not_started',
        notes: [row.description, row.notes].filter(Boolean).join('\n'), project_id: row.project_id || '', legacy_task_id: taskId,
        created_at: row.created_at || now, updated_at: now, archived_at: '', deleted_at: '', version: 1
      }]);
      // Reference links, files and time sessions follow the record.
      var refs = loadRefs_(ctx.ss).rows.filter(function (r) { return !r.archived_at && r.parent_type === 'task' && r.parent_id === taskId; })
        .map(function (r) { return { label: r.label, url: r.url, description: r.description }; });
      addRefsInternal_(ctx.ss, 'activity', taskId, refs);
      loadLinks_(ctx.ss).rows.forEach(function (l) {
        if (!l.archived_at && l.entity_type === 'task' && l.entity_id === taskId) addLinkRow_(ctx.ss, l.document_id, 'activity', taskId);
      });
      var tl = loadTimeLogs_(ctx.ss);
      tl.rows.forEach(function (e) {
        if (e.parent_type === 'task' && e.parent_id === taskId) updateRecordCells_(tl.table, e._row, { parent_type: 'activity', updated_at: now });
      });
      applyTaskChange_(data.table, row, { migrated_to: 'activity', activity_id: taskId });
      auditLog_(ctx.ss, 'task', taskId, 'moved_to_activity', null, { date: day }, requestId);
      migrationLog_(ctx.ss, 'convert', taskId, 'task', 'activity', { title: row.title });
      return { entityId: taskId, result: { id: taskId } };
    });
  });
  return activityResult_(ctx.ss, ref.id);
}

function listActivities(filters) { return respond_(null, function () { return listActivities_(requireWorkspace_(), filters); }); }
function getActivity(id) { return respond_(null, function () { return getActivity_(requireWorkspace_(), id); }); }
function saveActivity(payload, requestId, activityId, expectedVersion) {
  return respond_(requestId, function () { return saveActivity_(requireWorkspace_(), payload, requestId, activityId || null, activityId ? expectedVersion : null); });
}
function setActivityStatus(id, attendance, completion, expectedVersion, requestId) {
  return respond_(requestId, function () { return setActivityStatus_(requireWorkspace_(), id, attendance, completion, expectedVersion, requestId); });
}
function archiveActivity(id, ev, rid) { return respond_(rid, function () { return setActivityLifecycle_(requireWorkspace_(), id, 'archive', ev, rid); }); }
function restoreActivity(id, ev, rid) { return respond_(rid, function () { return setActivityLifecycle_(requireWorkspace_(), id, 'restore', ev, rid); }); }
function deleteActivity(id, ev, rid) { return respond_(rid, function () { return setActivityLifecycle_(requireWorkspace_(), id, 'delete', ev, rid); }); }
function undeleteActivity(id, ev, rid) { return respond_(rid, function () { return setActivityLifecycle_(requireWorkspace_(), id, 'undelete', ev, rid); }); }
function deleteActivityPermanently(id, ev, rid) { return respond_(rid, function () { return deleteActivityPermanently_(requireWorkspace_(), id, ev, rid); }); }
function convertTaskToActivity(taskId, payload, expectedVersion, requestId) {
  return respond_(requestId, function () { return convertTaskToActivity_(requireWorkspace_(), taskId, payload, expectedVersion, requestId); });
}
