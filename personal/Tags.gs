/**
 * LifePlanner OS — Tags.gs (Sprint 4, server used from Sprint 3)
 * One personal tag library per workspace. Records reference immutable tag IDs.
 * Normalized-name uniqueness (see normalizeTagName_), aliases, rename (old name
 * kept as alias), archive/reactivate. Merge is NOT implemented (hidden in UI).
 */

var TAG_FIELDS = Object.freeze(['name', 'color', 'description', 'aliases']);

function loadTags_(ss) {
  var table = openTable_(ss, 'Tags');
  return { table: table, rows: readAll_(table) };
}

function activeTagIds_(ss) {
  return readAll_(openTable_(ss, 'Tags')).filter(function (t) { return t.active && !t.archived_at && !t.merged_into_tag_id; })
    .map(function (t) { return t.tag_id; });
}

/** Validate a list of tag IDs against the caller's active tags (pure). Max 30 per record. */
function validateTagIdList_(ids, allowed) {
  if (!Array.isArray(ids)) fail_(ERR.VALIDATION, 'Tags must be a list.');
  if (ids.length > 30) fail_(ERR.VALIDATION, 'Up to 30 tags per item.');
  var out = [];
  ids.forEach(function (id) {
    if (typeof id !== 'string' || allowed.indexOf(id) === -1) fail_(ERR.VALIDATION, 'One of the tags is not in your tag library (or is archived).');
    if (out.indexOf(id) === -1) out.push(id);
  });
  return out;
}

/** All normalized keys (name + aliases) per tag. */
function tagKeys_(t) {
  var keys = [t.normalized_name || normalizeTagName_(t.name)];
  parseJsonArray_(t.aliases_json).forEach(function (a) { var k = normalizeTagName_(a); if (k && keys.indexOf(k) === -1) keys.push(k); });
  return keys;
}

/** Find a tag whose name or alias normalizes to key (excluding one tag ID). Pure. */
function findTagByKey_(rows, key, excludeId) {
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].tag_id === excludeId || rows[i].merged_into_tag_id) continue;
    if (tagKeys_(rows[i]).indexOf(key) !== -1) return rows[i];
  }
  return null;
}

/** Loose key for "similar" suggestions: no spaces/punctuation, trailing s removed. Pure. */
function looseTagKey_(key) {
  return key.replace(/[\s\-_.]+/g, '').replace(/(es|s)$/, '');
}

function similarTags_(rows, key) {
  var lk = looseTagKey_(key);
  return rows.filter(function (t) {
    if (t.merged_into_tag_id) return false;
    return tagKeys_(t).some(function (k) { return k !== key && looseTagKey_(k) === lk; });
  });
}

function toClientTag_(t, usage) {
  return {
    id: t.tag_id, name: t.name, color: t.color || '', description: t.description || '',
    aliases: parseJsonArray_(t.aliases_json), archived: !!t.archived_at || !t.active, version: t.version || 1,
    usage: usage ? (usage[t.tag_id] || { tasks: 0, documents: 0 }) : undefined
  };
}

var TAG_REF_TABLES = Object.freeze([['Tasks', 'tasks'], ['Activities', 'activities'], ['Projects', 'projects'],
  ['ProjectTasks', 'projectTasks'], ['Documents', 'documents']]);

function tagUsage_(ss) {
  var u = {};
  TAG_REF_TABLES.forEach(function (pair) {
    readAll_(openTable_(ss, pair[0])).forEach(function (r) {
      if (r.archived_at || r.deleted_at || r.migrated_to) return;
      parseJsonArray_(r.tag_ids_json).forEach(function (id) {
        if (!u[id]) u[id] = { tasks: 0, activities: 0, projects: 0, projectTasks: 0, documents: 0, total: 0 };
        u[id][pair[1]] += 1; u[id].total += 1;
      });
    });
  });
  return u;
}

/**
 * Merge tag `sourceId` into `targetId`: every record's tag list is rewritten
 * (de-duplicated), the source name becomes an alias of the target, and the
 * source is kept as an archived redirect (merged_into_tag_id). Idempotent.
 */
function mergeTags_(ctx, sourceId, targetId, requestId) {
  if (sourceId === targetId) fail_(ERR.VALIDATION, 'Choose two different tags.');
  var ref = withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'mergeTags', { s: sourceId, t: targetId }, function () {
      var data = loadTags_(ctx.ss);
      var src = findTagRow_(data.rows, sourceId);
      var tgt = findTagRow_(data.rows, targetId);
      if (tgt.merged_into_tag_id || !tgt.active) fail_(ERR.VALIDATION, 'Merge into an active tag.');
      var moved = 0;
      var now = nowIso_();
      TAG_REF_TABLES.forEach(function (pair) {
        var t = openTable_(ctx.ss, pair[0]);
        readAll_(t).forEach(function (r) {
          var ids = parseJsonArray_(r.tag_ids_json);
          if (ids.indexOf(sourceId) === -1) return;
          var next = [];
          ids.forEach(function (x) { var y = x === sourceId ? targetId : x; if (next.indexOf(y) === -1) next.push(y); });
          updateRecordCells_(t, r._row, { tag_ids_json: JSON.stringify(next) });
          moved += 1;
        });
      });
      var aliases = parseJsonArray_(tgt.aliases_json);
      [src.name].concat(parseJsonArray_(src.aliases_json)).forEach(function (a) {
        if (normalizeTagName_(a) !== tgt.normalized_name && aliases.map(normalizeTagName_).indexOf(normalizeTagName_(a)) === -1) aliases.push(a);
      });
      updateRecordCells_(data.table, tgt._row, { aliases_json: JSON.stringify(aliases), updated_at: now, version: (tgt.version || 1) + 1 });
      updateRecordCells_(data.table, src._row, { merged_into_tag_id: targetId, active: false, archived_at: now, aliases_json: '[]', updated_at: now, version: (src.version || 1) + 1 });
      auditLog_(ctx.ss, 'tag', sourceId, 'merge', { name: src.name }, { into: tgt.name, records: moved }, requestId);
      return { entityId: sourceId, result: { moved: moved } };
    });
  });
  return { moved: ref.moved, tags: listTags_(ctx, { includeArchived: true, withUsage: true }) };
}

function listTags_(ctx, query) {
  var q = whitelist_(query || {}, ['includeArchived', 'withUsage'], 'Query');
  var usage = q.withUsage ? tagUsage_(ctx.ss) : null;
  return loadTags_(ctx.ss).rows.filter(function (t) {
    return !t.merged_into_tag_id && (q.includeArchived || (t.active && !t.archived_at));
  }).sort(function (a, b) { return (a.normalized_name || '') < (b.normalized_name || '') ? -1 : 1; })
    .map(function (t) { return toClientTag_(t, usage); });
}

function cleanAliases_(list) {
  if (list === undefined) return undefined;
  if (!Array.isArray(list) || list.length > 20) fail_(ERR.VALIDATION, 'Up to 20 aliases.');
  var out = [];
  list.forEach(function (a) { var n = displayTagName_(a); if (out.map(normalizeTagName_).indexOf(normalizeTagName_(n)) === -1) out.push(n); });
  return out;
}

/**
 * Create a tag, or return the existing one on an exact normalized match.
 * Archived equivalent -> {status:'archived_match'} so the UI can offer Reactivate.
 */
function createTag_(ctx, input, requestId) {
  var p = whitelist_(input, TAG_FIELDS.concat(['confirmSimilar']), 'Tag');
  var name = displayTagName_(p.name);
  var key = normalizeTagName_(name);
  var color = p.color ? String(p.color) : '';
  if (color && !validHexColor_(color)) fail_(ERR.VALIDATION, 'Colour must look like #456B55.');
  var result = withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'createTag', { key: key, name: name, c: color, cs: !!p.confirmSimilar }, function () {
      var data = loadTags_(ctx.ss);
      var existing = findTagByKey_(data.rows, key, null);
      if (existing) {
        var archived = !!existing.archived_at || !existing.active;
        return { entityId: existing.tag_id, result: { status: archived ? 'archived_match' : 'existing', tagId: existing.tag_id } };
      }
      var similar = similarTags_(data.rows, key).filter(function (t) { return t.active && !t.archived_at; });
      if (similar.length && !p.confirmSimilar) {
        return { entityId: '', result: { status: 'similar', similarIds: similar.map(function (t) { return t.tag_id; }) } };
      }
      var id = newId_();
      var now = nowIso_();
      appendRecords_(data.table, [{
        tag_id: id, name: name, normalized_name: key, color: color, active: true, created_at: now, updated_at: now,
        description: cleanText_(p.description === undefined ? '' : p.description, { label: 'Description', max: 200 }),
        aliases_json: '[]', archived_at: '', merged_into_tag_id: '', version: 1
      }]);
      return { entityId: id, result: { status: 'created', tagId: id } };
    });
  });
  var rows = loadTags_(ctx.ss).rows;
  var byId = {};
  rows.forEach(function (t) { byId[t.tag_id] = t; });
  return {
    status: result.status,
    tag: result.tagId && byId[result.tagId] ? toClientTag_(byId[result.tagId]) : null,
    similar: (result.similarIds || []).map(function (id) { return toClientTag_(byId[id]); }),
    tags: listTags_(ctx, {})
  };
}

/** Rename / recolour / describe / set aliases. Old name kept as alias for search. */
function updateTag_(ctx, tagId, input, expectedVersion, requestId) {
  var p = whitelist_(input, TAG_FIELDS, 'Tag');
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'updateTag', { id: tagId, p: p, v: expectedVersion }, function () {
      var data = loadTags_(ctx.ss);
      var row = findTagRow_(data.rows, tagId);
      if ((row.version || 1) !== intInRange_(expectedVersion, 1, 1e9, 'Version')) fail_(ERR.CONFLICT, 'This tag was changed in another window. Reload it.');
      var changes = {};
      var aliases = cleanAliases_(p.aliases);
      if (aliases === undefined) aliases = parseJsonArray_(row.aliases_json);
      if (p.name !== undefined) {
        var name = displayTagName_(p.name);
        var key = normalizeTagName_(name);
        if (key !== row.normalized_name) {
          if (aliases.map(normalizeTagName_).indexOf(row.normalized_name) === -1) aliases.push(row.name);
          changes.name = name;
          changes.normalized_name = key;
        } else if (name !== row.name) {
          changes.name = name; // spelling/case change only
        }
      }
      var ownKey = changes.normalized_name || row.normalized_name;
      aliases = aliases.filter(function (a) { return normalizeTagName_(a) !== ownKey; });
      var probe = { tag_id: row.tag_id, normalized_name: ownKey, name: changes.name || row.name, aliases_json: JSON.stringify(aliases) };
      tagKeys_(probe).forEach(function (k) {
        var clash = findTagByKey_(data.rows, k, row.tag_id);
        if (clash) fail_(ERR.CONFLICT, '"' + k + '" is already used by the tag "' + clash.name + '".');
      });
      changes.aliases_json = JSON.stringify(aliases);
      if (p.color !== undefined) {
        if (p.color && !validHexColor_(p.color)) fail_(ERR.VALIDATION, 'Colour must look like #456B55.');
        changes.color = p.color || '';
      }
      if (p.description !== undefined) changes.description = cleanText_(p.description, { label: 'Description', max: 200 });
      changes.updated_at = nowIso_();
      changes.version = (row.version || 1) + 1;
      updateRecordCells_(data.table, row._row, changes);
      return { entityId: tagId, result: { ok: true } };
    });
  });
  return { tag: toClientTag_(findTagRow_(loadTags_(ctx.ss).rows, tagId), tagUsage_(ctx.ss)), tags: listTags_(ctx, {}) };
}

function setTagArchived_(ctx, tagId, archived, expectedVersion, requestId) {
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, archived ? 'archiveTag' : 'reactivateTag', { id: tagId, v: expectedVersion }, function () {
      var data = loadTags_(ctx.ss);
      var row = findTagRow_(data.rows, tagId);
      if ((row.version || 1) !== intInRange_(expectedVersion, 1, 1e9, 'Version')) fail_(ERR.CONFLICT, 'This tag was changed in another window. Reload it.');
      if (!archived) {
        // Reactivation must not create a duplicate active name.
        tagKeys_(row).forEach(function (k) {
          var clash = findTagByKey_(data.rows.filter(function (t) { return t.active && !t.archived_at; }), k, row.tag_id);
          if (clash) fail_(ERR.CONFLICT, 'An active tag "' + clash.name + '" already uses this name.');
        });
      }
      updateRecordCells_(data.table, row._row, {
        archived_at: archived ? nowIso_() : '', active: !archived, updated_at: nowIso_(), version: (row.version || 1) + 1
      });
      return { entityId: tagId, result: { ok: true } };
    });
  });
  return { tag: toClientTag_(findTagRow_(loadTags_(ctx.ss).rows, tagId), tagUsage_(ctx.ss)), tags: listTags_(ctx, {}) };
}

function findTagRow_(rows, id) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(id)) fail_(ERR.NOT_FOUND, 'Tag not found.');
  for (var i = 0; i < rows.length; i++) if (rows[i].tag_id === id) return rows[i];
  fail_(ERR.NOT_FOUND, 'Tag not found.');
}
