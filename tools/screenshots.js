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

    // 2b) Sprint 3/4 flows (desktop width, real server code in the preview runtime)
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(PREVIEW + '?state=ready');
      await page.waitForSelector('#shell:not([hidden])');
      await page.fill('#f-title', 'temp');
      await page.click('#entry-new');
      check('+ button clears the form and focuses Title', (await page.inputValue('#f-title')) === '' && (await page.evaluate(() => document.activeElement.id)) === 'f-title');

      // Repeat weekly Mon+Wed with preview
      await page.fill('#f-title', 'Gym session');
      await page.selectOption('#f-repeat', 'weekly');
      await page.check('input[name="f-wd"][value="1"]');
      await page.check('input[name="f-wd"][value="3"]');
      await page.waitForFunction(() => /Every week on Mon, Wed/.test(document.querySelector('#f-repeat-preview').textContent));
      check('repeat preview shows the chosen days (Mon, Wed) and next dates', /Next:/.test(await page.textContent('#f-repeat-preview')));
      // Tag picker: existing tag via typing, then a new tag
      await page.fill('#tag-input', 'meet');
      await page.waitForSelector('#tag-suggest:not([hidden]) .tag-option');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await page.fill('#tag-input', '#Fitness Plan');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.querySelectorAll('#tag-chips .chip').length === 2);
      check('tag picker: chooses existing "Meeting" and creates "Fitness Plan"', /Meeting/.test(await page.textContent('#tag-chips')) && /Fitness Plan/.test(await page.textContent('#tag-chips')));
      await page.fill('#tag-input', 'meetings');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => /Similar tag exists/.test(document.querySelector('#tag-suggest').textContent));
      check('tag picker: similar name "meetings" asks before creating', true);
      await page.keyboard.press('Escape');
      await page.fill('#tag-input', '');
      await page.click('#f-title');
      check('tag suggestions close when the box is empty/unfocused', await page.isHidden('#tag-suggest'));
      await page.screenshot({ path: path.join(SHOTS, 'desktop-repeat-tags.png'), fullPage: true });
      await page.click('#entry-save');
      await page.waitForFunction(() => document.querySelector('#f-title').value === '');
      await page.click('[data-horizon="year"]');
      await page.waitForTimeout(700);
      const gymCount = await page.evaluate(() => Array.from(document.querySelectorAll('#agenda .agenda-title')).filter((n) => n.textContent === 'Gym session').length);
      check('repeating series shows multiple occurrences in Year view', gymCount >= 8, String(gymCount));
      await page.click('#agenda button[aria-label="Open Gym session"]');
      await page.waitForFunction(() => /Every week on Mon, Wed/.test(document.querySelector('#d-series-text').textContent));
      check('details show repeat summary and Skip option', await page.isVisible('#d-do-skip'));
      await page.click('#detail-close');
      await page.click('[data-horizon="day"]');

      // Goal via Quick add + Dashboard goals view
      await page.selectOption('#f-type', 'goal');
      check('goal type hides times/venue and shows goal fields', (await page.isHidden('#f-times')) && (await page.isVisible('#f-goal-fields')));
      await page.fill('#f-title', 'Read 12 books');
      await page.fill('#g-target', '12');
      await page.fill('#g-unit', 'books');
      await page.selectOption('#g-mode', 'manual');
      await page.click('#entry-save');
      await page.waitForFunction(() => document.querySelector('#f-title').value === '');
      await page.click('.sidebar [data-nav="dashboard"]');
      await page.click('[data-sub="goals"]');
      await page.waitForFunction(() => /Read 12 books/.test(document.querySelector('#goal-list').textContent));
      await page.click('#goal-list .goal-row');
      await page.fill('#gd-current', '3');
      await page.click('#goal-save');
      await page.waitForFunction(() => /25%/.test(document.querySelector('#goal-list').textContent));
      check('goal progress: manual 3/12 shows 25%', true);
      await page.screenshot({ path: path.join(SHOTS, 'desktop-goals.png'), fullPage: true });

      // Weekly review
      await page.click('[data-sub="reviews"]');
      await page.waitForFunction(() => document.querySelector('#rev-stats').children.length === 4);
      await page.fill('#rev-wins', 'Finished QA');
      await page.click('#rev-save');
      await page.waitForFunction(() => Array.from(document.querySelectorAll('.toast')).some((t) => /Review saved/.test(t.textContent)));
      check('weekly review saves', true);
      await page.screenshot({ path: path.join(SHOTS, 'desktop-review.png'), fullPage: true });

      // Top 3
      await page.click('.sidebar [data-nav="planner"]');
      await page.click('#period-today');
      await page.waitForSelector('#agenda .agenda-item');
      await page.click('#agenda button[aria-label="Open [DEMO] Online course module 3"]');
      await page.click('#d-do-top3');
      await page.waitForSelector('#top3-card:not([hidden])');
      check('top 3: item appears in Today\'s top 3', true);
      await page.click('#detail-close');
      check('no uncaught page errors (Sprint 3/4 flow)', errors.length === 0, errors.join('; '));
      await ctx.close();
    }

    // 2c) Sprint 4/5: files, links, receipts, tag library, dashboard analytics, documents explorer
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(PREVIEW + '?state=ready');
      await page.waitForSelector('#shell:not([hidden])');
      await page.waitForSelector('#agenda .agenda-item');
      await page.click('#agenda button[aria-label="Open [DEMO] Monthly department meeting"]');
      await page.waitForSelector('#d-files:not([hidden])');
      const pdf = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(300, 65)]);
      const exe = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(300, 66)]);
      await page.setInputFiles('#d-file-input', [
        { name: 'Surat_Mesyuarat.pdf', mimeType: 'application/pdf', buffer: pdf },
        { name: 'Agenda.pdf', mimeType: 'application/pdf', buffer: pdf },
        { name: 'virus.pdf', mimeType: 'application/pdf', buffer: exe }
      ]);
      await page.waitForFunction(() => document.querySelectorAll('#d-files-list .doc-row').length === 2, null, { timeout: 15000 });
      await page.waitForFunction(() => /does not look like/.test(document.querySelector('#d-queue').textContent));
      check('upload: 2 real PDFs attached, disguised executable rejected with a clear message', true);
      await page.click('#d-add-link');
      await page.fill('#link-drawer input[type="url"]', 'https://forms.gle/demo-form');
      await page.click('#link-drawer button[type="submit"]');
      await page.waitForFunction(() => document.querySelectorAll('#d-files-list .doc-row').length === 3);
      check('add link: any https link saved as an attachment', true);
      await page.screenshot({ path: path.join(SHOTS, 'desktop-attachments.png') });
      await page.click('#d-files-list .doc-row:first-child button[aria-label^="Edit details"]');
      await page.selectOption('#doc-drawer select >> nth=0', 'Receipt');
      await page.fill('#doc-drawer input[inputmode="decimal"]', '23.40');
      await page.click('#doc-drawer button[type="submit"]');
      await page.waitForFunction(() => /MYR 23\.40/.test(document.querySelector('#d-files-list').textContent));
      check('receipt amount saved and shown as MYR 23.40; count summary updated', /1 receipt/.test(await page.textContent('#d-files-count')));
      await page.click('#detail-close');

      // Tag library manager in Settings
      await page.click('.side-profile');
      await page.waitForSelector('#s-tags .tag-row');
      await page.fill('#s-tags input[placeholder="New tag name"]', '#MEETING');
      await page.click('#s-tags button:has-text("Add")');
      await page.waitForFunction(() => /already exists/.test(document.querySelector('#s-tags p.hint').textContent));
      check('tag library: "#MEETING" resolves to existing tag (no duplicate)', true);
      await page.screenshot({ path: path.join(SHOTS, 'desktop-tag-library.png') });
      await page.click('#settings-close');

      // Dashboard analytics
      await page.click('.sidebar [data-nav="dashboard"]');
      await page.waitForSelector('#analytics .kpis-dash');
      const charts = await page.$$eval('#analytics svg.chart', (n) => n.length);
      check('dashboard: KPI cards and SVG charts render from real cohort', charts >= 1, String(charts));
      await page.selectOption('#df-preset', 'this_year');
      await page.waitForFunction(() => /Planned vs completed/.test(document.querySelector('#analytics').textContent));
      await page.click('#analytics .hbar[aria-label^="Completed"]');
      await page.waitForFunction(() => /Completed/.test((document.querySelector('.active-filters') || {}).textContent || ''));
      const matching = await page.$$eval('#analytics .agenda-item', (n) => n.length);
      check('chart drill-down: tapping a status applies a filter chip; table follows the same cohort', matching >= 1, String(matching));
      await page.click('.active-filters button:has-text("Clear all")');
      await page.waitForFunction(() => !document.querySelector('.active-filters') || !document.querySelector('.active-filters').textContent.includes('×'));
      check('clear all filters', true);
      await page.screenshot({ path: path.join(SHOTS, 'desktop-dashboard-analytics.png'), fullPage: true });

      // Documents explorer
      await page.click('[data-sub="documents"]');
      await page.waitForSelector('#documents-view .stat-list');
      await page.setInputFiles('#doc-only-input', [{ name: 'Certificate.pdf', mimeType: 'application/pdf', buffer: pdf }]);
      await page.waitForFunction(() => /Certificate/.test(document.querySelector('#documents-view').textContent), null, { timeout: 15000 });
      check('documents: document-only upload listed; receipts total per currency shown', /Total MYR/.test(await page.textContent('#documents-view')));
      check('documents: links from the activity Link field are listed', /meet\.google\.com/.test(await page.textContent('#activity-links')));
      await page.screenshot({ path: path.join(SHOTS, 'desktop-documents.png'), fullPage: true });
      check('no uncaught page errors (Sprint 4/5 flow)', errors.length === 0, errors.join('; '));
      await ctx.close();
    }
    for (const w of [320, 390]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.goto(PREVIEW + '?state=ready&theme=dark');
      await page.waitForSelector('#shell:not([hidden])');
      await page.click('[data-nav="dashboard"]:visible');
      await page.waitForSelector('#analytics .kpis-dash');
      check(`dashboard analytics ${w}px dark: no horizontal overflow`, await noOverflow(page));
      if (w === 390) await page.screenshot({ path: path.join(SHOTS, 'mobile-dashboard-analytics-dark.png'), fullPage: true });
      await ctx.close();
    }

    // 2e) Goal creation from the activity form + clear save feedback
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.goto(PREVIEW + '?state=ready');
      await page.waitForSelector('#shell:not([hidden])');
      await page.click('#details-toggle');
      check('goal list offers "Create a new goal" and explains when empty', /No goals yet/.test(await page.textContent('#f-goal-hint')) &&
        (await page.$$eval('#f-goal option', (o) => o.map((x) => x.value))).includes('__new__'));
      await page.selectOption('#f-goal', '__new__');
      await page.waitForSelector('#goal-drawer:not([hidden])');
      await page.fill('#gd-title', 'Finish MSc thesis');
      await page.click('#goal-save');
      await page.waitForFunction(() => document.querySelector('#f-goal').selectedOptions[0].textContent === 'Finish MSc thesis');
      check('new goal created from the form is selected automatically', true);
      await page.fill('#f-title', 'Write chapter 1');
      check('save state shows "Not saved yet" while typing', /Not saved yet/.test(await page.textContent('#entry-save-state')));
      await page.click('#entry-save');
      await page.waitForFunction(() => /Saved at/.test(document.querySelector('#entry-save-state').textContent));
      check('after Save the form shows "✓ Saved at HH:MM"', true);

      await page.click('#agenda button[aria-label="Open [DEMO] Online course module 3"]');
      await page.click('#d-do-edit');
      check('edit mode shows a Save changes button at the top of the form', await page.isVisible('#edit-save'));
      await page.fill('#f-venue', 'Library');
      await page.click('#edit-save');
      await page.waitForFunction(() => /Changes saved at/.test(document.querySelector('#entry-save-state').textContent));
      check('Save changes (top) saves and confirms', true);

      await page.click('#agenda button[aria-label="Open [DEMO] Online course module 3"]');
      await page.click('[data-move="1"]');
      check('details: choosing a date shows "tap Move to apply"', await page.isVisible('#d-move-hint'));
      await page.click('#d-do-move');
      await page.waitForFunction(() => /Saved at/.test(document.querySelector('#d-save-state').textContent));
      check('details: action confirmed with "✓ Saved at HH:MM"', await page.isHidden('#d-move-hint'));
      await page.screenshot({ path: path.join(SHOTS, 'desktop-saved-state.png') });
      await ctx.close();
    }

    // 2f) Archived items: restore and permanent delete
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      page.on('dialog', (d) => d.accept());
      await page.goto(PREVIEW + '?state=ready');
      await page.waitForSelector('#agenda .agenda-item');
      const title = '[DEMO] Online course module 3';
      await page.click(`#agenda button[aria-label="Open ${title}"]`);
      await page.click('#d-do-archive');
      await page.click('#d-confirm-yes');
      await page.waitForSelector('#d-archived-actions:not([hidden])');
      check('archived activity shows Restore + Delete permanently', await page.isVisible('#d-do-delete'));
      await page.click('#detail-close');
      await page.click('#open-archived');
      await page.waitForFunction((t) => (document.querySelector('#archive-list') || {}).textContent && document.querySelector('#archive-list').textContent.includes(t), title);
      await page.screenshot({ path: path.join(SHOTS, 'desktop-archived-items.png') });
      await page.click('#archive-list button:has-text("Restore")');
      await page.waitForFunction((t) => Array.from(document.querySelectorAll('#agenda .agenda-title')).some((n) => n.textContent === t), title);
      check('Archived items: Restore brings it back to the list', true);
      await page.click('#archive-drawer button[aria-label="Close"]');
      await page.click(`#agenda button[aria-label="Open ${title}"]`);
      await page.click('#d-do-archive');
      await page.click('#d-confirm-yes');
      await page.waitForSelector('#d-archived-actions:not([hidden])');
      await page.click('#d-do-delete');
      await page.click('#d-confirm-yes');
      await page.waitForSelector('#detail-drawer', { state: 'hidden' });
      await page.click('#open-archived');
      await page.waitForFunction(() => /Nothing archived/.test((document.querySelector('#archive-list') || {}).textContent || ''));
      check('Delete permanently removes it (not in list, not in archive)', !(await page.evaluate((t) => Array.from(document.querySelectorAll('#agenda .agenda-title')).some((n) => n.textContent === t), title)));
      await ctx.close();
    }

    // 2d) Quick colours & theme from any screen
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.goto(PREVIEW + '?state=ready&theme=light');
      await page.waitForSelector('#shell:not([hidden])');
      await page.click('.sidebar [data-nav="dashboard"]');
      await page.click('#view-dashboard [data-open-appearance]');
      await page.waitForSelector('#appearance-panel:not([hidden])');
      await page.check('input[name="ap-theme"][value="dark"]');
      check('colours: dark applies instantly from the Dashboard', (await page.getAttribute('html', 'data-theme')) === 'dark');
      await page.check('input[name="ap-accent"][value="plum"]');
      await page.waitForFunction(() => /Saved to your account/.test(document.querySelector('#ap-status').textContent));
      check('colours: accent applies and both changes are saved', (await page.getAttribute('html', 'data-accent')) === 'plum');
      await page.screenshot({ path: path.join(SHOTS, 'desktop-colours-panel.png') });
      await page.keyboard.press('Escape');
      check('colours panel closes with Escape', await page.isHidden('#appearance-panel'));
      await page.click('.side-profile');
      await page.waitForSelector('#settings-drawer:not([hidden])');
      check('settings drawer shows the saved choice', await page.isChecked('input[name="s-theme"][value="dark"]'));
      await ctx.close();
      const m = await browser.newContext(Object.assign({}, devices['iPhone 13']));
      const mp = await m.newPage();
      await mp.goto(PREVIEW + '?state=ready');
      await mp.waitForSelector('#shell:not([hidden])');
      await mp.click('.topbar [data-open-appearance]');
      await mp.waitForSelector('#appearance-panel:not([hidden])');
      await mp.check('input[name="ap-accent"][value="teal"]');
      check('colours: phone top-bar button works', (await mp.getAttribute('html', 'data-accent')) === 'teal' && await noOverflow(mp));
      await mp.screenshot({ path: path.join(SHOTS, 'mobile-colours-panel.png') });
      await m.close();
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
