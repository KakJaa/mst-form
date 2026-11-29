'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { loadApp, wire } = require('./harness/load');

const rid = () => crypto.randomUUID();
const ok = (r) => { r = wire(r); assert.equal(r.ok, true, JSON.stringify(r.error)); return r.data; };
const err = (r) => { r = wire(r); assert.equal(r.ok, false, 'expected an error'); return r.error; };
const pdf = () => Buffer.concat([Buffer.from('%PDF-1.4\n'), crypto.randomBytes(300)]);

function upload(app, name, type, id) {
  const buf = pdf();
  return ok(app.uploadDocument(wire({ filename: name, mimeType: 'application/pdf', size: buf.length, linkType: type, linkId: id }), buf.toString('base64'), rid())).document;
}

function ready() {
  const ctx = loadApp();
  const { app, world } = ctx;
  ok(app.provisionWorkspace(wire({ displayName: 'Aisyah Rahman' }), rid()));
  const today = app.localNow_().date;
  const me = ok(app.ensureMeContact(rid())).contact;
  const farid = ok(app.saveContact(wire({ name: 'Farid', email: 'farid@example.com' }), rid())).contact;
  const noMail = ok(app.saveContact(wire({ name: 'Porter' }), rid())).contact;
  const project = ok(app.saveProject(wire({ name: 'Pantry Audit 2027', status: 'active', owner: 'Unit Dietetik',
    references: [{ label: 'Audit form', url: 'https://forms.example.org/audit' }] }), rid())).project;
  const task = ok(app.saveProjectTask(project.id, wire({ title: 'Collect ward checklists', assigneeContactIds: [farid.id, me.id, noMail.id],
    deadline: app.addDaysIso_(today, 3), description: 'All wards, level 3-5.', references: [{ label: 'Checklist', url: 'https://docs.example.org/checklist' }] }), rid())).task;
  const taskDoc = upload(app, 'checklist.pdf', 'project_task', task.id);
  const projDoc = upload(app, 'terms.pdf', 'project', project.id);
  const otherProject = ok(app.saveProject(wire({ name: 'Other' }), rid())).project;
  const foreignDoc = upload(app, 'unrelated.pdf', 'project', otherProject.id);
  const fileOf = (name) => Object.values(world.files).find((f) => f.name === name);
  // spies: nothing may change sharing
  const permCalls = [];
  ctx.fakes.globals.Drive.Permissions.create = (...a) => { permCalls.push(['create', a]); return {}; };
  ctx.fakes.globals.Drive.Permissions.update = (...a) => { permCalls.push(['update', a]); return {}; };
  ctx.fakes.globals.Drive.Files.update = (...a) => { permCalls.push(['files.update', a]); return {}; };
  return Object.assign(ctx, { today, me, farid, project, task, taskDoc, projDoc, foreignDoc, otherProject, fileOf, permCalls });
}
const draftFor = (app, task, project, purpose) => ok(app.prepareProjectEmail(task ? task.id : null, project.id, purpose || 'new_assignment'));
const logRows = (world) => {
  const ss = world.spreadsheets[world.userProps[world.currentUser].LP_SPREADSHEET_ID];
  const sh = ss.sheets.find((s) => s.name === 'EmailLog');
  return sh.lastRow() - 1;
};

test('prepare: draft has recipients from assignees, project/task/person/deadline text, links and docs with sharing status', () => {
  const { app, task, project, today, taskDoc, projDoc, fileOf, world } = ready();
  world.files[fileOf('terms.pdf').id].sharing = 'ANYONE_WITH_LINK';
  const d = draftFor(app, task, project, 'new_assignment');
  assert.deepEqual(d.to, ['farid@example.com'], 'my own address and contacts without email are left out');
  assert.deepEqual(d.missingEmail, ['Porter']);
  assert.deepEqual(d.cc, []);
  assert.match(d.subject, /Collect ward checklists/);
  assert.match(d.subject, /Pantry Audit 2027/);
  assert.ok(d.subject.length <= 200);
  const dl = app.addDaysIso_(today, 3);
  assert.ok(d.body.includes('Project: Pantry Audit 2027'));
  assert.ok(d.body.includes('Task: Collect ward checklists'));
  assert.ok(d.body.includes('Responsible: Farid, Aisyah Rahman, Porter'));
  assert.ok(d.body.includes('Deadline: ' + dl.slice(8, 10) + '/' + dl.slice(5, 7) + '/' + dl.slice(0, 4)), 'DD/MM/YYYY');
  assert.ok(d.body.includes('[Add your instructions here]'));
  assert.deepEqual(d.availableLinks.map((l) => l.url).sort(), ['https://docs.example.org/checklist', 'https://forms.example.org/audit']);
  const docs = Object.fromEntries(d.availableDocs.map((x) => [x.id, x]));
  assert.equal(docs[taskDoc.id].sharing, 'private');
  assert.match(docs[taskDoc.id].sharingNote, /^private: recipients may not be able to open the link/);
  assert.equal(docs[projDoc.id].sharing, 'link_shared');
  assert.equal(d.availableDocs.length, 2, 'only docs linked to this task/project');
  assert.ok(!JSON.stringify(d).includes(fileOf('checklist.pdf').id), 'Drive file IDs never sent to the browser');
  for (const p of ['task_reminder', 'deadline_reminder', 'progress_request', 'meeting_invitation', 'document_reminder']) {
    const x = draftFor(app, task, project, p);
    assert.ok(x.subject && x.body.includes('Pantry Audit 2027'), p);
  }
  const pu = draftFor(app, null, project, 'project_update');
  assert.match(pu.subject, /^Project update: Pantry Audit 2027/);
  assert.ok(pu.body.includes('Target date: Not set'));
  assert.deepEqual(pu.to, ['farid@example.com']);
  assert.equal(err(app.prepareProjectEmail(task.id, project.id, 'spam')).code, 'VALIDATION');
  assert.equal(world.sentEmails.length, 0, 'preparing never sends');
});

test('send requires explicit confirm; invalid address, limits and foreign docs are rejected without sending', () => {
  const { app, task, project, world, foreignDoc } = ready();
  const d = draftFor(app, task, project);
  assert.match(err(app.sendProjectEmail(wire(d), rid())).message, /confirm/i);
  assert.equal(err(app.sendProjectEmail(wire(Object.assign({}, d, { confirm: 'yes' })), rid())).code, 'VALIDATION');
  const bad = (patch) => err(app.sendProjectEmail(wire(Object.assign({}, d, { confirm: true }, patch)), rid()));
  assert.match(bad({ to: ['farid@example.com', 'not an email'] }).message, /not a valid email/);
  assert.match(bad({ cc: 'x@y' }).message, /not a valid email/);
  assert.match(bad({ to: ['a@b.com\nBcc: evil@x.com'] }).message, /not a valid email|valid email/);
  assert.match(bad({ to: [] }).message, /at least one recipient/);
  assert.match(bad({ to: Array.from({ length: 30 }, (_, i) => 'a' + i + '@x.com'), cc: Array.from({ length: 21 }, (_, i) => 'c' + i + '@x.com') }).message, /50 recipients/);
  assert.match(bad({ subject: 'x'.repeat(201) }).message, /200/);
  assert.match(bad({ subject: '' }).message, /Subject/);
  assert.match(bad({ body: 'y'.repeat(20001) }).message, /20000/);
  assert.equal(bad({ docIds: [foreignDoc.id] }).code, 'NOT_FOUND', 'a doc linked to another project cannot be attached');
  assert.equal(bad({ linkIds: ['11111111-1111-1111-1111-111111111111'] }).code, 'NOT_FOUND');
  assert.equal(bad({ unexpected: 1 }).code, 'VALIDATION');
  assert.equal(world.sentEmails.length, 0);
  assert.equal(world.fetches.length, 0);
  assert.equal(logRows(world), 0, 'rejected drafts are not attempts');
});

test('send: attaches own linked files as blobs, lists links, logs EmailLog, never changes sharing; retry sends once', () => {
  const { app, task, project, world, taskDoc, projDoc, fileOf, permCalls } = ready();
  const d = draftFor(app, task, project);
  const draft = Object.assign({}, d, { confirm: true, cc: 'boss@example.com', body: d.body.replace('[Add your instructions here]', 'Please submit by Friday.'),
    docIds: [taskDoc.id, projDoc.id], linkIds: [d.availableLinks[0].id] });
  const id = rid();
  const r = ok(app.sendProjectEmail(wire(draft), id));
  assert.equal(r.status, 'sent');
  assert.equal(r.attachments, 2);
  assert.equal(world.sentEmails.length, 1);
  const m = world.sentEmails[0];
  assert.equal(m.to, 'farid@example.com');
  assert.equal(m.cc, 'boss@example.com');
  assert.equal(m.name, 'Aisyah Rahman');
  assert.ok(m.body.includes('Please submit by Friday.'));
  assert.ok(m.body.includes('Links:\n- ' + d.availableLinks[0].label + ': ' + d.availableLinks[0].url));
  assert.deepEqual(m.attachments.map((a) => a.name).sort(), ['checklist.pdf', 'terms.pdf']);
  assert.ok(m.attachments.every((a) => a.size > 300));
  // fetched with the caller's own token, only own linked files
  const ids = [fileOf('checklist.pdf').id, fileOf('terms.pdf').id];
  assert.equal(world.fetches.length, 2);
  for (const f of world.fetches) {
    assert.match(f.url, /^https:\/\/www\.googleapis\.com\/drive\/v3\/files\/[^/?]+\?alt=media$/);
    assert.ok(ids.some((x) => f.url.includes(x)));
    assert.equal(f.headers.Authorization, 'Bearer fake-oauth-token-for-tests');
  }
  // no sharing changes
  assert.equal(permCalls.length, 0);
  assert.ok(Object.values(world.files).filter((f) => f.kind === 'file' && f.name.endsWith('.pdf')).every((f) => f.sharing === 'PRIVATE'));
  // retry with the same request ID: replayed, not re-sent
  const again = ok(app.sendProjectEmail(wire(draft), id));
  assert.equal(again.emailLogId, r.emailLogId);
  assert.equal(world.sentEmails.length, 1, 'sent once');
  // log
  const log = ok(app.listEmailLog(project.id));
  assert.equal(log.items.length, 1);
  const e = log.items[0];
  assert.equal(e.status, 'sent');
  assert.equal(e.purpose, 'new_assignment');
  assert.equal(e.taskTitle, 'Collect ward checklists');
  assert.deepEqual(e.to, ['farid@example.com']);
  assert.deepEqual(e.cc, ['boss@example.com']);
  assert.deepEqual(e.attachments.sort(), ['checklist.pdf', 'terms.pdf']);
  assert.equal(e.links.length, 1);
  assert.ok(e.sentAt);
  assert.ok(!JSON.stringify(log).includes('fake-oauth-token'), 'no secrets in the log');
});

test('send failure is logged as failed with a safe message; a retry with the same request ID can then succeed once', () => {
  const { app, task, project, world } = ready();
  const draft = Object.assign({}, draftFor(app, task, project, 'task_reminder'), { confirm: true });
  const id = rid();
  world.failNext.sendEmail = true;
  const e = err(app.sendProjectEmail(wire(draft), id));
  assert.equal(e.code, 'QUOTA');
  assert.match(e.message, /Nothing was sent/);
  assert.equal(world.sentEmails.length, 0);
  let log = ok(app.listEmailLog(project.id)).items;
  assert.equal(log.length, 1);
  assert.equal(log[0].status, 'failed');
  assert.match(log[0].error, /limit/);
  const r = ok(app.sendProjectEmail(wire(draft), id));
  assert.equal(r.status, 'sent');
  ok(app.sendProjectEmail(wire(draft), id));
  assert.equal(world.sentEmails.length, 1);
  log = ok(app.listEmailLog(project.id)).items;
  assert.deepEqual(log.map((x) => x.status).sort(), ['failed', 'sent']);
});

test('attachment read failure is logged and nothing is sent', () => {
  const { app, task, project, world, taskDoc } = ready();
  const draft = Object.assign({}, draftFor(app, task, project), { confirm: true, docIds: [taskDoc.id] });
  world.failNext.fetch = true;
  const e = err(app.sendProjectEmail(wire(draft), rid()));
  assert.match(e.message, /could not be read/);
  assert.equal(world.sentEmails.length, 0);
  assert.equal(ok(app.listEmailLog(project.id)).items[0].status, 'failed');
});

test('total attachment size is limited to 20 MB', () => {
  const { app, task, project, world, taskDoc, projDoc } = ready();
  const ss = world.spreadsheets[world.userProps['alice@example.com'].LP_SPREADSHEET_ID];
  const sh = ss.sheets.find((s) => s.name === 'Documents');
  const col = sh.cells[0].indexOf('size_bytes');
  const idCol = sh.cells[0].indexOf('document_id');
  for (const row of sh.cells.slice(1)) if (row[idCol] === taskDoc.id || row[idCol] === projDoc.id) row[col] = 11 * 1024 * 1024;
  const draft = Object.assign({}, draftFor(app, task, project), { confirm: true, docIds: [taskDoc.id, projDoc.id] });
  assert.match(err(app.sendProjectEmail(wire(draft), rid())).message, /20 MB/);
  ok(app.sendProjectEmail(wire(Object.assign({}, draft, { docIds: [taskDoc.id] })), rid()));
  assert.equal(world.sentEmails.length, 1);
});

test('two-account isolation: B cannot prepare, send about, or read the email log of A\'s project', () => {
  const { app, task, project, world, taskDoc } = ready();
  const draft = Object.assign({}, draftFor(app, task, project), { confirm: true, docIds: [taskDoc.id] });
  world.currentUser = 'bob@example.com';
  ok(app.provisionWorkspace(wire({ displayName: 'Bob' }), rid()));
  assert.equal(err(app.prepareProjectEmail(task.id, project.id, 'new_assignment')).code, 'NOT_FOUND');
  assert.equal(err(app.sendProjectEmail(wire(draft), rid())).code, 'NOT_FOUND');
  assert.equal(err(app.listEmailLog(project.id)).code, 'NOT_FOUND');
  const bp = ok(app.saveProject(wire({ name: 'Bob project' }), rid())).project;
  // A's doc id cannot be smuggled into B's own project email
  assert.equal(err(app.sendProjectEmail(wire(Object.assign({}, draft, { projectId: bp.id, projectTaskId: '' })), rid())).code, 'NOT_FOUND');
  assert.equal(world.sentEmails.length, 0);
  assert.equal(world.fetches.length, 0);
});

test('a task id from another project is rejected', () => {
  const { app, task, otherProject } = ready();
  assert.equal(err(app.prepareProjectEmail(task.id, otherProject.id, 'task_reminder')).code, 'NOT_FOUND');
});
