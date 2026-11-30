/**
 * TeamPlanner OS 2027 — Schema.gs
 * Tab and column definitions (TP_03 v1.1). Code reads and writes BY HEADER NAME.
 * Migrations are additive only: missing tabs/columns are added; nothing is ever deleted or renamed.
 */

var AUDIT_COLS = ['created_at', 'created_by', 'updated_at', 'updated_by', 'row_version', 'archived_at', 'archived_by', 'deleted_at', 'deleted_by'];

var SCHEMA = {
  Settings: ['key', 'value', 'updated_at', 'updated_by'],
  TeamMembers: ['member_id', 'email', 'display_name', 'short_name', 'role', 'unit', 'status', 'avatar_color', 'deactivated_at', 'deactivated_by'].concat(AUDIT_COLS),
  UserPreferences: ['member_id', 'theme_id', 'density', 'landing', 'dashboard_my_work', 'updated_at', 'row_version'],
  Programmes: ['programme_id', 'module', 'title', 'description', 'pic_member_id', 'start_date', 'end_date', 'tag_ids_json', 'sort_key'].concat(AUDIT_COLS),
  Tasks: ['task_id', 'programme_id', 'module', 'title', 'category_id', 'description', 'assignee_member_id', 'start_date', 'deadline',
    'is_milestone', 'milestone_label', 'priority', 'tag_ids_json', 'status', 'status_note', 'status_updated_at', 'status_updated_by',
    'completed_on', 'completed_at', 'completed_by', 'assigned_at', 'sort_key'].concat(AUDIT_COLS),
  TaskHistory: ['history_id', 'task_id', 'event', 'old_status', 'new_status', 'old_assignee_id', 'new_assignee_id', 'handover_date',
    'old_deadline', 'new_deadline', 'old_start', 'new_start', 'note', 'actor_member_id', 'at', 'request_id'],
  Meetings: ['meeting_id', 'title', 'category_id', 'description', 'venue', 'meeting_date', 'start_time', 'end_time', 'is_online', 'online_url',
    'status', 'pic_member_id', 'tag_ids_json', 'completed_at', 'cancelled_at'].concat(AUDIT_COLS),
  MeetingActions: ['action_id', 'meeting_id', 'text', 'assignee_member_id', 'due_date', 'status', 'notes', 'completed_on', 'completed_at', 'completed_by', 'sort_key'].concat(AUDIT_COLS),
  Systems: ['system_id', 'name', 'url', 'description', 'pic_member_id', 'owner_unit', 'tag_ids_json', 'last_reviewed_on'].concat(AUDIT_COLS),
  ManualEvents: ['event_id', 'title', 'category_id', 'start_date', 'end_date', 'all_day', 'start_time', 'end_time', 'venue', 'description',
    'member_id', 'pic_member_id', 'tag_ids_json'].concat(AUDIT_COLS),
  Categories: ['category_id', 'scope', 'name', 'normalized_name', 'color', 'icon', 'is_default', 'merged_into_id', 'active'].concat(AUDIT_COLS),
  Tags: ['tag_id', 'name', 'normalized_name', 'color', 'aliases_json', 'merged_into_id', 'active'].concat(AUDIT_COLS),
  References: ['reference_id', 'parent_type', 'parent_id', 'label', 'url', 'sort_key'].concat(AUDIT_COLS),
  Attachments: ['attachment_id', 'parent_type', 'parent_id', 'drive_file_id', 'file_name', 'mime_type', 'size_bytes', 'description', 'purpose',
    'upload_request_id', 'state'].concat(AUDIT_COLS),
  AuditLog: ['log_id', 'at', 'actor_member_id', 'action', 'entity_type', 'entity_id', 'summary', 'changes_json', 'request_id'],
  Operations: ['request_id', 'op', 'actor_member_id', 'entity_id', 'status', 'result_json', 'at']
};

/** Settings seeded by setup() (TP_03 §2.1). Existing values are never overwritten. */
var SETTINGS_DEFAULTS = {
  schema_version: '1', app_name: 'TeamPlanner OS 2027', access_mode: 'B', allowed_domains: '["gov.my"]',
  timezone: 'Asia/Kuala_Lumpur', due_soon_days: '7', default_theme: 'C', members_can_create: 'TRUE',
  max_upload_mb: '10', trash_retention_days: '90', admin_contact_text: 'Please contact the team leader to request access.',
  registration_open: 'TRUE',
  data_version: '1'
};

/** Accessible avatar colours (white text ≥ 4.5:1), assigned round-robin to new members. */
var AVATAR_COLORS = ['#701D32', '#173C99', '#0E7490', '#15803D', '#9B4234', '#475569'];

/** Category colours for seeded defaults. Text is always dark ink or white on the darker shade. */
var CATEGORY_COLORS = ['#AF3048', '#173C99', '#0E7490', '#15803D', '#B45309', '#475569'];

/**
 * Adds missing tabs and columns. Returns a summary. Never deletes anything.
 * Must run inside the script lock.
 */
function ensureSchema_(ss) {
  var added = { tabs: [], columns: [] };
  Object.keys(SCHEMA).forEach(function (name) {
    var cols = SCHEMA[name];
    var sh = ss.getSheetByName(name);
    if (!sh) {
      sh = ss.insertSheet(name);
      sh.getRange(1, 1, 1, cols.length).setValues([cols]);
      sh.setFrozenRows(1);
      added.tabs.push(name);
      return;
    }
    var lastCol = sh.getLastColumn();
    var header = lastCol ? sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String) : [];
    var missing = cols.filter(function (c) { return header.indexOf(c) === -1; });
    if (missing.length) {
      sh.getRange(1, header.length + 1, 1, missing.length).setValues([missing]);
      missing.forEach(function (c) { added.columns.push(name + '.' + c); });
    }
  });
  return added;
}
