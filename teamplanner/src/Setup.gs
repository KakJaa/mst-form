/**
 * TeamPlanner OS 2027 — Setup.gs
 * One-time, idempotent setup, run by the OWNER from the Apps Script editor (TP_09 §3).
 * Creates (only if missing) the project folder, the TeamPlanner_DB workbook, and the attachments and
 * backups folders, using the Drive advanced service under drive.file. Then it adds the schema, seeds
 * settings and default categories, and registers the owner as the first Admin.
 * Never changes sharing. If an ID is set but the file is gone, it FAILS CLOSED and never silently
 * recreates anything (WorkPlanner D-003).
 */

function requireOwner_() {
  var owner = normalizeEmail_(PropertiesService.getScriptProperties().getProperty(SCRIPT_PROP.OWNER_EMAIL));
  var active = normalizeEmail_(Session.getActiveUser().getEmail());
  var effective = normalizeEmail_(Session.getEffectiveUser().getEmail());
  if (!owner || active !== owner || effective !== owner) fail_(ERR.FORBIDDEN, 'Only the owner (OWNER_EMAIL) can run setup, from the Apps Script editor.');
  return owner;
}

function setup() {
  var r = respond_('', function () {
    var owner = requireOwner_();
    var props = PropertiesService.getScriptProperties();
    var created = [];
    var folderMime = 'application/vnd.google-apps.folder';
    var rootId = props.getProperty('ROOT_FOLDER_ID');
    if (!rootId) {
      var parent = props.getProperty('PARENT_FOLDER_ID');
      var res = { name: 'TeamPlanner OS 2027 (data)', mimeType: folderMime };
      if (parent) res.parents = [parent];
      rootId = Drive.Files.create(res).id;
      props.setProperty('ROOT_FOLDER_ID', rootId);
      created.push('project data folder');
    } else {
      assertDriveItem_(rootId, 'ROOT_FOLDER_ID');
    }
    [[SCRIPT_PROP.ATTACH_FOLDER_ID, 'TeamPlanner_Attachments'], [SCRIPT_PROP.BACKUP_FOLDER_ID, 'TeamPlanner_Backups']].forEach(function (f) {
      var id = props.getProperty(f[0]);
      if (!id) { props.setProperty(f[0], Drive.Files.create({ name: f[1], mimeType: folderMime, parents: [rootId] }).id); created.push(f[1]); }
      else assertDriveItem_(id, f[0]);
    });
    if (!props.getProperty(SCRIPT_PROP.DB_ID)) {
      props.setProperty(SCRIPT_PROP.DB_ID, Drive.Files.create({ name: 'TeamPlanner_DB', mimeType: 'application/vnd.google-apps.spreadsheet', parents: [rootId] }).id);
      created.push('TeamPlanner_DB workbook');
    } else {
      assertDriveItem_(props.getProperty(SCRIPT_PROP.DB_ID), 'DB_ID');
    }
    if (!props.getProperty(SCRIPT_PROP.ACCESS_MODE)) props.setProperty(SCRIPT_PROP.ACCESS_MODE, APP.ACCESS_MODE);
    if (!props.getProperty(SCRIPT_PROP.ALLOWED_DOMAINS)) props.setProperty(SCRIPT_PROP.ALLOWED_DOMAINS, 'gov.my');

    var ss = SpreadsheetApp.openById(props.getProperty(SCRIPT_PROP.DB_ID));
    var summary = withLock_(function () {
      ss.setSpreadsheetTimeZone(APP.TIMEZONE);
      var schema = ensureSchema_(ss);
      clearRequestCache_();
      var settings = settingsMap_(ss);
      Object.keys(SETTINGS_DEFAULTS).forEach(function (k) { if (settings[k] === undefined) setSetting_(ss, k, SETTINGS_DEFAULTS[k], ''); });
      var seeded = seedCategories_(ss);
      var admin = ensureFirstAdmin_(ss, owner, props.getProperty('FIRST_ADMIN_NAME'));
      applyRosterDropdowns_(ss);
      return { schema: schema, categoriesAdded: seeded, firstAdmin: admin };
    });
    return { created: created, schema: summary.schema, categoriesAdded: summary.categoriesAdded, firstAdmin: summary.firstAdmin };
  });
  console.log(JSON.stringify(r));
  return r;
}

/**
 * Master-sheet convenience for the owner: drop-downs on TeamMembers.status and .role, so approving a
 * registration is "change PENDING to ACTIVE". Invalid values are rejected by the sheet; the app also re-checks.
 */
function applyRosterDropdowns_(ss) {
  var tab = loadTab_(ss, 'TeamMembers');
  var rows = Math.max(tab.sheet.getMaxRows() - 1, 1);
  [['status', MEMBER_STATUSES], ['role', ['ADMIN', 'MEMBER', 'VIEWER']]].forEach(function (d) {
    var col = tab.header.indexOf(d[0]) + 1;
    if (col < 1) return;
    var rule = SpreadsheetApp.newDataValidation().requireValueInList(d[1], true).setAllowInvalid(false)
      .setHelpText(d[0] === 'status' ? 'PENDING = waiting for approval. Choose ACTIVE to approve, REJECTED to refuse, INACTIVE to remove access.' : 'ADMIN = team leader, MEMBER, VIEWER (read-only).')
      .build();
    tab.sheet.getRange(2, col, rows, 1).setDataValidation(rule);
  });
}

function assertDriveItem_(id, label) {
  var f;
  try { f = Drive.Files.get(id, { fields: 'id,trashed' }); }
  catch (e) { fail_(ERR.NOT_FOUND, label + ' points to a file that cannot be opened. Setup stopped; nothing was recreated. Fix the Script Property or restore the file.'); }
  if (f.trashed) fail_(ERR.NOT_FOUND, label + ' points to a file in the Bin. Restore it from the Bin; setup will not recreate it.');
}

function seedCategories_(ss) {
  var tab = loadTab_(ss, 'Categories');
  var have = {};
  tab.rows.forEach(function (r) { have[r.scope + '|' + r.normalized_name] = true; });
  var now = nowIso_();
  var rows = [];
  Object.keys(DEFAULT_CATEGORIES).forEach(function (scope) {
    DEFAULT_CATEGORIES[scope].forEach(function (name, i) {
      var norm = name.toLowerCase().replace(/\s+/g, ' ').trim();
      if (have[scope + '|' + norm]) return;
      rows.push({ category_id: Utilities.getUuid(), scope: scope, name: name, normalized_name: norm, color: CATEGORY_COLORS[i % CATEGORY_COLORS.length],
        icon: '', is_default: true, merged_into_id: '', active: true, created_at: now, created_by: '', updated_at: now, updated_by: '', row_version: 1 });
    });
  });
  appendRows_(ss, 'Categories', rows);
  return rows.length;
}

function ensureFirstAdmin_(ss, ownerEmail, name) {
  var tab = loadTab_(ss, 'TeamMembers');
  var existing = tab.rows.filter(function (r) { return normalizeEmail_(r.email) === ownerEmail; })[0];
  if (existing) return 'already on the team list';
  if (tab.rows.some(function (r) { return r.role === 'ADMIN' && r.status === 'ACTIVE'; })) return 'an Admin already exists';
  var display = cleanText_(name, 80);
  if (!display) return 'not added yet: set Script Property FIRST_ADMIN_NAME and run setup again';
  var now = nowIso_();
  var id = Utilities.getUuid();
  appendRows_(ss, 'TeamMembers', [{ member_id: id, email: ownerEmail, display_name: display, short_name: initials_(display), role: 'ADMIN', unit: '',
    status: 'ACTIVE', avatar_color: AVATAR_COLORS[0], created_at: now, created_by: id, updated_at: now, updated_by: id, row_version: 1 }]);
  auditLog_(ss, id, 'MEMBER_ADDED', 'MEMBER', id, 'First Admin registered by setup', null, '');
  return 'added';
}
