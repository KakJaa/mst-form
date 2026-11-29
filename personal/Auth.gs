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
    allowed: parseAllowlist_(props.getProperty(SCRIPT_PROP.ALLOWED_EMAILS) || ''),
    domains: parseDomainList_(props.getProperty(SCRIPT_PROP.ALLOWED_DOMAINS) || '')
  };
}

/** Pure decision function (unit-tested). invite_only admits listed emails OR allowed domains. */
function isAllowed_(email, config) {
  var e = normalizeEmail_(email);
  if (!e || !looksLikeEmail_(e)) return false;
  if (config.mode === 'any_signed_in') return true;
  if (config.allowed.indexOf(e) !== -1) return true;
  return emailInDomains_(e, config.domains || []);
}

/** True if the email's domain equals an allowed domain or is a subdomain of it (gov.my admits hkl.gov.my, not evilgov.my). */
function emailInDomains_(email, domains) {
  var at = email.lastIndexOf('@');
  if (at < 1) return false;
  var d = email.slice(at + 1);
  for (var i = 0; i < domains.length; i++) {
    if (d === domains[i] || d.slice(-(domains[i].length + 1)) === '.' + domains[i]) return true;
  }
  return false;
}

function checkAllowlist_(email) {
  if (!isAllowed_(email, getAccessConfig_())) {
    fail_(ERR.ACCESS_DENIED, 'This Google account has not been invited to this LifePlanner app.');
  }
}
