/**
 * TeamPlanner OS 2027 — Code.gs
 * Web-app entry point (Front deployment, executes as the user — D-T01). One relay call fetches the boot data,
 * so the page paints in the person's own theme with no flash and no second round trip; otherwise the
 * Not Authorised page is shown. Never reveals team data to someone who is not an ACTIVE roster member.
 */

function doGet() {
  var env = frontCall_('BOOTSTRAP', {}, '');           // one relay call: identity + roster + theme + boot data
  var reg = !env.ok && env.error.details && env.error.details.registration;
  if (env.ok || reg === 'NONE' || reg === 'PENDING') {
    // Not yet registered / waiting for approval: the same page shows the registration screen (no team data is sent).
    if (!env.ok) return page_('Index', { appName: APP.NAME, appVersion: APP.VERSION, themeId: DEFAULT_THEME, bootJson: JSON.stringify(env) });
    return page_('Index', { appName: APP.NAME, appVersion: APP.VERSION, themeId: env.data.prefs.effectiveThemeId, bootJson: JSON.stringify(env) });
  }
  var shown = '';
  try { shown = normalizeEmail_(Session.getActiveUser().getEmail()); } catch (e) { shown = ''; }
  return page_('NotAuthorised', {
    appName: APP.NAME, themeId: DEFAULT_THEME,
    denialCode: env.error.code,
    denialMessage: env.error.message,
    signedInAs: shown || 'not available',
    adminContact: SETTINGS_DEFAULTS.admin_contact_text
  });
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
