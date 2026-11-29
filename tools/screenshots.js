#!/usr/bin/env node
'use strict';
/**
 * Browser QA on the LOCAL PREVIEW (synthetic demo mock, not Google).
 * Checks: no horizontal page overflow at spec widths, >=44px touch targets,
 * onboarding -> planner flow, all-day/unscheduled toggles, settings save +
 * theme, retry after a simulated BUSY error, denial page. Writes screenshots
 * to docs/qa/sprint1/. Exits non-zero on any failed check.
 */
const path = require('path');
const fs = require('fs');
const { chromium, devices } = require('playwright');

const ROOT = path.join(__dirname, '..');
const PREVIEW = 'file://' + path.join(ROOT, 'dist', 'preview', 'index.html');
const DENIED = 'file://' + path.join(ROOT, 'dist', 'preview', 'denied.html');
const SHOTS = path.join(ROOT, 'docs', 'qa', 'sprint2');
const WIDTHS = [320, 375, 390, 430, 768, 1024, 1440];

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: !!ok, detail: detail || '' });
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : ''));
}

async function noOverflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
}

async function smallTargets(page) {
  return page.evaluate(() => {
    const sel = 'button, select, input:not([type=radio]):not([type=checkbox]), .radio-pill span, .check';
    return Array.from(document.querySelectorAll(sel)).filter((n) => {
      if (n.closest('[hidden]') || n.offsetParent === null) return false;
      const r = n.getBoundingClientRect();
      return r.width > 0 && (r.height < 44 || r.width < 44);
    }).map((n) => (n.id || n.className || n.tagName) + ' ' + Math.round(n.getBoundingClientRect().width) + 'x' + Math.round(n.getBoundingClientRect().height));
  });
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch();
  try {
    // 1) Planner at every spec width
    for (const w of WIDTHS) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.goto(PREVIEW + '?state=ready');
      await page.waitForSelector('#shell:not([hidden])');
      check(`planner ${w}px: no horizontal overflow`, await noOverflow(page));
      const small = await smallTargets(page);
      check(`planner ${w}px: touch targets >= 44px`, small.length === 0, small.slice(0, 5).join('; '));
      await page.click('[data-nav="dashboard"]:visible');
      check(`dashboard ${w}px: no horizontal overflow`, await noOverflow(page));
      await ctx.close();
    }

    // 2) iPhone-emulated onboarding flow + screenshots
    const iphone = devices['iPhone 13'];
    {
      const ctx = await browser.newContext(Object.assign({}, iphone));
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(PREVIEW + '?state=onboarding&fail=provision');
      await page.waitForSelector('#view-onboarding:not([hidden])');
      await page.screenshot({ path: path.join(SHOTS, 'mobile-onboarding.png') });
      await page.click('#ob-submit');
      check('onboarding: empty name blocked client-side', await page.isVisible('#ob-error'));
      await page.fill('#ob-name', 'Aisyah Rahman');
      await page.click('#ob-submit');
      await page.waitForFunction(() => !document.querySelector('#ob-error').hidden && /try again|retry/i.test(document.querySelector('#ob-error-text').textContent));
      check('onboarding: server BUSY shown with retry guidance, input kept', (await page.inputValue('#ob-name')) === 'Aisyah Rahman');
      await page.click('#ob-submit');
      await page.waitForSelector('#shell:not([hidden])');
      const greet = await page.textContent('#planner-greeting');
      check('onboarding: lands on planner with personalised greeting', /Aisyah Rahman/.test(greet), greet);
      check('planner: year banner shown when today is outside planning year', await page.isVisible('#year-banner'));
      check('planner: date input defaults to today', (await page.inputValue('#f-start-date')).length === 10);
      await page.screenshot({ path: path.join(SHOTS, 'mobile-planner.png') });
      await page.evaluate(() => document.querySelector('#entry-form').scrollIntoView());
      await page.screenshot({ path: path.join(SHOTS, 'mobile-quick-add.png') });
      await page.evaluate(() => window.scrollTo(0, 0));

      await page.check('#f-allday');
      check('planner: all-day hides time pickers', await page.isHidden('#f-times'));
      await page.check('#f-unscheduled');
      check('planner: unscheduled hides date pickers', await page.isHidden('#f-dates'));
      await page.uncheck('#f-unscheduled');
      await page.uncheck('#f-allday');
      check('planner: native date & time inputs', (await page.getAttribute('#f-start-date', 'type')) === 'date' && (await page.getAttribute('#f-start-time', 'type')) === 'time');

      // ---- Sprint 2: real save/edit/complete/reschedule/archive through the REAL server code ----
      const today = await page.inputValue('#f-start-date');
      const agendaHas = (txt) => page.evaluate((t) => Array.from(document.querySelectorAll('#agenda .agenda-title')).some((n) => n.textContent === t), txt);
      await page.fill('#f-title', 'QA visit');
      await page.fill('#f-start-time', '10:00');
      await page.fill('#f-end-time', '09:00');
      await page.click('#entry-save');
      await page.waitForSelector('#entry-error:not([hidden])');
      check('save: server rejects end-before-start, keeps typed title', /after start/.test(await page.textContent('#entry-error-text')) && (await page.inputValue('#f-title')) === 'QA visit');
      await page.fill('#f-end-time', '11:00');
      await page.fill('#f-venue', 'Klinik Pemakanan');
      await page.fill('#f-url', 'https://meet.google.com/qa-test');
      await page.click('#entry-save-another');
      await page.waitForFunction(() => document.querySelector('#f-title').value === '');
      await page.waitForFunction(() => Array.from(document.querySelectorAll('#agenda .agenda-title')).some((n) => n.textContent === 'QA visit'));
      check('save & add another: saved, title cleared, date kept, item listed', (await page.inputValue('#f-start-date')) === today && await agendaHas('QA visit'));
      const dueBefore = Number(await page.textContent('[data-kpi="dueToday"]'));
      check('KPI due today counts the new item', dueBefore >= 1, String(dueBefore));
      await page.screenshot({ path: path.join(SHOTS, 'mobile-after-save.png') });

      await page.click('#agenda button[aria-label="Open QA visit"]');
      await page.waitForSelector('#detail-drawer:not([hidden])');
      check('details: meeting link rendered as safe link', (await page.getAttribute('#d-kv a', 'href')) === 'https://meet.google.com/qa-test' && (await page.getAttribute('#d-kv a', 'rel')).includes('noopener'));
      await page.fill('#d-actual', '25');
      await page.screenshot({ path: path.join(SHOTS, 'mobile-details.png') });
      const doneBefore = Number(await page.textContent('[data-kpi="completedToday"]'));
      await page.click('#d-do-complete');
      await page.waitForSelector('#d-undo:not([hidden])');
      check('complete: status done and actual minutes recorded', (await page.textContent('#d-kv')).includes('25 min'));
      await page.waitForFunction((n) => Number(document.querySelector('[data-kpi="completedToday"]').textContent) === n + 1, doneBefore);
      check('complete: Completed today KPI increments', true);
      await page.click('#d-do-undo');
      await page.waitForSelector('#d-complete:not([hidden])');
      check('undo completion returns to active', true);
      await page.click('[data-move="1"]');
      await page.click('#d-do-move');
      await page.waitForFunction(() => !Array.from(document.querySelectorAll('#agenda .agenda-title')).some((n) => n.textContent === 'QA visit'));
      check('reschedule to tomorrow: leaves today list (same activity moved)', true);
      await page.click('#detail-close');
      await page.click('[data-horizon="week"]');
      await page.waitForFunction(() => /–/.test(document.querySelector('#period-label').textContent));
      await page.waitForTimeout(400);
      const weekHasIt = await page.evaluate(() => Array.from(document.querySelectorAll('#agenda .agenda-title')).filter((n) => n.textContent === 'QA visit').length);
      const tomorrowIsNextWeek = new Date(today + 'T12:00:00Z').getUTCDay() === 0;
      check('week view lists the moved activity once (Mon–Sun)', tomorrowIsNextWeek ? weekHasIt === 0 : weekHasIt === 1, String(weekHasIt));
      await page.click('[data-horizon="month"]');
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(SHOTS, 'mobile-month.png') });
      await page.click('[data-horizon="day"]');
      await page.click('#period-next');
      await page.waitForFunction(() => Array.from(document.querySelectorAll('#agenda .agenda-title')).some((n) => n.textContent === 'QA visit'));
      await page.click('#agenda button[aria-label="Open QA visit"]');
      await page.click('#d-do-edit');
      check('edit: form filled and banner shown', (await page.inputValue('#f-title')) === 'QA visit' && await page.isVisible('#edit-banner'));
      await page.fill('#f-title', 'QA visit (edited)');
      await page.click('#entry-save');
      await page.waitForFunction(() => Array.from(document.querySelectorAll('#agenda .agenda-title')).some((n) => n.textContent === 'QA visit (edited)'));
      check('edit: change saved and shown, no duplicate', !(await agendaHas('QA visit')));
      await page.click('#agenda button[aria-label="Open QA visit (edited)"]');
      await page.click('#d-do-archive');
      await page.click('#d-confirm-yes');
      await page.waitForFunction(() => !Array.from(document.querySelectorAll('#agenda .agenda-title')).some((n) => n.textContent === 'QA visit (edited)'));
      check('archive (with confirmation) hides it from the list', true);
      await page.click('#detail-close');
      await page.click('#period-today');
      await page.waitForTimeout(300);

      await page.click('.topbar [data-open-settings]');
      await page.waitForSelector('#settings-drawer:not([hidden])');
      await page.screenshot({ path: path.join(SHOTS, 'mobile-settings.png') });
      await page.check('input[name="s-theme"][value="dark"]');
      await page.fill('#s-name', 'Aisyah');
      await page.click('#settings-save');
      await page.waitForSelector('#settings-drawer', { state: 'hidden' });
      check('settings: save applies dark theme', (await page.getAttribute('html', 'data-theme')) === 'dark');
      check('settings: greeting updates after confirmed save', /Aisyah$/.test(await page.textContent('#planner-greeting')));
      await page.screenshot({ path: path.join(SHOTS, 'mobile-planner-dark.png') });
      await page.click('[data-nav="dashboard"]:visible');
      await page.screenshot({ path: path.join(SHOTS, 'mobile-dashboard-dark.png') });
      check('no uncaught page errors (mobile flow)', errors.length === 0, errors.join('; '));
      await ctx.close();
    }

    // 3) Desktop screenshots
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.goto(PREVIEW + '?state=ready');
      await page.waitForSelector('#shell:not([hidden])');
      const dupes = await page.evaluate(() => { const t = Array.from(document.querySelectorAll('#view-planner .agenda-title')).map((n) => n.textContent); return t.length - new Set(t).size; });
      check('today view shows each activity once (overdue section has earlier days only)', dupes === 0, String(dupes));
      check('desktop: sidebar visible, bottom nav hidden', (await page.isVisible('.sidebar')) && (await page.isHidden('.bottom-nav')));
      await page.screenshot({ path: path.join(SHOTS, 'desktop-planner.png'), fullPage: true });
      await page.click('.sidebar [data-nav="dashboard"]');
      await page.screenshot({ path: path.join(SHOTS, 'desktop-dashboard.png'), fullPage: true });
      await page.goto(PREVIEW + '?state=ready&theme=dark&accent=plum');
      await page.waitForSelector('#shell:not([hidden])');
      await page.screenshot({ path: path.join(SHOTS, 'desktop-planner-dark-plum.png'), fullPage: true });
      await ctx.close();
    }

    // 4) Denial page
    {
      const ctx = await browser.newContext(Object.assign({}, iphone));
      const page = await ctx.newPage();
      await page.goto(DENIED);
      check('denial page renders safely with no app shell', (await page.textContent('h1')).includes('private') && !(await page.$('#shell')));
      check('denial page: no horizontal overflow', await noOverflow(page));
      await page.screenshot({ path: path.join(SHOTS, 'mobile-denied.png'), fullPage: true });
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
  const failed = results.filter((r) => !r.ok);
  fs.writeFileSync(path.join(SHOTS, 'browser-qa-results.json'), JSON.stringify({ runAt: new Date().toISOString(), environment: 'Local Chromium (Playwright) on preview build with SYNTHETIC demo mock — not Google, not a real iPhone', results }, null, 2));
  console.log(`\n${results.length - failed.length}/${results.length} browser checks passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
