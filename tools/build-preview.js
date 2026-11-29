#!/usr/bin/env node
'use strict';
/**
 * Builds a static LOCAL PREVIEW of the HTML Service UI at dist/preview/index.html.
 * Resolves <?!= include_('X') ?> partials and <?= var ?> printing scriptlets the
 * same way the Apps Script template does, then injects the synthetic demo mock.
 * The output is for local UI QA/screenshots only and is never deployed.
 */
const fs = require('fs');
const path = require('path');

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
  fs.mkdirSync(OUT, { recursive: true });
  const demo = fs.readFileSync(path.join(__dirname, 'fixtures', 'demo-workspace.js'), 'utf8');
  let index = render('Index.html', { appName: 'LifePlanner', appVersion: '0.1.0-sprint1-preview' });
  // Inject the mock BEFORE the client script runs.
  const marker = '<script>\n/* LifePlanner OS — Client.html';
  if (!index.includes(marker)) throw new Error('Client script marker not found');
  index = index.replace(marker, '<script>\n' + demo + '\n</script>\n' + marker);
  fs.writeFileSync(path.join(OUT, 'index.html'), index);

  const login = render('Login.html', {
    appName: 'LifePlanner', denialCode: 'ACCESS_DENIED',
    denialMessage: 'This Google account has not been invited to this LifePlanner app.'
  });
  fs.writeFileSync(path.join(OUT, 'denied.html'), login);
  console.log('Preview written to ' + path.relative(ROOT, OUT) + '/ (index.html, denied.html)');
}

build();
