/**
 * TeamPlanner OS 2027 — Relay.gs
 * Mode B (D-T01), with the owner's 30 Nov 2026 decision that the team workbook is NOT shared with members:
 *   FRONT deployment  (Execute as: user accessing) — shows the app, knows who the person is, and forwards
 *                     EVERY read and write to the Writer with that person's own Google token.
 *   WRITER deployment (Execute as: me/owner)        — verifies the token with Google, checks the gov.my rule,
 *                     the ACTIVE roster and the permission rule, then reads/writes the workbook as the owner.
 * Members never need (and never get) access to the workbook. Everything fails closed.
 */

/** Front side: every api_* goes through here. Returns the standard envelope. */
function frontCall_(op, payload, requestId) {
  return respond_(requestId, function (meta) {
    frontIdentity_();                                    // must be a signed-in person, running as themselves
    var mode = PropertiesService.getScriptProperties().getProperty(SCRIPT_PROP.ACCESS_MODE);
    if (mode !== 'B') fail_(ERR.INTERNAL, 'TeamPlanner is not fully set up (ACCESS_MODE must be B). Please tell the team leader.');
    var env = relay_(op, payload || {}, requestId || '');
    if (env.meta && env.meta.dataVersion !== undefined) meta.dataVersion = env.meta.dataVersion;
    if (!env.ok) fail_(env.error.code, env.error.message, env.error.details);
    return env.data;
  });
}

function relay_(op, payload, requestId) {
  var url = PropertiesService.getScriptProperties().getProperty(SCRIPT_PROP.WRITER_URL);
  if (!url) fail_(ERR.INTERNAL, 'TeamPlanner is not fully set up (WRITER_URL is missing). Please tell the team leader.');
  var token = ScriptApp.getOAuthToken();
  var res;
  try {
    res = UrlFetchApp.fetch(url, {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true, followRedirects: true,
      headers: { Authorization: 'Bearer ' + token },
      payload: JSON.stringify({ op: op, payload: payload, requestId: requestId, userToken: token })
    });
  } catch (e) {
    fail_(ERR.INTERNAL, 'TeamPlanner could not reach its data service. Please try again.');
  }
  var code = res.getResponseCode();
  var env = null;
  try { env = JSON.parse(res.getContentText()); } catch (e) { env = null; }
  if (!env || typeof env.ok !== 'boolean') {
    fail_(ERR.INTERNAL, 'TeamPlanner could not reach its data service (HTTP ' + code + '). If this keeps happening, tell the team leader: "Writer returned ' + code + '".', { httpStatus: code });
  }
  return env;
}

/** Writer side (owner deployment). */
function doPost(e) {
  var req = null;
  try { req = JSON.parse((e && e.postData && e.postData.contents) || ''); } catch (err) { req = null; }
  var env;
  if (!req || typeof req !== 'object') {
    env = { ok: false, error: { code: ERR.VALIDATION, message: 'Bad request.', retryable: false }, meta: {} };
  } else {
    env = respond_(req.requestId || '', function (meta) {
      var who = verifyUserToken_(req.userToken);
      requireWriterIsOwner_();
      return executeOp_(who.email, String(req.op || ''), req.payload || {}, req.requestId || '', meta);
    });
  }
  return ContentService.createTextOutput(JSON.stringify(env)).setMimeType(ContentService.MimeType.JSON);
}

function requireWriterIsOwner_() {
  var owner = normalizeEmail_(PropertiesService.getScriptProperties().getProperty(SCRIPT_PROP.OWNER_EMAIL));
  var runningAs = normalizeEmail_(Session.getEffectiveUser().getEmail());
  if (!owner || runningAs !== owner) fail_(ERR.INTERNAL, 'The TeamPlanner data service is not running as the owner. The team leader must deploy the Writer with "Execute as: Me".');
}

/**
 * Verify a Google OAuth access token with Google's tokeninfo endpoint. Accept only an unexpired token with a
 * verified email that was issued to THIS Apps Script project (same OAuth client as the Writer's own token).
 */
function verifyUserToken_(token) {
  if (!token || typeof token !== 'string' || token.length > 4096) fail_(ERR.AUTH_REQUIRED, 'Please sign in again.');
  var info = tokenInfo_(token);
  if (!info) fail_(ERR.AUTH_REQUIRED, 'Your Google sign-in could not be verified. Please reload the page.');
  if (!(Number(info.expires_in) > 0)) fail_(ERR.AUTH_REQUIRED, 'Your Google sign-in has expired. Please reload the page.');
  if (String(info.email_verified) !== 'true') fail_(ERR.AUTH_REQUIRED, 'Your Google account email is not verified.');
  var email = normalizeEmail_(info.email);
  if (!looksLikeEmail_(email)) fail_(ERR.AUTH_REQUIRED, 'Google did not share your email with TeamPlanner. Please reload and allow access.');
  var mine = ownClientId_();
  if (!mine || (info.azp || info.issued_to || info.aud) !== mine) fail_(ERR.AUTH_REQUIRED, 'This sign-in was issued to a different app.');
  return { email: email };
}

function tokenInfo_(token) {
  var res;
  try { res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?access_token=' + encodeURIComponent(token), { muteHttpExceptions: true }); }
  catch (e) { fail_(ERR.INTERNAL, 'Could not contact Google to verify your sign-in. Please try again.'); }
  if (res.getResponseCode() !== 200) return null;
  try { return JSON.parse(res.getContentText()); } catch (e) { return null; }
}

/** OAuth client ID of this project, learned from the Writer's own token (cached 6 hours). */
function ownClientId_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('own_client_id');
  if (hit) return hit;
  var info = tokenInfo_(ScriptApp.getOAuthToken());
  var id = info && (info.azp || info.issued_to || info.aud);
  if (id) cache.put('own_client_id', id, 21600);
  return id || '';
}
