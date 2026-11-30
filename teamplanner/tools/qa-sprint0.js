#!/usr/bin/env node
'use strict';
/**
 * Sprint 0 browser QA of the DEMO preview (Chromium via the preinstalled Playwright).
 * Checks at 320/375/390/430/768/1024/1440 px × themes A–E:
 *  - no horizontal page overflow; DEMO banner present; no page errors
 *  - sidebar/page/button colours follow the selected theme; status pill colours never change
 *  - controls are at least 44 px tall; clicking a theme card applies that theme
 * Screenshots: docs/qa/sprint0/<theme>-<width>.png (390 and 1440 only). Prints PASS/FAIL counts; exit 1 on any failure.
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const PAGE = 'file://' + path.join(ROOT, 'dist', 'preview', 'index.html');
const SHOTS = path.join(ROOT, 'docs', 'qa', 'sprint0');
const WIDTHS = [320, 375, 390, 430, 768, 1024, 1440];
const THEMES = { A: '#831843', B: '#172B4D', C: '#701D32', D: '#173C99', E: '#422B2A' };
const BG = { A: '#FFF8F5', B: '#FFFAF5', C: '#FFFAF1', D: '#FFFFFF', E: '#FFF8F1' };
const BTN = { A: '#BE185D', B: '#AD4344', C: '#AF3048', D: '#C32365', E: '#9B4234' };

const toHex = (rgb) => '#' + (rgb.match(/\d+/g) || []).slice(0, 3).map((n) => Number(n).toString(16).padStart(2, '0')).join('').toUpperCase();

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch();
  let pass = 0; const fails = [];
  const check = (cond, label) => { if (cond) pass++; else fails.push(label); };
  let statusRef = null;
  for (const theme of Object.keys(THEMES)) {
    for (const width of WIDTHS) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.goto(PAGE + '?theme=' + theme);
      const r = await page.evaluate(() => {
        const cs = (sel, prop) => getComputedStyle(document.querySelector(sel))[prop];
        const small = [...document.querySelectorAll('main button.tp-btn, main input, main .tp-card[role="radio"]')]
          .filter((n) => n.getBoundingClientRect().height < 44).map((n) => n.textContent || n.id || n.tagName);
        return {
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          banner: !!document.getElementById('tp-demo-banner') && /DEMO PREVIEW/.test(document.getElementById('tp-demo-banner').textContent),
          themeAttr: document.documentElement.getAttribute('data-theme'),
          sidebar: cs('.tp-sidebar', 'backgroundColor'),
          body: cs('body', 'backgroundColor'),
          button: cs('main button.tp-btn-primary', 'backgroundColor'),
          status: [...document.querySelectorAll('#tp-status .tp-pill')].map((p) => getComputedStyle(p).color + '|' + p.textContent),
          small
        };
      });
      const tag = `${theme}@${width}`;
      check(r.overflow <= 0, `${tag} horizontal overflow ${r.overflow}px`);
      check(r.banner, `${tag} DEMO banner missing`);
      check(r.themeAttr === theme, `${tag} data-theme=${r.themeAttr}`);
      check(toHex(r.sidebar) === THEMES[theme], `${tag} sidebar ${toHex(r.sidebar)}`);
      check(toHex(r.body) === BG[theme], `${tag} page bg ${toHex(r.body)}`);
      check(toHex(r.button) === BTN[theme], `${tag} primary button ${toHex(r.button)}`);
      check(r.small.length === 0, `${tag} controls under 44px: ${r.small.join(', ')}`);
      check(r.status.length === 6 && r.status.every((s) => s.split('|')[1]), `${tag} status pills need text labels`);
      if (!statusRef) statusRef = r.status.join(';'); else check(r.status.join(';') === statusRef, `${tag} status colours changed with theme`);
      check(errors.length === 0, `${tag} page errors: ${errors.join(' | ')}`);
      if (width === 390 || width === 1440) await page.screenshot({ path: path.join(SHOTS, `${theme}-${width}.png`), fullPage: true });
      await page.close();
    }
  }
  // Interaction: clicking a theme card applies it.
  const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
  await page.goto(PAGE);
  await page.click('.tp-card[data-id="D"]');
  const after = await page.evaluate(() => ({ t: document.documentElement.getAttribute('data-theme'), sel: document.querySelector('.tp-card[data-id="D"]').getAttribute('aria-checked') }));
  check(after.t === 'D' && after.sel === 'true', 'clicking theme D card did not apply it');
  await browser.close();
  console.log(`Browser QA: ${pass} passed, ${fails.length} failed`);
  fails.forEach((f) => console.log('FAIL ' + f));
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
