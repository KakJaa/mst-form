'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { loadApp, wire } = require('./harness/load');
const rid = () => crypto.randomUUID();
const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), crypto.randomBytes(64)]);

function ready() {
  const ctx = loadApp();
  wire(ctx.app.provisionWorkspace(wire({ displayName: 'Aisyah' }), rid()));
  return ctx;
}

test('archived list + restore + permanent delete (archive first, files kept, others untouched)', () => {
  const { app, world } = ready();
  const keep = wire(app.saveTask(wire({ title: 'Keep', startDate: '2027-01-05' }), rid())).data.task;
  const gone = wire(app.saveTask(wire({ title: 'Mistake', startDate: '2027-01-06' }), rid())).data.task;
  const doc = wire(app.uploadDocument(wire({ filename: 'a.pdf', mimeType: 'application/pdf', size: PDF.length, linkType: 'task', linkId: gone.id }), PDF.toString('base64'), rid())).data.document;
  assert.equal(wire(app.deleteTaskPermanently(gone.id, 1, rid())).error.code, 'VALIDATION', 'must archive first');
  wire(app.archiveTask(gone.id, 1, rid()));
  const arch = wire(app.listArchivedTasks({})).data;
  assert.deepEqual(arch.items.map((t) => t.title), ['Mistake']);
  assert.ok(arch.items[0].archivedAt);
  assert.equal(wire(app.deleteTaskPermanently(gone.id, 1, rid())).error.code, 'CONFLICT', 'version checked');
  const id = rid();
  const del = wire(app.deleteTaskPermanently(gone.id, 2, id));
  assert.equal(del.ok, true, JSON.stringify(del.error));
  assert.equal(wire(app.deleteTaskPermanently(gone.id, 2, id)).ok, true, 'retry replays, no error');
  assert.equal(wire(app.getTask(gone.id)).error.code, 'NOT_FOUND');
  assert.equal(wire(app.getTask(keep.id)).data.title, 'Keep');
  assert.equal(wire(app.listArchivedTasks({})).data.total, 0);
  const d = wire(app.listDocuments(wire({}))).data.rows.find((x) => x.id === doc.id);
  assert.ok(d, 'document kept');
  assert.equal(d.links.length, 0, 'link removed');
  assert.ok(Object.values(world.files).some((f) => f.name === 'a.pdf' && !f.trashed), 'Drive file kept');
});

test('deleted repeat occurrence is not regenerated; restore works', () => {
  const { app, world } = ready();
  const r = wire(app.saveTask(wire({ title: 'Daily', startDate: '2027-01-04', repeat: { frequency: 'daily', count: 3 } }), rid())).data.task;
  wire(app.archiveTask(r.id, 1, rid()));
  wire(app.deleteTaskPermanently(r.id, 2, rid()));
  wire(app.listTasks({ view: 'month', date: '2027-01-01' }));
  const ss = app.SpreadsheetApp.openById(world.userProps['alice@example.com'].LP_SPREADSHEET_ID);
  const rows = app.readAll_(app.openTable_(ss, 'Tasks')).filter((t) => t.series_id === r.seriesId);
  assert.equal(rows.length, 2, 'not regenerated');
  const other = rows[0];
  wire(app.archiveTask(other.task_id, 1, rid()));
  assert.equal(wire(app.restoreTask(other.task_id, 2, rid())).data.task.archived, false);
});

test('isolation: B cannot list or delete A archived items', () => {
  const { app, world } = ready();
  const t = wire(app.saveTask(wire({ title: 'Private', unscheduled: true }), rid())).data.task;
  wire(app.archiveTask(t.id, 1, rid()));
  world.currentUser = 'bob@example.com';
  wire(app.provisionWorkspace(wire({ displayName: 'Bob' }), rid()));
  assert.equal(wire(app.listArchivedTasks({})).data.total, 0);
  assert.equal(wire(app.deleteTaskPermanently(t.id, 2, rid())).error.code, 'NOT_FOUND');
});
