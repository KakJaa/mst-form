/**
 * TeamPlanner OS 2027 — Validation.gs
 * Pure helpers (no Google calls) so they run unchanged in Node tests.
 */

function normalizeEmail_(email) {
  return String(email == null ? '' : email).trim().toLowerCase();
}

function looksLikeEmail_(email) {
  return /^[^@\s]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(email);
}

/** "gov.my, moh.gov.my" -> ['gov.my','moh.gov.my']; empty or junk -> [] (fail closed). */
function parseDomainList_(raw) {
  return String(raw || '').split(/[\s,;]+/).map(function (d) { return d.trim().toLowerCase().replace(/^@/, ''); })
    .filter(function (d) { return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d); });
}

/**
 * TRUE only when the email's domain is gov.my or a subdomain of it AND equals an allowed
 * domain or is a true subdomain of one. hkl.gov.my passes for 'gov.my'; evilgov.my and
 * gov.my.evil.com never pass. A passing domain is still NOT enough: the roster decides (C13).
 */
function emailDomainAllowed_(email, allowedDomains) {
  var e = normalizeEmail_(email);
  if (!looksLikeEmail_(e)) return false;
  var d = e.slice(e.lastIndexOf('@') + 1);
  if (!(d === 'gov.my' || /\.gov\.my$/.test(d))) return false;
  for (var i = 0; i < (allowedDomains || []).length; i++) {
    var a = allowedDomains[i];
    if (d === a || d.slice(-(a.length + 1)) === '.' + a) return true;
  }
  return false;
}

/** http/https only; no credentials in the URL; no secret-like query keys. */
function isSafeHttpUrl_(url) {
  var s = String(url || '').trim();
  var m = /^(https?):\/\/([^\/?#\s]+)([^\s]*)$/i.exec(s);
  if (!m) return false;
  if (m[2].indexOf('@') !== -1) return false;
  if (/[?&](pass|pwd|password|token|secret|apikey|api_key)=/i.test(m[3])) return false;
  return true;
}

/** Trim, drop control characters (keep newlines/tabs), cap length. */
function cleanText_(value, maxLen) {
  var s = String(value == null ? '' : value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  return maxLen && s.length > maxLen ? s.slice(0, maxLen) : s;
}

/** Formula-injection guard for any text written to Sheets. */
function sheetSafe_(value) {
  if (typeof value !== 'string') return value;
  return /^[=+\-@\t\r]/.test(value) ? "'" + value : value;
}
