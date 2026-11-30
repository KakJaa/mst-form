/**
 * TeamPlanner OS 2027 — Auth.gs
 * Identity (Front side) and roster authorization. Mode B (D-T01): the Front deployment executes as
 * the user, so Session.getActiveUser() is the signed-in person (proven across gov.my domains in
 * WorkPlanner). The Writer side receives a token-verified email instead (added after spike S0-3).
 * A gov.my email alone never authorizes: the person must be on the ACTIVE roster (C13).
 */

/** Front identity: the signed-in person, and the deployment must really run as them. */
function frontIdentity_() {
  var active = '';
  var effective = '';
  try {
    active = normalizeEmail_(Session.getActiveUser().getEmail());
    effective = normalizeEmail_(Session.getEffectiveUser().getEmail());
  } catch (e) {
    fail_(ERR.AUTH_REQUIRED, 'Please sign in with your Google account.');
  }
  if (!active || !looksLikeEmail_(active)) fail_(ERR.AUTH_REQUIRED, 'Google did not share your account identity with TeamPlanner. Please sign in and allow access.');
  if (effective && effective !== active) fail_(ERR.NOT_AUTHORISED, 'This TeamPlanner link is not set up to run as the signed-in person. Please tell the team leader.');
  return active;
}

function allowedDomainsFrom_(settings) {
  var raw = PropertiesService.getScriptProperties().getProperty(SCRIPT_PROP.ALLOWED_DOMAINS);
  if (raw) return parseDomainList_(raw);
  try { return parseDomainList_(JSON.parse(settings.allowed_domains || '[]').join(',')); } catch (e) { return []; }
}

/**
 * Resolves an email to an ACTIVE roster member. Fails closed:
 * AUTH_REQUIRED for a blank identity, NOT_AUTHORISED for wrong domain / not listed / inactive.
 */
function memberForEmail_(ss, email) {
  var e = normalizeEmail_(email);
  if (!e) fail_(ERR.AUTH_REQUIRED, 'Please sign in with your Google account.');
  if (!emailDomainAllowed_(e, allowedDomainsFrom_(settingsMap_(ss)))) {
    fail_(ERR.NOT_AUTHORISED, 'TeamPlanner is only for government (gov.my) Google accounts.', { registration: 'NOT_ELIGIBLE' });
  }
  var m = rosterRowForEmail_(ss, e);
  if (!m) fail_(ERR.NOT_AUTHORISED, 'You are not registered for TeamPlanner yet.', { registration: 'NONE', email: e });
  var status = String(m.status).toUpperCase().trim();
  if (status === 'PENDING') fail_(ERR.NOT_AUTHORISED, 'Your registration is waiting for the team leader\'s approval.', { registration: 'PENDING', email: e, displayName: m.display_name });
  if (status === 'REJECTED') fail_(ERR.NOT_AUTHORISED, 'Your registration was not approved. Please contact the team leader.', { registration: 'REJECTED' });
  if (status !== 'ACTIVE') fail_(ERR.NOT_AUTHORISED, 'Your TeamPlanner access has been deactivated.', { registration: 'INACTIVE' });
  if (ROLES.indexOf(String(m.role)) === -1) fail_(ERR.NOT_AUTHORISED, 'Your TeamPlanner role is not recognised.');
  return m;
}

function rosterRowForEmail_(ss, email) {
  return loadTab_(ss, 'TeamMembers').rows.filter(function (r) { return normalizeEmail_(r.email) === email && !r.deleted_at; })[0] || null;
}

/** Public, client-safe view of a member. Emails only for the owner (Admin). */
function memberView_(m, viewerIsAdmin) {
  var v = {
    memberId: m.member_id, displayName: m.display_name, shortName: m.short_name || initials_(m.display_name),
    role: m.role, unit: m.unit || '', status: m.status, avatarColor: m.avatar_color || AVATAR_COLORS[0], rowVersion: Number(m.row_version || 0)
  };
  if (viewerIsAdmin) v.email = m.email;
  return v;
}

function initials_(name) {
  return String(name || '?').trim().split(/\s+/).slice(0, 2).map(function (p) { return p.charAt(0).toUpperCase(); }).join('');
}
