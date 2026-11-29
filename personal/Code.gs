/**
 * LifePlanner OS — Code.gs
 * Web app entry point and the ONLY public (google.script.run-callable)
 * functions. Every public function authenticates first. Private helpers in
 * all files end with "_" so they cannot be invoked from the browser.
 *
 * Response shape: {ok:true,data,requestId} | {ok:false,error:{code,message,retryable},requestId}
 */

function doGet() {
  var denial = null;
  try {
    requireIdentity_();
  } catch (err) {
    denial = err instanceof AppError_ ? err : new AppError_(ERR.AUTH_REQUIRED, 'Please sign in with your Google account.');
  }
  var template = HtmlService.createTemplateFromFile(denial ? 'Login' : 'Index');
  template.appName = APP.NAME;
  template.appVersion = APP.VERSION;
  if (denial) {
    template.denialCode = denial.code;
    template.denialMessage = denial.message;
  }
  return template.evaluate()
    .setTitle(APP.NAME)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
  // XFrameOptionsMode is intentionally left at the default (no ALLOWALL embedding).
}

/** HTML partial include for templates: <?!= include_('Styles') ?> */
function include_(name) {
  var allowed = ['Styles', 'Icons', 'Client', 'Onboarding', 'Planner', 'Dashboard', 'Settings', 'TaskDetail', 'ClientDocs', 'ClientDash'];
  if (allowed.indexOf(name) === -1) throw new Error('Unknown partial');
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

/** Wrap an endpoint: consistent response shape, no stack traces or secrets. */
function respond_(requestId, fn) {
  var rid = typeof requestId === 'string' ? requestId.slice(0, LIMITS.REQUEST_ID) : null;
  try {
    return { ok: true, data: fn(), requestId: rid };
  } catch (err) {
    if (err instanceof AppError_) {
      return { ok: false, error: { code: err.code, message: err.message, retryable: !!err.retryable }, requestId: rid };
    }
    // Unknown/Google service errors: log only the error type, never personal data or payloads.
    try { console.error('LifePlanner internal error: ' + (err && err.name ? err.name : 'Error')); } catch (e) { /* ignore */ }
    var quota = err && /quota|limit exceeded|too many/i.test(String(err.message || ''));
    return {
      ok: false,
      error: quota
        ? { code: ERR.QUOTA, message: 'Google service limit reached. Please try again later.', retryable: true }
        : { code: ERR.STORAGE_ERROR, message: 'Something went wrong while talking to Google. Your change was not confirmed. Please retry.', retryable: true },
      requestId: rid
    };
  }
}

/* ===================== Public endpoints ===================== */

/** Identity-only bootstrap; returns onboarding or ready workspace payload. */
function getBootstrap() {
  return respond_(null, function () {
    var identity = requireIdentity_();
    if (provisionState_() !== PROVISION_STATES.READY) return bootstrapOnboarding_(identity);
    return bootstrapReady_(requireWorkspace_());
  });
}

/** Explicit, idempotent first-run setup of the caller's private workspace. */
function provisionWorkspace(input, requestId) {
  return respond_(requestId, function () {
    validRequestId_(requestId);
    var identity = requireIdentity_();
    provisionWorkspace_(identity, input);
    try {
      return bootstrapReady_(requireWorkspace_());
    } catch (err) {
      if (err instanceof AppError_) throw err;
      throw new AppError_(ERR.STORAGE_ERROR, 'Workspace was created but could not be opened (step: open_workspace). Google said: ' + safeErrorDetail_(err), true);
    }
  });
}

/** Update profile/preferences with optimistic concurrency and idempotency. */
function saveSettings(input, requestId, expectedVersion) {
  return respond_(requestId, function () {
    var ctx = requireWorkspace_();
    return saveSettings_(ctx, input, requestId, expectedVersion);
  });
}

/** Status of one of the caller's own journaled requests (for retry after timeout). */
function getOperationStatus(requestId) {
  return respond_(requestId, function () {
    validRequestId_(requestId);
    var ctx = requireWorkspace_();
    var op = findOperation_(ctx.ss, requestId);
    if (!op) fail_(ERR.NOT_FOUND, 'No record of that request.');
    return op;
  });
}

/* ---------- Sprint 2: activities ---------- */

/** Planner list: {view:'day'|'week'|'month'|'year', date:'YYYY-MM-DD'} -> items, overdue, backlog. */
function listTasks(query) {
  return respond_(null, function () {
    return listTasks_(requireWorkspace_(), query);
  });
}

function getTask(taskId) {
  return respond_(null, function () {
    return getTask_(requireWorkspace_(), taskId);
  });
}

/** Create (taskId empty) or edit (taskId + expectedVersion) an activity. */
function saveTask(payload, requestId, taskId, expectedVersion) {
  return respond_(requestId, function () {
    var ctx = requireWorkspace_();
    return saveTask_(ctx, payload, requestId, taskId ? expectedVersion : null, taskId || null);
  });
}

/** Complete, undo (pending), start (in_progress), skip or cancel. */
function setTaskStatus(taskId, status, details, expectedVersion, requestId) {
  return respond_(requestId, function () {
    return setTaskStatus_(requireWorkspace_(), taskId, status, details, expectedVersion, requestId);
  });
}

/** Move the same activity to a new date/time (carry forward). */
function rescheduleTask(taskId, dates, expectedVersion, requestId) {
  return respond_(requestId, function () {
    return rescheduleTask_(requireWorkspace_(), taskId, dates, expectedVersion, requestId);
  });
}

function archiveTask(taskId, expectedVersion, requestId) {
  return respond_(requestId, function () {
    return setArchived_(requireWorkspace_(), taskId, true, expectedVersion, requestId);
  });
}

function restoreTask(taskId, expectedVersion, requestId) {
  return respond_(requestId, function () {
    return setArchived_(requireWorkspace_(), taskId, false, expectedVersion, requestId);
  });
}

/* ---------- Sprint 3: repeats, goals, reviews, top 3, carry forward ---------- */

/** Preview the next dates of a repeat rule (no writes). */
function previewRepeat(rule, startDate) {
  return respond_(null, function () {
    requireWorkspace_();
    var r = validateRule_(rule, startDate);
    if (!r) return { dates: [], summary: describeRule_(null) };
    return { dates: expandRule_(r, startDate, addDaysIso_(startDate, 3660), 8), summary: describeRule_(r) };
  });
}

function listGoals(query) {
  return respond_(null, function () { return listGoals_(requireWorkspace_(), query); });
}

function saveGoal(payload, requestId, goalId, expectedVersion) {
  return respond_(requestId, function () {
    return saveGoal_(requireWorkspace_(), payload, requestId, goalId || null, goalId ? expectedVersion : null);
  });
}

function archiveGoal(goalId, expectedVersion, requestId) {
  return respond_(requestId, function () { return setGoalArchived_(requireWorkspace_(), goalId, true, expectedVersion, requestId); });
}

function restoreGoal(goalId, expectedVersion, requestId) {
  return respond_(requestId, function () { return setGoalArchived_(requireWorkspace_(), goalId, false, expectedVersion, requestId); });
}

function getReview(type, date) {
  return respond_(null, function () { return getReview_(requireWorkspace_(), type, date); });
}

function saveReview(payload, requestId, expectedVersion) {
  return respond_(requestId, function () { return saveReview_(requireWorkspace_(), payload, requestId, expectedVersion); });
}

function setTop3(date, taskIds, requestId) {
  return respond_(requestId, function () { return setTop3_(requireWorkspace_(), date, taskIds, requestId); });
}

function carryForward(taskIds, toDate, requestId) {
  return respond_(requestId, function () { return carryForward_(requireWorkspace_(), taskIds, toDate, requestId); });
}

/* ---------- Sprint 4: tag library ---------- */

function listTags(query) {
  return respond_(null, function () { return listTags_(requireWorkspace_(), query); });
}

function createTag(payload, requestId) {
  return respond_(requestId, function () { return createTag_(requireWorkspace_(), payload, requestId); });
}

function updateTag(tagId, payload, expectedVersion, requestId) {
  return respond_(requestId, function () { return updateTag_(requireWorkspace_(), tagId, payload, expectedVersion, requestId); });
}

function archiveTag(tagId, expectedVersion, requestId) {
  return respond_(requestId, function () { return setTagArchived_(requireWorkspace_(), tagId, true, expectedVersion, requestId); });
}

function reactivateTag(tagId, expectedVersion, requestId) {
  return respond_(requestId, function () { return setTagArchived_(requireWorkspace_(), tagId, false, expectedVersion, requestId); });
}

/* ---------- Sprint 4: documents, uploads, links, receipts ---------- */

/** Upload ONE file (base64) with metadata; optional link to a task/goal. Retry-safe by requestId. */
function uploadDocument(meta, base64, requestId) {
  return respond_(requestId, function () { return uploadDocument_(requireWorkspace_(), meta, base64, requestId); });
}

function addLinkDocument(payload, requestId) {
  return respond_(requestId, function () { return addLinkDocument_(requireWorkspace_(), payload, requestId); });
}

function updateDocument(documentId, payload, expectedVersion, requestId) {
  return respond_(requestId, function () { return updateDocument_(requireWorkspace_(), documentId, payload, expectedVersion, requestId); });
}

function linkDocument(documentId, entityType, entityId, requestId) {
  return respond_(requestId, function () { return linkDocument_(requireWorkspace_(), documentId, entityType, entityId, requestId); });
}

function unlinkDocument(documentId, entityType, entityId, requestId) {
  return respond_(requestId, function () { return unlinkDocument_(requireWorkspace_(), documentId, entityType, entityId, requestId); });
}

function archiveDocument(documentId, expectedVersion, requestId) {
  return respond_(requestId, function () { return setDocArchived_(requireWorkspace_(), documentId, true, expectedVersion, requestId); });
}

function restoreDocument(documentId, expectedVersion, requestId) {
  return respond_(requestId, function () { return setDocArchived_(requireWorkspace_(), documentId, false, expectedVersion, requestId); });
}

function getDocumentOpenUrl(documentId) {
  return respond_(null, function () { return getDocumentOpenUrl_(requireWorkspace_(), documentId); });
}

function listAttachments(entityType, entityId) {
  return respond_(null, function () { return listAttachments_(requireWorkspace_(), entityType, entityId); });
}

/* ---------- Sprint 5: dashboard analytics, documents explorer, export ---------- */

function getDashboard(filters) {
  return respond_(null, function () { return getDashboard_(requireWorkspace_(), filters); });
}

function listDocuments(filters) {
  return respond_(null, function () { return listDocuments_(requireWorkspace_(), filters); });
}

/** kind: 'activities' | 'documents'. Saves a CSV (metadata only) privately in your LifePlanner folder. */
function exportFilteredCsv(kind, filters, requestId) {
  return respond_(requestId, function () { return exportFilteredCsv_(requireWorkspace_(), kind, filters, requestId); });
}

/* ---------- Sprint 6: backup ---------- */

function createBackup(requestId) {
  return respond_(requestId, function () { return createBackup_(requireWorkspace_(), requestId); });
}

function listBackups() {
  return respond_(null, function () { return listBackups_(requireWorkspace_()); });
}

/* ---------- Archive management ---------- */

function listArchivedTasks(query) {
  return respond_(null, function () { return listArchivedTasks_(requireWorkspace_(), query); });
}

/** Only for activities that are already archived; removes the row permanently (files stay in Drive). */
function deleteTaskPermanently(taskId, expectedVersion, requestId) {
  return respond_(requestId, function () { return deleteTaskPermanently_(requireWorkspace_(), taskId, expectedVersion, requestId); });
}
