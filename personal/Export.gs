/**
 * WorkPlanner v2 — Export.gs (shared export engine)
 * exportData(kind, filters, format, requestId)
 *   kind:   activities | calendar | dashboard | projects
 *   format: csv | xlsx | sheets
 * Tables are built first (pure), then written to ONE new private file in the
 * user's "WorkPlanner (private)/Exports" folder. Sharing is never changed;
 * URLs inside an export are plain text and grant no access.
 * Journaled by requestId: a retry returns the first result, never a 2nd file.
 * XLSX is a genuine Excel file produced by Google's own Sheets export endpoint
 * (needs the script.external_request scope), using the user's own token.
 */

var EXPORT_KINDS = Object.freeze(['activities', 'calendar', 'dashboard', 'projects']);
var EXPORT_FORMATS = Object.freeze(['csv', 'xlsx', 'sheets']);
var MIME_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
var MIME_CSV = 'text/csv';
var EXPORT_MAX_ROWS = 20000;

/* ===================== Table builders (pure over rows + index) ===================== */

function exportTable_(name, headers, rows) {
  return { name: name, headers: headers, rows: rows };
}

function fmtDmy_(iso) {
  return iso && isIsoDate_(iso) ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '';
}

function attendanceLabel_(s) { return STATUS_LABELS[s] || s || ''; }

/** Activities + Attachments + Reference links tables for a list of activity rows. */
function activityExportTables_(rows, idx) {
  var main = [], att = [], refs = [];
  rows.forEach(function (a) {
    var tags = parseJsonArray_(a.tag_ids_json).map(function (t) { return idx.tagName[t] || ''; }).filter(Boolean);
    var docs = idx.docs[a.activity_id] || [];
    var links = idx.refs['activity:' + a.activity_id] || [];
    var isTask = a._kind === 'task';
    var rid = isTask ? a._id : a.activity_id;
    main.push([
      rid, a.title, fmtDmy_(a.start_date), fmtDmy_(a.end_date || a.start_date), a.start_time || '', a.end_time || '',
      parseBool_(a.all_day) ? 'Yes' : 'No', idx.catName[a.category_id] || '', tags.join('; '), a.venue || '', a.organizer || '', a.role || '',
      isTask ? '' : attendanceLabel_(a.attendance_status || 'scheduled'), attendanceLabel_(a.completion_status || 'not_started'), a.notes || '',
      idx.projectName[a.project_id] || '',
      links.map(function (r) { return r.url; }).filter(Boolean).join(' | '),
      docs.map(function (d) { return d.original_filename || d.title || ''; }).filter(Boolean).join(' | '),
      isTask ? 'Task' : 'Activity'
    ]);
    docs.forEach(function (d) {
      var isLink = !!d.external_url && !d.drive_file_id;
      att.push([rid, a.title, d.title || d.original_filename || '', d.original_filename || '', isLink ? 'Link' : 'File',
        d.document_type || '', d.mime_type || '', d.size_bytes === null || d.size_bytes === undefined ? '' : d.size_bytes,
        isLink && /^https?:\/\//i.test(d.external_url) ? d.external_url : '']);
    });
    links.forEach(function (r) { refs.push([rid, a.title, r.label || '', r.url || '', r.description || '']); });
  });
  return [
    exportTable_('Activities', ['ID', 'Title', 'Start date', 'End date', 'Start time', 'End time', 'All day', 'Category', 'Tags', 'Venue',
      'Organizer', 'Role', 'Attendance', 'Completion', 'Notes', 'Project', 'Reference URLs', 'Attachment filenames', 'Type'], main),
    exportTable_('Attachments', ['Activity ID', 'Activity title', 'Title', 'Filename', 'Type', 'Document type', 'MIME type', 'Size (bytes)', 'Link URL'], att),
    exportTable_('Reference links', ['Activity ID', 'Activity title', 'Label', 'URL', 'Description'], refs)
  ];
}

function dashboardExportTables_(r) {
  var k = r.agg.kpis, ch = r.agg.charts;
  var summary = [
    ['Total records', k.total], ['Activities', k.activities], ['Tasks', k.tasks], ['Overdue tasks', k.tasks_overdue], ['Attended', k.attended], ['Not attended', k.not_attended], ['Scheduled', k.scheduled],
    ['Cancelled (attendance)', k.cancelled], ['Not applicable (attendance)', k.not_applicable_attendance],
    ['Completed', k.completed], ['Incomplete (not started + in progress)', k.incomplete], ['In progress', k.in_progress],
    ['Not started', k.not_started], ['Cancelled (completion)', k.completion_cancelled], ['Not applicable (completion)', k.not_applicable_completion],
    ['Scheduled but ended (needs update)', k.needs_update]
  ];
  var w = activityWindow_(r.f);
  summary.push(['Period', w ? (w.from === '0000-01-01' ? 'start' : fmtDmy_(w.from)) + ' – ' + (w.to === '9999-12-31' ? 'end' : fmtDmy_(w.to)) : 'All dates']);
  var tables = [
    exportTable_('Summary', ['Metric', 'Value'], summary),
    exportTable_('By category', ['Category', 'Activities'], ch.byCategory.map(function (x) { return [x.name, x.count]; })),
    exportTable_('By tag', ['Tag', 'Activities (overlapping)'], ch.byTag.map(function (x) { return [x.name, x.count]; })),
    exportTable_('By month', ['Start month', 'Activities'], ch.byMonth.map(function (x) { return [x.month, x.count]; })),
    exportTable_('Attendance', ['Status', 'Activities', 'Percent'], ch.attendance.map(function (x) { return [x.label, x.count, x.pct + '%']; })),
    exportTable_('Completion', ['Status', 'Activities', 'Percent'], ch.completion.map(function (x) { return [x.label, x.count, x.pct + '%']; }))
  ];
  var tm = r.agg.time;
  if (tm) {
    var mins = function (s) { return Math.round(s / 6) / 10; };
    tables.push(exportTable_('Time by category', ['Category', 'Timer (min)', 'Manual (min)', 'Adjusted (min)', 'Total (min)', 'Records timed', 'Average per record (min)'],
      tm.byCategory.map(function (x) { return [x.name, mins(x.timerSeconds), mins(x.manualSeconds), mins(x.adjustSeconds), mins(x.totalSeconds), x.records, mins(x.averageSeconds)]; })
        .concat([['All', mins(tm.timerSeconds), mins(tm.manualSeconds), mins(tm.adjustSeconds), mins(tm.totalSeconds), tm.timedRecords,
          tm.timedRecords ? mins(Math.round(tm.totalSeconds / tm.timedRecords)) : 0]])));
    tables.push(exportTable_('Time log', ['Type', 'Title', 'Category', 'Entry', 'Date', 'Start', 'End', 'Minutes', 'Note / reason'],
      dashboardTimeEntries_(r.ss, r.detail, r.idx)));
  }
  return tables.concat(activityExportTables_(r.detail, r.idx));
}

/** Build all tables for a kind; returns {tables, main} (main = table used for CSV). */
function buildExportTables_(ctx, kind, filters) {
  if (kind === 'projects') {
    if (typeof projectExportTables_ !== 'function') fail_(ERR.VALIDATION, 'Projects export is not available yet.');
    var out = projectExportTables_(ctx, filters);
    var tables = Array.isArray(out) ? out : (out && out.tables) || [];
    if (!tables.length) fail_(ERR.VALIDATION, 'Nothing to export.');
    return { tables: tables, main: (out && out.main) || tables[0].name };
  }
  if (kind === 'dashboard') {
    var r = computeDashboard_(ctx.ss, filters, null);
    return { tables: dashboardExportTables_(r), main: 'Activities' };
  }
  var f = validateActivityFilters_(filters);
  var idx = activityIndex_(ctx.ss);
  var rows = sortActivities_(filterActivities_(loadActivities_(ctx.ss).rows, f, idx), kind === 'calendar' ? 'date_asc' : f.sort, idx);
  return { tables: activityExportTables_(rows, idx), main: 'Activities' };
}

/** CSV text for one table: formula-safe fields, CRLF, UTF-8 BOM (Excel-friendly). */
function tableToCsv_(table) {
  var lines = [table.headers.map(csvField_).join(',')];
  table.rows.forEach(function (r) { lines.push(r.map(csvField_).join(',')); });
  return '﻿' + lines.join('\r\n') + '\r\n';
}

function safeTabName_(name, used) {
  var s = String(name || 'Sheet').replace(/[\[\]\*\?\/\\:]/g, ' ').replace(/^'+|'+$/g, '').trim().slice(0, 90) || 'Sheet';
  var base = s, n = 2;
  while (used[s.toLowerCase()]) s = base + ' ' + (n++);
  used[s.toLowerCase()] = true;
  return s;
}

/* ===================== Drive / Sheets writers ===================== */

function exportsFolderId_(ss) {
  var settings = readSettings_(ss);
  if (settings.exports_folder) {
    try {
      var meta = Drive.Files.get(settings.exports_folder, { fields: 'id,trashed' });
      if (meta && !meta.trashed) return settings.exports_folder;
    } catch (e) { /* recreate */ }
  }
  var root = userProps_().getProperty(USER_PROP.ROOT_FOLDER_ID);
  if (!root) fail_(ERR.STORAGE_ERROR, 'Your private WorkPlanner folder is missing. Reopen WorkPlanner to repair setup.');
  var id = driveCreate_('Exports', MIME_FOLDER, root);
  writeSettings_(ss, { exports_folder: id });
  return id;
}

function fileLink_(id, fallback) {
  try {
    var meta = Drive.Files.get(id, { fields: 'webViewLink' });
    if (meta && meta.webViewLink && /^https:\/\//.test(meta.webViewLink)) return meta.webViewLink;
  } catch (e) { /* fall back */ }
  return fallback;
}

/** Write every table to its own tab of a NEW spreadsheet (literal text). */
function writeTablesToSheet_(ssId, tables) {
  var book = SpreadsheetApp.openById(ssId);
  var original = book.getSheets();
  var used = {};
  tables.forEach(function (t) {
    var sh = book.insertSheet(safeTabName_(t.name, used));
    var values = [t.headers].concat(t.rows).map(function (r) {
      var line = [];
      for (var i = 0; i < t.headers.length; i++) line.push(toSheetValue_(r[i] === undefined ? '' : r[i]));
      return line;
    });
    sh.getRange(1, 1, values.length, t.headers.length).setValues(values);
    try { sh.setFrozenRows(1); } catch (e) { /* cosmetic */ }
  });
  // Remove the default empty tab of the brand-new file (it was created by this export).
  original.forEach(function (s) { try { if (s.getLastRow() === 0) book.deleteSheet(s); } catch (e) { /* keep */ } });
}

function trashOwnTemp_(id) {
  try {
    if (Drive.Files && typeof Drive.Files.update === 'function') Drive.Files.update({ trashed: true }, id);
  } catch (e) { /* best effort: a leftover temp sheet stays private in Exports */ }
}

function findExportFile_(requestId) {
  try {
    var res = Drive.Files.list({
      q: "appProperties has { key='lpExportRequestId' and value='" + requestId.replace(/'/g, '') + "' } and trashed = false",
      fields: 'files(id)', pageSize: 2
    });
    return res && res.files && res.files.length ? res.files[0].id : null;
  } catch (e) {
    return null;
  }
}

function startsWithPk_(bytes) {
  return !!bytes && bytes.length > 4 && bytes[0] === 80 && bytes[1] === 75 && bytes[2] === 3 && bytes[3] === 4;
}

function writeExport_(folder, name, format, built, requestId) {
  var mainTable = null;
  built.tables.forEach(function (t) { if (t.name === built.main) mainTable = t; });
  mainTable = mainTable || built.tables[0];
  var rows = mainTable.rows.length;
  var total = 0;
  built.tables.forEach(function (t) { total += t.rows.length; });
  if (total > EXPORT_MAX_ROWS) fail_(ERR.VALIDATION, 'This export is too large (' + total + ' rows). Narrow the filters and try again.');
  var props = { lpExportRequestId: requestId };
  var existing = format === 'sheets' ? null : findExportFile_(requestId);

  if (format === 'csv') {
    var fname = name + '.csv';
    var id = existing;
    if (!id) {
      var blob = Utilities.newBlob(tableToCsv_(mainTable), MIME_CSV, fname);
      var f = Drive.Files.create({ name: fname, mimeType: MIME_CSV, parents: [folder], appProperties: props }, blob);
      if (!f || !f.id) fail_(ERR.STORAGE_ERROR, 'Google Drive did not save the export.', true);
      id = f.id;
    }
    return { url: fileLink_(id, 'https://drive.google.com/file/d/' + id + '/view'), name: fname, format: 'csv', rows: rows };
  }

  if (format === 'sheets') {
    var sid = driveCreate_(name, MIME_SHEET, folder);
    writeTablesToSheet_(sid, built.tables);
    return { url: fileLink_(sid, 'https://docs.google.com/spreadsheets/d/' + sid + '/edit'), name: name, format: 'sheets', rows: rows };
  }

  // xlsx
  var xname = name + '.xlsx';
  if (existing) return { url: fileLink_(existing, 'https://drive.google.com/file/d/' + existing + '/view'), name: xname, format: 'xlsx', rows: rows };
  var tmp = driveCreate_(name + ' (temporary)', MIME_SHEET, folder);
  try {
    writeTablesToSheet_(tmp, built.tables);
    try { SpreadsheetApp.flush && SpreadsheetApp.flush(); } catch (e) { /* not needed in tests */ }
    var resp = UrlFetchApp.fetch('https://docs.google.com/spreadsheets/d/' + tmp + '/export?format=xlsx', {
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true
    });
    if (!resp || resp.getResponseCode() !== 200) fail_(ERR.STORAGE_ERROR, 'Google could not convert the export to Excel. Please retry.', true);
    var xblob = resp.getBlob();
    var bytes = xblob && xblob.getBytes ? xblob.getBytes() : null;
    if (!startsWithPk_(bytes)) fail_(ERR.STORAGE_ERROR, 'Google returned something that is not an Excel file. Please retry.', true);
    try { xblob.setName(xname); } catch (e) { /* optional */ }
    var xf = Drive.Files.create({ name: xname, mimeType: MIME_XLSX, parents: [folder], appProperties: props }, xblob);
    if (!xf || !xf.id) fail_(ERR.STORAGE_ERROR, 'Google Drive did not save the Excel file.', true);
    return { url: fileLink_(xf.id, 'https://drive.google.com/file/d/' + xf.id + '/view'), name: xname, format: 'xlsx', rows: rows };
  } finally {
    trashOwnTemp_(tmp); // only ever the temporary Sheet created above
  }
}

/* ===================== Operation ===================== */

function exportData_(ctx, kind, filters, format, requestId) {
  validRequestId_(requestId);
  oneOf_(kind, EXPORT_KINDS, 'Export type');
  oneOf_(format, EXPORT_FORMATS, 'Export format');
  if (filters !== undefined && filters !== null && !isPlainObject_(filters)) fail_(ERR.VALIDATION, 'Filters must be an object.');
  // Validate (and build) BEFORE taking the journal slot, so bad input never leaves a pending row.
  var built = buildExportTables_(ctx, kind, filters || {});
  var now = localNow_();
  var label = { activities: 'Activities', calendar: 'Calendar', dashboard: 'Dashboard', projects: 'Projects' }[kind];
  var name = 'WorkPlanner ' + label + ' export ' + now.date + ' ' + now.time.replace(':', '');
  return withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'exportData', { kind: kind, filters: filters || {}, format: format }, function () {
      var folder = exportsFolderId_(ctx.ss);
      var res = writeExport_(folder, name, format, built, requestId);
      auditLog_(ctx.ss, 'export', kind, 'export', null, { format: format, rows: res.rows }, requestId);
      return { entityId: kind + ':' + format, result: res };
    });
  });
}

/* ---------- Public endpoint ---------- */
function exportData(kind, filters, format, requestId) {
  return respond_(requestId, function () { return exportData_(requireWorkspace_(), kind, filters, format, requestId); });
}
