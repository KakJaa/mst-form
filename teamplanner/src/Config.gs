/**
 * TeamPlanner OS 2027 — Config.gs
 * Constants shared by every server file.
 * Access mode B is the owner's decision (D-T01): Front executes as the user; every read and write is
 * relayed to the Writer deployment, which executes as the owner. The workbook is shared with nobody (D-T14).
 */
var APP = {
  NAME: 'TeamPlanner OS 2027',
  VERSION: '0.3.1',
  SCHEMA_VERSION: 1,
  TIMEZONE: 'Asia/Kuala_Lumpur',
  ACCESS_MODE: 'B'
};

/** Primary navigation, exact order (C1). The first three share one programme engine. */
var MODULES = [
  { code: 'QA', label: 'Quality Activities', programmes: true },
  { code: 'CR', label: 'Census & Returns', programmes: true },
  { code: 'QI', label: 'Quality Indicators', programmes: true },
  { code: 'MEETINGS', label: 'Meetings' },
  { code: 'SYSTEMS', label: 'Systems' },
  { code: 'DASHBOARD', label: 'Dashboard' },
  { code: 'CALENDAR', label: 'Calendar' }
];

/** Five selectable palettes (Theme Amendment v1.1). Colours live only in Tokens.html. */
var THEMES = [
  { id: 'A', name: 'Raspberry Executive' },
  { id: 'B', name: 'Midnight & Coral' },
  { id: 'C', name: 'Cherry & Champagne' },
  { id: 'D', name: 'Cobalt & Hot Pink' },
  { id: 'E', name: 'Espresso & Terracotta' }
];
var DEFAULT_THEME = 'C';

var TASK_STATUSES = ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'ON_HOLD', 'CANCELLED'];
var MEETING_STATUSES = ['PLANNED', 'COMPLETED', 'CANCELLED'];
var PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];
var ROLES = ['ADMIN', 'TEAM_LEADER', 'MEMBER', 'VIEWER'];
/** Roster status. PENDING = registered, waiting for the owner's approval (in the app or the master sheet). */
var MEMBER_STATUSES = ['PENDING', 'ACTIVE', 'INACTIVE', 'REJECTED'];
var MAX_PENDING_REGISTRATIONS = 200;

var DEFAULT_CATEGORIES = {
  TASK: ['Letter', 'Name List', 'Meeting', 'Workshop', 'Data'],
  MEETING: ['Technical', 'Bureau', 'BSKB', 'Others'],
  EVENT: ['Leave', 'Ad Hoc Meeting', 'Departmental Activity', 'Other']
};

/** Script Property keys (never sent by or to the client). */
var SCRIPT_PROP = {
  OWNER_EMAIL: 'OWNER_EMAIL',
  ACCESS_MODE: 'ACCESS_MODE',
  ALLOWED_DOMAINS: 'ALLOWED_DOMAINS',
  WRITER_URL: 'WRITER_URL',
  DB_ID: 'DB_ID',
  ATTACH_FOLDER_ID: 'ATTACH_FOLDER_ID',
  BACKUP_FOLDER_ID: 'BACKUP_FOLDER_ID',
  MAINTENANCE: 'MAINTENANCE'
};

var ERR = {
  AUTH_REQUIRED: 'AUTH_REQUIRED', NOT_AUTHORISED: 'NOT_AUTHORISED', FORBIDDEN: 'FORBIDDEN',
  VALIDATION: 'VALIDATION', NOT_FOUND: 'NOT_FOUND', CONFLICT: 'CONFLICT', DUPLICATE: 'DUPLICATE',
  LOCK_TIMEOUT: 'LOCK_TIMEOUT', QUOTA: 'QUOTA', TOO_LARGE: 'TOO_LARGE', UNSUPPORTED_TYPE: 'UNSUPPORTED_TYPE',
  INTERNAL: 'INTERNAL'
};
