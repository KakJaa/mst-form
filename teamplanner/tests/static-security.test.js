'use strict';
/**
 * Static checks over source files (adapted from WorkPlanner v2.1 tests/static-security.test.js).
 * Requirement refs: TP_02 §7, T-SEC-01…05, T-FIL-03, CLAUDE.md non-negotiables.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { ROOT, SRC_DIR, SPIKE_DIR, gsFiles } = require('./harness/load');

const read = (dir, f) => fs.readFileSync(path.join(dir, f), 'utf8');
const htmlIn = (dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.html'));
const PROJECTS = [['src', SRC_DIR], ['spike', SPIKE_DIR]];

const BASE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/script.external_request',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/userinfo.email'
];

test('T-SEC-03 src manifest: Mode B Front, signed-in access, KL time, exact scopes', () => {
  const m = JSON.parse(read(SRC_DIR, 'appsscript.json'));
  assert.equal(m.webapp.executeAs, 'USER_ACCESSING');
  assert.equal(m.webapp.access, 'ANYONE');
  assert.equal(m.timeZone, 'Asia/Kuala_Lumpur');
  assert.equal(m.runtimeVersion, 'V8');
  assert.deepEqual(m.oauthScopes.slice().sort(), BASE_SCOPES.concat('https://www.googleapis.com/auth/script.scriptapp').sort());
  assert.deepEqual(m.dependencies.enabledAdvancedServices, [{ userSymbol: 'Drive', serviceId: 'drive', version: 'v3' }]);
});

test('spike manifest: same base scopes (no triggers), never anonymous', () => {
  const m = JSON.parse(read(SPIKE_DIR, 'appsscript.json'));
  assert.deepEqual(m.oauthScopes.slice().sort(), BASE_SCOPES.slice().sort());
  assert.notEqual(m.webapp.access, 'ANYONE_ANONYMOUS');
  assert.deepEqual(m.dependencies.enabledAdvancedServices, [{ userSymbol: 'Drive', serviceId: 'drive', version: 'v3' }]);
});

test('no broad scopes anywhere (gmail, mail, calendar, full drive)', () => {
  for (const [, dir] of PROJECTS) {
    for (const sc of JSON.parse(read(dir, 'appsscript.json')).oauthScopes) {
      assert.ok(!/gmail|calendar|auth\/drive$|auth\/drive\.readonly|send_mail|auth\/mail/.test(sc), sc);
    }
  }
});

function publicFunctions(dir) {
  const out = [];
  for (const f of gsFiles(dir)) {
    const src = read(dir, f);
    const starts = [...src.matchAll(/^function\s+([A-Za-z0-9_$]+)\s*\(/gm)];
    starts.forEach((m, i) => {
      if (m[1].endsWith('_')) return;
      const end = i + 1 < starts.length ? starts[i + 1].index : src.length;
      out.push({ name: m[1], file: f, body: src.slice(m.index, end) });
    });
  }
  return out;
}

// Reviewed snapshots. Adding a public function must be a deliberate change to this list.
const PUBLIC = {
  // Sprint 1 (independent part). doPost (Mode B Writer) is added only after the owner approves the S0-3 results.
  src: ['api_bootstrap', 'api_listMembers', 'api_saveMember', 'api_savePreferences', 'api_setMemberStatus', 'doGet', 'setup'],
  spike: ['doGet', 'doPost', 'spike_driveCheck', 'spike_readSheet', 'spike_tryDirectWrite', 'spike_whoami', 'spike_writeViaWriter']
};

test('T-SEC-01 only the reviewed functions are publicly callable (no trailing underscore)', () => {
  assert.deepEqual(publicFunctions(SRC_DIR).map((p) => p.name).sort(), PUBLIC.src);
  assert.deepEqual(publicFunctions(SPIKE_DIR).map((p) => p.name).sort(), PUBLIC.spike);
});

test('every src api_* endpoint uses respond_ and authenticates (frontIdentity_ or gatewayWrite_); setup requires the owner', () => {
  for (const fn of publicFunctions(SRC_DIR)) {
    if (fn.name === 'doGet') { assert.ok(/frontIdentity_\(\)/.test(fn.body) && /memberForEmail_\(/.test(fn.body), 'doGet must authenticate'); continue; }
    if (fn.name === 'setup') { assert.ok(/requireOwner_\(\)/.test(fn.body), 'setup must require the owner'); continue; }
    assert.ok(/^function api_/.test(fn.body), fn.name + ' must use the api_ prefix');
    assert.ok(/respond_\(/.test(fn.body), fn.name + ' must use respond_');
    assert.ok(/frontIdentity_\(\)|gatewayWrite_\(/.test(fn.body), fn.name + ' must authenticate');
  }
});

test('no src write endpoint writes directly: writes go through gatewayWrite_ only', () => {
  for (const fn of publicFunctions(SRC_DIR).filter((f) => /^api_(save|set)/.test(f.name))) {
    assert.ok(/gatewayWrite_\(/.test(fn.body), fn.name);
    assert.ok(!/appendRows_|updateRow_|setValues/.test(fn.body), fn.name + ' writes directly');
  }
});

test('every spike endpoint authenticates (tester list / owner check / token verification)', () => {
  for (const fn of publicFunctions(SPIKE_DIR)) {
    if (fn.name === 'doGet' || fn.name === 'spike_whoami' || fn.name === 'spike_tryDirectWrite') continue; // read-only self info / expected-refusal probe
    assert.ok(/requireTester_\(|OWNER_EMAIL|verifyUserToken_\(/.test(fn.body), fn.name + ' must authenticate');
  }
  const post = publicFunctions(SPIKE_DIR).find((p) => p.name === 'doPost').body;
  assert.ok(post.indexOf('verifyUserToken_(') < post.indexOf('appendRow('), 'Writer verifies before writing');
});

test('code never uses DriveApp (needs the full drive scope) and never changes sharing', () => {
  for (const [, dir] of PROJECTS) {
    for (const f of gsFiles(dir)) {
      const src = read(dir, f);
      assert.ok(!/DriveApp\./.test(src), f + ' uses DriveApp');
      assert.ok(!/Permissions\.(create|update|delete|insert|patch)|setSharing|addEditor|addViewer|removeEditor|removeViewer/.test(src), f + ' changes sharing');
      assert.ok(!/MailApp|GmailApp|ANYONE_ANONYMOUS/.test(src), f + ' mail/anonymous');
      assert.ok(!/getEffectiveUser\(\)\.getEmail\(\)[^;\n]*===[^;\n]*(caller|visitor)/i.test(src));
    }
  }
});

test('client never uses innerHTML/outerHTML/insertAdjacentHTML/document.write/eval/new Function', () => {
  for (const [, dir] of PROJECTS) {
    for (const f of htmlIn(dir)) {
      const src = read(dir, f);
      for (const bad of ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write', 'eval(', 'new Function']) {
        assert.ok(!src.includes(bad), `${f} contains ${bad}`);
      }
      assert.ok(!/localStorage|sessionStorage|indexedDB/.test(src), f + ' browser storage');
    }
  }
});

test('templates only use escaped printing scriptlets, except include_ of a partial', () => {
  for (const [, dir] of PROJECTS) {
    for (const f of htmlIn(dir)) {
      const src = read(dir, f);
      for (const m of src.matchAll(/<\?!=\s*([^?]+)\?>/g)) assert.match(m[1].trim(), /^include_\('[A-Za-z]+'\)$/, `${f}: raw scriptlet ${m[1]}`);
      assert.ok(!/<\?(?![=!])/.test(src), `${f}: no standard code scriptlets`);
    }
  }
});

test('no external scripts or trackers; fonts fall back to system stacks in Sprint 0', () => {
  for (const [, dir] of PROJECTS) {
    for (const f of htmlIn(dir)) {
      const src = read(dir, f);
      assert.ok(!/<script[^>]+src=/i.test(src), f + ' external script');
      assert.ok(!/<link[^>]+href=["']https?:/i.test(src), f + ' external stylesheet');
      assert.ok(!/googletagmanager|google-analytics/i.test(src), f + ' tracker');
    }
  }
});

test('T-SEC-05 colours are defined only in src/Tokens.html', () => {
  for (const f of htmlIn(SRC_DIR).filter((x) => x !== 'Tokens.html')) {
    const m = read(SRC_DIR, f).match(/#(?:[0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})\b/);
    assert.equal(m, null, f + ' has a hex colour ' + (m && m[0]));
  }
});

test('no secrets, tokens, credential files or real Google file IDs committed', () => {
  const files = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (['.git', 'node_modules', 'dist', 'source', 'package'].includes(e.name)) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p); else files.push(p);
    }
  };
  walk(ROOT);
  assert.ok(!files.some((f) => /\.clasprc\.json$|\.clasp\.json$|credentials\.json$|\.env$/.test(f)), 'credential file present');
  for (const f of files.filter((p) => /\.(gs|html|js|json|md)$/.test(p))) {
    const src = fs.readFileSync(f, 'utf8');
    assert.ok(!/ya29\.[0-9A-Za-z_-]{20,}/.test(src), 'OAuth token in ' + f);
    assert.ok(!/AIza[0-9A-Za-z_-]{35}/.test(src), 'API key in ' + f);
    assert.ok(!/"refresh_token"\s*:/.test(src), 'refresh token in ' + f);
    assert.ok(!/\b1[A-Za-z0-9_-]{32,43}\b/.test(src), 'possible real Google Drive/Sheet ID in ' + f);
    assert.ok(!/drive\.google\.com\/drive\/folders\//.test(src), 'private Drive folder link in ' + f + ' (repository is public, D-T05)');
  }
});

test('synthetic-data guard: fixtures and code contain no IC/MRN-like identifiers or patient fields', () => {
  const dirs = [SRC_DIR, SPIKE_DIR, path.join(ROOT, 'tests', 'fixtures')];
  for (const dir of dirs) {
    for (const f of fs.readdirSync(dir).filter((x) => /\.(gs|html|js|json)$/.test(x))) {
      const src = read(dir, f);
      assert.ok(!/\b\d{6}-\d{2}-\d{4}\b/.test(src), 'IC-number pattern in ' + f);
      assert.ok(!/\bMRN\b|patient|diagnos/i.test(src), 'clinical term in ' + f);
    }
  }
  const team = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'team.json'), 'utf8'));
  for (const m of team.members) assert.match(m.email, /@(hospital\.)?example\.gov\.my$/, m.email);
});

test('WorkPlanner is untouched: TeamPlanner code lives only under teamplanner/', () => {
  for (const [, dir] of PROJECTS) assert.ok(dir.startsWith(ROOT));
  assert.ok(!fs.existsSync(path.join(ROOT, 'personal')), 'no WorkPlanner personal/ folder inside teamplanner/');
});
