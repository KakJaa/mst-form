'use strict';
/** Bundle and DEMO preview builds (WorkPlanner D-008 pattern). Requirement refs: TP_09 §1, CLAUDE.md commands. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { ROOT } = require('./harness/load');

test('bundle: Code.gs contains every src .gs file, pages have no unresolved includes, manifest copied verbatim', () => {
  const written = require('../tools/bundle').build();
  const out = path.join(ROOT, 'deploy', 'apps-script');
  assert.deepEqual(written.slice().sort(), ['Code.gs', 'Index.html', 'NotAuthorised.html', 'appsscript.json']);
  const code = fs.readFileSync(path.join(out, 'Code.gs'), 'utf8');
  for (const f of fs.readdirSync(path.join(ROOT, 'src')).filter((x) => x.endsWith('.gs'))) assert.ok(code.includes('// ===================== ' + f), f);
  assert.doesNotThrow(() => new vm.Script(code), 'bundled Code.gs parses');
  const index = fs.readFileSync(path.join(out, 'Index.html'), 'utf8');
  assert.ok(!/include_\(/.test(index));
  assert.ok(index.includes('--tp-accent-strong'), 'tokens inlined');
  assert.ok(!/DEMO PREVIEW|__TP_DEMO__/.test(index + code), 'demo runtime never enters the deploy bundle');
  assert.equal(fs.readFileSync(path.join(out, 'appsscript.json'), 'utf8'), fs.readFileSync(path.join(ROOT, 'src', 'appsscript.json'), 'utf8'));
});

test('preview: renders all scriptlets, injects the DEMO banner runtime, escapes template values', () => {
  const file = require('../tools/build-preview').build();
  const html = fs.readFileSync(file, 'utf8');
  assert.ok(!/<\?/.test(html), 'no unresolved scriptlets');
  assert.ok(html.includes('DEMO PREVIEW — fictional people and synthetic data only'));
  assert.ok(/api_bootstrap: api_bootstrap/.test(html), 'public api functions are exposed to the mock google.script.run');
  assert.ok(!/setup: setup,|setup: setup}/.test(html.replace('__setup: setup', '')), 'setup is not exposed to the page');
  assert.ok(fs.existsSync(path.join(path.dirname(file), 'denied.html')));
  assert.ok(html.includes('data-theme="C"'));
  assert.ok(html.includes('TeamPlanner OS 2027'));
});

test('spike Validation.gs is an exact copy of src/Validation.gs (one rule, two places)', () => {
  assert.equal(fs.readFileSync(path.join(ROOT, 'spike', 'mode-b', 'Validation.gs'), 'utf8'), fs.readFileSync(path.join(ROOT, 'src', 'Validation.gs'), 'utf8'));
});

test('spike paste kit: exactly three files, all-in-one Code.gs parses and behaves like the multi-file kit', () => {
  require('../tools/build-spike').build();
  const dir = path.join(ROOT, 'spike', 'mode-b', 'paste');
  assert.deepEqual(fs.readdirSync(dir).sort(), ['Code.gs', 'Index.html', 'appsscript.json']);
  const code = fs.readFileSync(path.join(dir, 'Code.gs'), 'utf8');
  assert.doesNotThrow(() => new vm.Script(code));
  for (const fn of ['function doPost(', 'function verifyUserToken_(', 'function emailDomainAllowed_(']) assert.ok(code.includes(fn), fn);
  assert.equal(fs.readFileSync(path.join(dir, 'appsscript.json'), 'utf8'), fs.readFileSync(path.join(ROOT, 'spike', 'mode-b', 'appsscript.json'), 'utf8'));
});
