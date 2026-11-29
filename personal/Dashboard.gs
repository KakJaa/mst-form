/**
 * LifePlanner OS — Dashboard.gs (Sprint 5)
 * Server-side analytics over ONE filtered cohort (Section B/L):
 *  - date filter: due date for tasks, overlap for events; undated only when asked
 *  - AND between filter groups, OR within a group; tag Any/All on EFFECTIVE tags
 *    (task tags ∪ tags of active linked documents), each task counted once
 *  - cards, charts and the table all come from the same cohort
 *  - goals reported separately; document-only entries never counted as tasks
 *  - recorded actual time only (blank = unknown, counted separately)
 * Documents explorer + receipts totals by currency (no cross-currency sums).
 * CSV export (metadata only, formula-safe) saved privately to the user's Drive.
 */

var DASH_FILTER_FIELDS = Object.freeze(['preset', 'from', 'to', 'search', 'horizons', 'categories', 'types', 'statuses', 'priorities',
  'venue', 'project', 'tagIds', 'tagMode', 'attachment', 'includeUndated', 'page', 'pageSize', 'sort', 'dir']);
var DOC_FILTER_FIELDS = Object.freeze(['search', 'types', 'tagIds', 'tagMode', 'dateBasis', 'from', 'to', 'includeUndated',
  'claimStatuses', 'currencies', 'receiptCategories', 'linked', 'includeArchived', 'page', 'pageSize']);

function stringList_(v, allowed, label) {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > 200) fail_(ERR.VALIDATION, label + ' must be a list.');
  return v.map(function (x) {
    var s = String(x);
    if (allowed && allowed.indexOf(s) === -1) fail_(ERR.VALIDATION, label + ' contains an unknown value.');
    return s;
  });
}

/** Resolve a date preset relative to today (pure). */
function presetRange_(preset, todayIso, selectedYear) {
  var y = +todayIso.slice(0, 4), m = +todayIso.slice(5, 7);
  if (preset === 'today') return { from: todayIso, to: todayIso };
  if (preset === 'week') return weekRange_(todayIso);
  if (preset === 'month') return rangeFor_('month', todayIso);
  if (preset === 'quarter') {
    var qs = Math.floor((m - 1) / 3) * 3 + 1;
    return { from: isoOf_(y, qs, 1), to: isoOf_(y, qs + 2, daysInMonth_(y, qs + 2)) };
  }
  if (preset === 'this_year') return { from: y + '-01-01', to: y + '-12-31' };
  var sy = selectedYear || y;
  return { from: sy + '-01-01', to: sy + '-12-31' }; // 'year' = selected planning year (default)
}

function validateDashFilters_(input, todayIso, selectedYear) {
  var p = whitelist_(input || {}, DASH_FILTER_FIELDS, 'Filters');
  var preset = oneOf_(p.preset === undefined ? 'year' : p.preset, ['today', 'week', 'month', 'quarter', 'year', 'this_year', 'custom'], 'Date range');
  var range;
  if (preset === 'custom') {
    var from = optionalDate_(p.from, 'From date');
    var to = optionalDate_(p.to, 'To date');
    if (!from || !to) fail_(ERR.VALIDATION, 'Choose both a from and to date.');
    if (to < from) fail_(ERR.VALIDATION, 'The "to" date is before the "from" date.');
    if (from.slice(0, 4) < String(+to.slice(0, 4) - 5)) fail_(ERR.VALIDATION, 'Custom ranges can cover at most 5 years.');
    range = { from: from, to: to };
  } else {
    range = presetRange_(preset, todayIso, selectedYear);
  }
  return {
    preset: preset, from: range.from, to: range.to,
    search: cleanText_(p.search === undefined ? '' : p.search, { label: 'Search', max: 100 }).toLowerCase(),
    horizons: stringList_(p.horizons, HORIZONS, 'Horizon'),
    categories: stringList_(p.categories, null, 'Category'),
    types: stringList_(p.types, ITEM_TYPES, 'Type'),
    statuses: stringList_(p.statuses, TASK_STATUSES.concat(['overdue']), 'Status'),
    priorities: stringList_(p.priorities, PRIORITIES, 'Priority'),
    venue: cleanText_(p.venue === undefined ? '' : p.venue, { label: 'Venue', max: 100 }).toLowerCase(),
    project: cleanText_(p.project === undefined ? '' : p.project, { label: 'Project', max: 100 }).toLowerCase(),
    tagIds: stringList_(p.tagIds, null, 'Tags'),
    tagMode: oneOf_(p.tagMode === undefined ? 'any' : p.tagMode, ['any', 'all'], 'Tag match'),
    attachment: oneOf_(p.attachment === undefined ? 'any' : p.attachment, ['any', 'with', 'without'], 'Attachment filter'),
    includeUndated: p.includeUndated === true,
    page: p.page === undefined ? 1 : intInRange_(p.page, 1, 10000, 'Page'),
    pageSize: p.pageSize === undefined ? LIMITS.PAGE_SIZE_DEFAULT : intInRange_(p.pageSize, 1, LIMITS.PAGE_SIZE_MAX, 'Page size'),
    sort: oneOf_(p.sort === undefined ? 'date' : p.sort, ['date', 'title', 'status', 'category'], 'Sort'),
    dir: oneOf_(p.dir === undefined ? 'asc' : p.dir, ['asc', 'desc'], 'Sort direction')
  };
}

/** Build lookup context shared by cohort filters (pure over rows). */
function buildIndex_(tasks, docs, links, tags, categories) {
  var tagName = {};
  tags.forEach(function (t) { tagName[t.tag_id] = [t.name].concat(parseJsonArray_(t.aliases_json)).join(' ').toLowerCase(); });
  var catName = {};
  categories.forEach(function (c) { catName[c.category_id] = c.name; });
  var docById = {};
  docs.forEach(function (d) { if (!d.archived_at) docById[d.document_id] = d; });
  var taskDocs = {};
  var docTasks = {};
  links.forEach(function (l) {
    if (l.archived_at || !docById[l.document_id]) return;
    if (l.entity_type === 'task') {
      (taskDocs[l.entity_id] = taskDocs[l.entity_id] || []).push(docById[l.document_id]);
      (docTasks[l.document_id] = docTasks[l.document_id] || []).push(l.entity_id);
    }
  });
  var taskById = {};
  tasks.forEach(function (t) { taskById[t.task_id] = t; });
  return { tagName: tagName, catName: catName, taskDocs: taskDocs, docTasks: docTasks, taskById: taskById, docById: docById };
}

/** Effective tags of a task: own ∪ tags of active linked documents (not transitive). */
function effectiveTaskTags_(t, idx) {
  var set = {};
  parseJsonArray_(t.tag_ids_json).forEach(function (id) { set[id] = 'direct'; });
  (idx.taskDocs[t.task_id] || []).forEach(function (d) {
    parseJsonArray_(d.tag_ids_json).forEach(function (id) { if (!set[id]) set[id] = 'inherited'; });
  });
  return set;
}

function tagMatch_(tagSet, wanted, mode) {
  if (!wanted.length) return true;
  if (mode === 'all') return wanted.every(function (id) { return !!tagSet[id]; });
  return wanted.some(function (id) { return !!tagSet[id]; });
}

/** Does the task fall in the date window? Tasks by due date; events by overlap. */
function inDateWindow_(t, from, to) {
  if (t.item_type === 'event') return overlaps_(t, from, to);
  var d = t.due_date || t.start_date;
  return !!d && d >= from && d <= to;
}

/** Pure: the single filtered activity cohort. */
function activityCohort_(tasks, f, idx, todayIso, nowHHmm) {
  return tasks.filter(function (t) {
    if (t.archived_at || ITEM_TYPES.indexOf(t.item_type) === -1) return false;
    var dated = !!(t.start_date || t.due_date);
    if (dated) { if (!inDateWindow_(t, f.from, f.to)) return false; }
    else if (!f.includeUndated) return false;
    if (f.horizons.length && f.horizons.indexOf(t.horizon) === -1) return false;
    if (f.categories.length && f.categories.indexOf(t.category_id) === -1) return false;
    if (f.types.length && f.types.indexOf(t.item_type) === -1) return false;
    if (f.priorities.length && f.priorities.indexOf(t.priority) === -1) return false;
    if (f.statuses.length) {
      var ok = f.statuses.indexOf(t.status) !== -1 || (f.statuses.indexOf('overdue') !== -1 && isOverdue_(t, todayIso, nowHHmm));
      if (!ok) return false;
    }
    if (f.venue && String(t.venue || '').toLowerCase().indexOf(f.venue) === -1) return false;
    if (f.project && String(t.project || '').toLowerCase().indexOf(f.project) === -1) return false;
    var docsOf = idx.taskDocs[t.task_id] || [];
    if (f.attachment === 'with' && !docsOf.length) return false;
    if (f.attachment === 'without' && docsOf.length) return false;
    var tagSet = effectiveTaskTags_(t, idx);
    if (!tagMatch_(tagSet, f.tagIds, f.tagMode)) return false;
    if (f.search) {
      var hay = [t.title, t.project, idx.catName[t.category_id] || '', t.venue, t.notes]
        .concat(Object.keys(tagSet).map(function (id) { return idx.tagName[id] || ''; }))
        .concat(docsOf.map(function (d) { return (d.title || '') + ' ' + (d.original_filename || '') + ' ' + (d.reference_no || ''); }))
        .join(' ').toLowerCase();
      if (hay.indexOf(f.search) === -1) return false;
    }
    return true;
  });
}

function monthsBetween_(from, to) {
  var out = [];
  var y = +from.slice(0, 4), m = +from.slice(5, 7);
  var ey = +to.slice(0, 4), em = +to.slice(5, 7);
  while ((y < ey || (y === ey && m <= em)) && out.length < 60) {
    out.push(y + '-' + pad2_(m));
    m += 1; if (m > 12) { m = 1; y += 1; }
  }
  return out;
}

/** Pure: cards + chart series for a cohort. */
function computeAnalytics_(cohort, f, idx, todayIso, nowHHmm, toLocalDate) {
  var eligible = cohort.filter(function (t) { return t.status !== 'cancelled' && t.status !== 'skipped'; });
  var dated = eligible.filter(function (t) { return t.start_date || t.due_date; });
  var completed = dated.filter(function (t) { return t.status === 'completed'; });
  var open = dated.filter(function (t) { return ACTIVE_STATUSES.indexOf(t.status) !== -1; });
  var weekEnd = addDaysIso_(todayIso, 7);
  var actualMin = 0, missingActual = 0, recordedCount = 0;
  eligible.forEach(function (t) {
    if (t.status !== 'completed') return;
    if (t.actual_minutes === null || t.actual_minutes === undefined) missingActual += 1;
    else { actualMin += t.actual_minutes; recordedCount += 1; }
  });
  var completedInPeriod = cohort.filter(function (t) {
    var c = t.status === 'completed' && t.completed_at ? toLocalDate(t.completed_at) : '';
    return c && c >= f.from && c <= f.to;
  }).length;
  var denom = completed.length + open.length;
  var cards = {
    total: dated.length, completed: completed.length, pending: open.length,
    overdue: open.filter(function (t) { return isOverdue_(t, todayIso, nowHHmm); }).length,
    upcoming7: open.filter(function (t) { var d = effectiveDate_(t); return d > todayIso && d <= weekEnd; }).length,
    completionRate: denom ? Math.round((completed.length / denom) * 1000) / 10 : null,
    denominator: denom,
    actualHours: Math.round((actualMin / 60) * 10) / 10, recordedCount: recordedCount, missingActual: missingActual,
    completedInPeriod: completedInPeriod,
    undated: eligible.filter(function (t) { return !t.start_date && !t.due_date; }).length,
    excludedCancelledSkipped: cohort.length - eligible.length
  };
  var months = monthsBetween_(f.from, f.to).map(function (ym) { return { month: ym, planned: 0, completed: 0 }; });
  var monthIdx = {};
  months.forEach(function (m, i) { monthIdx[m.month] = i; });
  dated.forEach(function (t) {
    var d = effectiveDate_(t);
    var i = monthIdx[d.slice(0, 7)];
    if (i === undefined) return;
    months[i].planned += 1;
    if (t.status === 'completed') months[i].completed += 1;
  });
  var statusCounts = { pending: 0, in_progress: 0, completed: 0, skipped: 0, cancelled: 0 };
  cohort.forEach(function (t) { if (statusCounts[t.status] !== undefined) statusCounts[t.status] += 1; });
  var cat = {};
  eligible.forEach(function (t) {
    var k = t.category_id || '';
    if (!cat[k]) cat[k] = { categoryId: k, name: idx.catName[k] || 'No category', count: 0, actualMinutes: 0 };
    cat[k].count += 1;
    if (t.status === 'completed' && t.actual_minutes) cat[k].actualMinutes += t.actual_minutes;
  });
  var weekly = {};
  cohort.forEach(function (t) {
    if (t.status !== 'completed' || !t.completed_at) return;
    var c = toLocalDate(t.completed_at);
    if (c < f.from || c > f.to) return;
    var wk = weekRange_(c).from;
    weekly[wk] = (weekly[wk] || 0) + 1;
  });
  var heat = {};
  dated.forEach(function (t) {
    var d = effectiveDate_(t);
    if (d >= f.from && d <= f.to) heat[d] = (heat[d] || 0) + 1;
  });
  return {
    cards: cards,
    monthly: months,
    status: statusCounts,
    categories: Object.keys(cat).map(function (k) { return cat[k]; }).sort(function (a, b) { return b.actualMinutes - a.actualMinutes || b.count - a.count; }),
    weekly: Object.keys(weekly).sort().map(function (w) { return { week: w, completed: weekly[w] }; }),
    heatmap: heat
  };
}

function sortRows_(rows, f, idx) {
  var key = function (t) {
    if (f.sort === 'title') return String(t.title || '').toLowerCase();
    if (f.sort === 'status') return t.status;
    if (f.sort === 'category') return (idx.catName[t.category_id] || '~').toLowerCase();
    return (effectiveDate_(t) || '9999') + (t.start_time || '');
  };
  var dir = f.dir === 'desc' ? -1 : 1;
  return rows.slice().sort(function (a, b) {
    var ka = key(a), kb = key(b);
    if (ka !== kb) return ka < kb ? -dir : dir;
    return a.task_id < b.task_id ? -1 : 1; // stable
  });
}

function loadAll_(ss) {
  return {
    tasks: loadTasks_(ss).rows, docs: loadDocs_(ss).rows, links: loadLinks_(ss).rows,
    tags: loadTags_(ss).rows, categories: readAll_(openTable_(ss, 'Categories'))
  };
}

function getDashboard_(ctx, filters) {
  var now = localNow_();
  var year = parseInt(ctx.settings.selected_year, 10) || APP.DEFAULT_YEAR;
  var f = validateDashFilters_(filters, now.date, year);
  ensureOccurrences_(ctx.ss, f.to);
  var all = loadAll_(ctx.ss);
  var idx = buildIndex_(all.tasks, all.docs, all.links, all.tags, all.categories);
  var cohort = activityCohort_(all.tasks, f, idx, now.date, now.time);
  var analytics = computeAnalytics_(cohort, f, idx, now.date, now.time, localDateOf_);
  var sorted = sortRows_(cohort, f, idx);
  var start = (f.page - 1) * f.pageSize;
  var rows = sorted.slice(start, start + f.pageSize).map(function (t) {
    var c = toClientTask_(t, now.date, now.time);
    var tagSet = effectiveTaskTags_(t, idx);
    c.effectiveTags = Object.keys(tagSet).map(function (id) { return { id: id, via: tagSet[id] }; });
    c.attachments = (idx.taskDocs[t.task_id] || []).length;
    return c;
  });
  var goals = listGoals_(ctx, {}).filter(function (g) { return !g.targetDate || (g.targetDate >= f.from.slice(0, 4) + '-01-01' && g.targetDate <= f.to.slice(0, 4) + '-12-31'); });
  return {
    filters: f, today: now.date, cards: analytics.cards, charts: {
      monthly: analytics.monthly, status: analytics.status, categories: analytics.categories,
      weekly: analytics.weekly, heatmap: analytics.heatmap
    },
    goals: goals, rows: rows, total: cohort.length, page: f.page, pageSize: f.pageSize,
    pages: Math.max(1, Math.ceil(cohort.length / f.pageSize))
  };
}

/* ===================== Documents explorer ===================== */

function validateDocFilters_(input) {
  var p = whitelist_(input || {}, DOC_FILTER_FIELDS, 'Filters');
  var from = optionalDate_(p.from, 'From date');
  var to = optionalDate_(p.to, 'To date');
  if (from && to && to < from) fail_(ERR.VALIDATION, 'The "to" date is before the "from" date.');
  return {
    search: cleanText_(p.search === undefined ? '' : p.search, { label: 'Search', max: 100 }).toLowerCase(),
    types: stringList_(p.types, DOC_TYPES, 'Document type'),
    tagIds: stringList_(p.tagIds, null, 'Tags'),
    tagMode: oneOf_(p.tagMode === undefined ? 'any' : p.tagMode, ['any', 'all'], 'Tag match'),
    dateBasis: oneOf_(p.dateBasis === undefined ? 'document' : p.dateBasis, ['document', 'uploaded', 'activity'], 'Date type'),
    from: from, to: to, includeUndated: p.includeUndated !== false,
    claimStatuses: stringList_(p.claimStatuses, CLAIM_STATUSES.concat(['none']), 'Claim status'),
    currencies: stringList_(p.currencies, null, 'Currency').map(function (c) { return c.toUpperCase(); }),
    receiptCategories: stringList_(p.receiptCategories, RECEIPT_CATEGORIES, 'Receipt category'),
    linked: oneOf_(p.linked === undefined ? 'any' : p.linked, ['any', 'linked', 'unlinked'], 'Linked filter'),
    includeArchived: p.includeArchived === true,
    page: p.page === undefined ? 1 : intInRange_(p.page, 1, 10000, 'Page'),
    pageSize: p.pageSize === undefined ? LIMITS.PAGE_SIZE_DEFAULT : intInRange_(p.pageSize, 1, LIMITS.PAGE_SIZE_MAX, 'Page size')
  };
}

/** Effective document tags: own ∪ tags of active linked activities (for search/filter). */
function effectiveDocTags_(d, idx) {
  var set = {};
  parseJsonArray_(d.tag_ids_json).forEach(function (id) { set[id] = 'direct'; });
  (idx.docTasks[d.document_id] || []).forEach(function (tid) {
    var t = idx.taskById[tid];
    if (t && !t.archived_at) parseJsonArray_(t.tag_ids_json).forEach(function (id) { if (!set[id]) set[id] = 'inherited'; });
  });
  return set;
}

/** Pure: one row per document; receipts summed per currency over UNIQUE documents. */
function documentCohort_(docs, f, idx, toLocalDate) {
  return docs.filter(function (d) {
    if (d.archived_at && !f.includeArchived) return false;
    if (d.state !== 'ready') return false;
    if (f.types.length && f.types.indexOf(d.document_type || 'Other') === -1) return false;
    var linkedTasks = (idx.docTasks[d.document_id] || []).map(function (id) { return idx.taskById[id]; }).filter(Boolean);
    if (f.linked === 'linked' && !linkedTasks.length) return false;
    if (f.linked === 'unlinked' && linkedTasks.length) return false;
    if (f.claimStatuses.length && f.claimStatuses.indexOf(d.claim_status || 'none') === -1) return false;
    if (f.currencies.length && f.currencies.indexOf(d.receipt_currency || '') === -1) return false;
    if (f.receiptCategories.length && f.receiptCategories.indexOf(d.receipt_category || '') === -1) return false;
    if (f.from || f.to) {
      var dates = f.dateBasis === 'uploaded' ? [toLocalDate(d.created_at)]
        : f.dateBasis === 'activity' ? linkedTasks.map(function (t) { return effectiveDate_(t); }).filter(Boolean)
        : (d.document_date ? [d.document_date] : []);
      if (!dates.length) { if (!f.includeUndated) return false; }
      else if (!dates.some(function (x) { return (!f.from || x >= f.from) && (!f.to || x <= f.to); })) return false;
    }
    var tagSet = effectiveDocTags_(d, idx);
    if (!tagMatch_(tagSet, f.tagIds, f.tagMode)) return false;
    if (f.search) {
      var hay = [d.title, d.original_filename, d.reference_no, d.sender, d.notes, d.receipt_vendor, d.external_url]
        .concat(Object.keys(tagSet).map(function (id) { return idx.tagName[id] || ''; }))
        .concat(linkedTasks.map(function (t) { return t.title + ' ' + (t.venue || ''); })).join(' ').toLowerCase();
      if (hay.indexOf(f.search) === -1) return false;
    }
    return true;
  });
}

function receiptTotals_(docs) {
  var totals = {};
  var missing = 0, receipts = 0;
  docs.forEach(function (d) {
    if (d.document_type !== 'Receipt') return;
    receipts += 1;
    if (d.receipt_amount_minor === null || d.receipt_amount_minor === undefined || d.receipt_amount_minor === '') { missing += 1; return; }
    var c = d.receipt_currency || 'MYR';
    if (!totals[c]) totals[c] = { currency: c, minor: 0, count: 0 };
    totals[c].minor += d.receipt_amount_minor;
    totals[c].count += 1;
  });
  return {
    receipts: receipts, missingAmount: missing,
    byCurrency: Object.keys(totals).sort().map(function (c) {
      return { currency: c, count: totals[c].count, minor: totals[c].minor, text: formatMoneyMinor_(totals[c].minor, c) };
    })
  };
}

function listDocuments_(ctx, filters) {
  var f = validateDocFilters_(filters);
  var all = loadAll_(ctx.ss);
  var idx = buildIndex_(all.tasks, all.docs, all.links, all.tags, all.categories);
  // include archived docs in docById for the explorer only when asked
  if (f.includeArchived) all.docs.forEach(function (d) { idx.docById[d.document_id] = d; });
  var cohort = documentCohort_(all.docs, f, idx, localDateOf_).sort(function (a, b) {
    var da = a.document_date || localDateOf_(a.created_at), db = b.document_date || localDateOf_(b.created_at);
    return da < db ? 1 : da > db ? -1 : (a.document_id < b.document_id ? -1 : 1);
  });
  var titles = entityTitles_(ctx.ss);
  var types = {};
  var tagFreq = {};
  cohort.forEach(function (d) {
    var k = d.document_type || 'Other';
    types[k] = (types[k] || 0) + 1;
    parseJsonArray_(d.tag_ids_json).forEach(function (id) { tagFreq[id] = (tagFreq[id] || 0) + 1; });
  });
  var start = (f.page - 1) * f.pageSize;
  return {
    filters: f, total: cohort.length, page: f.page, pages: Math.max(1, Math.ceil(cohort.length / f.pageSize)),
    rows: cohort.slice(start, start + f.pageSize).map(function (d) {
      var c = toClientDoc_(d, all.links, titles);
      var ts = effectiveDocTags_(d, idx);
      c.effectiveTags = Object.keys(ts).map(function (id) { return { id: id, via: ts[id] }; });
      return c;
    }),
    types: Object.keys(types).sort(function (a, b) { return types[b] - types[a]; }).map(function (k) { return { type: k, count: types[k] }; }),
    tagFrequency: Object.keys(tagFreq).sort(function (a, b) { return tagFreq[b] - tagFreq[a]; }).slice(0, 15)
      .map(function (id) { return { id: id, count: tagFreq[id] }; }),
    receipts: receiptTotals_(cohort),
    activityLinks: activityLinks_(all.tasks, f)
  };
}

/** Web links typed into an activity's Link field (shown alongside documents; not counted as documents). */
function activityLinks_(tasks, f) {
  if (f.types.length && f.types.indexOf('Link') === -1) return [];
  if (f.claimStatuses.length || f.currencies.length || f.receiptCategories.length || f.tagIds.length || f.linked === 'unlinked') return [];
  return tasks.filter(function (t) {
    if (t.archived_at || !t.meeting_url || !/^https?:\/\//i.test(t.meeting_url)) return false;
    if (f.search && (t.title + ' ' + t.meeting_url + ' ' + (t.venue || '')).toLowerCase().indexOf(f.search) === -1) return false;
    if (f.from || f.to) {
      var d = effectiveDate_(t);
      if (!d) return f.includeUndated;
      if ((f.from && d < f.from) || (f.to && d > f.to)) return false;
    }
    return true;
  }).sort(function (a, b) { return (effectiveDate_(b) || '') < (effectiveDate_(a) || '') ? -1 : 1; }).slice(0, 100)
    .map(function (t) { return { taskId: t.task_id, title: t.title, url: t.meeting_url, date: effectiveDate_(t) }; });
}

/* ===================== CSV export (metadata only) ===================== */

function csvLine_(cells) { return cells.map(csvField_).join(','); }

function exportFilteredCsv_(ctx, kind, filters, requestId) {
  oneOf_(kind, ['activities', 'documents'], 'Export type');
  validRequestId_(requestId);
  var now = localNow_();
  var lines = [];
  var tagNames = {};
  loadTags_(ctx.ss).rows.forEach(function (t) { tagNames[t.tag_id] = t.name; });
  var cats = {};
  readAll_(openTable_(ctx.ss, 'Categories')).forEach(function (c) { cats[c.category_id] = c.name; });
  if (kind === 'activities') {
    var year = parseInt(ctx.settings.selected_year, 10) || APP.DEFAULT_YEAR;
    var f = validateDashFilters_(Object.assign({}, filters || {}, { page: 1, pageSize: 100 }), now.date, year);
    var all = loadAll_(ctx.ss);
    var idx = buildIndex_(all.tasks, all.docs, all.links, all.tags, all.categories);
    var rows = sortRows_(activityCohort_(all.tasks, f, idx, now.date, now.time), f, idx).slice(0, 5000);
    lines.push(csvLine_(['Title', 'Type', 'Category', 'Horizon', 'Start date', 'Due/end date', 'All day', 'Start time', 'End time',
      'Venue', 'Link', 'Priority', 'Status', 'Overdue', 'Estimated minutes', 'Actual minutes', 'Tags (effective)', 'Attachments', 'Notes', 'Completed at']));
    rows.forEach(function (t) {
      var ts = effectiveTaskTags_(t, idx);
      lines.push(csvLine_([t.title, t.item_type, cats[t.category_id] || '', t.horizon, t.start_date, t.due_date, parseBool_(t.all_day) ? 'yes' : 'no',
        t.start_time, t.end_time, t.venue, t.meeting_url, t.priority, t.status, isOverdue_(t, now.date, now.time) ? 'yes' : 'no',
        t.estimated_minutes === null ? '' : t.estimated_minutes, t.actual_minutes === null ? '' : t.actual_minutes,
        Object.keys(ts).map(function (id) { return tagNames[id] || ''; }).join('; '), (idx.taskDocs[t.task_id] || []).length, t.notes, t.completed_at]));
    });
  } else {
    var res = listDocuments_(ctx, Object.assign({}, filters || {}, { page: 1, pageSize: 100 }));
    var df = validateDocFilters_(Object.assign({}, filters || {}, { page: 1, pageSize: 100 }));
    var all2 = loadAll_(ctx.ss);
    var idx2 = buildIndex_(all2.tasks, all2.docs, all2.links, all2.tags, all2.categories);
    var titles = entityTitles_(ctx.ss);
    var docs = documentCohort_(all2.docs, df, idx2, localDateOf_).slice(0, 5000);
    lines.push(csvLine_(['Title', 'File name / link', 'Type', 'Document date', 'Uploaded', 'Reference no', 'Sender', 'Tags', 'Linked activities',
      'Receipt amount', 'Currency', 'Vendor', 'Receipt category', 'Claim status', 'Notes']));
    docs.forEach(function (d) {
      var linked = (idx2.docTasks[d.document_id] || []).map(function (id) { return titles['task:' + id] || ''; }).join('; ');
      lines.push(csvLine_([d.title, d.original_filename || d.external_url, d.document_type, d.document_date, localDateOf_(d.created_at), d.reference_no,
        d.sender, parseJsonArray_(d.tag_ids_json).map(function (id) { return tagNames[id] || ''; }).join('; '), linked,
        formatMoneyMinor_(d.receipt_amount_minor, d.receipt_currency || 'MYR'), d.receipt_currency, d.receipt_vendor, d.receipt_category, d.claim_status, d.notes]));
    });
    if (res.receipts.byCurrency.length) {
      lines.push('');
      res.receipts.byCurrency.forEach(function (r) { lines.push(csvLine_(['Total ' + r.currency, r.count + ' receipts', '', '', '', '', '', '', '', r.text, r.currency])); });
      if (res.receipts.missingAmount) lines.push(csvLine_(['Receipts without amount', String(res.receipts.missingAmount)]));
    }
  }
  var csv = '﻿' + lines.join('\r\n');
  var name = 'LifePlanner ' + kind + ' export ' + now.date + ' ' + now.time.replace(':', '') + '.csv';
  var ref = withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'exportCsv', { k: kind, n: lines.length, d: now.date }, function () {
      var root = userProps_().getProperty(USER_PROP.ROOT_FOLDER_ID);
      var file = Drive.Files.create({ name: name, mimeType: 'text/csv', parents: [root] }, Utilities.newBlob(csv, 'text/csv', name));
      return { entityId: file.id, result: { fileId: file.id, rows: lines.length - 1 } };
    });
  });
  var meta = Drive.Files.get(ref.fileId, { fields: 'id,webViewLink' });
  return { url: meta.webViewLink, name: name, rows: ref.rows };
}
