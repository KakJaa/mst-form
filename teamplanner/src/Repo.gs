/**
 * TeamPlanner OS 2027 — Repo.gs
 * Sheet I/O by header name with a per-request cache (WorkPlanner v2.1 rules):
 * each tab is read in ONE call and reused; an edit writes the whole row in one call;
 * the cache is cleared when the script lock is taken.
 */

var REQ_CACHE_ = { tabs: {} };

function clearRequestCache_() { REQ_CACHE_ = { tabs: {} }; }

function openDb_() {
  var id = PropertiesService.getScriptProperties().getProperty(SCRIPT_PROP.DB_ID);
  if (!id) fail_(ERR.INTERNAL, 'TeamPlanner has not been set up yet. The owner must run setup.');
  try { return SpreadsheetApp.openById(id); }
  catch (e) { fail_(ERR.NOT_AUTHORISED, 'You do not have access to the team workbook. Ask the team leader to share it with you as Viewer.'); }
}

/** Returns {name, header, rows:[obj with _row], byId:{}} for a tab. One read per tab per request. */
function loadTab_(ss, name) {
  var key = ss.getId() + '|' + name;
  if (REQ_CACHE_.tabs[key]) return REQ_CACHE_.tabs[key];
  var sh = ss.getSheetByName(name);
  if (!sh) fail_(ERR.INTERNAL, 'Workbook tab missing: ' + name + '. The owner should run setup again.');
  var values = sh.getDataRange().getValues();
  var header = (values[0] || []).map(String);
  var idCol = SCHEMA[name] ? SCHEMA[name][0] : header[0];
  var rows = [];
  var byId = {};
  for (var r = 1; r < values.length; r++) {
    var line = values[r];
    if (!line.some(function (v) { return v !== '' && v !== null; })) continue;
    var obj = { _row: r + 1 };
    for (var c = 0; c < header.length; c++) if (header[c]) obj[header[c]] = line[c] === undefined ? '' : line[c];
    rows.push(obj);
    if (obj[idCol] !== '') byId[obj[idCol]] = obj;
  }
  var tab = { name: name, sheet: sh, header: header, rows: rows, byId: byId, idCol: idCol };
  REQ_CACHE_.tabs[key] = tab;
  return tab;
}

function toRowValues_(tab, obj) {
  return tab.header.map(function (h) {
    var v = obj[h];
    if (v === undefined || v === null) return '';
    if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
    return sheetSafe_(v);
  });
}

/** Appends objects in one setValues call and updates the cache. */
function appendRows_(ss, name, objs) {
  if (!objs.length) return;
  var tab = loadTab_(ss, name);
  var start = tab.sheet.getLastRow() + 1;
  tab.sheet.getRange(start, 1, objs.length, tab.header.length).setValues(objs.map(function (o) { return toRowValues_(tab, o); }));
  objs.forEach(function (o, i) {
    var copy = {}; for (var k in o) copy[k] = o[k];
    copy._row = start + i;
    tab.rows.push(copy);
    if (copy[tab.idCol] !== undefined && copy[tab.idCol] !== '') tab.byId[copy[tab.idCol]] = copy;
  });
}

/** Writes the whole row of an existing object (must carry _row). */
function updateRow_(ss, name, obj) {
  var tab = loadTab_(ss, name);
  if (!obj._row) fail_(ERR.INTERNAL, 'updateRow_ needs a loaded row');
  tab.sheet.getRange(obj._row, 1, 1, tab.header.length).setValues([toRowValues_(tab, obj)]);
}

/** Booleans come back from Sheets as true/'TRUE'. */
function isTrue_(v) { return v === true || String(v).toUpperCase() === 'TRUE'; }

function nowIso_() { return new Date().toISOString(); }

function todayKl_() { return Utilities.formatDate(new Date(), APP.TIMEZONE, 'yyyy-MM-dd'); }

/** Settings tab as a key/value map. */
function settingsMap_(ss) {
  var out = {};
  loadTab_(ss, 'Settings').rows.forEach(function (r) { out[String(r.key)] = String(r.value); });
  return out;
}

function setSetting_(ss, key, value, actorId) {
  var tab = loadTab_(ss, 'Settings');
  var row = tab.rows.filter(function (r) { return String(r.key) === key; })[0];
  if (row) {
    row.value = String(value); row.updated_at = nowIso_(); row.updated_by = actorId || '';
    updateRow_(ss, 'Settings', row);
  } else {
    appendRows_(ss, 'Settings', [{ key: key, value: String(value), updated_at: nowIso_(), updated_by: actorId || '' }]);
  }
}

function dataVersion_(ss) { return Number(settingsMap_(ss).data_version || 0); }

function bumpDataVersion_(ss, actorId) { setSetting_(ss, 'data_version', dataVersion_(ss) + 1, actorId); }
