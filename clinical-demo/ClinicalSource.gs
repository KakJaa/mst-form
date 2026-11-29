/**
 * NutriFollow (SYNTHETIC DEMO) — ClinicalSource.gs
 * Source adapter + versioned header mapping validation.
 *
 * The ONLY adapter is the bundled synthetic fixture. Any live-source
 * configuration is refused; even with an approval block it stays BLOCKED
 * (Sprint 8 gate closed, LIVE_SOURCE_ENABLED === false, no live code path exists).
 * Source row numbers are never used as identity.
 */

/** S7 live-connection checklist (all must be satisfied outside this code before Sprint 8). */
var LIVE_GATE_CHECKLIST = Object.freeze([
  'Written institutional ICT and data-governance approval for this storage and deployment',
  'Approved clinical deployment, storage location, roles and devices',
  'Source sheet entered directly in approved setup (tab name and column headers confirmed)',
  'Stable admission/episode key confirmed (no names or row positions)',
  'Risk inclusion, ward, initial assessment, last follow-up and discharge fields confirmed',
  'Policy-defined due interval/eligibility and responsible clinician assignment signed off by the clinical lead',
  'Read-only access confirmed, or write-back separately authorized',
  'Refresh cadence, approved identifiers and retention agreed',
  'Tests by two clinicians plus an unauthorized account denial check',
  'Direct sheet ACLs reviewed (least privilege) and rollback plan agreed'
]);

/* ---------------- Live gate (pure) ---------------- */

/**
 * Decide a requested source configuration. Never persists or echoes a source ID.
 * @return {{decision:'synthetic'|'refused'|'blocked', code?:string, message:string, missing?:string[]}}
 */
function evaluateSourceConfig_(config) {
  if (!isPlainObject_(config)) return { decision: 'refused', code: ERR.LIVE_SOURCE_REFUSED, message: 'Source configuration must be an object.', missing: [] };
  var adapter = typeof config.adapter === 'string' ? config.adapter : '';
  if (adapter === SOURCE_ADAPTERS.SYNTHETIC_FIXTURE) {
    return { decision: 'synthetic', message: 'Synthetic fixture adapter (demo only).' };
  }
  var approval = isPlainObject_(config.approval) ? config.approval : null;
  var missing = [];
  if (!approval || typeof approval.institution_approval_ref !== 'string' || !approval.institution_approval_ref.trim()) missing.push('approval.institution_approval_ref');
  if (!approval || typeof approval.approved_source_id !== 'string' || !approval.approved_source_id.trim()) missing.push('approval.approved_source_id');
  if (missing.length) {
    return {
      decision: 'refused', code: ERR.LIVE_SOURCE_REFUSED, missing: missing,
      message: 'Live source refused: no institutional approval block. This demo only reads synthetic data.'
    };
  }
  // Even with an approval block, the live path is hard-disabled and not implemented.
  return {
    decision: 'blocked', code: ERR.LIVE_SOURCE_BLOCKED, missing: [],
    message: 'BLOCKED: the Sprint 8 live pilot gate is closed. ' + (LIVE_SOURCE_ENABLED ? '' : 'Live source access is hard-disabled in this build. ') +
      'Complete the live gate checklist and a separate reviewed release before any live connection.'
  };
}

/* ---------------- Mapping (pure) ---------------- */

function stringList_(v) {
  return Array.isArray(v) && v.every(function (s) { return typeof s === 'string' && s.trim(); }) ? v.map(function (s) { return s.trim(); }) : null;
}

/**
 * Validate a mapping against the source headers.
 * @return {{ok:boolean, errors:string[], warnings:string[]}}
 */
function validateMapping_(mapping, headers) {
  var errors = [];
  var warnings = [];
  if (!isPlainObject_(mapping) || !isPlainObject_(mapping.fields)) return { ok: false, errors: ['Mapping must contain a "fields" object.'], warnings: [] };
  var allowedTop = ['fields', 'statusValues', 'riskValues', 'sourceContainsOnlyHighRisk'];
  Object.keys(mapping).forEach(function (k) { if (allowedTop.indexOf(k) === -1) errors.push('Unknown mapping section: ' + String(k).slice(0, 40)); });
  var hdrs = (headers || []).map(function (h) { return String(h).trim(); });
  var seenHeader = {};
  Object.keys(mapping.fields).forEach(function (field) {
    if (!CANONICAL_FIELDS[field]) { errors.push('Unknown canonical field: ' + String(field).slice(0, 40)); return; }
    var h = mapping.fields[field];
    if (h === '' || h === null || h === undefined) return;
    if (typeof h !== 'string') { errors.push('Header for ' + field + ' must be text.'); return; }
    if (hdrs.indexOf(h.trim()) === -1) errors.push('Header "' + h.slice(0, 60) + '" (for ' + field + ') is not in the source.');
    if (seenHeader[h.trim()]) errors.push('Header "' + h.slice(0, 60) + '" is mapped to both ' + seenHeader[h.trim()] + ' and ' + field + '.');
    seenHeader[h.trim()] = field;
  });
  Object.keys(CANONICAL_FIELDS).forEach(function (field) {
    var h = mapping.fields[field];
    if (CANONICAL_FIELDS[field].required && (typeof h !== 'string' || !h.trim())) errors.push('Required field ' + field + ' is not mapped.');
    if (!CANONICAL_FIELDS[field].required && !h) warnings.push('Optional field ' + field + ' is not mapped.');
  });
  var sv = mapping.statusValues;
  var active = sv && stringList_(sv.active);
  var discharged = sv && stringList_(sv.discharged);
  if (!active || !active.length) errors.push('statusValues.active must list at least one source value.');
  if (!discharged || !discharged.length) errors.push('statusValues.discharged must list at least one source value.');
  if (active && discharged && active.some(function (a) { return discharged.indexOf(a) !== -1; })) errors.push('A status value cannot mean both active and discharged.');
  var high = mapping.riskValues && stringList_(mapping.riskValues.high);
  if (!high || !high.length) errors.push('riskValues.high must list at least one source value.');
  if (mapping.sourceContainsOnlyHighRisk !== undefined && typeof mapping.sourceContainsOnlyHighRisk !== 'boolean') errors.push('sourceContainsOnlyHighRisk must be true or false.');
  return { ok: errors.length === 0, errors: errors, warnings: warnings };
}

/** Normalize a source case key; null if unusable (blank or unexpected characters). */
function normalizeCaseKey_(v) {
  var s = v === null || v === undefined ? '' : String(v).trim().toUpperCase();
  if (!s || s.length > LIMITS.KEY || !/^[A-Z0-9][A-Z0-9._\-\/]*$/.test(s)) return null;
  return s;
}

function sourceText_(v) {
  var s = v === null || v === undefined ? '' : String(v);
  return s.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, LIMITS.TEXT);
}

/**
 * Map raw source rows (objects keyed by source header) to canonical records.
 * Missing/invalid timestamps stay blank with an issue flag (never fabricated).
 * @return {{records:Object[], rejected:number}}
 */
function mapSourceRows_(rows, mapping) {
  var f = mapping.fields;
  var statusActive = mapping.statusValues.active;
  var statusDischarged = mapping.statusValues.discharged;
  var high = mapping.riskValues.high;
  var records = [];
  var rejected = 0;
  (rows || []).forEach(function (row) {
    var get = function (field) { return f[field] ? row[f[field]] : undefined; };
    var key = normalizeCaseKey_(get('source_case_key'));
    if (!key) { rejected++; return; }
    var rec = { source_case_key: key, issues: [] };
    rec.permitted_patient_reference = sourceText_(get('permitted_patient_reference'));
    rec.ward = sourceText_(get('ward'));
    if (!rec.ward) rec.issues.push('missing_ward');
    rec.assigned_clinician = sourceText_(get('assigned_clinician'));
    ['admission_at', 'first_assessment_at', 'expected_discharge_at', 'actual_discharge_at'].forEach(function (field) {
      var raw = get(field);
      var txt = raw === null || raw === undefined ? '' : (raw instanceof Date ? raw.toISOString() : String(raw).trim());
      if (!txt) {
        rec[field] = '';
        if (field === 'first_assessment_at') rec.issues.push('missing_first_assessment');
        if (field === 'admission_at') rec.issues.push('missing_admission');
        return;
      }
      var ms = parseIsoTimestamp_(txt);
      if (ms === null) { rec[field] = ''; rec.issues.push('invalid_' + field); return; }
      rec[field] = toIso_(ms);
    });
    var rawRisk = sourceText_(get('risk_label'));
    if (high.indexOf(rawRisk) !== -1 || (!rawRisk && mapping.sourceContainsOnlyHighRisk === true)) rec.risk_label = 'high';
    else { rec.risk_label = 'unknown'; rec.issues.push('unknown_risk'); }
    var rawStatus = sourceText_(get('source_status'));
    if (statusDischarged.indexOf(rawStatus) !== -1) rec.source_status = 'discharged';
    else if (statusActive.indexOf(rawStatus) !== -1) rec.source_status = 'active';
    else { rec.source_status = 'unknown'; rec.issues.push('unknown_status'); }
    if (rec.source_status === 'discharged' && !rec.actual_discharge_at) rec.issues.push('discharge_time_missing');
    records.push(rec);
  });
  return { records: records, rejected: rejected };
}

/* ---------------- Mapping storage (versioned, append-only) ---------------- */

function activeMapping_(ss) {
  var rows = readTab_(ss, 'SourceMapping');
  var active = null;
  rows.forEach(function (r) { if (r.active === 'true' || r.active === true) active = r; });
  if (!active) return null;
  var mapping = null;
  try { mapping = JSON.parse(active.mapping_json); } catch (e) { mapping = null; }
  return mapping ? { version: active.mapping_version, mapping: mapping } : null;
}

/** Append a new mapping version and make it the only active one. Caller holds the lock. */
function saveMappingVersion_(ss, mapping, actor) {
  var table = openTable_(ss, 'SourceMapping');
  var rows = readAll_(table);
  rows.forEach(function (r) { if (r.active === 'true') updateRecordCells_(table, r._row, { active: 'false' }); });
  var version = 'map-' + (rows.length + 1);
  var json = JSON.stringify(mapping);
  if (json.length > LIMITS.MAPPING_JSON) fail_(ERR.VALIDATION, 'Mapping is too large.');
  appendRecords_(table, [{ mapping_version: version, mapping_json: json, active: 'true', created_by: actor, created_at: nowIso_() }]);
  return version;
}

/* ---------------- Adapter ---------------- */

/** Whole-day shift so the synthetic timeline stays near "today". Fixed at provisioning. */
function demoDayShift_(nowMs) {
  var fx = syntheticFixture_();
  var anchor = parseIsoTimestamp_(fx.anchor_date + 'T00:00:00+08:00');
  return Math.round((klMidnightMs_(nowMs) - anchor) / 86400000);
}

function shiftTimestamp_(v, days) {
  if (!days || typeof v !== 'string' || !v) return v;
  var ms = parseIsoTimestamp_(v);
  return ms === null ? v : toIso_(ms + days * 86400000); // invalid raw values pass through unchanged
}

/**
 * Read the configured source. Only the synthetic fixture exists.
 * @return {{adapter:string, label:string, headers:string[], rows:Object[], snapshotIndex:number, snapshotCount:number}}
 */
function readSource_(settings) {
  var adapter = settings.source_adapter || SOURCE_ADAPTERS.SYNTHETIC_FIXTURE;
  if (adapter !== SOURCE_ADAPTERS.SYNTHETIC_FIXTURE) {
    fail_(ERR.LIVE_SOURCE_BLOCKED, 'BLOCKED: only the synthetic fixture adapter exists in this demo.');
  }
  var fx = syntheticFixture_();
  if (fx.synthetic !== true) fail_(ERR.SOURCE_ERROR, 'Fixture is not marked synthetic; refusing to read it.');
  var idx = parseInt(settings.demo_snapshot || '0', 10);
  if (!(idx >= 0 && idx < fx.snapshots.length)) idx = 0;
  var shift = parseInt(settings.demo_day_shift || '0', 10) || 0;
  var snap = fx.snapshots[idx];
  if (snap.rows.length > LIMITS.SOURCE_ROWS) fail_(ERR.SOURCE_ERROR, 'Source has too many rows for this demo.');
  var dtHeaders = ['Admitted', 'First Assessment', 'Expected Discharge', 'Actual Discharge'];
  var rows = snap.rows.map(function (r) {
    var out = {};
    fx.headers.forEach(function (h) { out[h] = dtHeaders.indexOf(h) !== -1 ? shiftTimestamp_(r[h], shift) : r[h]; });
    return out; // only declared headers; annotation keys are dropped
  });
  return { adapter: adapter, label: snap.label, headers: fx.headers.slice(), rows: rows, snapshotIndex: idx, snapshotCount: fx.snapshots.length };
}
