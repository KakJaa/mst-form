'use strict';
/**
 * Loads every clinical-demo/*.gs file into one isolated V8 context (Apps Script
 * shares one global scope across files). Never loads personal/ code.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createGoogleFakes } = require('./gas-fakes');

const CLINICAL_DIR = path.join(__dirname, '..', '..');

function gsFiles() {
  return fs.readdirSync(CLINICAL_DIR).filter((f) => f.endsWith('.gs')).sort();
}

/** Fixed local clock helper: kl('2026-11-29T10:00') -> epoch ms (UTC+8). */
function kl(local) {
  return Date.parse(local + (local.length === 16 ? ':00' : '') + '+08:00');
}

/**
 * opts: {user, roles:{email:role}|string|null, now:'YYYY-MM-DDTHH:mm'}
 */
function loadClinical(opts = {}) {
  const fakes = createGoogleFakes({ user: opts.user || 'admin@demo.example' });
  const context = vm.createContext(Object.assign({}, fakes.globals));
  const order = ['ClinicalConfig.gs', 'ClinicalValidation.gs'].concat(gsFiles().filter((f) => f !== 'ClinicalConfig.gs' && f !== 'ClinicalValidation.gs'));
  const source = order.map((f) => `// ---- ${f}\n` + fs.readFileSync(path.join(CLINICAL_DIR, f), 'utf8')).join('\n');
  vm.runInContext(source, context, { filename: 'clinical-bundle.gs' });
  const roles = opts.roles === undefined
    ? { 'admin@demo.example': 'admin', 'clin.a@demo.example': 'clinician', 'clin.b@demo.example': 'clinician' }
    : opts.roles;
  if (roles !== null) fakes.world.scriptProps.CLINICAL_ROLES = typeof roles === 'string' ? roles : JSON.stringify(roles);
  const clock = { ms: kl(opts.now || '2026-11-29T10:00') };
  context.clinicalNowMs_ = () => clock.ms;
  const setNow = (local) => { clock.ms = kl(local); };
  const as = (email) => { fakes.world.currentUser = email; };
  return { app: context, world: fakes.world, fakes, setNow, as, clock };
}

/** Admin provisions the workbook (no seed) and runs the first sync on snapshot A. Returns the app. */
function provisioned(opts = {}) {
  const env = loadClinical(opts);
  const r = env.app.provisionWorkbook({ seedDemo: !!opts.seed }, 'req-provision-1');
  if (!r.ok) throw new Error('provision failed: ' + JSON.stringify(r.error));
  // Simulates the admin sharing the demo workbook with the allowlisted clinicians in Drive (manual step in README).
  if (opts.share !== false) {
    const id = env.world.scriptProps.CLINICAL_WORKBOOK_ID;
    env.world.files[id].sharedWith.push('clin.a@demo.example', 'clin.b@demo.example');
  }
  if (!opts.seed && opts.sync !== false) {
    const s = env.app.refreshSource('req-sync-1');
    if (!s.ok) throw new Error('sync failed: ' + JSON.stringify(s.error));
  }
  return env;
}

function wire(v) { return JSON.parse(JSON.stringify(v)); }

module.exports = { loadClinical, provisioned, gsFiles, wire, kl, CLINICAL_DIR };
