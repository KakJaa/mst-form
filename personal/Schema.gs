/**
 * WorkPlanner — Schema.gs
 * Workbook schema v1 (03_Database_Schema + R3 Tags upgrade + Operations journal).
 * Column type codes: s=text, n=number, b=boolean, j=JSON text, d=ISO date,
 * t=HH:mm, ts=UTC ISO timestamp. Non-number/non-boolean columns are formatted
 * as plain text so values stay literal.
 *
 * Migration rules: never clear rows, never reorder or delete columns, keep
 * unknown columns, append missing columns at the end, fail closed on
 * duplicate/blank header names in populated sheets.
 */

var SCHEMA = Object.freeze({
  Tasks: [
    ['task_id', 's'], ['series_id', 's'], ['original_slot_key', 's'], ['parent_goal_id', 's'],
    ['title', 's'], ['item_type', 's'], ['category_id', 's'], ['project', 's'], ['horizon', 's'],
    ['start_date', 'd'], ['due_date', 'd'], ['all_day', 'b'], ['start_time', 't'], ['end_time', 't'],
    ['venue', 's'], ['meeting_url', 's'], ['priority', 's'], ['status', 's'],
    ['estimated_minutes', 'n'], ['actual_minutes', 'n'], ['tag_ids_json', 'j'], ['notes', 's'],
    ['completion_notes', 's'], ['completed_at', 'ts'], ['reminder_offset_minutes', 'n'],
    ['created_at', 'ts'], ['updated_at', 'ts'], ['archived_at', 'ts'], ['version', 'n'],
    // schema v3 (My Tasks)
    ['description', 's'], ['due_time', 't'], ['project_id', 's'], ['project_task_id', 's'], ['activity_id', 's'],
    ['migrated_to', 's'], ['deleted_at', 'ts']
  ],
  Activities: [
    ['activity_id', 's'], ['title', 's'], ['category_id', 's'], ['tag_ids_json', 'j'], ['start_date', 'd'], ['end_date', 'd'],
    ['all_day', 'b'], ['start_time', 't'], ['end_time', 't'], ['venue', 's'], ['organizer', 's'], ['role', 's'],
    ['attendance_status', 's'], ['completion_status', 's'], ['notes', 's'], ['project_id', 's'], ['legacy_task_id', 's'],
    ['created_at', 'ts'], ['updated_at', 'ts'], ['archived_at', 'ts'], ['deleted_at', 'ts'], ['version', 'n']
  ],
  Projects: [
    ['project_id', 's'], ['name', 's'], ['description', 's'], ['category_id', 's'], ['tag_ids_json', 'j'], ['owner', 's'],
    ['start_date', 'd'], ['target_date', 'd'], ['actual_completion_date', 'd'], ['status', 's'], ['priority', 's'], ['notes', 's'],
    ['created_at', 'ts'], ['updated_at', 'ts'], ['archived_at', 'ts'], ['deleted_at', 'ts'], ['version', 'n']
  ],
  ProjectTasks: [
    ['project_task_id', 's'], ['project_id', 's'], ['title', 's'], ['description', 's'], ['assignee_contact_ids_json', 'j'],
    ['assigned_to_me', 'b'], ['start_date', 'd'], ['deadline', 'd'], ['actual_completion_date', 'd'], ['priority', 's'],
    ['status', 's'], ['progress', 'n'], ['is_milestone', 'b'], ['depends_on_json', 'j'], ['notes', 's'], ['tag_ids_json', 'j'],
    ['sort_order', 'n'], ['created_at', 'ts'], ['updated_at', 'ts'], ['archived_at', 'ts'], ['deleted_at', 'ts'], ['version', 'n']
  ],
  Contacts: [
    ['contact_id', 's'], ['name', 's'], ['email', 's'], ['normalized_email', 's'], ['organization', 's'], ['department', 's'],
    ['role', 's'], ['phone', 's'], ['notes', 's'], ['is_me', 'b'], ['created_at', 'ts'], ['updated_at', 'ts'], ['archived_at', 'ts'], ['version', 'n']
  ],
  ReferenceLinks: [
    ['reference_id', 's'], ['parent_type', 's'], ['parent_id', 's'], ['label', 's'], ['url', 's'], ['description', 's'],
    ['created_at', 'ts'], ['updated_at', 'ts'], ['archived_at', 'ts'], ['version', 'n']
  ],
  EmailLog: [
    ['email_log_id', 's'], ['project_id', 's'], ['project_task_id', 's'], ['purpose', 's'], ['to_json', 'j'], ['cc_json', 'j'],
    ['bcc_json', 'j'], ['subject', 's'], ['attachment_refs_json', 'j'], ['link_refs_json', 'j'], ['status', 's'], ['error', 's'],
    ['sent_at', 'ts'], ['request_id', 's']
  ],
  TimeLogs: [
    ['log_id', 's'], ['parent_type', 's'], ['parent_id', 's'], ['entry_type', 's'], ['date', 'd'], ['start_time', 's'], ['end_time', 's'],
    ['started_at', 'ts'], ['ended_at', 'ts'], ['seconds', 'n'], ['ended_by', 's'], ['note', 's'],
    ['created_at', 'ts'], ['updated_at', 'ts'], ['deleted_at', 'ts'], ['version', 'n']
  ],
  MigrationLog: [
    ['migration_id', 's'], ['step', 's'], ['record_id', 's'], ['from_module', 's'], ['to_module', 's'], ['detail_json', 'j'], ['at', 'ts']
  ],
  Tags: [
    ['tag_id', 's'], ['name', 's'], ['normalized_name', 's'], ['color', 's'], ['active', 'b'],
    ['created_at', 'ts'], ['updated_at', 'ts'],
    // R3 additions
    ['description', 's'], ['aliases_json', 'j'], ['archived_at', 'ts'], ['merged_into_tag_id', 's'], ['version', 'n']
  ],
  Documents: [
    ['document_id', 's'], ['drive_file_id', 's'], ['title', 's'], ['original_filename', 's'],
    ['mime_type', 's'], ['size_bytes', 'n'], ['document_type', 's'], ['document_date', 'd'],
    ['reference_no', 's'], ['sender', 's'], ['tag_ids_json', 'j'], ['notes', 's'],
    ['receipt_amount_minor', 'n'], ['receipt_currency', 's'], ['receipt_vendor', 's'],
    ['receipt_category', 's'], ['claim_status', 's'], ['upload_request_id', 's'], ['state', 's'],
    ['created_at', 'ts'], ['updated_at', 'ts'], ['archived_at', 'ts'], ['version', 'n'],
    // schema v2
    ['external_url', 's'],
    // schema v3
    ['description', 's']
  ],
  DocumentLinks: [
    ['link_id', 's'], ['document_id', 's'], ['entity_type', 's'], ['entity_id', 's'],
    ['created_at', 'ts'], ['archived_at', 'ts']
  ],
  Recurrence: [
    ['series_id', 's'], ['template_json', 'j'], ['frequency', 's'], ['interval', 'n'],
    ['weekdays_json', 'j'], ['month_day', 'n'], ['ordinal_weekday', 's'], ['year_month', 's'],
    ['start_date', 'd'], ['end_date', 'd'], ['max_count', 'n'], ['invalid_day_policy', 's'],
    ['active', 'b'], ['created_at', 'ts'], ['updated_at', 'ts'], ['version', 'n'],
    // schema v2
    ['generated_through', 'd'], ['title', 's']
  ],
  Categories: [
    ['category_id', 's'], ['name', 's'], ['icon', 's'], ['color', 's'], ['sort_order', 'n'], ['active', 'b'],
    // reliability additions (documented in docs/DECISIONS.md D-006)
    ['normalized_name', 's'], ['created_at', 'ts'], ['updated_at', 'ts'], ['version', 'n'],
    // schema v3
    ['merged_into_category_id', 's'], ['archived_at', 'ts']
  ],
  Goals: [
    ['goal_id', 's'], ['title', 's'], ['category_id', 's'], ['target_date', 'd'], ['target_value', 'n'],
    ['current_value', 'n'], ['unit', 's'], ['progress_mode', 's'], ['status', 's'], ['notes', 's'],
    ['created_at', 'ts'], ['updated_at', 'ts'], ['archived_at', 'ts'], ['version', 'n']
  ],
  ActivityLog: [
    ['log_id', 's'], ['task_id', 's'], ['goal_id', 's'], ['action', 's'], ['changed_at', 'ts'],
    ['old_values_json', 'j'], ['new_values_json', 'j'], ['request_id', 's'],
    // schema v3: generic audit trail for every module
    ['entity_type', 's'], ['entity_id', 's']
  ],
  Settings: [
    ['key', 's'], ['value', 's'], ['updated_at', 'ts']
  ],
  Reviews: [
    ['review_id', 's'], ['period_type', 's'], ['period_start', 'd'], ['period_end', 'd'],
    ['reflection', 's'], ['wins', 's'], ['next_priorities', 's'], ['created_at', 'ts'],
    // schema v2
    ['updated_at', 'ts'], ['version', 'n']
  ],
  Reminders: [
    ['reminder_id', 's'], ['task_id', 's'], ['scheduled_at', 'ts'], ['channel', 's'], ['state', 's'],
    ['sent_at', 'ts'], ['attempt_count', 'n'], ['last_error', 's']
  ],
  Operations: [
    ['request_id', 's'], ['operation', 's'], ['entity_id', 's'], ['payload_digest', 's'], ['state', 's'],
    ['result_json', 'j'], ['created_at', 'ts'], ['updated_at', 'ts'], ['error_code', 's'], ['version', 'n']
  ]
});

var SCHEMA_TAB_ORDER = Object.freeze([
  'Tasks', 'Activities', 'Projects', 'ProjectTasks', 'Contacts', 'Categories', 'Tags', 'Goals', 'Recurrence',
  'Documents', 'DocumentLinks', 'ReferenceLinks', 'EmailLog', 'TimeLogs', 'Reviews', 'Reminders', 'ActivityLog', 'MigrationLog',
  'Operations', 'Settings'
]);

function schemaHeaders_(tab) {
  return SCHEMA[tab].map(function (c) { return c[0]; });
}

function schemaTypes_(tab) {
  var m = {};
  SCHEMA[tab].forEach(function (c) { m[c[0]] = c[1]; });
  return m;
}

/**
 * Pure planner for one tab: given the current header row (or null if the tab
 * is missing) and whether data rows exist, decide what to do. Unit-tested.
 * @return {{action:string, headers:string[], missing:string[], error:string|null}}
 */
function planTabMigration_(tab, currentHeaders, hasData) {
  var required = schemaHeaders_(tab);
  if (currentHeaders === null) {
    return { action: 'create', headers: required.slice(), missing: required.slice(), error: null };
  }
  var trimmed = currentHeaders.map(function (h) { return String(h === null || h === undefined ? '' : h).trim(); });
  // Drop trailing blank header cells.
  while (trimmed.length && trimmed[trimmed.length - 1] === '') trimmed.pop();
  if (!trimmed.length) {
    if (hasData) return { action: 'error', headers: [], missing: required, error: 'Tab ' + tab + ' has data but no header row.' };
    return { action: 'write_headers', headers: required.slice(), missing: required.slice(), error: null };
  }
  var seen = {};
  for (var i = 0; i < trimmed.length; i++) {
    var h = trimmed[i];
    if (!h) return { action: 'error', headers: trimmed, missing: [], error: 'Tab ' + tab + ' has a blank header in column ' + (i + 1) + '.' };
    if (seen[h]) return { action: 'error', headers: trimmed, missing: [], error: 'Tab ' + tab + ' has duplicate header ' + h + '.' };
    seen[h] = true;
  }
  var missing = required.filter(function (h) { return !seen[h]; });
  return {
    action: missing.length ? 'append_columns' : 'ok',
    headers: trimmed.concat(missing),
    missing: missing,
    error: null
  };
}

/**
 * Ensure every schema tab exists with required headers. Idempotent and
 * additive only. Must be called while holding the user lock.
 * @return {{created:string[], columnsAdded:Object, removedBlankDefaultSheet:boolean}}
 */
function ensureSchema_(ss) {
  resetExecCache_(); // headers may change below
  var report = { created: [], columnsAdded: {}, removedBlankDefaultSheet: false };

  // Fail closed BEFORE touching anything if any existing tab is malformed.
  var plans = SCHEMA_TAB_ORDER.map(function (tab) {
    var sheet = ss.getSheetByName(tab);
    var headers = null;
    var hasData = false;
    if (sheet) {
      var lastCol = sheet.getLastColumn();
      var lastRow = sheet.getLastRow();
      headers = lastCol > 0 && lastRow > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0] : [];
      hasData = lastRow > 1;
    }
    var plan = planTabMigration_(tab, headers, hasData);
    if (plan.action === 'error') fail_(ERR.STORAGE_ERROR, 'Workspace schema problem: ' + plan.error);
    return { tab: tab, sheet: sheet, plan: plan };
  });

  plans.forEach(function (p) {
    var sheet = p.sheet;
    var plan = p.plan;
    if (plan.action === 'ok') return;
    if (plan.action === 'create') {
      sheet = ss.insertSheet(p.tab);
      report.created.push(p.tab);
    }
    if (plan.action === 'create' || plan.action === 'write_headers') {
      sheet.getRange(1, 1, 1, plan.headers.length).setValues([plan.headers]);
      sheet.setFrozenRows(1);
    } else if (plan.action === 'append_columns') {
      var start = plan.headers.length - plan.missing.length + 1;
      sheet.getRange(1, start, 1, plan.missing.length).setValues([plan.missing]);
      report.columnsAdded[p.tab] = plan.missing.slice();
    }
    applyColumnFormats_(sheet, p.tab, plan.headers, plan.action === 'append_columns' ? plan.missing : plan.headers);
  });

  // A brand-new spreadsheet has a blank "Sheet1"; remove it only if truly empty.
  var blank = ss.getSheetByName('Sheet1');
  if (blank && blank.getLastRow() === 0 && blank.getLastColumn() === 0 && ss.getSheets().length > 1) {
    ss.deleteSheet(blank);
    report.removedBlankDefaultSheet = true;
  }
  resetExecCache_();
  return report;
}

/** Plain-text format for text-like columns so dates/IDs/formula-looking text stay literal. */
function applyColumnFormats_(sheet, tab, headers, columnsToFormat) {
  var types = schemaTypes_(tab);
  columnsToFormat.forEach(function (name) {
    var t = types[name];
    if (!t || t === 'n' || t === 'b') return;
    var col = headers.indexOf(name) + 1;
    if (col > 0) sheet.getRange(1, col, sheet.getMaxRows(), 1).setNumberFormat('@');
  });
}
