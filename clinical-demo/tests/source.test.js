'use strict';
/** The live source adapter is refused or BLOCKED; only the synthetic fixture can be read. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { loadClinical, provisioned, wire, CLINICAL_DIR } = require('./harness/load');

test('live source without an approval block is refused and not stored', () => {
  const env = provisioned();
  const r = env.app.saveSourceConfig({ adapter: 'google_sheet', spreadsheetId: 'abc' }, 'req-src-0001');
  assert.equal(r.ok, false);
  assert.equal(r.error.code, 'LIVE_SOURCE_REFUSED');
  const ss = env.app.requireWorkbook_();
  assert.equal(env.app.readSettings_(ss).source_adapter, 'synthetic_fixture');
});

test('live source WITH an approval block is still BLOCKED (Sprint 8 gate closed); values are never persisted or logged', () => {
  const env = provisioned();
  const cfg = { adapter: 'google_sheet', approval: { institution_approval_ref: 'APPROVAL-REF-TEST', approved_source_id: 'SOURCE-ID-TEST' } };
  const r = env.app.saveSourceConfig(cfg, 'req-src-0002');
  assert.equal(r.ok, false);
  assert.equal(r.error.code, 'LIVE_SOURCE_BLOCKED');
  assert.match(r.error.message, /BLOCKED/);
  const dump = JSON.stringify(env.world.spreadsheets) + JSON.stringify(env.world.scriptProps);
  assert.ok(!dump.includes('SOURCE-ID-TEST') && !dump.includes('APPROVAL-REF-TEST'));
  const audit = wire(env.app.readTab_(env.app.requireWorkbook_(), 'AuditLog')).map((a) => a.action);
  assert.ok(audit.includes('source_config_blocked'));
});

test('pure gate decision', () => {
  const { app } = loadClinical();
  assert.equal(app.evaluateSourceConfig_({ adapter: 'synthetic_fixture' }).decision, 'synthetic');
  assert.equal(app.evaluateSourceConfig_({ adapter: 'live' }).decision, 'refused');
  assert.equal(app.evaluateSourceConfig_({ adapter: 'live', approval: { institution_approval_ref: 'x' } }).decision, 'refused');
  assert.equal(app.evaluateSourceConfig_({ adapter: 'live', approval: { institution_approval_ref: 'x', approved_source_id: 'y' } }).decision, 'blocked');
  assert.equal(app.evaluateSourceConfig_(null).decision, 'refused');
  assert.equal(app.LIVE_SOURCE_ENABLED, false);
});

test('adapter refuses any non-synthetic setting even if written directly to the workbook', () => {
  const env = provisioned();
  const ss = env.app.requireWorkbook_();
  env.app.writeSettings_(ss, { source_adapter: 'google_sheet' }, 'admin@demo.example');
  const r = env.app.refreshSource('req-src-0003');
  assert.equal(r.ok, false);
  assert.equal(r.error.code, 'LIVE_SOURCE_BLOCKED');
});

test('no live access code path: clinical code never opens another spreadsheet, fetches URLs or reads Drive', () => {
  const src = fs.readdirSync(CLINICAL_DIR).filter((f) => f.endsWith('.gs')).map((f) => fs.readFileSync(path.join(CLINICAL_DIR, f), 'utf8')).join('\n');
  assert.ok(/var LIVE_SOURCE_ENABLED = false;/.test(src));
  assert.equal((src.match(/SpreadsheetApp\.openById\(/g) || []).length, 2, 'only the clinical workbook ID from Script Properties is opened');
  for (const bad of ['UrlFetchApp', 'DriveApp', 'Drive.Files', 'MailApp', 'GmailApp', 'CalendarApp', 'ScriptApp.newTrigger', 'openByUrl', 'Jdbc']) {
    assert.ok(!src.includes(bad), 'clinical code must not use ' + bad);
  }
  for (const m of src.matchAll(/SpreadsheetApp\.openById\(([^)]*)\)/g)) assert.equal(m[1].trim(), 'id');
});
