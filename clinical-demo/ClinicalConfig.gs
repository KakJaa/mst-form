/**
 * NutriFollow (SYNTHETIC DEMO) — ClinicalConfig.gs
 * Separate Apps Script project. Shares NO code, sessions, storage, endpoints or
 * bundles with the personal planner. Non-secret constants only.
 *
 * SYNTHETIC DEMO — not for clinical use. No live source adapter is enabled.
 * Script Properties (set by the clinical admin in Project Settings):
 *   CLINICAL_ROLES        JSON allowlist, e.g. {"clinician.a@example.org":"clinician","admin@example.org":"admin"}
 *   CLINICAL_WORKBOOK_ID  written by provisionWorkbook(); never returned to the browser
 */

var CLIN = Object.freeze({
  NAME: 'NutriFollow',
  VERSION: '0.7.0-sprint7-synthetic',
  SCHEMA_VERSION: 1,
  TIMEZONE: 'Asia/Kuala_Lumpur',
  TZ_OFFSET_MINUTES: 480, // Asia/Kuala_Lumpur is fixed UTC+08:00 (no DST)
  WORKBOOK_NAME: 'NutriFollow — SYNTHETIC DEMO workbook (not for clinical use)',
  WATERMARK: 'SYNTHETIC DEMO — not for clinical use',
  LOCK_TIMEOUT_MS: 10000,
  DEFAULT_FRESHNESS_MINUTES: 60,
  AUDIT_MIN_HOURS: 24, // earliest audit qualification, NOT a due deadline
  PRE_DISCHARGE_HOURS: 24,
  EXPECTED_DISCHARGE_REVIEW_HOURS: 24,
  MAX_FUTURE_EVENT_MINUTES: 5,
  MAX_DUE_DAYS_AHEAD: 60,
  DEMO_RULE_VERSION: 'syn-rule-1'
});

/** Hard-disabled. Sprint 8 (live pilot) is BLOCKED; no code path may read a live source. */
var LIVE_SOURCE_ENABLED = false;

var CLIN_PROP = Object.freeze({
  ROLES: 'CLINICAL_ROLES',
  WORKBOOK_ID: 'CLINICAL_WORKBOOK_ID'
});

var ROLES = Object.freeze({ ADMIN: 'admin', CLINICIAN: 'clinician' });

/** Permission -> roles allowed. Checked server-side on every endpoint. */
var PERMS = Object.freeze({
  view: ['clinician', 'admin'],
  record: ['clinician', 'admin'],
  refresh: ['clinician', 'admin'],
  configure: ['admin']
});

var OUTCOMES = Object.freeze(['performed', 'attempted_not_seen', 'deferred', 'not_applicable']);
/** Outcomes that require a reason. */
var OUTCOMES_NEED_REASON = Object.freeze(['deferred', 'not_applicable']);
/** Outcomes that require an actual contact timestamp. */
var OUTCOMES_NEED_TIME = Object.freeze(['performed', 'attempted_not_seen']);

var TASK_STATUS = Object.freeze({
  OPEN: 'open', ATTEMPTED: 'attempted', DEFERRED: 'deferred', PERFORMED: 'performed', CLOSED: 'closed'
});
var OPEN_TASK_STATUSES = Object.freeze(['open', 'attempted', 'deferred']);

var QUEUE_VIEWS = Object.freeze(['due_today', 'overdue', 'upcoming', 'completed', 'discharge_review', 'missing_data']);

var RECON = Object.freeze({
  OK: 'ok', MISSING: 'missing_from_source', CONFLICT: 'conflict', REVIEW: 'review'
});

var SOURCE_ADAPTERS = Object.freeze({ SYNTHETIC_FIXTURE: 'synthetic_fixture' });

/** Canonical source fields. Required = must be mapped to a source header (values may still be blank -> missing data). */
var CANONICAL_FIELDS = Object.freeze({
  source_case_key: { required: true, type: 'key' },
  permitted_patient_reference: { required: false, type: 'text' },
  ward: { required: true, type: 'text' },
  risk_label: { required: true, type: 'risk' },
  admission_at: { required: true, type: 'datetime' },
  first_assessment_at: { required: true, type: 'datetime' },
  expected_discharge_at: { required: false, type: 'datetime' },
  actual_discharge_at: { required: false, type: 'datetime' },
  source_status: { required: true, type: 'status' },
  assigned_clinician: { required: false, type: 'text' }
});

/** Episode fields compared on every sync (change detection). */
var TRACKED_FIELDS = Object.freeze([
  'permitted_patient_reference', 'ward', 'risk_label', 'admission_at', 'first_assessment_at',
  'expected_discharge_at', 'actual_discharge_at', 'source_status', 'assigned_clinician'
]);

var LIMITS = Object.freeze({
  REQUEST_ID: 64, KEY: 40, TEXT: 80, REASON: 300, REFERENCE: 120, MAPPING_JSON: 8000, SOURCE_ROWS: 2000
});

var ERR = Object.freeze({
  AUTH_REQUIRED: 'AUTH_REQUIRED',
  ACCESS_DENIED: 'ACCESS_DENIED',
  VALIDATION: 'VALIDATION',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  BUSY: 'BUSY',
  QUOTA: 'QUOTA',
  STORAGE_ERROR: 'STORAGE_ERROR',
  NOT_PROVISIONED: 'NOT_PROVISIONED',
  MAPPING_INVALID: 'MAPPING_INVALID',
  SOURCE_ERROR: 'SOURCE_ERROR',
  LIVE_SOURCE_REFUSED: 'LIVE_SOURCE_REFUSED',
  LIVE_SOURCE_BLOCKED: 'LIVE_SOURCE_BLOCKED'
});

/** Clinical workbook schema. Header names are the contract; order is the provisioning order. */
var CLINICAL_SCHEMA = Object.freeze({
  Episodes: ['episode_id', 'source_case_key', 'permitted_patient_reference', 'ward', 'risk_label', 'admission_at',
    'first_assessment_at', 'expected_discharge_at', 'actual_discharge_at', 'source_status', 'assigned_clinician',
    'source_updated_at', 'first_seen_at', 'last_seen_at', 'reconciliation_state', 'review_flags', 'readmission_of',
    'mapping_version', 'version', 'updated_at'],
  FollowUpTasks: ['followup_id', 'episode_id', 'rule_version', 'occurrence_key', 'reason', 'eligible_from_at',
    'original_due_at', 'current_due_at', 'status', 'assigned_clinician', 'created_by', 'created_at', 'updated_at',
    'version', 'closure_reason'],
  FollowUpEvents: ['event_id', 'followup_id', 'episode_id', 'performed_at', 'outcome', 'reason', 'record_reference',
    'next_due_at', 'entered_by', 'entered_at', 'supersedes_event_id', 'correction_reason', 'request_id'],
  SyncLog: ['run_id', 'started_at', 'finished_at', 'status', 'adapter', 'snapshot_label', 'mapping_version',
    'count_rows', 'count_new', 'count_updated', 'count_unchanged', 'count_conflicts', 'count_missing',
    'count_reappeared', 'count_rejected', 'count_readmissions', 'error_code', 'actor'],
  SourceMapping: ['mapping_version', 'mapping_json', 'active', 'created_by', 'created_at'],
  Settings: ['key', 'value', 'updated_by', 'updated_at'],
  Operations: ['request_id', 'actor', 'operation', 'entity_id', 'payload_digest', 'state', 'result_json',
    'created_at', 'updated_at', 'error_code'],
  AuditLog: ['audit_id', 'actor', 'action', 'record_type', 'record_id', 'event_at', 'reason', 'detail']
});

var NUMERIC_COLUMNS = Object.freeze(['version', 'count_rows', 'count_new', 'count_updated', 'count_unchanged',
  'count_conflicts', 'count_missing', 'count_reappeared', 'count_rejected', 'count_readmissions']);

/** Default settings written at provisioning. */
var DEFAULT_SETTINGS = Object.freeze({
  source_adapter: 'synthetic_fixture',
  freshness_limit_minutes: String(60),
  rule_24h_enabled: 'true',
  rule_version: 'syn-rule-1',
  pre_discharge_window_policy: 'inclusive_both', // demo assumption: [D-24h, D] inclusive; not clinically approved
  demo_snapshot: '0',
  demo_day_shift: '0',
  demo_seeded: 'false'
});

/** Default versioned mapping for the bundled synthetic fixture headers. */
function defaultSyntheticMapping_() {
  return {
    fields: {
      source_case_key: 'Case Code',
      permitted_patient_reference: 'Synthetic Person Ref',
      ward: 'Ward',
      risk_label: 'Risk',
      admission_at: 'Admitted',
      first_assessment_at: 'First Assessment',
      expected_discharge_at: 'Expected Discharge',
      actual_discharge_at: 'Actual Discharge',
      source_status: 'Status',
      assigned_clinician: 'Clinician'
    },
    statusValues: { active: ['Inpatient'], discharged: ['Discharged'] },
    riskValues: { high: ['High'] },
    sourceContainsOnlyHighRisk: false
  };
}
