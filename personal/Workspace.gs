/**
 * WorkPlanner — Workspace.gs
 * Per-user private workspace: one workbook + one Drive folder tree owned by
 * the signed-in account. IDs are stored ONLY in that account's User Properties
 * and resolved server-side on every call. Provisioning is idempotent,
 * checkpointed and runs under the user lock.
 */

function userProps_() {
  return PropertiesService.getUserProperties();
}

function withUserLock_(fn) {
  var lock = LockService.getUserLock();
  if (!lock.tryLock(APP.LOCK_TIMEOUT_MS)) {
    fail_(ERR.BUSY, 'Another WorkPlanner action is still running. Please try again.', true);
  }
  resetExecCache_(); // never decide a write from data read before the lock
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function provisionState_() {
  return userProps_().getProperty(USER_PROP.PROVISION_STATE) || PROVISION_STATES.NONE;
}

/* ---------- Drive access via the Drive API advanced service (v3) ----------
 * The simple built-in Drive service requires the FULL Drive scope, which would
 * let the app reach every file in the account (including unrelated or sensitive
 * files). The Drive API works with drive.file: the app can only see files IT
 * created. */

var MIME_FOLDER = 'application/vnd.google-apps.folder';
var MIME_SHEET = 'application/vnd.google-apps.spreadsheet';

/** Create a folder or spreadsheet owned by the caller; returns its ID. */
function driveCreate_(name, mimeType, parentId) {
  var resource = { name: name, mimeType: mimeType };
  if (parentId) resource.parents = [parentId];
  var f = Drive.Files.create(resource);
  if (!f || !f.id) fail_(ERR.STORAGE_ERROR, 'Google Drive did not return the new item.', true);
  return f.id;
}

/**
 * Open a Drive item by a server-held ID and verify it is the expected type,
 * owned by the caller and not trashed. Fails closed; never searches Drive.
 * Under drive.file, files the app did not create are not even visible.
 */
function openOwnedFile_(id, identity, kind) {
  var meta;
  try {
    meta = Drive.Files.get(id, { fields: 'id,mimeType,trashed,owners(emailAddress)' });
  } catch (e) {
    fail_(ERR.STORAGE_ERROR, 'Your private workspace ' + kind + ' could not be opened. It may have been deleted or access was removed.');
  }
  var expected = kind === 'folder' ? MIME_FOLDER : MIME_SHEET;
  if (!meta || meta.mimeType !== expected) {
    fail_(ERR.STORAGE_ERROR, 'Your private workspace ' + kind + ' is not the expected type.');
  }
  if (meta.trashed) {
    fail_(ERR.STORAGE_ERROR, 'Your private workspace ' + kind + ' is in the Drive trash. Restore it from Drive, then reopen WorkPlanner.');
  }
  var owners = (meta.owners || []).map(function (o) { return normalizeEmail_(o.emailAddress); });
  if (owners.indexOf(identity.email) === -1) {
    fail_(ERR.STORAGE_ERROR, 'Workspace ownership check failed. WorkPlanner only uses storage owned by your account.');
  }
  return meta;
}

/**
 * The ownership/trash check costs a Drive API call. Remember a successful check
 * for 10 minutes in this user's private script cache (CacheService user cache is
 * per user and per script). A failed check is never cached.
 */
var OWNERSHIP_CACHE_SECONDS = 600;
function verifyOwnedWorkbookCached_(ssId, identity) {
  var cache = null, key = 'own:' + ssId + ':' + identity.email;
  try { cache = CacheService.getUserCache(); } catch (e) { cache = null; }
  if (cache && cache.get(key) === '1') return;
  openOwnedFile_(ssId, identity, 'workbook');
  if (cache) { try { cache.put(key, '1', OWNERSHIP_CACHE_SECONDS); } catch (e) { /* cache is optional */ } }
}

/** Opening the app always re-checks ownership/trash (and refreshes the cache). */
function forgetOwnershipCheck_() {
  try {
    var ssId = userProps_().getProperty(USER_PROP.SPREADSHEET_ID);
    var email = requireIdentity_().email;
    if (ssId) CacheService.getUserCache().remove('own:' + ssId + ':' + email);
  } catch (e) { /* cache is optional */ }
}

/** Report (not change) sharing: 'private' if only individual people have access, else 'link_shared'. */
function sharingStatus_(id) {
  try {
    var res = Drive.Permissions.list(id, { fields: 'permissions(type,role)' });
    var perms = (res && res.permissions) || [];
    for (var i = 0; i < perms.length; i++) {
      if (perms[i].type === 'anyone' || perms[i].type === 'domain') return 'link_shared';
    }
    return 'private';
  } catch (e) {
    return 'unknown';
  }
}

/**
 * Resolve the caller's workspace for every protected endpoint.
 * @return {{identity:Object, ss:Spreadsheet, settings:Object}}
 */
function requireWorkspace_() {
  var identity = requireIdentity_();
  var props = userProps_();
  if (props.getProperty(USER_PROP.PROVISION_STATE) !== PROVISION_STATES.READY) {
    fail_(ERR.NOT_PROVISIONED, 'Your private workspace is not set up yet.');
  }
  var ssId = props.getProperty(USER_PROP.SPREADSHEET_ID);
  if (!ssId) fail_(ERR.NOT_PROVISIONED, 'Your private workspace is not set up yet.');
  verifyOwnedWorkbookCached_(ssId, identity);
  var ss;
  try {
    ss = SpreadsheetApp.openById(ssId);
  } catch (e) {
    fail_(ERR.STORAGE_ERROR, 'Your private workbook could not be opened.', true);
  }
  var settings = readSettings_(ss);
  if ((parseInt(settings.schema_version, 10) || 0) < APP.SCHEMA_VERSION) settings = migrateWorkspace_(ss);
  return { identity: identity, ss: ss, settings: settings };
}

/** Additive, idempotent schema upgrade of an existing workspace (never clears data). */
function migrateWorkspace_(ss) {
  return withUserLock_(function () {
    var current = readSettings_(ss);
    var from = parseInt(current.schema_version, 10) || 0;
    if (from >= APP.SCHEMA_VERSION) return current;
    if (from < 3) upgradeToV3_(ss, from); else ensureSchema_(ss);
    verifySchema_(ss);
    writeSettings_(ss, { schema_version: String(APP.SCHEMA_VERSION), migrated_at: nowIso_() });
    return readSettings_(ss);
  });
}

/** Validate onboarding input (pure; unit-tested). */
function validateOnboarding_(input) {
  var p = whitelist_(input, ['displayName', 'selectedYear', 'theme', 'accent', 'starterTags'], 'Setup');
  return {
    displayName: cleanText_(p.displayName, { label: 'Display name', required: true, max: LIMITS.DISPLAY_NAME }),
    selectedYear: intInRange_(p.selectedYear === undefined ? APP.DEFAULT_YEAR : p.selectedYear, APP.MIN_YEAR, APP.MAX_YEAR, 'Planning year'),
    theme: oneOf_(p.theme === undefined ? 'system' : p.theme, THEMES, 'Theme'),
    accent: oneOf_(p.accent === undefined ? 'forest' : p.accent, Object.keys(ACCENTS), 'Accent'),
    starterTags: p.starterTags === true
  };
}

/**
 * Idempotent provisioning. Safe to call repeatedly or concurrently:
 *  - each created resource ID is persisted immediately (checkpoint)
 *  - existing resources are reused, never recreated or overwritten
 *  - seeds are de-duplicated by normalized name
 * @return {{state:string, created:Object}}
 */
function provisionWorkspace_(identity, input) {
  var profile = validateOnboarding_(input);
  var step = 'start';
  try {
    return withUserLock_(function () {
      return provisionSteps_(identity, profile, function (s) { step = s; });
    });
  } catch (err) {
    if (err instanceof AppError_) throw err;
    var detail = safeErrorDetail_(err);
    try { console.error('WorkPlanner setup failed at step ' + step + ': ' + detail); } catch (e) { /* ignore */ }
    throw new AppError_(ERR.STORAGE_ERROR,
      'Setup could not finish (step: ' + step + '). Google said: ' + detail, true);
  }
}

/** Google error text with emails and long IDs blanked, for troubleshooting without personal data. */
function safeErrorDetail_(err) {
  var msg = String((err && err.message) || err || 'Unknown error');
  msg = msg.replace(/[^\s@]+@[^\s@]+/g, '[email]').replace(/[A-Za-z0-9_-]{25,}/g, '[id]');
  return msg.slice(0, 240);
}

function provisionSteps_(identity, profile, mark) {
  {
    var props = userProps_();
    var created = { rootFolder: false, documentsFolder: false, workbook: false, tabs: [], categories: 0, tags: 0 };

    if (props.getProperty(USER_PROP.PROVISION_STATE) !== PROVISION_STATES.READY) {
      props.setProperty(USER_PROP.PROVISION_STATE, PROVISION_STATES.IN_PROGRESS);
    }

    // 1. Root folder
    mark('create_folder');
    var rootId = props.getProperty(USER_PROP.ROOT_FOLDER_ID);
    if (rootId) {
      openOwnedFile_(rootId, identity, 'folder');
    } else {
      rootId = driveCreate_(APP.ROOT_FOLDER_NAME, MIME_FOLDER, null);
      props.setProperty(USER_PROP.ROOT_FOLDER_ID, rootId);
      created.rootFolder = true;
    }
    props.setProperty(USER_PROP.PROVISION_CHECKPOINT, 'root_folder');

    // 2. Documents folder (attachments land here in Sprint 4)
    mark('create_documents_folder');
    var docsId = props.getProperty(USER_PROP.DOCUMENTS_FOLDER_ID);
    if (docsId) {
      openOwnedFile_(docsId, identity, 'folder');
    } else {
      docsId = driveCreate_(APP.DOCUMENTS_FOLDER_NAME, MIME_FOLDER, rootId);
      props.setProperty(USER_PROP.DOCUMENTS_FOLDER_ID, docsId);
      created.documentsFolder = true;
    }
    props.setProperty(USER_PROP.PROVISION_CHECKPOINT, 'documents_folder');

    // 3. Workbook
    mark('create_workbook');
    var ssId = props.getProperty(USER_PROP.SPREADSHEET_ID);
    var ss;
    if (ssId) {
      openOwnedFile_(ssId, identity, 'workbook');
      ss = SpreadsheetApp.openById(ssId);
    } else {
      // Created directly inside the private folder (no move needed).
      ssId = driveCreate_(APP.WORKBOOK_NAME, MIME_SHEET, rootId);
      props.setProperty(USER_PROP.SPREADSHEET_ID, ssId);
      created.workbook = true;
      mark('open_workbook');
      ss = SpreadsheetApp.openById(ssId);
    }
    try { ss.setSpreadsheetTimeZone(APP.TIMEZONE); } catch (e) { /* non-fatal */ }
    props.setProperty(USER_PROP.PROVISION_CHECKPOINT, 'workbook');

    // 4. Schema (additive, fail-closed)
    mark('create_tabs');
    var schemaReport = ensureSchema_(ss);
    created.tabs = schemaReport.created;
    props.setProperty(USER_PROP.PROVISION_CHECKPOINT, 'schema');

    mark('seed_categories_tags');
    // 5. Seeds — de-duplicated by normalized name, so a resumed setup never reseeds.
    created.categories = seedCategories_(ss);
    if (profile.starterTags) created.tags = seedStarterTags_(ss);
    props.setProperty(USER_PROP.PROVISION_CHECKPOINT, 'seeds');

    mark('save_settings');
    // 6. Settings. Existing preferences are preserved on re-run; only blanks are filled.
    var existing = readSettings_(ss);
    var values = {
      locale: existing.locale || APP.LOCALE,
      timezone: existing.timezone || APP.TIMEZONE,
      week_start: existing.week_start || APP.WEEK_START,
      display_name: existing.display_name || profile.displayName,
      selected_year: existing.selected_year || String(profile.selectedYear),
      theme: existing.theme || profile.theme,
      accent: existing.accent || profile.accent,
      settings_version: existing.settings_version || '1',
      provisioned_at: existing.provisioned_at || nowIso_()
    };
    writeSettings_(ss, values);

    // 7. Verify, then record schema version + ready state LAST.
    verifySchema_(ss);
    writeSettings_(ss, { schema_version: String(APP.SCHEMA_VERSION), provisioning_state: PROVISION_STATES.READY });
    props.setProperty(USER_PROP.PROVISION_CHECKPOINT, 'done');
    props.setProperty(USER_PROP.PROVISION_STATE, PROVISION_STATES.READY);
    return { state: PROVISION_STATES.READY, created: created };
  }
}

function verifySchema_(ss) {
  SCHEMA_TAB_ORDER.forEach(function (tab) { openTable_(ss, tab); });
}

function seedStarterTags_(ss) {
  var table = openTable_(ss, 'Tags');
  var have = {};
  readAll_(table).forEach(function (r) { have[r.normalized_name || normalizeTagName_(r.name)] = true; });
  var now = nowIso_();
  var inserts = [];
  STARTER_TAGS.forEach(function (name) {
    var key = normalizeTagName_(name);
    if (have[key]) return;
    inserts.push({
      tag_id: newId_(), name: name, normalized_name: key, color: '', active: true,
      created_at: now, updated_at: now, description: '', aliases_json: '[]', archived_at: '',
      merged_into_tag_id: '', version: 1
    });
    have[key] = true;
  });
  appendRecords_(table, inserts);
  return inserts.length;
}
