/**
 * LifePlanner OS — Validation.gs
 * Pure, deterministic helpers (no Google services). Unit-tested locally.
 * All helpers end with "_" so google.script.run cannot call them.
 */

/** Application error carrying a contract error code. */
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

/**
 * Reject any key not on the allowlist. Prevents clients from smuggling
 * storage IDs, roles or other unexpected fields.
 */
function whitelist_(input, allowedKeys, label) {
  if (input === undefined || input === null) return {};
  if (!isPlainObject_(input)) fail_(ERR.VALIDATION, (label || 'Input') + ' must be an object.');
  var out = {};
  Object.keys(input).forEach(function (k) {
    if (allowedKeys.indexOf(k) === -1) {
      fail_(ERR.VALIDATION, 'Unexpected field: ' + String(k).slice(0, 40));
    }
    out[k] = input[k];
  });
  return out;
}

/** Trim, collapse internal whitespace, strip control characters, enforce length. */
function cleanText_(value, opts) {
  opts = opts || {};
  if (value === undefined || value === null) value = '';
  if (typeof value !== 'string') fail_(ERR.VALIDATION, (opts.label || 'Text') + ' must be text.');
  var s = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  s = opts.multiline ? s.replace(/\r\n?/g, '\n').trim() : s.replace(/\s+/g, ' ').trim();
  if (opts.required && !s) fail_(ERR.VALIDATION, (opts.label || 'Text') + ' is required.');
  if (opts.max && s.length > opts.max) {
    fail_(ERR.VALIDATION, (opts.label || 'Text') + ' must be at most ' + opts.max + ' characters.');
  }
  return s;
}

function oneOf_(value, allowed, label) {
  if (allowed.indexOf(value) === -1) fail_(ERR.VALIDATION, (label || 'Value') + ' is not valid.');
  return value;
}

function intInRange_(value, min, max, label) {
  var n = typeof value === 'string' && /^-?\d+$/.test(value.trim()) ? Number(value) : value;
  if (typeof n !== 'number' || !isFinite(n) || Math.floor(n) !== n || n < min || n > max) {
    fail_(ERR.VALIDATION, (label || 'Number') + ' must be a whole number from ' + min + ' to ' + max + '.');
  }
  return n;
}

/** Strict local calendar date YYYY-MM-DD (rejects 2027-02-30). */
function isIsoDate_(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  var y = +s.slice(0, 4), m = +s.slice(5, 7), d = +s.slice(8, 10);
  if (m < 1 || m > 12 || d < 1) return false;
  return d <= daysInMonth_(y, m);
}

function isIsoTime_(s) {
  return typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

function isLeapYear_(y) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

function daysInMonth_(y, m) {
  return [31, isLeapYear_(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
}

/** Add whole calendar days to an ISO date using calendar arithmetic (UTC-noon anchor, no DST drift). */
function addDaysIso_(iso, days) {
  if (!isIsoDate_(iso)) fail_(ERR.VALIDATION, 'Invalid date.');
  var d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), 12));
  d.setUTCDate(d.getUTCDate() + days);
  return d.getUTCFullYear() + '-' + pad2_(d.getUTCMonth() + 1) + '-' + pad2_(d.getUTCDate());
}

function pad2_(n) {
  return (n < 10 ? '0' : '') + n;
}

/** Request IDs come from the client (crypto.randomUUID) and are namespaced per user server-side. */
function validRequestId_(id) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(id)) {
    fail_(ERR.VALIDATION, 'A valid request ID is required.');
  }
  return id;
}

function normalizeEmail_(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

function looksLikeEmail_(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** Parse the admin-entered allowlist (comma, semicolon or newline separated). */
function parseAllowlist_(raw) {
  if (!raw || typeof raw !== 'string') return [];
  var seen = {};
  return raw.split(/[\s,;]+/).map(normalizeEmail_).filter(function (e) {
    if (!e || !looksLikeEmail_(e) || seen[e]) return false;
    seen[e] = true;
    return true;
  });
}

/** Parse admin-entered allowed domains ("gov.my, @hkl.gov.my"). Rejects bare TLDs like "my" or "com". */
function parseDomainList_(raw) {
  if (!raw || typeof raw !== 'string') return [];
  var seen = {};
  return raw.split(/[\s,;]+/).map(function (d) {
    return d.trim().toLowerCase().replace(/^@/, '').replace(/^\./, '');
  }).filter(function (d) {
    if (!d || seen[d] || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d)) return false;
    seen[d] = true;
    return true;
  });
}

/**
 * Tag normalization (R3), documented exactly:
 *  1. Unicode NFKC  2. trim  3. remove ONE leading '#'  4. collapse whitespace to single space
 *  5. lowercase (locale-independent toLowerCase).
 * Display spelling is preserved separately via displayTagName_.
 */
function normalizeTagName_(name) {
  if (typeof name !== 'string') return '';
  var s = name.normalize ? name.normalize('NFKC') : name;
  s = s.trim().replace(/^#/, '');
  s = s.replace(/\s+/g, ' ').trim();
  return s.toLowerCase();
}

function displayTagName_(name) {
  var s = typeof name === 'string' ? name : '';
  s = s.normalize ? s.normalize('NFKC') : s;
  s = s.trim().replace(/^#/, '').replace(/\s+/g, ' ').trim();
  if (!s) fail_(ERR.VALIDATION, 'Tag name is required.');
  if (s.length > LIMITS.TAG_NAME) fail_(ERR.VALIDATION, 'Tag name must be at most ' + LIMITS.TAG_NAME + ' characters.');
  return s;
}

/** Category names use the same case-insensitive uniqueness key as tags. */
function normalizeCategoryName_(name) {
  return normalizeTagName_(name);
}

function validHexColor_(c) {
  return typeof c === 'string' && /^#[0-9A-Fa-f]{6}$/.test(c);
}

/**
 * Make a value safe to write into a Sheet cell as a literal.
 * Strings that Sheets would interpret as a formula get a leading apostrophe
 * (Sheets stores the apostrophe as a text marker, not as content).
 */
function toSheetValue_(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  var s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) return "'" + s;
  return s;
}

/** Inverse of toSheetValue_ for adapters that return the apostrophe. */
function fromSheetValue_(v) {
  if (typeof v === 'string' && /^'[=+\-@\t\r]/.test(v)) return v.slice(1);
  return v;
}

/** CSV field escaping incl. formula-injection guard (used by exports in later sprints). */
function csvField_(v) {
  if (v === null || v === undefined) return '';
  var s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function parseBool_(v) {
  return v === true || v === 'TRUE' || v === 'true';
}

function parseJsonArray_(v) {
  if (!v) return [];
  try {
    var a = JSON.parse(v);
    return Array.isArray(a) ? a : [];
  } catch (e) {
    return [];
  }
}

/** Initials for the avatar placeholder; derived from display name only. */
function initialsFor_(displayName) {
  var parts = String(displayName || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  var a = parts[0].charAt(0);
  var b = parts.length > 1 ? parts[parts.length - 1].charAt(0) : '';
  return (a + b).toUpperCase();
}
