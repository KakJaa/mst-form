#!/usr/bin/env node
'use strict';
/**
 * Local browser QA for the v2 core (My Tasks, Activities, managers) against the
 * synthetic preview (dist/preview/index.html). Run `node tools/build-preview.js` first.
 * Usage: node tools/qa-v2-core.js [outDir]   (screenshots; default dist/qa-v2-core)
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'dist', 'qa-v2-core'));
const url = 'file://' + path.join(ROOT, 'dist', 'preview', 'index.html') + '?state=ready';

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  const results = [];
  const check = (name, ok, extra) => results.push((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' — ' + extra : ''));
  for (const w of [390, 1280]) {
    const p = await b.newPage({ viewport: { width: w, height: 860 } });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const nav = (sel) => p.click((w < 1024 ? '.bottom-nav' : '.sidebar') + ' ' + sel);
    const openMgr = async (what) => {
      if (w < 1024) { await p.click('#more-btn'); await p.click('#more-panel [data-open="' + what + '"]'); }
      else await p.click('.sidebar [data-open="' + what + '"]');
    };
    await p.goto(url);
    await p.waitForSelector('#shell:not([hidden])', { timeout: 15000 });
    await p.waitForSelector('#view-tasks .task-row', { timeout: 15000 });
    await p.waitForTimeout(600);
    let sw = await p.evaluate(() => document.documentElement.scrollWidth);
    check(w + ' tasks: no horizontal scroll', sw <= w, 'scrollWidth=' + sw);
    const greet = await p.textContent('#view-tasks .greeting');
    check(w + ' greeting shows display name', /Demo User/.test(greet), greet);
    const secs = await p.$$eval('#view-tasks .task-section h2', (n) => n.map((x) => x.textContent));
    check(w + ' sections in order', secs.join(',') === 'Overdue,Today,Upcoming,Unscheduled,Completed', secs.join(','));
    const ptext = await p.textContent('[data-t="ptext"]');
    check(w + ' progress text', /of .*due today/.test(ptext), ptext);
    const linked = await p.$$('#view-tasks .task-row.is-linked');
    check(w + ' project tasks assigned to me shown as linked records', linked.length >= 1, String(linked.length));
    await p.screenshot({ path: path.join(OUT, 'tasks-' + w + '.png'), fullPage: true });

    check(w + ' app named WorkPlanner', (await p.title()) === 'WorkPlanner', await p.title());
    const tickTitle = await p.textContent('#tasks-sec-today .task-row:not(.is-linked):not(.is-done) .task-title');
    await p.click('#tasks-sec-today .task-row:not(.is-linked):not(.is-done) .task-check');
    const instant = await p.evaluate((tt) => Array.from(document.querySelectorAll('#view-tasks .task-row.is-done .task-title')).some((n) => n.textContent === tt), tickTitle);
    check(w + ' tick shows instantly (before the server answers)', instant);
    await p.waitForFunction((b0) => document.querySelector('[data-t="ptext"]').textContent !== b0, ptext, { timeout: 5000 }).catch(() => {});
    const after = await p.textContent('[data-t="ptext"]');
    check(w + ' one-click complete updates progress', after !== ptext, ptext + ' -> ' + after);

    await p.click('#view-tasks [data-t="add"]');
    await p.waitForSelector('#task-editor-drawer:not([hidden])');
    await p.fill('#task-editor-drawer input[type=text]', 'QA new task');
    const saveVisible = async (sel) => p.$eval(sel + ' button[type=submit]', (b) => { const r = b.getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= window.innerHeight + 1; });
    check(w + ' task editor: Save visible without scrolling', await saveVisible('#task-editor-drawer'));
    check(w + ' tag suggestions are in page flow (no scroll trap)', (await p.$eval('#task-editor-drawer .tag-suggest', (e) => getComputedStyle(e).position)) === 'static');
    await p.hover('#task-editor-drawer .tag-suggest');
    await p.mouse.wheel(0, 4000);
    await p.waitForTimeout(300);
    const atBottom = await p.$eval('#task-editor-drawer', (e) => e.scrollTop + e.clientHeight >= e.scrollHeight - 2);
    check(w + ' mouse wheel over tags scrolls the panel to the bottom', atBottom);
    await p.screenshot({ path: path.join(OUT, 'task-editor-' + w + '.png') });
    await p.click('#task-editor-drawer button[type=submit]');
    await p.waitForSelector('#task-editor-drawer', { state: 'hidden', timeout: 5000 });
    await p.waitForTimeout(500);
    const titles = await p.$$eval('#view-tasks .task-title', (n) => n.map((x) => x.textContent));
    check(w + ' quick add lands in list', titles.includes('QA new task'));

    await p.click('#tasks-sec-upcoming .task-main >> nth=0');
    await p.waitForSelector('#task-detail-drawer:not([hidden]) .record-files', { timeout: 5000 });
    const fits = await p.$eval('#task-detail-drawer', (e) => e.getBoundingClientRect().right <= window.innerWidth + 1);
    check(w + ' task detail drawer fits, shows files + links', fits && !!(await p.$('#task-detail-drawer .record-links')));
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(OUT, 'task-detail-' + w + '.png') });
    await p.keyboard.press('Escape');

    await nav('[data-nav="activities"]');
    await p.waitForSelector('#view-activities .act-card', { timeout: 5000 });
    await p.waitForTimeout(300);
    const nAct = (await p.$$('#view-activities .act-card')).length;
    check(w + ' activities listed', nAct === 7, String(nAct));
    sw = await p.evaluate(() => document.documentElement.scrollWidth);
    check(w + ' activities: no horizontal scroll', sw <= w, String(sw));
    await p.click('#view-activities [data-p="upcoming"]');
    await p.waitForTimeout(500);
    const nUp = (await p.$$('#view-activities .act-card')).length;
    check(w + ' upcoming period filter', nUp === 4, String(nUp));
    await p.click('#view-activities [data-p="all"]');
    await p.waitForTimeout(400);
    await p.click('#view-activities .act-head >> nth=0');
    await p.waitForSelector('#view-activities .act-details');
    await p.screenshot({ path: path.join(OUT, 'activities-' + w + '.png'), fullPage: true });
    await p.selectOption('#view-activities .act-card >> nth=0 >> select >> nth=0', 'attended');
    await p.waitForTimeout(700);
    const toastText = await p.textContent('#toasts');
    check(w + ' attendance change saved', /Status saved/.test(toastText), toastText);

    await p.click('#view-activities .module-head .btn-primary');
    await p.waitForSelector('#act-editor-drawer:not([hidden])');
    await p.fill('#act-editor-drawer input[type=text] >> nth=0', 'QA leave');
    check(w + ' activity editor: Save visible without scrolling', await saveVisible('#act-editor-drawer'));
    const leaveId = await p.evaluate(() => window.LP.state.boot.categories.find((c) => c.name === 'On Leave').id);
    await p.selectOption('#act-editor-drawer select >> nth=0', leaveId);
    const hint = await p.textContent('#act-editor-drawer .entry-form > .hint');
    check(w + ' On Leave hint', /Not applicable/.test(hint), hint);
    await p.screenshot({ path: path.join(OUT, 'activity-editor-' + w + '.png') });
    await p.click('#act-editor-drawer button[type=submit]');
    await p.waitForSelector('#confirm-dialog:not([hidden])', { timeout: 5000 });
    await p.click('#confirm-no');
    await p.waitForTimeout(500);
    const leave = await p.evaluate(() => window.LP.api('listActivities', { search: 'qa leave' }).then((r) => r.items[0]));
    check(w + ' On Leave saved as not applicable', !!leave && leave.attendanceStatus === 'not_applicable' && leave.completionStatus === 'not_applicable');

    await p.click('#view-activities [data-view="table"]');
    await p.waitForSelector('#view-activities .data-table');
    sw = await p.evaluate(() => document.documentElement.scrollWidth);
    check(w + ' table view: page does not scroll horizontally', sw <= w, String(sw));
    await p.screenshot({ path: path.join(OUT, 'activities-table-' + w + '.png') });
    await p.click('#view-activities [data-view="cards"]');

    await openMgr('categories');
    await p.waitForSelector('#cat-drawer:not([hidden]) .manager-row', { timeout: 5000 });
    const nc = (await p.$$('#cat-drawer .manager-row')).length;
    check(w + ' category manager lists 14', nc === 14, String(nc));
    const catNames = await p.$$eval('#cat-drawer .manager-row .agenda-title', (n) => n.map((x) => x.textContent));
    const sorted = catNames.slice().sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
    check(w + ' categories listed A-Z', JSON.stringify(catNames) === JSON.stringify(sorted), catNames.slice(0, 3).join(', '));
    check(w + ' no up/down arrows', (await p.$$('#cat-drawer [aria-label^="Move "]')).length === 0);
    await p.fill('#cat-drawer .cat-create input[type=text]', 'Oops typo');
    await p.click('#cat-drawer .cat-create button[type=submit]');
    const hasRow = (name) => p.evaluate((nm) => Array.from(document.querySelectorAll('#cat-drawer .agenda-title')).some((n) => n.textContent === nm), name);
    await p.waitForFunction(() => Array.from(document.querySelectorAll('#cat-drawer .agenda-title')).some((n) => n.textContent === 'Oops typo'), null, { timeout: 5000 });
    await p.waitForTimeout(300);
    await p.click('#cat-drawer .manager-row:has-text("Oops typo") button');
    await p.waitForSelector('#cat-edit-drawer:not([hidden])');
    await p.screenshot({ path: path.join(OUT, 'category-edit-' + w + '.png') });
    await p.click('#cat-edit-drawer button:has-text("Delete permanently")');
    await p.click('#confirm-yes');
    await p.waitForTimeout(800);
    check(w + ' unused category deleted permanently', !(await hasRow('Oops typo')));
    await p.click('#cat-drawer .manager-row:has-text("Pantry Audit") button');
    await p.waitForSelector('#cat-edit-drawer:not([hidden])');
    const editText = await p.textContent('#cat-edit-drawer');
    check(w + ' category in use offers merge instead of delete', /merge it into another category/.test(editText) && !/Delete permanently/.test(editText));
    await p.keyboard.press('Escape');
    await p.screenshot({ path: path.join(OUT, 'categories-' + w + '.png') });
    await p.keyboard.press('Escape');
    await openMgr('tags');
    await p.waitForSelector('#tag-drawer:not([hidden]) .manager-row', { timeout: 5000 });
    const tagUse = await p.textContent('#tag-drawer .manager-list');
    check(w + ' tag manager shows usage counts', /task|activit/.test(tagUse), tagUse.slice(0, 80));
    await p.keyboard.press('Escape');
    await openMgr('archive');
    await p.waitForSelector('#archive-drawer:not([hidden])');
    await p.waitForTimeout(400);
    await p.keyboard.press('Escape');

    for (const m of ['projects', 'calendar', 'dashboard']) {
      await nav('[data-nav="' + m + '"]');
      await p.waitForTimeout(900);
      sw = await p.evaluate(() => document.documentElement.scrollWidth);
      check(w + ' ' + m + ' no horizontal scroll', sw <= w, String(sw));
      await p.screenshot({ path: path.join(OUT, m + '-' + w + '.png'), fullPage: true });
    }
    const navH = await p.$$eval(w < 1024 ? '.bottom-nav .nav-btn' : '.sidebar .nav-btn', (n) => Math.min.apply(null, n.map((x) => x.getBoundingClientRect().height)));
    check(w + ' nav touch targets >= 40px', navH >= 40, String(navH));
    check(w + ' no page errors', errors.length === 0, errors.join(' | ').slice(0, 300));
    await p.close();
  }
  await b.close();
  console.log(results.join('\n'));
  const failed = results.filter((r) => r.startsWith('FAIL')).length;
  console.log('\n' + (results.length - failed) + '/' + results.length + ' checks passed. Screenshots: ' + path.relative(ROOT, OUT));
  process.exitCode = failed ? 1 : 0;
})();
