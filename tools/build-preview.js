#!/usr/bin/env node
'use strict';
/**
 * Builds a static LOCAL PREVIEW of the HTML Service UI at dist/preview/index.html.
 * Resolves <?!= include_('X') ?> partials and <?= var ?> printing scriptlets the
 * same way the Apps Script template does, then injects the demo runtime, which
 * runs the REAL bundled server code against in-memory Google fakes (synthetic
 * data only). The output is for local UI QA/screenshots and is never deployed.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'personal');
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
  execFileSync(process.execPath, [path.join(__dirname, 'bundle.js')], { stdio: 'ignore' });
  fs.mkdirSync(OUT, { recursive: true });
  const code = fs.readFileSync(path.join(ROOT, 'deploy', 'apps-script', 'Code.gs'), 'utf8');
  const fakes = fs.readFileSync(path.join(ROOT, 'tests', 'harness', 'gas-fakes.js'), 'utf8').replace("'use strict';", '');
  const runtime = fs.readFileSync(path.join(__dirname, 'fixtures', 'demo-runtime.js'), 'utf8')
    .replace('/*__GAS_FAKES__*/', () => fakes)
    .replace('/*__CODE_GS__*/', () => code)
    .replace('/*__PUBLIC_FNS__*/', () => [...code.matchAll(/^function ([A-Za-z][A-Za-z0-9]*[A-Za-z0-9])\(/gm)]
      .map((m) => m[1]).filter((n) => !n.endsWith('_') && n !== 'doGet').map((n) => n + ': ' + n).join(', '))
    .replace(/<\/script/gi, '<\\/script');
  let index = render('Index.html', { appName: 'LifePlanner', appVersion: 'preview' });
  const marker = '<script>\n/* LifePlanner OS v2 — Client.html';
  if (!index.includes(marker)) throw new Error('Client script marker not found');
  index = index.replace(marker, () => '<script>\n' + runtime + '\n</script>\n' + marker);
  fs.writeFileSync(path.join(OUT, 'index.html'), index);

  const login = render('Login.html', {
    appName: 'LifePlanner', denialCode: 'ACCESS_DENIED',
    denialMessage: 'This Google account has not been invited to this LifePlanner app.'
  });
  fs.writeFileSync(path.join(OUT, 'denied.html'), login);
  console.log('Preview written to ' + path.relative(ROOT, OUT) + '/ (index.html, denied.html)');
}

build();
