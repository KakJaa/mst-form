/**
 * WorkPlanner v2 — Categories.gs
 * Categories live in the Categories tab (never hard-coded in views). One main
 * category per activity/task/project. Manager: create, rename, colour, icon,
 * reorder, archive/reactivate, and SAFE merge (re-points every reference, keeps
 * the source as an archived redirect; nothing deleted).
 */

var CATEGORY_FIELDS = Object.freeze(['name', 'color', 'icon']);
var CATEGORY_REF_TABLES = Object.freeze([['Tasks', 'category_id'], ['Activities', 'category_id'], ['Projects', 'category_id']]);

function loadCategories_(ss) {
  var table = openTable_(ss, 'Categories');
  return { table: table, rows: readAll_(table) };
}

function toClientCategory_(c, usage) {
  return {
    id: c.category_id, name: c.name, icon: c.icon || 'tag', color: c.color || '#78909C', order: c.sort_order || 0,
    archived: !c.active || !!c.archived_at, mergedInto: c.merged_into_category_id || '', version: c.version || 1,
    usage: usage ? (usage[c.category_id] || 0) : undefined
  };
}

/** Active categories (or all), ordered. */
function listCategoriesAll_(ss, includeArchived) {
  return loadCategories_(ss).rows
    .filter(function (c) { return !c.merged_into_category_id && (includeArchived || (c.active && !c.archived_at)); })
    .sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'en', { sensitivity: 'base' }); });
}

function activeCategoryIds_(ss) {
  return listCategoriesAll_(ss, false).map(function (c) { return c.category_id; });
}

/** Resolve a (possibly merged) category id to its canonical id. */
function canonicalCategoryMap_(ss) {
  var map = {};
  loadCategories_(ss).rows.forEach(function (c) { map[c.category_id] = c.merged_into_category_id || c.category_id; });
  return map;
}

function categoryUsage_(ss) {
  var u = {};
  CATEGORY_REF_TABLES.forEach(function (pair) {
    readAll_(openTable_(ss, pair[0])).forEach(function (r) {
      if (r.deleted_at) return;
      var id = r[pair[1]];
      if (id) u[id] = (u[id] || 0) + 1;
    });
  });
  return u;
}

function validateCategoryInput_(input, partial) {
  var p = whitelist_(input, CATEGORY_FIELDS, 'Category');
  var out = {};
  if (!partial || 'name' in p) out.name = cleanText_(p.name, { label: 'Category name', required: true, max: LIMITS.CATEGORY_NAME });
  if ('color' in p) { if (!validHexColor_(p.color)) fail_(ERR.VALIDATION, 'Colour must look like #597DBA.'); out.color = p.color.toUpperCase(); }
  if ('icon' in p) out.icon = oneOf_(p.icon, CATEGORY_ICONS, 'Icon');
  return out;
}

function listCategories_(ctx, query) {
  var q = whitelist_(query || {}, ['includeArchived', 'withUsage'], 'Query');
  var usage = q.withUsage ? categoryUsage_(ctx.ss) : null;
  return listCategoriesAll_(ctx.ss, q.includeArchived === true).map(function (c) { return toClientCategory_(c, usage); });
}

function createCategory_(ctx, input, requestId) {
  var v = validateCategoryInput_(input, false);
  var key = normalizeCategoryName_(v.name);
  var ref = withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'createCategory', { k: key, v: v }, function () {
      var data = loadCategories_(ctx.ss);
      var clash = null;
      data.rows.forEach(function (c) { if (!c.merged_into_category_id && (c.normalized_name || normalizeCategoryName_(c.name)) === key) clash = c; });
      if (clash) return { entityId: clash.category_id, result: { id: clash.category_id, status: (clash.active && !clash.archived_at) ? 'existing' : 'archived_match' } };
      var id = newId_();
      var now = nowIso_();
      var maxOrder = data.rows.reduce(function (m, c) { return Math.max(m, c.sort_order || 0); }, 0);
      appendRecords_(data.table, [{ category_id: id, name: v.name, icon: v.icon || 'tag', color: v.color || '#78909C', sort_order: maxOrder + 1,
        active: true, normalized_name: key, created_at: now, updated_at: now, version: 1, merged_into_category_id: '', archived_at: '' }]);
      return { entityId: id, result: { id: id, status: 'created' } };
    });
  });
  return { status: ref.status, id: ref.id, categories: listCategories_(ctx, { includeArchived: true, withUsage: true }) };
}

function findCategoryRow_(rows, id) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(id)) fail_(ERR.NOT_FOUND, 'Category not found.');
  for (var i = 0; i < rows.length; i++) if (rows[i].category_id === id) return rows[i];
  fail_(ERR.NOT_FOUND, 'Category not found.');
}

function updateCategory_(ctx, id, input, expectedVersion, requestId) {
  var v = validateCategoryInput_(input, true);
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'updateCategory', { id: id, v: v, ev: expectedVersion }, function () {
      var data = loadCategories_(ctx.ss);
      var row = findCategoryRow_(data.rows, id);
      if ((row.version || 1) !== intInRange_(expectedVersion, 1, 1e9, 'Version')) fail_(ERR.CONFLICT, 'This category was changed in another window. Reload it.');
      var changes = {};
      if (v.name !== undefined) {
        var key = normalizeCategoryName_(v.name);
        data.rows.forEach(function (c) {
          if (c.category_id !== id && !c.merged_into_category_id && (c.normalized_name || normalizeCategoryName_(c.name)) === key) {
            fail_(ERR.CONFLICT, 'A category named "' + c.name + '" already exists. Use Merge instead.');
          }
        });
        changes.name = v.name; changes.normalized_name = key;
      }
      if (v.color) changes.color = v.color;
      if (v.icon) changes.icon = v.icon;
      changes.updated_at = nowIso_();
      changes.version = (row.version || 1) + 1;
      updateRecordCells_(data.table, row._row, changes);
      return { entityId: id, result: { ok: true } };
    });
  });
  return { categories: listCategories_(ctx, { includeArchived: true, withUsage: true }) };
}

/** Archive or reactivate. Archived categories keep all their history. */
function setCategoryArchived_(ctx, id, archived, expectedVersion, requestId) {
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, archived ? 'archiveCategory' : 'reactivateCategory', { id: id, ev: expectedVersion }, function () {
      var data = loadCategories_(ctx.ss);
      var row = findCategoryRow_(data.rows, id);
      if (row.merged_into_category_id) fail_(ERR.VALIDATION, 'This category was merged into another one.');
      if ((row.version || 1) !== intInRange_(expectedVersion, 1, 1e9, 'Version')) fail_(ERR.CONFLICT, 'This category was changed in another window. Reload it.');
      updateRecordCells_(data.table, row._row, { active: !archived, archived_at: archived ? nowIso_() : '', updated_at: nowIso_(), version: (row.version || 1) + 1 });
      return { entityId: id, result: { ok: true } };
    });
  });
  return { categories: listCategories_(ctx, { includeArchived: true, withUsage: true }) };
}

/**
 * Permanently delete a category that NO record uses (tasks, activities, projects —
 * including archived and deleted ones). Meant for categories added by mistake.
 * A category in use must be merged into another first.
 */
function deleteCategory_(ctx, id, expectedVersion, requestId) {
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'deleteCategory', { id: id, ev: expectedVersion }, function () {
      var data = loadCategories_(ctx.ss);
      var row = findCategoryRow_(data.rows, id);
      if (row.merged_into_category_id) fail_(ERR.NOT_FOUND, 'Category not found.');
      if ((row.version || 1) !== intInRange_(expectedVersion, 1, 1e9, 'Version')) fail_(ERR.CONFLICT, 'This category was changed in another window. Reload it.');
      var used = 0;
      CATEGORY_REF_TABLES.forEach(function (pair) {
        readAll_(openTable_(ctx.ss, pair[0])).forEach(function (r) { if (r[pair[1]] === id) used += 1; });
      });
      if (used) {
        fail_(ERR.VALIDATION, 'This category is used by ' + used + ' record' + (used === 1 ? '' : 's') +
          ' (including archived or deleted ones). Merge it into another category instead, or archive it.');
      }
      deleteRecordRow_(data.table, row._row);
      auditLog_(ctx.ss, 'category', id, 'delete', { name: row.name, color: row.color }, null, requestId);
      return { entityId: id, result: { ok: true } };
    });
  });
  return { categories: listCategories_(ctx, { includeArchived: true, withUsage: true }) };
}

/**
 * Merge `sourceId` into `targetId`: every Task/Activity/Project pointing to the
 * source is re-pointed to the target; the source becomes an archived redirect.
 * Idempotent (re-running finds nothing left to re-point).
 */
function mergeCategories_(ctx, sourceId, targetId, requestId) {
  if (sourceId === targetId) fail_(ERR.VALIDATION, 'Choose two different categories.');
  var ref = withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'mergeCategories', { s: sourceId, t: targetId }, function () {
      var data = loadCategories_(ctx.ss);
      var src = findCategoryRow_(data.rows, sourceId);
      var tgt = findCategoryRow_(data.rows, targetId);
      if (tgt.merged_into_category_id || !tgt.active) fail_(ERR.VALIDATION, 'Merge into an active category.');
      var moved = 0;
      var now = nowIso_();
      CATEGORY_REF_TABLES.forEach(function (pair) {
        var t = openTable_(ctx.ss, pair[0]);
        readAll_(t).forEach(function (r) {
          if (r[pair[1]] === sourceId) {
            var ch = {}; ch[pair[1]] = targetId; ch.updated_at = now;
            updateRecordCells_(t, r._row, ch);
            moved += 1;
          }
        });
      });
      updateRecordCells_(data.table, src._row, { merged_into_category_id: targetId, active: false, archived_at: now, updated_at: now, version: (src.version || 1) + 1 });
      auditLog_(ctx.ss, 'category', sourceId, 'merge', { name: src.name }, { into: tgt.name, records_moved: moved }, requestId);
      return { entityId: sourceId, result: { moved: moved } };
    });
  });
  return { moved: ref.moved, categories: listCategories_(ctx, { includeArchived: true, withUsage: true }) };
}

/** Seed the official categories once (de-duplicated by normalized name). */
function seedCategories_(ss) {
  var table = openTable_(ss, 'Categories');
  var rows = readAll_(table);
  var have = {};
  rows.forEach(function (r) { have[r.normalized_name || normalizeCategoryName_(r.name)] = true; });
  var now = nowIso_();
  var order = rows.reduce(function (m, c) { return Math.max(m, c.sort_order || 0); }, 0);
  var inserts = [];
  DEFAULT_CATEGORIES.forEach(function (c) {
    var key = normalizeCategoryName_(c.name);
    if (have[key]) return;
    order += 1;
    inserts.push({ category_id: newId_(), name: c.name, icon: c.icon, color: c.color, sort_order: order, active: true,
      normalized_name: key, created_at: now, updated_at: now, version: 1, merged_into_category_id: '', archived_at: '' });
    have[key] = true;
  });
  appendRecords_(table, inserts);
  return inserts.length;
}

/* ---------- Public endpoints ---------- */
function listCategories(query) { return respond_(null, function () { return listCategories_(requireWorkspace_(), query); }); }
function createCategory(payload, requestId) { return respond_(requestId, function () { return createCategory_(requireWorkspace_(), payload, requestId); }); }
function updateCategory(id, payload, expectedVersion, requestId) { return respond_(requestId, function () { return updateCategory_(requireWorkspace_(), id, payload, expectedVersion, requestId); }); }
function archiveCategory(id, expectedVersion, requestId) { return respond_(requestId, function () { return setCategoryArchived_(requireWorkspace_(), id, true, expectedVersion, requestId); }); }
function reactivateCategory(id, expectedVersion, requestId) { return respond_(requestId, function () { return setCategoryArchived_(requireWorkspace_(), id, false, expectedVersion, requestId); }); }
function deleteCategory(id, expectedVersion, requestId) { return respond_(requestId, function () { return deleteCategory_(requireWorkspace_(), id, expectedVersion, requestId); }); }
function mergeCategories(sourceId, targetId, requestId) { return respond_(requestId, function () { return mergeCategories_(requireWorkspace_(), sourceId, targetId, requestId); }); }
