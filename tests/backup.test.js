'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { loadApp, wire } = require('./harness/load');
const rid = () => crypto.randomUUID();

test('backup copies the workbook (with data) into a private Backups folder; retry-safe; isolated', () => {
  const { app, world } = loadApp();
  wire(app.provisionWorkspace(wire({ displayName: 'Aisyah' }), rid()));
  wire(app.saveTask(wire({ title: 'Keep me safe', unscheduled: true }), rid()));
  const id = rid();
  const r = wire(app.createBackup(id));
  assert.equal(r.ok, true, JSON.stringify(r.error));
  assert.match(r.data.name, /^LifePlanner backup \d{4}-\d{2}-\d{2} \d{4}$/);
  assert.equal(r.data.backups.length, 1);
  assert.equal(wire(app.createBackup(id)).data.backups.length, 1, 'same request ID does not copy twice');
  const props = world.userProps['alice@example.com'];
  const copies = Object.values(world.spreadsheets).filter((s) => s.id !== props.LP_SPREADSHEET_ID);
  assert.equal(copies.length, 1);
  assert.equal(copies[0].item.sharing, 'PRIVATE');
  assert.ok(JSON.stringify(copies[0].sheets).includes('Keep me safe'), 'backup contains the data');
  assert.equal(world.files[copies[0].item.parentId].name, 'Backups');
  assert.equal(world.files[copies[0].item.parentId].parentId, props.LP_ROOT_FOLDER_ID);
  world.currentUser = 'bob@example.com';
  wire(app.provisionWorkspace(wire({ displayName: 'Bob' }), rid()));
  assert.deepEqual(wire(app.listBackups()).data, []);
});
