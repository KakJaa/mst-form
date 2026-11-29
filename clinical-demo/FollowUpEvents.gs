/**
 * NutriFollow (SYNTHETIC DEMO) — FollowUpEvents.gs
 * Append-only follow-up events. A row is NEVER edited or deleted: corrections
 * append a new row that supersedes the original (supersedes_event_id) with a
 * required correction reason. Author (entered_by) and entered_at are recorded
 * separately from the actual contact time (performed_at).
 *
 * Outcomes: performed | attempted_not_seen | deferred | not_applicable (reason required).
 * attempted_not_seen and deferred keep the follow-up OUTSTANDING.
 */

var IDENTIFIER_LIKE = /\b\d{6}-?\d{2}-?\d{4}\b|\b\d{7,}\b/; // national-ID / record-number shaped digit runs

/** Validate the clinical content of an event (shared by record and correct). Pure apart from fail_. */
function validateEventContent_(input, episode, nowMs) {
  var outcome = oneOf_(input.outcome, OUTCOMES, 'Outcome');
  var performedMs = null;
  if (input.performedAt) performedMs = parseLocalDateTime_(input.performedAt, 'Actual follow-up time');
  if (OUTCOMES_NEED_TIME.indexOf(outcome) !== -1 && performedMs === null) fail_(ERR.VALIDATION, 'Enter the actual date and time of the contact (not the time you are saving).');
  if (performedMs !== null && performedMs > nowMs + CLIN.MAX_FUTURE_EVENT_MINUTES * 60000) fail_(ERR.VALIDATION, 'The actual follow-up time cannot be in the future.');
  var adm = fromIso_(episode.admission_at);
  if (performedMs !== null && adm !== null && performedMs < adm) fail_(ERR.VALIDATION, 'The actual follow-up time is before the admission time.');
  var reason = cleanText_(input.reason, { label: 'Reason', max: LIMITS.REASON, required: OUTCOMES_NEED_REASON.indexOf(outcome) !== -1 });
  var ref = cleanText_(input.recordReference, { label: 'Record reference', max: LIMITS.REFERENCE });
  if (IDENTIFIER_LIKE.test(ref) || IDENTIFIER_LIKE.test(reason)) fail_(ERR.VALIDATION, 'Do not enter identity or record numbers. Use the official clinical record for identifiers.');
  return { outcome: outcome, performedMs: performedMs, reason: reason, ref: ref };
}

/**
 * Record a follow-up outcome.
 * input: {episodeId, followupId?, expectedVersion?, outcome, performedAt?, reason?, recordReference?,
 *         nextDueAt?, nextDueReason?, nextDueConfirmed?}
 */
function recordFollowUp_(ss, actor, input, requestId) {
  input = whitelist_(input, ['episodeId', 'followupId', 'expectedVersion', 'outcome', 'performedAt', 'reason',
    'recordReference', 'nextDueAt', 'nextDueReason', 'nextDueConfirmed'], 'Follow-up');
  var episodeId = validEntityId_(input.episodeId, 'Episode');
  var followupId = input.followupId ? validEntityId_(input.followupId, 'Follow-up') : '';
  var nowMs = clinicalNowMs_();
  return runJournaled_(ss, actor, requestId, 'recordFollowUp', input, function () {
    var ep = findEpisodeRow_(ss, episodeId).row;
    var c = validateEventContent_(input, ep, nowMs);
    var nextDueMs = null;
    var nextReason = '';
    if (input.nextDueAt) {
      if (ep.source_status === 'discharged') fail_(ERR.CONFLICT, 'The source confirms discharge, so no further inpatient follow-up can be scheduled.');
      if (input.nextDueConfirmed !== true) fail_(ERR.VALIDATION, 'Please confirm the next due time. Suggestions are never applied automatically.');
      nextReason = cleanText_(input.nextDueReason, { label: 'Next due reason', required: true, max: LIMITS.REASON });
      nextDueMs = parseLocalDateTime_(input.nextDueAt, 'Next due time');
      if (nextDueMs < klMidnightMs_(nowMs)) fail_(ERR.VALIDATION, 'Next due time cannot be before today.');
      if (nextDueMs > nowMs + CLIN.MAX_DUE_DAYS_AHEAD * DAY_MS) fail_(ERR.VALIDATION, 'Next due time is too far ahead for this demo.');
    }
    var taskTable = openTable_(ss, 'FollowUpTasks');
    var tasks = readAll_(taskTable);
    var eff = effectiveEvents_(readTab_(ss, 'FollowUpEvents'));
    var effByTask = groupBy_(eff, 'followup_id');
    var epTasks = tasks.filter(function (t) { return t.episode_id === episodeId; });
    epTasks.forEach(function (t) { t.derived_status = deriveTaskStatus_(t, effByTask[t.followup_id] || []); });
    var task = null;
    if (followupId) {
      epTasks.forEach(function (t) { if (t.followup_id === followupId) task = t; });
      if (!task) fail_(ERR.NOT_FOUND, 'Follow-up not found for this episode.');
    } else {
      // Earliest open occurrence by due time.
      epTasks.filter(function (t) { return isOpenStatus_(t.derived_status); }).forEach(function (t) {
        if (!task || (fromIso_(t.current_due_at) || Infinity) < (fromIso_(task.current_due_at) || Infinity)) task = t;
      });
    }
    if (task && !isOpenStatus_(task.derived_status)) fail_(ERR.CONFLICT, 'This follow-up is already ' + task.derived_status + '. Use a correction to change it.');
    if (task && input.expectedVersion !== undefined && input.expectedVersion !== null && Number(input.expectedVersion) !== Number(task.version)) {
      fail_(ERR.CONFLICT, 'This follow-up was changed by someone else. Refresh and try again.');
    }
    var now = nowIso_();
    var eligible = auditEligibleFromMs_(ep);
    if (!task) {
      // Contact without a scheduled occurrence: an unscheduled occurrence is created (no invented due time).
      task = {
        followup_id: newId_(), episode_id: episodeId, rule_version: readSettings_(ss).rule_version || CLIN.DEMO_RULE_VERSION,
        occurrence_key: episodeId + ':unscheduled:' + (epTasks.length + 1), reason: 'Unscheduled contact',
        eligible_from_at: eligible === null ? '' : toIso_(eligible), original_due_at: '', current_due_at: '',
        status: TASK_STATUS.OPEN, assigned_clinician: ep.assigned_clinician, created_by: actor, created_at: now,
        updated_at: now, version: 1, closure_reason: ''
      };
      appendRecords_(taskTable, [task]);
      task._row = taskTable.sheet.getLastRow();
    }
    var eventId = newId_();
    appendRecords_(openTable_(ss, 'FollowUpEvents'), [{
      event_id: eventId, followup_id: task.followup_id, episode_id: episodeId, performed_at: c.performedMs === null ? '' : toIso_(c.performedMs),
      outcome: c.outcome, reason: c.reason, record_reference: c.ref, next_due_at: nextDueMs === null ? '' : toIso_(nextDueMs),
      entered_by: actor, entered_at: now, supersedes_event_id: '', correction_reason: '', request_id: requestId
    }]);
    var newStatus = outcomeToTaskStatus_(c.outcome);
    var taskChanges = { status: newStatus, updated_at: now, version: Number(task.version) + 1 };
    if (c.outcome === 'not_applicable') taskChanges.closure_reason = c.reason;
    var nextFollowupId = '';
    if (nextDueMs !== null && isOpenStatus_(newStatus)) {
      // Attempted/deferred: reschedule the SAME outstanding occurrence; original_due_at is preserved.
      taskChanges.current_due_at = toIso_(nextDueMs);
      if (!task.original_due_at) taskChanges.original_due_at = toIso_(nextDueMs);
      nextFollowupId = task.followup_id;
    }
    updateRecordCells_(taskTable, task._row, taskChanges);
    if (nextDueMs !== null && !isOpenStatus_(newStatus)) {
      nextFollowupId = newId_();
      appendRecords_(taskTable, [{
        followup_id: nextFollowupId, episode_id: episodeId, rule_version: task.rule_version, occurrence_key: episodeId + ':manual:' + (epTasks.length + 2),
        reason: nextReason, eligible_from_at: eligible === null ? '' : toIso_(eligible), original_due_at: toIso_(nextDueMs),
        current_due_at: toIso_(nextDueMs), status: TASK_STATUS.OPEN, assigned_clinician: ep.assigned_clinician,
        created_by: actor, created_at: now, updated_at: now, version: 1, closure_reason: ''
      }]);
    }
    appendAudit_(ss, actor, 'followup_recorded', 'event', eventId, c.reason, { outcome: c.outcome, followup: task.followup_id });
    if (nextDueMs !== null) appendAudit_(ss, actor, isOpenStatus_(newStatus) ? 'due_changed' : 'due_set', 'followup', nextFollowupId, nextReason, { due: toIso_(nextDueMs) });
    return { entityId: eventId, result: { eventId: eventId, followupId: task.followup_id, taskStatus: newStatus, nextFollowupId: nextFollowupId } };
  }, { recover: function (rid) { return recoverEventByRequest_(ss, actor, rid); } });
}

/**
 * Correct (or void) an event by APPENDING a superseding event. The original row is untouched.
 * input: {correctionReason, void?, outcome?, performedAt?, reason?, recordReference?}
 */
function correctFollowUp_(ss, actor, eventId, input, requestId) {
  validEntityId_(eventId, 'Event');
  input = whitelist_(input, ['correctionReason', 'void', 'outcome', 'performedAt', 'reason', 'recordReference'], 'Correction');
  var correctionReason = cleanText_(input.correctionReason, { label: 'Correction reason', required: true, max: LIMITS.REASON });
  var nowMs = clinicalNowMs_();
  var payload = { eventId: eventId, input: input };
  return runJournaled_(ss, actor, requestId, 'correctFollowUp', payload, function () {
    var eventsTable = openTable_(ss, 'FollowUpEvents');
    var events = readAll_(eventsTable);
    var original = null;
    events.forEach(function (e) { if (e.event_id === eventId) original = e; });
    if (!original) fail_(ERR.NOT_FOUND, 'Event not found.');
    if (original.outcome === 'voided') fail_(ERR.CONFLICT, 'A void marker cannot be corrected.');
    if (supersededBy_(events)[eventId]) fail_(ERR.CONFLICT, 'This event was already corrected. Correct the latest version instead.');
    var ep = findEpisodeRow_(ss, original.episode_id).row;
    var row = {
      event_id: newId_(), followup_id: original.followup_id, episode_id: original.episode_id, next_due_at: '',
      entered_by: actor, entered_at: nowIso_(), supersedes_event_id: eventId, correction_reason: correctionReason, request_id: requestId
    };
    if (input.void === true) {
      row.outcome = 'voided'; row.performed_at = ''; row.reason = ''; row.record_reference = '';
    } else {
      var c = validateEventContent_(input, ep, nowMs);
      row.outcome = c.outcome; row.performed_at = c.performedMs === null ? '' : toIso_(c.performedMs); row.reason = c.reason; row.record_reference = c.ref;
    }
    appendRecords_(eventsTable, [row]);
    // Refresh the task status cache from effective events (derived values remain authoritative).
    var all = events.concat([row]);
    var taskTable = openTable_(ss, 'FollowUpTasks');
    var task = null;
    readAll_(taskTable).forEach(function (t) { if (t.followup_id === original.followup_id) task = t; });
    var status = TASK_STATUS.OPEN;
    if (task) {
      status = deriveTaskStatus_(task, effectiveEvents_(all).filter(function (e) { return e.followup_id === task.followup_id; }));
      var changes = { status: status, updated_at: nowIso_(), version: Number(task.version) + 1 };
      changes.closure_reason = status === TASK_STATUS.CLOSED ? (row.reason || task.closure_reason) : '';
      updateRecordCells_(taskTable, task._row, changes);
    }
    appendAudit_(ss, actor, 'followup_corrected', 'event', row.event_id, correctionReason, { supersedes: eventId, outcome: row.outcome });
    return { entityId: row.event_id, result: { eventId: row.event_id, supersedes: eventId, taskStatus: status } };
  }, { recover: function (rid) { return recoverEventByRequest_(ss, actor, rid); } });
}

/** Partial-write recovery: if the event row for this request exists, the write happened. */
function recoverEventByRequest_(ss, actor, requestId) {
  var found = null;
  readTab_(ss, 'FollowUpEvents').forEach(function (e) { if (e.request_id === requestId && e.entered_by === actor) found = e; });
  return found ? { eventId: found.event_id, followupId: found.followup_id, recovered: true } : null;
}
