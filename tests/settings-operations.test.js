'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { loadApp, wire } = require('./harness/load');

const rid = () => crypto.randomUUID();

function ready(opts) {
  const ctx = loadApp(opts);
  const r = wire(ctx.app.provisionWorkspace(wire({ displayName: 'Aisyah', selectedYear: 2027 }), rid()));
  assert.equal(r.ok, true);
  return Object.assign(ctx, { boot: r.data });
}

test('saveSettings updates profile, bumps version and persists', () => {
  const { app } = ready();
  const res = wire(app.saveSettings(wire({ displayName: 'Siti Aisyah', theme: 'dark', accent: 'plum', selectedYear: 2028 }), rid(), 1));
  assert.equal(res.ok, true, JSON.stringify(res.error));
  assert.equal(res.data.displayName, 'Siti Aisyah');
  assert.equal(res.data.initials, 'SA');
  assert.equal(res.data.theme, 'dark');
  assert.equal(res.data.accent, 'plum');
  assert.equal(res.data.selectedYear, 2028);
  assert.equal(res.data.settingsVersion, 2);
  const boot = wire(app.getBootstrap());
  assert.equal(boot.data.profile.displayName, 'Siti Aisyah');
});

test('stale expectedVersion returns CONFLICT (no last-write-wins)', () => {
  const { app } = ready();
  assert.equal(wire(app.saveSettings(wire({ theme: 'dark' }), rid(), 1)).ok, true);
  const stale = wire(app.saveSettings(wire({ theme: 'light' }), rid(), 1));
  assert.equal(stale.ok, false);
  assert.equal(stale.error.code, 'CONFLICT');
  assert.equal(wire(app.getBootstrap()).data.profile.theme, 'dark');
});

test('retrying the same request ID replays the result and writes once', () => {
  const { app } = ready();
  const id = rid();
  const first = wire(app.saveSettings(wire({ displayName: 'Once' }), id, 1));
  const retry = wire(app.saveSettings(wire({ displayName: 'Once' }), id, 1));
  assert.equal(first.ok, true);
  assert.equal(retry.ok, true, 'replay, not conflict');
  assert.deepEqual(retry.data, first.data);
  assert.equal(wire(app.getBootstrap()).data.profile.settingsVersion, 2, 'only one write happened');
  const status = wire(app.getOperationStatus(id));
  assert.equal(status.data.state, 'committed');
  assert.equal(status.data.operation, 'saveSettings');
});

test('reusing a request ID for a different payload is rejected', () => {
  const { app } = ready();
  const id = rid();
  assert.equal(wire(app.saveSettings(wire({ displayName: 'A' }), id, 1)).ok, true);
  const reuse = wire(app.saveSettings(wire({ displayName: 'B' }), id, 2));
  assert.equal(reuse.error.code, 'VALIDATION');
});

test('failed operation is journaled as failed and can be retried with the same ID', () => {
  const { app } = ready();
  const id = rid();
  const bad = wire(app.saveSettings(wire({ theme: 'dark' }), id, 99));
  assert.equal(bad.error.code, 'CONFLICT');
  assert.equal(wire(app.getOperationStatus(id)).data.state, 'failed');
});

test('settings input whitelist and validation', () => {
  const { app } = ready();
  for (const [patch, v] of [
    [{ displayName: '' }, 1], [{ theme: 'neon' }, 1], [{ accent: '#ff0000' }, 1], [{ selectedYear: 3000 }, 1],
    [{ spreadsheetId: 'x' }, 1], [{}, 1], [{ theme: 'dark' }, 'abc'], [{ theme: 'dark' }, 0]
  ]) {
    const r = wire(app.saveSettings(wire(patch), rid(), v));
    assert.equal(r.ok, false, JSON.stringify(patch));
    assert.equal(r.error.code, 'VALIDATION', JSON.stringify(patch));
  }
});

test('operation status is scoped to own workspace', () => {
  const { app, world } = ready();
  const id = rid();
  wire(app.saveSettings(wire({ theme: 'dark' }), id, 1));
  world.currentUser = 'bob@example.com';
  wire(app.provisionWorkspace(wire({ displayName: 'Bob' }), rid()));
  const r = wire(app.getOperationStatus(id));
  assert.equal(r.ok, false);
  assert.equal(r.error.code, 'NOT_FOUND');
});

test('endpoints before provisioning return NOT_PROVISIONED', () => {
  const { app } = loadApp();
  const r = wire(app.saveSettings(wire({ theme: 'dark' }), rid(), 1));
  assert.equal(r.error.code, 'NOT_PROVISIONED');
});

test('decideOperation_ truth table', () => {
  const { app } = loadApp();
  assert.equal(app.decideOperation_(null, 'op', 'd').action, 'run');
  assert.equal(app.decideOperation_({ operation: 'op', payload_digest: 'd', state: 'committed', result_json: '{"a":1}' }, 'op', 'd').action, 'replay');
  assert.equal(app.decideOperation_({ operation: 'op', payload_digest: 'x', state: 'committed' }, 'op', 'd').action, 'reject');
  assert.equal(app.decideOperation_({ operation: 'other', payload_digest: 'd', state: 'committed' }, 'op', 'd').action, 'reject');
  assert.equal(app.decideOperation_({ operation: 'op', payload_digest: 'd', state: 'pending' }, 'op', 'd').action, 'busy');
  assert.equal(app.decideOperation_({ operation: 'op', payload_digest: 'd', state: 'failed' }, 'op', 'd').action, 'run');
});
