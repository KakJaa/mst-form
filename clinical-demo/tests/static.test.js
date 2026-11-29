'use strict';
/** Static checks: manifest, isolation from personal/, safe DOM, watermark, no telemetry/storage. READ-ONLY on personal/. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { CLINICAL_DIR } = require('./harness/load');

const ROOT = path.join(CLINICAL_DIR, '..');
const PERSONAL = path.join(ROOT, 'personal');
const read = (dir, f) => fs.readFileSync(path.join(dir, f), 'utf8');
const clinicalSrc = fs.readdirSync(CLINICAL_DIR).filter((f) => /\.(gs|html|json)$/.test(f));
const html = clinicalSrc.filter((f) => f.endsWith('.html'));
const gs = clinicalSrc.filter((f) => f.endsWith('.gs'));

test('manifest: separate project, execute as accessing user, signed-in only, KL timezone, V8, minimal scopes', () => {
  const m = JSON.parse(read(CLINICAL_DIR, 'appsscript.json'));
  assert.equal(m.webapp.executeAs, 'USER_ACCESSING');
  assert.equal(m.webapp.access, 'ANYONE');
  assert.equal(m.timeZone, 'Asia/Kuala_Lumpur');
  assert.equal(m.runtimeVersion, 'V8');
  assert.deepEqual(m.oauthScopes.slice().sort(), ['https://www.googleapis.com/auth/spreadsheets', 'https://www.googleapis.com/auth/userinfo.email']);
  assert.ok(!fs.existsSync(path.join(CLINICAL_DIR, '.clasp.json')), 'no deployment target committed');
});

test('clinical code has no reference to personal/ or planner internals', () => {
  for (const f of clinicalSrc) {
    const s = read(CLINICAL_DIR, f);
    for (const bad of [/personal\//i, /LifePlanner/, /LP_SPREADSHEET_ID|LP_ROOT_FOLDER_ID|LP_DOCUMENTS_FOLDER_ID/, /ALLOWED_EMAILS/, /requireWorkspace_|getUserProperties/]) {
      assert.ok(!bad.test(s), `${f} references ${bad}`);
    }
  }
  const tests = fs.readdirSync(path.join(CLINICAL_DIR, 'tests')).filter((f) => f.endsWith('.js'));
  for (const f of tests) {
    const s = read(path.join(CLINICAL_DIR, 'tests'), f);
    assert.ok(!/require\([^)]*\.\.\/\.\.\/(personal|tests)/.test(s), f + ' imports from personal or shared tests');
  }
});

test('personal planner has no reference to the clinical demo (read-only check)', () => {
  const files = fs.readdirSync(PERSONAL).filter((f) => /\.(gs|html|json)$/.test(f));
  assert.ok(files.length > 0);
  for (const f of files) {
    const s = read(PERSONAL, f);
    for (const bad of [/clinical/i, /NutriFollow/i, /CLINICAL_ROLES|CLINICAL_WORKBOOK_ID/, /patient/i, /\bMRN\b/, /SYN-\d{4}/]) {
      assert.ok(!bad.test(s), `personal/${f} references ${bad}`);
    }
  }
});

test('client never uses innerHTML/outerHTML/insertAdjacentHTML/document.write/eval; no browser storage', () => {
  for (const f of html) {
    const s = read(CLINICAL_DIR, f);
    for (const bad of ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write', 'eval(', 'new Function', 'localStorage', 'sessionStorage', 'indexedDB', 'console.log']) {
      assert.ok(!s.includes(bad), `${f} contains ${bad}`);
    }
  }
});

test('templates only use escaped printing scriptlets except include_', () => {
  for (const f of html) {
    for (const m of read(CLINICAL_DIR, f).matchAll(/<\?!=\s*([^?]+)\?>/g)) {
      assert.match(m[1].trim(), /^include_\('[A-Za-z]+'\)$/, `${f}: raw scriptlet ${m[1]}`);
    }
  }
});

test('every screen carries the SYNTHETIC DEMO watermark and banner', () => {
  const index = read(CLINICAL_DIR, 'Index.html');
  assert.match(index, /SYNTHETIC DEMO — not for clinical use/);
  assert.match(index, /id="watermark"/);
  assert.match(read(CLINICAL_DIR, 'Styles.html'), /\.watermark/);
});

test('no external network, email, telemetry, AI or logging of data', () => {
  const all = gs.map((f) => read(CLINICAL_DIR, f)).join('\n') + html.map((f) => read(CLINICAL_DIR, f)).join('\n');
  for (const bad of [/UrlFetchApp/, /MailApp|GmailApp/, /whatsapp/i, /googletagmanager|analytics\.js|gtag\(/i, /openai|anthropic|gemini/i, /Logger\.log/, /console\.log/]) {
    assert.ok(!bad.test(all), 'found ' + bad);
  }
  for (const m of all.matchAll(/console\.error\(([^;]*)\)/g)) assert.match(m[1], /^'[^']*' \+ \(err && err\.name/, 'console.error must log error type only');
  for (const m of all.matchAll(/<script[^>]+src=/g)) assert.fail('external script: ' + m[0]);
});

test('every public endpoint authorizes via requireClinicalRole_ first', () => {
  const src = read(CLINICAL_DIR, 'Code.gs');
  for (const m of src.matchAll(/^function\s+([A-Za-z0-9]+)\s*\(/gm)) {
    if (m[1] === 'doGet') continue;
    const body = src.slice(m.index, src.indexOf('\n}\n', m.index));
    assert.match(body, /requireClinicalRole_\('(view|record|refresh|configure)'\)/, m[1]);
  }
});

test('every static element id used by the client exists in Index.html', () => {
  const client = read(CLINICAL_DIR, 'Client.html');
  const index = read(CLINICAL_DIR, 'Index.html');
  const ids = new Set([...index.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const dynamic = new Set(['ack-note', 'seed-demo', 'snap', 'rule24', 'fresh', 'mapping-json', 'live-adapter', 'live-approval', 'live-source']);
  for (const m of client.matchAll(/\$\('([a-z0-9-]+)'\)/g)) {
    assert.ok(ids.has(m[1]) || dynamic.has(m[1]), 'missing element #' + m[1]);
  }
  for (const m of client.matchAll(/\[data-tab="([a-z]+)"\]/g)) assert.ok(index.includes('data-tab="' + m[1] + '"'));
});
