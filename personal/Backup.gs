/**
 * LifePlanner OS — Backup.gs (Sprint 6)
 * "Back up now": copies the user's own workbook (all tabs, incl. document
 * metadata) into a private Backups folder inside "LifePlanner OS (private)".
 * Attachment files already live in the private Documents folder; the copy keeps
 * their Drive file references so a restore can re-link them. Backups are never
 * deleted automatically and never shared. Restore is a documented manual step
 * (README) so no code path can overwrite live data.
 */

function backupsFolderId_(ss) {
  var settings = readSettings_(ss);
  if (settings.backups_folder) {
    try {
      var meta = Drive.Files.get(settings.backups_folder, { fields: 'id,trashed' });
      if (meta && !meta.trashed) return settings.backups_folder;
    } catch (e) { /* recreate */ }
  }
  var root = userProps_().getProperty(USER_PROP.ROOT_FOLDER_ID);
  var id = driveCreate_('Backups', MIME_FOLDER, root);
  writeSettings_(ss, { backups_folder: id });
  return id;
}

function createBackup_(ctx, requestId) {
  validRequestId_(requestId);
  var now = localNow_();
  var name = 'LifePlanner backup ' + now.date + ' ' + now.time.replace(':', '');
  var ref = withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'createBackup', { d: now.date, t: now.time }, function () {
      var folder = backupsFolderId_(ctx.ss);
      var copy = Drive.Files.copy({ name: name, parents: [folder] }, userProps_().getProperty(USER_PROP.SPREADSHEET_ID));
      writeSettings_(ctx.ss, { last_backup_at: nowIso_() });
      return { entityId: copy.id, result: { name: name } };
    });
  });
  return { name: ref.name, backups: listBackups_(ctx) };
}

function listBackups_(ctx) {
  var settings = readSettings_(ctx.ss);
  if (!settings.backups_folder) return [];
  try {
    var res = Drive.Files.list({
      q: "'" + settings.backups_folder.replace(/'/g, '') + "' in parents and trashed = false",
      fields: 'files(name,createdTime,webViewLink)', orderBy: 'createdTime desc', pageSize: 10
    });
    return ((res && res.files) || []).map(function (f) { return { name: f.name, createdAt: f.createdTime, url: f.webViewLink }; });
  } catch (e) {
    return [];
  }
}
