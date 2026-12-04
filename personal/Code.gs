/**
 * WorkPlanner — Code.gs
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
  var allowed = ['Styles', 'Icons', 'Client', 'Onboarding', 'Settings', 'ClientShared', 'ClientTime', 'ClientExport', 'ClientTasks',
    'ClientActivities', 'ClientProjects', 'ClientCalendar', 'ClientDashboard'];
  if (allowed.indexOf(name) === -1) throw new Error('Unknown partial');
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

/** Wrap an endpoint: consistent response shape, no stack traces or secrets. */
function respond_(requestId, fn) {
  var rid = typeof requestId === 'string' ? requestId.slice(0, LIMITS.REQUEST_ID) : null;
  resetExecCache_();
  try {
    return { ok: true, data: fn(), requestId: rid };
  } catch (err) {
    if (err instanceof AppError_) {
      return { ok: false, error: { code: err.code, message: err.message, retryable: !!err.retryable }, requestId: rid };
    }
    // Unknown/Google service errors: log only the error type, never personal data or payloads.
    try { console.error('WorkPlanner internal error: ' + (err && err.name ? err.name : 'Error')); } catch (e) { /* ignore */ }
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
    forgetOwnershipCheck_();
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

/* ---------- Shared: repeats, tags, attachments, backup (module endpoints live in their own .gs files) ---------- */

/** Preview the next dates of a repeat rule (no writes). */
function previewRepeat(rule, startDate) {
  return respond_(null, function () {
    requireWorkspace_();
    var r = validateRule_(rule, startDate);
    if (!r) return { dates: [], summary: describeRule_(null) };
    return { dates: expandRule_(r, startDate, addDaysIso_(startDate, 3660), 8), summary: describeRule_(r) };
  });
}

function listTags(query) { return respond_(null, function () { return listTags_(requireWorkspace_(), query); }); }
function createTag(payload, requestId) { return respond_(requestId, function () { return createTag_(requireWorkspace_(), payload, requestId); }); }
function updateTag(tagId, payload, expectedVersion, requestId) { return respond_(requestId, function () { return updateTag_(requireWorkspace_(), tagId, payload, expectedVersion, requestId); }); }
function archiveTag(tagId, expectedVersion, requestId) { return respond_(requestId, function () { return setTagArchived_(requireWorkspace_(), tagId, true, expectedVersion, requestId); }); }
function reactivateTag(tagId, expectedVersion, requestId) { return respond_(requestId, function () { return setTagArchived_(requireWorkspace_(), tagId, false, expectedVersion, requestId); }); }
function mergeTags(sourceId, targetId, requestId) { return respond_(requestId, function () { return mergeTags_(requireWorkspace_(), sourceId, targetId, requestId); }); }

/** Upload ONE file (base64) with metadata; optional parent record. Retry-safe by requestId. */
function uploadDocument(meta, base64, requestId) { return respond_(requestId, function () { return uploadDocument_(requireWorkspace_(), meta, base64, requestId); }); }
function addLinkDocument(payload, requestId) { return respond_(requestId, function () { return addLinkDocument_(requireWorkspace_(), payload, requestId); }); }
function updateDocument(documentId, payload, expectedVersion, requestId) { return respond_(requestId, function () { return updateDocument_(requireWorkspace_(), documentId, payload, expectedVersion, requestId); }); }
function linkDocument(documentId, entityType, entityId, requestId) { return respond_(requestId, function () { return linkDocument_(requireWorkspace_(), documentId, entityType, entityId, requestId); }); }
function unlinkDocument(documentId, entityType, entityId, requestId) { return respond_(requestId, function () { return unlinkDocument_(requireWorkspace_(), documentId, entityType, entityId, requestId); }); }
function archiveDocument(documentId, expectedVersion, requestId) { return respond_(requestId, function () { return setDocArchived_(requireWorkspace_(), documentId, true, expectedVersion, requestId); }); }
function restoreDocument(documentId, expectedVersion, requestId) { return respond_(requestId, function () { return setDocArchived_(requireWorkspace_(), documentId, false, expectedVersion, requestId); }); }
function getDocumentOpenUrl(documentId) { return respond_(null, function () { return getDocumentOpenUrl_(requireWorkspace_(), documentId); }); }
function listAttachments(entityType, entityId) { return respond_(null, function () { return listAttachments_(requireWorkspace_(), entityType, entityId); }); }
function searchDocuments(query) { return respond_(null, function () { return searchDocuments_(requireWorkspace_(), query); }); }

function createBackup(requestId) { return respond_(requestId, function () { return createBackup_(requireWorkspace_(), requestId); }); }
function listBackups() { return respond_(null, function () { return listBackups_(requireWorkspace_()); }); }
