'use strict';
/** WCAG 2.1 AA contrast verification for the design tokens actually shipped in Styles.html. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { loadApp, PERSONAL_DIR } = require('./harness/load');

const css = fs.readFileSync(path.join(PERSONAL_DIR, 'Styles.html'), 'utf8');

function block(marker) {
  const m = css.match(new RegExp(`/\\* ${marker}:start \\*/([\\s\\S]*?)/\\* ${marker}:end \\*/`));
  assert.ok(m, 'marker ' + marker);
  const vars = {};
  for (const v of m[1].matchAll(/--([a-z0-9-]+):\s*(#[0-9A-Fa-f]{6})/g)) vars[v[1]] = v[2];
  return vars;
}
function accentBlock(selector) {
  const m = css.match(new RegExp(selector.replace(/[[\]"=]/g, (c) => '\\' + c) + '\\s*\\{([^}]*)\\}'));
  assert.ok(m, 'accent selector ' + selector);
  const vars = {};
  for (const v of m[1].matchAll(/--([a-z0-9-]+):\s*(#[0-9A-Fa-f]{6})/g)) vars[v[1]] = v[2];
  return vars;
}
function lum(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function ratio(a, b) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

const PAIRS = [
  ['text', 'bg'], ['text', 'surface'], ['text', 'surface-2'],
  ['text-muted', 'bg'], ['text-muted', 'surface'], ['text-muted', 'surface-2'],
  ['on-accent', 'accent'], ['accent-text', 'accent-soft'], ['accent-text', 'surface'], ['accent-text', 'surface-2'],
  ['lavender-text', 'lavender'], ['danger', 'danger-soft'], ['warning', 'warning-soft'], ['success', 'success-soft'],
  ['danger', 'surface'], ['success', 'surface']
];

for (const theme of ['TOKENS-LIGHT', 'TOKENS-DARK']) {
  test(`${theme}: all text/background pairs meet WCAG AA 4.5:1`, () => {
    const base = block('TOKENS-LIGHT');
    const t = Object.assign({}, base, block(theme));
    for (const [fg, bg] of PAIRS) {
      const r = ratio(t[fg], t[bg]);
      assert.ok(r >= 4.5, `${theme} ${fg} ${t[fg]} on ${bg} ${t[bg]} = ${r.toFixed(2)}`);
    }
  });
}

test('every accent preset (light and dark) meets AA for buttons and soft chips', () => {
  const light = block('TOKENS-LIGHT');
  const dark = Object.assign({}, light, block('TOKENS-DARK'));
  for (const name of ['teal', 'plum', 'clay']) {
    const l = Object.assign({}, light, accentBlock(`:root[data-accent="${name}"]`));
    const d = Object.assign({}, dark, accentBlock(`:root[data-theme="dark"][data-accent="${name}"]`));
    for (const [label, t] of [['light', l], ['dark', d]]) {
      for (const [fg, bg] of [['on-accent', 'accent'], ['accent-text', 'accent-soft'], ['accent-text', 'surface']]) {
        const r = ratio(t[fg], t[bg]);
        assert.ok(r >= 4.5, `${name}/${label} ${fg} on ${bg} = ${r.toFixed(2)}`);
      }
    }
  }
});

test('server ACCENTS match CSS light accent values', () => {
  const { app } = loadApp();
  const accents = JSON.parse(JSON.stringify(app.ACCENTS));
  assert.equal(accents.forest.toUpperCase(), block('TOKENS-LIGHT').accent.toUpperCase());
  for (const name of ['teal', 'plum', 'clay']) {
    assert.equal(accents[name].toUpperCase(), accentBlock(`:root[data-accent="${name}"]`).accent.toUpperCase(), name);
  }
});

test('brand palette from the spec is present', () => {
  for (const hex of ['#456B55', '#A8BBA5', '#F5F1E8', '#D9CBE7', '#293A35']) {
    assert.ok(css.toUpperCase().includes(hex), hex);
  }
});
