/**
 * LifePlanner OS — Operations.gs
 * Idempotency journal (Operations tab). A retried request with the same
 * request ID and identical payload returns the original result instead of
 * writing twice. Apps Script + Sheets is NOT transactional; the journal makes
 * partial failures visible and repairable rather than pretending atomicity.
 */

var OP_STATE = Object.freeze({ PENDING: 'pending', COMMITTED: 'committed', FAILED: 'failed' });

function payloadDigest_(operation, payload) {
  var bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    operation + '|' + JSON.stringify(payload === undefined ? null : payload),
    Utilities.Charset.UTF_8
  );
  return bytes.map(function (b) { return ((b < 0 ? b + 256 : b) + 0x100).toString(16).slice(1); }).join('');
}

/**
 * Decide what to do with an incoming request given any existing journal row.
 * Pure; unit-tested.
 * @return {{action:'run'|'replay'|'reject'|'busy', result?:*, message?:string}}
 */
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

var STALE_PENDING_MS = 120000;

/**
 * Run fn exactly once per request ID. Caller must already hold the user lock.
 * fn returns {entityId, result}. result must be small and contain no secrets.
 * opts (optional): {entityId: string known before writing,
 *                   recover: function(entityId) -> result|null}
 * A pending row older than STALE_PENDING_MS means a previous attempt was cut
 * off. If recover() finds the entity was written, that result is committed
 * instead of writing again (no duplicates); otherwise the operation reruns.
 */
function runJournaled_(ss, requestId, operation, payload, fn, opts) {
  opts = opts || {};
  validRequestId_(requestId);
  var table = openTable_(ss, 'Operations');
  var digest = payloadDigest_(operation, payload);
  var existing = null;
  var rows = readAll_(table);
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].request_id === requestId) { existing = rows[i]; break; }
  }
  var decision = decideOperation_(existing, operation, digest);
  if (decision.action === 'replay') return decision.result;
  if (decision.action === 'reject') fail_(ERR.VALIDATION, decision.message);
  if (decision.action === 'busy') {
    var age = Date.now() - Date.parse(existing.updated_at || existing.created_at || '');
    if (!(age > STALE_PENDING_MS)) fail_(ERR.BUSY, decision.message, true);
    if (opts.recover && existing.entity_id) {
      var recovered = opts.recover(existing.entity_id);
      if (recovered) {
        updateRecordCells_(table, existing._row, {
          state: OP_STATE.COMMITTED, result_json: JSON.stringify(recovered), updated_at: nowIso_()
        });
        return recovered;
      }
    }
  }

  var now = nowIso_();
  var rowNumber;
  if (existing) {
    rowNumber = existing._row;
    updateRecordCells_(table, rowNumber, { state: OP_STATE.PENDING, updated_at: now, error_code: '', entity_id: opts.entityId || existing.entity_id || '' });
  } else {
    appendRecords_(table, [{
      request_id: requestId, operation: operation, entity_id: opts.entityId || '', payload_digest: digest,
      state: OP_STATE.PENDING, result_json: '', created_at: now, updated_at: now, error_code: '', version: 1
    }]);
    rowNumber = table.sheet.getLastRow();
  }

  var out;
  try {
    out = fn();
  } catch (err) {
    updateRecordCells_(table, rowNumber, {
      state: OP_STATE.FAILED, updated_at: nowIso_(), error_code: (err && err.code) || ERR.STORAGE_ERROR
    });
    throw err;
  }
  updateRecordCells_(table, rowNumber, {
    state: OP_STATE.COMMITTED,
    entity_id: (out && out.entityId) || '',
    result_json: JSON.stringify(out ? out.result : null),
    updated_at: nowIso_()
  });
  return out ? out.result : null;
}

/** Look up the state of one of the caller's own operations. */
function findOperation_(ss, requestId) {
  var table = openTable_(ss, 'Operations');
  var rows = readAll_(table);
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].request_id === requestId) {
      return { requestId: requestId, operation: rows[i].operation, state: rows[i].state, errorCode: rows[i].error_code || null };
    }
  }
  return null;
}

/** Append-only audit entry for any module (secondary write: never fails the user's change). */
function auditLog_(ss, entityType, entityId, action, oldV, newV, requestId) {
  try {
    appendRecords_(openTable_(ss, 'ActivityLog'), [{
      log_id: newId_(), task_id: entityType === 'task' ? entityId : '', goal_id: '', action: action, changed_at: nowIso_(),
      old_values_json: JSON.stringify(oldV || {}), new_values_json: JSON.stringify(newV || {}), request_id: requestId || '',
      entity_type: entityType, entity_id: entityId || ''
    }]);
  } catch (e) {
    try { console.error('LifePlanner audit log write failed: ' + (e && e.name)); } catch (x) { /* ignore */ }
  }
}
