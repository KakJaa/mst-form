/**
 * NutriFollow (SYNTHETIC DEMO) — ClinicalAudit.gs
 * Append-only audit trail. Never stores raw source rows or free-text copies of
 * source data: only actor, action, internal record IDs, reason and a short
 * sanitized detail (change types, counts, times).
 */

var AUDIT_ACTIONS = Object.freeze([
  'provision', 'mapping_saved', 'source_config_refused', 'source_config_blocked', 'rules_saved',
  'demo_snapshot_set', 'demo_seeded', 'sync_run', 'sync_failed', 'episode_created', 'episode_changed',
  'episode_missing', 'episode_reappeared', 'episode_conflict', 'readmission_created',
  'due_set', 'due_changed', 'followup_recorded', 'followup_corrected'
]);

/** Pure: keep only safe detail characters and bound length. */
function sanitizeAuditDetail_(detail) {
  var s = typeof detail === 'string' ? detail : JSON.stringify(detail === undefined ? '' : detail);
  return s.replace(/[\u0000-\u001F\u007F]/g, ' ').slice(0, 500);
}

function auditRecord_(actor, action, recordType, recordId, reason, detail) {
  if (AUDIT_ACTIONS.indexOf(action) === -1) fail_(ERR.STORAGE_ERROR, 'Unknown audit action.');
  return {
    audit_id: newId_(), actor: actor || '', action: action, record_type: recordType || '', record_id: recordId || '',
    event_at: nowIso_(), reason: reason ? String(reason).slice(0, LIMITS.REASON) : '', detail: detail ? sanitizeAuditDetail_(detail) : ''
  };
}

function appendAudit_(ss, actor, action, recordType, recordId, reason, detail) {
  appendRecords_(openTable_(ss, 'AuditLog'), [auditRecord_(actor, action, recordType, recordId, reason, detail)]);
}

function appendAuditBatch_(ss, records) {
  if (records.length) appendRecords_(openTable_(ss, 'AuditLog'), records);
}

/** Most recent audit entries (admin view). */
function recentAudit_(ss, limit) {
  var rows = readTab_(ss, 'AuditLog').map(stripInternal_);
  return rows.slice(Math.max(0, rows.length - (limit || 50))).reverse();
}
