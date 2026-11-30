/**
 * TeamPlanner OS 2027 — Gateway.gs
 * Writer-side operation table and pipelines. Runs inside the Writer deployment (as the owner) after
 * Relay.gs has verified the person's Google token. Business handlers never know about the transport.
 *   reads : roster check → handler
 *   writes: roster check → lock → journal (exactly once) → handler (authorize, validate, version, write, audit) → data_version → journal
 */

/** op -> function(ss, me, payload) -> data. Built at call time (Apps Script file order cannot matter). */
function readOps_() {
  return { BOOTSTRAP: bootstrapHandler_, LIST_MEMBERS: listMembersHandler_ };
}

function executeOp_(email, op, payload, requestId, meta) {
  repairRosterRows_(openDb_());                         // rows typed by hand in the master sheet get their missing IDs
  if (op === 'REGISTER') return executeRegister_(email, payload || {}, requestId);   // the only operation for people not yet ACTIVE
  var reads = readOps_();
  if (Object.prototype.hasOwnProperty.call(reads, op)) {
    var ss = openDb_();
    var me = memberForEmail_(ss, email);
    var data = reads[op](ss, me, payload || {});
    meta.dataVersion = dataVersion_(ss);
    return data;
  }
  var out = executeWrite_(email, op, payload, requestId);
  try { meta.dataVersion = dataVersion_(openDb_()); } catch (e) { /* informational only */ }
  return out;
}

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
