'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { loadApp, wire } = require('./harness/load');

const rid = () => crypto.randomUUID();
const SETUP = { displayName: 'Aisyah', selectedYear: 2027, theme: 'system', accent: 'forest', starterTags: true };

function provision(app, input = SETUP, requestId = rid()) {
  return wire(app.provisionWorkspace(wire(input), requestId));
}

test('first bootstrap asks for onboarding and exposes no storage IDs', () => {
  const { app } = loadApp();
  const res = wire(app.getBootstrap());
  assert.equal(res.ok, true);
  assert.equal(res.data.state, 'needs_onboarding');
  assert.equal(res.data.identity.email, 'alice@example.com');
  assert.ok(!/fld_|fil_|LP_SPREADSHEET/.test(JSON.stringify(res)));
});

test('provisioning creates one private workbook + folders and seeds once', () => {
  const { app, world } = loadApp();
  const res = provision(app);
  assert.equal(res.ok, true, JSON.stringify(res.error));
  assert.equal(res.data.state, 'ready');
  assert.equal(res.data.profile.displayName, 'Aisyah');
  assert.equal(res.data.profile.selectedYear, 2027);
  assert.equal(res.data.categories.length, 14);
  assert.equal(res.data.categories[0].name, 'Briefing', 'alphabetical');
  assert.equal(res.data.categories.find((c) => c.name === 'Meeting').color, '#597DBA');
  assert.equal(res.data.tags.length, 0, 'new users start with an empty tag library');
  assert.equal(res.data.workspace.schemaVersion, 3);
  assert.equal(wire(app.getPrivacyStatus()).data.workbookSharing, 'private');
  assert.equal(world.calls.createSpreadsheet, 1);
  assert.equal(world.calls.createFolder, 2);
  const props = world.userProps['alice@example.com'];
  assert.equal(props.LP_PROVISION_STATE, 'ready');
  const ss = world.spreadsheets[props.LP_SPREADSHEET_ID];
  assert.equal(ss.tz, 'Asia/Kuala_Lumpur');
  assert.equal(world.files[props.LP_SPREADSHEET_ID].parentId, props.LP_ROOT_FOLDER_ID, 'workbook moved into private root folder');
  assert.ok(!/fld_|fil_/.test(JSON.stringify(res)), 'no Drive IDs returned to client');
});

test('repeat provisioning is idempotent: no new resources, no reseeding, prefs preserved', () => {
  const { app, world } = loadApp();
  provision(app);
  const again = provision(app, Object.assign({}, SETUP, { displayName: 'Different Name', theme: 'dark' }));
  assert.equal(again.ok, true);
  assert.equal(world.calls.createSpreadsheet, 1);
  assert.equal(world.calls.createFolder, 2);
  assert.equal(again.data.categories.length, 14);
  assert.equal(again.data.tags.length, 0);
  assert.equal(again.data.profile.displayName, 'Aisyah', 'existing preference not overwritten by re-run');
  assert.equal(again.data.profile.theme, 'system');
});

test('interrupted provisioning resumes from checkpoint without duplicates', () => {
  const { app, world } = loadApp();
  world.failNext.createSpreadsheet = true;
  const first = provision(app);
  assert.equal(first.ok, false);
  assert.equal(first.error.retryable, true);
  const props = world.userProps['alice@example.com'];
  assert.equal(props.LP_PROVISION_STATE, 'in_progress');
  assert.ok(props.LP_ROOT_FOLDER_ID && props.LP_DOCUMENTS_FOLDER_ID);
  assert.ok(!props.LP_SPREADSHEET_ID);
  const boot = wire(app.getBootstrap());
  assert.equal(boot.data.state, 'needs_onboarding');
  assert.equal(boot.data.provisionState, 'in_progress');
  const second = provision(app);
  assert.equal(second.ok, true);
  assert.equal(world.calls.createFolder, 2, 'folders reused, not recreated');
  assert.equal(world.calls.createSpreadsheet, 1);
});

test('partially seeded workspace is completed without duplicate categories/tags', () => {
  const { app, world } = loadApp();
  provision(app);
  const props = world.userProps['alice@example.com'];
  props.LP_PROVISION_STATE = 'in_progress'; // simulate crash after seeding
  const ss = app.SpreadsheetApp.openById(props.LP_SPREADSHEET_ID);
  const res = provision(app);
  assert.equal(res.ok, true);
  assert.equal(app.readAll_(app.openTable_(ss, 'Categories')).length, 14);
  assert.equal(app.readAll_(app.openTable_(ss, 'Tags')).length, 0);
});

test('tag library starts empty (no starter tags unless explicitly requested)', () => {
  const { app } = loadApp();
  const res = provision(app, Object.assign({}, SETUP));
  assert.equal(res.ok, true);
  assert.equal(res.data.tags.length, 0);
  assert.equal(res.data.categories.length, 14);
});

test('concurrent setup while lock is held returns BUSY (retryable), creates nothing', () => {
  const { app, world } = loadApp();
  world.lockBusy = true;
  const res = provision(app);
  assert.equal(res.ok, false);
  assert.equal(res.error.code, 'BUSY');
  assert.equal(res.error.retryable, true);
  assert.equal(world.calls.createSpreadsheet, 0);
  assert.equal(world.calls.createFolder, 0);
});

test('onboarding input is validated and whitelisted', () => {
  const { app, world } = loadApp();
  for (const bad of [
    { displayName: '' },
    { displayName: 'x'.repeat(41) },
    { displayName: 'A', selectedYear: 1999 },
    { displayName: 'A', theme: 'neon' },
    { displayName: 'A', accent: 'red' },
    { displayName: 'A', spreadsheetId: 'fil_attacker' },
    { displayName: 'A', role: 'admin' }
  ]) {
    const r = provision(app, bad);
    assert.equal(r.ok, false, JSON.stringify(bad));
    assert.equal(r.error.code, 'VALIDATION', JSON.stringify(bad));
  }
  assert.equal(world.calls.createSpreadsheet, 0);
  assert.equal(wire(app.provisionWorkspace(wire(SETUP), 'bad id!')).error.code, 'VALIDATION');
});

test('TWO-ACCOUNT ISOLATION: B gets an independent blank workspace and cannot reach A', () => {
  const { app, world } = loadApp();
  provision(app, Object.assign({}, SETUP, { displayName: 'Alice' }));
  const aProps = Object.assign({}, world.userProps['alice@example.com']);

  world.currentUser = 'bob@example.com';
  const bBoot = wire(app.getBootstrap());
  assert.equal(bBoot.data.state, 'needs_onboarding', 'B starts blank');
  const b = provision(app, Object.assign({}, SETUP, { displayName: 'Bob' }));
  assert.equal(b.ok, true);
  assert.equal(b.data.profile.displayName, 'Bob');
  assert.equal(b.data.identity.email, 'bob@example.com');
  const bProps = world.userProps['bob@example.com'];
  assert.notEqual(bProps.LP_SPREADSHEET_ID, aProps.LP_SPREADSHEET_ID);
  assert.notEqual(bProps.LP_DOCUMENTS_FOLDER_ID, aProps.LP_DOCUMENTS_FOLDER_ID);
  // Same tag names exist independently with different IDs.
  world.currentUser = 'alice@example.com';
  const aBoot = wire(app.getBootstrap());
  const aTagIds = aBoot.data.tags.map((t) => t.id);
  assert.ok(b.data.tags.every((t) => !aTagIds.includes(t.id)));
  assert.equal(aBoot.data.profile.displayName, 'Alice');

  // Even if B's properties were tampered to point at A's workbook, ownership check fails closed.
  world.currentUser = 'bob@example.com';
  bProps.LP_SPREADSHEET_ID = aProps.LP_SPREADSHEET_ID;
  const forged = wire(app.getBootstrap());
  assert.equal(forged.ok, false);
  assert.equal(forged.error.code, 'STORAGE_ERROR');
  assert.ok(!JSON.stringify(forged).includes('Alice'));
});

test('workspace owned by another account is refused even if shared with the caller', () => {
  const { app, world } = loadApp();
  provision(app);
  world.currentUser = 'bob@example.com';
  provision(app, Object.assign({}, SETUP, { displayName: 'Bob' }));
  const bobSs = world.userProps['bob@example.com'].LP_SPREADSHEET_ID;
  world.files[bobSs].sharedWith.push('alice@example.com'); // Bob shared his sheet with Alice in Drive
  world.currentUser = 'alice@example.com';
  world.userProps['alice@example.com'].LP_SPREADSHEET_ID = bobSs; // tampered pointer
  const res = wire(app.getBootstrap());
  assert.equal(res.ok, false);
  assert.equal(res.error.code, 'STORAGE_ERROR');
  assert.match(res.error.message, /ownership/i);
});

test('trashed workbook is reported, never silently recreated', () => {
  const { app, world } = loadApp();
  provision(app);
  const props = world.userProps['alice@example.com'];
  world.files[props.LP_SPREADSHEET_ID].trashed = true;
  const res = wire(app.getBootstrap());
  assert.equal(res.ok, false);
  assert.equal(res.error.code, 'STORAGE_ERROR');
  assert.match(res.error.message, /trash/i);
  assert.equal(world.calls.createSpreadsheet, 1);
});

test('link-shared workbook is surfaced in the privacy check', () => {
  const { app, world } = loadApp();
  provision(app);
  const props = world.userProps['alice@example.com'];
  world.files[props.LP_SPREADSHEET_ID].sharing = 'ANYONE_WITH_LINK';
  const res = wire(app.getPrivacyStatus());
  assert.equal(res.data.workbookSharing, 'link_shared');
});

test('revoked account loses access to its endpoints (data untouched)', () => {
  const { app, world } = loadApp();
  provision(app);
  world.scriptProps.ALLOWED_EMAILS = 'bob@example.com';
  const res = wire(app.getBootstrap());
  assert.equal(res.error.code, 'ACCESS_DENIED');
  const props = world.userProps['alice@example.com'];
  assert.ok(world.spreadsheets[props.LP_SPREADSHEET_ID], 'revocation does not delete data');
});

test('setup failure names the step and Google reason, with emails/IDs redacted', () => {
  const { app, world } = loadApp();
  world.failNext.createSpreadsheet = true;
  const r = provision(app);
  assert.equal(r.ok, false);
  assert.match(r.error.message, /step: create_workbook/);
  assert.match(r.error.message, /Service error: Spreadsheets/);
  assert.equal(app.safeErrorDetail_(new Error('No access for alice@example.com to 1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789')), 'No access for [email] to [id]');
});

test('existing v1 workspace with data is upgraded to schema v3 additively on next use', () => {
  const { app, world } = loadApp();
  provision(app);
  const props = world.userProps['alice@example.com'];
  const ss = app.SpreadsheetApp.openById(props.LP_SPREADSHEET_ID);
  const saved = wire(app.saveTask(wire({ title: 'Keep me', unscheduled: true }), rid()));
  assert.equal(saved.ok, true);
  // Simulate a v1 workbook: drop the v2 columns' headers and mark schema 1.
  const rec = ss.getSheetByName('Recurrence');
  const hdr = rec.getRange(1, 1, 1, rec.getLastColumn()).getValues()[0];
  rec.getRange(1, hdr.indexOf('generated_through') + 1, 1, 2).setValues([['', '']]);
  app.writeSettings_(ss, { schema_version: '1' });
  const boot = wire(app.getBootstrap());
  assert.equal(boot.ok, true, JSON.stringify(boot.error));
  assert.equal(boot.data.workspace.schemaVersion, 3);
  assert.ok(app.openTable_(ss, 'Recurrence').index.generated_through >= 0);
  assert.equal(boot.data.workspace.taskCount, 1, 'existing data kept');
});
