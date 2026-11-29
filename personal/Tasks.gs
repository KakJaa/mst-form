/**
 * LifePlanner OS — Tasks.gs
 * Sprint 1: read-only planner summary from the real Tasks tab.
 * Task CRUD (saveTask, setTaskStatus, ...) is implemented in Sprint 2.
 */

var TASK_STATUSES = Object.freeze(['pending', 'in_progress', 'completed', 'skipped', 'cancelled']);
var ACTIVE_STATUSES = Object.freeze(['pending', 'in_progress']);

/** Date used for planning: start date for events, due date for tasks (Section B). */
function effectiveDate_(t) {
  if (t.item_type === 'event') return t.start_date || t.due_date || '';
  return t.due_date || t.start_date || '';
}

/** Derived overdue state — never persisted (Section E). Unscheduled items are never overdue. */
function isOverdue_(t, todayIso, nowHHmm) {
  if (ACTIVE_STATUSES.indexOf(t.status) === -1) return false;
  var d = t.item_type === 'event' ? (t.due_date || t.start_date) : (t.due_date || t.start_date);
  if (!d || !isIsoDate_(d)) return false;
  if (d < todayIso) return true;
  if (d > todayIso) return false;
  if (parseBool_(t.all_day)) return false;
  var dueTime = t.end_time || t.start_time;
  return !!(dueTime && isIsoTime_(dueTime) && dueTime < nowHHmm);
}

/**
 * Pure summary for the planner header cards.
 * @param {Object[]} tasks typed Task records
 * @param {string} todayIso local date YYYY-MM-DD
 * @param {string} nowHHmm local time HH:mm
 * @param {function(string):string} toLocalDate converts a UTC ISO timestamp to local YYYY-MM-DD
 */
function summarizeTasks_(tasks, todayIso, nowHHmm, toLocalDate) {
  var weekEnd = addDaysIso_(todayIso, 7);
  var s = { dueToday: 0, completedToday: 0, overdue: 0, upcoming7: 0, unscheduled: 0, total: 0 };
  tasks.forEach(function (t) {
    if (t.archived_at) return;
    if (t.item_type === 'goal') return; // goals live in Goals; never double-count
    if (TASK_STATUSES.indexOf(t.status) === -1) return;
    var actionable = t.status !== 'cancelled' && t.status !== 'skipped';
    if (!actionable) return;
    s.total += 1;
    var d = effectiveDate_(t);
    if (!d) {
      if (ACTIVE_STATUSES.indexOf(t.status) !== -1) s.unscheduled += 1;
    } else {
      if (d === todayIso) s.dueToday += 1;
      if (d > todayIso && d <= weekEnd && ACTIVE_STATUSES.indexOf(t.status) !== -1) s.upcoming7 += 1;
    }
    if (t.status === 'completed' && t.completed_at && toLocalDate(t.completed_at) === todayIso) s.completedToday += 1;
    if (isOverdue_(t, todayIso, nowHHmm)) s.overdue += 1;
  });
  return s;
}

function localDateOf_(isoTimestamp) {
  return Utilities.formatDate(new Date(isoTimestamp), APP.TIMEZONE, 'yyyy-MM-dd');
}

/** Today's schedule list (read-only, Sprint 1). Returns sanitized, minimal rows. */
function todaysItems_(tasks, todayIso) {
  return tasks.filter(function (t) {
    return !t.archived_at && t.item_type !== 'goal' && effectiveDate_(t) === todayIso &&
      t.status !== 'cancelled' && t.status !== 'skipped';
  }).sort(function (a, b) {
    var at = parseBool_(a.all_day) ? '' : (a.start_time || '99:99');
    var bt = parseBool_(b.all_day) ? '' : (b.start_time || '99:99');
    return at < bt ? -1 : at > bt ? 1 : 0;
  }).slice(0, 50).map(function (t) {
    return {
      id: t.task_id, title: t.title, itemType: t.item_type, status: t.status,
      allDay: parseBool_(t.all_day), startTime: t.start_time, endTime: t.end_time,
      venue: t.venue, categoryId: t.category_id, priority: t.priority
    };
  });
}
