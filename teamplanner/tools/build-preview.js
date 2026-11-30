#!/usr/bin/env node
'use strict';
/**
 * Builds a static LOCAL PREVIEW of the HTML Service UI at dist/preview/index.html (WorkPlanner v2.1 pattern).
 * Resolves <?!= include_('X') ?> partials and <?= var ?> printing scriptlets the same way the Apps Script
 * template does, then injects the demo runtime, which runs the REAL bundled server code against in-memory
 * Google fakes (synthetic data only) and shows a mandatory DEMO banner. Output is never deployed.
 */
const fs = require('fs');
const path = require('path');
const { build: bundle } = require('./bundle');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const OUT = path.join(ROOT, 'dist', 'preview');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function render(file, vars, depth = 0) {
  if (depth > 3) throw new Error('include depth');
  let html = fs.readFileSync(path.join(SRC, file), 'utf8');
  html = html.replace(/<\?!=\s*include_\('([A-Za-z]+)'\)\s*\?>/g, (_, name) => render(name + '.html', vars, depth + 1));
  html = html.replace(/<\?=\s*([A-Za-z]+)\s*\?>/g, (_, v) => {
    if (!(v in vars)) throw new Error('Unknown template variable ' + v + ' in ' + file);
    return esc(vars[v]);
  });
  if (/<\?/.test(html)) throw new Error('Unresolved scriptlet in ' + file);
  return html;
}

function build() {
  bundle();
  fs.mkdirSync(OUT, { recursive: true });
  const code = fs.readFileSync(path.join(ROOT, 'deploy', 'apps-script', 'Code.gs'), 'utf8');
  const version = (code.match(/VERSION:\s*'([^']+)'/) || [])[1];
  const fakes = fs.readFileSync(path.join(ROOT, 'tests', 'harness', 'gas-fakes.js'), 'utf8').replace("'use strict';", '');
  const publicFns = [...code.matchAll(/^function ([A-Za-z][A-Za-z0-9_]*[A-Za-z0-9])\(/gm)].map((m) => m[1])
    .filter((n) => !n.endsWith('_') && !['doGet', 'doPost', 'setup', 'runMigrations'].includes(n));
  const runtime = fs.readFileSync(path.join(__dirname, 'fixtures', 'demo-runtime.js'), 'utf8')
    .replace('/*__GAS_FAKES__*/', () => fakes)
    .replace('/*__CODE_GS__*/', () => code)
    .replace('/*__PUBLIC_FNS__*/', () => publicFns.map((n) => n + ': ' + n).join(', '))
    .replace('/*__TEAM__*/', () => JSON.stringify(require('../tests/fixtures/team.json').members.map((m) => ({ email: m.email, displayName: m.displayName, role: m.role, status: m.status }))))
    .replace(/<\/script/gi, '<\\/script');
  let index = render('Index.html', { appName: 'TeamPlanner OS 2027', appVersion: version + ' (demo preview)', themeId: 'C', bootJson: '' });
  if (!index.includes('</head>')) throw new Error('No </head> in Index.html');
  index = index.replace('</head>', () => '<script>\n' + runtime + '\n</script>\n</head>');
  fs.writeFileSync(path.join(OUT, 'index.html'), index);
  const denied = render('NotAuthorised.html', { appName: 'TeamPlanner OS 2027', themeId: 'C', denialCode: 'NOT_AUTHORISED',
    denialMessage: 'Your account is not on the TeamPlanner team list.', signedInAs: 'someone@gmail.com', adminContact: 'Please contact the team leader to request access.' });
  fs.writeFileSync(path.join(OUT, 'denied.html'), denied);
  console.log('Preview written to ' + path.relative(ROOT, OUT) + '/ (index.html, denied.html; public demo functions: ' + publicFns.length + ')');
  return path.join(OUT, 'index.html');
}

if (require.main === module) build();
module.exports = { build };
