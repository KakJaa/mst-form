'use strict';
/** Static checks over source files: manifest, exposed endpoints, unsafe DOM, secrets, clinical boundary. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { PERSONAL_DIR, gsFiles } = require('./harness/load');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(PERSONAL_DIR, f), 'utf8');
const htmlFiles = fs.readdirSync(PERSONAL_DIR).filter((f) => f.endsWith('.html'));

test('manifest: execute as accessing user, signed-in access, KL timezone, minimal scopes', () => {
  const m = JSON.parse(read('appsscript.json'));
  assert.equal(m.webapp.executeAs, 'USER_ACCESSING');
  assert.ok(['ANYONE', 'DOMAIN'].includes(m.webapp.access));
  assert.notEqual(m.webapp.access, 'ANYONE_ANONYMOUS');
  assert.equal(m.timeZone, 'Asia/Kuala_Lumpur');
  assert.equal(m.runtimeVersion, 'V8');
  assert.deepEqual(m.oauthScopes.slice().sort(), [
    'https://www.googleapis.com/auth/drive.file',
    'https://www.googleapis.com/auth/spreadsheets',
    'https://www.googleapis.com/auth/userinfo.email'
  ]);
  for (const s of m.oauthScopes) assert.ok(!/gmail|calendar|external_request|script\.send_mail|auth\/mail/.test(s), 'no optional scopes in MVP: ' + s);
});

test('manifest enables the Drive API advanced service; code never uses DriveApp (needs full drive scope)', () => {
  const m = JSON.parse(read('appsscript.json'));
  assert.deepEqual(m.dependencies.enabledAdvancedServices, [{ userSymbol: 'Drive', serviceId: 'drive', version: 'v3' }]);
  for (const f of gsFiles()) assert.ok(!/DriveApp\./.test(read(f)), f + ' uses DriveApp');
});

const PUBLIC_ENDPOINTS = ['doGet', 'getBootstrap', 'provisionWorkspace', 'saveSettings', 'getOperationStatus',
  'listTasks', 'getTask', 'saveTask', 'setTaskStatus', 'rescheduleTask', 'archiveTask', 'restoreTask',
  'previewRepeat', 'listGoals', 'saveGoal', 'archiveGoal', 'restoreGoal', 'getReview', 'saveReview', 'setTop3', 'carryForward',
  'listTags', 'createTag', 'updateTag', 'archiveTag', 'reactivateTag',
  'uploadDocument', 'addLinkDocument', 'updateDocument', 'linkDocument', 'unlinkDocument', 'archiveDocument', 'restoreDocument',
  'getDocumentOpenUrl', 'listAttachments', 'getDashboard', 'listDocuments', 'exportFilteredCsv', 'createBackup', 'listBackups', 'listArchivedTasks', 'deleteTaskPermanently'];

test('only the documented endpoints are publicly callable (no trailing underscore)', () => {
  const publicFns = [];
  for (const f of gsFiles()) {
    const src = read(f);
    for (const m of src.matchAll(/^function\s+([A-Za-z0-9_$]+)\s*\(/gm)) {
      if (!m[1].endsWith('_')) publicFns.push(m[1]);
    }
  }
  assert.deepEqual(publicFns.sort(), PUBLIC_ENDPOINTS.slice().sort());
});

test('every public endpoint authenticates via requireIdentity_ or requireWorkspace_', () => {
  const src = read('Code.gs');
  for (const fn of PUBLIC_ENDPOINTS.filter((f) => f !== 'doGet')) {
    const body = src.slice(src.indexOf('function ' + fn + '('));
    const end = body.indexOf('\n}\n');
    const fnBody = body.slice(0, end);
    assert.ok(/require(Identity|Workspace)_\(\)/.test(fnBody), fn + ' must authenticate');
  }
});

test('no endpoint accepts storage IDs from the client', () => {
  const code = read('Code.gs');
  assert.ok(!/function\s+\w+\s*\([^)]*(spreadsheetId|folderId|fileId)/i.test(code));
});

test('client never uses innerHTML/outerHTML/insertAdjacentHTML/document.write/eval', () => {
  for (const f of htmlFiles) {
    const src = read(f);
    for (const bad of ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write', 'eval(', 'new Function']) {
      assert.ok(!src.includes(bad), `${f} contains ${bad}`);
    }
  }
});

test('no localStorage/sessionStorage used as backend or for identity', () => {
  for (const f of htmlFiles) {
    assert.ok(!/localStorage|sessionStorage|indexedDB/.test(read(f)), f);
  }
});

test('templates only use escaped printing scriptlets except for include_', () => {
  for (const f of htmlFiles) {
    const src = read(f);
    for (const m of src.matchAll(/<\?!=\s*([^?]+)\?>/g)) {
      assert.match(m[1].trim(), /^include_\('[A-Za-z]+'\)$/, `${f}: raw scriptlet ${m[1]}`);
    }
    assert.ok(!/<\?(?![=!])/.test(src), `${f}: no standard code scriptlets`);
  }
});

test('no external scripts, fonts or trackers are loaded in Sprint 1', () => {
  for (const f of htmlFiles) {
    const src = read(f);
    assert.ok(!/<script[^>]+src=/i.test(src), f + ' external script');
    assert.ok(!/<link[^>]+href=["']https?:/i.test(src), f + ' external stylesheet/font');
    assert.ok(!/googletagmanager|google-analytics|fonts\.googleapis/i.test(src), f + ' tracker/font');
  }
});

test('no secrets, real storage IDs or clasp credentials committed', () => {
  const files = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (['.git', 'node_modules', 'dist'].includes(e.name)) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p); else files.push(p);
    }
  };
  walk(ROOT);
  assert.ok(!files.some((f) => /\.clasprc\.json$|\.clasp\.json$|credentials\.json$|\.env$/.test(f)), 'credential file present');
  for (const f of files.filter((p) => /\.(gs|html|js|json)$/.test(p) && !p.includes(path.join('docs', 'source')))) {
    const src = fs.readFileSync(f, 'utf8');
    assert.ok(!/ya29\.[0-9A-Za-z_-]{20,}/.test(src), 'OAuth token in ' + f);
    assert.ok(!/AIza[0-9A-Za-z_-]{35}/.test(src), 'API key in ' + f);
    assert.ok(!/"refresh_token"\s*:/.test(src), 'refresh token in ' + f);
    assert.ok(!/\b1[A-Za-z0-9_-]{43}\b/.test(src) || f.endsWith('Index HTML.txt'), 'possible real Google file ID in ' + f);
  }
});

test('clinical boundary: personal code has no clinical source, fields or endpoints', () => {
  const all = gsFiles().map(read).join('\n') + htmlFiles.map(read).join('\n');
  for (const banned of [/patient/i, /\bMRN\b/, /diagnos/i, /NutriFollow/i, /malnutrition/i, /clinical/i]) {
    assert.ok(!banned.test(all), 'personal app must not reference ' + banned);
  }
  const clinicalDir = path.join(ROOT, 'clinical-demo');
  assert.ok(fs.existsSync(clinicalDir), 'clinical-demo kept as separate directory');
  assert.ok(!fs.readdirSync(PERSONAL_DIR).some((f) => /clinical|nutri/i.test(f)), 'no clinical files inside personal/');
});
