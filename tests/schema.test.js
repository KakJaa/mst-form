'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./harness/load');

const plain = (v) => JSON.parse(JSON.stringify(v));

test('planTabMigration_: missing tab => create with all headers', () => {
  const { app } = loadApp();
  const p = plain(app.planTabMigration_('Settings', null, false));
  assert.equal(p.action, 'create');
  assert.deepEqual(p.headers, ['key', 'value', 'updated_at']);
});

test('planTabMigration_: populated tab with missing columns => append only, unknown columns kept in place', () => {
  const { app } = loadApp();
  const p = plain(app.planTabMigration_('Settings', ['key', 'my_custom_col', 'value', ''], true));
  assert.equal(p.action, 'append_columns');
  assert.deepEqual(p.headers, ['key', 'my_custom_col', 'value', 'updated_at']);
  assert.deepEqual(p.missing, ['updated_at']);
});

test('planTabMigration_: fails closed on duplicate, blank or absent headers with data', () => {
  const { app } = loadApp();
  assert.equal(app.planTabMigration_('Settings', ['key', 'key', 'value'], true).action, 'error');
  assert.equal(app.planTabMigration_('Settings', ['key', '', 'value'], true).action, 'error');
  assert.equal(app.planTabMigration_('Settings', [], true).action, 'error');
  assert.equal(app.planTabMigration_('Settings', [], false).action, 'write_headers');
});

test('schema contains R3 tag columns, Operations journal and no clinical fields', () => {
  const { app } = loadApp();
  const tags = plain(app.schemaHeaders_('Tags'));
  for (const c of ['description', 'aliases_json', 'archived_at', 'merged_into_tag_id', 'version']) assert.ok(tags.includes(c), c);
  assert.ok(plain(app.schemaHeaders_('Operations')).includes('payload_digest'));
  const all = plain(app.SCHEMA_TAB_ORDER).flatMap((t) => plain(app.schemaHeaders_(t)));
  for (const banned of ['patient', 'mrn', 'diagnosis', 'ward', 'nric', 'ic_no']) {
    assert.ok(!all.some((h) => h.includes(banned)), 'personal schema must not contain ' + banned);
  }
});

function newSpreadsheet(app) {
  return app.SpreadsheetApp.create('test');
}

test('ensureSchema_ creates all tabs once and removes only the blank default sheet', () => {
  const { app } = loadApp();
  const ss = newSpreadsheet(app);
  const r1 = plain(app.ensureSchema_(ss));
  assert.equal(r1.created.length, 20);
  assert.equal(r1.removedBlankDefaultSheet, true);
  const names = ss.getSheets().map((s) => s.getName()).sort();
  assert.deepEqual(names, plain(app.SCHEMA_TAB_ORDER).slice().sort());
  const r2 = plain(app.ensureSchema_(ss));
  assert.deepEqual(r2.created, [], 'second run creates nothing');
  assert.deepEqual(r2.columnsAdded, {});
});

test('ensureSchema_ never clears populated rows and keeps unknown columns (legacy fixture)', () => {
  const { app } = loadApp();
  const ss = newSpreadsheet(app);
  // Synthetic legacy "v0" Settings tab: missing updated_at, has a custom column and data.
  const legacy = ss.insertSheet('Settings');
  legacy.getRange(1, 1, 3, 3).setValues([
    ['key', 'value', 'legacy_note'],
    ['display_name', 'Legacy User', 'keep me'],
    ['theme', 'dark', '']
  ]);
  const sheet1 = ss.getSheetByName('Sheet1');
  sheet1.getRange(1, 1).setValue('not blank'); // populated default sheet must NOT be deleted
  const r = plain(app.ensureSchema_(ss));
  assert.deepEqual(r.columnsAdded, { Settings: ['updated_at'] });
  assert.equal(r.removedBlankDefaultSheet, false);
  const vals = ss.getSheetByName('Settings').getRange(1, 1, 3, 4).getValues();
  assert.deepEqual(plain(vals), [
    ['key', 'value', 'legacy_note', 'updated_at'],
    ['display_name', 'Legacy User', 'keep me', ''],
    ['theme', 'dark', '', '']
  ]);
  assert.ok(ss.getSheetByName('Sheet1'), 'populated Sheet1 kept');
});

test('ensureSchema_ fails closed BEFORE writing anything when a tab is malformed', () => {
  const { app } = loadApp();
  const ss = newSpreadsheet(app);
  const bad = ss.insertSheet('Tags');
  bad.getRange(1, 1, 2, 2).setValues([['tag_id', 'tag_id'], ['x', 'y']]);
  assert.throws(() => app.ensureSchema_(ss), (e) => e.code === 'STORAGE_ERROR');
  assert.equal(ss.getSheetByName('Tasks'), null, 'no tabs created after failure');
});

test('repository writes user text literally (formula injection is neutralized)', () => {
  const { app } = loadApp();
  const ss = newSpreadsheet(app);
  app.ensureSchema_(ss);
  app.writeSettings_(ss, { display_name: '=IMPORTXML("http://evil","//a")', theme: '+cmd' });
  const s = plain(app.readSettings_(ss));
  assert.equal(s.display_name, '=IMPORTXML("http://evil","//a")');
  assert.equal(s.theme, '+cmd');
  const raw = ss.getSheetByName('Settings').getRange(2, 2).getValues()[0][0];
  assert.ok(!String(raw).startsWith('#FORMULA'), 'stored as text, not formula');
});

test('openTable_ fails closed when a required column is missing', () => {
  const { app } = loadApp();
  const ss = newSpreadsheet(app);
  const t = ss.insertSheet('Settings');
  t.getRange(1, 1, 1, 2).setValues([['key', 'value']]);
  assert.throws(() => app.openTable_(ss, 'Settings'), (e) => e.code === 'STORAGE_ERROR');
});
