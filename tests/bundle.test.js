'use strict';
/** The copy-paste bundle must behave exactly like the multi-file project. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');
const { createGoogleFakes } = require('./harness/gas-fakes');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'deploy', 'apps-script');
execFileSync(process.execPath, [path.join(ROOT, 'tools', 'bundle.js')]);

test('bundle has exactly 4 files and no unresolved includes', () => {
  assert.deepEqual(fs.readdirSync(OUT).sort(), ['Code.gs', 'Index.html', 'Login.html', 'appsscript.json']);
  for (const f of ['Index.html', 'Login.html']) {
    const html = fs.readFileSync(path.join(OUT, f), 'utf8');
    assert.ok(!/include_\(/.test(html), f);
    assert.ok(html.includes('--accent'), f + ' has styles inlined');
    for (const m of html.matchAll(/<\?=\s*([A-Za-z]+)\s*\?>/g)) {
      assert.ok(['appName', 'appVersion', 'denialMessage', 'denialCode'].includes(m[1]), m[1]);
    }
  }
  assert.ok(fs.readFileSync(path.join(OUT, 'Index.html'), 'utf8').includes('function boot()'), 'client inlined');
  assert.ok(!fs.readFileSync(path.join(OUT, 'Index.html'), 'utf8').includes('__LP_DEMO__ = true'), 'no demo mock in deploy bundle');
});

test('bundled Code.gs provisions a workspace end-to-end with fakes', () => {
  const fakes = createGoogleFakes({ user: 'staff@hkl.gov.my' });
  const ctx = vm.createContext(Object.assign({}, fakes.globals));
  vm.runInContext(fs.readFileSync(path.join(OUT, 'Code.gs'), 'utf8'), ctx);
  fakes.world.scriptProps.ALLOWED_DOMAINS = 'gov.my';
  const res = JSON.parse(JSON.stringify(ctx.provisionWorkspace({ displayName: 'Staff' }, '3f1c2a9e-1b2c-4d5e-8f90-abcdef123456')));
  assert.equal(res.ok, true, JSON.stringify(res.error));
  assert.equal(res.data.categories.length, 10);
  assert.equal(ctx.doGet()._file, 'Index');
});

test('bundled manifest equals source manifest', () => {
  assert.equal(fs.readFileSync(path.join(OUT, 'appsscript.json'), 'utf8'), fs.readFileSync(path.join(ROOT, 'personal', 'appsscript.json'), 'utf8'));
});

test('client CLIENT_VERSION matches server APP.VERSION (mismatch banner would show otherwise)', () => {
  const client = fs.readFileSync(path.join(ROOT, 'personal', 'Client.html'), 'utf8').match(/CLIENT_VERSION = '([^']+)'/)[1];
  const server = fs.readFileSync(path.join(ROOT, 'personal', 'Config.gs'), 'utf8').match(/VERSION: '([^']+)'/)[1];
  assert.equal(client, server);
});
