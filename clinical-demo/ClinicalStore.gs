/**
 * NutriFollow (SYNTHETIC DEMO) — ClinicalStore.gs
 * The ONE clinical workbook (separate from any personal workbook), header-mapped
 * table access, script lock, settings and the idempotency journal.
 * Storage IDs, row numbers and raw ranges never leave the server.
 * Apps Script + Sheets is not transactional: the Operations journal makes
 * partial failures visible and repairable instead of pretending atomicity.
 */

/* ---------------- Workbook ---------------- */

function requireWorkbook_() {
  var id = PropertiesService.getScriptProperties().getProperty(CLIN_PROP.WORKBOOK_ID);
  if (!id) fail_(ERR.NOT_PROVISIONED, 'The synthetic demo workbook has not been set up yet. A clinical admin must run Setup.');
  var ss;
  try { ss = SpreadsheetApp.openById(id); } catch (e) {
    fail_(ERR.NOT_PROVISIONED, 'The demo workbook could not be opened with your account. Ask the clinical admin to check sharing or run Setup again.');
  }
  return ss;
}

function isProvisioned_() {
  return !!PropertiesService.getScriptProperties().getProperty(CLIN_PROP.WORKBOOK_ID);
}

/**
 * Idempotent: creates the workbook once, then only ADDS missing tabs/columns.
 * Never deletes or overwrites existing tabs, columns or rows.
 * Caller must hold the script lock.
 */
function provisionClinicalWorkbook_(actor) {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty(CLIN_PROP.WORKBOOK_ID);
  var ss = null;
  var created = false;
  if (id) {
    try { ss = SpreadsheetApp.openById(id); } catch (e) {
      fail_(ERR.STORAGE_ERROR, 'A workbook is configured but cannot be opened. Fix its sharing, or clear CLINICAL_WORKBOOK_ID deliberately after backing it up.');
    }
  } else {
    ss = SpreadsheetApp.create(CLIN.WORKBOOK_NAME);
    // Persist the ID immediately so a cut-off run is repaired (not duplicated) on retry.
    props.setProperty(CLIN_PROP.WORKBOOK_ID, ss.getId());
    created = true;
  }
  try { ss.setSpreadsheetTimeZone(CLIN.TIMEZONE); } catch (e) { /* non-fatal */ }
  var added = [];
  Object.keys(CLINICAL_SCHEMA).forEach(function (tab) {
    var headers = CLINICAL_SCHEMA[tab];
    var sheet = ss.getSheetByName(tab);
    if (!sheet) {
      sheet = ss.insertSheet(tab);
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      try { sheet.getRange(1, 1, sheet.getMaxRows(), headers.length).setNumberFormat('@'); } catch (e) { /* non-fatal */ }
      try { sheet.setFrozenRows(1); } catch (e) { /* non-fatal */ }
      added.push(tab);
      return;
    }
    var lastCol = sheet.getLastColumn();
    var existing = lastCol > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h).trim(); }) : [];
    var missing = headers.filter(function (h) { return existing.indexOf(h) === -1; });
    if (missing.length) {
      sheet.getRange(1, lastCol + 1, 1, missing.length).setValues([missing]);
      added.push(tab + ' (+' + missing.length + ' columns)');
    }
  });
  if (created) {
    var blank = ss.getSheetByName('Sheet1');
    if (blank && blank.getLastRow() === 0) { try { ss.deleteSheet(blank); } catch (e) { /* non-fatal */ } }
  }
  // Default settings: insert only keys that do not exist yet.
  var current = readSettings_(ss);
  var inserts = {};
  Object.keys(DEFAULT_SETTINGS).forEach(function (k) { if (!(k in current)) inserts[k] = DEFAULT_SETTINGS[k]; });
  if (!('demo_day_shift' in current)) inserts.demo_day_shift = String(demoDayShift_(clinicalNowMs_()));
  if (Object.keys(inserts).length) writeSettings_(ss, inserts, actor);
  // Default mapping version 1 if none.
  if (!activeMapping_(ss)) saveMappingVersion_(ss, defaultSyntheticMapping_(), actor);
  return { ss: ss, created: created, added: added };
}

/* ---------------- Lock ---------------- */

/** Shared workbook => script-wide lock (not per-user). */
function withScriptLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(CLIN.LOCK_TIMEOUT_MS)) fail_(ERR.BUSY, 'Another change is being saved. Please retry in a moment.', true);
  try { return fn(); } finally { try { lock.releaseLock(); } catch (e) { /* ignore */ } }
}

/* ---------------- Tables ---------------- */

function openTable_(ss, tab) {
  var sheet = ss.getSheetByName(tab);
  if (!sheet) fail_(ERR.STORAGE_ERROR, 'Demo workbook is missing the ' + tab + ' tab. Ask the admin to run Setup.');
  var lastCol = sheet.getLastColumn();
  var headers = lastCol > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h).trim(); }) : [];
  var index = {};
  headers.forEach(function (h, i) { if (h) index[h] = i; });
  CLINICAL_SCHEMA[tab].forEach(function (h) {
    if (!(h in index)) fail_(ERR.STORAGE_ERROR, 'Demo workbook tab ' + tab + ' is missing column ' + h + '.');
  });
  return { tab: tab, sheet: sheet, headers: headers, index: index };
}

function rowToRecord_(table, row) {
  var rec = {};
  CLINICAL_SCHEMA[table.tab].forEach(function (h) {
    var v = fromSheetValue_(row[table.index[h]]);
    if (NUMERIC_COLUMNS.indexOf(h) !== -1) v = (v === '' || v === null || v === undefined) ? 0 : Number(v);
    else v = (v === null || v === undefined) ? '' : (v instanceof Date ? v.toISOString() : String(v));
    rec[h] = v;
  });
  return rec;
}

function recordToRow_(table, rec) {
  var row = table.headers.map(function () { return ''; });
  Object.keys(rec).forEach(function (k) {
    if (k.charAt(0) === '_') return;
    if (!(k in table.index)) fail_(ERR.STORAGE_ERROR, 'Unknown column ' + k + ' for ' + table.tab + '.');
    row[table.index[k]] = toSheetValue_(rec[k]);
  });
  return row;
}

function readAll_(table) {
  var last = table.sheet.getLastRow();
  if (last < 2) return [];
  var values = table.sheet.getRange(2, 1, last - 1, table.headers.length).getValues();
  var out = [];
  for (var i = 0; i < values.length; i++) {
    var r = rowToRecord_(table, values[i]);
    r._row = i + 2; // internal only
    out.push(r);
  }
  return out;
}

function readTab_(ss, tab) {
  return readAll_(openTable_(ss, tab));
}

function appendRecords_(table, records) {
  if (!records.length) return;
  var rows = records.map(function (r) { return recordToRow_(table, r); });
  var start = table.sheet.getLastRow() + 1;
  table.sheet.getRange(start, 1, rows.length, table.headers.length).setValues(rows);
}

function updateRecordCells_(table, rowNumber, changes) {
  Object.keys(changes).forEach(function (k) {
    if (!(k in table.index)) fail_(ERR.STORAGE_ERROR, 'Unknown column ' + k + '.');
    table.sheet.getRange(rowNumber, table.index[k] + 1).setValue(toSheetValue_(changes[k]));
  });
}

function stripInternal_(rec) {
  var out = {};
  Object.keys(rec).forEach(function (k) { if (k.charAt(0) !== '_') out[k] = rec[k]; });
  return out;
}

function newId_() { return Utilities.getUuid(); }
function nowIso_() { return toIso_(clinicalNowMs_()); }

/* ---------------- Settings ---------------- */

function readSettings_(ss) {
  var map = {};
  readTab_(ss, 'Settings').forEach(function (r) { if (r.key) map[r.key] = r.value; });
  return map;
}

function writeSettings_(ss, values, actor) {
  var table = openTable_(ss, 'Settings');
  var byKey = {};
  readAll_(table).forEach(function (r) { if (r.key) byKey[r.key] = r; });
  var now = nowIso_();
  var inserts = [];
  Object.keys(values).forEach(function (k) {
    var v = values[k] === null || values[k] === undefined ? '' : String(values[k]);
    if (byKey[k]) updateRecordCells_(table, byKey[k]._row, { value: v, updated_by: actor, updated_at: now });
    else inserts.push({ key: k, value: v, updated_by: actor, updated_at: now });
  });
  appendRecords_(table, inserts);
}

/* ---------------- Idempotency journal ---------------- */

var OP_STATE = Object.freeze({ PENDING: 'pending', COMMITTED: 'committed', FAILED: 'failed' });
var STALE_PENDING_MS = 120000;

/** Pure decision (unit-tested). */
function decideOperation_(existing, operation, digest) {
  if (!existing) return { action: 'run' };
  if (existing.operation !== operation || existing.payload_digest !== digest) {
    return { action: 'reject', message: 'This request ID was already used for a different change.' };
  }
  if (existing.state === OP_STATE.COMMITTED) {
    var result = null;
    try { result = existing.result_json ? JSON.parse(existing.result_json) : null; } catch (e) { result = null; }
    return { action: 'replay', result: result };
  }
  if (existing.state === OP_STATE.FAILED) return { action: 'run' };
  return { action: 'busy', message: 'This change is still being processed or needs repair. Please retry.' };
}

/**
 * Run fn once per (actor, requestId). Caller holds the script lock.
 * fn returns {entityId, result}. opts.recover(entityId|requestId) -> result|null
 * lets a stale pending row be completed without writing twice.
 */
function runJournaled_(ss, actor, requestId, operation, payload, fn, opts) {
  opts = opts || {};
  validRequestId_(requestId);
  var table = openTable_(ss, 'Operations');
  var digest = payloadDigest_([operation, payload === undefined ? null : payload]);
  var existing = null;
  readAll_(table).forEach(function (r) { if (r.request_id === requestId && r.actor === actor) existing = r; });
  var decision = decideOperation_(existing, operation, digest);
  if (decision.action === 'replay') return decision.result;
  if (decision.action === 'reject') fail_(ERR.VALIDATION, decision.message);
  if (decision.action === 'busy') {
    var age = clinicalNowMs_() - (fromIso_(existing.updated_at) || 0);
    if (!(age > STALE_PENDING_MS)) fail_(ERR.BUSY, decision.message, true);
    if (opts.recover) {
      var recovered = opts.recover(requestId);
      if (recovered) {
        updateRecordCells_(table, existing._row, { state: OP_STATE.COMMITTED, result_json: JSON.stringify(recovered), updated_at: nowIso_() });
        return recovered;
      }
    }
  }
  var now = nowIso_();
  var rowNumber;
  if (existing) {
    rowNumber = existing._row;
    updateRecordCells_(table, rowNumber, { state: OP_STATE.PENDING, updated_at: now, error_code: '' });
  } else {
    appendRecords_(table, [{
      request_id: requestId, actor: actor, operation: operation, entity_id: '', payload_digest: digest,
      state: OP_STATE.PENDING, result_json: '', created_at: now, updated_at: now, error_code: ''
    }]);
    rowNumber = table.sheet.getLastRow();
  }
  var out;
  try {
    out = fn();
  } catch (err) {
    updateRecordCells_(table, rowNumber, { state: OP_STATE.FAILED, updated_at: nowIso_(), error_code: (err && err.code) || ERR.STORAGE_ERROR });
    throw err;
  }
  updateRecordCells_(table, rowNumber, {
    state: OP_STATE.COMMITTED, entity_id: (out && out.entityId) || '',
    result_json: JSON.stringify(out ? out.result : null), updated_at: nowIso_()
  });
  return out ? out.result : null;
}

function findOperation_(ss, actor, requestId) {
  var found = null;
  readTab_(ss, 'Operations').forEach(function (r) {
    if (r.request_id === requestId && r.actor === actor) found = { requestId: requestId, operation: r.operation, state: r.state, errorCode: r.error_code || null };
  });
  return found;
}
