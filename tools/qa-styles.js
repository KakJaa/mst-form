#!/usr/bin/env node
'use strict';
/**
 * Screenshots of the three layout colour styles (classic / blocks / bold) for
 * choosing a default. Synthetic preview data only. Run `node tools/build-preview.js` first.
 * Usage: node tools/qa-styles.js [outDir] [accent]   (default dist/qa-styles, plum)
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'dist', 'qa-styles'));
const ACCENT = process.argv[3] || 'plum';

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  const results = [];
  for (const style of ['classic', 'blocks', 'bold']) {
    for (const vp of [{ w: 1280, h: 860, name: 'desktop' }, { w: 390, h: 844, name: 'phone' }]) {
      for (const theme of ['light', 'dark']) {
        if (vp.name === 'phone' && theme === 'dark') continue;
        const p = await b.newPage({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 2 });
        const errors = [];
        p.on('pageerror', (e) => errors.push(e.message));
        await p.goto('file://' + path.join(ROOT, 'dist', 'preview', 'index.html') + '?state=ready&theme=' + theme + '&accent=' + ACCENT);
        await p.waitForSelector('#view-tasks .task-row', { timeout: 15000 });
        await p.evaluate((st) => {
          document.documentElement.setAttribute('data-style', st);
          const demo = document.getElementById('demo-banner'); if (demo) demo.hidden = true;
        }, style);
        await p.waitForTimeout(300);
        const file = path.join(OUT, style + '-' + vp.name + '-' + theme + '.png');
        await p.screenshot({ path: file });
        const sw = await p.evaluate(() => document.documentElement.scrollWidth);
        results.push((errors.length || sw > vp.w ? 'FAIL ' : 'PASS ') + style + ' ' + vp.name + ' ' + theme + (sw > vp.w ? ' overflow ' + sw : ''));
        await p.close();
      }
    }
  }
  await b.close();
  console.log(results.join('\n'));
  console.log('Screenshots in ' + path.relative(ROOT, OUT));
})();
