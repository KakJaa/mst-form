/**
 * LifePlanner OS — Auth.gs
 * Identity + invite allowlist. Google handles sign-in; this app never sees
 * passwords or OAuth tokens. Fails closed whenever identity is unavailable.
 */

/**
 * Resolve the signed-in accessing user. Requires deployment
 * "Execute as: User accessing the web app". If the effective user differs
 * from the active user, the deployment is misconfigured (execute-as-owner)
 * and we refuse to serve personal data.
 */
function requireIdentity_() {
  var active = '';
  var effective = '';
  try {
    active = normalizeEmail_(Session.getActiveUser().getEmail());
    effective = normalizeEmail_(Session.getEffectiveUser().getEmail());
  } catch (e) {
    fail_(ERR.AUTH_REQUIRED, 'Please sign in with your Google account.');
  }
  if (!active || !looksLikeEmail_(active)) {
    fail_(ERR.AUTH_REQUIRED, 'Your Google account identity is unavailable. Sign in and authorize the app.');
  }
  if (effective && effective !== active) {
    // Never serve data when running as someone other than the visitor.
    fail_(ERR.ACCESS_DENIED, 'This deployment is not configured to run as the signed-in user.');
  }
  checkAllowlist_(active);
  return { email: active };
}

function getAccessConfig_() {
  var props = PropertiesService.getScriptProperties();
  var mode = props.getProperty(SCRIPT_PROP.ACCESS_MODE) || 'invite_only';
  if (ACCESS_MODES.indexOf(mode) === -1) mode = 'invite_only'; // unknown value => safest mode
  return {
    mode: mode,
    allowed: parseAllowlist_(props.getProperty(SCRIPT_PROP.ALLOWED_EMAILS) || '')
  };
}

/** Pure decision function (unit-tested). */
function isAllowed_(email, config) {
  if (!email) return false;
  if (config.mode === 'any_signed_in') return true;
  return config.allowed.indexOf(normalizeEmail_(email)) !== -1;
}

function checkAllowlist_(email) {
  if (!isAllowed_(email, getAccessConfig_())) {
    fail_(ERR.ACCESS_DENIED, 'This Google account has not been invited to this LifePlanner app.');
  }
}
