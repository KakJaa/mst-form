/**
 * NutriFollow (SYNTHETIC DEMO) — ClinicalAuth.gs
 * Identity + role allowlist, independent from the personal planner.
 * Google handles sign-in; this app never sees passwords or tokens.
 * Fails closed: missing/invalid CLINICAL_ROLES, unknown role, unknown user,
 * or execute-as-owner misconfiguration => denied.
 */

/** Pure: parse the CLINICAL_ROLES Script Property. Invalid JSON => empty map (deny everyone). */
function parseRoles_(raw) {
  var out = {};
  if (!raw || typeof raw !== 'string') return out;
  var obj;
  try { obj = JSON.parse(raw); } catch (e) { return {}; }
  if (!isPlainObject_(obj)) return {};
  Object.keys(obj).forEach(function (k) {
    var email = normalizeEmail_(k);
    var role = typeof obj[k] === 'string' ? obj[k].trim().toLowerCase() : '';
    if (looksLikeEmail_(email) && (role === ROLES.ADMIN || role === ROLES.CLINICIAN)) out[email] = role;
  });
  return out;
}

/** Pure: does role hold permission? Unknown permission or role => false. */
function roleAllows_(role, permission) {
  var allowed = PERMS[permission];
  return !!(allowed && role && allowed.indexOf(role) !== -1);
}

/** Resolve the signed-in accessing user (deployment must execute as USER_ACCESSING). */
function requireClinicalIdentity_() {
  var active = '';
  var effective = '';
  try {
    active = normalizeEmail_(Session.getActiveUser().getEmail());
    effective = normalizeEmail_(Session.getEffectiveUser().getEmail());
  } catch (e) {
    fail_(ERR.AUTH_REQUIRED, 'Please sign in with your authorized Google account.');
  }
  if (!active || !looksLikeEmail_(active)) fail_(ERR.AUTH_REQUIRED, 'Your Google account identity is unavailable. Sign in and authorize the app.');
  if (effective && effective !== active) fail_(ERR.ACCESS_DENIED, 'This deployment is not configured to run as the signed-in user.');
  return active;
}

/**
 * Authenticate + authorize one call. Every public endpoint calls this first.
 * @return {{email:string, role:string}}
 */
function requireClinicalRole_(permission) {
  var email = requireClinicalIdentity_();
  var roles = parseRoles_(PropertiesService.getScriptProperties().getProperty(CLIN_PROP.ROLES));
  var role = roles[email] || null;
  if (!role) fail_(ERR.ACCESS_DENIED, 'This Google account is not authorized for the NutriFollow demo.');
  if (!roleAllows_(role, permission)) fail_(ERR.ACCESS_DENIED, 'Your role does not allow this action.');
  return { email: email, role: role };
}
