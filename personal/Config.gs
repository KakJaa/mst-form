/**
 * WorkPlanner — Config.gs
 * App-wide, NON-SECRET constants. Never put personal storage IDs here.
 * Per-user storage IDs live only in PropertiesService.getUserProperties().
 * Invite allowlist lives only in Script Properties (see README).
 */

var APP = Object.freeze({
  NAME: 'WorkPlanner',
  TAGLINE: 'Make time for what matters.',
  VERSION: '2.3.0',
  SCHEMA_VERSION: 3,
  TIMEZONE: 'Asia/Kuala_Lumpur',
  LOCALE: 'en-MY',
  WEEK_START: 'monday',
  DEFAULT_YEAR: 2027,
  MIN_YEAR: 2020,
  MAX_YEAR: 2100,
  LOCK_TIMEOUT_MS: 10000,
  WORKBOOK_NAME: 'WorkPlanner — Private Workspace',
  ROOT_FOLDER_NAME: 'WorkPlanner (private)',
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
/** Layout colour styles (same accent, different colouring of the page blocks). */
var STYLES = Object.freeze(['classic', 'blocks', 'bold']);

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
  // v2.0 official work categories (exact English names; seeded once, de-duplicated by name)
  { name: 'Meeting', icon: 'users', color: '#597DBA' },
  { name: 'Talk', icon: 'mic', color: '#9575CD' },
  { name: 'Briefing', icon: 'presentation', color: '#00897B' },
  { name: 'Ward Round', icon: 'stethoscope', color: '#E57373' },
  { name: 'Workshop', icon: 'book', color: '#D99342' },
  { name: 'Online CME', icon: 'monitor', color: '#5C6BC0' },
  { name: 'Online Class', icon: 'cap', color: '#26A69A' },
  { name: 'Conference', icon: 'building', color: '#8E548D' },
  { name: 'Food Tasting', icon: 'utensils', color: '#E58B49' },
  { name: 'Pantry Audit', icon: 'clipcheck', color: '#78909C' },
  { name: 'Enteral Nutrition Audit', icon: 'cliplist', color: '#558B2F' },
  { name: 'Hospital Coverage', icon: 'hospital', color: '#C75B7A' },
  { name: 'On Leave', icon: 'palm', color: '#90A4AE' },
  { name: 'Catering', icon: 'chef', color: '#A1887F' }
]);
/** v1 lifestyle defaults: archived on migration ONLY when unreferenced. */
var LEGACY_DEFAULT_CATEGORIES = Object.freeze(['Work', 'Personal', 'Family', 'Learning', 'Health & Fitness', 'Finance',
  'Spiritual', 'Creative Projects', 'Travel', 'Home']);
var CATEGORY_ICONS = Object.freeze(['users', 'mic', 'presentation', 'stethoscope', 'book', 'monitor', 'cap', 'building',
  'utensils', 'clipcheck', 'cliplist', 'hospital', 'palm', 'chef', 'briefcase', 'calendar', 'tag', 'target', 'plane',
  'wallet', 'sparkle', 'heart', 'home', 'user', 'clock', 'leaf']);

/** Optional starter tags (R3). Seeded once only when the user opts in. */
var STARTER_TAGS = Object.freeze([]); // v2.0: new users start with an empty tag library
