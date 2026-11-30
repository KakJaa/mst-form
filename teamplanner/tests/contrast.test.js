'use strict';
/**
 * WCAG 2.2 AA contrast for the tokens shipped in src/Tokens.html (adapted from WorkPlanner v2.1).
 * Requirement refs: NFR-3, THM-3, T-THM-03, TP_05 §4 and §7.2.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { loadProject, SRC_DIR } = require('./harness/load');

const css = fs.readFileSync(path.join(SRC_DIR, 'Tokens.html'), 'utf8');

function block(marker) {
  const m = css.match(new RegExp(`/\\* ${marker}:start \\*/([\\s\\S]*?)/\\* ${marker}:end \\*/`));
  assert.ok(m, 'marker ' + marker);
  const vars = {};
  for (const v of m[1].matchAll(/--tp-([a-z0-9-]+):\s*(#[0-9A-Fa-f]{6})/g)) vars[v[1]] = v[2].toUpperCase();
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

const base = block('TP-BASE');
const THEME = (id) => Object.assign({}, base, block('TP-THEME-' + id));

// [foreground, background, minimum] — text pairs 4.5, non-text indicators 3.0
const PAIRS = [
  ['white', 'accent-strong', 4.5],          // primary button
  ['accent-strong', 'bg', 4.5],             // links / accent text on page
  ['accent-strong', 'card', 4.5],
  ['accent-strong', 'surface-soft', 4.5],   // selected states
  ['white', 'primary-dark', 4.5],           // sidebar text
  ['primary-dark', 'bg', 4.5], ['primary-dark', 'card', 4.5], ['primary-dark', 'surface-soft', 4.5],
  ['ink', 'bg', 4.5], ['ink', 'card', 4.5], ['ink', 'surface-soft', 4.5], ['ink', 'secondary', 4.5],
  ['ink-muted', 'bg', 4.5], ['ink-muted', 'card', 4.5], ['ink-muted', 'surface-soft', 4.5],
  ['secondary', 'primary-dark', 3.0]        // active-nav bar (decorative, non-text)
];

for (const id of ['A', 'B', 'C', 'D', 'E']) {
  test(`theme ${id}: every text/background pair meets WCAG AA`, () => {
    const t = Object.assign({ white: '#FFFFFF' }, THEME(id));
    for (const [fg, bg, min] of PAIRS) {
      assert.ok(t[fg] && t[bg], `${id}: missing ${fg} or ${bg}`);
      const r = ratio(t[fg], t[bg]);
      assert.ok(r >= min, `${id} ${fg} ${t[fg]} on ${bg} ${t[bg]} = ${r.toFixed(2)} < ${min}`);
    }
  });
}

test('exact palette hex values from Theme Amendment v1.1 are present', () => {
  const spec = {
    A: ['#831843', '#BE185D', '#F47291', '#FCE7EF', '#FFF8F5'],
    B: ['#172B4D', '#F05D5E', '#FFAA91', '#FBE0D5', '#FFFAF5'],
    C: ['#701D32', '#B8334C', '#C9A46B', '#EAD9C3', '#FFFAF1'],
    D: ['#173C99', '#E82A78', '#FF90B9', '#DFE8FF', '#FFFFFF'],
    E: ['#422B2A', '#B94F3E', '#DA8A79', '#EAD4C5', '#FFF8F1']
  };
  for (const [id, hexes] of Object.entries(spec)) {
    const t = THEME(id);
    assert.deepEqual([t['primary-dark'], t.accent, t.secondary, t['surface-soft'], t.bg], hexes, id);
  }
});

test('accent-strong keeps the theme hue and only changes where the raw accent fails AA', () => {
  const expected = { A: '#BE185D', B: '#AD4344', C: '#AF3048', D: '#C32365', E: '#9B4234' };
  for (const [id, hex] of Object.entries(expected)) assert.equal(THEME(id)['accent-strong'], hex, id);
  assert.ok(ratio('#FFFFFF', THEME('B').accent) < 4.5, 'raw B accent really fails (why accent-strong exists)');
  assert.ok(ratio('#FFFFFF', THEME('D').accent) < 4.5, 'raw D accent really fails');
});

test('status colours are theme-independent and readable on white, cream and their own tint', () => {
  for (const id of ['A', 'B', 'C', 'D', 'E']) assert.equal(css.match(new RegExp(`TP-THEME-${id}:start \\*/([\\s\\S]*?)TP-THEME`))[1].includes('--tp-st-'), false, id);
  for (const s of ['completed', 'overdue', 'progress', 'pending', 'hold', 'cancelled']) {
    const fg = base['st-' + s];
    for (const bg of ['#FFFFFF', '#FFFAF1', '#FFF8F1', base['st-' + s + '-bg']]) {
      const r = ratio(fg, bg);
      assert.ok(r >= 4.5, `status ${s} ${fg} on ${bg} = ${r.toFixed(2)}`);
    }
  }
});

test('server THEMES list matches the themes defined in Tokens.html', () => {
  const { app } = loadProject(SRC_DIR);
  const ids = Array.from(app.THEMES, (t) => t.id);
  for (const id of ids) assert.ok(css.includes(`[data-theme="${id}"]`), id);
  assert.ok(css.includes(':root, [data-theme="' + app.DEFAULT_THEME + '"]'), 'default theme is the :root fallback');
});
