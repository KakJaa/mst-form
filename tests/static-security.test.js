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
  // v2 adds exactly two scopes, both user-initiated and documented in docs/v2/V2_AUDIT_AND_MIGRATION_PLAN.md:
  // script.send_mail (project email after a reviewed, confirmed send plan) and
  // script.external_request (genuine XLSX export of the user's own temporary Sheet).
  assert.deepEqual(m.oauthScopes.slice().sort(), [
    'https://www.googleapis.com/auth/drive.file',
    'https://www.googleapis.com/auth/script.external_request',
    'https://www.googleapis.com/auth/script.send_mail',
    'https://www.googleapis.com/auth/spreadsheets',
    'https://www.googleapis.com/auth/userinfo.email'
  ]);
  for (const sc of m.oauthScopes) assert.ok(!/gmail|calendar|auth\/drive$|auth\/drive\.readonly|auth\/mail/.test(sc), 'no broad or unneeded scope: ' + sc);
});

test('manifest enables the Drive API advanced service; code never uses DriveApp (needs full drive scope)', () => {
  const m = JSON.parse(read('appsscript.json'));
  assert.deepEqual(m.dependencies.enabledAdvancedServices, [{ userSymbol: 'Drive', serviceId: 'drive', version: 'v3' }]);
  for (const f of gsFiles()) assert.ok(!/DriveApp\./.test(read(f)), f + ' uses DriveApp');
});

// Snapshot of every publicly callable server function. Adding one must be a deliberate, reviewed change.
const PUBLIC_ENDPOINTS = ['addLinkDocument', 'addManualTime', 'addReference', 'addTimeAdjustment', 'applyMigration', 'archiveActivity', 'archiveCategory', 'archiveContact',
  'archiveDocument', 'archiveProject', 'archiveProjectTask', 'archiveTag', 'archiveTask', 'convertTaskToActivity', 'createBackup', 'createCategory', 'createTag',
  'deleteActivity', 'deleteActivityPermanently', 'deleteCategory', 'deleteProject', 'deleteProjectPermanently', 'deleteProjectTask', 'deleteProjectTaskPermanently',
  'deleteTask', 'deleteTaskPermanently', 'deleteTimeEntry', 'doGet', 'ensureMeContact', 'exportData', 'getActivity', 'getBootstrap', 'getCalendarMonth', 'getContact',
  'getDashboard', 'getDocumentOpenUrl', 'getMigrationReview', 'getOperationStatus', 'getPrivacyStatus', 'getProject', 'getProjectTask', 'getRunningTimer', 'getTask', 'getTimeLog', 'linkDocument',
  'listActivities', 'listArchivedTasks', 'listAttachments', 'listBackups', 'listCategories', 'listContacts', 'listEmailLog', 'listMyTasks',
  'listProjects', 'listReferences', 'listTags', 'mergeCategories', 'pauseTimer', 'mergeTags', 'prepareProjectEmail', 'previewRepeat', 'provisionWorkspace',
  'reactivateCategory', 'reactivateContact', 'reactivateTag', 'removeReference', 'reorderProjectTasks', 'rescheduleTask',
  'restoreActivity', 'restoreDocument', 'restoreProject', 'restoreProjectTask', 'restoreTask', 'saveActivity', 'saveContact', 'saveProject',
  'saveProjectTask', 'saveSettings', 'saveTask', 'searchDocuments', 'sendProjectEmail', 'setActivityStatus', 'setProjectTaskStatus',
  'setTaskStatus', 'startTimer', 'stopTimer', 'undeleteActivity', 'undeleteProject', 'undeleteProjectTask', 'undeleteTask', 'unlinkDocument', 'updateCategory',
  'updateDocument', 'updateReference', 'updateTag', 'uploadDocument'];

function publicFunctions() {
  const out = [];
  for (const f of gsFiles()) {
    const src = read(f);
    const starts = [...src.matchAll(/^function\s+([A-Za-z0-9_$]+)\s*\(/gm)];
    starts.forEach((m, i) => {
      if (m[1].endsWith('_')) return;
      const end = i + 1 < starts.length ? starts[i + 1].index : src.length;
      out.push({ name: m[1], file: f, body: src.slice(m.index, end) });
    });
  }
  return out;
}

test('only the documented endpoints are publicly callable (no trailing underscore)', () => {
  assert.deepEqual(publicFunctions().map((p) => p.name).sort(), PUBLIC_ENDPOINTS.slice().sort());
});

test('every public endpoint authenticates via requireIdentity_ or requireWorkspace_ and uses the respond_ envelope', () => {
  for (const fn of publicFunctions().filter((p) => p.name !== 'doGet')) {
    assert.ok(/require(Identity|Workspace)_\(\)/.test(fn.body), fn.file + ': ' + fn.name + ' must authenticate');
    assert.ok(/respond_\(/.test(fn.body), fn.file + ': ' + fn.name + ' must use respond_');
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
