'use strict';
/** Role allowlist from Script Properties, fail-closed, server-side on every endpoint. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { loadClinical, provisioned, CLINICAL_DIR } = require('./harness/load');

const ADMIN_ENDPOINTS = {
  getAdminSetup: [], provisionWorkbook: [{}, 'req-x-00000001'], previewSync: [], saveMapping: [{}, 'req-x-00000002'],
  saveSourceConfig: [{ adapter: 'synthetic_fixture' }, 'req-x-00000003'], saveRuleSettings: [{ rule24hEnabled: true, freshnessMinutes: 60 }, 'req-x-00000004'],
  setDemoSnapshot: [1, 'req-x-00000005']
};
const CLINICIAN_ENDPOINTS = {
  getBootstrap: [], getQueue: [{}], getEpisode: ['ep-00000000'], refreshSource: ['req-y-00000001'],
  setNextDue: ['ep-00000000', {}, 'req-y-00000002'], recordFollowUp: [{}, 'req-y-00000003'],
  correctFollowUp: ['ev-00000000', {}, 'req-y-00000004'], acknowledgeReview: ['ep-00000000', {}, 'req-y-00000005'],
  getDashboard: [{}], getOperationStatus: ['req-y-00000006']
};

test('the public endpoint list is exactly the documented one', () => {
  const pub = [];
  for (const f of fs.readdirSync(CLINICAL_DIR).filter((x) => x.endsWith('.gs'))) {
    for (const m of fs.readFileSync(path.join(CLINICAL_DIR, f), 'utf8').matchAll(/^function\s+([A-Za-z0-9_$]+)\s*\(/gm)) {
      if (!m[1].endsWith('_')) pub.push(m[1]);
    }
  }
  assert.deepEqual(pub.sort(), ['doGet'].concat(Object.keys(ADMIN_ENDPOINTS), Object.keys(CLINICIAN_ENDPOINTS)).sort());
});

test('non-allowlisted account is denied on every endpoint (no data returned)', () => {
  const env = provisioned();
  env.as('stranger@elsewhere.example');
  for (const [fn, args] of Object.entries(Object.assign({}, ADMIN_ENDPOINTS, CLINICIAN_ENDPOINTS))) {
    const r = env.app[fn](...args);
    assert.equal(r.ok, false, fn);
    assert.equal(r.error.code, 'ACCESS_DENIED', fn);
    assert.equal(r.data, undefined, fn);
  }
});

test('clinician calling any admin endpoint is denied', () => {
  const env = provisioned();
  env.as('clin.a@demo.example');
  for (const [fn, args] of Object.entries(ADMIN_ENDPOINTS)) {
    const r = env.app[fn](...args);
    assert.equal(r.ok, false, fn);
    assert.equal(r.error.code, 'ACCESS_DENIED', fn);
  }
  assert.equal(env.app.getQueue({}).ok, true, 'clinician can view the queue');
});

test('fail closed: missing, invalid JSON or unknown role values deny everyone', () => {
  for (const roles of [null, '{not json', '[]', JSON.stringify({ 'admin@demo.example': 'superuser' }), JSON.stringify({ 'admin@demo.example': true })]) {
    const env = loadClinical({ roles });
    const r = env.app.getBootstrap();
    assert.equal(r.ok, false, String(roles));
    assert.equal(r.error.code, 'ACCESS_DENIED');
  }
  const env = loadClinical({ roles: { ' Admin@Demo.Example ': 'ADMIN' } });
  assert.equal(env.app.getBootstrap().ok, true, 'emails and roles normalized');
});

test('no signed-in identity or execute-as-owner deployment is refused', () => {
  const env = loadClinical();
  env.world.currentUser = '';
  assert.equal(env.app.getBootstrap().error.code, 'AUTH_REQUIRED');
  const env2 = loadClinical();
  env2.world.effectiveUser = 'owner@demo.example';
  assert.equal(env2.app.getBootstrap().error.code, 'ACCESS_DENIED');
});

test('doGet renders the denial state without data for unauthorized users', () => {
  const env = loadClinical();
  env.as('stranger@elsewhere.example');
  const page = env.app.doGet();
  assert.equal(page._template.denied, true);
  assert.match(page.title, /SYNTHETIC DEMO/);
  env.as('clin.a@demo.example');
  assert.equal(env.app.doGet()._template.denied, false);
});

test('clinician without workbook sharing gets NOT_PROVISIONED (Sheets ACL is the real boundary)', () => {
  const env = provisioned({ share: false });
  env.as('clin.a@demo.example');
  const r = env.app.getQueue({});
  assert.equal(r.ok, false);
  assert.equal(r.error.code, 'NOT_PROVISIONED');
});

test('errors never echo internal details; unexpected errors are logged by type only', () => {
  const env = provisioned();
  env.app.readTab_ = () => { throw new Error('SYN-0001 Ward S1 secret detail'); };
  const r = env.app.getQueue({});
  assert.equal(r.ok, false);
  assert.ok(!/SYN-0001|Ward/.test(JSON.stringify(r)));
  assert.ok(env.fakes.globals.console.errors.every((m) => !/SYN-|Ward/.test(m)));
});
