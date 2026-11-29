/**
 * LifePlanner OS v2 — Calendar.gs (Module 5: Calendar)
 * READ-ONLY month view over Activities (shared cohort), plus optional overlays:
 * My Tasks due dates, project target dates and project-task milestones.
 * The Calendar never creates its own records.
 *
 * Grid policy (documented): weeks start on Monday; the grid is always 6 weeks
 * (42 days) and includes the leading/trailing days of the neighbouring months.
 * An activity is returned ONCE if its [start,end] overlaps the grid window
 * (activityInWindow_ policy); the client draws it on every spanned day.
 */

var CALENDAR_FILTER_KEYS = Object.freeze(['search', 'categories', 'tagIds', 'tagMode', 'attendance', 'completion', 'projectId',
  'hasAttachments', 'hasLinks']);
var CALENDAR_TOGGLES = Object.freeze(['taskDeadlines', 'projectDeadlines', 'milestones']);
var PROJECT_CLOSED_STATUSES = Object.freeze(['completed', 'cancelled', 'done', 'closed']);

/* ===================== Pure helpers ===================== */

/** ISO weekday with Monday = 0 … Sunday = 6. */
function mondayIndex_(iso) {
  var d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), 12));
  return (d.getUTCDay() + 6) % 7;
}

/** 6-week Monday-start grid for a month 'YYYY-MM'. */
function calendarGrid_(month) {
  if (typeof month !== 'string' || !/^\d{4}-\d{2}$/.test(month) || +month.slice(5) < 1 || +month.slice(5) > 12) {
    fail_(ERR.VALIDATION, 'Month must look like 2027-01.');
  }
  intInRange_(+month.slice(0, 4), 1990, 2100, 'Year');
  var first = month + '-01';
  var last = month + '-' + pad2_(daysInMonth_(+month.slice(0, 4), +month.slice(5, 7)));
  var from = addDaysIso_(first, -mondayIndex_(first));
  var to = addDaysIso_(from, 41);
  return { month: month, monthFrom: first, monthTo: last, from: from, to: to, weeks: 6 };
}

function validateCalendarToggles_(input) {
  var p = whitelist_(input || {}, CALENDAR_TOGGLES, 'Calendar options');
  var out = {};
  CALENDAR_TOGGLES.forEach(function (k) { out[k] = p[k] === true; });
  return out;
}

/** Validated cohort filters for the calendar (date window comes from the grid). */
function calendarFilters_(filters, grid) {
  var p = whitelist_(filters || {}, CALENDAR_FILTER_KEYS, 'Filters');
  var f = validateActivityFilters_(p);
  f.from = grid.from; f.to = grid.to; f.state = 'active'; f.sort = 'date_asc';
  return f;
}

function categoryLookup_(ss) {
  var map = {};
  listCategoriesAll_(ss, true).forEach(function (c) { map[c.category_id] = toClientCategory_(c); });
  return map;
}

/** Does an overlay item pass the generic filters that make sense for it? (pure) */
function overlayMatches_(item, f) {
  if (f.projectId && item.projectId !== f.projectId) return false;
  if (f.categories.length && f.categories.indexOf(item.categoryId || '') === -1) return false;
  if (f.tagIds.length) {
    var tags = item.tagIds || [];
    var ok = f.tagMode === 'all' ? f.tagIds.every(function (x) { return tags.indexOf(x) !== -1; }) : f.tagIds.some(function (x) { return tags.indexOf(x) !== -1; });
    if (!ok) return false;
  }
  if (f.search && (String(item.title || '') + ' ' + String(item.projectName || '')).toLowerCase().indexOf(f.search) === -1) return false;
  return true;
}

function safeRows_(ss, tab) {
  try { return readAll_(openTable_(ss, tab)); } catch (e) { return []; }
}

/* ===================== Operation ===================== */

function getCalendarMonth_(ctx, month, filters, toggles) {
  var grid = calendarGrid_(month);
  var f = calendarFilters_(filters, grid);
  var t = validateCalendarToggles_(toggles);
  var ss = ctx.ss;
  var idx = activityIndex_(ss);
  var cats = categoryLookup_(ss);
  var now = localNow_();
  var acts = sortActivities_(filterActivities_(loadActivities_(ss).rows, f, idx), 'date_asc', idx);
  var items = acts.map(function (a) {
    var c = toClientActivity_(a, idx);
    var cat = cats[c.categoryId];
    c.categoryName = cat ? cat.name : '';
    c.categoryIcon = cat ? cat.icon : 'tag';
    c.categoryColor = cat ? cat.color : '#78909C';
    c.spanEnd = a.end_date && a.end_date > a.start_date ? a.end_date : a.start_date;
    c.date = a.start_date;
    return c;
  });

  // Legend: categories present in the visible activities (one row per category).
  var legend = {}, legendOrder = [];
  items.forEach(function (c) {
    var key = c.categoryId || '';
    if (!legend[key]) {
      legend[key] = { categoryId: key, name: c.categoryName || 'No category', color: c.categoryColor, icon: c.categoryIcon, count: 0 };
      legendOrder.push(key);
    }
    legend[key].count += 1;
  });

  var overlays = [];
  var inGrid = function (d) { return !!d && isIsoDate_(d) && d >= grid.from && d <= grid.to; };
  var projects = (t.projectDeadlines || t.milestones || t.taskDeadlines) ? safeRows_(ss, 'Projects') : [];
  var projById = {};
  projects.forEach(function (p) { projById[p.project_id] = p; });

  if (t.taskDeadlines) {
    loadTasks_(ss).rows.forEach(function (row) {
      if (!isMyTaskRow_(row) || row.archived_at || !isActiveStatus_(row.status)) return;
      var due = row.due_date || row.start_date;
      if (!inGrid(due)) return;
      var cat = cats[row.category_id];
      overlays.push({
        kind: 'task_deadline', id: row.task_id, title: row.title, date: due, time: row.due_time || '', status: row.status,
        categoryId: row.category_id || '', categoryName: cat ? cat.name : '', categoryColor: cat ? cat.color : '', categoryIcon: cat ? cat.icon : '',
        tagIds: parseJsonArray_(row.tag_ids_json), projectId: row.project_id || '',
        projectName: row.project_id && projById[row.project_id] ? projById[row.project_id].name : '',
        overdue: isOverdue_(row, now.date, now.time)
      });
    });
  }
  if (t.projectDeadlines) {
    projects.forEach(function (p) {
      if (p.archived_at || p.deleted_at || PROJECT_CLOSED_STATUSES.indexOf(String(p.status || '').toLowerCase()) !== -1) return;
      if (!inGrid(p.target_date)) return;
      var cat = cats[p.category_id];
      overlays.push({
        kind: 'project_deadline', id: p.project_id, title: p.name, date: p.target_date, time: '', status: p.status || '',
        categoryId: p.category_id || '', categoryName: cat ? cat.name : '', categoryColor: cat ? cat.color : '', categoryIcon: cat ? cat.icon : '',
        tagIds: parseJsonArray_(p.tag_ids_json), projectId: p.project_id, projectName: p.name, overdue: p.target_date < now.date
      });
    });
  }
  if (t.milestones) {
    safeRows_(ss, 'ProjectTasks').forEach(function (pt) {
      if (!parseBool_(pt.is_milestone) || pt.archived_at || pt.deleted_at) return;
      var proj = projById[pt.project_id];
      if (!proj || proj.archived_at || proj.deleted_at) return;
      if (!inGrid(pt.deadline)) return;
      var cat = cats[proj.category_id];
      overlays.push({
        kind: 'milestone', id: pt.project_task_id, title: pt.title, date: pt.deadline, time: '', status: pt.status || '',
        categoryId: proj.category_id || '', categoryName: cat ? cat.name : '', categoryColor: cat ? cat.color : '', categoryIcon: cat ? cat.icon : '',
        tagIds: parseJsonArray_(pt.tag_ids_json), projectId: pt.project_id, projectName: proj.name,
        overdue: pt.deadline < now.date && String(pt.status || '') !== 'completed'
      });
    });
  }
  overlays = overlays.filter(function (o) { return overlayMatches_(o, f); })
    .sort(function (a, b) { return a.date !== b.date ? (a.date < b.date ? -1 : 1) : (a.title < b.title ? -1 : 1); });

  return {
    month: grid.month, gridFrom: grid.from, gridTo: grid.to, monthFrom: grid.monthFrom, monthTo: grid.monthTo, weeks: grid.weeks,
    today: now.date, toggles: t,
    items: items.concat(overlays),
    counts: { activities: items.length, taskDeadlines: overlays.filter(function (o) { return o.kind === 'task_deadline'; }).length,
      projectDeadlines: overlays.filter(function (o) { return o.kind === 'project_deadline'; }).length,
      milestones: overlays.filter(function (o) { return o.kind === 'milestone'; }).length },
    legend: legendOrder.map(function (k) { return legend[k]; })
  };
}

/* ---------- Public endpoint ---------- */
function getCalendarMonth(month, filters, toggles) {
  return respond_(null, function () { return getCalendarMonth_(requireWorkspace_(), month, filters, toggles); });
}
