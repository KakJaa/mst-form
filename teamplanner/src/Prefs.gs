/**
 * TeamPlanner OS 2027 — Prefs.gs
 * Individual presentation preferences (THM-1…3, TP_03 §6). Keyed by the SERVER-verified member_id:
 * the client never sends a member_id. Saving a theme never touches team data, never bumps the team
 * data_version and never writes the AuditLog. No browser storage is used.
 */

var DENSITIES = ['COMFORTABLE', 'COMPACT'];
var LANDINGS = ['DASHBOARD', 'MY_CHECKLIST', 'CALENDAR'];

function prefsRowFor_(ss, memberId) {
  return loadTab_(ss, 'UserPreferences').rows.filter(function (r) { return r.member_id === memberId; })[0] || null;
}

function prefsView_(row, settings) {
  var themeId = row && THEMES.some(function (t) { return t.id === row.theme_id; }) ? row.theme_id : null;
  return {
    themeId: themeId,
    effectiveThemeId: themeId || (settings && settings.default_theme) || DEFAULT_THEME,
    density: row && DENSITIES.indexOf(row.density) !== -1 ? row.density : 'COMFORTABLE',
    landing: row && LANDINGS.indexOf(row.landing) !== -1 ? row.landing : 'DASHBOARD',
    dashboardMyWork: row ? isTrue_(row.dashboard_my_work) : false,
    rowVersion: row ? Number(row.row_version || 0) : 0
  };
}

var OP_SAVE_PREFERENCES = {
  bumps: false,
  handler: function (ss, me, p) {
    requireCan_(me, ACTIONS.OWN_PREFS);
    var themeId = p.themeId === null || p.themeId === '' || p.themeId === undefined ? '' : String(p.themeId);
    if (themeId && !THEMES.some(function (t) { return t.id === themeId; })) fail_(ERR.VALIDATION, 'Unknown theme.', { fields: { themeId: 'Choose one of the five palettes.' } });
    if (p.density !== undefined && DENSITIES.indexOf(p.density) === -1) fail_(ERR.VALIDATION, 'Unknown density.');
    if (p.landing !== undefined && LANDINGS.indexOf(p.landing) === -1) fail_(ERR.VALIDATION, 'Unknown landing page.');
    var row = prefsRowFor_(ss, me.member_id);
    if (row) {
      checkVersion_(row, p.expectedVersion, function (r) { return prefsView_(r, settingsMap_(ss)); });
      row.theme_id = themeId;
      if (p.density !== undefined) row.density = p.density;
      if (p.landing !== undefined) row.landing = p.landing;
      if (p.dashboardMyWork !== undefined) row.dashboard_my_work = !!p.dashboardMyWork;
      row.updated_at = nowIso_();
      row.row_version = Number(row.row_version || 0) + 1;
      updateRow_(ss, 'UserPreferences', row);
    } else {
      if (Number(p.expectedVersion || 0) !== 0) checkVersion_({ row_version: 0 }, p.expectedVersion);
      row = { member_id: me.member_id, theme_id: themeId, density: p.density || 'COMFORTABLE', landing: p.landing || 'DASHBOARD',
        dashboard_my_work: !!p.dashboardMyWork, updated_at: nowIso_(), row_version: 1 };
      appendRows_(ss, 'UserPreferences', [row]);
    }
    console.log('prefs saved member=' + me.member_id);
    return { data: { prefs: prefsView_(row, settingsMap_(ss)) }, entityId: me.member_id };
  }
};
