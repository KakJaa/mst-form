/**
 * NutriFollow (SYNTHETIC DEMO) — ClinicalValidation.gs
 * Pure, deterministic helpers (no Google services). Copied and adapted for this
 * separate project; nothing is imported from the personal planner.
 * All helpers end with "_" so google.script.run cannot call them.
 */

function AppError_(code, message, retryable) {
  this.name = 'AppError';
  this.code = code;
  this.message = message || code;
  this.retryable = !!retryable;
}
AppError_.prototype = Object.create(Error.prototype);
AppError_.prototype.constructor = AppError_;

function fail_(code, message, retryable) {
  throw new AppError_(code, message, retryable);
}

function isPlainObject_(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v) &&
    Object.prototype.toString.call(v) === '[object Object]';
}

/** Reject any key not on the allowlist (no smuggled IDs, roles or patient fields). */
function whitelist_(input, allowedKeys, label) {
  if (input === undefined || input === null) return {};
  if (!isPlainObject_(input)) fail_(ERR.VALIDATION, (label || 'Input') + ' must be an object.');
  var out = {};
  Object.keys(input).forEach(function (k) {
    if (allowedKeys.indexOf(k) === -1) fail_(ERR.VALIDATION, 'Unexpected field: ' + String(k).slice(0, 40));
    out[k] = input[k];
  });
  return out;
}

function cleanText_(value, opts) {
  opts = opts || {};
  if (value === undefined || value === null) value = '';
  if (typeof value !== 'string') fail_(ERR.VALIDATION, (opts.label || 'Text') + ' must be text.');
  var s = value.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
  if (opts.required && !s) fail_(ERR.VALIDATION, (opts.label || 'Text') + ' is required.');
  if (opts.max && s.length > opts.max) fail_(ERR.VALIDATION, (opts.label || 'Text') + ' must be at most ' + opts.max + ' characters.');
  return s;
}

function oneOf_(value, allowed, label) {
  if (allowed.indexOf(value) === -1) fail_(ERR.VALIDATION, (label || 'Value') + ' is not valid.');
  return value;
}

function validRequestId_(id) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(id)) fail_(ERR.VALIDATION, 'A valid request ID is required.');
  return id;
}

function validEntityId_(id, label) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(id)) fail_(ERR.VALIDATION, (label || 'ID') + ' is not valid.');
  return id;
}

function normalizeEmail_(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

function looksLikeEmail_(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** Literal cell text: strings Sheets would treat as formulas get a leading apostrophe. */
function toSheetValue_(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  var s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) return "'" + s;
  return s;
}

function fromSheetValue_(v) {
  if (typeof v === 'string' && /^'[=+\-@\t\r]/.test(v)) return v.slice(1);
  return v;
}

/* ---------------- Time (Asia/Kuala_Lumpur, fixed UTC+8) ---------------- */

/** Single clock source. Tests replace this function with a fixed clock. */
function clinicalNowMs_() {
  return Date.now();
}

function pad2_(n) { return (n < 10 ? '0' : '') + n; }

/**
 * Strict ISO-8601 timestamp WITH an explicit offset or Z, e.g. 2026-11-28T09:00:00+08:00.
 * Returns epoch ms or null (never guesses a missing time or timezone).
 */
function parseIsoTimestamp_(v) {
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v.getTime();
  if (typeof v !== 'string') return null;
  var s = v.trim();
  var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.exec(s);
  if (!m) return null;
  var y = +m[1], mo = +m[2], d = +m[3], h = +m[4], mi = +m[5], se = m[6] ? +m[6] : 0;
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || se > 59) return null;
  var ms = Date.UTC(y, mo - 1, d, h, mi, se);
  var chk = new Date(ms);
  if (chk.getUTCDate() !== d || chk.getUTCMonth() !== mo - 1) return null; // e.g. 30 Feb
  if (m[7] !== 'Z') {
    var sign = m[7].charAt(0) === '-' ? -1 : 1;
    var off = sign * (+m[7].slice(1, 3) * 60 + +m[7].slice(4, 6));
    ms -= off * 60000;
  }
  return ms;
}

/** Native <input type="datetime-local"> value "YYYY-MM-DDTHH:mm" interpreted as Asia/Kuala_Lumpur. */
function parseLocalDateTime_(v, label) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) {
    fail_(ERR.VALIDATION, (label || 'Date and time') + ' must be a valid date and time.');
  }
  var ms = parseIsoTimestamp_(v + ':00+08:00');
  if (ms === null) fail_(ERR.VALIDATION, (label || 'Date and time') + ' must be a valid date and time.');
  return ms;
}

function toIso_(ms) {
  return ms === null || ms === undefined || ms === '' ? '' : new Date(ms).toISOString();
}

/** Stored ISO (UTC) -> ms or null. */
function fromIso_(s) {
  return s ? parseIsoTimestamp_(String(s)) : null;
}

/** Local calendar date key "YYYY-MM-DD" in Asia/Kuala_Lumpur. */
function klDateKey_(ms) {
  var d = new Date(ms + CLIN.TZ_OFFSET_MINUTES * 60000);
  return d.getUTCFullYear() + '-' + pad2_(d.getUTCMonth() + 1) + '-' + pad2_(d.getUTCDate());
}

/** Epoch ms of local midnight (Asia/Kuala_Lumpur) for the day containing ms. */
function klMidnightMs_(ms) {
  var off = CLIN.TZ_OFFSET_MINUTES * 60000;
  var local = ms + off;
  return local - (((local % 86400000) + 86400000) % 86400000) - off;
}

function payloadDigest_(parts) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(parts), Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ((b < 0 ? b + 256 : b) + 0x100).toString(16).slice(1); }).join('');
}
