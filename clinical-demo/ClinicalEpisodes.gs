/**
 * NutriFollow (SYNTHETIC DEMO) — ClinicalEpisodes.gs
 * Queue assembly, episode detail, clinician-entered due times and review acknowledgement.
 * Output to the browser is minimized: no person reference, no storage IDs, no row numbers.
 */

/** Read everything needed for queue/dashboard in one pass. */
function loadClinicalState_(ss) {
  var episodes = readTab_(ss, 'Episodes');
  var tasks = readTab_(ss, 'FollowUpTasks');
  var events = readTab_(ss, 'FollowUpEvents');
  var settings = readSettings_(ss);
  return { episodes: episodes, tasks: tasks, events: events, settings: settings, eff: effectiveEvents_(events) };
}

function groupBy_(rows, key) {
  var map = {};
  rows.forEach(function (r) { (map[r[key]] = map[r[key]] || []).push(r); });
  return map;
}

/** Attach derived task statuses (from effective events) to every task. */
function withDerivedTasks_(state) {
  var effByTask = groupBy_(state.eff, 'followup_id');
  state.tasks.forEach(function (t) { t.derived_status = deriveTaskStatus_(t, effByTask[t.followup_id] || []); });
  return state;
}

function ruleEnabled_(settings) {
  return String(settings.rule_24h_enabled) === 'true';
}

/** Build the per-episode view model (pure given state + now). */
function buildEpisodeViews_(state, nowMs) {
  withDerivedTasks_(state);
  var tasksByEp = groupBy_(state.tasks, 'episode_id');
  var effByEp = groupBy_(state.eff, 'episode_id');
  var keyById = {};
  state.episodes.forEach(function (e) { keyById[e.episode_id] = e.source_case_key; });
  var enabled = ruleEnabled_(state.settings);
  return state.episodes.map(function (ep) {
    var tasks = tasksByEp[ep.episode_id] || [];
    var eff = effByEp[ep.episode_id] || [];
    var cls = classifyEpisode_(ep, tasks, eff, nowMs);
    var audit = auditQualification_(ep, eff, enabled);
    var pre = preDischargeMeasure_(ep, eff);
    var last = null;
    eff.forEach(function (e) {
      var t = fromIso_(e.performed_at) || fromIso_(e.entered_at);
      if (!last || t >= last.t) last = { t: t, e: e };
    });
    var openTasks = tasks.filter(function (t) { return isOpenStatus_(t.derived_status); }).map(publicTask_);
    return {
      episode_id: ep.episode_id,
      source_case_key: ep.source_case_key,
      ward: ep.ward,
      risk_label: ep.risk_label,
      admission_at: ep.admission_at,
      first_assessment_at: ep.first_assessment_at,
      expected_discharge_at: ep.expected_discharge_at,
      actual_discharge_at: ep.actual_discharge_at,
      source_status: ep.source_status,
      assigned_clinician: ep.assigned_clinician,
      reconciliation_state: ep.reconciliation_state,
      readmission_of_case: ep.readmission_of ? (keyById[ep.readmission_of] || '') : '',
      last_seen_at: ep.last_seen_at,
      version: ep.version,
      operational: cls.operational,
      views: cls.views,
      reasons: cls.reasons,
      next_due_at: cls.next_due_at,
      open_tasks: openTasks,
      last_follow_up: last ? { outcome: last.e.outcome, performed_at: last.e.performed_at, entered_at: last.e.entered_at } : null,
      audit: audit,
      pre_discharge: pre
    };
  });
}

function publicTask_(t) {
  return {
    followup_id: t.followup_id, reason: t.reason, original_due_at: t.original_due_at, current_due_at: t.current_due_at,
    eligible_from_at: t.eligible_from_at, status: t.derived_status, closure_reason: t.closure_reason,
    created_by: t.created_by, created_at: t.created_at, version: t.version
  };
}

function publicEvent_(e, supersededByMap) {
  return {
    event_id: e.event_id, followup_id: e.followup_id, performed_at: e.performed_at, outcome: e.outcome, reason: e.reason,
    record_reference: e.record_reference, next_due_at: e.next_due_at, entered_by: e.entered_by, entered_at: e.entered_at,
    supersedes_event_id: e.supersedes_event_id, correction_reason: e.correction_reason,
    superseded_by: supersededByMap[e.event_id] || ''
  };
}

/** Queue payload with optional filters {ward, clinician, risk}. */
function buildQueue_(ss, filter) {
  filter = whitelist_(filter, ['ward', 'clinician', 'risk'], 'Filter');
  var nowMs = clinicalNowMs_();
  var state = loadClinicalState_(ss);
  var views = buildEpisodeViews_(state, nowMs);
  var wards = {};
  views.forEach(function (v) { if (v.ward) wards[v.ward] = true; });
  var ward = filter.ward ? cleanText_(filter.ward, { max: LIMITS.TEXT }) : '';
  var clinician = filter.clinician ? cleanText_(filter.clinician, { max: LIMITS.TEXT }) : '';
  var risk = filter.risk ? oneOf_(filter.risk, ['high', 'unknown'], 'Risk') : '';
  var filtered = views.filter(function (v) {
    return (!ward || v.ward === ward) && (!clinician || v.assigned_clinician === clinician) && (!risk || v.risk_label === risk);
  });
  var out = {};
  var counts = {};
  QUEUE_VIEWS.forEach(function (name) {
    out[name] = filtered.filter(function (v) { return v.views.indexOf(name) !== -1; }).sort(compareQueueItems_);
    counts[name] = out[name].length;
  });
  var sync = syncFreshness_(readTab_(ss, 'SyncLog'), nowMs, freshnessMinutes_(state.settings));
  return {
    as_of: toIso_(nowMs), sync: sync, views: out, counts: counts, total_episodes: filtered.length,
    wards: Object.keys(wards).sort(),
    sort_rule: 'Overdue first, then nearest clinician-set due time.',
    suggested_next_due_local: suggestNextDueLocal_(nowMs),
    rule_enabled: ruleEnabled_(state.settings)
  };
}

function freshnessMinutes_(settings) {
  var n = parseInt(settings.freshness_limit_minutes, 10);
  return n >= 5 && n <= 1440 ? n : CLIN.DEFAULT_FRESHNESS_MINUTES;
}

function findEpisodeRow_(ss, episodeId) {
  validEntityId_(episodeId, 'Episode');
  var table = openTable_(ss, 'Episodes');
  var found = null;
  readAll_(table).forEach(function (r) { if (r.episode_id === episodeId) found = r; });
  if (!found) fail_(ERR.NOT_FOUND, 'Episode not found.');
  return { table: table, row: found };
}

/** Full history for one episode: tasks (incl. closed) and every event incl. superseded ones. */
function episodeDetail_(ss, episodeId) {
  validEntityId_(episodeId, 'Episode');
  var nowMs = clinicalNowMs_();
  var state = loadClinicalState_(ss);
  var view = null;
  buildEpisodeViews_(state, nowMs).forEach(function (v) { if (v.episode_id === episodeId) view = v; });
  if (!view) fail_(ERR.NOT_FOUND, 'Episode not found.');
  var sup = supersededBy_(state.events);
  view.tasks = state.tasks.filter(function (t) { return t.episode_id === episodeId; }).map(publicTask_);
  view.events = state.events.filter(function (e) { return e.episode_id === episodeId; }).map(function (e) { return publicEvent_(e, sup); });
  return view;
}

/**
 * Clinician sets (new occurrence) or changes (existing open occurrence) a due time.
 * Requires explicit confirmation and a reason. Original due times are preserved.
 * input: {dueAt:'YYYY-MM-DDTHH:mm', reason, confirmed:true, followupId?, expectedVersion?}
 */
function setNextDue_(ss, actor, episodeId, input, requestId) {
  input = whitelist_(input, ['dueAt', 'reason', 'confirmed', 'followupId', 'expectedVersion'], 'Due time');
  if (input.confirmed !== true) fail_(ERR.VALIDATION, 'Please confirm the due time. Suggestions are never applied automatically.');
  var reason = cleanText_(input.reason, { label: 'Reason', required: true, max: LIMITS.REASON });
  var dueMs = parseLocalDateTime_(input.dueAt, 'Due time');
  var nowMs = clinicalNowMs_();
  if (dueMs < klMidnightMs_(nowMs)) fail_(ERR.VALIDATION, 'Due time cannot be before today. Record what happened instead.');
  if (dueMs > nowMs + CLIN.MAX_DUE_DAYS_AHEAD * DAY_MS) fail_(ERR.VALIDATION, 'Due time is too far ahead for this demo.');
  var followupId = input.followupId ? validEntityId_(input.followupId, 'Follow-up') : '';
  var payload = { episodeId: episodeId, dueAt: input.dueAt, reason: reason, followupId: followupId, expectedVersion: input.expectedVersion || null };
  return runJournaled_(ss, actor, requestId, 'setNextDue', payload, function () {
    var ep = findEpisodeRow_(ss, episodeId).row;
    if (ep.source_status === 'discharged') fail_(ERR.CONFLICT, 'The source confirms discharge, so future inpatient scheduling has stopped.');
    var taskTable = openTable_(ss, 'FollowUpTasks');
    var tasks = readAll_(taskTable);
    var eff = effectiveEvents_(readTab_(ss, 'FollowUpEvents'));
    var now = nowIso_();
    var eligible = auditEligibleFromMs_(ep);
    if (followupId) {
      var task = null;
      tasks.forEach(function (t) { if (t.followup_id === followupId && t.episode_id === episodeId) task = t; });
      if (!task) fail_(ERR.NOT_FOUND, 'Follow-up not found.');
      if (!isOpenStatus_(deriveTaskStatus_(task, eff))) fail_(ERR.CONFLICT, 'This follow-up is already performed or closed.');
      if (input.expectedVersion !== undefined && input.expectedVersion !== null && Number(input.expectedVersion) !== Number(task.version)) {
        fail_(ERR.CONFLICT, 'This follow-up was changed by someone else. Refresh and try again.');
      }
      var old = task.current_due_at;
      updateRecordCells_(taskTable, task._row, { current_due_at: toIso_(dueMs), updated_at: now, version: Number(task.version) + 1 });
      appendAudit_(ss, actor, 'due_changed', 'followup', followupId, reason, { from: old, to: toIso_(dueMs) });
      return { entityId: followupId, result: { followupId: followupId, current_due_at: toIso_(dueMs), original_due_at: task.original_due_at } };
    }
    var id = newId_();
    var n = tasks.filter(function (t) { return t.episode_id === episodeId; }).length + 1;
    appendRecords_(taskTable, [{
      followup_id: id, episode_id: episodeId, rule_version: readSettings_(ss).rule_version || CLIN.DEMO_RULE_VERSION,
      occurrence_key: episodeId + ':manual:' + n, reason: reason, eligible_from_at: eligible === null ? '' : toIso_(eligible),
      original_due_at: toIso_(dueMs), current_due_at: toIso_(dueMs), status: TASK_STATUS.OPEN, assigned_clinician: ep.assigned_clinician,
      created_by: actor, created_at: now, updated_at: now, version: 1, closure_reason: ''
    }]);
    appendAudit_(ss, actor, 'due_set', 'followup', id, reason, { due: toIso_(dueMs) });
    return { entityId: id, result: { followupId: id, current_due_at: toIso_(dueMs), original_due_at: toIso_(dueMs) } };
  });
}

/** Clear sticky review flags (source correction / readmission) after a human review. */
function acknowledgeReview_(ss, actor, episodeId, input, requestId) {
  input = whitelist_(input, ['reason', 'expectedVersion'], 'Review');
  var reason = cleanText_(input.reason, { label: 'Review note', required: true, max: LIMITS.REASON });
  return runJournaled_(ss, actor, requestId, 'acknowledgeReview', { episodeId: episodeId, reason: reason }, function () {
    var found = findEpisodeRow_(ss, episodeId);
    var ep = found.row;
    if (input.expectedVersion !== undefined && Number(input.expectedVersion) !== Number(ep.version)) fail_(ERR.CONFLICT, 'This episode changed. Refresh and try again.');
    var remaining = splitFlags_(ep.review_flags).filter(function (f) { return STICKY_FLAGS.indexOf(f) === -1; });
    updateRecordCells_(found.table, ep._row, { review_flags: remaining.join(','), version: Number(ep.version) + 1, updated_at: nowIso_() });
    appendAudit_(ss, actor, 'episode_changed', 'episode', episodeId, reason, 'review_acknowledged');
    return { entityId: episodeId, result: { episodeId: episodeId } };
  });
}
