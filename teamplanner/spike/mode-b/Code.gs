/**
 * TeamPlanner OS 2027 — Sprint 0 spike S0-3 (Mode B relay) + S0-4 (Drive under drive.file).
 *
 * THROWAWAY TEST KIT. One Apps Script project, two web-app deployments:
 *   FRONT  — Execute as: User accessing the web app · Access: Anyone with a Google account
 *            doGet() shows the test page; spike_* functions run AS THE VISITOR.
 *   WRITER — Execute as: Me (owner)                   · Access: Anyone with a Google account
 *            doPost() verifies the visitor's Google token, then appends a row AS THE OWNER.
 * Uses one throwaway test Sheet with synthetic text only. No real data, no sharing changes.
 * Script Properties (set by the owner): OWNER_EMAIL, ALLOWED_DOMAINS (e.g. gov.my),
 * TESTER_EMAILS (comma list of the 2–3 test accounts), TEST_SHEET_ID, WRITER_URL.
 */

var SPIKE_VERSION = 's0-3.1';

function doGet() {
  var t = HtmlService.createTemplateFromFile('Index');
  t.spikeVersion = SPIKE_VERSION;
  return t.evaluate().setTitle('TeamPlanner spike S0-3').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ---------------- FRONT (runs as the visitor) ---------------- */

/** Who does Google say I am, and is this deployment really running as me? */
function spike_whoami() {
  return spikeRespond_(function () {
    var active = normalizeEmail_(Session.getActiveUser().getEmail());
    var effective = normalizeEmail_(Session.getEffectiveUser().getEmail());
    return {
      activeUser: active,
      effectiveUser: effective,
      runsAsVisitor: !!active && active === effective,
      domainAllowed: emailDomainAllowed_(active, allowedDomains_()),
      onTesterList: testerEmails_().indexOf(active) !== -1
    };
  });
}

/** Read the test sheet with the visitor's own (Viewer) access. */
function spike_readSheet() {
  return spikeRespond_(function () {
    requireTester_(normalizeEmail_(Session.getActiveUser().getEmail()));
    var sh = testSheet_();
    var last = sh.getLastRow();
    var rows = last ? sh.getRange(Math.max(1, last - 4), 1, Math.min(5, last), 4).getValues() : [];
    return { rowCount: last, lastRows: rows };
  });
}

/** Prove the visitor CANNOT write directly (expected to fail for a Viewer). */
function spike_tryDirectWrite() {
  return spikeRespond_(function () {
    try {
      testSheet_().appendRow([new Date().toISOString(), 'direct-write-attempt', 'should fail for Viewer', '']);
      return { directWrite: 'SUCCEEDED (visitor has Editor access — Mode B expects Viewer)' };
    } catch (e) {
      return { directWrite: 'REFUSED as expected', reason: redact_(e) };
    }
  });
}

/** Relay a write to the WRITER deployment with the visitor's own Google token. */
function spike_writeViaWriter(text) {
  return spikeRespond_(function () {
    var me = normalizeEmail_(Session.getActiveUser().getEmail());
    requireTester_(me);
    var url = PropertiesService.getScriptProperties().getProperty('WRITER_URL');
    if (!url) throw new Error('WRITER_URL is not set in Script Properties.');
    var token = ScriptApp.getOAuthToken();
    var body = JSON.stringify({ op: 'append', text: cleanText_(text, 200), requestId: Utilities.getUuid(), userToken: token });
    var res = UrlFetchApp.fetch(url, {
      method: 'post', contentType: 'application/json', payload: body,
      headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true, followRedirects: true
    });
    var code = res.getResponseCode();
    var txt = res.getContentText();
    var parsed = null;
    try { parsed = JSON.parse(txt); } catch (e) { /* Google returned HTML (e.g. sign-in page) */ }
    return { httpStatus: code, writer: parsed, rawStart: parsed ? '' : String(txt).slice(0, 160) };
  });
}

/* ---------------- WRITER (runs as the owner) ---------------- */

function doPost(e) {
  var out;
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (req.op !== 'append') throw spikeError_('FORBIDDEN', 'Unknown operation.');
    var who = verifyUserToken_(req.userToken);                  // throws on any doubt
    if (!emailDomainAllowed_(who.email, allowedDomains_())) throw spikeError_('NOT_AUTHORISED', 'Domain not allowed.');
    requireTester_(who.email);
    var owner = normalizeEmail_(PropertiesService.getScriptProperties().getProperty('OWNER_EMAIL'));
    var runningAs = normalizeEmail_(Session.getEffectiveUser().getEmail());
    if (!owner || runningAs !== owner) throw spikeError_('FORBIDDEN', 'Writer is not running as the owner. Check the deployment "Execute as: Me".');
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) throw spikeError_('LOCK_TIMEOUT', 'Busy, try again.');
    try {
      testSheet_().appendRow([new Date().toISOString(), sheetSafe_(who.email), sheetSafe_(cleanText_(req.text, 200)), sheetSafe_(String(req.requestId || ''))]);
    } finally { lock.releaseLock(); }
    out = { ok: true, data: { verifiedEmail: who.email, wroteAs: runningAs, activeUserSeenByWriter: normalizeEmail_(Session.getActiveUser().getEmail()) } };
  } catch (err) {
    out = { ok: false, error: { code: err.code || 'INTERNAL', message: err.code ? err.message : 'Writer failed: ' + redact_(err) } };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * Verify a Google OAuth access token with Google's tokeninfo endpoint.
 * Accept only: unexpired, email_verified, and issued to THIS Apps Script project
 * (same OAuth client as the Writer's own token).
 */
function verifyUserToken_(token) {
  if (!token || typeof token !== 'string' || token.length > 4096) throw spikeError_('AUTH_REQUIRED', 'Missing token.');
  var info = tokenInfo_(token);
  if (!info) throw spikeError_('AUTH_REQUIRED', 'Token rejected by Google.');
  if (!(Number(info.expires_in) > 0)) throw spikeError_('AUTH_REQUIRED', 'Token expired.');
  if (String(info.email_verified) !== 'true') throw spikeError_('AUTH_REQUIRED', 'Email not verified.');
  var email = normalizeEmail_(info.email);
  if (!looksLikeEmail_(email)) throw spikeError_('AUTH_REQUIRED', 'Token has no email (userinfo.email scope missing).');
  var mine = ownClientId_();
  if (!mine || (info.azp || info.issued_to || info.aud) !== mine) throw spikeError_('AUTH_REQUIRED', 'Token was issued to a different app.');
  return { email: email };
}

function tokenInfo_(token) {
  var res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?access_token=' + encodeURIComponent(token), { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) return null;
  try { return JSON.parse(res.getContentText()); } catch (e) { return null; }
}

/** The OAuth client ID of this project, learned from the Writer's own token (cached 6 h). */
function ownClientId_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('own_client_id');
  if (hit) return hit;
  var info = tokenInfo_(ScriptApp.getOAuthToken());
  var id = info && (info.azp || info.issued_to || info.aud);
  if (id) cache.put('own_client_id', id, 21600);
  return id || '';
}

/* ---------------- S0-4: Drive advanced service under drive.file (owner, from the editor) ---------------- */

/** Run from the Apps Script editor as the owner. Creates a folder + a small text file. */
function spike_driveCheck() {
  var owner = normalizeEmail_(PropertiesService.getScriptProperties().getProperty('OWNER_EMAIL'));
  var me = normalizeEmail_(Session.getEffectiveUser().getEmail());
  if (!owner || me !== owner || normalizeEmail_(Session.getActiveUser().getEmail()) !== owner) throw new Error('Run spike_driveCheck from the editor as OWNER_EMAIL.');
  var folder = Drive.Files.create({ name: 'TeamPlanner_Spike_S0-4', mimeType: 'application/vnd.google-apps.folder' });
  var blob = Utilities.newBlob('TeamPlanner spike S0-4 synthetic test file', 'text/plain', 'spike.txt');
  var file = Drive.Files.create({ name: 'spike.txt', mimeType: 'text/plain', parents: [folder.id] }, blob);
  var check = Drive.Files.get(file.id, { fields: 'id,name,mimeType,trashed' });
  var result = { folderId: folder.id, fileId: file.id, readBack: check.name === 'spike.txt' };
  console.log(JSON.stringify(result));
  return result;
}

/* ---------------- helpers ---------------- */

function spikeRespond_(fn) {
  try { return { ok: true, data: fn() }; }
  catch (err) { return { ok: false, error: { code: err.code || 'INTERNAL', message: err.code ? err.message : redact_(err) } }; }
}
function spikeError_(code, message) { var e = new Error(message); e.code = code; return e; }
function allowedDomains_() { return parseDomainList_(PropertiesService.getScriptProperties().getProperty('ALLOWED_DOMAINS')); }
function testerEmails_() {
  return String(PropertiesService.getScriptProperties().getProperty('TESTER_EMAILS') || '').split(/[\s,;]+/)
    .map(normalizeEmail_).filter(looksLikeEmail_);
}
function requireTester_(email) {
  if (!email) throw spikeError_('AUTH_REQUIRED', 'Google did not reveal your email to this deployment.');
  if (testerEmails_().indexOf(email) === -1) throw spikeError_('NOT_AUTHORISED', 'This account is not on TESTER_EMAILS.');
}
function testSheet_() {
  var id = PropertiesService.getScriptProperties().getProperty('TEST_SHEET_ID');
  if (!id) throw new Error('TEST_SHEET_ID is not set.');
  return SpreadsheetApp.openById(id).getSheets()[0];
}
/** Short error text without tokens or long IDs. */
function redact_(e) {
  return String((e && e.message) || e).replace(/ya29\.[\w.-]+/g, '[token]').replace(/[A-Za-z0-9_-]{30,}/g, '[id]').slice(0, 200);
}
