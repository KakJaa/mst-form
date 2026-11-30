'use strict';
/**
 * Loads every *.gs file of an Apps Script project directory into one isolated V8 context,
 * the same way Apps Script shares a single global scope across files.
 * Adapted from the WorkPlanner v2.1 harness (copied, not linked).
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createGoogleFakes } = require('./gas-fakes');

const ROOT = path.join(__dirname, '..', '..');
const SRC_DIR = path.join(ROOT, 'src');
const SPIKE_DIR = path.join(ROOT, 'spike', 'mode-b');

function gsFiles(dir) {
  return fs.readdirSync(dir).filter((f) => f.endsWith('.gs')).sort();
}

/** Files named Config.gs / Validation.gs load first (constants), then the rest A–Z. */
function loadProject(dir, opts = {}) {
  const fakes = createGoogleFakes(opts);
  const context = vm.createContext(Object.assign({}, fakes.globals));
  const first = ['Config.gs', 'Validation.gs'].filter((f) => fs.existsSync(path.join(dir, f)));
  const order = first.concat(gsFiles(dir).filter((f) => !first.includes(f)));
  const source = order.map((f) => `// ---- ${f}\n` + fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  vm.runInContext(source, context, { filename: path.basename(dir) + '-bundle.gs' });
  return { app: context, world: fakes.world, fakes };
}

/** Run fn while `email` is the person at the keyboard. `asOwner` = script executes as the owner. */
function asUser(world, email, fn, { asOwner = null } = {}) {
  const prev = [world.currentUser, world.effectiveUser];
  world.currentUser = email;
  world.effectiveUser = asOwner;
  try { return fn(); } finally { [world.currentUser, world.effectiveUser] = prev; }
}

/**
 * Registers `url` as a web-app deployment of `app` that EXECUTES AS `ownerEmail`
 * (Mode B Writer). The caller identity Google would see is the token's user.
 */
function mountWriter(world, app, url, ownerEmail) {
  world.routes[url] = (req) => {
    const token = String(req.authorization || '').replace(/^Bearer\s+/i, '');
    const info = world.tokens[token];
    if (!info) return { code: 401, body: '<html>Sign in required</html>' };   // Google rejects before doPost runs
    return asUser(world, info.email, () => {
      const out = app.doPost({ postData: { contents: req.payload, type: 'application/json' } });
      return { code: 200, body: out.getContent() };
    }, { asOwner: ownerEmail });
  };
}

/** Plain JSON round-trip: what google.script.run would actually deliver to the browser. */
function wire(v) {
  return JSON.parse(JSON.stringify(v));
}

module.exports = { loadProject, gsFiles, asUser, mountWriter, wire, ROOT, SRC_DIR, SPIKE_DIR };
