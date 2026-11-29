'use strict';
/**
 * Loads every personal/*.gs file into one isolated V8 context, the same way
 * Apps Script shares a single global scope across files.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createGoogleFakes } = require('./gas-fakes');

const PERSONAL_DIR = path.join(__dirname, '..', '..', 'personal');

function gsFiles() {
  return fs.readdirSync(PERSONAL_DIR).filter((f) => f.endsWith('.gs')).sort();
}

function loadApp(opts = {}) {
  const fakes = createGoogleFakes(opts);
  const context = vm.createContext(Object.assign({}, fakes.globals));
  // Apps Script evaluates files in project order; our files only define
  // functions/constants, and constants are read lazily inside functions.
  const order = ['Config.gs', 'Validation.gs'].concat(gsFiles().filter((f) => f !== 'Config.gs' && f !== 'Validation.gs'));
  // Concatenate so top-level var declarations share one script scope.
  const source = order.map((f) => `// ---- ${f}\n` + fs.readFileSync(path.join(PERSONAL_DIR, f), 'utf8')).join('\n');
  vm.runInContext(source, context, { filename: 'personal-bundle.gs' });
  if (opts.allowlist !== false) {
    fakes.world.scriptProps.ACCESS_MODE = opts.accessMode || 'invite_only';
    fakes.world.scriptProps.ALLOWED_EMAILS = opts.allowed || 'alice@example.com, bob@example.com';
  }
  return { app: context, world: fakes.world, fakes };
}

/** Plain JSON round-trip: what google.script.run would actually deliver to the browser. */
function wire(v) {
  return JSON.parse(JSON.stringify(v));
}

module.exports = { loadApp, gsFiles, wire, PERSONAL_DIR };
