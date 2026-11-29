/**
 * LifePlanner OS — Config.gs
 * App-wide, NON-SECRET constants. Never put personal storage IDs here.
 * Per-user storage IDs live only in PropertiesService.getUserProperties().
 * Invite allowlist lives only in Script Properties (see README).
 */

var APP = Object.freeze({
  NAME: 'LifePlanner',
  TAGLINE: 'Make time for what matters.',
  VERSION: '0.2.0-sprint2',
  SCHEMA_VERSION: 1,
  TIMEZONE: 'Asia/Kuala_Lumpur',
  LOCALE: 'en-MY',
  WEEK_START: 'monday',
  DEFAULT_YEAR: 2027,
  MIN_YEAR: 2020,
  MAX_YEAR: 2100,
  LOCK_TIMEOUT_MS: 10000,
  WORKBOOK_NAME: 'LifePlanner OS — Private Workspace',
  ROOT_FOLDER_NAME: 'LifePlanner OS (private)',
  DOCUMENTS_FOLDER_NAME: 'Documents'
});

/** User Properties keys (per signed-in account, never shared). */
var USER_PROP = Object.freeze({
  SPREADSHEET_ID: 'LP_SPREADSHEET_ID',
  ROOT_FOLDER_ID: 'LP_ROOT_FOLDER_ID',
  DOCUMENTS_FOLDER_ID: 'LP_DOCUMENTS_FOLDER_ID',
  PROVISION_STATE: 'LP_PROVISION_STATE',
  PROVISION_CHECKPOINT: 'LP_PROVISION_CHECKPOINT'
});

/** Script Properties keys (admin-managed via Project Settings; never exposed to client). */
var SCRIPT_PROP = Object.freeze({
  ACCESS_MODE: 'ACCESS_MODE',       // 'invite_only' (default) | 'any_signed_in'
  ALLOWED_EMAILS: 'ALLOWED_EMAILS',  // comma/newline separated Google account emails
  ALLOWED_DOMAINS: 'ALLOWED_DOMAINS' // e.g. 'gov.my' admits moh.gov.my, hkl.gov.my, ... (domain or any subdomain)
});

var ACCESS_MODES = Object.freeze(['invite_only', 'any_signed_in']);

var PROVISION_STATES = Object.freeze({
  NONE: 'none',
  IN_PROGRESS: 'in_progress',
  READY: 'ready'
});

var THEMES = Object.freeze(['system', 'light', 'dark']);

/** Accent presets. Each must pass WCAG AA (4.5:1) against white text — enforced by tests. */
var ACCENTS = Object.freeze({
  forest: '#456B55',
  teal: '#2F6764',
  plum: '#6B5A7E',
  clay: '#8A5A44'
});

var LIMITS = Object.freeze({
  DISPLAY_NAME: 40,
  TITLE: 200,
  CATEGORY_NAME: 40,
  TAG_NAME: 60,
  REQUEST_ID: 64,
  PAGE_SIZE_DEFAULT: 30,
  PAGE_SIZE_MAX: 100
});

/** Error codes from the API contract (02_System_Architecture). */
var ERR = Object.freeze({
  AUTH_REQUIRED: 'AUTH_REQUIRED',
  ACCESS_DENIED: 'ACCESS_DENIED',
  VALIDATION: 'VALIDATION',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  BUSY: 'BUSY',
  QUOTA: 'QUOTA',
  STORAGE_ERROR: 'STORAGE_ERROR',
  PARTIAL_WRITE: 'PARTIAL_WRITE',
  STALE: 'STALE',
  NOT_PROVISIONED: 'NOT_PROVISIONED'
});

/** Default categories (Section B). Seeded once per workspace. */
var DEFAULT_CATEGORIES = Object.freeze([
  { name: 'Work', icon: 'briefcase', color: '#456B55' },
  { name: 'Personal', icon: 'user', color: '#7A8F6E' },
  { name: 'Family', icon: 'home', color: '#B07D62' },
  { name: 'Learning', icon: 'book', color: '#5B7896' },
  { name: 'Health & Fitness', icon: 'heart', color: '#A3586B' },
  { name: 'Finance', icon: 'wallet', color: '#8A7A3D' },
  { name: 'Spiritual', icon: 'sun', color: '#9A7AA8' },
  { name: 'Creative Projects', icon: 'sparkle', color: '#C0855A' },
  { name: 'Travel', icon: 'plane', color: '#3F7F86' },
  { name: 'Home', icon: 'home', color: '#6F6A5E' }
]);

/** Optional starter tags (R3). Seeded once only when the user opts in. */
var STARTER_TAGS = Object.freeze([
  'Meeting', 'Course', 'Audit', 'Research', 'Official Travel',
  'Receipt', 'Certificate', 'Claim Pending', 'Online', 'Personal Project'
]);
