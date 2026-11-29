'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { loadApp, wire } = require('./harness/load');

const rid = () => crypto.randomUUID();
const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), crypto.randomBytes(200)]);

function ready(user) {
  const ctx = loadApp();
  if (user) ctx.world.currentUser = user;
  const r = wire(ctx.app.provisionWorkspace(wire({ displayName: 'Aisyah' }), rid()));
  assert.equal(r.ok, true, JSON.stringify(r.error));
  const today = ctx.app.localNow_().date;
  const day = (n) => ctx.app.addDaysIso_(today, n);
  return Object.assign(ctx, { today, day });
}
const ok = (r) => { r = wire(r); assert.equal(r.ok, true, JSON.stringify(r.error)); return r.data; };
const err = (r) => { r = wire(r); assert.equal(r.ok, false, 'expected an error'); return r.error; };
const mkProject = (app, extra) => ok(app.saveProject(wire(Object.assign({ name: 'Audit Q1', status: 'active' }, extra || {})), rid())).project;
const mkTask = (app, pid, extra) => ok(app.saveProjectTask(pid, wire(Object.assign({ title: 'Draft checklist' }, extra || {})), rid())).task;

test('pure: progress formula excludes cancelled/archived/deleted; null with no tasks', () => {
  const { app } = loadApp();
  assert.equal(app.projectProgress_([]), null);
  const rows = [
    { status: 'pending', progress: 50 }, { status: 'completed', progress: 20 }, // completed counts as 100
    { status: 'cancelled', progress: 0 }, { status: 'pending', progress: 0, archived_at: 'x' }, { status: 'pending', progress: 0, deleted_at: 'x' }
  ];
  assert.equal(app.projectProgress_(rows), 75);
  assert.equal(app.projectProgress_([{ status: 'cancelled', progress: 10 }]), null);
  assert.equal(app.projectProgress_([{ status: 'in_progress', progress: 33 }, { status: 'pending', progress: 0 }, { status: 'pending', progress: 0 }]), 11);
});

test('pure: dependency cycle detection and overdue rule', () => {
  const { app } = loadApp();
  const g = { b: ['c'], c: [] };
  assert.equal(app.dependencyCycle_(g, 'a', ['b']), false);
  assert.equal(app.dependencyCycle_({ b: ['c'], c: ['a'] }, 'a', ['b']), true);
  assert.equal(app.dependencyCycle_({}, 'a', ['a']), true);
  assert.equal(app.isPTaskOverdue_({ status: 'pending', deadline: '2020-01-01' }, '2020-01-02'), true);
  assert.equal(app.isPTaskOverdue_({ status: 'in_progress', deadline: '2020-01-02' }, '2020-01-02'), false, 'due today is not overdue');
  assert.equal(app.isPTaskOverdue_({ status: 'completed', deadline: '2020-01-01' }, '2020-01-02'), false);
  assert.equal(app.isPTaskOverdue_({ status: 'cancelled', deadline: '2020-01-01' }, '2020-01-02'), false);
  assert.equal(app.isPTaskOverdue_({ status: 'pending', deadline: '' }, '2020-01-02'), false);
});

test('project CRUD: validation, references, version conflict, no auto-complete after target date', () => {
  const { app, day } = ready();
  const boot = ok(app.getBootstrap());
  const cat = boot.categories.find((c) => !c.archived);
  const tag = ok(app.createTag(wire({ name: 'quality' }), rid()));
  const tagId = (tag.tag || tag).id || tag.tags.find((t) => t.name === 'quality').id;
  assert.equal(err(app.saveProject(wire({ name: '' }), rid())).code, 'VALIDATION');
  assert.equal(err(app.saveProject(wire({ name: 'X', startDate: day(5), targetDate: day(1) }), rid())).code, 'VALIDATION');
  assert.equal(err(app.saveProject(wire({ name: 'X', status: 'done' }), rid())).code, 'VALIDATION');
  assert.equal(err(app.saveProject(wire({ name: 'X', storageId: 'abc' }), rid())).code, 'VALIDATION', 'unknown fields rejected');
  const p = mkProject(app, { categoryId: cat.id, tagIds: [tagId], owner: 'Unit Dietetik', startDate: day(-30), targetDate: day(-1), priority: 'high',
    references: [{ label: 'SOP', url: 'https://example.org/sop' }, { url: 'https://example.org/b' }] });
  assert.equal(p.name, 'Audit Q1');
  assert.equal(p.categoryId, cat.id);
  assert.deepEqual(p.tagIds, [tagId]);
  assert.equal(p.references.length, 2);
  assert.equal(p.progress, null, 'no tasks yet');
  assert.equal(p.status, 'active', 'target date passed but status is unchanged (never auto-completed)');
  assert.equal(p.targetPassed, true);
  assert.equal(p.actualCompletionDate, '');
  const upd = ok(app.saveProject(wire({ name: 'Audit Q1 (rev)', status: 'completed', startDate: day(-30), targetDate: day(-1) }), rid(), p.id, p.version)).project;
  assert.equal(upd.version, 2);
  assert.equal(upd.actualCompletionDate, ok(app.getBootstrap()).today, 'completion date set when the user completes it');
  assert.equal(upd.references.length, 2, 'existing links kept');
  assert.equal(err(app.saveProject(wire({ name: 'stale' }), rid(), p.id, 1)).code, 'CONFLICT');
  const list = ok(app.listProjects(wire({ search: 'rev' })));
  assert.equal(list.items.length, 1);
  assert.equal(ok(app.listProjects(wire({ statuses: ['planned'] }))).items.length, 0);
  assert.equal(err(app.listProjects(wire({ statuses: ['bogus'] }))).code, 'VALIDATION');
  const rows = wire(app.getProject(p.id)).data;
  assert.ok(!JSON.stringify(rows).includes('_row'), 'internal row numbers never leave the server');
});

test('project lifecycle: archive, restore, delete, undelete, permanent delete keeps Drive files', () => {
  const { app, world, day } = ready();
  let p = mkProject(app);
  const t = mkTask(app, p.id, { deadline: day(3) });
  const up = ok(app.uploadDocument(wire({ filename: 'minutes.pdf', mimeType: 'application/pdf', size: PDF.length, linkType: 'project', linkId: p.id }), PDF.toString('base64'), rid()));
  ok(app.uploadDocument(wire({ filename: 'task.pdf', mimeType: 'application/pdf', size: PDF.length, linkType: 'project_task', linkId: t.id }), PDF.toString('base64'), rid()));
  assert.equal(ok(app.getProject(p.id)).project.attachmentsCount, 1);
  assert.equal(ok(app.getProject(p.id)).tasks[0].attachmentsCount, 1);
  assert.equal(err(app.deleteProjectPermanently(p.id, p.version, rid())).code, 'VALIDATION', 'must archive/delete first');
  p = ok(app.archiveProject(p.id, p.version, rid())).project;
  assert.equal(p.archived, true);
  assert.equal(ok(app.listProjects(wire({}))).items.length, 0);
  assert.equal(ok(app.listProjects(wire({ state: 'archived' }))).items.length, 1);
  assert.equal(err(app.saveProject(wire({ name: 'x' }), rid(), p.id, p.version)).code, 'VALIDATION', 'restore before edit');
  assert.equal(err(app.saveProjectTask(p.id, wire({ title: 'new' }), rid())).code, 'VALIDATION', 'no new tasks in an archived project');
  p = ok(app.restoreProject(p.id, p.version, rid())).project;
  p = ok(app.deleteProject(p.id, p.version, rid())).project;
  assert.equal(p.deleted, true);
  assert.equal(ok(app.listProjects(wire({ state: 'deleted' }))).items.length, 1);
  p = ok(app.undeleteProject(p.id, p.version, rid())).project;
  assert.equal(p.deleted, false);
  p = ok(app.deleteProject(p.id, p.version, rid())).project;
  const r = ok(app.deleteProjectPermanently(p.id, p.version, rid()));
  assert.equal(r.deleted, true);
  assert.equal(err(app.getProject(p.id)).code, 'NOT_FOUND');
  assert.equal(err(app.getProjectTask(t.id)).code, 'NOT_FOUND', 'its tasks are removed too');
  const files = Object.values(world.files).filter((f) => f.name === 'minutes.pdf' || f.name === 'task.pdf');
  assert.equal(files.length, 2);
  assert.ok(files.every((f) => !f.trashed), 'files stay in Drive');
  const doc = ok(app.searchDocuments(wire({ search: 'minutes' })));
  assert.equal(doc.length, 1);
  assert.equal(doc[0].links.length, 0, 'document unlinked');
  assert.equal(doc[0].id, up.document.id);
});

test('project tasks: CRUD, validation, milestone, progress rules, version conflict, lifecycle', () => {
  const { app, day } = ready();
  const p = mkProject(app);
  assert.equal(err(app.saveProjectTask(p.id, wire({ title: 'x', startDate: day(5), deadline: day(1) }), rid())).code, 'VALIDATION');
  assert.equal(err(app.saveProjectTask(p.id, wire({ title: 'x', progress: 101 }), rid())).code, 'VALIDATION');
  assert.equal(err(app.saveProjectTask(p.id, wire({ title: 'x', isMilestone: true }), rid())).code, 'VALIDATION', 'milestone needs a date');
  assert.equal(err(app.saveProjectTask(p.id, wire({ title: 'x', assigneeContactIds: ['00000000-0000-0000-0000-000000000000'] }), rid())).code, 'VALIDATION');
  const a = mkTask(app, p.id, { startDate: day(-2), deadline: day(5), progress: 40, status: 'in_progress', references: [{ url: 'https://example.org/form' }] });
  assert.equal(a.progress, 40);
  assert.equal(a.references.length, 1);
  const m = mkTask(app, p.id, { title: 'Report submitted', deadline: day(10), isMilestone: true });
  assert.equal(m.isMilestone, true);
  assert.ok(m.sortOrder > a.sortOrder, 'new tasks go to the end');
  let proj = ok(app.getProject(p.id));
  assert.equal(proj.project.progress, 20, '(40 + 0) / 2');
  assert.equal(proj.project.upcomingMilestones[0].title, 'Report submitted');
  const done = ok(app.saveProjectTask(p.id, wire({ title: 'Draft checklist', status: 'completed', progress: 10, deadline: day(5) }), rid(), a.id, a.version));
  assert.equal(done.task.progress, 100, 'completed implies 100%');
  assert.equal(done.task.actualCompletionDate, ok(app.getBootstrap()).today);
  assert.equal(done.project.progress, 50);
  assert.equal(err(app.saveProjectTask(p.id, wire({ title: 'stale' }), rid(), a.id, a.version)).code, 'CONFLICT');
  // cancelled tasks are excluded from progress and counts
  const c = mkTask(app, p.id, { title: 'Dropped', status: 'cancelled' });
  proj = ok(app.getProject(p.id));
  assert.equal(proj.project.progress, 50);
  assert.equal(proj.project.counts.total, 2);
  assert.equal(proj.project.counts.cancelled, 1);
  // archived tasks are excluded too
  const arch = ok(app.archiveProjectTask(m.id, m.version, rid())).task;
  assert.equal(arch.archived, true);
  proj = ok(app.getProject(p.id));
  assert.equal(proj.project.progress, 100);
  assert.equal(proj.tasks.length, 2);
  assert.equal(proj.hiddenTasks.length, 1);
  const rest = ok(app.restoreProjectTask(m.id, arch.version, rid())).task;
  const del = ok(app.deleteProjectTask(rest.id, rest.version, rid())).task;
  assert.equal(del.deleted, true);
  const und = ok(app.undeleteProjectTask(del.id, del.version, rid())).task;
  assert.equal(und.deleted, false);
  assert.equal(err(app.deleteProjectTaskPermanently(c.id, c.version, rid())).code, 'VALIDATION');
  const ca = ok(app.archiveProjectTask(c.id, c.version, rid())).task;
  ok(app.deleteProjectTaskPermanently(c.id, ca.version, rid()));
  assert.equal(err(app.getProjectTask(c.id)).code, 'NOT_FOUND');
  // a task id from the URL cannot be saved under another project
  const p2 = mkProject(app, { name: 'Other' });
  assert.equal(err(app.saveProjectTask(p2.id, wire({ title: 'move' }), rid(), und.id, und.version)).code, 'NOT_FOUND');
});

test('overdue tasks counted; undo completion clears the date and restores progress', () => {
  const { app, day } = ready();
  const p = mkProject(app);
  const late = mkTask(app, p.id, { title: 'Late', deadline: day(-1), progress: 30 });
  mkTask(app, p.id, { title: 'Due today', deadline: day(0) });
  mkTask(app, p.id, { title: 'Done late', deadline: day(-3), status: 'completed' });
  const proj = ok(app.getProject(p.id));
  assert.equal(proj.project.counts.overdue, 1);
  assert.equal(proj.project.counts.pending, 2);
  assert.equal(proj.project.counts.completed, 1);
  assert.equal(proj.tasks.find((t) => t.title === 'Late').overdue, true);
  assert.equal(proj.tasks.find((t) => t.title === 'Due today').overdue, false);
  const c = ok(app.setProjectTaskStatus(late.id, 'completed', late.version, rid())).task;
  assert.equal(c.progress, 100);
  assert.equal(c.overdue, false);
  const u = ok(app.setProjectTaskStatus(late.id, 'pending', c.version, rid())).task;
  assert.equal(u.actualCompletionDate, '');
  assert.equal(u.progress, 30, 'progress before completion restored');
  assert.equal(u.overdue, true);
  assert.equal(err(app.setProjectTaskStatus(late.id, 'done', u.version, rid())).code, 'VALIDATION');
});

test('dependencies: self, unknown, cross-project and cycles rejected', () => {
  const { app } = ready();
  const p = mkProject(app);
  const q = mkProject(app, { name: 'Other' });
  const a = mkTask(app, p.id, { title: 'A' });
  const b = mkTask(app, p.id, { title: 'B', dependsOn: [a.id] });
  const other = mkTask(app, q.id, { title: 'Elsewhere' });
  assert.deepEqual(b.dependsOn, [a.id]);
  assert.match(err(app.saveProjectTask(p.id, wire({ title: 'A', dependsOn: [a.id] }), rid(), a.id, a.version)).message, /itself/);
  assert.match(err(app.saveProjectTask(p.id, wire({ title: 'C', dependsOn: [other.id] }), rid())).message, /same project/);
  assert.match(err(app.saveProjectTask(p.id, wire({ title: 'C', dependsOn: ['11111111-1111-1111-1111-111111111111'] }), rid())).message, /not found/);
  assert.match(err(app.saveProjectTask(p.id, wire({ title: 'A', dependsOn: [b.id] }), rid(), a.id, a.version)).message, /loop/);
  const c = mkTask(app, p.id, { title: 'C', dependsOn: [b.id] });
  assert.match(err(app.saveProjectTask(p.id, wire({ title: 'A', dependsOn: [c.id] }), rid(), a.id, a.version)).message, /loop/, 'indirect cycle');
  // permanent delete removes the id from dependents
  const ba = ok(app.archiveProjectTask(b.id, b.version, rid())).task;
  ok(app.deleteProjectTaskPermanently(b.id, ba.version, rid()));
  assert.deepEqual(ok(app.getProjectTask(c.id)).dependsOn, []);
});

test('assigned to me via the me-contact; My Tasks shows linked items; completing there updates the same row', () => {
  const { app, world, day } = ready();
  const me = ok(app.ensureMeContact(rid())).contact;
  assert.equal(me.isMe, true);
  const colleague = ok(app.saveContact(wire({ name: 'Farid', email: 'farid@example.com' }), rid())).contact;
  const p = mkProject(app, { name: 'Pantry audit' });
  const mine = mkTask(app, p.id, { title: 'Collect forms', assigneeContactIds: [me.id, colleague.id], deadline: day(-1) });
  const theirs = mkTask(app, p.id, { title: 'Their job', assigneeContactIds: [colleague.id], deadline: day(0) });
  mkTask(app, p.id, { title: 'Mine today', assigneeContactIds: [me.id], deadline: day(0), priority: 'high' });
  mkTask(app, p.id, { title: 'Mine later', assigneeContactIds: [me.id], deadline: day(4) });
  mkTask(app, p.id, { title: 'Mine undated', assigneeContactIds: [me.id] });
  mkTask(app, p.id, { title: 'Mine cancelled', assigneeContactIds: [me.id], status: 'cancelled' });
  assert.equal(mine.assignedToMe, true);
  assert.equal(theirs.assignedToMe, false);
  assert.deepEqual(mine.assignees.map((a) => a.name).sort(), ['Aisyah', 'Farid']);
  let my = ok(app.listMyTasks(wire({})));
  const titles = (k) => my[k].filter((x) => x.kind === 'project_task').map((x) => x.title);
  assert.deepEqual(titles('overdue'), ['Collect forms']);
  assert.deepEqual(titles('today'), ['Mine today']);
  assert.deepEqual(titles('upcoming'), ['Mine later']);
  assert.deepEqual(titles('unscheduled'), ['Mine undated']);
  assert.deepEqual(titles('completed'), []);
  const item = my.overdue.find((x) => x.id === mine.id);
  assert.equal(item.projectName, 'Pantry audit');
  assert.equal(item.dueDate, day(-1));
  assert.equal(item.overdue, true);
  assert.deepEqual(item.assignees.sort(), ['Aisyah', 'Farid']);
  // filters
  my = ok(app.listMyTasks(wire({ priorities: ['high'] })));
  assert.deepEqual(my.today.filter((x) => x.kind === 'project_task').map((x) => x.title), ['Mine today']);
  assert.equal(my.overdue.filter((x) => x.kind === 'project_task').length, 0);
  my = ok(app.listMyTasks(wire({ search: 'pantry' })));
  assert.equal(my.upcoming.filter((x) => x.kind === 'project_task').length, 1, 'search matches the project name');
  // complete from My Tasks
  const ss = world.spreadsheets[world.userProps['alice@example.com'].LP_SPREADSHEET_ID];
  const rowsBefore = ss.sheets.find((s) => s.name === 'ProjectTasks').lastRow();
  const r = ok(app.setProjectTaskStatus(mine.id, 'completed', item.version, rid()));
  assert.equal(r.item.kind, 'project_task');
  assert.equal(r.item.status, 'completed');
  assert.equal(ss.sheets.find((s) => s.name === 'ProjectTasks').lastRow(), rowsBefore, 'no duplicate row');
  my = ok(app.listMyTasks(wire({})));
  assert.deepEqual(my.completed.filter((x) => x.kind === 'project_task').map((x) => x.title), ['Collect forms']);
  assert.equal(my.overdue.filter((x) => x.kind === 'project_task').length, 0);
  assert.equal(ok(app.getProjectTask(mine.id)).status, 'completed', 'the project sees the same record');
  // a project that is archived drops out of My Tasks
  const pr = ok(app.getProject(p.id)).project;
  ok(app.archiveProject(p.id, pr.version, rid()));
  my = ok(app.listMyTasks(wire({})));
  assert.equal(['overdue', 'today', 'upcoming', 'unscheduled', 'completed'].reduce((n, k) => n + my[k].filter((x) => x.kind === 'project_task').length, 0), 0);
});

test('assigned_to_me follows contact changes (email = caller email marks is_me)', () => {
  const { app } = ready();
  const c = ok(app.saveContact(wire({ name: 'Me (work)', email: 'someone@example.com' }), rid())).contact;
  const p = mkProject(app);
  const t = mkTask(app, p.id, { assigneeContactIds: [c.id] });
  assert.equal(t.assignedToMe, false);
  ok(app.saveContact(wire({ name: 'Me (work)', email: 'ALICE@example.com' }), rid(), c.id, c.version));
  assert.equal(ok(app.getProjectTask(t.id)).assignedToMe, true);
});

test('myProjectTaskItems_ honours category, tags, statuses and date range filters', () => {
  const { app, day } = ready();
  const me = ok(app.ensureMeContact(rid())).contact;
  const cats = ok(app.getBootstrap()).categories.filter((c) => !c.archived);
  const tagRes = ok(app.createTag(wire({ name: 'urgent' }), rid()));
  const tagId = (tagRes.tag || tagRes).id;
  const p1 = mkProject(app, { name: 'P1', categoryId: cats[0].id });
  const p2 = mkProject(app, { name: 'P2', categoryId: cats[1].id });
  mkTask(app, p1.id, { title: 'one', assigneeContactIds: [me.id], deadline: day(2), tagIds: [tagId] });
  mkTask(app, p2.id, { title: 'two', assigneeContactIds: [me.id], deadline: day(9), status: 'in_progress' });
  const run = (f) => {
    const r = app.myProjectTaskItems_(app.requireWorkspace_().ss, day(0), '09:00', Object.assign({ search: '', categories: [], tagIds: [], tagMode: 'any', priorities: [], statuses: [], from: '', to: '' }, f));
    return [].concat(r.overdue, r.today, r.upcoming, r.unscheduled, r.completed).map((x) => x.title).sort();
  };
  assert.deepEqual(run({}), ['one', 'two']);
  assert.deepEqual(run({ categories: [cats[1].id] }), ['two']);
  assert.deepEqual(run({ tagIds: [tagId] }), ['one']);
  assert.deepEqual(run({ statuses: ['in_progress'] }), ['two']);
  assert.deepEqual(run({ from: day(5), to: day(10) }), ['two']);
  const item = app.myProjectTaskItems_(app.requireWorkspace_().ss, day(0), '09:00', {}).upcoming[0];
  assert.deepEqual(Object.keys(item).filter((k) => ['kind', 'id', 'title', 'projectId', 'projectName', 'dueDate', 'dueTime', 'status', 'priority', 'overdue', 'version', 'tagIds', 'categoryId', 'assignees'].includes(k)).length, 14);
  assert.equal(item.categoryId, cats[0].id, "project's category");
});

test('two-account isolation: B cannot read, edit, change status or export A\'s projects and tasks', () => {
  const ctx = ready();
  const { app, world } = ctx;
  const p = mkProject(app, { name: 'Alice secret project' });
  const t = mkTask(app, p.id, { title: 'Alice secret task' });
  world.currentUser = 'bob@example.com';
  ok(app.provisionWorkspace(wire({ displayName: 'Bob' }), rid()));
  assert.equal(ok(app.listProjects(wire({}))).items.length, 0);
  assert.equal(err(app.getProject(p.id)).code, 'NOT_FOUND');
  assert.equal(err(app.saveProject(wire({ name: 'hijack' }), rid(), p.id, 1)).code, 'NOT_FOUND');
  assert.equal(err(app.archiveProject(p.id, 1, rid())).code, 'NOT_FOUND');
  assert.equal(err(app.getProjectTask(t.id)).code, 'NOT_FOUND');
  assert.equal(err(app.saveProjectTask(p.id, wire({ title: 'x' }), rid())).code, 'NOT_FOUND');
  assert.equal(err(app.setProjectTaskStatus(t.id, 'completed', 1, rid())).code, 'NOT_FOUND');
  assert.equal(err(app.deleteProjectTask(t.id, 1, rid())).code, 'NOT_FOUND');
  const exp = app.projectExportTables_(app.requireWorkspace_(), {});
  assert.equal(exp.tables[0].rows.length, 0);
  assert.throws(() => app.projectExportTables_(app.requireWorkspace_(), { projectId: p.id }), (e) => e.code === 'NOT_FOUND');
  const my = ok(app.listMyTasks(wire({})));
  assert.ok(!JSON.stringify(my).includes('Alice secret'));
  world.currentUser = 'alice@example.com';
  assert.equal(ok(app.getProject(p.id)).project.name, 'Alice secret project');
});

test('projectExportTables_: shape, names, tags, people, links, attachments', () => {
  const { app, day } = ready();
  const cats = ok(app.getBootstrap()).categories.filter((c) => !c.archived);
  const tagRes = ok(app.createTag(wire({ name: 'kualiti' }), rid()));
  const tagId = (tagRes.tag || tagRes).id;
  const farid = ok(app.saveContact(wire({ name: 'Farid', email: 'farid@example.com' }), rid())).contact;
  const p = mkProject(app, { name: 'Export me', categoryId: cats[0].id, tagIds: [tagId], references: [{ url: 'https://a.example/1' }, { url: 'https://a.example/2' }] });
  const a = mkTask(app, p.id, { title: 'First', assigneeContactIds: [farid.id], startDate: day(1), deadline: day(3), progress: 50 });
  mkTask(app, p.id, { title: 'Second', dependsOn: [a.id], deadline: day(4) });
  ok(app.uploadDocument(wire({ filename: 'brief.pdf', mimeType: 'application/pdf', size: PDF.length, linkType: 'project_task', linkId: a.id }), PDF.toString('base64'), rid()));
  const other = mkProject(app, { name: 'Archived one' });
  ok(app.archiveProject(other.id, other.version, rid()));
  const ctx = app.requireWorkspace_();
  const out = wire(app.projectExportTables_(ctx, { projectId: p.id }));
  assert.deepEqual(out.tables.map((x) => x.name), ['Projects', 'Project tasks']);
  for (const tb of out.tables) {
    assert.ok(Array.isArray(tb.headers) && tb.headers.length > 10);
    for (const r of tb.rows) {
      assert.equal(r.length, tb.headers.length);
      assert.ok(r.every((v) => typeof v === 'string' || typeof v === 'number'));
    }
  }
  const P = out.tables[0], T = out.tables[1];
  const col = (tb, name, row) => row[tb.headers.indexOf(name)];
  assert.equal(P.rows.length, 1);
  assert.equal(col(P, 'Name', P.rows[0]), 'Export me');
  assert.equal(col(P, 'Category', P.rows[0]), cats[0].name);
  assert.equal(col(P, 'Tags', P.rows[0]), 'kualiti');
  assert.equal(col(P, 'Reference URLs', P.rows[0]), 'https://a.example/1 | https://a.example/2');
  assert.equal(col(P, 'Progress (%)', P.rows[0]), 25);
  assert.equal(T.rows.length, 2);
  assert.equal(col(T, 'Responsible persons', T.rows[0]), 'Farid');
  assert.equal(col(T, 'Responsible emails', T.rows[0]), 'farid@example.com');
  assert.equal(col(T, 'Start date', T.rows[0]), day(1));
  assert.equal(col(T, 'Attachments', T.rows[0]), 'brief.pdf');
  assert.match(col(T, 'Attachment document IDs', T.rows[0]), /^[0-9a-f-]{36}$/);
  assert.equal(col(T, 'Depends on', T.rows[1]), 'First');
  assert.equal(wire(app.projectExportTables_(ctx, {})).tables[0].rows.length, 1, 'archived projects excluded by default');
  assert.equal(wire(app.projectExportTables_(ctx, { includeArchived: true })).tables[0].rows.length, 2);
});

test('retry with the same request ID does not create a second project', () => {
  const { app, world } = ready();
  const id = rid();
  const a = ok(app.saveProject(wire({ name: 'Once' }), id));
  const b = ok(app.saveProject(wire({ name: 'Once' }), id));
  assert.equal(a.project.id, b.project.id);
  const ss = world.spreadsheets[world.userProps['alice@example.com'].LP_SPREADSHEET_ID];
  assert.equal(ss.sheets.find((s) => s.name === 'Projects').lastRow(), 2);
});
