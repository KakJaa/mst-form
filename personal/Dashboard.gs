/**
 * LifePlanner OS v2 — Dashboard.gs (Module 6: activity-based Dashboard)
 * KPIs and charts are computed ONLY from Activities, through the shared cohort
 * (validateActivityFilters_ / filterActivities_), so Dashboard, Activities,
 * Calendar and Export always agree.
 *
 * Counting policy (documented, also returned as `policy`):
 *  - Every count is over UNIQUE activity ids. A multi-day activity is counted
 *    once (it matches a window when its [start,end] overlaps it).
 *  - Attendance and completion are separate stored fields. Nothing is derived:
 *    "On Leave" (attendance not_applicable) is never "not attended", and a
 *    future "scheduled" activity is never counted as missed.
 *  - byMonth buckets by START month. Tag counts OVERLAP (an activity with
 *    several tags counts once in each tag).
 *  - Hours by category = end − start for timed, same-day activities only;
 *    all-day, untimed and multi-day activities are counted in untimedCount.
 *  - Default window: the current year (Asia/Kuala_Lumpur), unless a date,
 *    from/to, month or year is given; year 'all' removes the default.
 */

var DASHBOARD_KPIS = Object.freeze(['total', 'attended', 'not_attended', 'scheduled', 'cancelled', 'not_applicable_attendance',
  'completed', 'incomplete', 'not_started', 'in_progress', 'completion_cancelled', 'not_applicable_completion', 'needs_update']);
var DASHBOARD_DRILL_KEYS = Object.freeze(['kpi', 'categoryId', 'tagId', 'startMonth', 'startYear', 'attendance', 'completion', 'page', 'pageSize']);
var NO_CATEGORY = '__none__';
var STATUS_LABELS = Object.freeze({
  scheduled: 'Scheduled', attended: 'Attended', not_attended: 'Not attended', cancelled: 'Cancelled', not_applicable: 'Not applicable',
  not_started: 'Not started', in_progress: 'In progress', completed: 'Completed'
});

/* ===================== Pure helpers ===================== */

/** Dashboard filters: the shared cohort, plus the default-year rule and year 'all'. */
function dashboardFilters_(input, todayIso) {
  var p = {};
  if (input !== undefined && input !== null) {
    if (!isPlainObject_(input)) fail_(ERR.VALIDATION, 'Filters must be an object.');
    Object.keys(input).forEach(function (k) { p[k] = input[k]; });
  }
  var allYears = p.year === 'all';
  if (allYears) delete p.year;
  var hasWindow = ['date', 'from', 'to', 'month', 'year'].some(function (k) { return p[k] !== undefined && p[k] !== null && p[k] !== ''; });
  if (!hasWindow && !allYears) p.year = todayIso.slice(0, 4);
  var f = validateActivityFilters_(p);
  f.allYears = allYears;
  return f;
}

function validateDrill_(input) {
  var p = whitelist_(input || {}, DASHBOARD_DRILL_KEYS, 'Drill-down');
  var d = {
    kpi: p.kpi === undefined || p.kpi === '' ? '' : oneOf_(p.kpi, DASHBOARD_KPIS, 'KPI'),
    categoryId: p.categoryId === undefined ? null : String(p.categoryId),
    tagId: p.tagId === undefined || p.tagId === '' ? '' : String(p.tagId),
    startMonth: '', startYear: '',
    attendance: p.attendance === undefined || p.attendance === '' ? '' : oneOf_(p.attendance, ATTENDANCE, 'Attendance'),
    completion: p.completion === undefined || p.completion === '' ? '' : oneOf_(p.completion, COMPLETION, 'Completion'),
    page: p.page === undefined ? 1 : intInRange_(p.page, 1, 100000, 'Page'),
    pageSize: p.pageSize === undefined ? 25 : intInRange_(p.pageSize, 1, 500, 'Page size')
  };
  if (p.startMonth !== undefined && p.startMonth !== '') {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(p.startMonth))) fail_(ERR.VALIDATION, 'Month must look like 2027-01.');
    d.startMonth = String(p.startMonth);
  }
  if (p.startYear !== undefined && p.startYear !== '') d.startYear = String(intInRange_(p.startYear, 1990, 2100, 'Year'));
  return d;
}

/** KPI membership test (pure). */
function kpiMatches_(kpi, a, todayIso) {
  var at = a.attendance_status || 'scheduled', co = a.completion_status || 'not_started';
  switch (kpi) {
    case 'total': return true;
    case 'attended': return at === 'attended';
    case 'not_attended': return at === 'not_attended';
    case 'scheduled': return at === 'scheduled';
    case 'cancelled': return at === 'cancelled';
    case 'not_applicable_attendance': return at === 'not_applicable';
    case 'completed': return co === 'completed';
    case 'incomplete': return co === 'not_started' || co === 'in_progress';
    case 'not_started': return co === 'not_started';
    case 'in_progress': return co === 'in_progress';
    case 'completion_cancelled': return co === 'cancelled';
    case 'not_applicable_completion': return co === 'not_applicable';
    // Informational only (never "missed"): still scheduled although it has ended.
    case 'needs_update': return at === 'scheduled' && (a.end_date || a.start_date) < todayIso;
  }
  return false;
}

/** Minutes for a timed same-day activity, else null. */
function timedMinutes_(a) {
  if (parseBool_(a.all_day) || !isIsoTime_(a.start_time) || !isIsoTime_(a.end_time)) return null;
  if (a.end_date && a.end_date !== a.start_date) return null;
  var m = (+a.end_time.slice(0, 2) * 60 + +a.end_time.slice(3)) - (+a.start_time.slice(0, 2) * 60 + +a.start_time.slice(3));
  return m > 0 ? m : null;
}

function uniqueList_(arr) {
  var seen = {}, out = [];
  arr.forEach(function (x) { if (!seen[x]) { seen[x] = true; out.push(x); } });
  return out;
}

function pct_(n, total) {
  return total ? Math.round((n / total) * 1000) / 10 : 0;
}

function monthsBetween_(from, to) {
  var out = [];
  var y = +from.slice(0, 4), m = +from.slice(5, 7);
  var ty = +to.slice(0, 4), tm = +to.slice(5, 7);
  while ((y < ty || (y === ty && m <= tm)) && out.length < 240) {
    out.push(y + '-' + pad2_(m));
    m += 1; if (m > 12) { m = 1; y += 1; }
  }
  return out;
}

/** Drill-down applied on top of the cohort (detail table only). Pure. */
function applyDrill_(rows, d, catOf, todayIso) {
  return rows.filter(function (a) {
    if (d.kpi && !kpiMatches_(d.kpi, a, todayIso)) return false;
    if (d.categoryId !== null && d.categoryId !== '') {
      var c = catOf(a.category_id);
      if (d.categoryId === NO_CATEGORY ? c !== '' : c !== d.categoryId) return false;
    }
    if (d.tagId && uniqueList_(parseJsonArray_(a.tag_ids_json)).indexOf(d.tagId) === -1) return false;
    if (d.startMonth && String(a.start_date || '').slice(0, 7) !== d.startMonth) return false;
    if (d.startYear && String(a.start_date || '').slice(0, 4) !== d.startYear) return false;
    if (d.attendance && (a.attendance_status || 'scheduled') !== d.attendance) return false;
    if (d.completion && (a.completion_status || 'not_started') !== d.completion) return false;
    return true;
  });
}

/**
 * Pure aggregation over an already-filtered cohort.
 * @param {Object[]} rows unique activity rows
 * @param {Object} ctx {cats: id->client category, catOf: id->canonical id, tagName, todayIso, window, allYears}
 */
function aggregateDashboard_(rows, c) {
  var k = {};
  DASHBOARD_KPIS.forEach(function (x) { k[x] = 0; });
  var seen = {};
  var unique = rows.filter(function (a) { if (seen[a.activity_id]) return false; seen[a.activity_id] = true; return true; });
  unique.forEach(function (a) { DASHBOARD_KPIS.forEach(function (x) { if (kpiMatches_(x, a, c.todayIso)) k[x] += 1; }); });

  var byCat = {}, catOrder = [], byTag = {}, byMonth = {}, byYear = {}, att = {}, comp = {}, hours = {}, untimed = 0;
  ATTENDANCE.forEach(function (s) { att[s] = 0; });
  COMPLETION.forEach(function (s) { comp[s] = 0; });
  unique.forEach(function (a) {
    var cid = c.catOf(a.category_id);
    if (!byCat[cid]) { byCat[cid] = 0; catOrder.push(cid); }
    byCat[cid] += 1;
    uniqueList_(parseJsonArray_(a.tag_ids_json)).forEach(function (t) { byTag[t] = (byTag[t] || 0) + 1; });
    var sm = String(a.start_date || '').slice(0, 7);
    if (sm) byMonth[sm] = (byMonth[sm] || 0) + 1;
    var sy = sm.slice(0, 4);
    if (sy) byYear[sy] = (byYear[sy] || 0) + 1;
    att[a.attendance_status || 'scheduled'] = (att[a.attendance_status || 'scheduled'] || 0) + 1;
    comp[a.completion_status || 'not_started'] = (comp[a.completion_status || 'not_started'] || 0) + 1;
    var mins = timedMinutes_(a);
    if (mins === null) { untimed += 1; return; }
    if (!hours[cid]) hours[cid] = { minutes: 0, count: 0 };
    hours[cid].minutes += mins; hours[cid].count += 1;
  });

  var catInfo = function (cid) {
    var cat = cid ? c.cats[cid] : null;
    return { categoryId: cid || NO_CATEGORY, name: cat ? cat.name : 'No category', color: cat ? cat.color : '#78909C', icon: cat ? cat.icon : 'tag' };
  };
  var byCategory = catOrder.map(function (cid) { return Object.assign(catInfo(cid), { count: byCat[cid] }); })
    .sort(function (a, b) { return b.count - a.count || (a.name < b.name ? -1 : 1); });
  var tags = Object.keys(byTag).map(function (t) { return { tagId: t, name: c.tagName[t] || '(removed tag)', count: byTag[t] }; })
    .sort(function (a, b) { return b.count - a.count || (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1); });

  // Months axis: every month of a bounded window (≤ 24 months) plus any start month outside it.
  var monthKeys = Object.keys(byMonth);
  var w = c.window;
  if (w && w.from !== '0000-01-01' && w.to !== '9999-12-31') {
    var span = monthsBetween_(w.from, w.to);
    if (span.length <= 24) monthKeys = uniqueList_(span.concat(monthKeys));
  }
  monthKeys.sort();
  var byMonthOut = monthKeys.map(function (m) {
    return { month: m, label: LP_MONTH_SHORT_[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4), count: byMonth[m] || 0 };
  });

  var trend;
  var singleYear = !c.allYears && w && w.from.slice(0, 4) === w.to.slice(0, 4) && w.from !== '0000-01-01';
  if (singleYear) {
    var yr = w.from.slice(0, 4);
    var pts = [];
    for (var m = 1; m <= 12; m++) { var key = yr + '-' + pad2_(m); pts.push({ key: key, label: LP_MONTH_SHORT_[m - 1], count: byMonth[key] || 0 }); }
    trend = { granularity: 'month', label: 'Activities per month in ' + yr + ' (by start month)', points: pts };
  } else {
    var years = Object.keys(byYear).sort();
    var yPts = [];
    if (years.length) for (var y = +years[0]; y <= +years[years.length - 1]; y++) yPts.push({ key: String(y), label: String(y), count: byYear[String(y)] || 0 });
    trend = { granularity: 'year', label: 'Activities per year (by start year)', points: yPts };
  }

  var dist = function (list, counts) {
    return list.map(function (s) { return { status: s, label: STATUS_LABELS[s] || s, count: counts[s] || 0, pct: pct_(counts[s] || 0, unique.length) }; });
  };
  var hoursByCategory = Object.keys(hours).map(function (cid) {
    return Object.assign(catInfo(cid), { minutes: hours[cid].minutes, hours: Math.round(hours[cid].minutes / 6) / 10, count: hours[cid].count });
  }).sort(function (a, b) { return b.minutes - a.minutes || (a.name < b.name ? -1 : 1); });

  return {
    kpis: k,
    charts: {
      byCategory: byCategory, byTag: tags, tagCountsOverlap: true, byMonth: byMonthOut, monthBucket: 'start_month',
      attendance: dist(ATTENDANCE, att), completion: dist(COMPLETION, comp), trend: trend,
      hoursByCategory: hoursByCategory, untimedCount: untimed
    },
    unique: unique
  };
}

var LP_MONTH_SHORT_ = Object.freeze(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);

/* ===================== Operation ===================== */

/** Shared by getDashboard and the dashboard export. */
function computeDashboard_(ss, filters, drill) {
  var today = localNow_().date;
  var f = dashboardFilters_(filters, today);
  var d = validateDrill_(drill);
  var idx = activityIndex_(ss);
  var cats = {};
  listCategoriesAll_(ss, true).forEach(function (c) { cats[c.category_id] = toClientCategory_(c); });
  var canon = canonicalCategoryMap_(ss);
  var catOf = function (id) { var x = id ? (canon[id] || id) : ''; return x; };
  var cohort = filterActivities_(loadActivities_(ss).rows, f, idx);
  var agg = aggregateDashboard_(cohort, { cats: cats, catOf: catOf, tagName: idx.tagName, todayIso: today, window: activityWindow_(f), allYears: f.allYears });
  var detail = sortActivities_(applyDrill_(agg.unique, d, catOf, today), f.sort, idx);
  return { f: f, d: d, idx: idx, today: today, agg: agg, detail: detail };
}

function getDashboard_(ctx, filters, drill) {
  var r = computeDashboard_(ctx.ss, filters, drill);
  var start = (r.d.page - 1) * r.d.pageSize;
  var w = activityWindow_(r.f);
  var fOut = {};
  Object.keys(r.f).forEach(function (k) { fOut[k] = r.f[k]; });
  return {
    today: r.today,
    window: w ? { from: w.from === '0000-01-01' ? '' : w.from, to: w.to === '9999-12-31' ? '' : w.to } : { from: '', to: '' },
    filters: fOut, drill: r.d,
    kpis: r.agg.kpis,
    charts: r.agg.charts,
    rows: {
      total: r.detail.length, page: r.d.page, pageSize: r.d.pageSize, pages: Math.max(1, Math.ceil(r.detail.length / r.d.pageSize)),
      items: r.detail.slice(start, start + r.d.pageSize).map(function (a) { return toClientActivity_(a, r.idx); })
    },
    policy: {
      unique: 'Each activity is counted once, even when it spans several days or months.',
      month: 'Monthly charts group activities by their start month.',
      tags: 'Tag counts overlap — an activity with several tags counts in each.',
      attendance: 'On Leave (not applicable) is never counted as not attended; future scheduled activities are never counted as missed.',
      hours: 'Hours include only timed activities that start and end on the same day.'
    }
  };
}

/* ---------- Public endpoint ---------- */
function getDashboard(filters, drill) {
  return respond_(null, function () { return getDashboard_(requireWorkspace_(), filters, drill); });
}
