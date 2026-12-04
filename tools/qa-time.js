#!/usr/bin/env node
'use strict';
/**
 * Browser QA for the time motion timer (synthetic preview). Run `node tools/build-preview.js` first.
 * Usage: node tools/qa-time.js [outDir]   (default dist/qa-time)
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'dist', 'qa-time'));

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  const res = [];
  const check = (n, ok, x) => res.push((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' — ' + x : ''));
  for (const w of [390, 1280]) {
    const p = await b.newPage({ viewport: { width: w, height: 860 } });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto('file://' + path.join(ROOT, 'dist', 'preview', 'index.html') + '?state=ready');
    await p.waitForSelector('#view-tasks .task-row');
    const title = '[DEMO] Prepare CME slides';
    await p.click('#view-tasks .task-main:has-text("' + title + '")');
    await p.waitForSelector('#task-detail-drawer .time-panel .time-buttons');
    check(w + ' timer panel in task details (Not started)', /Not started/.test(await p.textContent('#task-detail-drawer .time-panel')));
    await p.click('#task-detail-drawer .time-panel button:has-text("Start")');
    await p.waitForSelector('#task-detail-drawer .time-panel button:has-text("Pause")', { timeout: 5000 });
    await p.waitForSelector('#timer-bar:not([hidden])', { timeout: 5000 });
    const c1 = await p.textContent('#timer-bar .timer-clock');
    await p.waitForTimeout(2200);
    const c2 = await p.textContent('#timer-bar .timer-clock');
    check(w + ' running bar shows the task and the clock ticks', (await p.textContent('#timer-bar .timer-title')) === title && c1 !== c2, c1 + ' → ' + c2);
    await p.screenshot({ path: path.join(OUT, 'running-' + w + '.png') });
    await p.click('#task-detail-drawer .time-panel button:has-text("Pause")');
    await p.waitForSelector('#task-detail-drawer .time-panel button:has-text("Resume")', { timeout: 5000 });
    await p.waitForTimeout(400);
    check(w + ' pause hides the running bar', await p.$eval('#timer-bar', (e) => e.hidden));
    // manual + adjustment
    await p.click('#task-detail-drawer .time-panel summary');
    const forms = await p.$$('#task-detail-drawer .time-form');
    const man = forms[0];
    await (await man.$('input[type=time] >> nth=0')).fill('14:10');
    await (await man.$$('input[type=time]'))[1].fill('14:25');
    await (await man.$('button')).click();
    await p.waitForSelector('#task-detail-drawer .time-panel .tag-manual', { timeout: 5000 });
    const adj = (await p.$$('#task-detail-drawer .time-form'))[1];
    await (await adj.$('select')).selectOption('+');
    await (await adj.$('input[type=number]')).fill('5');
    await (await adj.$('button')).click();
    await p.waitForTimeout(300);
    check(w + ' adjustment without reason is refused', /reason is required/i.test(await adj.textContent()));
    await (await adj.$('input[type=text]')).fill('Preparation not timed');
    await (await adj.$('button')).click();
    await p.waitForSelector('#task-detail-drawer .time-panel .tag-adjustment', { timeout: 5000 });
    const panelText = await p.textContent('#task-detail-drawer .time-panel');
    check(w + ' breakdown shows Timer · Manual · Adjusted', /Timer .*· Manual 15 m · Adjusted 5 m/.test(panelText), panelText.match(/Timer[^·]*·[^·]*·[^·]*/) ? panelText.match(/Timer[^·]*·[^·]*·[^·]*/)[0] : '');
    await p.screenshot({ path: path.join(OUT, 'panel-' + w + '.png'), fullPage: false });
    await p.click('#task-detail-drawer .drawer-head button');
    await p.waitForTimeout(900);
    const meta = await p.evaluate((tt) => {
      const row = Array.from(document.querySelectorAll('#view-tasks .task-row')).find((r) => r.querySelector('.task-title').textContent === tt);
      const s = row && row.querySelector('.time-meta'); return s ? s.textContent : '';
    }, title);
    check(w + ' list row shows time with "adjusted" mark', /20 m · adjusted/.test(meta), meta);
    const sw = await p.evaluate(() => document.documentElement.scrollWidth);
    check(w + ' no horizontal scroll', sw <= w, String(sw));
    check(w + ' no page errors', errors.length === 0, errors.join(' | '));
    await p.close();
  }
  await b.close();
  console.log(res.join('\n'));
  const failed = res.filter((r) => r.startsWith('FAIL')).length;
  console.log((res.length - failed) + '/' + res.length + ' checks passed. Screenshots: ' + path.relative(ROOT, OUT));
  process.exitCode = failed ? 1 : 0;
})();
