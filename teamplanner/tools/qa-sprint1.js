#!/usr/bin/env node
'use strict';
/**
 * Sprint 1 browser QA of the DEMO preview (real client + real server code over fakes; fictional people only).
 * Layout: 7 widths × 5 themes — the theme is chosen THROUGH THE UI (Colours & Theme), then several routes are checked
 * for overflow, navigation, touch targets, theme application and unchanged status colours.
 * Flows: theme save/reset, Team Management (validation, add, last-admin guard), member and viewer views,
 * inactive member refusal, More drawer (keyboard), Not Authorised page.
 * Screenshots → docs/qa/sprint1/. Exit 1 on any failure.
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const BASE = 'file://' + path.join(ROOT, 'dist', 'preview', 'index.html');
const DENIED = 'file://' + path.join(ROOT, 'dist', 'preview', 'denied.html');
const SHOTS = path.join(ROOT, 'docs', 'qa', 'sprint1');
const WIDTHS = [320, 375, 390, 430, 768, 1024, 1440];
const DARK = { A: '#831843', B: '#172B4D', C: '#701D32', D: '#173C99', E: '#422B2A' };
const PRIMARY = ['Quality Activities', 'Census & Returns', 'Quality Indicators', 'Meetings', 'Systems', 'Dashboard', 'Calendar'];
const ROUTES = ['dashboard', 'qa/programmes', 'cr/checklist', 'team', 'settings/theme'];

const toHex = (rgb) => '#' + (rgb.match(/\d+/g) || []).slice(0, 3).map((n) => Number(n).toString(16).padStart(2, '0')).join('').toUpperCase();

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch();
  let pass = 0; const fails = [];
  const check = (cond, label) => { if (cond) pass++; else fails.push(label); };

  async function open(width, query) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(BASE + (query || ''));
    return { page, errors };
  }
  async function ready(page) { await page.waitForSelector('#tp-sidebar .tp-brand', { state: 'attached', timeout: 10000 }); }
  async function go(page, route) {
    await page.evaluate((r) => { location.hash = '#/' + r; }, route);
    await page.waitForFunction((r) => (location.hash === '#/' + r) && document.querySelector('#tp-main .tp-page-head h1'), route);
  }

  /* ---------- layout matrix ---------- */
  let statusRef = null;
  for (const theme of Object.keys(DARK)) {
    for (const width of WIDTHS) {
      const { page, errors } = await open(width);
      const tag = `${theme}@${width}`;
      await ready(page);
      await go(page, 'settings/theme');
      if (theme !== 'C') {
        await page.click(`.tp-theme-card[data-id="${theme}"]`);
        await page.waitForSelector('.tp-toast', { timeout: 5000 });
      }
      const themeAttr = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
      check(themeAttr === theme, `${tag} theme applied via UI (${themeAttr})`);
      const status = await page.evaluate(() => [...document.querySelectorAll('#tp-main .tp-pill')].map((p) => getComputedStyle(p).color + '|' + p.textContent).join(';'));
      if (!statusRef) statusRef = status; else check(status === statusRef, `${tag} status colours changed with theme`);
      if (width === 390 || width === 1440) await page.screenshot({ path: path.join(SHOTS, `theme-${theme}-${width}.png`), fullPage: width >= 1024 });
      for (const route of ROUTES) {
        await go(page, route);
        const r = await page.evaluate(() => {
          const vis = (sel) => { const n = document.querySelector(sel); return !!n && getComputedStyle(n).display !== 'none'; };
          const small = [...document.querySelectorAll('#tp-main button, #tp-main input, #tp-main select, #tp-bottombar button')]
            .filter((n) => n.offsetParent !== null && n.getBoundingClientRect().height < 44).map((n) => n.textContent.trim() || n.tagName);
          return {
            overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            sidebar: vis('#tp-sidebar'), bottom: vis('#tp-bottombar'),
            banner: /DEMO PREVIEW/.test((document.getElementById('tp-demo-banner') || {}).textContent || ''),
            primaryDark: getComputedStyle(document.documentElement).getPropertyValue('--tp-primary-dark').trim().toUpperCase(),
            sideNav: [...document.querySelectorAll('#tp-sidebar .tp-nav a:not(.tp-sub)')].map((a) => a.textContent.trim()).slice(0, 7),
            current: (document.querySelector('#tp-sidebar [aria-current="page"]') || {}).textContent || '',
            small
          };
        });
        const t = `${tag} #/${route}`;
        check(r.overflow <= 0, `${t} horizontal overflow ${r.overflow}px`);
        check(r.banner, `${t} DEMO banner`);
        check(r.primaryDark === DARK[theme], `${t} theme tokens ${r.primaryDark}`);
        check(r.small.length === 0, `${t} controls under 44px: ${r.small.join(', ')}`);
        if (width >= 1024) {
          check(r.sidebar && !r.bottom, `${t} desktop shows sidebar only`);
          check(JSON.stringify(r.sideNav) === JSON.stringify(PRIMARY), `${t} primary nav order ${r.sideNav.join('|')}`);
          check(r.current.length > 0, `${t} current nav item marked`);
        } else {
          check(!r.sidebar && r.bottom, `${t} mobile shows bottom bar only`);
        }
      }
      check(errors.length === 0, `${tag} page errors: ${errors.join(' | ')}`);
      await page.close();
    }
  }

  /* ---------- flows ---------- */
  // Theme save + reset
  {
    const { page, errors } = await open(390);
    await ready(page); await go(page, 'settings/theme');
    check(await page.isDisabled('text=Reset to default (C)'), 'reset disabled while on default');
    await page.click('.tp-theme-card[data-id="B"]');
    await page.waitForSelector('.tp-toast:has-text("Palette saved")');
    check((await page.getAttribute('.tp-theme-card[data-id="B"]', 'aria-checked')) === 'true', 'B marked as selected');
    await page.click('text=Reset to default (C)');
    await page.waitForSelector('.tp-toast:has-text("reset to the default")');
    check((await page.evaluate(() => document.documentElement.getAttribute('data-theme'))) === 'C', 'reset applies C');
    check(errors.length === 0, 'theme flow page errors ' + errors.join('|'));
    await page.close();
  }
  // Team Management as the owner (Admin)
  {
    const { page, errors } = await open(1440);
    await ready(page); await go(page, 'team');
    check((await page.locator('.tp-member').count()) === 7, 'six fictional members + one waiting registration listed');
    check((await page.locator('.tp-member-email').count()) === 7, 'admin sees emails');
    check((await page.textContent('#tp-main')).includes('Waiting for approval (1)'), 'owner sees the waiting registration');
    await page.click('text=Add member');
    await page.click('.tp-drawer >> text=Add member');
    await page.waitForSelector('#tm-email-err:not(:empty)');
    check((await page.textContent('#tm-email-err')).includes('gov.my'), 'empty email shows a gov.my field error');
    await page.fill('#tm-email', 'nur.qa@example.gov.my');
    await page.fill('#tm-name', 'Nur QA Test');
    await page.click('.tp-drawer >> text=Add member');
    await page.waitForSelector('.tp-member:has-text("Nur QA Test")');
    check(true, 'new fictional member added and listed');
    await page.screenshot({ path: path.join(SHOTS, 'team-admin-1440.png'), fullPage: true });
    await page.click('button[aria-label="Approve Hana Pending (fictional)"]');
    const approved = await page.waitForSelector('.tp-toast:has-text("approved")', { timeout: 5000 }).catch(() => null);
    check(!!approved, 'owner approves a registration in the app');
    check((await page.locator('.tp-member:has-text("Hana Pending") .st-active').count()) === 1, 'approved person becomes Active');
    await page.waitForSelector('.tp-toast', { state: 'detached', timeout: 10000 }).catch(() => null);
    await page.click('button[aria-label="Deactivate Aina Rahman"]');
    await page.click('.tp-drawer .tp-drawer-foot button:has-text("Deactivate")');
    const guard = await page.waitForSelector('.tp-toast.is-error:has-text("only active Admin")', { timeout: 5000 }).catch(() => null);
    check(!!guard, 'last-admin guard message shown');
    check((await page.locator('.tp-member:has-text("Aina Rahman") .st-active').count()) === 1, 'owner stays active');
    check(errors.length === 0, 'team flow page errors ' + errors.join('|'));
    await page.close();
  }
  // Member (Kumar) — read-only team view, own theme still savable
  {
    const { page, errors } = await open(390, '?as=kumar');
    await ready(page); await go(page, 'team');
    check((await page.locator('text=Add member').count()) === 0, 'member has no Add member button');
    check((await page.locator('.tp-member-email').count()) === 0, 'member sees no emails');
    check((await page.locator('.tp-member-actions').count()) === 0, 'member sees no edit actions');
    await page.screenshot({ path: path.join(SHOTS, 'team-member-390.png') });
    await go(page, 'settings/theme');
    await page.click('.tp-theme-card[data-id="E"]');
    await page.waitForSelector('.tp-toast:has-text("Palette saved")');
    check(true, 'member can save their own theme');
    check(errors.length === 0, 'member flow page errors ' + errors.join('|'));
    await page.close();
  }
  // Viewer (Farah) can save own theme
  {
    const { page } = await open(390, '?as=farah');
    await ready(page); await go(page, 'settings/theme');
    await page.click('.tp-theme-card[data-id="A"]');
    await page.waitForSelector('.tp-toast:has-text("Palette saved")');
    check(true, 'viewer can save their own theme');
    await page.close();
  }
  // Newcomer registers and waits (no team data shown)
  {
    const { page, errors } = await open(390, '?as=newcomer');
    await page.waitForSelector('h1:has-text("Request access")');
    check((await page.inputValue('#rg-email')) === 'new.colleague@hospital.example.gov.my', 'email filled in from Google sign-in');
    check(await page.evaluate(() => document.getElementById('rg-email').readOnly), 'email cannot be changed');
    check((await page.locator('#tp-sidebar .tp-nav').count()) === 0, 'no navigation before approval');
    await page.screenshot({ path: path.join(SHOTS, 'register-390.png') });
    await page.click('button:has-text("Request access")');
    await page.waitForSelector('#rg-name-err:not(:empty)');
    check(true, 'name is required');
    await page.fill('#rg-name', 'New Colleague');
    await page.click('button:has-text("Request access")');
    await page.waitForSelector('h1:has-text("Waiting for approval")');
    check(true, 'request sent → waiting screen');
    await page.screenshot({ path: path.join(SHOTS, 'waiting-390.png') });
    const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(o <= 0, 'registration screens have no sideways scroll');
    check(errors.length === 0, 'registration page errors ' + errors.join('|'));
    await page.close();
  }
  // Inactive member is refused
  {
    const { page } = await open(390, '?as=mei');
    await page.waitForSelector('[role="alert"]:has-text("could not load")');
    check((await page.textContent('#tp-main')).includes('deactivated'), 'inactive member sees deactivated message');
    check((await page.locator('#tp-sidebar .tp-nav').count()) === 0, 'inactive member gets no navigation');
    await page.close();
  }
  // More drawer on mobile: all seven modules + secondary, keyboard close, focus return
  {
    const { page } = await open(375);
    await ready(page);
    await page.click('#tp-bottombar button:has-text("More")');
    const labels = await page.$$eval('.tp-nav-drawer .tp-nav a:not(.tp-sub)', (as) => as.map((a) => a.textContent.trim()));
    check(JSON.stringify(labels.slice(0, 7)) === JSON.stringify(PRIMARY), 'More drawer lists the seven modules in order');
    check(labels.includes('Colours & Theme') && labels.includes('Team Management') && labels.includes('Category Manager') && labels.includes('Tag Manager'), 'More drawer lists secondary items');
    await page.screenshot({ path: path.join(SHOTS, 'more-drawer-375.png') });
    await page.keyboard.press('Escape');
    check((await page.locator('.tp-nav-drawer').count()) === 0, 'Esc closes the drawer');
    check(await page.evaluate(() => document.activeElement && document.activeElement.textContent.includes('More')), 'focus returns to More');
    await page.click('#tp-bottombar button:has-text("More")');
    await page.click('.tp-nav-drawer a:has-text("Census & Returns")');
    check((await page.evaluate(() => location.hash)) === '#/cr/programmes', 'drawer link navigates');
    const honest = await page.waitForSelector('#tp-main h2:has-text("Arrives in Sprint 2")', { timeout: 5000 }).catch(() => null);
    check(!!honest, 'unbuilt modules are labelled honestly');
    await page.screenshot({ path: path.join(SHOTS, 'placeholder-390.png') });
    await page.close();
  }
  // Not Authorised page
  for (const width of [320, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    await page.goto(DENIED);
    const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(o <= 0, `denied page overflow at ${width}`);
    check((await page.textContent('body')).includes('not on the TeamPlanner team list'), 'denied page explains why');
    if (width === 320) await page.screenshot({ path: path.join(SHOTS, 'not-authorised-320.png'), fullPage: true });
    await page.close();
  }

  await browser.close();
  console.log(`Browser QA (Sprint 1): ${pass} passed, ${fails.length} failed`);
  fails.forEach((f) => console.log('FAIL ' + f));
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
