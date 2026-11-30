/**
 * TeamPlanner OS 2027 — Respond.gs
 * Response envelope (TP_06 §1), typed errors, script lock and the Operations journal.
 */

function fail_(code, message, details) {
  var e = new Error(message);
  e.tpCode = code;
  if (details) e.tpDetails = details;
  throw e;
}

var RETRYABLE_ = { LOCK_TIMEOUT: true, QUOTA: true, INTERNAL: true };

/**
 * Every public api_* function returns respond_(requestId, fn).
 * Known errors keep their message; unknown errors become a generic INTERNAL message
 * (details go to the execution log with the request ID only — no record content).
 */
function respond_(requestId, fn) {
  clearRequestCache_();                       // every request reads the sheet fresh (owner edits in the master sheet count at once)
  var meta = { requestId: requestId || '', serverTime: nowIso_(), today: todayKl_() };
  try {
    var out = fn(meta);
    return { ok: true, data: out === undefined ? null : out, meta: meta };
  } catch (err) {
    var code = err && err.tpCode;
    if (!code) {
      console.error('INTERNAL request=' + (requestId || '-') + ' ' + String(err && err.stack || err).split('\n')[0]);
      code = ERR.INTERNAL;
    }
    var error = { code: code, message: err.tpCode ? err.message : 'Something went wrong. Please try again.', retryable: !!RETRYABLE_[code] };
    if (err.tpDetails) error.details = err.tpDetails;
    return { ok: false, error: error, meta: meta };
  }
}

/** Runs fn under the script lock (all users share it). Clears the request cache first. */
function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) fail_(ERR.LOCK_TIMEOUT, 'The team workbook is busy. Please try again in a moment.');
  try {
    clearRequestCache_();
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function requireRequestId_(requestId) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(requestId || ''))) {
    fail_(ERR.VALIDATION, 'Missing request ID. Please reload the page.');
  }
  return String(requestId).toLowerCase();
}

/** A completed write with this request ID? Return its stored result (retry-safe, exactly once). */
function journalGet_(ss, requestId) {
  var row = loadTab_(ss, 'Operations').byId[requestId];
  if (!row || row.status !== 'DONE') return null;
  try { return JSON.parse(row.result_json); } catch (e) { return null; }
}

function journalPut_(ss, requestId, op, actorId, entityId, result) {
  var json = JSON.stringify(result === undefined ? null : result);
  appendRows_(ss, 'Operations', [{
    request_id: requestId, op: op, actor_member_id: actorId, entity_id: entityId || '',
    status: 'DONE', result_json: json.length > 20000 ? JSON.stringify({ stored: false }) : json, at: nowIso_()
  }]);
}

function auditLog_(ss, actorId, action, entityType, entityId, summary, changes, requestId) {
  var json = changes ? JSON.stringify(changes) : '';
  appendRows_(ss, 'AuditLog', [{
    log_id: Utilities.getUuid(), at: nowIso_(), actor_member_id: actorId || '', action: action,
    entity_type: entityType, entity_id: entityId || '', summary: cleanText_(summary, 300),
    changes_json: json.length > 2000 ? json.slice(0, 2000) : json, request_id: requestId || ''
  }]);
}

/** Optimistic concurrency: refuses when the row changed since the client read it. */
function checkVersion_(row, expectedVersion, publicView) {
  if (Number(row.row_version || 0) !== Number(expectedVersion)) {
    fail_(ERR.CONFLICT, 'Someone else changed this record. The latest values have been loaded.', { current: publicView ? publicView(row) : null });
  }
}
