/**
 * NutriFollow (SYNTHETIC DEMO) — ClinicalSync.gs
 * Reconciliation: idempotent upsert of episodes by the stable source case key
 * (never the row number). Repeated syncs of the same data change nothing.
 *  - duplicate keys -> one episode (conflicting duplicates -> review queue, values not overwritten)
 *  - missing row    -> reconciliation_state "missing_from_source" (NOT discharge, NOT deletion)
 *  - readmission    -> NEW episode (no carry-forward of follow-up completion)
 *  - source corrections of first assessment / admission -> review flag (no silent recalculation)
 * Never writes back to the source. Never overwrites follow-up records.
 */

var STICKY_FLAGS = Object.freeze(['source_correction', 'readmission']);

function sameRecord_(a, b) {
  return TRACKED_FIELDS.every(function (f) { return (a[f] || '') === (b[f] || ''); }) &&
    a.issues.slice().sort().join(',') === b.issues.slice().sort().join(',');
}

function joinFlags_(list) {
  var seen = {};
  return list.filter(function (f) { if (!f || seen[f]) return false; seen[f] = true; return true; }).sort().join(',');
}

/** Latest episode per key (append order = creation order). */
function latestByKey_(episodes) {
  var map = {};
  episodes.forEach(function (e) { map[e.source_case_key] = e; });
  return map;
}

/**
 * PURE. Compute the sync plan without writing anything (also used for Preview).
 * @param existing  episode records currently stored
 * @param records   canonical records from mapSourceRows_
 * @return plan {creates, updates, counts, audit:[{action, record_id|ref, detail}]}
 */
function planSync_(existing, records, nowIso, mappingVersion, newIdFn) {
  var groups = {};
  var order = [];
  records.forEach(function (r) {
    if (!groups[r.source_case_key]) { groups[r.source_case_key] = []; order.push(r.source_case_key); }
    groups[r.source_case_key].push(r);
  });
  var latest = latestByKey_(existing);
  var plan = {
    creates: [], updates: [], audit: [],
    counts: { rows: records.length, new: 0, updated: 0, unchanged: 0, conflicts: 0, missing: 0, reappeared: 0, readmissions: 0 }
  };

  function personMatch_(ref) {
    if (!ref) return null;
    var found = null;
    existing.forEach(function (e) { if (e.permitted_patient_reference === ref && e.source_status === 'discharged') found = e; });
    return found;
  }

  function newEpisode_(rec, flags, state, readmissionOf) {
    var ep = {
      episode_id: newIdFn(), source_case_key: rec.source_case_key, permitted_patient_reference: rec.permitted_patient_reference,
      ward: rec.ward, risk_label: rec.risk_label, admission_at: rec.admission_at, first_assessment_at: rec.first_assessment_at,
      expected_discharge_at: rec.expected_discharge_at, actual_discharge_at: rec.actual_discharge_at, source_status: rec.source_status,
      assigned_clinician: rec.assigned_clinician, source_updated_at: nowIso, first_seen_at: nowIso, last_seen_at: nowIso,
      reconciliation_state: state, review_flags: joinFlags_(flags), readmission_of: readmissionOf || '',
      mapping_version: mappingVersion, version: 1, updated_at: nowIso
    };
    plan.creates.push(ep);
    plan.counts.new++;
    plan.audit.push({ action: readmissionOf ? 'readmission_created' : 'episode_created', record_id: ep.episode_id, detail: readmissionOf ? 'readmission_of=' + readmissionOf : '' });
    if (readmissionOf) plan.counts.readmissions++;
    if (state === RECON.CONFLICT) plan.counts.conflicts++;
    return ep;
  }

  order.forEach(function (key) {
    var group = groups[key];
    var conflict = group.some(function (r) { return !sameRecord_(r, group[0]); });
    var rec = group[0];
    var current = latest[key];
    if (!current) {
      var prior = personMatch_(rec.permitted_patient_reference);
      var flags = rec.issues.slice();
      if (conflict) flags.push('duplicate_conflict');
      if (prior) flags.push('readmission');
      newEpisode_(rec, flags, conflict ? RECON.CONFLICT : RECON.OK, prior ? prior.episode_id : '');
      return;
    }
    // Same key re-used for a new admission after a confirmed discharge -> new episode.
    if (!conflict && current.source_status === 'discharged' && rec.source_status !== 'discharged' &&
        rec.admission_at && rec.admission_at !== current.admission_at) {
      newEpisode_(rec, rec.issues.concat(['readmission']), RECON.OK, current.episode_id);
      return;
    }
    var changes = {};
    var types = [];
    var sticky = splitFlags_(current.review_flags).filter(function (f) { return STICKY_FLAGS.indexOf(f) !== -1; });
    var newState;
    var dataFlags;
    if (conflict) {
      // Conflicting duplicates: do not overwrite stored values; send to review.
      newState = RECON.CONFLICT;
      dataFlags = splitFlags_(current.review_flags).filter(function (f) { return DATA_ISSUE_FLAGS.indexOf(f) !== -1; }).concat(['duplicate_conflict']);
      if (current.reconciliation_state !== RECON.CONFLICT) { types.push('duplicate_conflict'); plan.counts.conflicts++; }
    } else {
      newState = RECON.OK;
      dataFlags = rec.issues.slice();
      TRACKED_FIELDS.forEach(function (f) {
        if ((rec[f] || '') !== (current[f] || '')) changes[f] = rec[f] || '';
      });
      if ('ward' in changes) types.push('transfer');
      if ('risk_label' in changes) types.push('risk_change');
      if ('source_status' in changes) types.push(rec.source_status === 'discharged' ? 'discharge_confirmed' : 'status_change');
      if ('first_assessment_at' in changes && current.first_assessment_at) { types.push('first_assessment_corrected'); sticky.push('source_correction'); }
      if ('admission_at' in changes && current.admission_at) { types.push('admission_corrected'); sticky.push('source_correction'); }
      ['expected_discharge_at', 'actual_discharge_at', 'assigned_clinician', 'permitted_patient_reference'].forEach(function (f) { if (f in changes) types.push(f + '_changed'); });
      if ('first_assessment_at' in changes && !current.first_assessment_at) types.push('first_assessment_received');
      if (current.reconciliation_state === RECON.MISSING) { types.push('reappeared'); plan.counts.reappeared++; }
      if (current.reconciliation_state === RECON.CONFLICT) types.push('conflict_resolved_in_source');
    }
    var flagsStr = joinFlags_(dataFlags.concat(sticky));
    if (flagsStr !== (current.review_flags || '')) changes.review_flags = flagsStr;
    if (newState !== current.reconciliation_state) changes.reconciliation_state = newState;
    var meaningful = Object.keys(changes).length > 0;
    if (meaningful) {
      changes.source_updated_at = nowIso;
      changes.mapping_version = mappingVersion;
      changes.version = (Number(current.version) || 0) + 1;
      changes.updated_at = nowIso;
      plan.counts.updated++;
      plan.audit.push({ action: types.indexOf('reappeared') !== -1 ? 'episode_reappeared' : (conflict ? 'episode_conflict' : 'episode_changed'), record_id: current.episode_id, detail: types.join(',') || 'flags' });
    } else {
      plan.counts.unchanged++;
    }
    changes.last_seen_at = nowIso; // seen marker (not a change)
    plan.updates.push({ episode: current, changes: changes, types: types, meaningful: meaningful });
  });

  // Not in this snapshot: never discharge or delete; flag for reconciliation.
  Object.keys(latest).forEach(function (key) {
    if (groups[key]) return;
    var ep = latest[key];
    if (ep.source_status === 'discharged') return; // discharged episodes may leave the active list
    if (ep.reconciliation_state === RECON.MISSING) return;
    plan.counts.missing++;
    plan.counts.updated++;
    plan.updates.push({ episode: ep, types: ['missing_from_source'], meaningful: true, changes: {
      reconciliation_state: RECON.MISSING, version: (Number(ep.version) || 0) + 1, updated_at: nowIso
    } });
    plan.audit.push({ action: 'episode_missing', record_id: ep.episode_id, detail: 'missing_from_source' });
  });
  return plan;
}

/** Load source + mapping and plan. Throws AppError on mapping/source failure. */
function prepareSync_(ss) {
  var settings = readSettings_(ss);
  var active = activeMapping_(ss);
  if (!active) fail_(ERR.MAPPING_INVALID, 'No active source mapping. An admin must save one in Setup.');
  var source = readSource_(settings);
  var check = validateMapping_(active.mapping, source.headers);
  if (!check.ok) fail_(ERR.MAPPING_INVALID, 'Source mapping is invalid: ' + check.errors.slice(0, 3).join(' '));
  var mapped = mapSourceRows_(source.rows, active.mapping);
  var episodes = readTab_(ss, 'Episodes');
  var plan = planSync_(episodes, mapped.records, nowIso_(), active.version, newId_);
  plan.counts.rejected = mapped.rejected;
  return { settings: settings, source: source, mappingVersion: active.version, plan: plan, warnings: check.warnings };
}

function planSummary_(prep) {
  return {
    adapter: prep.source.adapter, snapshot_label: prep.source.label, mapping_version: prep.mappingVersion,
    counts: prep.plan.counts, warnings: prep.warnings,
    changes: prep.plan.updates.filter(function (u) { return u.meaningful; }).map(function (u) {
      return { source_case_key: u.episode.source_case_key, types: u.types };
    }).concat(prep.plan.creates.map(function (c) { return { source_case_key: c.source_case_key, types: [c.readmission_of ? 'readmission_new_episode' : 'new_episode'] }; }))
  };
}

/** Preview only: nothing is written. */
function previewSync_(ss) {
  return planSummary_(prepareSync_(ss));
}

/**
 * Run a sync and write the result. Caller holds the script lock.
 * A failed sync is logged and reported; it never implies "no outstanding cases".
 */
function runSync_(ss, actor) {
  var startedAt = nowIso_();
  var runId = newId_();
  var logTable = openTable_(ss, 'SyncLog');
  var prep;
  try {
    prep = prepareSync_(ss);
  } catch (err) {
    var code = err instanceof AppError_ ? err.code : ERR.SOURCE_ERROR;
    appendRecords_(logTable, [{ run_id: runId, started_at: startedAt, finished_at: nowIso_(), status: 'failed', adapter: '', snapshot_label: '',
      mapping_version: '', error_code: code, actor: actor }]);
    appendAudit_(ss, actor, 'sync_failed', 'sync', runId, '', code);
    throw err;
  }
  var table = openTable_(ss, 'Episodes');
  appendRecords_(table, prep.plan.creates);
  prep.plan.updates.forEach(function (u) { updateRecordCells_(table, u.episode._row, u.changes); });
  var c = prep.plan.counts;
  appendRecords_(logTable, [{
    run_id: runId, started_at: startedAt, finished_at: nowIso_(), status: 'success', adapter: prep.source.adapter,
    snapshot_label: prep.source.label, mapping_version: prep.mappingVersion, count_rows: c.rows, count_new: c.new,
    count_updated: c.updated, count_unchanged: c.unchanged, count_conflicts: c.conflicts, count_missing: c.missing,
    count_reappeared: c.reappeared, count_rejected: c.rejected, count_readmissions: c.readmissions, error_code: '', actor: actor
  }]);
  var audits = prep.plan.audit.map(function (a) { return auditRecord_(actor, a.action, 'episode', a.record_id, '', a.detail); });
  audits.push(auditRecord_(actor, 'sync_run', 'sync', runId, '', c));
  appendAuditBatch_(ss, audits);
  var summary = planSummary_(prep);
  summary.run_id = runId;
  return summary;
}
