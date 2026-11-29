'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { loadApp, wire } = require('./harness/load');

const rid = () => crypto.randomUUID();

function ready() {
  const ctx = loadApp();
  const r = wire(ctx.app.provisionWorkspace(wire({ displayName: 'Aisyah' }), rid()));
  assert.equal(r.ok, true, JSON.stringify(r.error));
  const cats = wire(ctx.app.listCategories({})).data;
  const cat = (n) => cats.find((c) => c.name === n).id;
  const act = (p) => {
    const res = wire(ctx.app.saveActivity(wire(p), rid()));
    assert.equal(res.ok, true, JSON.stringify(res.error));
    return res.data.activity;
  };
  const tag = (name) => wire(ctx.app.createTag(wire({ name }), rid())).data.tag.id;
  return Object.assign(ctx, { cat, act, tag });
}

const dash = (app, filters, drill) => {
  const r = wire(app.getDashboard(wire(filters || {}), drill ? wire(drill) : undefined));
  assert.equal(r.ok, true, JSON.stringify(r.error));
  return r.data;
};

/** A year of synthetic work activities used by several tests. */
function seed(ctx) {
  const { act, cat, tag } = ctx;
  const t = { a: tag('Alpha'), b: tag('Bravo'), c: tag('Charlie') };
  const ids = {};
  ids.three = act({ title: 'Ward round 3 tags', categoryId: cat('Ward Round'), startDate: '2027-03-02', startTime: '08:00', endTime: '10:00',
    tagIds: [t.a, t.b, t.c], attendanceStatus: 'attended', completionStatus: 'completed' }).id;
  ids.multi = act({ title: 'Conference 3 days', categoryId: cat('Conference'), startDate: '2027-03-30', endDate: '2027-04-01', allDay: true,
    tagIds: [t.a], attendanceStatus: 'attended', completionStatus: 'in_progress' }).id;
  ids.leave = act({ title: 'Annual leave', categoryId: cat('On Leave'), startDate: '2027-04-10', endDate: '2027-04-14', allDay: true }).id;
  ids.missed = act({ title: 'Missed talk', categoryId: cat('Talk'), startDate: '2027-05-05', startTime: '14:00', endTime: '14:45',
    attendanceStatus: 'not_attended', completionStatus: 'not_started' }).id;
  ids.meet = act({ title: 'Meeting', categoryId: cat('Meeting'), startDate: '2027-05-06', startTime: '09:00', endTime: '09:30',
    tagIds: [t.b], attendanceStatus: 'attended', completionStatus: 'completed' }).id;
  ids.cancel = act({ title: 'Cancelled workshop', categoryId: cat('Workshop'), startDate: '2027-06-01', attendanceStatus: 'cancelled', completionStatus: 'cancelled' }).id;
  ids.nocat = act({ title: 'Misc', startDate: '2027-06-02' }).id;
  ids.other = act({ title: 'Other year', categoryId: cat('Meeting'), startDate: '2026-06-02' }).id;
  return { t, ids };
}

test('unique totals: an activity with 3 tags counts once in total and once per tag; multi-day counted once', () => {
  const ctx = ready();
  const { t, ids } = seed(ctx);
  const d = dash(ctx.app, { year: 2027 });
  assert.equal(d.kpis.total, 7);
  assert.equal(d.charts.tagCountsOverlap, true);
  const tagCount = (id) => (d.charts.byTag.find((x) => x.tagId === id) || {}).count;
  assert.equal(tagCount(t.a), 2);
  assert.equal(tagCount(t.b), 2);
  assert.equal(tagCount(t.c), 1);
  assert.equal(new Set(d.charts.byTag.map((x) => x.tagId)).size, d.charts.byTag.length, 'no duplicate tag rows');
  assert.equal(new Set(d.charts.byCategory.map((x) => x.categoryId)).size, d.charts.byCategory.length, 'no duplicate category rows');
  assert.equal(d.charts.byCategory.reduce((s, x) => s + x.count, 0), 7, 'category bars sum to the unique total');
  // multi-day spans Mar–Apr but is one activity, bucketed by START month
  const month = (m) => d.charts.byMonth.find((x) => x.month === m).count;
  assert.equal(month('2027-03'), 2);
  assert.equal(month('2027-04'), 1, 'only the leave starts in April');
  assert.equal(d.charts.byMonth.length, 12, 'whole selected year on the axis');
  assert.equal(d.charts.monthBucket, 'start_month');
  // A window that only touches April still counts the March→April conference once.
  const apr = dash(ctx.app, { month: '2027-04' });
  assert.equal(apr.kpis.total, 2);
  assert.ok(apr.rows.items.some((x) => x.id === ids.multi));
  assert.equal(d.rows.total, 7);
});

test('attendance: On Leave (not applicable) is never "not attended"; future scheduled is never missed; KPIs as specified', () => {
  const ctx = ready();
  seed(ctx);
  ctx.act({ title: 'Future meeting', categoryId: ctx.cat('Meeting'), startDate: '2099-01-10' });
  const d = dash(ctx.app, { year: 2027 });
  assert.equal(d.kpis.not_attended, 1, 'only the explicitly not-attended talk');
  assert.equal(d.kpis.not_applicable_attendance, 1, 'leave is not applicable');
  assert.equal(d.kpis.not_applicable_completion, 1);
  assert.equal(d.kpis.attended, 3);
  assert.equal(d.kpis.cancelled, 1);
  assert.equal(d.kpis.completed, 2);
  assert.equal(d.kpis.in_progress, 1);
  assert.equal(d.kpis.incomplete, 3, 'not started + in progress');
  assert.equal(d.kpis.scheduled, 1, 'the uncategorised activity');
  const att = Object.fromEntries(d.charts.attendance.map((x) => [x.status, x]));
  assert.equal(att.not_attended.count, 1);
  assert.equal(att.not_applicable.count, 1);
  assert.equal(att.attended.pct, 42.9);
  assert.equal(d.charts.attendance.reduce((s, x) => s + x.count, 0), 7);
  assert.equal(d.charts.completion.reduce((s, x) => s + x.count, 0), 7);
  const future = dash(ctx.app, { year: 2099 });
  assert.equal(future.kpis.total, 1);
  assert.equal(future.kpis.scheduled, 1);
  assert.equal(future.kpis.not_attended, 0, 'future scheduled is not missed');
  assert.equal(future.kpis.needs_update, 0);
});

test('hours by category: timed same-day only; all-day and multi-day counted as untimed', () => {
  const ctx = ready();
  seed(ctx);
  ctx.act({ title: 'Long timed multi-day', categoryId: ctx.cat('Ward Round'), startDate: '2027-07-01', endDate: '2027-07-02', startTime: '08:00', endTime: '17:00' });
  const d = dash(ctx.app, { year: 2027 });
  const h = Object.fromEntries(d.charts.hoursByCategory.map((x) => [x.name, x]));
  assert.equal(h['Ward Round'].minutes, 120);
  assert.equal(h['Ward Round'].hours, 2);
  assert.equal(h['Ward Round'].count, 1);
  assert.equal(h.Talk.minutes, 45);
  assert.equal(h.Talk.hours, 0.8);
  assert.equal(h.Meeting.minutes, 30);
  assert.equal(d.charts.untimedCount, 5, 'conference, leave, workshop, misc, timed multi-day');
});

test('trend: per month for a selected year, per year across all years; default window is the current year', () => {
  const ctx = ready();
  seed(ctx);
  const y = dash(ctx.app, { year: 2027 });
  assert.equal(y.charts.trend.granularity, 'month');
  assert.equal(y.charts.trend.points.length, 12);
  assert.match(y.charts.trend.label, /2027/);
  const all = dash(ctx.app, { year: 'all' });
  assert.equal(all.kpis.total, 8);
  assert.equal(all.charts.trend.granularity, 'year');
  assert.deepEqual(all.charts.trend.points.map((p) => [p.key, p.count]), [['2026', 1], ['2027', 7]]);
  const def = dash(ctx.app, {});
  assert.equal(def.window.from, ctx.app.localNow_().date.slice(0, 4) + '-01-01');
  assert.equal(wire(ctx.app.getDashboard({ evil: 1 })).error.code, 'VALIDATION');
});

test('drill-down: every KPI card, category/tag/month bar and donut segment filters the detail rows to exactly its count', () => {
  const ctx = ready();
  seed(ctx);
  const base = { year: 2027 };
  const d = dash(ctx.app, base);
  for (const k of Object.keys(d.kpis)) {
    const r = dash(ctx.app, base, { kpi: k, pageSize: 500 });
    assert.equal(r.rows.total, d.kpis[k], 'kpi ' + k);
    assert.equal(r.kpis.total, d.kpis.total, 'charts stay on the cohort');
  }
  for (const c of d.charts.byCategory) assert.equal(dash(ctx.app, base, { categoryId: c.categoryId }).rows.total, c.count, 'category ' + c.name);
  assert.ok(d.charts.byCategory.some((c) => c.categoryId === '__none__' && c.name === 'No category'));
  for (const t of d.charts.byTag) assert.equal(dash(ctx.app, base, { tagId: t.tagId }).rows.total, t.count, 'tag ' + t.name);
  for (const m of d.charts.byMonth) assert.equal(dash(ctx.app, base, { startMonth: m.month }).rows.total, m.count, 'month ' + m.month);
  for (const s of d.charts.attendance) assert.equal(dash(ctx.app, base, { attendance: s.status }).rows.total, s.count, 'att ' + s.status);
  for (const s of d.charts.completion) assert.equal(dash(ctx.app, base, { completion: s.status }).rows.total, s.count, 'comp ' + s.status);
  const page = dash(ctx.app, base, { pageSize: 3, page: 3 });
  assert.equal(page.rows.items.length, 1);
  assert.equal(page.rows.pages, 3);
  const row = dash(ctx.app, base, { kpi: 'not_attended' }).rows.items[0];
  assert.equal(row.title, 'Missed talk');
  assert.equal(row.startTime, '14:00');
});

test('filters: tags any/all, categories and archived activities follow the shared cohort', () => {
  const ctx = ready();
  const { t, ids } = seed(ctx);
  assert.equal(dash(ctx.app, { year: 2027, tagIds: [t.a, t.b], tagMode: 'any' }).kpis.total, 3);
  assert.equal(dash(ctx.app, { year: 2027, tagIds: [t.a, t.b], tagMode: 'all' }).kpis.total, 1);
  assert.equal(dash(ctx.app, { year: 2027, categories: [ctx.cat('Meeting')] }).kpis.total, 1);
  const list = wire(ctx.app.listActivities({ year: 2027, pageSize: 500 })).data;
  assert.equal(list.total, dash(ctx.app, { year: 2027 }).kpis.total, 'Activities list and Dashboard agree');
  const a = wire(ctx.app.getActivity(ids.meet)).data;
  assert.equal(wire(ctx.app.archiveActivity(ids.meet, a.version, rid())).ok, true);
  assert.equal(dash(ctx.app, { year: 2027 }).kpis.total, 6, 'archived excluded by default');
  assert.equal(dash(ctx.app, { year: 2027, state: 'archived' }).kpis.total, 1);
});
