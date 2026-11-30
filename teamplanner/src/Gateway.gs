/**
 * TeamPlanner OS 2027 — Gateway.gs
 * The WriteGateway adapter (TP_02 §4.0). Business handlers never know which access mode is active.
 *
 * executeWrite_(email, op, payload, requestId) is the Writer-side pipeline:
 *   roster check → lock → journal (exactly once) → handler (authorize, validate, version, write, audit) → data_version → journal.
 *
 * Sprint 1 status: only the in-process path exists (used by tests and the DEMO preview).
 * The Mode B relay (Front → Writer deployment with a verified Google token) is added ONLY after the
 * owner approves the S0-3 spike results. Until then, if WRITER_URL is configured the gateway refuses
 * to write rather than guessing (fail closed). No access-mode or permission change is made here.
 */

/**
 * op -> {handler: function(ss, me, payload, requestId) -> {data, entityId}, bumps: bool}.
 * Built at call time (never at load time) so Apps Script file order cannot matter.
 */
function writeOps_() {
  return {
    SAVE_PREFERENCES: OP_SAVE_PREFERENCES,
    SAVE_MEMBER: OP_SAVE_MEMBER,
    SET_MEMBER_STATUS: OP_SET_MEMBER_STATUS
  };
}

function writerRelayConfigured_() {
  return !!PropertiesService.getScriptProperties().getProperty(SCRIPT_PROP.WRITER_URL);
}

/** Called by api_* write endpoints on the Front. */
function gatewayWrite_(op, payload, requestId) {
  var email = frontIdentity_();
  if (writerRelayConfigured_()) {
    fail_(ERR.INTERNAL, 'Saving is not switched on yet: the Mode B Writer connection is added after the owner approves the sign-in test.');
  }
  return executeWrite_(email, op, payload, requestId);
}

function executeWrite_(email, op, payload, requestId) {
  var ops = writeOps_();
  var spec = Object.prototype.hasOwnProperty.call(ops, op) ? ops[op] : null;
  if (!spec) fail_(ERR.FORBIDDEN, 'Unknown operation.');
  var rid = requireRequestId_(requestId);
  var ss = openDb_();
  return withLock_(function () {
    var me = memberForEmail_(ss, email);
    var opRow = loadTab_(ss, 'Operations').byId[rid];
    if (opRow && opRow.actor_member_id !== me.member_id) fail_(ERR.VALIDATION, 'This request ID belongs to another request. Please reload the page.');
    var prior = journalGet_(ss, rid);
    if (prior) return prior;
    var result = spec.handler(ss, me, payload || {}, rid) || {};
    if (spec.bumps) bumpDataVersion_(ss, me.member_id);
    journalPut_(ss, rid, op, me.member_id, result.entityId, result.data);
    return result.data;
  });
}
