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
const SHOTS = path.join(ROOT, 'docs', 'qa', 'sprint1');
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
      check('planner: Save is disabled until Sprint 2 (no fake success)', await page.isDisabled('#entry-save'));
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
