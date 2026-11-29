/**
 * NutriFollow (SYNTHETIC DEMO) — FollowUpRules.gs
 * PURE functions (no Google services). Deterministic given nowMs.
 *
 * Two separate concepts — never conflated:
 *  1. Operational due status: computed ONLY against the clinician-entered due time
 *     (current_due_at). Overdue = past that time with no performed/closed outcome.
 *  2. Audit qualification (demo rule, not clinically approved): a performed follow-up
 *     at or after first_assessment_at + 24h is the EARLIEST qualifying time. It is
 *     NOT a due deadline and never creates or changes a due time.
 * Missing inputs give 'unknown' — never a pass or a fail.
 */

var HOUR_MS = 3600000;
var DAY_MS = 86400000;

/** Events that are not superseded by a correction and are not void markers. */
function effectiveEvents_(events) {
  var superseded = {};
  (events || []).forEach(function (e) { if (e.supersedes_event_id) superseded[e.supersedes_event_id] = true; });
  return (events || []).filter(function (e) { return !superseded[e.event_id] && e.outcome !== 'voided'; });
}

/** Map of event_id -> event_id that superseded it (for correction links in history). */
function supersededBy_(events) {
  var map = {};
  (events || []).forEach(function (e) { if (e.supersedes_event_id) map[e.supersedes_event_id] = e.event_id; });
  return map;
}

function outcomeToTaskStatus_(outcome) {
  if (outcome === 'performed') return TASK_STATUS.PERFORMED;
  if (outcome === 'not_applicable') return TASK_STATUS.CLOSED;
  if (outcome === 'attempted_not_seen') return TASK_STATUS.ATTEMPTED;
  if (outcome === 'deferred') return TASK_STATUS.DEFERRED;
  return TASK_STATUS.OPEN;
}

/**
 * Task status from its effective events (append order). Performed/closed are terminal;
 * attempted and deferred remain OPEN (outstanding). Date passing never completes a task.
 */
function deriveTaskStatus_(task, effectiveEventsForTask) {
  var status = TASK_STATUS.OPEN;
  (effectiveEventsForTask || []).forEach(function (e) {
    if (e.followup_id !== task.followup_id) return;
    if (status === TASK_STATUS.PERFORMED || status === TASK_STATUS.CLOSED) return;
    status = outcomeToTaskStatus_(e.outcome);
  });
  return status;
}

function isOpenStatus_(status) {
  return OPEN_TASK_STATUSES.indexOf(status) !== -1;
}

/** Earliest audit-qualifying time = first assessment + 24h (null if first assessment unknown). */
function auditEligibleFromMs_(episode) {
  var fa = fromIso_(episode.first_assessment_at);
  return fa === null ? null : fa + CLIN.AUDIT_MIN_HOURS * HOUR_MS;
}

/**
 * Demo audit measure: >=1 performed follow-up at/after first assessment + 24h
 * (and not after actual discharge). Exactly +24h:00m qualifies; +23h59m does not.
 * @return {{state:'not_enabled'|'unknown'|'met'|'not_met'|'pending', eligible_from_at:string, qualifying_event_id:string, reason:string}}
 */
function auditQualification_(episode, effEvents, ruleEnabled) {
  var out = { state: 'not_enabled', eligible_from_at: '', qualifying_event_id: '', reason: '' };
  if (!ruleEnabled) return out;
  var from = auditEligibleFromMs_(episode);
  if (from === null) { out.state = 'unknown'; out.reason = 'missing_first_assessment'; return out; }
  out.eligible_from_at = toIso_(from);
  var discharged = episode.source_status === 'discharged';
  var dis = fromIso_(episode.actual_discharge_at);
  var q = null;
  (effEvents || []).forEach(function (e) {
    if (q || e.episode_id !== episode.episode_id || e.outcome !== 'performed') return;
    var t = fromIso_(e.performed_at);
    if (t === null || t < from) return;
    if (dis !== null && t > dis) return; // post-discharge contact is not an inpatient follow-up
    q = e;
  });
  if (q) { out.state = 'met'; out.qualifying_event_id = q.event_id; return out; }
  if (discharged) {
    if (dis === null) { out.state = 'unknown'; out.reason = 'discharge_time_missing'; return out; }
    out.state = 'not_met'; out.reason = 'discharged_without_qualifying_follow_up'; return out;
  }
  out.state = 'pending';
  return out;
}

/**
 * Demo pre-discharge measure: performed follow-up within [D-24h, D] (inclusive both ends;
 * demo assumption pending an approved policy). Not discharged => not assessable.
 */
function preDischargeMeasure_(episode, effEvents) {
  if (episode.source_status !== 'discharged') return { state: 'not_assessable', reason: 'not_discharged' };
  var dis = fromIso_(episode.actual_discharge_at);
  if (dis === null) return { state: 'unknown', reason: 'discharge_time_missing' };
  var start = dis - CLIN.PRE_DISCHARGE_HOURS * HOUR_MS;
  var met = (effEvents || []).some(function (e) {
    if (e.episode_id !== episode.episode_id || e.outcome !== 'performed') return false;
    var t = fromIso_(e.performed_at);
    return t !== null && t >= start && t <= dis;
  });
  return { state: met ? 'met' : 'not_met', reason: '' };
}

/** Operational status of ONE open task against its clinician-entered due time. */
function dueStatus_(dueMs, nowMs) {
  if (dueMs === null) return 'unscheduled';
  if (dueMs < nowMs) return 'overdue';
  if (klDateKey_(dueMs) === klDateKey_(nowMs)) return 'due_today';
  return 'upcoming';
}

var DATA_ISSUE_FLAGS = Object.freeze(['missing_first_assessment', 'invalid_first_assessment_at', 'missing_admission',
  'invalid_admission_at', 'invalid_expected_discharge_at', 'invalid_actual_discharge_at', 'unknown_risk',
  'unknown_status', 'discharge_time_missing', 'missing_ward']);

function splitFlags_(s) {
  return String(s || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
}

/**
 * Classify one episode for the queue. An episode can appear in several views
 * (e.g. Overdue AND Missing data) so that nothing outstanding is ever hidden.
 * tasks: rows for this episode with .derived_status set.
 * @return {{operational:string, views:string[], reasons:string[], next_due_at:string, open_task_count:number}}
 */
function classifyEpisode_(episode, tasks, effEvents, nowMs) {
  var views = [];
  var reasons = [];
  var flags = splitFlags_(episode.review_flags);
  var open = (tasks || []).filter(function (t) { return isOpenStatus_(t.derived_status); });
  var performedAny = (effEvents || []).some(function (e) { return e.episode_id === episode.episode_id && e.outcome === 'performed'; });
  var nextDue = null;
  var openWithoutDue = false;
  open.forEach(function (t) {
    var d = fromIso_(t.current_due_at);
    if (d === null) { openWithoutDue = true; return; }
    if (nextDue === null || d < nextDue) nextDue = d;
  });
  var discharged = episode.source_status === 'discharged';
  var operational;
  if (discharged) {
    // Source-confirmed discharge stops future scheduling; outstanding history is preserved.
    if (open.length) { operational = 'discharged_outstanding'; reasons.push('discharged_with_outstanding_follow_up'); views.push('discharge_review'); }
    else if (performedAny) { operational = 'completed'; views.push('completed'); }
    else { operational = 'discharged_no_follow_up'; reasons.push('discharged_without_performed_follow_up'); views.push('discharge_review'); }
  } else if (open.length) {
    operational = nextDue === null ? 'unscheduled' : dueStatus_(nextDue, nowMs);
    if (operational !== 'unscheduled') views.push(operational);
  } else if (performedAny) {
    operational = 'completed';
    views.push('completed');
    reasons.push('no_next_due_set');
  } else {
    operational = 'unscheduled';
  }
  if (!discharged && (operational === 'unscheduled' || openWithoutDue)) reasons.push(open.length ? 'open_follow_up_without_due' : 'no_clinician_due_set');
  if (!discharged) {
    var exp = fromIso_(episode.expected_discharge_at);
    if (exp !== null && exp - nowMs <= CLIN.EXPECTED_DISCHARGE_REVIEW_HOURS * HOUR_MS) {
      reasons.push(exp < nowMs ? 'expected_discharge_passed' : 'expected_discharge_within_24h');
      if (views.indexOf('discharge_review') === -1) views.push('discharge_review');
    }
  }
  var dataIssue = flags.length > 0 || episode.reconciliation_state !== RECON.OK ||
    reasons.indexOf('no_clinician_due_set') !== -1 || reasons.indexOf('open_follow_up_without_due') !== -1;
  flags.forEach(function (f) { reasons.push(f); });
  if (episode.reconciliation_state === RECON.MISSING) reasons.push('missing_from_source');
  if (episode.reconciliation_state === RECON.CONFLICT) reasons.push('duplicate_conflict');
  if (dataIssue) views.push('missing_data');
  var seen = {};
  reasons = reasons.filter(function (r) { if (seen[r]) return false; seen[r] = true; return true; });
  return { operational: operational, views: views, reasons: reasons, next_due_at: nextDue === null ? '' : toIso_(nextDue), open_task_count: open.length };
}

/** Queue sort: overdue first, then nearest due time, then case key. */
function compareQueueItems_(a, b) {
  var ao = a.operational === 'overdue' ? 0 : 1;
  var bo = b.operational === 'overdue' ? 0 : 1;
  if (ao !== bo) return ao - bo;
  var ad = a.next_due_at ? fromIso_(a.next_due_at) : Infinity;
  var bd = b.next_due_at ? fromIso_(b.next_due_at) : Infinity;
  if (ad !== bd) return ad < bd ? -1 : 1;
  return a.source_case_key < b.source_case_key ? -1 : a.source_case_key > b.source_case_key ? 1 : 0;
}

/**
 * Default next-due SUGGESTION (tomorrow 09:00 local). Never applied automatically:
 * the clinician must confirm it. Deliberately unrelated to the audit window.
 */
function suggestNextDueLocal_(nowMs) {
  var tomorrow = klMidnightMs_(nowMs) + DAY_MS + 9 * HOUR_MS;
  var d = new Date(tomorrow + CLIN.TZ_OFFSET_MINUTES * 60000);
  return d.getUTCFullYear() + '-' + pad2_(d.getUTCMonth() + 1) + '-' + pad2_(d.getUTCDate()) + 'T09:00';
}

/** Is the last successful sync older than the freshness limit (or absent / last run failed)? */
function syncFreshness_(syncRows, nowMs, freshnessMinutes) {
  var lastOk = null;
  var last = null;
  (syncRows || []).forEach(function (r) {
    last = r;
    if (r.status === 'success') lastOk = r;
  });
  var lastOkMs = lastOk ? fromIso_(lastOk.finished_at) : null;
  var stale = lastOkMs === null || (nowMs - lastOkMs) > freshnessMinutes * 60000;
  return {
    last_success_at: lastOk ? lastOk.finished_at : '',
    last_success_label: lastOk ? lastOk.snapshot_label : '',
    last_status: last ? last.status : 'never',
    last_error_code: last && last.status !== 'success' ? last.error_code : '',
    stale: stale,
    failed: !!(last && last.status !== 'success'),
    freshness_minutes: freshnessMinutes
  };
}
