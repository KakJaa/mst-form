/**
 * LifePlanner OS — Recurrence.gs (Sprint 3)
 * Horizon and recurrence are independent. A series (Recurrence tab) holds the
 * rule + task template; occurrences are ordinary Tasks rows with series_id and
 * an immutable original_slot_key = seriesId|YYYY-MM-DD (original local date).
 * Completing/rescheduling one occurrence never touches the series or others.
 * All date arithmetic is local calendar arithmetic (no millisecond steps).
 */

var FREQUENCIES = Object.freeze(['daily', 'weekly', 'monthly', 'yearly']);
var REC_LIMITS = Object.freeze({ INTERVAL_MAX: 99, COUNT_MAX: 1000, FUTURE_DAYS: 90, VIEW_MAX_DAYS: 400, BATCH_MAX: 500, ITER_MAX: 20000 });

/* ===================== Pure rule helpers (unit-tested) ===================== */

function isoParts_(iso) { return { y: +iso.slice(0, 4), m: +iso.slice(5, 7), d: +iso.slice(8, 10) }; }
function isoOf_(y, m, d) { return y + '-' + pad2_(m) + '-' + pad2_(d); }

/** ISO weekday: Monday=1 ... Sunday=7. */
function isoWeekday_(iso) {
  var p = isoParts_(iso);
  var dow = new Date(Date.UTC(p.y, p.m - 1, p.d, 12)).getUTCDay();
  return dow === 0 ? 7 : dow;
}

function addMonthsYm_(y, m, n) {
  var idx = y * 12 + (m - 1) + n;
  return { y: Math.floor(idx / 12), m: (idx % 12) + 1 };
}

/** Day in month for a requested day number under the invalid-day policy; null = skip. */
function resolveDay_(y, m, day, policy) {
  var dim = daysInMonth_(y, m);
  if (day <= dim) return day;
  return policy === 'skip' ? null : dim;
}

/** nth (1..4) or last (-1) given weekday in a month. */
function nthWeekdayOfMonth_(y, m, n, weekday) {
  if (n === -1) {
    var last = daysInMonth_(y, m);
    var lw = isoWeekday_(isoOf_(y, m, last));
    return last - ((lw - weekday + 7) % 7);
  }
  var fw = isoWeekday_(isoOf_(y, m, 1));
  var first = 1 + ((weekday - fw + 7) % 7);
  var d = first + (n - 1) * 7;
  return d <= daysInMonth_(y, m) ? d : null;
}

/** Validate a repeat rule from the browser (pure). Returns a normalized rule or null for "does not repeat". */
function validateRule_(input, startDate) {
  if (input === undefined || input === null) return null;
  var r = whitelist_(input, ['frequency', 'interval', 'weekdays', 'monthMode', 'monthDay', 'ordinal', 'ordinalWeekday',
    'endDate', 'count', 'invalidDayPolicy'], 'Repeat');
  if (r.frequency === undefined || r.frequency === 'none' || r.frequency === '') return null;
  if (!isIsoDate_(startDate)) fail_(ERR.VALIDATION, 'A repeating activity needs a start date.');
  var sp = isoParts_(startDate);
  var rule = {
    frequency: oneOf_(r.frequency, FREQUENCIES, 'Repeat'),
    interval: intInRange_(r.interval === undefined ? 1 : r.interval, 1, REC_LIMITS.INTERVAL_MAX, 'Repeat interval'),
    startDate: startDate,
    endDate: optionalDate_(r.endDate, 'Repeat end date'),
    count: r.count === undefined || r.count === null || r.count === '' ? null : intInRange_(r.count, 1, REC_LIMITS.COUNT_MAX, 'Number of times'),
    invalidDayPolicy: oneOf_(r.invalidDayPolicy === undefined ? 'clamp' : r.invalidDayPolicy, ['clamp', 'skip'], 'Missing-day rule'),
    weekdays: [], monthMode: 'day', monthDay: sp.d, ordinal: null, ordinalWeekday: null, yearMonth: sp.m
  };
  if (rule.endDate && rule.endDate < startDate) fail_(ERR.VALIDATION, 'Repeat end date cannot be before the start date.');
  if (rule.endDate && rule.count) fail_(ERR.VALIDATION, 'Choose either an end date or a number of times, not both.');
  if (rule.frequency === 'weekly') {
    var wd = Array.isArray(r.weekdays) && r.weekdays.length ? r.weekdays : [isoWeekday_(startDate)];
    var seen = {};
    rule.weekdays = wd.map(function (x) { return intInRange_(x, 1, 7, 'Weekday'); })
      .filter(function (x) { if (seen[x]) return false; seen[x] = true; return true; }).sort();
  }
  if (rule.frequency === 'monthly') {
    rule.monthMode = oneOf_(r.monthMode === undefined ? 'day' : r.monthMode, ['day', 'ordinal'], 'Monthly option');
    if (rule.monthMode === 'day') rule.monthDay = intInRange_(r.monthDay === undefined ? sp.d : r.monthDay, 1, 31, 'Day of month');
    else {
      rule.ordinal = intInRange_(r.ordinal === undefined ? Math.min(4, Math.ceil(sp.d / 7)) : r.ordinal, -1, 4, 'Week of month');
      if (rule.ordinal === 0) fail_(ERR.VALIDATION, 'Week of month is not valid.');
      rule.ordinalWeekday = intInRange_(r.ordinalWeekday === undefined ? isoWeekday_(startDate) : r.ordinalWeekday, 1, 7, 'Weekday');
    }
  }
  if (rule.frequency === 'yearly') { rule.yearMonth = sp.m; rule.monthDay = sp.d; }
  return rule;
}

/**
 * Expand a rule into ascending ISO dates within [from, to] (inclusive), honouring
 * start/end/count from the series start (count includes dates before `from`).
 */
function expandRule_(rule, from, to, maxN) {
  var out = [];
  var limit = maxN || REC_LIMITS.BATCH_MAX;
  var end = rule.endDate && rule.endDate < to ? rule.endDate : to;
  var produced = 0;
  var iter = 0;
  var emit = function (d) {
    if (d < rule.startDate) return true;
    if (d > end) return false;
    produced += 1;
    if (rule.count && produced > rule.count) return false;
    if (d >= from) out.push(d);
    return out.length < limit;
  };
  var sp = isoParts_(rule.startDate);
  var k;
  if (rule.frequency === 'daily') {
    for (k = 0; iter++ < REC_LIMITS.ITER_MAX; k += rule.interval) {
      if (!emit(addDaysIso_(rule.startDate, k))) break;
    }
  } else if (rule.frequency === 'weekly') {
    var monday = addDaysIso_(rule.startDate, -(isoWeekday_(rule.startDate) - 1));
    outerW:
    for (k = 0; iter++ < REC_LIMITS.ITER_MAX; k += rule.interval) {
      var wk = addDaysIso_(monday, k * 7);
      if (wk > end) break;
      for (var i = 0; i < rule.weekdays.length; i++) {
        if (!emit(addDaysIso_(wk, rule.weekdays[i] - 1))) break outerW;
      }
    }
  } else if (rule.frequency === 'monthly') {
    for (k = 0; iter++ < REC_LIMITS.ITER_MAX; k += rule.interval) {
      var ym = addMonthsYm_(sp.y, sp.m, k);
      if (isoOf_(ym.y, ym.m, 1) > end) break;
      var day = rule.monthMode === 'ordinal'
        ? nthWeekdayOfMonth_(ym.y, ym.m, rule.ordinal, rule.ordinalWeekday)
        : resolveDay_(ym.y, ym.m, rule.monthDay, rule.invalidDayPolicy);
      if (day === null) continue;
      if (!emit(isoOf_(ym.y, ym.m, day))) break;
    }
  } else if (rule.frequency === 'yearly') {
    for (k = 0; iter++ < REC_LIMITS.ITER_MAX; k += rule.interval) {
      var yy = sp.y + k;
      if (isoOf_(yy, 1, 1) > end) break;
      var yd = resolveDay_(yy, rule.yearMonth, rule.monthDay, rule.invalidDayPolicy);
      if (yd === null) continue;
      if (!emit(isoOf_(yy, rule.yearMonth, yd))) break;
    }
  }
  return out;
}

function slotKey_(seriesId, iso) { return seriesId + '|' + iso; }
function slotDate_(key) { var p = String(key || '').split('|'); return p.length > 1 ? p[1] : ''; }

/** Human summary of a rule (for UI). */
function describeRule_(rule) {
  if (!rule) return 'Does not repeat';
  var DAYS = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  var ORD = { '1': 'first', '2': 'second', '3': 'third', '4': 'fourth', '-1': 'last' };
  var every = function (unit) { return rule.interval === 1 ? 'Every ' + unit : 'Every ' + rule.interval + ' ' + unit + 's'; };
  var s;
  if (rule.frequency === 'daily') s = every('day');
  else if (rule.frequency === 'weekly') s = every('week') + ' on ' + rule.weekdays.map(function (d) { return DAYS[d]; }).join(', ');
  else if (rule.frequency === 'monthly') s = every('month') + (rule.monthMode === 'ordinal'
    ? ' on the ' + ORD[String(rule.ordinal)] + ' ' + DAYS[rule.ordinalWeekday] : ' on day ' + rule.monthDay);
  else s = every('year') + ' on ' + rule.monthDay + '/' + rule.yearMonth;
  if (rule.endDate) s += ', until ' + rule.endDate;
  if (rule.count) s += ', ' + rule.count + ' times';
  return s;
}

/* ===================== Series storage ===================== */

function ruleFromRow_(r) {
  return {
    frequency: r.frequency, interval: r.interval || 1, startDate: r.start_date, endDate: r.end_date || '',
    count: r.max_count || null, invalidDayPolicy: r.invalid_day_policy || 'clamp',
    weekdays: parseJsonArray_(r.weekdays_json), monthMode: r.ordinal_weekday ? 'ordinal' : 'day',
    monthDay: r.month_day || isoParts_(r.start_date).d,
    ordinal: r.ordinal_weekday ? parseInt(r.ordinal_weekday.split(':')[0], 10) : null,
    ordinalWeekday: r.ordinal_weekday ? parseInt(r.ordinal_weekday.split(':')[1], 10) : null,
    yearMonth: r.year_month ? parseInt(r.year_month, 10) : isoParts_(r.start_date).m
  };
}

function ruleToRow_(rule) {
  return {
    frequency: rule.frequency, interval: rule.interval, weekdays_json: JSON.stringify(rule.weekdays || []),
    month_day: rule.monthMode === 'day' ? rule.monthDay : null,
    ordinal_weekday: rule.monthMode === 'ordinal' ? rule.ordinal + ':' + rule.ordinalWeekday : '',
    year_month: rule.frequency === 'yearly' ? String(rule.yearMonth) : '',
    start_date: rule.startDate, end_date: rule.endDate || '', max_count: rule.count, invalid_day_policy: rule.invalidDayPolicy
  };
}

/** Template = task fields copied into each occurrence (dates are per occurrence). */
function templateFromRec_(rec) {
  var span = rec.due_date && rec.start_date && rec.due_date > rec.start_date
    ? Math.round((Date.UTC(+rec.due_date.slice(0, 4), +rec.due_date.slice(5, 7) - 1, +rec.due_date.slice(8, 10)) -
      Date.UTC(+rec.start_date.slice(0, 4), +rec.start_date.slice(5, 7) - 1, +rec.start_date.slice(8, 10))) / 86400000) : 0;
  var t = {};
  ['title', 'item_type', 'category_id', 'project', 'horizon', 'all_day', 'start_time', 'end_time', 'venue', 'meeting_url',
    'priority', 'estimated_minutes', 'notes', 'parent_goal_id', 'tag_ids_json', 'description', 'due_time', 'project_id'].forEach(function (k) { if (k in rec) t[k] = rec[k]; });
  t.span_days = span;
  return t;
}

function createSeries_(ss, rule, rec) {
  var id = newId_();
  var now = nowIso_();
  var row = ruleToRow_(rule);
  row.series_id = id;
  row.template_json = JSON.stringify(templateFromRec_(rec));
  row.title = rec.title;
  row.active = true;
  row.generated_through = '';
  row.created_at = now; row.updated_at = now; row.version = 1;
  appendRecords_(openTable_(ss, 'Recurrence'), [row]);
  return id;
}

/** Target date to generate through: today+90, extended to a requested view end (bounded). */
function generationTarget_(todayIso, viewTo) {
  var t = addDaysIso_(todayIso, REC_LIMITS.FUTURE_DAYS);
  if (viewTo && isIsoDate_(viewTo) && viewTo > t) {
    var cap = addDaysIso_(todayIso, REC_LIMITS.VIEW_MAX_DAYS);
    t = viewTo < cap ? viewTo : cap;
  }
  return t;
}

/**
 * Materialize missing occurrences for all active series through `target`.
 * Idempotent (skips existing slot keys), bounded per call, resumable via
 * generated_through. Caller must hold the user lock.
 * @return {{created:number, incomplete:boolean}}
 */
function generateOccurrences_(ss, target) {
  var recTable = openTable_(ss, 'Recurrence');
  var series = readAll_(recTable).filter(function (s) { return s.active && (!s.generated_through || s.generated_through < target); });
  if (!series.length) return { created: 0, incomplete: false };
  var taskTable = openTable_(ss, 'Tasks');
  var existing = {};
  readAll_(taskTable).forEach(function (t) { if (t.original_slot_key) existing[t.original_slot_key] = true; });
  var budget = REC_LIMITS.BATCH_MAX;
  var inserts = [];
  var incomplete = false;
  var now = nowIso_();
  series.forEach(function (s) {
    if (budget <= 0) { incomplete = true; return; }
    var rule = ruleFromRow_(s);
    var from = s.generated_through ? addDaysIso_(s.generated_through, 1) : rule.startDate;
    var dates = expandRule_(rule, from < rule.startDate ? rule.startDate : from, target, budget + 1);
    var throughDate = target;
    if (dates.length > budget) { dates = dates.slice(0, budget); throughDate = dates[dates.length - 1]; incomplete = true; }
    var tpl = {};
    try { tpl = JSON.parse(s.template_json || '{}'); } catch (e) { tpl = {}; }
    dates.forEach(function (d) {
      var key = slotKey_(s.series_id, d);
      if (existing[key]) return;
      existing[key] = true;
      inserts.push({
        task_id: newId_(), series_id: s.series_id, original_slot_key: key, parent_goal_id: tpl.parent_goal_id || '',
        title: tpl.title || s.title || 'Repeating activity', item_type: tpl.item_type || 'task', category_id: tpl.category_id || '',
        project: tpl.project || '', horizon: tpl.horizon || '', start_date: '',
        due_date: tpl.span_days ? addDaysIso_(d, tpl.span_days) : d, all_day: parseBool_(tpl.all_day),
        start_time: tpl.start_time || '', end_time: tpl.end_time || '', venue: tpl.venue || '', meeting_url: tpl.meeting_url || '',
        priority: tpl.priority || 'normal', status: 'pending', estimated_minutes: tpl.estimated_minutes === undefined ? null : tpl.estimated_minutes,
        actual_minutes: null, tag_ids_json: tpl.tag_ids_json || '[]', notes: tpl.notes || '', completion_notes: '', completed_at: '',
        reminder_offset_minutes: null, created_at: now, updated_at: now, archived_at: '', version: 1,
        description: tpl.description || '', due_time: tpl.due_time || '', project_id: tpl.project_id || '', project_task_id: '',
        activity_id: '', migrated_to: '', deleted_at: ''
      });
    });
    budget -= dates.length;
    var through = rule.endDate && rule.endDate < throughDate ? rule.endDate : throughDate;
    updateRecordCells_(recTable, s._row, { generated_through: through });
  });
  appendRecords_(taskTable, inserts);
  return { created: inserts.length, incomplete: incomplete };
}

/** Run generation if any active series is behind; cheap check first, then lock. */
function ensureOccurrences_(ss, viewTo) {
  var today = localNow_().date;
  var target = generationTarget_(today, viewTo);
  var behind = readAll_(openTable_(ss, 'Recurrence')).some(function (s) {
    return s.active && (!s.generated_through || s.generated_through < target) && (!s.end_date || !s.generated_through || s.generated_through < s.end_date);
  });
  if (!behind) return { created: 0, incomplete: false };
  return withUserLock_(function () { return generateOccurrences_(ss, target); });
}

function findSeries_(ss, seriesId) {
  var table = openTable_(ss, 'Recurrence');
  var rows = readAll_(table);
  for (var i = 0; i < rows.length; i++) if (rows[i].series_id === seriesId) return { table: table, row: rows[i] };
  fail_(ERR.NOT_FOUND, 'Repeating series not found.');
}

/**
 * End a series before splitDate and archive its still-open occurrences from
 * splitDate on. Completed/skipped/cancelled history is never touched.
 */
function endSeriesBefore_(ss, seriesId, splitDate, keepTaskId) {
  var s = findSeries_(ss, seriesId);
  var newEnd = addDaysIso_(splitDate, -1);
  var changes = { updated_at: nowIso_(), version: (s.row.version || 1) + 1 };
  if (newEnd < s.row.start_date) changes.active = false;
  else changes.end_date = s.row.end_date && s.row.end_date < newEnd ? s.row.end_date : newEnd;
  updateRecordCells_(s.table, s.row._row, changes);
  var data = loadTasks_(ss);
  var archived = 0;
  var now = nowIso_();
  data.rows.forEach(function (t) {
    if (t.series_id !== seriesId || t.archived_at || t.task_id === keepTaskId) return;
    if (slotDate_(t.original_slot_key) < splitDate) return;
    if (ACTIVE_STATUSES.indexOf(t.status) === -1) return;
    updateRecordCells_(data.table, t._row, { archived_at: now, updated_at: now, version: (t.version || 1) + 1 });
    archived += 1;
  });
  return archived;
}

function seriesInfo_(ss, seriesId) {
  if (!seriesId) return null;
  try {
    var s = findSeries_(ss, seriesId).row;
    var rule = ruleFromRow_(s);
    return { id: s.series_id, active: !!s.active, summary: describeRule_(rule), rule: rule };
  } catch (e) {
    return null;
  }
}
