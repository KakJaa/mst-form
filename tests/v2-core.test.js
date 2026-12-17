'use strict';
/** v2.0 core: My Tasks, Activities, categories, references, tag merge, migration (in-memory Google fakes). */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { loadApp, wire } = require('./harness/load');

const rid = () => crypto.randomUUID();
function ready() {
  const ctx = loadApp();
  const r = wire(ctx.app.provisionWorkspace(wire({ displayName: 'Aisyah' }), rid()));
  assert.equal(r.ok, true, JSON.stringify(r.error));
  const today = ctx.app.localNow_().date;
  const add = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const cat = (name) => r.data.categories.find((c) => c.name === name);
  return Object.assign(ctx, { boot: r.data, today, add, cat });
}
const ok = (res) => { const w = wire(res); assert.equal(w.ok, true, JSON.stringify(w.error)); return w.data; };
const err = (res) => { const w = wire(res); assert.equal(w.ok, false, 'expected failure'); return w.error; };

/* ---------------- Categories ---------------- */
test('14 official categories (alphabetical) with official colours; empty tag library', () => {
  const { boot } = ready();
  const expected = [['Meeting', '#597DBA'], ['Talk', '#9575CD'], ['Briefing', '#00897B'], ['Ward Round', '#E57373'], ['Workshop', '#D99342'],
    ['Online CME', '#5C6BC0'], ['Online Class', '#26A69A'], ['Conference', '#8E548D'], ['Food Tasting', '#E58B49'], ['Pantry Audit', '#78909C'],
    ['Enteral Nutrition Audit', '#558B2F'], ['Hospital Coverage', '#C75B7A'], ['On Leave', '#90A4AE'], ['Catering', '#A1887F']];
  expected.sort((a, b) => a[0].localeCompare(b[0]));
  assert.deepEqual(boot.categories.map((c) => [c.name, c.color]), expected);
  assert.equal(boot.tags.length, 0);
  assert.equal(boot.app.edition, 'Work Management Edition');
});

test('category manager: create dedupes, rename/recolour keeps ID, reorder, archive/reactivate, merge re-points records', () => {
  const { app, cat } = ready();
  const created = ok(app.createCategory(wire({ name: 'Research', color: '#123456', icon: 'book' }), rid()));
  assert.equal(created.status, 'created');
  assert.equal(ok(app.createCategory(wire({ name: '  research ', color: '#123456', icon: 'book' }), rid())).status, 'existing');
  const id = created.id;
  const r = created.categories.find((c) => c.id === id);
  const upd = ok(app.updateCategory(id, wire({ name: 'Research Work', color: '#654321', icon: 'book' }), r.version, rid()));
  const r2 = upd.categories.find((c) => c.id === id);
  assert.equal(r2.name, 'Research Work');
  assert.equal(r2.color, '#654321');
  assert.equal(err(app.updateCategory(id, wire({ name: 'X', color: '#654321', icon: 'book' }), r.version, rid())).code, 'CONFLICT');
  // always alphabetical (no manual ordering)
  const names = ok(app.listCategories(wire({}))).map((c) => c.name);
  assert.deepEqual(names, names.slice().sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })));
  // merge Talk -> Meeting moves an activity
  const act = ok(app.saveActivity(wire({ title: 'Grand round talk', categoryId: cat('Talk').id, startDate: '2027-03-02' }), rid())).activity;
  const m = ok(app.mergeCategories(cat('Talk').id, cat('Meeting').id, rid()));
  assert.equal(m.moved, 1);
  assert.equal(ok(app.getActivity(act.id)).categoryId, cat('Meeting').id);
  assert.ok(!m.categories.some((c) => c.id === cat('Talk').id && !c.archived), 'merged source no longer active');
  // archive + reactivate
  const v = ok(app.listCategories(wire({ includeArchived: true }))).find((c) => c.id === id).version;
  const a = ok(app.archiveCategory(id, v, rid())).categories.find((c) => c.id === id);
  assert.equal(a.archived, true);
  assert.equal(err(app.saveActivity(wire({ title: 'x', categoryId: id, startDate: '2027-03-02' }), rid())).code, 'VALIDATION', 'archived category not selectable');
  assert.equal(ok(app.reactivateCategory(id, a.version, rid())).categories.find((c) => c.id === id).archived, false);
});

test('delete category: only when no record (incl. archived/deleted) uses it; otherwise merge first', () => {
  const { app } = ready();
  const c = ok(app.createCategory(wire({ name: 'Typo Categry', color: '#123456', icon: 'tag' }), rid()));
  const cat = c.categories.find((x) => x.id === c.id);
  // used by a deleted activity -> refused
  const a = ok(app.saveActivity(wire({ title: 'x', categoryId: cat.id, startDate: '2027-01-05' }), rid())).activity;
  ok(app.deleteActivity(a.id, a.version, rid()));
  const e = err(app.deleteCategory(cat.id, cat.version, rid()));
  assert.equal(e.code, 'VALIDATION');
  assert.match(e.message, /used by 1 record/);
  ok(app.deleteActivityPermanently(a.id, a.version + 1, rid()));
  assert.equal(err(app.deleteCategory(cat.id, 99, rid())).code, 'CONFLICT');
  const after = ok(app.deleteCategory(cat.id, cat.version, rid()));
  assert.ok(!after.categories.some((x) => x.id === cat.id));
  assert.equal(after.categories.length, 14);
  assert.equal(err(app.deleteCategory(cat.id, cat.version, rid())).code, 'NOT_FOUND');
});

/* ---------------- My Tasks ---------------- */
test('My Tasks sections: overdue / today / upcoming / unscheduled / completed; progress = completed due today ÷ due today', () => {
  const { app, today, add } = ready();
  const mk = (p) => ok(app.saveTask(wire(p), rid())).task;
  mk({ title: 'Overdue report', dueDate: add(today, -2) });
  const t1 = mk({ title: 'Submit minutes', dueDate: today });
  mk({ title: 'Prepare slides', dueDate: today });
  mk({ title: 'Cancelled today', dueDate: today, status: 'cancelled' });
  mk({ title: 'Plan audit', dueDate: add(today, 3) });
  mk({ title: 'Someday idea', unscheduled: true });
  let d = ok(app.listMyTasks(wire({})));
  assert.deepEqual(d.overdue.map((t) => t.title), ['Overdue report']);
  assert.deepEqual(d.today.map((t) => t.title).sort(), ['Prepare slides', 'Submit minutes']);
  assert.deepEqual(d.upcoming.map((t) => t.title), ['Plan audit']);
  assert.deepEqual(d.unscheduled.map((t) => t.title), ['Someday idea']);
  assert.deepEqual(d.progress, { total: 2, completed: 0, remaining: 2, percent: 0 }, 'cancelled excluded from denominator');
  const done = ok(app.setTaskStatus(t1.id, 'completed', {}, t1.version, rid()));
  assert.deepEqual(done.progress, { total: 2, completed: 1, remaining: 1, percent: 50 });
  d = ok(app.listMyTasks(wire({})));
  assert.deepEqual(d.completed.map((t) => t.title), ['Submit minutes']);
  assert.equal(d.today.length, 1);
  // undo
  ok(app.setTaskStatus(t1.id, 'pending', {}, done.task.version, rid()));
  assert.equal(ok(app.listMyTasks(wire({}))).progress.completed, 0);
});

test('task validation: due date required unless unscheduled; start ≤ due; no horizon stored', () => {
  const { app, world, today, add } = ready();
  assert.equal(err(app.saveTask(wire({ title: 'No date' }), rid())).code, 'VALIDATION');
  assert.equal(err(app.saveTask(wire({ title: 'Bad', startDate: add(today, 2), dueDate: today }), rid())).code, 'VALIDATION');
  assert.equal(err(app.saveTask(wire({ title: 'x', dueDate: today, horizon: 'week' }), rid())).code, 'VALIDATION', 'horizon field removed');
  const t = ok(app.saveTask(wire({ title: 'Timed', dueDate: today, dueTime: '15:30' }), rid())).task;
  assert.equal(t.dueTime, '15:30');
  const ss = app.SpreadsheetApp.openById(world.userProps['alice@example.com'].LP_SPREADSHEET_ID);
  const row = app.readAll_(app.openTable_(ss, 'Tasks')).find((x) => x.task_id === t.id);
  assert.equal(row.horizon, '');
});

test('retry with the same request ID creates one task; reschedule moves the same task; archive/delete/restore/permanent delete', () => {
  const { app, today, add } = ready();
  const id = rid();
  const a = ok(app.saveTask(wire({ title: 'Once', dueDate: today }), id)).task;
  const b = ok(app.saveTask(wire({ title: 'Once', dueDate: today }), id)).task;
  assert.equal(a.id, b.id);
  assert.equal(ok(app.listMyTasks(wire({}))).today.length, 1);
  const moved = ok(app.rescheduleTask(a.id, wire({ dueDate: add(today, 1) }), a.version, rid())).task;
  assert.equal(moved.id, a.id);
  assert.equal(moved.dueDate, add(today, 1));
  const un = ok(app.rescheduleTask(a.id, wire({ unscheduled: true }), moved.version, rid())).task;
  assert.equal(un.unscheduled, true);
  assert.equal(err(app.deleteTaskPermanently(a.id, un.version, rid())).code, 'VALIDATION', 'must archive/delete first');
  const del = ok(app.deleteTask(a.id, un.version, rid())).task;
  assert.equal(ok(app.listMyTasks(wire({}))).unscheduled.length, 0);
  assert.equal(ok(app.listArchivedTasks(wire({}))).items[0].deleted, true);
  const back = ok(app.undeleteTask(a.id, del.version, rid())).task;
  assert.equal(ok(app.listMyTasks(wire({}))).unscheduled.length, 1);
  const arch = ok(app.archiveTask(a.id, back.version, rid())).task;
  ok(app.deleteTaskPermanently(a.id, arch.version, rid()));
  assert.equal(ok(app.listArchivedTasks(wire({}))).total, 0);
  assert.equal(err(app.getTask(a.id)).code, 'NOT_FOUND');
});

test('tasks carry multiple reference URLs; non-http links refused', () => {
  const { app, today } = ready();
  const t = ok(app.saveTask(wire({ title: 'With links', dueDate: today, references: [
    { label: 'Form', url: 'https://forms.gle/abc' }, { label: '', url: 'https://moh.gov.my/x' }, { label: 'dup', url: 'https://forms.gle/abc' }] }), rid())).task;
  assert.equal(t.references.length, 2, 'duplicate URL ignored');
  assert.equal(t.references[1].label, 'moh.gov.my', 'default label = host');
  assert.equal(err(app.saveTask(wire({ title: 'bad', dueDate: today, references: [{ url: 'javascript:alert(1)' }] }), rid())).code, 'VALIDATION');
  const after = ok(app.addReference('task', t.id, wire({ label: 'Drive', url: 'https://drive.google.com/x' }), rid()));
  assert.equal(after.length, 3);
  const removed = ok(app.removeReference(after[0].id, rid()));
  assert.equal(removed.length, 2);
  assert.equal(err(app.addReference('task', 'nonexistent-id-123', wire({ url: 'https://a.b' }), rid())).code, 'NOT_FOUND');
});

test('filters: search, category, tag Any/All, priority', () => {
  const { app, today, cat } = ready();
  const ta = ok(app.createTag(wire({ name: 'Audit' }), rid())).tag;
  const tb = ok(app.createTag(wire({ name: 'Urgent' }), rid())).tag;
  ok(app.saveTask(wire({ title: 'Pantry check', dueDate: today, categoryId: cat('Pantry Audit').id, tagIds: [ta.id, tb.id], priority: 'high' }), rid()));
  ok(app.saveTask(wire({ title: 'Read article', dueDate: today, tagIds: [ta.id] }), rid()));
  const n = (f) => { const d = ok(app.listMyTasks(wire(f))); return d.today.length; };
  assert.equal(n({ search: 'pantry' }), 1);
  assert.equal(n({ categories: [cat('Pantry Audit').id] }), 1);
  assert.equal(n({ tagIds: [ta.id, tb.id], tagMode: 'any' }), 2);
  assert.equal(n({ tagIds: [ta.id, tb.id], tagMode: 'all' }), 1);
  assert.equal(n({ priorities: ['high'] }), 1);
});

/* ---------------- Activities ---------------- */
test('activities: separate attendance and completion; On Leave defaults to not applicable; multi-day validation', () => {
  const { app, cat } = ready();
  const m = ok(app.saveActivity(wire({ title: 'Unit meeting', categoryId: cat('Meeting').id, startDate: '2027-02-01', startTime: '09:00', endTime: '10:30', venue: 'Bilik Dietetik' }), rid())).activity;
  assert.equal(m.attendanceStatus, 'scheduled');
  assert.equal(m.completionStatus, 'not_started');
  const leave = ok(app.saveActivity(wire({ title: 'Annual leave', categoryId: cat('On Leave').id, startDate: '2027-02-10', endDate: '2027-02-12', allDay: true }), rid())).activity;
  assert.equal(leave.attendanceStatus, 'not_applicable');
  assert.equal(leave.completionStatus, 'not_applicable');
  assert.equal(leave.endDate, '2027-02-12');
  const s = ok(app.setActivityStatus(m.id, 'attended', 'in_progress', m.version, rid())).activity;
  assert.equal(s.attendanceStatus, 'attended');
  assert.equal(s.completionStatus, 'in_progress');
  assert.equal(err(app.setActivityStatus(m.id, 'maybe', null, s.version, rid())).code, 'VALIDATION');
  assert.equal(err(app.saveActivity(wire({ title: 'bad', startDate: '2027-02-05', endDate: '2027-02-04' }), rid())).code, 'VALIDATION');
  assert.equal(err(app.saveActivity(wire({ title: 'bad', startDate: '2027-02-05', startTime: '10:00', endTime: '09:00' }), rid())).code, 'VALIDATION');
  assert.equal(err(app.saveActivity(wire({ title: 'no date' }), rid())).code, 'VALIDATION');
});

test('activities list: overlap window, combined filters, sort, pagination, lifecycle states', () => {
  const { app, cat } = ready();
  const tag = ok(app.createTag(wire({ name: 'CME' }), rid())).tag;
  const mk = (p) => ok(app.saveActivity(wire(p), rid())).activity;
  mk({ title: 'Jan conf', categoryId: cat('Conference').id, startDate: '2027-01-30', endDate: '2027-02-02', allDay: true });
  const cme = mk({ title: 'Feb CME', categoryId: cat('Online CME').id, startDate: '2027-02-15', tagIds: [tag.id], attendanceStatus: 'attended', completionStatus: 'completed' });
  mk({ title: 'Mar ward', categoryId: cat('Ward Round').id, startDate: '2027-03-03', references: [{ url: 'https://example.org' }] });
  const list = (f) => ok(app.listActivities(wire(f)));
  assert.deepEqual(list({ month: '2027-02' }).items.map((a) => a.title).sort(), ['Feb CME', 'Jan conf'], 'multi-day overlaps February once');
  assert.equal(list({ month: '2027-01' }).total, 1);
  assert.equal(list({ year: 2027, categories: [cat('Online CME').id], attendance: ['attended'], completion: ['completed'] }).total, 1);
  assert.equal(list({ tagIds: [tag.id] }).items[0].id, cme.id);
  assert.equal(list({ hasLinks: true }).items[0].title, 'Mar ward');
  assert.equal(list({ search: 'ward' }).total, 1);
  assert.deepEqual(list({ sort: 'date_asc' }).items.map((a) => a.title), ['Jan conf', 'Feb CME', 'Mar ward']);
  const p = list({ sort: 'date_asc', page: 2, pageSize: 2 });
  assert.equal(p.pages, 2);
  assert.deepEqual(p.items.map((a) => a.title), ['Mar ward']);
  ok(app.archiveActivity(cme.id, cme.version, rid()));
  assert.equal(list({}).total, 2);
  assert.equal(list({ state: 'archived' }).total, 1);
  const r = ok(app.restoreActivity(cme.id, cme.version + 1, rid())).activity;
  const dl = ok(app.deleteActivity(r.id, r.version, rid())).activity;
  assert.equal(list({ state: 'deleted' }).total, 1);
  ok(app.deleteActivityPermanently(dl.id, dl.version, rid()));
  assert.equal(list({ state: 'all' }).total, 2);
});

test('activities are not My Tasks; activity retry is idempotent', () => {
  const { app } = ready();
  const id = rid();
  const a = ok(app.saveActivity(wire({ title: 'Briefing', startDate: '2027-04-01' }), id)).activity;
  const b = ok(app.saveActivity(wire({ title: 'Briefing', startDate: '2027-04-01' }), id)).activity;
  assert.equal(a.id, b.id);
  assert.equal(ok(app.listActivities(wire({}))).total, 1);
  const t = ok(app.listMyTasks(wire({})));
  assert.equal(t.today.length + t.upcoming.length + t.unscheduled.length, 0);
});

/* ---------------- Tags ---------------- */
test('tags: duplicates prevented case/space-insensitively; merge rewrites records and keeps alias', () => {
  const { app } = ready();
  const a = ok(app.createTag(wire({ name: 'Quality Audit' }), rid()));
  assert.equal(a.status, 'created');
  assert.equal(ok(app.createTag(wire({ name: '  quality   audit ' }), rid())).status, 'existing');
  const b = ok(app.createTag(wire({ name: 'QA' }), rid())).tag;
  const act = ok(app.saveActivity(wire({ title: 'Audit visit', startDate: '2027-05-05', tagIds: [b.id, a.tag.id] }), rid())).activity;
  ok(app.mergeTags(b.id, a.tag.id, rid()));
  const after = ok(app.getActivity(act.id));
  assert.deepEqual(after.tagIds, [a.tag.id], 'merged tag replaced and de-duplicated');
  const lib = ok(app.listTags(wire({ withUsage: true })));
  assert.equal(lib.length, 1);
  assert.ok(lib[0].aliases.map((x) => x.toLowerCase()).includes('qa'));
  assert.equal(lib[0].usage.activities, 1);
  assert.equal(ok(app.createTag(wire({ name: 'qa' }), rid())).status, 'existing', 'alias resolves to merged tag');
});

/* ---------------- Isolation ---------------- */
test('TWO-ACCOUNT ISOLATION for activities, references and categories', () => {
  const { app, world, cat } = ready();
  const a = ok(app.saveActivity(wire({ title: 'Private', startDate: '2027-02-01', references: [{ url: 'https://a.example' }] }), rid())).activity;
  world.currentUser = 'bob@example.com';
  ok(app.provisionWorkspace(wire({ displayName: 'Bob' }), rid()));
  assert.equal(err(app.getActivity(a.id)).code, 'NOT_FOUND');
  assert.equal(err(app.listReferences('activity', a.id)).code, 'NOT_FOUND');
  assert.equal(err(app.removeReference(a.references[0].id, rid())).code, 'NOT_FOUND');
  assert.equal(ok(app.listActivities(wire({}))).total, 0);
  assert.equal(err(app.updateCategory(cat('Meeting').id, wire({ name: 'Hacked', color: '#000000', icon: 'tag' }), 1, rid())).code, 'NOT_FOUND');
});

/* ---------------- Migration (v1 -> v2) ---------------- */
function makeV1Rows(ctx) {
  // Mimic the two rows in the user's live v1 workbook: a planner task and an event.
  const { app, world } = ctx;
  const ss = app.SpreadsheetApp.openById(world.userProps['alice@example.com'].LP_SPREADSHEET_ID);
  const t = app.openTable_(ss, 'Tasks');
  const base = { series_id: '', original_slot_key: '', parent_goal_id: '', tag_ids_json: '[]', project: '', end_time: '', start_time: '',
    estimated_minutes: null, actual_minutes: null, completion_notes: '', reminder_offset_minutes: null, archived_at: '', version: 1,
    created_at: '2026-11-01T01:00:00.000Z', updated_at: '2026-11-01T01:00:00.000Z', notes: '', priority: 'normal', category_id: '',
    description: '', due_time: '', project_id: '', project_task_id: '', activity_id: '', migrated_to: '', deleted_at: '', completed_at: '' };
  app.appendRecords_(t, [
    Object.assign({}, base, { task_id: 'legacy-task-0001', title: 'Daftar aktiviti kualiti setup', item_type: 'task', horizon: 'week',
      start_date: '2026-11-20', due_date: '2026-11-20', all_day: true, status: 'pending', venue: '', meeting_url: '' }),
    Object.assign({}, base, { task_id: 'legacy-event-0001', title: 'meeting Dietetik', item_type: 'event', horizon: 'day',
      start_date: '2026-11-25', due_date: '2026-11-25', all_day: false, start_time: '09:00', end_time: '11:00', status: 'completed',
      venue: 'Bilik Mesyuarat', meeting_url: 'https://meet.google.com/abc-defg-hij' })
  ]);
  return ss;
}

test('migration: review lists legacy rows; nothing moves without approval; backup first; IDs, files, links kept; repeatable', () => {
  const ctx = ready();
  const { app, world } = ctx;
  const ss = makeV1Rows(ctx);
  // attach a document to the legacy event before migrating
  const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), crypto.randomBytes(50)]);
  ok(app.uploadDocument(wire({ filename: 'minit.pdf', mimeType: 'application/pdf', size: PDF.length, linkType: 'task', linkId: 'legacy-event-0001' }), PDF.toString('base64'), rid()));
  const boot = ok(app.getBootstrap());
  assert.equal(boot.migration.pending, 2);
  const review = ok(app.getMigrationReview());
  assert.deepEqual(review.items.map((i) => [i.id, i.proposed]).sort(), [['legacy-event-0001', 'activity'], ['legacy-task-0001', 'task']]);
  assert.equal(ok(app.listActivities(wire({}))).total, 0, 'nothing moved before approval');
  const copiesBefore = Object.keys(world.files).length;
  const res = ok(app.applyMigration(wire([{ id: 'legacy-task-0001', module: 'task' }, { id: 'legacy-event-0001', module: 'activity' }]), rid()));
  assert.deepEqual(res.counts, { activities: 1, tasks: 1, skipped: 0 });
  assert.equal(res.status.pending, 0);
  assert.ok(Object.keys(world.files).length > copiesBefore, 'backup copy created');
  const act = ok(app.getActivity('legacy-event-0001'));
  assert.equal(act.title, 'meeting Dietetik');
  assert.equal(act.attendanceStatus, 'attended');
  assert.equal(act.completionStatus, 'completed');
  assert.equal(act.venue, 'Bilik Mesyuarat');
  assert.equal(act.attachments.length, 1, 'file link carried over without copying');
  assert.equal(act.references[0].url, 'https://meet.google.com/abc-defg-hij');
  const task = ok(app.getTask('legacy-task-0001'));
  assert.equal(task.title, 'Daftar aktiviti kualiti setup');
  assert.equal(task.dueDate, '2026-11-20');
  // legacy rows are kept, not deleted
  const rows = app.readAll_(app.openTable_(ss, 'Tasks'));
  assert.equal(rows.find((r) => r.task_id === 'legacy-event-0001').migrated_to, 'activity');
  assert.equal(rows.length, 2);
  // re-running is safe
  const again = ok(app.applyMigration(wire([{ id: 'legacy-event-0001', module: 'activity' }]), rid()));
  assert.deepEqual(again.counts, { activities: 0, tasks: 0, skipped: 1 });
  assert.equal(ok(app.listActivities(wire({}))).total, 1);
  assert.equal(ok(app.getMigrationReview()).items.length, 0);
  assert.equal(err(app.applyMigration(wire([{ id: 'legacy-task-0001', module: 'nutrifollow' }]), rid())).code, 'VALIDATION');
});

test('schema v2 workbook upgrade keeps user categories in use and archives unused lifestyle defaults', () => {
  const ctx = ready();
  const { app, world } = ctx;
  const ss = app.SpreadsheetApp.openById(world.userProps['alice@example.com'].LP_SPREADSHEET_ID);
  const cats = app.openTable_(ss, 'Categories');
  app.appendRecords_(cats, [
    { category_id: 'legacy-cat-health', name: 'Health & Fitness', normalized_name: 'health & fitness', icon: 'heart', color: '#AA0000', sort_order: 50, active: true, created_at: '', updated_at: '', version: 1 },
    { category_id: 'legacy-cat-work', name: 'Work', normalized_name: 'work', icon: 'briefcase', color: '#00AA00', sort_order: 51, active: true, created_at: '', updated_at: '', version: 1 }
  ]);
  makeV1Rows(ctx);
  const t = app.openTable_(ss, 'Tasks');
  const row = app.readAll_(t).find((r) => r.task_id === 'legacy-task-0001');
  app.updateRecordCells_(t, row._row, { category_id: 'legacy-cat-work' });
  app.writeSettings_(ss, { schema_version: '2' });
  const boot = ok(app.getBootstrap());
  assert.equal(boot.workspace.schemaVersion, 4);
  const work = boot.categories.find((c) => c.id === 'legacy-cat-work');
  const health = boot.categories.find((c) => c.id === 'legacy-cat-health');
  assert.equal(work.archived, false, 'category in use is kept active');
  assert.equal(health.archived, true, 'unused lifestyle default archived (reversible)');
  assert.equal(boot.categories.filter((c) => c.name === 'Meeting').length, 1, 'no duplicate seeding');
  assert.equal(app.readAll_(t).length, 2, 'no rows removed');
});

/* ---------------- Dashboard counts My Tasks too (v2.2) ---------------- */
test('dashboard includes tasks with the same category/tag filters; attendance stays activity-only', () => {
  const { app, cat } = ready();
  const ft = cat('Food Tasting').id;
  const tag = ok(app.createTag(wire({ name: 'Uji rasa' }), rid())).tag;
  ok(app.saveTask(wire({ title: 'Uji Rasa diet LSD', dueDate: '2027-03-01', categoryId: ft, tagIds: [tag.id] }), rid()));
  const t2 = ok(app.saveTask(wire({ title: 'Uji rasa HD diet', dueDate: '2027-03-02', categoryId: ft, tagIds: [tag.id] }), rid())).task;
  ok(app.setTaskStatus(t2.id, 'completed', {}, t2.version, rid()));
  ok(app.saveTask(wire({ title: 'Undated tasting', unscheduled: true, categoryId: ft, tagIds: [tag.id] }), rid()));
  ok(app.saveTask(wire({ title: 'Other task', dueDate: '2027-03-03' }), rid()));
  ok(app.saveActivity(wire({ title: 'Tasting session', categoryId: ft, startDate: '2027-03-05', attendanceStatus: 'attended' }), rid()));

  const d = ok(app.getDashboard(wire({ year: 2027, categories: [ft] }), null));
  assert.equal(d.kpis.total, 3, '2 dated tasks + 1 activity in Food Tasting');
  assert.equal(d.kpis.tasks, 2);
  assert.equal(d.kpis.activities, 1);
  assert.equal(d.kpis.completed, 1, 'completed task counts as completed');
  assert.equal(d.kpis.attended, 1);
  assert.equal(d.undatedTasks, 1, 'unscheduled task reported separately when a period applies');
  assert.equal(d.charts.byCategory[0].count, 3);
  assert.equal(d.charts.byTag.find((x) => x.name === 'Uji rasa').count, 2);
  assert.equal(d.charts.attendance.find((x) => x.status === 'attended').pct, 100, 'attendance % over activities only');
  // tag filter alone
  assert.equal(ok(app.getDashboard(wire({ year: 2027, tagIds: [tag.id] }), null)).kpis.total, 2);
  // Show: activities / tasks
  assert.equal(ok(app.getDashboard(wire({ year: 2027, categories: [ft], include: 'activities' }), null)).kpis.total, 1);
  assert.equal(ok(app.getDashboard(wire({ year: 2027, categories: [ft], include: 'tasks' }), null)).kpis.total, 2);
  // attendance filter implies activities
  assert.equal(ok(app.getDashboard(wire({ year: 2027, categories: [ft], attendance: ['attended'] }), null)).kpis.total, 1);
  // all years includes the unscheduled task
  assert.equal(ok(app.getDashboard(wire({ year: 'all', categories: [ft] }), null)).kpis.total, 4);
  // drill-down to tasks returns task rows; counts match the card
  const drill = ok(app.getDashboard(wire({ year: 2027, categories: [ft] }), wire({ kpi: 'tasks' })));
  assert.equal(drill.rows.total, 2);
  assert.ok(drill.rows.items.every((x) => x.kind === 'task' && x.id && !x.id.startsWith('task:')));
  assert.equal(err(app.getDashboard(wire({ include: 'everything' }), null)).code, 'VALIDATION');
});

test('My Tasks list: files and links are counted separately (link documents count as links)', () => {
  const { app, today } = ready();
  const t = ok(app.saveTask(wire({ title: 'Ujirasa low VITK', dueDate: today, references: [{ label: 'borang', url: 'https://forms.gle/x' }] }), rid())).task;
  ok(app.addLinkDocument(wire({ url: 'https://docs.google.com/document/d/abc', linkType: 'task', linkId: t.id }), rid()));
  const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), crypto.randomBytes(40)]);
  ok(app.uploadDocument(wire({ filename: 'menu.pdf', mimeType: 'application/pdf', size: PDF.length, linkType: 'task', linkId: t.id }), PDF.toString('base64'), rid()));
  const row = ok(app.listMyTasks(wire({}))).today.find((x) => x.id === t.id);
  assert.equal(row.attachments, 1, 'one uploaded file');
  assert.equal(row.linkCount, 2, 'reference link + link saved as a document');
});

test('layout colour style is a validated per-user setting (classic default)', () => {
  const { app, boot } = ready();
  assert.equal(boot.profile.style, 'classic');
  assert.deepEqual(boot.styles, ['classic', 'blocks', 'bold']);
  const p = ok(app.saveSettings(wire({ style: 'blocks' }), rid(), boot.profile.settingsVersion));
  assert.equal(p.style, 'blocks');
  assert.equal(ok(app.getBootstrap()).profile.style, 'blocks');
  assert.equal(err(app.saveSettings(wire({ style: 'neon' }), rid(), p.settingsVersion)).code, 'VALIDATION');
});

test('move a task to Activities: same id, details, links, files and time follow; leaves My Tasks; shows in Calendar', () => {
  const { app, cat } = ready();
  const tag = ok(app.createTag(wire({ name: 'Uji rasa' }), rid())).tag;
  const t = ok(app.saveTask(wire({ title: 'Uji rasa HD diet', dueDate: '2027-03-10', dueTime: '10:00', categoryId: cat('Food Tasting').id,
    tagIds: [tag.id], description: 'Menu baru', references: [{ label: 'borang', url: 'https://forms.gle/x' }] }), rid())).task;
  ok(app.addLinkDocument(wire({ url: 'https://docs.google.com/document/d/abc', linkType: 'task', linkId: t.id }), rid()));
  ok(app.addManualTime('task', t.id, wire({ date: '2027-03-10', startTime: '10:00', endTime: '10:30' }), rid()));
  assert.equal(err(app.convertTaskToActivity(t.id, wire({ startTime: '11:00', endTime: '10:00' }), t.version, rid())).code, 'VALIDATION');
  assert.equal(err(app.convertTaskToActivity(t.id, wire({}), 99, rid())).code, 'CONFLICT', 'stale version');
  const a = ok(app.convertTaskToActivity(t.id, wire({ startTime: '10:00', endTime: '11:30' }), t.version, rid())).activity;
  assert.equal(a.id, t.id, 'same id');
  assert.equal(a.title, 'Uji rasa HD diet');
  assert.equal(a.startDate, '2027-03-10');
  assert.equal(a.startTime, '10:00');
  assert.equal(a.categoryId, cat('Food Tasting').id);
  assert.deepEqual(a.tagIds, [tag.id]);
  assert.equal(a.attendanceStatus, 'scheduled');
  assert.equal(a.references.length, 1);
  assert.equal(a.attachments.length, 1, 'link document follows');
  assert.equal(ok(app.getTimeLog('activity', t.id)).totals.manualSeconds, 1800, 'time sessions follow');
  const mt = ok(app.listMyTasks(wire({})));
  assert.ok(![].concat(mt.overdue, mt.today, mt.upcoming, mt.unscheduled, mt.completed).some((x) => x.id === t.id), 'left My Tasks');
  const cal = ok(app.getCalendarMonth('2027-03', {}, {}));
  assert.ok(cal.items.some((x) => x.id === t.id), 'appears in the Calendar');
  assert.equal(err(app.convertTaskToActivity(t.id, wire({}), t.version + 1, rid())).code, 'NOT_FOUND', 'cannot move twice');
  // unscheduled task needs a date
  const u = ok(app.saveTask(wire({ title: 'Someday', unscheduled: true }), rid())).task;
  assert.equal(err(app.convertTaskToActivity(u.id, wire({}), u.version, rid())).code, 'VALIDATION');
  assert.equal(ok(app.convertTaskToActivity(u.id, wire({ date: '2027-04-01', allDay: true }), u.version, rid())).activity.allDay, true);
});
