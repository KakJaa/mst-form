/**
 * LifePlanner OS v2 — References.gs
 * Multiple labelled reference URLs per record (task, activity, project,
 * project_task). http(s) only; re-validated on read. Archive = soft remove.
 */

var PARENT_TYPES = Object.freeze(['task', 'activity', 'project', 'project_task']);

function loadRefs_(ss) {
  var table = openTable_(ss, 'ReferenceLinks');
  return { table: table, rows: readAll_(table) };
}

function validateRefInput_(input) {
  var p = whitelist_(input, ['label', 'url', 'description'], 'Reference link');
  var url = optionalUrl_(p.url);
  if (!url) fail_(ERR.VALIDATION, 'Enter a web address starting with https://');
  var label = cleanText_(p.label === undefined ? '' : p.label, { label: 'Link label', max: 120 });
  if (!label) label = url.replace(/^https?:\/\//i, '').split(/[\/?#]/)[0];
  return { label: label, url: url, description: cleanText_(p.description === undefined ? '' : p.description, { label: 'Description', max: 500 }) };
}

function toClientRef_(r) {
  var safe = /^https?:\/\/[^\s<>"']+$/i.test(r.url) ? r.url : '';
  return { id: r.reference_id, parentType: r.parent_type, parentId: r.parent_id, label: r.label, url: safe, description: r.description, version: r.version || 1 };
}

/** Active references for one parent (ordered by creation). */
function refsFor_(ss, parentType, parentId) {
  return loadRefs_(ss).rows.filter(function (r) { return !r.archived_at && r.parent_type === parentType && r.parent_id === parentId; })
    .sort(function (a, b) { return a.created_at < b.created_at ? -1 : 1; }).map(toClientRef_);
}

/** Map parentKey -> [refs] for bulk list views. */
function refsIndex_(ss) {
  var idx = {};
  loadRefs_(ss).rows.forEach(function (r) {
    if (r.archived_at) return;
    var k = r.parent_type + ':' + r.parent_id;
    (idx[k] = idx[k] || []).push(toClientRef_(r));
  });
  return idx;
}

/** Verify a parent record belongs to this workspace (generic). */
function checkParent_(ss, parentType, parentId) {
  oneOf_(parentType, PARENT_TYPES.concat(['goal']), 'Record type');
  var spec = { task: ['Tasks', 'task_id'], activity: ['Activities', 'activity_id'], project: ['Projects', 'project_id'],
    project_task: ['ProjectTasks', 'project_task_id'], goal: ['Goals', 'goal_id'] }[parentType];
  if (typeof parentId !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(parentId)) fail_(ERR.NOT_FOUND, 'Record not found.');
  var rows = readAll_(openTable_(ss, spec[0]));
  for (var i = 0; i < rows.length; i++) if (rows[i][spec[1]] === parentId && !rows[i].deleted_at) return rows[i];
  fail_(ERR.NOT_FOUND, 'Record not found.');
}

/** Insert refs for a parent inside an existing lock/journal (used by record saves). */
function addRefsInternal_(ss, parentType, parentId, refs) {
  if (!refs || !refs.length) return 0;
  var t = loadRefs_(ss);
  var existing = {};
  t.rows.forEach(function (r) { if (!r.archived_at && r.parent_type === parentType && r.parent_id === parentId) existing[r.url] = true; });
  var now = nowIso_();
  var inserts = [];
  refs.forEach(function (r) {
    if (existing[r.url]) return;
    existing[r.url] = true;
    inserts.push({ reference_id: newId_(), parent_type: parentType, parent_id: parentId, label: r.label, url: r.url,
      description: r.description || '', created_at: now, updated_at: now, archived_at: '', version: 1 });
  });
  appendRecords_(t.table, inserts);
  return inserts.length;
}

/** Validate a list of {label,url,description} from a record form (max 30). */
function validateRefList_(list) {
  if (list === undefined || list === null) return [];
  if (!Array.isArray(list) || list.length > 30) fail_(ERR.VALIDATION, 'Up to 30 reference links per save.');
  return list.map(validateRefInput_);
}

function addReference_(ctx, parentType, parentId, input, requestId) {
  checkParent_(ctx.ss, parentType, parentId);
  var v = validateRefInput_(input);
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'addReference', { t: parentType, p: parentId, v: v }, function () {
      addRefsInternal_(ctx.ss, parentType, parentId, [v]);
      return { entityId: parentId, result: { ok: true } };
    });
  });
  return refsFor_(ctx.ss, parentType, parentId);
}

function updateReference_(ctx, refId, input, expectedVersion, requestId) {
  var v = validateRefInput_(input);
  var parent = null;
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'updateReference', { id: refId, v: v, ev: expectedVersion }, function () {
      var t = loadRefs_(ctx.ss);
      var row = t.rows.filter(function (r) { return r.reference_id === refId; })[0];
      if (!row) fail_(ERR.NOT_FOUND, 'Link not found.');
      if ((row.version || 1) !== intInRange_(expectedVersion, 1, 1e9, 'Version')) fail_(ERR.CONFLICT, 'This link was changed in another window.');
      updateRecordCells_(t.table, row._row, { label: v.label, url: v.url, description: v.description, updated_at: nowIso_(), version: (row.version || 1) + 1 });
      return { entityId: refId, result: { t: row.parent_type, p: row.parent_id } };
    });
  });
  var t2 = loadRefs_(ctx.ss).rows.filter(function (r) { return r.reference_id === refId; })[0];
  parent = t2 ? [t2.parent_type, t2.parent_id] : null;
  return parent ? refsFor_(ctx.ss, parent[0], parent[1]) : [];
}

function removeReference_(ctx, refId, requestId) {
  var row = loadRefs_(ctx.ss).rows.filter(function (r) { return r.reference_id === refId; })[0];
  if (!row) fail_(ERR.NOT_FOUND, 'Link not found.');
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'removeReference', { id: refId }, function () {
      var t = loadRefs_(ctx.ss);
      var r = t.rows.filter(function (x) { return x.reference_id === refId; })[0];
      if (r && !r.archived_at) updateRecordCells_(t.table, r._row, { archived_at: nowIso_(), updated_at: nowIso_() });
      return { entityId: refId, result: { ok: true } };
    });
  });
  return refsFor_(ctx.ss, row.parent_type, row.parent_id);
}

/* ---------- Public endpoints ---------- */
function listReferences(parentType, parentId) {
  return respond_(null, function () { var ctx = requireWorkspace_(); checkParent_(ctx.ss, parentType, parentId); return refsFor_(ctx.ss, parentType, parentId); });
}
function addReference(parentType, parentId, payload, requestId) {
  return respond_(requestId, function () { return addReference_(requireWorkspace_(), parentType, parentId, payload, requestId); });
}
function updateReference(refId, payload, expectedVersion, requestId) {
  return respond_(requestId, function () { return updateReference_(requireWorkspace_(), refId, payload, expectedVersion, requestId); });
}
function removeReference(refId, requestId) {
  return respond_(requestId, function () { return removeReference_(requireWorkspace_(), refId, requestId); });
}
