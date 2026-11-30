/**
 * WorkPlanner — Repository.gs
 * Header-name-mapped access to the signed-in user's own workbook.
 * Never exposes raw ranges, row numbers or storage IDs to the client.
 */

/* ---------- Per-execution read cache ----------
 * Apps Script runs each google.script.run call as a fresh execution. Within one
 * execution we cache tab headers and raw row values so repeated reads of the
 * same tab cost no extra Sheets calls. Any write to a tab invalidates its values;
 * acquiring the user lock (withUserLock_) and every public call (respond_) reset
 * the whole cache so a write never relies on data read before the lock. */
var EXEC_CACHE_ = { tables: {}, values: {} };
function resetExecCache_() { EXEC_CACHE_ = { tables: {}, values: {} }; }
function cacheKey_(ss, tab) { var id = ''; try { id = ss.getId(); } catch (e) { id = ''; } return id + '|' + tab; }
function invalidateValues_(table) { delete EXEC_CACHE_.values[table.key]; }

/** Open a tab and map its headers; fails closed if required headers are missing. */
function openTable_(ss, tab) {
  var key = cacheKey_(ss, tab);
  if (EXEC_CACHE_.tables[key]) return EXEC_CACHE_.tables[key];
  var sheet = ss.getSheetByName(tab);
  if (!sheet) fail_(ERR.STORAGE_ERROR, 'Workspace is missing the ' + tab + ' tab. Run setup again.');
  // One Sheets call reads the header row AND all data rows.
  var all = sheet.getDataRange().getValues();
  var headers = (all[0] || []).map(function (h) { return String(h).trim(); });
  var index = {};
  headers.forEach(function (h, i) { if (h) index[h] = i; });
  schemaHeaders_(tab).forEach(function (h) {
    if (!(h in index)) fail_(ERR.STORAGE_ERROR, 'Workspace tab ' + tab + ' is missing column ' + h + '.');
  });
  var table = { tab: tab, sheet: sheet, headers: headers, index: index, types: schemaTypes_(tab), key: key };
  EXEC_CACHE_.tables[key] = table;
  EXEC_CACHE_.values[key] = all.slice(1);
  return table;
}

/** Convert a sheet row array into a typed record object (schema columns only). */
function rowToRecord_(table, row) {
  var rec = {};
  schemaHeaders_(table.tab).forEach(function (h) {
    var v = fromSheetValue_(row[table.index[h]]);
    var t = table.types[h];
    if (t === 'b') v = parseBool_(v);
    else if (t === 'n') v = (v === '' || v === null || v === undefined) ? null : Number(v);
    else v = (v === null || v === undefined) ? '' : String(v);
    rec[h] = v;
  });
  return rec;
}

/** Build a full-width row for insertion, preserving unknown columns as blank. */
function recordToRow_(table, rec) {
  var row = table.headers.map(function () { return ''; });
  Object.keys(rec).forEach(function (k) {
    if (!(k in table.index)) fail_(ERR.STORAGE_ERROR, 'Unknown column ' + k + ' for ' + table.tab + '.');
    var v = rec[k];
    if (v === null || v === undefined) v = '';
    row[table.index[k]] = toSheetValue_(v);
  });
  return row;
}

/** Read all data rows (raw values cached per execution; fresh record objects every call). */
function readAll_(table) {
  var values = EXEC_CACHE_.values[table.key];
  if (!values) {
    values = table.sheet.getDataRange().getValues().slice(1);
    EXEC_CACHE_.values[table.key] = values;
  }
  var out = [];
  for (var i = 0; i < values.length; i++) {
    var r = rowToRecord_(table, values[i]);
    r._row = i + 2; // internal only; stripped before leaving the server
    out.push(r);
  }
  return out;
}

function appendRecords_(table, records) {
  if (!records.length) return;
  var rows = records.map(function (r) { return recordToRow_(table, r); });
  var cached = EXEC_CACHE_.values[table.key];
  var start = cached ? cached.length + 2 : table.sheet.getLastRow() + 1;
  invalidateValues_(table);
  table.sheet.getRange(start, 1, rows.length, table.headers.length).setValues(rows);
}

/**
 * Overwrite selected columns of one existing row (identified by internal _row from a fresh read).
 * Batched: one read of the affected span (values + formulas, so untouched cells are kept exactly)
 * and one write, instead of one Sheets call per column.
 */
function updateRecordCells_(table, rowNumber, changes) {
  var keys = Object.keys(changes);
  if (!keys.length) return;
  var cols = keys.map(function (k) {
    if (!(k in table.index)) fail_(ERR.STORAGE_ERROR, 'Unknown column ' + k + '.');
    return table.index[k];
  });
  invalidateValues_(table);
  if (keys.length === 1) {
    table.sheet.getRange(rowNumber, cols[0] + 1).setValue(toSheetValue_(changes[keys[0]]));
    return;
  }
  var lo = Math.min.apply(null, cols), hi = Math.max.apply(null, cols);
  var range = table.sheet.getRange(rowNumber, lo + 1, 1, hi - lo + 1);
  var vals = range.getValues()[0];
  var forms = range.getFormulas()[0];
  var row = vals.map(function (v, i) { return forms[i] ? forms[i] : v; });
  keys.forEach(function (k, i) { row[cols[i] - lo] = toSheetValue_(changes[k]); });
  range.setValues([row]);
}

/** Physically remove one data row (never the header). Use only for explicit, confirmed permanent deletes. */
function deleteRecordRow_(table, rowNumber) {
  if (rowNumber < 2) fail_(ERR.STORAGE_ERROR, 'Refusing to delete the header row.');
  invalidateValues_(table);
  table.sheet.deleteRow(rowNumber);
}

function stripInternal_(rec) {
  var out = {};
  Object.keys(rec).forEach(function (k) { if (k.charAt(0) !== '_') out[k] = rec[k]; });
  return out;
}

function nowIso_() {
  return new Date().toISOString();
}

function newId_() {
  return Utilities.getUuid();
}

/* ---------- Settings (key/value) ---------- */

function readSettings_(ss) {
  var table = openTable_(ss, 'Settings');
  var map = {};
  readAll_(table).forEach(function (r) { if (r.key) map[r.key] = r.value; });
  return map;
}

/** Upsert multiple settings keys in one pass. Caller must hold the user lock. */
function writeSettings_(ss, values) {
  var table = openTable_(ss, 'Settings');
  var rows = readAll_(table);
  var byKey = {};
  rows.forEach(function (r) { if (r.key) byKey[r.key] = r; });
  var now = nowIso_();
  var inserts = [];
  Object.keys(values).forEach(function (k) {
    var v = values[k] === null || values[k] === undefined ? '' : String(values[k]);
    if (byKey[k]) {
      updateRecordCells_(table, byKey[k]._row, { value: v, updated_at: now });
    } else {
      inserts.push({ key: k, value: v, updated_at: now });
    }
  });
  appendRecords_(table, inserts);
}
