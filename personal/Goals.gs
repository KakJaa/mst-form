/**
 * LifePlanner OS — Goals.gs (Sprint 3)
 * Goals tab is authoritative for goals (no duplicate task row). Tasks link by
 * parent_goal_id. Two progress modes kept distinct:
 *   manual: current_value / target_value (user-recorded numbers)
 *   tasks:  completed linked tasks / eligible linked tasks
 * Goals are never counted in task completion metrics.
 */

var GOAL_STATUSES = Object.freeze(['active', 'achieved', 'dropped']);
var GOAL_FIELDS = Object.freeze(['title', 'categoryId', 'targetDate', 'targetValue', 'currentValue', 'unit', 'progressMode', 'status', 'notes']);

function optionalNumber_(v, label) {
  if (v === undefined || v === null || v === '') return null;
  var n = typeof v === 'string' ? Number(v) : v;
  if (typeof n !== 'number' || !isFinite(n) || n < 0 || n > 1e12) fail_(ERR.VALIDATION, label + ' must be a positive number.');
  return Math.round(n * 100) / 100;
}

function validateGoalInput_(input, categoryIds) {
  var p = whitelist_(input, GOAL_FIELDS, 'Goal');
  var cat = p.categoryId ? String(p.categoryId) : '';
  if (cat && categoryIds.indexOf(cat) === -1) fail_(ERR.VALIDATION, 'Category is not valid.');
  var rec = {
    title: cleanText_(p.title, { label: 'Goal title', required: true, max: LIMITS.TITLE }),
    category_id: cat,
    target_date: optionalDate_(p.targetDate, 'Target date'),
    target_value: optionalNumber_(p.targetValue, 'Target value'),
    current_value: optionalNumber_(p.currentValue, 'Current value'),
    unit: cleanText_(p.unit === undefined ? '' : p.unit, { label: 'Unit', max: 30 }),
    progress_mode: oneOf_(p.progressMode === undefined ? 'tasks' : p.progressMode, ['tasks', 'manual'], 'Progress type'),
    status: oneOf_(p.status === undefined ? 'active' : p.status, GOAL_STATUSES, 'Goal status'),
    notes: cleanText_(p.notes === undefined ? '' : p.notes, { label: 'Notes', max: 5000, multiline: true })
  };
  if (rec.progress_mode === 'manual' && !rec.target_value) fail_(ERR.VALIDATION, 'Manual progress needs a target value (e.g. 12 books).');
  return rec;
}

/** Pure progress calculation. */
function goalProgress_(goal, tasks) {
  var linked = tasks.filter(function (t) {
    return t.parent_goal_id === goal.goal_id && !t.archived_at && t.status !== 'cancelled' && t.status !== 'skipped';
  });
  var done = linked.filter(function (t) { return t.status === 'completed'; }).length;
  var out = { linkedTasks: linked.length, completedTasks: done, percent: null, label: '' };
  if (goal.progress_mode === 'manual') {
    if (goal.target_value) {
      out.percent = Math.min(100, Math.round(((goal.current_value || 0) / goal.target_value) * 100));
      out.label = (goal.current_value || 0) + ' / ' + goal.target_value + (goal.unit ? ' ' + goal.unit : '');
    }
  } else if (linked.length) {
    out.percent = Math.round((done / linked.length) * 100);
    out.label = done + ' / ' + linked.length + ' linked tasks done';
  } else {
    out.label = 'No linked tasks yet';
  }
  return out;
}

function toClientGoal_(g, tasks) {
  return {
    id: g.goal_id, title: g.title, categoryId: g.category_id, targetDate: g.target_date, targetValue: g.target_value,
    currentValue: g.current_value, unit: g.unit, progressMode: g.progress_mode || 'tasks', status: g.status || 'active',
    notes: g.notes, archived: !!g.archived_at, version: g.version || 1, progress: goalProgress_(g, tasks)
  };
}

function loadGoals_(ss) {
  var table = openTable_(ss, 'Goals');
  return { table: table, rows: readAll_(table) };
}

function findGoal_(rows, id) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(id)) fail_(ERR.NOT_FOUND, 'Goal not found.');
  for (var i = 0; i < rows.length; i++) if (rows[i].goal_id === id) return rows[i];
  fail_(ERR.NOT_FOUND, 'Goal not found.');
}

function activeGoalIds_(ss) {
  return readAll_(openTable_(ss, 'Goals')).filter(function (g) { return !g.archived_at; }).map(function (g) { return g.goal_id; });
}

function listGoals_(ctx, query) {
  var q = whitelist_(query || {}, ['year', 'includeArchived'], 'Query');
  var tasks = loadTasks_(ctx.ss).rows;
  var rows = loadGoals_(ctx.ss).rows.filter(function (g) {
    if (!q.includeArchived && g.archived_at) return false;
    if (q.year && g.target_date && g.target_date.slice(0, 4) !== String(q.year)) return false;
    return true;
  }).sort(function (a, b) { return (a.target_date || '9999') < (b.target_date || '9999') ? -1 : 1; });
  return rows.map(function (g) { return toClientGoal_(g, tasks); });
}

function saveGoal_(ctx, input, requestId, goalId, expectedVersion) {
  var rec = validateGoalInput_(input, activeCategoryIds_(ctx.ss));
  var isNew = !goalId;
  var id = isNew ? newId_() : goalId;
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, isNew ? 'createGoal' : 'updateGoal', { id: goalId || null, rec: rec, v: expectedVersion || null }, function () {
      var data = loadGoals_(ctx.ss);
      var now = nowIso_();
      if (isNew) {
        appendRecords_(data.table, [Object.assign({ goal_id: id, created_at: now, updated_at: now, archived_at: '', version: 1 }, rec)]);
        logGoal_(ctx.ss, id, 'create', null, rec, requestId);
      } else {
        var row = findGoal_(data.rows, goalId);
        var expected = intInRange_(expectedVersion, 1, 1e9, 'Version');
        if ((row.version || 1) !== expected) fail_(ERR.CONFLICT, 'This goal was changed in another window. Reload it.');
        var d = diffFields_(row, rec);
        rec.updated_at = now;
        rec.version = (row.version || 1) + 1;
        updateRecordCells_(data.table, row._row, rec);
        logGoal_(ctx.ss, id, 'update', d.oldV, d.newV, requestId);
      }
      return { entityId: id, result: { goalId: id } };
    }, { entityId: id, recover: isNew ? function (gid) {
      return loadGoals_(ctx.ss).rows.some(function (g) { return g.goal_id === gid; }) ? { goalId: gid } : null;
    } : null });
  });
  return goalResult_(ctx, id);
}

function setGoalArchived_(ctx, goalId, archived, expectedVersion, requestId) {
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, archived ? 'archiveGoal' : 'restoreGoal', { id: goalId, v: expectedVersion }, function () {
      var data = loadGoals_(ctx.ss);
      var row = findGoal_(data.rows, goalId);
      if ((row.version || 1) !== intInRange_(expectedVersion, 1, 1e9, 'Version')) fail_(ERR.CONFLICT, 'This goal was changed in another window. Reload it.');
      updateRecordCells_(data.table, row._row, { archived_at: archived ? nowIso_() : '', updated_at: nowIso_(), version: (row.version || 1) + 1 });
      logGoal_(ctx.ss, goalId, archived ? 'archive' : 'restore', null, null, requestId);
      return { entityId: goalId, result: { goalId: goalId } };
    });
  });
  return goalResult_(ctx, goalId);
}

function goalResult_(ctx, goalId) {
  var tasks = loadTasks_(ctx.ss).rows;
  var rows = loadGoals_(ctx.ss).rows;
  var g = null;
  for (var i = 0; i < rows.length; i++) if (rows[i].goal_id === goalId) g = rows[i];
  return { goal: g ? toClientGoal_(g, tasks) : null, goals: listGoals_(ctx, {}) };
}

function logGoal_(ss, goalId, action, oldV, newV, requestId) {
  try {
    appendRecords_(openTable_(ss, 'ActivityLog'), [{
      log_id: newId_(), task_id: '', goal_id: goalId, action: 'goal:' + action, changed_at: nowIso_(),
      old_values_json: JSON.stringify(oldV || {}), new_values_json: JSON.stringify(newV || {}), request_id: requestId
    }]);
  } catch (e) { /* secondary write */ }
}
