/**
 * LifePlanner OS v2 — Projects.gs (Module 4: Project Planner)
 * Projects (Projects tab) and their tasks (ProjectTasks tab). Each record can
 * hold multiple attachments (Documents + DocumentLinks, types 'project' /
 * 'project_task') and multiple reference URLs (ReferenceLinks).
 *
 * PROGRESS FORMULA (documented, unit-tested):
 *   Project progress = arithmetic mean of `progress` (0–100) over the project's
 *   ELIGIBLE tasks, rounded to the nearest whole percent. Eligible = not
 *   archived, not deleted, status not 'cancelled'. A project with no eligible
 *   tasks has progress = null (the UI shows "No tasks yet"). A task whose
 *   status is 'completed' always has progress 100.
 * OVERDUE: a project task is overdue when its status is pending/in_progress and
 *   its deadline is before today (Asia/Kuala_Lumpur, localNow_()). Derived, never stored.
 * Projects are NEVER auto-completed when their target date passes; the overview
 *   only flags `targetPassed`.
 * Task counts on the overview: total = eligible tasks; completed; pending =
 *   pending + in_progress (overdue included); overdue (subset of pending);
 *   cancelled is reported separately.
 * "Assigned to me" = any assignee contact has is_me=true or the caller's email
 *   (stored in ProjectTasks.assigned_to_me, refreshed when contacts change).
 *   Assigned project tasks appear in My Tasks as LINKED records (kind
 *   'project_task'), never copies; completing them there updates this row.
 */

var PROJECT_STATUSES = Object.freeze(['planned', 'active', 'on_hold', 'completed', 'cancelled']);
var PTASK_STATUSES = Object.freeze(['pending', 'in_progress', 'completed', 'cancelled']);
var PROJECT_PRIORITIES = Object.freeze(['low', 'normal', 'high']);
var PROJECT_FIELDS = Object.freeze(['name', 'description', 'categoryId', 'tagIds', 'owner', 'startDate', 'targetDate',
  'actualCompletionDate', 'status', 'priority', 'notes', 'references']);
var PTASK_FIELDS = Object.freeze(['title', 'description', 'assigneeContactIds', 'startDate', 'deadline', 'actualCompletionDate',
  'priority', 'status', 'progress', 'isMilestone', 'dependsOn', 'notes', 'tagIds', 'sortOrder', 'references']);
var PROJECT_SORTS = Object.freeze(['updated_desc', 'name', 'target_asc', 'start_desc', 'progress_desc', 'progress_asc', 'status', 'priority']);
var PROJECT_LIMITS = Object.freeze({ NAME: 200, DESCRIPTION: 5000, NOTES: 10000, OWNER: 120, ASSIGNEES: 20, DEPENDS: 50,
  COMPLETED_WINDOW_DAYS: 14, MILESTONES_SHOWN: 3 });

/* ===================== Pure helpers (unit-tested) ===================== */

function isEligiblePTask_(t) {
  return !t.archived_at && !t.deleted_at && t.status !== 'cancelled';
}

function isPTaskOverdue_(t, todayIso) {
  if (t.archived_at || t.deleted_at) return false;
  if (t.status !== 'pending' && t.status !== 'in_progress') return false;
  return !!t.deadline && isIsoDate_(t.deadline) && t.deadline < todayIso;
}

/** Project progress per the documented formula (null when no eligible tasks). */
function projectProgress_(tasks) {
  var elig = tasks.filter(isEligiblePTask_);
  if (!elig.length) return null;
  var sum = 0;
  elig.forEach(function (t) { sum += t.status === 'completed' ? 100 : Math.max(0, Math.min(100, Number(t.progress) || 0)); });
  return Math.round(sum / elig.length);
}

/** Overview numbers for one project's task rows (pure). */
function projectStats_(project, tasks, todayIso) {
  var s = { progress: projectProgress_(tasks), total: 0, completed: 0, pending: 0, overdue: 0, cancelled: 0, upcomingMilestones: [] };
  var ms = [];
  tasks.forEach(function (t) {
    if (t.archived_at || t.deleted_at) return;
    if (t.status === 'cancelled') { s.cancelled += 1; return; }
    s.total += 1;
    if (t.status === 'completed') s.completed += 1; else s.pending += 1;
    if (isPTaskOverdue_(t, todayIso)) s.overdue += 1;
    if (parseBool_(t.is_milestone) && t.status !== 'completed' && t.deadline && t.deadline >= todayIso) ms.push(t);
  });
  ms.sort(function (a, b) { return a.deadline < b.deadline ? -1 : a.deadline > b.deadline ? 1 : 0; });
  s.upcomingMilestones = ms.slice(0, PROJECT_LIMITS.MILESTONES_SHOWN).map(function (t) { return { id: t.project_task_id, title: t.title, deadline: t.deadline }; });
  s.targetPassed = !!(project && project.target_date && project.target_date < todayIso && project.status !== 'completed' && project.status !== 'cancelled');
  return s;
}

/**
 * Would giving `id` the dependency list `deps` create a cycle?
 * graph: id -> [dependency ids] for the other tasks of the same project. Pure.
 */
function dependencyCycle_(graph, id, deps) {
  var seen = {};
  var stack = (deps || []).slice();
  while (stack.length) {
    var cur = stack.pop();
    if (cur === id) return true;
    if (seen[cur]) continue;
    seen[cur] = true;
    (graph[cur] || []).forEach(function (d) { stack.push(d); });
  }
  return false;
}

function projectIdList_(v, label, max) {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > max) fail_(ERR.VALIDATION, label + ': up to ' + max + ' items.');
  var out = [];
  v.forEach(function (x) {
    if (typeof x !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(x)) fail_(ERR.VALIDATION, label + ' contains an invalid item.');
    if (out.indexOf(x) === -1) out.push(x);
  });
  return out;
}

/** Allowed ids = currently active ids plus whatever the record already had (an archived tag stays valid on an old record). */
function projectAllowedIds_(active, current) {
  var out = active.slice();
  (current || []).forEach(function (x) { if (x && out.indexOf(x) === -1) out.push(x); });
  return out;
}

/** Validate a project DTO (pure). ids: {categories, tags}; current: existing row or null. */
function validateProjectInput_(input, ids, current, todayIso) {
  ids = ids || {};
  var p = whitelist_(input, PROJECT_FIELDS, 'Project');
  var rec = {};
  rec.name = cleanText_(p.name, { label: 'Project name', required: true, max: PROJECT_LIMITS.NAME });
  rec.description = cleanText_(p.description === undefined ? '' : p.description, { label: 'Description', max: PROJECT_LIMITS.DESCRIPTION, multiline: true });
  rec.notes = cleanText_(p.notes === undefined ? '' : p.notes, { label: 'Notes', max: PROJECT_LIMITS.NOTES, multiline: true });
  rec.owner = cleanText_(p.owner === undefined ? '' : p.owner, { label: 'Owner', max: PROJECT_LIMITS.OWNER });
  var cat = p.categoryId ? String(p.categoryId) : '';
  var cats = projectAllowedIds_(ids.categories || [], current ? [current.category_id] : []);
  if (cat && cats.indexOf(cat) === -1) fail_(ERR.VALIDATION, 'Category is not valid.');
  rec.category_id = cat;
  rec.tag_ids_json = JSON.stringify(validateTagIdList_(p.tagIds === undefined ? [] : p.tagIds,
    projectAllowedIds_(ids.tags || [], current ? parseJsonArray_(current.tag_ids_json) : [])));
  rec.start_date = optionalDate_(p.startDate, 'Start date');
  rec.target_date = optionalDate_(p.targetDate, 'Target date');
  if (rec.start_date && rec.target_date && rec.target_date < rec.start_date) fail_(ERR.VALIDATION, 'The target date cannot be before the start date.');
  rec.status = oneOf_(p.status === undefined || p.status === '' ? 'planned' : p.status, PROJECT_STATUSES, 'Project status');
  rec.priority = oneOf_(p.priority === undefined || p.priority === '' ? 'normal' : p.priority, PROJECT_PRIORITIES, 'Priority');
  rec.actual_completion_date = optionalDate_(p.actualCompletionDate, 'Actual completion date');
  // Completion is only ever set by the user choosing "completed" (never by the target date passing).
  if (rec.status === 'completed' && !rec.actual_completion_date) rec.actual_completion_date = (current && current.actual_completion_date) || todayIso;
  if (rec.actual_completion_date && rec.start_date && rec.actual_completion_date < rec.start_date) fail_(ERR.VALIDATION, 'The completion date cannot be before the start date.');
  return { rec: rec, references: validateRefList_(p.references) };
}

/**
 * Validate a project task DTO (pure).
 * info: {tags, contacts (active ids), current (row|null), todayIso}
 */
function validatePTaskInput_(input, info) {
  info = info || {};
  var cur = info.current || null;
  var p = whitelist_(input, PTASK_FIELDS, 'Project task');
  var rec = {};
  rec.title = cleanText_(p.title, { label: 'Task title', required: true, max: LIMITS.TITLE });
  rec.description = cleanText_(p.description === undefined ? '' : p.description, { label: 'Description', max: PROJECT_LIMITS.DESCRIPTION, multiline: true });
  rec.notes = cleanText_(p.notes === undefined ? '' : p.notes, { label: 'Notes', max: PROJECT_LIMITS.NOTES, multiline: true });
  var assignees = projectIdList_(p.assigneeContactIds, 'Responsible persons', PROJECT_LIMITS.ASSIGNEES);
  var allowedContacts = projectAllowedIds_(info.contacts || [], cur ? parseJsonArray_(cur.assignee_contact_ids_json) : []);
  assignees.forEach(function (id) { if (allowedContacts.indexOf(id) === -1) fail_(ERR.VALIDATION, 'One of the responsible persons is not in your contacts.'); });
  rec.assignee_contact_ids_json = JSON.stringify(assignees);
  rec.start_date = optionalDate_(p.startDate, 'Start date');
  rec.deadline = optionalDate_(p.deadline, 'Deadline');
  if (rec.start_date && rec.deadline && rec.start_date > rec.deadline) fail_(ERR.VALIDATION, 'The start date cannot be after the deadline.');
  rec.priority = oneOf_(p.priority === undefined || p.priority === '' ? 'normal' : p.priority, PROJECT_PRIORITIES, 'Priority');
  rec.status = oneOf_(p.status === undefined || p.status === '' ? 'pending' : p.status, PTASK_STATUSES, 'Status');
  rec.progress = p.progress === undefined || p.progress === null || p.progress === '' ? (cur && cur.progress !== null ? cur.progress : 0)
    : intInRange_(p.progress, 0, 100, 'Progress');
  if (p.isMilestone !== undefined && typeof p.isMilestone !== 'boolean') fail_(ERR.VALIDATION, 'Milestone must be true or false.');
  rec.is_milestone = p.isMilestone === true;
  if (rec.is_milestone && !rec.deadline) fail_(ERR.VALIDATION, 'A milestone needs a date (deadline).');
  rec.depends_on_json = JSON.stringify(projectIdList_(p.dependsOn, 'Dependencies', PROJECT_LIMITS.DEPENDS));
  rec.tag_ids_json = JSON.stringify(validateTagIdList_(p.tagIds === undefined ? [] : p.tagIds,
    projectAllowedIds_(info.tags || [], cur ? parseJsonArray_(cur.tag_ids_json) : [])));
  if (p.sortOrder !== undefined && p.sortOrder !== null && p.sortOrder !== '') rec.sort_order = intInRange_(p.sortOrder, 0, 1000000, 'Order');
  var actual = optionalDate_(p.actualCompletionDate, 'Actual completion date');
  if (rec.status === 'completed') {
    rec.progress = 100;
    rec.actual_completion_date = actual || (cur && cur.status === 'completed' && cur.actual_completion_date) || info.todayIso;
  } else {
    rec.actual_completion_date = '';
  }
  return { rec: rec, references: validateRefList_(p.references) };
}

/* ===================== Storage ===================== */

function loadProjects_(ss) {
  var table = openTable_(ss, 'Projects');
  return { table: table, rows: readAll_(table) };
}

function loadPTasks_(ss) {
  var table = openTable_(ss, 'ProjectTasks');
  return { table: table, rows: readAll_(table) };
}

function findProject_(rows, id) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(id)) fail_(ERR.NOT_FOUND, 'Project not found.');
  for (var i = 0; i < rows.length; i++) if (rows[i].project_id === id) return rows[i];
  fail_(ERR.NOT_FOUND, 'Project not found.');
}

function findPTask_(rows, id) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(id)) fail_(ERR.NOT_FOUND, 'Project task not found.');
  for (var i = 0; i < rows.length; i++) if (rows[i].project_task_id === id) return rows[i];
  fail_(ERR.NOT_FOUND, 'Project task not found.');
}

/** 'type:id' -> [ready, non-archived document rows] for project + project_task links. */
function projectDocIndex_(ss) {
  var docs = {};
  loadDocs_(ss).rows.forEach(function (d) { if (!d.archived_at && d.state === 'ready') docs[d.document_id] = d; });
  var idx = {};
  loadLinks_(ss).rows.forEach(function (l) {
    if (l.archived_at || (l.entity_type !== 'project' && l.entity_type !== 'project_task') || !docs[l.document_id]) return;
    var k = l.entity_type + ':' + l.entity_id;
    (idx[k] = idx[k] || []).push(docs[l.document_id]);
  });
  return idx;
}

/** Lookups shared by list/detail/export (one pass over related tabs). */
function projectIndex_(ss) {
  var idx = { tagName: {}, catName: {}, contacts: contactsById_(ss), refs: refsIndex_(ss), docs: projectDocIndex_(ss), tasksByProject: {} };
  loadTags_(ss).rows.forEach(function (t) { idx.tagName[t.tag_id] = t.name; });
  listCategoriesAll_(ss, true).forEach(function (c) { idx.catName[c.category_id] = c.name; });
  idx.ptRows = loadPTasks_(ss).rows;
  idx.ptRows.forEach(function (t) { (idx.tasksByProject[t.project_id] = idx.tasksByProject[t.project_id] || []).push(t); });
  return idx;
}

function sortPTasks_(rows) {
  return rows.slice().sort(function (a, b) {
    var oa = a.sort_order === null ? 1e9 : a.sort_order, ob = b.sort_order === null ? 1e9 : b.sort_order;
    if (oa !== ob) return oa - ob;
    var da = a.deadline || '9999', db = b.deadline || '9999';
    if (da !== db) return da < db ? -1 : 1;
    return (a.created_at || '') < (b.created_at || '') ? -1 : 1;
  });
}

function projectDocSummary_(d) {
  return { id: d.document_id, title: d.title || d.original_filename, filename: d.original_filename || '', isLink: !!d.external_url && !d.drive_file_id,
    isImage: /^image\//.test(d.mime_type || ''), sizeBytes: d.size_bytes };
}

function toClientPTask_(t, idx, todayIso) {
  var ids = parseJsonArray_(t.assignee_contact_ids_json);
  var docs = idx.docs['project_task:' + t.project_task_id] || [];
  return {
    kind: 'project_task', id: t.project_task_id, projectId: t.project_id, title: t.title, description: t.description || '',
    assigneeContactIds: ids,
    assignees: ids.map(function (id) {
      var c = idx.contacts[id];
      return c ? { id: id, name: c.name, email: c.email || '', isMe: parseBool_(c.is_me), archived: !!c.archived_at } : { id: id, name: '(removed contact)', email: '', isMe: false, archived: true };
    }),
    assignedToMe: parseBool_(t.assigned_to_me), startDate: t.start_date || '', deadline: t.deadline || '',
    actualCompletionDate: t.actual_completion_date || '', priority: t.priority || 'normal', status: t.status || 'pending',
    progress: t.status === 'completed' ? 100 : (t.progress === null ? 0 : t.progress), isMilestone: parseBool_(t.is_milestone),
    dependsOn: parseJsonArray_(t.depends_on_json), notes: t.notes || '', tagIds: parseJsonArray_(t.tag_ids_json),
    sortOrder: t.sort_order === null ? 0 : t.sort_order, overdue: isPTaskOverdue_(t, todayIso),
    attachmentsCount: docs.length, attachments: docs.map(projectDocSummary_), references: idx.refs['project_task:' + t.project_task_id] || [],
    archived: !!t.archived_at, deleted: !!t.deleted_at, createdAt: t.created_at, updatedAt: t.updated_at, version: t.version || 1
  };
}

function toClientProject_(p, idx, todayIso) {
  var tasks = idx.tasksByProject[p.project_id] || [];
  var st = projectStats_(p, tasks, todayIso);
  var docs = idx.docs['project:' + p.project_id] || [];
  return {
    kind: 'project', id: p.project_id, name: p.name, description: p.description || '', categoryId: p.category_id || '',
    categoryName: idx.catName[p.category_id] || '', tagIds: parseJsonArray_(p.tag_ids_json), owner: p.owner || '',
    startDate: p.start_date || '', targetDate: p.target_date || '', actualCompletionDate: p.actual_completion_date || '',
    status: p.status || 'planned', priority: p.priority || 'normal', notes: p.notes || '',
    progress: st.progress, counts: { total: st.total, completed: st.completed, pending: st.pending, overdue: st.overdue, cancelled: st.cancelled },
    upcomingMilestones: st.upcomingMilestones, targetPassed: st.targetPassed,
    attachmentsCount: docs.length, attachments: docs.map(projectDocSummary_), references: idx.refs['project:' + p.project_id] || [],
    archived: !!p.archived_at, deleted: !!p.deleted_at, createdAt: p.created_at, updatedAt: p.updated_at, version: p.version || 1
  };
}

/* ===================== Project operations ===================== */

function projectResult_(ctx, id) {
  var idx = projectIndex_(ctx.ss);
  var p = null;
  loadProjects_(ctx.ss).rows.forEach(function (r) { if (r.project_id === id) p = r; });
  return { project: p ? toClientProject_(p, idx, localNow_().date) : null };
}

function saveProject_(ctx, input, requestId, projectId, expectedVersion) {
  var today = localNow_().date;
  var current = projectId ? findProject_(loadProjects_(ctx.ss).rows, projectId) : null;
  var v = validateProjectInput_(input, { categories: activeCategoryIds_(ctx.ss), tags: activeTagIds_(ctx.ss) }, current, today);
  var isNew = !projectId;
  var id = isNew ? newId_() : projectId;
  var ref = withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, isNew ? 'createProject' : 'updateProject', { id: projectId || null, rec: v.rec, refs: v.references, ev: expectedVersion || null }, function () {
      var data = loadProjects_(ctx.ss);
      var now = nowIso_();
      if (isNew) {
        appendRecords_(data.table, [Object.assign({ project_id: id, created_at: now, updated_at: now, archived_at: '', deleted_at: '', version: 1 }, v.rec)]);
        auditLog_(ctx.ss, 'project', id, 'create', null, { status: v.rec.status }, requestId);
      } else {
        var row = findProject_(data.rows, projectId);
        if (row.archived_at || row.deleted_at) fail_(ERR.VALIDATION, 'Restore this project before editing it.');
        checkVersion_(row, expectedVersion);
        var d = diffFields_(row, { status: v.rec.status, start_date: v.rec.start_date, target_date: v.rec.target_date, priority: v.rec.priority });
        v.rec.updated_at = now; v.rec.version = (row.version || 1) + 1;
        updateRecordCells_(data.table, row._row, v.rec);
        auditLog_(ctx.ss, 'project', projectId, 'update', d.oldV, d.newV, requestId);
      }
      addRefsInternal_(ctx.ss, 'project', id, v.references);
      return { entityId: id, result: { id: id } };
    }, { entityId: id, recover: isNew ? function (x) { return loadProjects_(ctx.ss).rows.some(function (r) { return r.project_id === x; }) ? { id: x } : null; } : null });
  });
  return projectResult_(ctx, ref.id);
}

function setProjectLifecycle_(ctx, id, action, expectedVersion, requestId) {
  oneOf_(action, ['archive', 'restore', 'delete', 'undelete'], 'Action');
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'project:' + action, { id: id, ev: expectedVersion }, function () {
      var data = loadProjects_(ctx.ss);
      var row = findProject_(data.rows, id);
      checkVersion_(row, expectedVersion);
      var now = nowIso_();
      var ch = action === 'archive' ? { archived_at: now } : action === 'restore' ? { archived_at: '' } : action === 'delete' ? { deleted_at: now } : { deleted_at: '' };
      ch.updated_at = now; ch.version = (row.version || 1) + 1;
      updateRecordCells_(data.table, row._row, ch);
      auditLog_(ctx.ss, 'project', id, action, null, null, requestId);
      return { entityId: id, result: { id: id } };
    });
  });
  return projectResult_(ctx, id);
}

/** Unlink attachments and archive reference links of one record (files stay in Drive). Inside lock. */
function detachRecordFiles_(ss, type, id, now) {
  var links = loadLinks_(ss);
  links.rows.forEach(function (l) { if (!l.archived_at && l.entity_type === type && l.entity_id === id) updateRecordCells_(links.table, l._row, { archived_at: now }); });
  var refs = loadRefs_(ss);
  refs.rows.forEach(function (r) { if (!r.archived_at && r.parent_type === type && r.parent_id === id) updateRecordCells_(refs.table, r._row, { archived_at: now, updated_at: now }); });
}

/** Clear a column value in another module's rows that pointed to a removed record (no dangling links). */
function clearLinkColumn_(ss, tab, col, ids) {
  var t;
  try { t = openTable_(ss, tab); } catch (e) { return 0; }
  var n = 0;
  readAll_(t).forEach(function (r) { if (r[col] && ids[r[col]]) { var ch = {}; ch[col] = ''; updateRecordCells_(t, r._row, ch); n += 1; } });
  return n;
}

/**
 * Permanently remove an archived/deleted project AND its tasks. Files stay in
 * Drive (DocumentLinks unlinked); reference links archived; activities/tasks
 * that pointed at the project are unlinked (kept).
 */
function deleteProjectPermanently_(ctx, id, expectedVersion, requestId) {
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'deleteProjectPermanently', { id: id, ev: expectedVersion }, function () {
      var data = loadProjects_(ctx.ss);
      var row = findProject_(data.rows, id);
      if (!row.archived_at && !row.deleted_at) fail_(ERR.VALIDATION, 'Archive or delete this project first.');
      checkVersion_(row, expectedVersion);
      var now = nowIso_();
      var pt = loadPTasks_(ctx.ss);
      var mine = pt.rows.filter(function (t) { return t.project_id === id; });
      var taskIds = {};
      mine.forEach(function (t) { taskIds[t.project_task_id] = true; detachRecordFiles_(ctx.ss, 'project_task', t.project_task_id, now); });
      detachRecordFiles_(ctx.ss, 'project', id, now);
      mine.sort(function (a, b) { return b._row - a._row; }).forEach(function (t) { deleteRecordRow_(pt.table, t._row); });
      var pid = {}; pid[id] = true;
      clearLinkColumn_(ctx.ss, 'Activities', 'project_id', pid);
      clearLinkColumn_(ctx.ss, 'Tasks', 'project_id', pid);
      clearLinkColumn_(ctx.ss, 'Tasks', 'project_task_id', taskIds);
      deleteRecordRow_(loadProjects_(ctx.ss).table, findProject_(loadProjects_(ctx.ss).rows, id)._row);
      auditLog_(ctx.ss, 'project', id, 'delete_permanent', null, { tasks_removed: mine.length }, requestId);
      return { entityId: id, result: { id: id } };
    }, { entityId: id, recover: function (x) { return loadProjects_(ctx.ss).rows.some(function (r) { return r.project_id === x; }) ? null : { id: x }; } });
  });
  return { deleted: true, id: id };
}

function validateProjectFilters_(input) {
  var p = whitelist_(input || {}, ['search', 'statuses', 'categories', 'priorities', 'tagIds', 'tagMode', 'state', 'sort'], 'Filters');
  var list = function (v, allowed, label) {
    if (v === undefined || v === null) return [];
    if (!Array.isArray(v) || v.length > 200) fail_(ERR.VALIDATION, label + ' must be a list.');
    return v.map(function (x) { var s = String(x); if (allowed && allowed.indexOf(s) === -1) fail_(ERR.VALIDATION, label + ' contains an unknown value.'); return s; });
  };
  return {
    search: cleanText_(p.search === undefined ? '' : p.search, { label: 'Search', max: 100 }).toLowerCase(),
    statuses: list(p.statuses, PROJECT_STATUSES, 'Status'), categories: list(p.categories, null, 'Category'),
    priorities: list(p.priorities, PROJECT_PRIORITIES, 'Priority'), tagIds: list(p.tagIds, null, 'Tags'),
    tagMode: p.tagMode === 'all' ? 'all' : 'any',
    state: oneOf_(p.state === undefined ? 'active' : p.state, ['active', 'archived', 'deleted', 'all'], 'Record state'),
    sort: oneOf_(p.sort === undefined ? 'updated_desc' : p.sort, PROJECT_SORTS, 'Sort')
  };
}

function projectStateMatches_(r, state) {
  if (state === 'active') return !r.archived_at && !r.deleted_at;
  if (state === 'archived') return !!r.archived_at && !r.deleted_at;
  if (state === 'deleted') return !!r.deleted_at;
  return true;
}

function projectTagsMatch_(tags, f) {
  if (!f.tagIds || !f.tagIds.length) return true;
  return f.tagMode === 'all' ? f.tagIds.every(function (x) { return tags.indexOf(x) !== -1; }) : f.tagIds.some(function (x) { return tags.indexOf(x) !== -1; });
}

function listProjects_(ctx, filters) {
  var f = validateProjectFilters_(filters);
  var today = localNow_().date;
  var idx = projectIndex_(ctx.ss);
  var items = loadProjects_(ctx.ss).rows.filter(function (p) {
    if (!projectStateMatches_(p, f.state)) return false;
    if (f.statuses.length && f.statuses.indexOf(p.status) === -1) return false;
    if (f.categories.length && f.categories.indexOf(p.category_id) === -1) return false;
    if (f.priorities.length && f.priorities.indexOf(p.priority) === -1) return false;
    var tags = parseJsonArray_(p.tag_ids_json);
    if (!projectTagsMatch_(tags, f)) return false;
    if (f.search) {
      var hay = [p.name, p.description, p.notes, p.owner, idx.catName[p.category_id] || '']
        .concat(tags.map(function (x) { return idx.tagName[x] || ''; }))
        .concat((idx.tasksByProject[p.project_id] || []).filter(function (t) { return !t.deleted_at; }).map(function (t) { return t.title; }))
        .join(' ').toLowerCase();
      if (hay.indexOf(f.search) === -1) return false;
    }
    return true;
  }).map(function (p) { return toClientProject_(p, idx, today); });
  var key = {
    updated_desc: function (p) { return p.updatedAt || ''; },
    name: function (p) { return String(p.name).toLowerCase(); },
    target_asc: function (p) { return p.targetDate || '9999-12-31'; },
    start_desc: function (p) { return p.startDate || '0000-01-01'; },
    progress_desc: function (p) { return p.progress === null ? -1 : p.progress; },
    progress_asc: function (p) { return p.progress === null ? 101 : p.progress; },
    status: function (p) { return PROJECT_STATUSES.indexOf(p.status); },
    priority: function (p) { return -PROJECT_PRIORITIES.indexOf(p.priority); }
  }[f.sort];
  var desc = f.sort === 'updated_desc' || f.sort === 'start_desc' || f.sort === 'progress_desc';
  items.sort(function (x, y) {
    var a = key(x), b = key(y);
    if (a !== b) return (a < b ? -1 : 1) * (desc ? -1 : 1);
    return x.id < y.id ? -1 : 1;
  });
  return { items: items, total: items.length, filters: f, today: today };
}

/** Project detail: header + tasks (active) + hidden tasks (archived/deleted) + files + links. */
function getProject_(ctx, id) {
  var row = findProject_(loadProjects_(ctx.ss).rows, id);
  var today = localNow_().date;
  var idx = projectIndex_(ctx.ss);
  var tasks = sortPTasks_(idx.tasksByProject[id] || []);
  return {
    project: toClientProject_(row, idx, today),
    tasks: tasks.filter(function (t) { return !t.archived_at && !t.deleted_at; }).map(function (t) { return toClientPTask_(t, idx, today); }),
    hiddenTasks: tasks.filter(function (t) { return t.archived_at || t.deleted_at; }).map(function (t) { return toClientPTask_(t, idx, today); }),
    today: today
  };
}

/* ===================== Project task operations ===================== */

function ptaskResult_(ctx, taskId) {
  var today = localNow_().date;
  var idx = projectIndex_(ctx.ss);
  var t = null;
  idx.ptRows.forEach(function (r) { if (r.project_task_id === taskId) t = r; });
  var p = null;
  if (t) loadProjects_(ctx.ss).rows.forEach(function (r) { if (r.project_id === t.project_id) p = r; });
  return { task: t ? toClientPTask_(t, idx, today) : null, project: p ? toClientProject_(p, idx, today) : null };
}

function activeContactIds_(ss) {
  return loadContacts_(ss).rows.filter(function (c) { return !c.archived_at; }).map(function (c) { return c.contact_id; });
}

/** Check dependencies against the project's tasks (same project, exist, not deleted, no cycle). Inside lock. */
function checkDependencies_(rows, projectId, selfId, deps) {
  var byId = {};
  rows.forEach(function (t) { byId[t.project_task_id] = t; });
  deps.forEach(function (d) {
    if (d === selfId) fail_(ERR.VALIDATION, 'A task cannot depend on itself.');
    var t = byId[d];
    if (!t || t.deleted_at) fail_(ERR.VALIDATION, 'A dependency was not found.');
    if (t.project_id !== projectId) fail_(ERR.VALIDATION, 'Dependencies must be tasks in the same project.');
  });
  var graph = {};
  rows.forEach(function (t) { if (t.project_id === projectId && t.project_task_id !== selfId) graph[t.project_task_id] = parseJsonArray_(t.depends_on_json); });
  if (dependencyCycle_(graph, selfId, deps)) fail_(ERR.VALIDATION, 'These dependencies would create a loop (A waits for B, B waits for A).');
}

function saveProjectTask_(ctx, projectId, input, requestId, taskId, expectedVersion) {
  var today = localNow_().date;
  var project = findProject_(loadProjects_(ctx.ss).rows, projectId);
  var current = taskId ? findPTask_(loadPTasks_(ctx.ss).rows, taskId) : null;
  if (current && current.project_id !== projectId) fail_(ERR.NOT_FOUND, 'Project task not found.');
  var v = validatePTaskInput_(input, { tags: activeTagIds_(ctx.ss), contacts: activeContactIds_(ctx.ss), current: current, todayIso: today });
  v.rec.assigned_to_me = assignedToMe_(parseJsonArray_(v.rec.assignee_contact_ids_json), contactsById_(ctx.ss), ctx.identity.email);
  var isNew = !taskId;
  var id = isNew ? newId_() : taskId;
  var ref = withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, isNew ? 'createProjectTask' : 'updateProjectTask', { p: projectId, id: taskId || null, rec: v.rec, refs: v.references, ev: expectedVersion || null }, function () {
      var prow = findProject_(loadProjects_(ctx.ss).rows, projectId);
      if (prow.archived_at || prow.deleted_at) fail_(ERR.VALIDATION, 'Restore this project before changing its tasks.');
      var data = loadPTasks_(ctx.ss);
      checkDependencies_(data.rows, projectId, id, parseJsonArray_(v.rec.depends_on_json));
      var now = nowIso_();
      if (isNew) {
        if (v.rec.sort_order === undefined) {
          var max = 0;
          data.rows.forEach(function (t) { if (t.project_id === projectId && t.sort_order !== null && t.sort_order > max) max = t.sort_order; });
          v.rec.sort_order = max + 10;
        }
        appendRecords_(data.table, [Object.assign({ project_task_id: id, project_id: projectId, created_at: now, updated_at: now, archived_at: '', deleted_at: '', version: 1 }, v.rec)]);
        auditLog_(ctx.ss, 'project_task', id, 'create', null, { status: v.rec.status, project_id: projectId }, requestId);
      } else {
        var row = findPTask_(data.rows, taskId);
        if (row.archived_at || row.deleted_at) fail_(ERR.VALIDATION, 'Restore this task before editing it.');
        checkVersion_(row, expectedVersion);
        var d = diffFields_(row, { status: v.rec.status, progress: v.rec.progress, deadline: v.rec.deadline, start_date: v.rec.start_date });
        v.rec.updated_at = now; v.rec.version = (row.version || 1) + 1;
        updateRecordCells_(data.table, row._row, v.rec);
        auditLog_(ctx.ss, 'project_task', taskId, 'update', d.oldV, d.newV, requestId);
      }
      addRefsInternal_(ctx.ss, 'project_task', id, v.references);
      return { entityId: id, result: { id: id } };
    }, { entityId: id, recover: isNew ? function (x) { return loadPTasks_(ctx.ss).rows.some(function (r) { return r.project_task_id === x; }) ? { id: x } : null; } : null });
  });
  return ptaskResult_(ctx, ref.id);
}

/** Progress a task had before it was last marked completed (from the audit trail); 0 if unknown. */
function progressBeforeCompletion_(ss, taskId) {
  var best = null;
  try {
    readAll_(openTable_(ss, 'ActivityLog')).forEach(function (r) {
      if (r.entity_type !== 'project_task' || r.entity_id !== taskId) return;
      var nv = {}, ov = {};
      try { nv = JSON.parse(r.new_values_json || '{}'); ov = JSON.parse(r.old_values_json || '{}'); } catch (e) { return; }
      if (nv.status === 'completed' && ov.progress !== undefined && ov.progress !== null && ov.progress !== '' && (!best || r.changed_at >= best.at)) {
        best = { at: r.changed_at, p: Number(ov.progress) };
      }
    });
  } catch (e) { /* audit unavailable */ }
  return best && isFinite(best.p) && best.p < 100 ? best.p : 0;
}

/**
 * Quick status change (project task table, Gantt, or My Tasks). Completing sets
 * progress 100 + actual_completion_date = today; undoing clears the date and
 * restores the progress recorded before completion. Updates the SAME row.
 */
function setProjectTaskStatus_(ctx, id, status, expectedVersion, requestId) {
  oneOf_(status, PTASK_STATUSES, 'Status');
  var today = localNow_().date;
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'setProjectTaskStatus', { id: id, s: status, ev: expectedVersion }, function () {
      var data = loadPTasks_(ctx.ss);
      var row = findPTask_(data.rows, id);
      if (row.archived_at || row.deleted_at) fail_(ERR.VALIDATION, 'Restore this task first.');
      var prow = findProject_(loadProjects_(ctx.ss).rows, row.project_id);
      if (prow.archived_at || prow.deleted_at) fail_(ERR.VALIDATION, 'Restore this project first.');
      checkVersion_(row, expectedVersion);
      var ch = { status: status };
      if (status === 'completed') {
        ch.progress = 100;
        ch.actual_completion_date = row.status === 'completed' && row.actual_completion_date ? row.actual_completion_date : today;
      } else {
        ch.actual_completion_date = '';
        if (row.status === 'completed') ch.progress = progressBeforeCompletion_(ctx.ss, id);
      }
      var d = diffFields_(row, ch);
      ch.updated_at = nowIso_(); ch.version = (row.version || 1) + 1;
      updateRecordCells_(data.table, row._row, ch);
      auditLog_(ctx.ss, 'project_task', id, 'status', d.oldV, d.newV, requestId);
      return { entityId: id, result: { id: id } };
    });
  });
  var out = ptaskResult_(ctx, id);
  out.item = out.task ? myItemFromClient_(out.task, out.project) : null;
  return out;
}

function setProjectTaskLifecycle_(ctx, id, action, expectedVersion, requestId) {
  oneOf_(action, ['archive', 'restore', 'delete', 'undelete'], 'Action');
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'project_task:' + action, { id: id, ev: expectedVersion }, function () {
      var data = loadPTasks_(ctx.ss);
      var row = findPTask_(data.rows, id);
      findProject_(loadProjects_(ctx.ss).rows, row.project_id);
      checkVersion_(row, expectedVersion);
      var now = nowIso_();
      var ch = action === 'archive' ? { archived_at: now } : action === 'restore' ? { archived_at: '' } : action === 'delete' ? { deleted_at: now } : { deleted_at: '' };
      ch.updated_at = now; ch.version = (row.version || 1) + 1;
      updateRecordCells_(data.table, row._row, ch);
      auditLog_(ctx.ss, 'project_task', id, action, null, null, requestId);
      return { entityId: id, result: { id: id } };
    });
  });
  return ptaskResult_(ctx, id);
}

function deleteProjectTaskPermanently_(ctx, id, expectedVersion, requestId) {
  var res = withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'deleteProjectTaskPermanently', { id: id, ev: expectedVersion }, function () {
      var data = loadPTasks_(ctx.ss);
      var row = findPTask_(data.rows, id);
      if (!row.archived_at && !row.deleted_at) fail_(ERR.VALIDATION, 'Archive or delete this task first.');
      checkVersion_(row, expectedVersion);
      var now = nowIso_();
      detachRecordFiles_(ctx.ss, 'project_task', id, now);
      data.rows.forEach(function (t) {
        var deps = parseJsonArray_(t.depends_on_json);
        if (deps.indexOf(id) !== -1) updateRecordCells_(data.table, t._row, { depends_on_json: JSON.stringify(deps.filter(function (x) { return x !== id; })) });
      });
      var ids = {}; ids[id] = true;
      clearLinkColumn_(ctx.ss, 'Tasks', 'project_task_id', ids);
      deleteRecordRow_(data.table, row._row);
      auditLog_(ctx.ss, 'project_task', id, 'delete_permanent', null, { title_removed: true }, requestId);
      return { entityId: id, result: { id: id, projectId: row.project_id } };
    }, { entityId: id, recover: function (x) { return loadPTasks_(ctx.ss).rows.some(function (r) { return r.project_task_id === x; }) ? null : { id: x }; } });
  });
  return { deleted: true, id: id, projectId: (res && res.projectId) || '' };
}

function getProjectTask_(ctx, id) {
  var row = findPTask_(loadPTasks_(ctx.ss).rows, id);
  findProject_(loadProjects_(ctx.ss).rows, row.project_id);
  var out = toClientPTask_(row, projectIndex_(ctx.ss), localNow_().date);
  out.attachments = docsFor_(ctx.ss, 'project_task', id);
  return out;
}

/** Re-order tasks inside one project (ids in display order). */
function reorderProjectTasks_(ctx, projectId, ids, requestId) {
  var list = projectIdList_(ids, 'Order', 1000);
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'reorderProjectTasks', { p: projectId, ids: list }, function () {
      findProject_(loadProjects_(ctx.ss).rows, projectId);
      var data = loadPTasks_(ctx.ss);
      var byId = {};
      data.rows.forEach(function (t) { if (t.project_id === projectId) byId[t.project_task_id] = t; });
      list.forEach(function (x) { if (!byId[x]) fail_(ERR.NOT_FOUND, 'Project task not found.'); });
      list.forEach(function (x, i) { if (byId[x].sort_order !== (i + 1) * 10) updateRecordCells_(data.table, byId[x]._row, { sort_order: (i + 1) * 10 }); });
      return { entityId: projectId, result: { ok: true } };
    });
  });
  return getProject_(ctx, projectId);
}

/* ===================== My Tasks link ===================== */

function myItemFromClient_(t, p) {
  return {
    kind: 'project_task', id: t.id, title: t.title, projectId: t.projectId, projectName: p ? p.name : '', dueDate: t.deadline,
    dueTime: '', startDate: t.startDate, status: t.status, priority: t.priority, overdue: t.overdue, progress: t.progress,
    isMilestone: t.isMilestone, version: t.version, tagIds: t.tagIds, categoryId: p ? p.categoryId : '',
    assignees: t.assignees.map(function (a) { return a.name; }), completedAt: t.actualCompletionDate, attachments: t.attachmentsCount
  };
}

/**
 * Project tasks assigned to me, as linked My Tasks items (global; called by
 * listMyTasks_ in Tasks.gs). Active tasks in projects that are not archived,
 * deleted, completed or cancelled. Completed: only those completed in the last
 * 14 days. Cancelled tasks are hidden. f: My Tasks filters.
 */
function myProjectTaskItems_(ss, todayIso, nowHHmm, f) {
  f = f || {};
  var out = { overdue: [], today: [], upcoming: [], unscheduled: [], completed: [] };
  var projects = {};
  try { loadProjects_(ss).rows.forEach(function (p) { projects[p.project_id] = p; }); } catch (e) { return out; }
  var idx = projectIndex_(ss);
  var cutoff = addDaysIso_(todayIso, -PROJECT_LIMITS.COMPLETED_WINDOW_DAYS);
  var has = function (a) { return Array.isArray(a) && a.length > 0; };
  idx.ptRows.forEach(function (t) {
    if (t.archived_at || t.deleted_at || !parseBool_(t.assigned_to_me)) return;
    var p = projects[t.project_id];
    if (!p || p.archived_at || p.deleted_at || p.status === 'completed' || p.status === 'cancelled') return;
    if (t.status === 'cancelled') return;
    if (t.status === 'completed' && !(t.actual_completion_date && t.actual_completion_date >= cutoff)) return;
    if (has(f.priorities) && f.priorities.indexOf(t.priority) === -1) return;
    if (has(f.statuses) && f.statuses.indexOf(t.status) === -1) return;
    if (has(f.categories) && f.categories.indexOf(p.category_id) === -1) return;
    if (has(f.tagIds) && !projectTagsMatch_(parseJsonArray_(t.tag_ids_json), f)) return;
    if ((f.from || f.to) && (!t.deadline || (f.from && t.deadline < f.from) || (f.to && t.deadline > f.to))) return;
    if (f.search) {
      var hay = [t.title, t.description, t.notes, p.name].join(' ').toLowerCase();
      if (hay.indexOf(String(f.search).toLowerCase()) === -1) return;
    }
    var c = toClientPTask_(t, idx, todayIso);
    var item = myItemFromClient_(c, { name: p.name, categoryId: p.category_id || '' });
    if (t.status === 'completed') out.completed.push(item);
    else if (c.overdue) out.overdue.push(item);
    else if (!t.deadline) out.unscheduled.push(item);
    else if (t.deadline === todayIso) out.today.push(item);
    else out.upcoming.push(item);
  });
  var byDue = function (a, b) { var x = a.dueDate || '9999', y = b.dueDate || '9999'; return x < y ? -1 : x > y ? 1 : (a.id < b.id ? -1 : 1); };
  ['overdue', 'today', 'upcoming', 'unscheduled'].forEach(function (k) { out[k].sort(byDue); });
  out.completed.sort(function (a, b) { return (a.completedAt || '') < (b.completedAt || '') ? 1 : -1; });
  return out;
}

/* ===================== Export hook ===================== */

/**
 * Tables for the Export engine. filters: {projectId?, includeArchived?}
 * (other keys are ignored). Deleted records are never exported.
 */
function projectExportTables_(ctx, filters) {
  filters = isPlainObject_(filters) ? filters : {};
  var pid = filters.projectId ? String(filters.projectId) : '';
  if (pid && !/^[A-Za-z0-9-]{8,64}$/.test(pid)) fail_(ERR.VALIDATION, 'Project is not valid.');
  var incArch = filters.includeArchived === true;
  var today = localNow_().date;
  var idx = projectIndex_(ctx.ss);
  var keep = function (r) { return !r.deleted_at && (incArch || !r.archived_at); };
  var projects = loadProjects_(ctx.ss).rows.filter(function (p) { return keep(p) && (!pid || p.project_id === pid); });
  if (pid && !projects.length) fail_(ERR.NOT_FOUND, 'Project not found.');
  var tagNames = function (json) { return parseJsonArray_(json).map(function (x) { return idx.tagName[x] || ''; }).filter(Boolean).join('; '); };
  var refUrls = function (k) { return (idx.refs[k] || []).map(function (r) { return r.url; }).join(' | '); };
  var docNames = function (k) { return (idx.docs[k] || []).map(function (d) { return d.original_filename || d.title || d.external_url || ''; }).join('; '); };
  var docIds = function (k) { return (idx.docs[k] || []).map(function (d) { return d.document_id; }).join('; '); };
  var pRows = projects.map(function (p) {
    var st = projectStats_(p, idx.tasksByProject[p.project_id] || [], today);
    var k = 'project:' + p.project_id;
    return [p.project_id, p.name, p.description || '', idx.catName[p.category_id] || '', tagNames(p.tag_ids_json), p.owner || '',
      p.start_date || '', p.target_date || '', p.actual_completion_date || '', p.status || '', p.priority || '',
      st.progress === null ? '' : st.progress, st.total, st.completed, st.pending, st.overdue, refUrls(k), docNames(k), docIds(k),
      p.notes || '', p.archived_at ? 'yes' : 'no', p.created_at || '', p.updated_at || ''];
  });
  var names = {};
  projects.forEach(function (p) { names[p.project_id] = p.name; });
  var titles = {};
  idx.ptRows.forEach(function (t) { titles[t.project_task_id] = t.title; });
  var tRows = [];
  projects.forEach(function (p) {
    sortPTasks_(idx.tasksByProject[p.project_id] || []).filter(keep).forEach(function (t) {
      var people = parseJsonArray_(t.assignee_contact_ids_json).map(function (id) { return idx.contacts[id]; }).filter(Boolean);
      var k = 'project_task:' + t.project_task_id;
      tRows.push([t.project_task_id, t.project_id, names[t.project_id] || '', t.title, t.description || '',
        people.map(function (c) { return c.name; }).join('; '), people.map(function (c) { return c.email || ''; }).filter(Boolean).join('; '),
        parseBool_(t.assigned_to_me) ? 'yes' : 'no', t.start_date || '', t.deadline || '', t.actual_completion_date || '',
        t.priority || '', t.status || '', t.status === 'completed' ? 100 : (t.progress === null ? 0 : t.progress),
        isPTaskOverdue_(t, today) ? 'yes' : 'no', parseBool_(t.is_milestone) ? 'yes' : 'no',
        parseJsonArray_(t.depends_on_json).map(function (x) { return titles[x] || x; }).join('; '), tagNames(t.tag_ids_json),
        refUrls(k), docNames(k), docIds(k), t.notes || '', t.archived_at ? 'yes' : 'no']);
    });
  });
  return { tables: [
    { name: 'Projects', headers: ['Project ID', 'Name', 'Description', 'Category', 'Tags', 'Owner', 'Start date', 'Target date',
      'Actual completion date', 'Status', 'Priority', 'Progress (%)', 'Total tasks', 'Completed tasks', 'Pending tasks', 'Overdue tasks',
      'Reference URLs', 'Attachments', 'Attachment document IDs', 'Notes', 'Archived', 'Created', 'Updated'], rows: pRows },
    { name: 'Project tasks', headers: ['Task ID', 'Project ID', 'Project', 'Task', 'Description', 'Responsible persons', 'Responsible emails',
      'Assigned to me', 'Start date', 'Deadline', 'Actual completion date', 'Priority', 'Status', 'Progress (%)', 'Overdue', 'Milestone',
      'Depends on', 'Tags', 'Reference URLs', 'Attachments', 'Attachment document IDs', 'Notes', 'Archived'], rows: tRows }
  ] };
}

/* ---------- Public endpoints ---------- */
function listProjects(filters) { return respond_(null, function () { return listProjects_(requireWorkspace_(), filters); }); }
function getProject(id) { return respond_(null, function () { return getProject_(requireWorkspace_(), id); }); }
function saveProject(payload, requestId, projectId, expectedVersion) {
  return respond_(requestId, function () { return saveProject_(requireWorkspace_(), payload, requestId, projectId || null, projectId ? expectedVersion : null); });
}
function archiveProject(id, ev, rid) { return respond_(rid, function () { return setProjectLifecycle_(requireWorkspace_(), id, 'archive', ev, rid); }); }
function restoreProject(id, ev, rid) { return respond_(rid, function () { return setProjectLifecycle_(requireWorkspace_(), id, 'restore', ev, rid); }); }
function deleteProject(id, ev, rid) { return respond_(rid, function () { return setProjectLifecycle_(requireWorkspace_(), id, 'delete', ev, rid); }); }
function undeleteProject(id, ev, rid) { return respond_(rid, function () { return setProjectLifecycle_(requireWorkspace_(), id, 'undelete', ev, rid); }); }
function deleteProjectPermanently(id, ev, rid) { return respond_(rid, function () { return deleteProjectPermanently_(requireWorkspace_(), id, ev, rid); }); }
function getProjectTask(id) { return respond_(null, function () { return getProjectTask_(requireWorkspace_(), id); }); }
function saveProjectTask(projectId, payload, requestId, taskId, expectedVersion) {
  return respond_(requestId, function () { return saveProjectTask_(requireWorkspace_(), projectId, payload, requestId, taskId || null, taskId ? expectedVersion : null); });
}
function setProjectTaskStatus(id, status, expectedVersion, requestId) {
  return respond_(requestId, function () { return setProjectTaskStatus_(requireWorkspace_(), id, status, expectedVersion, requestId); });
}
function archiveProjectTask(id, ev, rid) { return respond_(rid, function () { return setProjectTaskLifecycle_(requireWorkspace_(), id, 'archive', ev, rid); }); }
function restoreProjectTask(id, ev, rid) { return respond_(rid, function () { return setProjectTaskLifecycle_(requireWorkspace_(), id, 'restore', ev, rid); }); }
function deleteProjectTask(id, ev, rid) { return respond_(rid, function () { return setProjectTaskLifecycle_(requireWorkspace_(), id, 'delete', ev, rid); }); }
function undeleteProjectTask(id, ev, rid) { return respond_(rid, function () { return setProjectTaskLifecycle_(requireWorkspace_(), id, 'undelete', ev, rid); }); }
function deleteProjectTaskPermanently(id, ev, rid) { return respond_(rid, function () { return deleteProjectTaskPermanently_(requireWorkspace_(), id, ev, rid); }); }
function reorderProjectTasks(projectId, ids, rid) { return respond_(rid, function () { return reorderProjectTasks_(requireWorkspace_(), projectId, ids, rid); }); }
