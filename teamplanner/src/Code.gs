/**
 * TeamPlanner OS 2027 — Code.gs
 * Web-app entry point (Front deployment, executes as the user — D-T01).
 * Paints the page in the person's own theme (no flash) or shows the Not Authorised page.
 * Never reveals team data to someone who is not an ACTIVE roster member.
 */

function doGet() {
  var vars = { appName: APP.NAME, appVersion: APP.VERSION, themeId: DEFAULT_THEME };
  try {
    var email = frontIdentity_();
    var ss = openDb_();
    var me = memberForEmail_(ss, email);
    var settings = settingsMap_(ss);
    vars.themeId = prefsView_(prefsRowFor_(ss, me.member_id), settings).effectiveThemeId;
    return page_('Index', vars);
  } catch (err) {
    var code = err && err.tpCode ? err.tpCode : ERR.INTERNAL;
    if (!err || !err.tpCode) console.error('doGet INTERNAL ' + String(err && err.message || err).split('\n')[0]);
    var shown = '';
    try { shown = normalizeEmail_(Session.getActiveUser().getEmail()); } catch (e) { shown = ''; }
    return page_('NotAuthorised', {
      appName: APP.NAME, themeId: DEFAULT_THEME,
      denialCode: code,
      denialMessage: err && err.tpCode ? err.message : 'TeamPlanner could not start. Please try again later.',
      signedInAs: shown || 'not available',
      adminContact: SETTINGS_DEFAULTS.admin_contact_text
    });
  }
}

function page_(file, vars) {
  var t = HtmlService.createTemplateFromFile(file);
  Object.keys(vars).forEach(function (k) { t[k] = vars[k]; });
  return t.evaluate().setTitle(vars.appName).addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
}

/** Template helper: inlines a partial (only names of files in this project). */
function include_(name) {
  if (!/^[A-Za-z]+$/.test(String(name))) throw new Error('bad include');
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}
