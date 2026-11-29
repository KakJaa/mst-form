#!/usr/bin/env node
'use strict';
/**
 * LOCAL QA ONLY (never deployed): builds dist/qa-projects/index.html from personal/ (missing partials
 * render as empty), runs the REAL server code against the in-memory Google fakes with SYNTHETIC
 * projects/contacts, then drives the Project Planner with Playwright at 390px and 1280px:
 * list cards, detail table/cards, Gantt (bars, milestones, overdue, dependencies, today line,
 * contained horizontal scroll, keyboard open), list view, contact manager, and the email
 * composer (prepare -> preview -> confirmed send -> log). No real email is ever sent (MailApp fake).
 * Usage: node tools/qa-projects.js [--no-browser]
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'personal');
const OUT = path.join(ROOT, 'dist', 'qa-projects');
const missing = [];

function render(file, depth = 0) {
  const p = path.join(SRC, file);
  if (!fs.existsSync(p)) { missing.push(file); return ''; }
  let html = fs.readFileSync(p, 'utf8');
  html = html.replace(/<\?!=\s*include_\('([A-Za-z]+)'\)\s*\?>/g, (_, n) => render(n + '.html', depth + 1));
  return html.replace(/<\?=\s*appName\s*\?>/g, 'LifePlanner').replace(/<\?=\s*appVersion\s*\?>/g, 'qa');
}

function runtime() {
  const order = ['Config.gs', 'Validation.gs'].concat(fs.readdirSync(SRC).filter((f) => f.endsWith('.gs') && f !== 'Config.gs' && f !== 'Validation.gs').sort());
  const code = order.map((f) => fs.readFileSync(path.join(SRC, f), 'utf8')).join('\n');
  const pub = [...code.matchAll(/^function ([A-Za-z][A-Za-z0-9]*[A-Za-z0-9])\(/gm)].map((m) => m[1]).filter((n) => n !== 'doGet');
  const fakes = fs.readFileSync(path.join(ROOT, 'tests', 'harness', 'gas-fakes.js'), 'utf8').replace("'use strict';", '');
  return `(function(){
  window.__LP_DEMO__ = true;
  function hex(n){var b=new Uint8Array(n);crypto.getRandomValues(b);return Array.prototype.map.call(b,function(x){return (x+256).toString(16).slice(1);}).join('');}
  var shim={randomUUID:function(){return crypto.randomUUID();},randomBytes:function(n){var h=hex(n);return{toString:function(){return h;}};},
    createHash:function(){var d='';return{update:function(v){d+=v;return this;},digest:function(){var o=new Uint8Array(32),h=2166136261;for(var i=0;i<d.length;i++){h^=d.charCodeAt(i);h=Math.imul(h,16777619)>>>0;o[i%32]^=h&255;}return o;}};}};
  var module={exports:{}};(function(require,module){${fakes}})(function(){return shim;},module);
  var fk=module.exports.createGoogleFakes({user:'qa.user@example.gov.my'});fk.world.scriptProps.ACCESS_MODE='any_signed_in';
  window.__QA_WORLD__=fk.world;
  var g=fk.globals;
  var server=(function(Drive,DriveApp,SpreadsheetApp,PropertiesService,Session,LockService,Utilities,HtmlService,console,MailApp,UrlFetchApp,ScriptApp){
${code}
    return {${pub.map((n) => n + ':' + n).join(',')}};
  })(g.Drive,g.DriveApp,g.SpreadsheetApp,g.PropertiesService,g.Session,g.LockService,g.Utilities,g.HtmlService,g.console,g.MailApp,g.UrlFetchApp,g.ScriptApp);
  var id=function(){return crypto.randomUUID();};
  var must=function(r){if(!r.ok)throw new Error(JSON.stringify(r.error));return r.data;};
  must(server.provisionWorkspace({displayName:'QA User',theme:'light'},id()));
  var cats=must(server.listCategories({}));var cat=function(n){return cats.filter(function(c){return c.name===n;})[0].id;};
  var today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  var add=function(n){var d=new Date(today+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
  var me=must(server.ensureMeContact(id())).contact;
  var farid=must(server.saveContact({name:'[QA] Farid',email:'farid.qa@example.org',organization:'Unit Dietetik'},id())).contact;
  var siti=must(server.saveContact({name:'[QA] Siti',email:'siti.qa@example.org'},id())).contact;
  var p=must(server.saveProject({name:'[QA] Pantry Audit 2027',status:'active',categoryId:cat('Pantry Audit'),owner:'Unit Dietetik',startDate:add(-10),targetDate:add(30),
    references:[{label:'Audit form',url:'https://forms.example.org/audit'}]},id())).project;
  var t1=must(server.saveProjectTask(p.id,{title:'[QA] Prepare checklist',assigneeContactIds:[me.id],startDate:add(-10),deadline:add(-2),progress:60,status:'in_progress'},id())).task;
  var t2=must(server.saveProjectTask(p.id,{title:'[QA] Ward visits',assigneeContactIds:[farid.id,siti.id],startDate:add(-1),deadline:add(12),progress:20,dependsOn:[t1.id]},id())).task;
  must(server.saveProjectTask(p.id,{title:'[QA] Report submitted',deadline:add(20),isMilestone:true,dependsOn:[t2.id]},id()));
  must(server.saveProjectTask(p.id,{title:'[QA] Kick-off done',startDate:add(-10),deadline:add(-9),status:'completed',assigneeContactIds:[me.id]},id()));
  must(server.saveProjectTask(p.id,{title:'[QA] Ideas backlog'},id()));
  var pdf=btoa('%PDF-1.4\\n'+Array(200).join('x'));
  must(server.uploadDocument({filename:'qa-checklist.pdf',mimeType:'application/pdf',size:atob(pdf).length,linkType:'project_task',linkId:t2.id},pdf,id()));
  must(server.saveProject({name:'[QA] Training plan',status:'planned',startDate:add(5),targetDate:add(60)},id()));
  function runner(ok,bad){var r={withSuccessHandler:function(f){return runner(f,bad);},withFailureHandler:function(f){return runner(ok,f);}};
    Object.keys(server).forEach(function(n){r[n]=function(){var a=JSON.parse(JSON.stringify(Array.prototype.slice.call(arguments)));
      setTimeout(function(){var res;try{res=server[n].apply(null,a);}catch(e){if(bad)bad(e);return;}if(ok)ok(JSON.parse(JSON.stringify(res)));},30);};});return r;}
  window.google={script:{run:runner(null,null)}};
})();`;
}

function build() {
  fs.mkdirSync(OUT, { recursive: true });
  let index = render('Index.html');
  const marker = '<script>\n/* LifePlanner OS v2 — Client.html';
  if (!index.includes(marker)) throw new Error('Client script marker not found');
  index = index.replace(marker, () => '<script>\n' + runtime().replace(/<\/script/gi, '<\\/script') + '\n</script>\n' + marker);
  fs.writeFileSync(path.join(OUT, 'index.html'), index);
  console.log('QA page written to dist/qa-projects/index.html' + (missing.length ? ' (missing partials rendered empty: ' + missing.join(', ') + ')' : ''));
}

async function browse() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch(fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {});
  const results = [];
  const ok = (name, cond, detail) => { results.push({ name, pass: !!cond, detail: detail || '' }); if (process.env.QA_VERBOSE) console.log((cond ? 'pass ' : 'FAIL ') + name + (cond ? '' : ' ' + (detail || ''))); };
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.message || e)));
    await page.goto('file://' + path.join(OUT, 'index.html'));
    await page.waitForSelector('#shell:not([hidden])', { timeout: 10000 });
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const W = width + 'px ';
    // List
    await page.evaluate(() => window.LP.navigate('projects'));
    await page.waitForSelector('#view-projects .pj-card', { timeout: 10000 });
    ok(W + 'list: 2 project cards', (await page.$$('#view-projects .pj-card')).length === 2);
    const cardText = await page.$eval('#view-projects .pj-cards', (n) => n.textContent);
    ok(W + 'list: counts + progress shown', /Overdue/.test(cardText) && /%/.test(cardText) && /Upcoming milestones/.test(cardText));
    ok(W + 'list: no horizontal overflow', (await overflow()) <= 0, 'overflow ' + (await overflow()));
    await page.fill('#view-projects input[type=search]', 'training');
    await page.waitForFunction(() => document.querySelectorAll('#view-projects .pj-card').length === 1, null, { timeout: 5000 });
    ok(W + 'list: search filters', true);
    await page.fill('#view-projects input[type=search]', '');
    await page.waitForFunction(() => document.querySelectorAll('#view-projects .pj-card').length === 2, null, { timeout: 5000 });
    await page.screenshot({ path: path.join(OUT, 'list-' + width + '.png'), fullPage: true });
    // Detail
    await page.click('#view-projects .pj-card-title >> text=[QA] Pantry Audit 2027');
    await page.waitForSelector('#view-projects .pj-detail-head', { timeout: 10000 });
    if (width >= 1024) {
      const cols = await page.$$eval('#view-projects .pj-table thead th', (n) => n.map((x) => x.textContent));
      ok(W + 'detail: desktop table columns', cols.join('|') === 'Task|Responsible|Start|Deadline|Progress|Status|Priority|Attachments|Email|Edit', cols.join('|'));
      ok(W + 'detail: 5 task rows', (await page.$$('#view-projects .pj-table tbody tr')).length === 5);
    } else {
      ok(W + 'detail: mobile task cards', (await page.$$('#view-projects .pj-task-card')).length === 5);
    }
    ok(W + 'detail: overdue labelled with text', /Overdue/.test(await page.$eval('#view-projects [role=tabpanel]', (n) => n.textContent)));
    ok(W + 'detail: no horizontal overflow', (await overflow()) <= 0, 'overflow ' + (await overflow()));
    await page.screenshot({ path: path.join(OUT, 'detail-' + width + '.png'), fullPage: true });
    // Gantt
    await page.click('#view-projects .pj-tabs button >> text=Gantt');
    await page.waitForSelector('#view-projects .pj-gantt-controls');
    await page.click('#view-projects .pj-gantt-controls label.radio-pill >> text=Chart');
    await page.waitForSelector('#view-projects .pj-gantt-scroll');
    ok(W + 'gantt: 3 bars (dated, non-milestone)', (await page.$$('#view-projects .pj-g-bar')).length === 3);
    ok(W + 'gantt: 1 milestone diamond', (await page.$$('#view-projects .pj-g-ms')).length === 1);
    ok(W + 'gantt: overdue bar styled + labelled', (await page.$$('#view-projects .pj-g-bar.is-overdue')).length === 1 &&
      /Overdue/.test(await page.$eval('#view-projects .pj-gantt-inner', (n) => n.textContent)));
    ok(W + 'gantt: today line', (await page.$$('#view-projects line.pj-g-today')).length === 1);
    ok(W + 'gantt: 2 dependency arrows', (await page.$$('#view-projects path.pj-g-dep')).length === 2);
    ok(W + 'gantt: unscheduled list', /Ideas backlog/.test(await page.$eval('#view-projects .pj-unscheduled', (n) => n.textContent)));
    ok(W + 'gantt: progress fill inside bars', (await page.$$('#view-projects .pj-g-bar .pj-g-fill')).length === 3);
    const labels = await page.$$eval('#view-projects .pj-g-bar, #view-projects .pj-g-ms', (n) => n.map((x) => x.getAttribute('aria-label') || ''));
    ok(W + 'gantt: bars have aria-labels', labels.every((l) => /percent complete/.test(l)), labels[0]);
    ok(W + 'gantt: responsible person labels', /\[QA\] Farid, \[QA\] Siti/.test(await page.$eval('#view-projects .pj-gantt-inner', (n) => n.textContent)));
    const contained = await page.$eval('#view-projects .pj-gantt-scroll', (n) => ({ sw: n.scrollWidth, cw: n.clientWidth, right: n.getBoundingClientRect().right }));
    ok(W + 'gantt: horizontal scroll contained in the component', contained.right <= width + 1 && (width > 600 || contained.sw > contained.cw), JSON.stringify(contained));
    ok(W + 'gantt: page has no horizontal overflow', (await overflow()) <= 0, 'overflow ' + (await overflow()));
    const sticky = await page.$eval('#view-projects .pj-g-row:not(.pj-g-head) .pj-g-name', (n) => getComputedStyle(n).position);
    ok(W + 'gantt: sticky task-name column', sticky === 'sticky');
    await page.screenshot({ path: path.join(OUT, 'gantt-' + width + '.png'), fullPage: true });
    await page.focus('#view-projects .pj-g-bar');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#pj-task-drawer:not([hidden])', { timeout: 5000 });
    ok(W + 'gantt: keyboard Enter on a bar opens the task editor', true);
    ok(W + 'task editor: contact picker + milestone + dependencies', (await page.$$('#pj-task-drawer .pj-check-list')).length >= 2);
    await page.screenshot({ path: path.join(OUT, 'task-editor-' + width + '.png'), fullPage: false });
    await page.keyboard.press('Escape');
    await page.click('#view-projects .pj-gantt-controls label.radio-pill >> text=List');
    ok(W + 'gantt: list view alternative', (await page.$$('#view-projects .pj-task-card')).length === 4);
    // Email composer
    await page.click('#view-projects .pj-tabs button >> text=Emails');
    await page.waitForSelector('#view-projects .pj-email-row, #view-projects [role=tabpanel] .hint');
    await page.click('#view-projects [role=tabpanel] button >> text=Write email');
    await page.waitForSelector('#pj-email-drawer:not([hidden]) textarea', { timeout: 5000 });
    const to = await page.$eval('#pj-email-drawer input[type=email]', (n) => n.value);
    ok(W + 'email: draft recipients prefilled from assignees', /farid\.qa@example\.org/.test(to) && /siti\.qa@example\.org/.test(to) && !/qa\.user/.test(to), to);
    await page.click('#pj-email-drawer button >> text=Preview');
    await page.waitForSelector('#pj-email-drawer .pj-preview');
    ok(W + 'email: preview shows project name', /\[QA\] Pantry Audit 2027/.test(await page.$eval('#pj-email-drawer .pj-preview', (n) => n.textContent)));
    const before = await page.evaluate(() => window.__QA_WORLD__.sentEmails.length);
    ok(W + 'email: nothing sent before confirmation', before === 0);
    await page.click('#pj-email-drawer button >> text=Send');
    await page.waitForSelector('#confirm-dialog:not([hidden])');
    await page.click('#confirm-yes');
    await page.waitForFunction((n) => window.__QA_WORLD__.sentEmails.length === n + 1, before, { timeout: 5000 });
    ok(W + 'email: sent once after explicit confirm', true);
    await page.waitForSelector('#pj-email-drawer', { state: 'hidden', timeout: 5000 });
    await page.click('#view-projects .pj-tabs button >> text=Tasks');
    await page.click('#view-projects .pj-tabs button >> text=Emails');
    await page.waitForSelector('#view-projects .pj-email-row');
    ok(W + 'email: log shows the sent email', /Sent/.test(await page.$eval('#view-projects .pj-email-row', (n) => n.textContent)));
    // Contacts
    await page.evaluate(() => window.LP.openContactManager());
    await page.waitForSelector('#pj-contacts-drawer:not([hidden]) .doc-row', { timeout: 5000 });
    ok(W + 'contacts: manager lists 3 contacts incl. Me', (await page.$$('#pj-contacts-drawer .doc-row')).length === 3 && /Me/.test(await page.$eval('#pj-contacts-drawer .doc-list', (n) => n.textContent)));
    await page.screenshot({ path: path.join(OUT, 'contacts-' + width + '.png'), fullPage: false });
    await page.keyboard.press('Escape');
    const small = await page.$$eval('#view-projects .pj-actions .btn, #view-projects .pj-tabs button, #view-projects .pj-toolbar .btn', (n) => n.filter((x) => x.offsetParent !== null && x.getBoundingClientRect().height < 44).map((x) => x.textContent.trim() + ':' + Math.round(x.getBoundingClientRect().height)));
    ok(W + 'touch targets ≥44px for main actions', small.length === 0, small.join(', '));
    ok(W + 'no page errors', errors.length === 0, errors.join(' | '));
    await page.close();
  }
  await browser.close();
  results.forEach((r) => console.log((r.pass ? 'PASS ' : 'FAIL ') + r.name + (r.detail && !r.pass ? ' — ' + r.detail : '')));
  const failed = results.filter((r) => !r.pass).length;
  console.log(results.length - failed + '/' + results.length + ' checks passed; screenshots in dist/qa-projects/');
  process.exitCode = failed ? 1 : 0;
}

build();
if (!process.argv.includes('--no-browser')) browse().catch((e) => { console.error(e); process.exitCode = 1; });
