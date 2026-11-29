'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp, wire } = require('./harness/load');

test('invited account passes identity check', () => {
  const { app } = loadApp({ user: 'alice@example.com' });
  assert.equal(app.requireIdentity_().email, 'alice@example.com');
});

test('email comparison is case-insensitive but never trusts client input', () => {
  const { app } = loadApp({ user: 'Alice@Example.COM' });
  assert.equal(app.requireIdentity_().email, 'alice@example.com');
});

test('uninvited account is denied (fail closed)', () => {
  const { app } = loadApp({ user: 'mallory@example.com' });
  assert.throws(() => app.requireIdentity_(), (e) => e.code === 'ACCESS_DENIED');
});

test('unavailable identity (blank email) is denied', () => {
  const { app, world } = loadApp();
  world.currentUser = '';
  assert.throws(() => app.requireIdentity_(), (e) => e.code === 'AUTH_REQUIRED');
});

test('execute-as-owner misdeployment is detected and refused', () => {
  const { app, world } = loadApp({ user: 'bob@example.com' });
  world.effectiveUser = 'owner@example.com';
  assert.throws(() => app.requireIdentity_(), (e) => e.code === 'ACCESS_DENIED');
});

test('default mode is invite_only when ACCESS_MODE is missing or unknown', () => {
  const { app, world } = loadApp({ user: 'carol@example.com' });
  delete world.scriptProps.ACCESS_MODE;
  assert.throws(() => app.requireIdentity_(), (e) => e.code === 'ACCESS_DENIED');
  world.scriptProps.ACCESS_MODE = 'ANYONE_ANONYMOUS';
  assert.throws(() => app.requireIdentity_(), (e) => e.code === 'ACCESS_DENIED');
});

test('empty allowlist in invite_only denies everyone', () => {
  const { app, world } = loadApp({ user: 'alice@example.com' });
  world.scriptProps.ALLOWED_EMAILS = '';
  assert.throws(() => app.requireIdentity_(), (e) => e.code === 'ACCESS_DENIED');
});

test('any_signed_in mode allows any signed-in Google account but still requires identity', () => {
  const { app, world } = loadApp({ user: 'carol@example.com', accessMode: 'any_signed_in' });
  assert.equal(app.requireIdentity_().email, 'carol@example.com');
  world.currentUser = '';
  assert.throws(() => app.requireIdentity_(), (e) => e.code === 'AUTH_REQUIRED');
});

test('public endpoints return safe error shapes without stacks for denied users', () => {
  const { app } = loadApp({ user: 'mallory@example.com' });
  const res = wire(app.getBootstrap());
  assert.equal(res.ok, false);
  assert.equal(res.error.code, 'ACCESS_DENIED');
  assert.ok(!/at .*\.gs|stack/i.test(JSON.stringify(res)));
  for (const fn of ['saveSettings', 'getOperationStatus']) {
    const r = wire(app[fn]({ displayName: 'x' }, '3f1c2a9e-1b2c-4d5e-8f90-abcdef123456', 1));
    assert.equal(r.ok, false, fn);
    assert.ok(['ACCESS_DENIED', 'VALIDATION'].includes(r.error.code), fn + ' -> ' + r.error.code);
  }
  const p = wire(app.provisionWorkspace({ displayName: 'Mallory' }, '3f1c2a9e-1b2c-4d5e-8f90-abcdef123456'));
  assert.equal(p.error.code, 'ACCESS_DENIED');
});

test('doGet serves denial page (no app shell) to uninvited users', () => {
  const { app } = loadApp({ user: 'mallory@example.com' });
  const out = app.doGet();
  assert.equal(out._file, 'Login');
  assert.equal(out._template.denialCode, 'ACCESS_DENIED');
  assert.equal(out.meta.viewport.includes('viewport-fit=cover'), true);
});

test('doGet serves the app shell to invited users without exposing storage IDs', () => {
  const { app } = loadApp({ user: 'alice@example.com' });
  const out = app.doGet();
  assert.equal(out._file, 'Index');
  const keys = Object.keys(out._template).filter((k) => !k.startsWith('_') && typeof out._template[k] !== 'function');
  assert.deepEqual(keys.sort(), ['appName', 'appVersion']);
});

test('include_ only serves known partials', () => {
  const { app } = loadApp();
  assert.ok(app.include_('Styles').includes('Styles'));
  assert.throws(() => app.include_('Code'));
  assert.throws(() => app.include_('../secrets'));
});

test('unknown internal errors are reported generically and logged without personal data', () => {
  const { app, fakes } = loadApp();
  const res = wire(app.respond_('req-12345678', () => { throw new Error('Sheet "Alice private notes" failed'); }));
  assert.equal(res.ok, false);
  assert.equal(res.error.code, 'STORAGE_ERROR');
  assert.ok(!res.error.message.includes('Alice'));
  assert.ok(fakes.globals.console.errors.every((m) => !m.includes('Alice')));
});

test('ALLOWED_DOMAINS=gov.my admits every gov.my hospital domain, nothing else', () => {
  const { app, world } = loadApp({ user: 'staff@hkl.gov.my', allowed: '' });
  world.scriptProps.ALLOWED_DOMAINS = 'gov.my';
  for (const ok of ['staff@hkl.gov.my', 'a@moh.gov.my', 'b@hospital.sabah.gov.my', 'C@HTAR.GOV.MY', 'd@gov.my']) {
    world.currentUser = ok;
    assert.equal(app.requireIdentity_().email, ok.toLowerCase(), ok);
  }
  for (const bad of ['x@evilgov.my', 'x@gov.my.attacker.com', 'x@gmail.com', 'x@moh.gov.my.example.com', 'x@govmy']) {
    world.currentUser = bad;
    assert.throws(() => app.requireIdentity_(), (e) => ['ACCESS_DENIED', 'AUTH_REQUIRED'].includes(e.code), bad);
  }
});

test('domain list parsing rejects bare TLDs and junk; emails list still works alongside', () => {
  const { app, world } = loadApp({ user: 'guest@gmail.com', allowed: 'guest@gmail.com' });
  assert.deepEqual(JSON.parse(JSON.stringify(app.parseDomainList_(' @Gov.MY, .gov.my ; my, com, *.x, hkl.gov.my'))), ['gov.my', 'hkl.gov.my']);
  world.scriptProps.ALLOWED_DOMAINS = 'gov.my';
  assert.equal(app.requireIdentity_().email, 'guest@gmail.com', 'explicit invite still honoured');
});
