/**
 * LifePlanner OS v2 — Migration.gs  (schema v2 -> v3, Work Management Edition)
 * Step 1 (automatic, non-destructive): backup copy, add tabs/columns, seed the
 * 14 official categories, archive UNREFERENCED v1 lifestyle categories.
 * Step 2 (user-approved): classify each legacy Tasks row as My Task or Activity.
 * Activities are copied with the SAME id; the legacy row is kept and marked
 * migrated_to='activity'. Repeatable: already-migrated rows are skipped.
 */

/** Copy the workbook into Backups without taking the lock (caller holds it). */
function backupCopy_(ss, label) {
  var folder = backupsFolderId_(ss);
  var now = localNow_();
  var name = 'LifePlanner backup ' + now.date + ' ' + now.time.replace(':', '') + (label ? ' (' + label + ')' : '');
  var copy = Drive.Files.copy({ name: name, parents: [folder] }, userProps_().getProperty(USER_PROP.SPREADSHEET_ID));
  writeSettings_(ss, { last_backup_at: nowIso_() });
  return { id: copy.id, name: name };
}

/** Schema upgrade run on next use (called by migrateWorkspace_ under the user lock). */
function upgradeToV3_(ss, fromVersion) {
  var hasData = false;
  try { hasData = openTable_(ss, 'Tasks').sheet.getLastRow() > 1; } catch (e) { hasData = false; }
  if (fromVersion >= 1 && hasData) {
    var b = backupCopy_(ss, 'before v2.0 upgrade');
    migrationLog_(ss, 'backup', '', '', '', { name: b.name });
  }
  ensureSchema_(ss);
  var seeded = seedCategories_(ss);
  var archived = archiveUnusedLegacyCategories_(ss);
  migrationLog_(ss, 'schema_v3', '', '', '', { categories_seeded: seeded, legacy_categories_archived: archived });
}

/** Archive v1 lifestyle default categories that no record uses (reversible). */
function archiveUnusedLegacyCategories_(ss) {
  var usage = categoryUsage_(ss);
  var t = loadCategories_(ss);
  var n = 0;
  t.rows.forEach(function (c) {
    if (LEGACY_DEFAULT_CATEGORIES.indexOf(c.name) === -1 || !c.active || usage[c.category_id]) return;
    updateRecordCells_(t.table, c._row, { active: false, archived_at: nowIso_(), updated_at: nowIso_() });
    n += 1;
  });
  return n;
}

function migrationLog_(ss, step, recordId, fromModule, toModule, detail) {
  try {
    appendRecords_(openTable_(ss, 'MigrationLog'), [{ migration_id: newId_(), step: step, record_id: recordId, from_module: fromModule,
      to_module: toModule, detail_json: JSON.stringify(detail || {}), at: nowIso_() }]);
  } catch (e) { /* log is secondary */ }
}

/** Legacy rows that still need the user's classification. */
function legacyRowsForReview_(rows) {
  return rows.filter(function (t) {
    if (t.migrated_to || t.deleted_at || t.item_type === 'goal') return false;
    return t.item_type === 'event' || !!t.horizon; // v1 rows always carried a horizon
  });
}

function migrationStatus_(ss) {
  var rows = readAll_(openTable_(ss, 'Tasks'));
  var pending = legacyRowsForReview_(rows);
  return { pending: pending.length, events: pending.filter(function (t) { return t.item_type === 'event'; }).length };
}

function getMigrationReview_(ctx) {
  var rows = loadTasks_(ctx.ss).rows;
  var cats = {};
  listCategoriesAll_(ctx.ss, true).forEach(function (c) { cats[c.category_id] = c.name; });
  var counts = linkCounts_(ctx.ss);
  return legacyRowsForReview_(rows).map(function (t) {
    return {
      id: t.task_id, title: t.title, legacyType: t.item_type, proposed: t.item_type === 'event' ? 'activity' : 'task',
      date: t.start_date || t.due_date || '', endDate: t.due_date || '', venue: t.venue || '', category: cats[t.category_id] || '',
      status: t.status, attachments: counts['task:' + t.task_id] || 0, link: t.meeting_url ? 'yes' : '',
      tags: parseJsonArray_(t.tag_ids_json).length
    };
  });
}

/** Map v1 status/date to v2 activity statuses (never "not attended" automatically). */
function legacyActivityStatuses_(t, todayIso) {
  var completion = { pending: 'not_started', in_progress: 'in_progress', completed: 'completed', cancelled: 'cancelled', skipped: 'cancelled' }[t.status] || 'not_started';
  var end = t.due_date || t.start_date || '';
  var attendance = t.status === 'completed' ? 'attended' : (t.status === 'cancelled' || t.status === 'skipped') ? 'cancelled' : 'scheduled';
  if (!end || end >= todayIso) attendance = (t.status === 'cancelled' || t.status === 'skipped') ? 'cancelled' : (t.status === 'completed' ? 'attended' : 'scheduled');
  return { attendance: attendance, completion: completion };
}

/**
 * Apply the user's decisions: [{id, module: 'task'|'activity'}]. Backup first.
 * Idempotent per record. Returns counts + refreshed status.
 */
function applyMigration_(ctx, decisions, requestId) {
  if (!Array.isArray(decisions) || !decisions.length || decisions.length > 500) fail_(ERR.VALIDATION, 'Nothing to migrate.');
  decisions.forEach(function (d) { whitelist_(d, ['id', 'module'], 'Decision'); oneOf_(d.module, ['task', 'activity'], 'Module'); });
  var ref = withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'applyMigration', { d: decisions }, function () {
      backupCopy_(ctx.ss, 'before record migration');
      var today = localNow_().date;
      var data = loadTasks_(ctx.ss);
      var actTable = openTable_(ctx.ss, 'Activities');
      var haveAct = {};
      readAll_(actTable).forEach(function (a) { haveAct[a.activity_id] = true; });
      var links = loadLinks_(ctx.ss);
      var counts = { activities: 0, tasks: 0, skipped: 0 };
      var now = nowIso_();
      decisions.forEach(function (d) {
        var row = null;
        for (var i = 0; i < data.rows.length; i++) if (data.rows[i].task_id === d.id) { row = data.rows[i]; break; }
        if (!row || row.migrated_to) { counts.skipped += 1; return; }
        var refs = row.meeting_url && /^https?:\/\//i.test(row.meeting_url) ? [{ label: 'Link', url: row.meeting_url, description: 'Migrated from v1' }] : [];
        if (d.module === 'activity') {
          if (!haveAct[row.task_id]) {
            var st = legacyActivityStatuses_(row, today);
            appendRecords_(actTable, [{
              activity_id: row.task_id, title: row.title, category_id: row.category_id || '', tag_ids_json: row.tag_ids_json || '[]',
              start_date: row.start_date || row.due_date || today, end_date: row.due_date || row.start_date || today,
              all_day: parseBool_(row.all_day) || (!row.start_time && !row.end_time), start_time: row.start_time || '', end_time: row.end_time || '',
              venue: row.venue || '', organizer: '', role: '', attendance_status: st.attendance, completion_status: st.completion,
              notes: [row.notes, row.completion_notes].filter(Boolean).join('\n'), project_id: '', legacy_task_id: row.task_id,
              created_at: row.created_at || now, updated_at: now, archived_at: row.archived_at || '', deleted_at: '', version: 1
            }]);
            haveAct[row.task_id] = true;
          }
          addRefsInternal_(ctx.ss, 'activity', row.task_id, refs);
          links.rows.forEach(function (l) {
            if (!l.archived_at && l.entity_type === 'task' && l.entity_id === row.task_id) addLinkRow_(ctx.ss, l.document_id, 'activity', row.task_id);
          });
          updateRecordCells_(data.table, row._row, { migrated_to: 'activity', updated_at: now });
          migrationLog_(ctx.ss, 'record', row.task_id, 'v1:' + row.item_type, 'activity', { title: row.title });
          counts.activities += 1;
        } else {
          addRefsInternal_(ctx.ss, 'task', row.task_id, refs);
          var ch = { migrated_to: 'task', item_type: 'task', updated_at: now };
          if (!row.due_date && row.start_date) ch.due_date = row.start_date;
          updateRecordCells_(data.table, row._row, ch);
          migrationLog_(ctx.ss, 'record', row.task_id, 'v1:' + row.item_type, 'task', { title: row.title });
          counts.tasks += 1;
        }
      });
      return { entityId: 'migration', result: counts };
    });
  });
  return { counts: ref, status: migrationStatus_(ctx.ss), review: getMigrationReview_(ctx) };
}

/* ---------- Public endpoints ---------- */
function getMigrationReview() { return respond_(null, function () { var ctx = requireWorkspace_(); return { items: getMigrationReview_(ctx), status: migrationStatus_(ctx.ss) }; }); }
function applyMigration(decisions, requestId) { return respond_(requestId, function () { return applyMigration_(requireWorkspace_(), decisions, requestId); }); }
