'use strict';
/** The fakes must model the Google behaviours TeamPlanner's security depends on. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGoogleFakes } = require('./harness/gas-fakes');

const OWNER = 'owner@example.gov.my';
function setup() {
  const { world, globals } = createGoogleFakes({ user: OWNER, ownerDomain: 'example.gov.my' });
  const ss = globals.SpreadsheetApp.create('db');
  return { world, g: globals, id: ss.getId() };
}

test('Viewer can read but not write a shared Sheet; stranger cannot even read', () => {
  const { world, g, id } = setup();
  world.share(id, 'viewer@hospital.example.gov.my', 'viewer');
  world.currentUser = 'viewer@hospital.example.gov.my';
  const sh = g.SpreadsheetApp.openById(id).getSheets()[0];
  assert.deepEqual(sh.getRange(1, 1).getValues(), [['']]);
  assert.throws(() => sh.appendRow(['x']), /do not have permission/);
  world.currentUser = 'stranger@hospital.example.gov.my';
  assert.throws(() => g.SpreadsheetApp.openById(id), /No item with the given ID/);
});

test('owner execution writes as the owner even when a Viewer is at the keyboard', () => {
  const { world, g, id } = setup();
  world.share(id, 'viewer@hospital.example.gov.my', 'viewer');
  world.currentUser = 'viewer@hospital.example.gov.my';
  world.effectiveUser = OWNER;
  g.SpreadsheetApp.openById(id).getSheets()[0].appendRow(['written by owner']);
  assert.equal(g.Session.getEffectiveUser().getEmail(), OWNER);
});

test('owner execution hides the email of visitors from another Workspace domain', () => {
  const { world, g } = setup();
  world.effectiveUser = OWNER;
  world.currentUser = 'h@hospital.example.gov.my';
  assert.equal(g.Session.getActiveUser().getEmail(), '');
  world.currentUser = 'm@example.gov.my';
  assert.equal(g.Session.getActiveUser().getEmail(), 'm@example.gov.my');
  world.effectiveUser = null;
  world.currentUser = 'h@hospital.example.gov.my';
  assert.equal(g.Session.getActiveUser().getEmail(), 'h@hospital.example.gov.my');
});

test('DriveApp fails like the real runtime under drive.file; Drive advanced service works', () => {
  const { g } = setup();
  assert.throws(() => g.DriveApp.createFolder('x'), /Required permissions: https:\/\/www.googleapis.com\/auth\/drive/);
  const f = g.Drive.Files.create({ name: 'x', mimeType: 'application/vnd.google-apps.folder' });
  assert.ok(f.id);
});

test('tokeninfo returns 200 for a live token and 400 for unknown or expired ones', () => {
  const { world, g } = setup();
  const t = world.issueToken('a@hospital.example.gov.my');
  assert.equal(g.UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?access_token=' + t).getResponseCode(), 200);
  assert.equal(g.UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?access_token=nope').getResponseCode(), 400);
  const e = world.issueToken('a@hospital.example.gov.my', { expires_in: '0' });
  assert.equal(g.UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?access_token=' + e).getResponseCode(), 400);
});
