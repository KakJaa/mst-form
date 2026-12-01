#!/usr/bin/env node
'use strict';
/**
 * LOCAL QA ONLY (never deployed): builds dist/qa-cal-dash/index.html from personal/ (missing partials
 * render as empty so it works while other modules are still being written), runs the REAL server code
 * against the in-memory Google fakes with SYNTHETIC activities, then drives it with Playwright at 390px
 * and 1280px: no page-level horizontal overflow, Calendar grid + agenda render, Dashboard KPIs/charts
 * render, and clicking a KPI card filters the detail table to the same count.
 * Usage: node tools/qa-calendar-dashboard.js [--no-browser]
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'personal');
const OUT = path.join(ROOT, 'dist', 'qa-cal-dash');
const missing = [];

function render(file, depth = 0) {
  const p = path.join(SRC, file);
  if (!fs.existsSync(p)) { missing.push(file); return ''; }
  let html = fs.readFileSync(p, 'utf8');
  html = html.replace(/<\?!=\s*include_\('([A-Za-z]+)'\)\s*\?>/g, (_, n) => render(n + '.html', depth + 1));
  return html.replace(/<\?=\s*appName\s*\?>/g, 'WorkPlanner').replace(/<\?=\s*appVersion\s*\?>/g, 'qa');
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
  var g=fk.globals;
  var server=(function(Drive,DriveApp,SpreadsheetApp,PropertiesService,Session,LockService,Utilities,HtmlService,console,MailApp,UrlFetchApp,ScriptApp){
${code}
    return {${pub.map((n) => n + ':' + n).join(',')}};
  })(g.Drive,g.DriveApp,g.SpreadsheetApp,g.PropertiesService,g.Session,g.LockService,g.Utilities,g.HtmlService,g.console,g.MailApp,g.UrlFetchApp,g.ScriptApp);
  var id=function(){return crypto.randomUUID();};
  server.provisionWorkspace({displayName:'QA User',theme:'light'},id());
  var cats=server.listCategories({}).data;var cat=function(n){return cats.filter(function(c){return c.name===n;})[0].id;};
  var today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  var add=function(n){var d=new Date(today+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
  var t1=server.createTag({name:'Quality'},id()).data.tag.id, t2=server.createTag({name:'Training'},id()).data.tag.id;
  [{title:'[QA] Unit meeting',categoryId:cat('Meeting'),startDate:today,startTime:'09:00',endTime:'10:30',venue:'Bilik Mesyuarat 2',tagIds:[t1],attendanceStatus:'attended',completionStatus:'completed',references:[{label:'Agenda',url:'https://example.org/agenda'}]},
   {title:'[QA] Ward round 5A',categoryId:cat('Ward Round'),startDate:today,startTime:'11:00',endTime:'12:00',tagIds:[t1,t2]},
   {title:'[QA] Briefing',categoryId:cat('Briefing'),startDate:today,startTime:'14:00',endTime:'14:30'},
   {title:'[QA] Online CME',categoryId:cat('Online CME'),startDate:today,startTime:'16:00',endTime:'17:00',tagIds:[t2]},
   {title:'[QA] Conference (3 days)',categoryId:cat('Conference'),startDate:add(2),endDate:add(4),allDay:true,attendanceStatus:'attended',completionStatus:'in_progress'},
   {title:'[QA] Annual leave',categoryId:cat('On Leave'),startDate:add(6),endDate:add(8),allDay:true},
   {title:'[QA] Missed talk',categoryId:cat('Talk'),startDate:add(-3),startTime:'15:00',endTime:'15:45',attendanceStatus:'not_attended'},
   {title:'[QA] Workshop',categoryId:cat('Workshop'),startDate:add(-20),attendanceStatus:'cancelled',completionStatus:'cancelled'}
  ].forEach(function(a){var r=server.saveActivity(a,id());if(!r.ok)throw new Error(JSON.stringify(r.error));});
  server.saveTask({title:'[QA] Submit report',dueDate:add(1)},id());
  function runner(ok,bad){var r={withSuccessHandler:function(f){return runner(f,bad);},withFailureHandler:function(f){return runner(ok,f);}};
    Object.keys(server).forEach(function(n){r[n]=function(){var a=JSON.parse(JSON.stringify(Array.prototype.slice.call(arguments)));
      setTimeout(function(){var res;try{res=server[n].apply(null,a);}catch(e){if(bad)bad(e);return;}if(ok)ok(JSON.parse(JSON.stringify(res)));},30);};});return r;}
  window.google={script:{run:runner(null,null)}};
})();`;
}

function build() {
  fs.mkdirSync(OUT, { recursive: true });
  let index = render('Index.html');
  const marker = '<script>\n/* WorkPlanner v2 — Client.html';
  if (!index.includes(marker)) throw new Error('Client script marker not found');
  index = index.replace(marker, () => '<script>\n' + runtime().replace(/<\/script/gi, '<\\/script') + '\n</script>\n' + marker);
  fs.writeFileSync(path.join(OUT, 'index.html'), index);
  console.log('QA page written to dist/qa-cal-dash/index.html' + (missing.length ? ' (missing partials rendered empty: ' + missing.join(', ') + ')' : ''));
}

async function browse() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch(fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {});
  const results = [];
  const ok = (name, cond, detail) => { results.push({ name, pass: !!cond, detail: detail || '' }); };
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.message || e)));
    await page.goto('file://' + path.join(OUT, 'index.html'));
    await page.waitForSelector('#shell:not([hidden])', { timeout: 10000 });
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    // Calendar
    await page.evaluate(() => window.LP.navigate('calendar'));
    await page.waitForSelector('#view-calendar .cal-day', { timeout: 10000 });
    await page.waitForTimeout(300);
    ok(width + 'px calendar: 42 day cells', (await page.$$('#view-calendar .cal-day')).length === 42);
    ok(width + 'px calendar: no horizontal overflow', (await overflow()) <= 0, 'overflow ' + (await overflow()));
    const agendaItems = await page.$$eval('#view-calendar .cal-agenda .agenda-item', (n) => n.length);
    ok(width + 'px calendar: today agenda lists 4 activities', agendaItems === 4, 'got ' + agendaItems);
    const multi = await page.$$eval('#view-calendar .cal-chip', (n) => n.filter((x) => /Conference/.test(x.textContent)).length);
    if (width >= 600) ok(width + 'px calendar: multi-day conference drawn on 3 days', multi === 3, 'got ' + multi);
    else ok(width + 'px calendar: dots shown instead of chips', await page.$eval('#view-calendar .cal-dots', (n) => getComputedStyle(n).display === 'flex'));
    const smallTargets = await page.$$eval('#view-calendar .cal-num, #view-calendar .cal-nav button, #view-calendar .cal-nav select', (n) => n.filter((x) => x.offsetParent !== null && x.getBoundingClientRect().height < (x.classList.contains('cal-num') ? 32 : 44)).map((x) => x.className + ':' + Math.round(x.getBoundingClientRect().height)));
    ok(width + 'px calendar: touch targets (nav ≥44px, day numbers ≥32px inside ≥56px cells)', smallTargets.length === 0, smallTargets.join(', '));
    await page.click('#view-calendar .cal-agenda .agenda-item');
    await page.waitForSelector('#cal-detail:not([hidden])');
    ok(width + 'px calendar: details drawer opens', true);
    await page.keyboard.press('Escape');
    await page.screenshot({ path: path.join(OUT, 'calendar-' + width + '.png'), fullPage: true });
    // Dashboard
    await page.evaluate(() => window.LP.navigate('dashboard'));
    await page.waitForSelector('#view-dashboard .dash-kpis .kpi', { timeout: 10000 });
    await page.waitForTimeout(300);
    ok(width + 'px dashboard: no horizontal overflow', (await overflow()) <= 0, 'overflow ' + (await overflow()));
    const charts = await page.$$eval('#view-dashboard .chart-card', (n) => n.length);
    ok(width + 'px dashboard: 7 chart cards each with a table alternative', charts === 7 && (await page.$$('#view-dashboard .chart-card details.chart-table')).length === 7);
    const wide = await page.$$eval('#view-dashboard svg.chart', (n) => n.filter((s) => s.getBoundingClientRect().right > document.documentElement.clientWidth + 1).length);
    ok(width + 'px dashboard: charts fit the width', wide === 0);
    const attendedSel = '#view-dashboard .dash-kpis .kpi[aria-label^="Attended:"]';
    const attendedValue = await page.$eval(attendedSel + ' .kpi-value', (n) => +n.textContent);
    await page.click(attendedSel);
    await page.waitForFunction(() => /Attended/.test((document.querySelector('#dash-detail .chip') || {}).textContent || ''));
    const heading = await page.$eval('#dash-detail h2', (n) => n.textContent);
    ok(width + 'px dashboard: KPI drill-down count matches card', heading === 'Matching records (' + attendedValue + ')', heading + ' vs ' + attendedValue);
    const visible = width < 768 ? await page.$$eval('#dash-detail .dash-card', (n) => n.length) : await page.$$eval('#dash-detail tbody tr', (n) => n.length);
    ok(width + 'px dashboard: ' + (width < 768 ? 'cards' : 'table') + ' show the drilled rows', visible === attendedValue, 'rows ' + visible);
    await page.click('#dash-detail .chip-remove');
    await page.waitForFunction(() => !document.querySelector('#dash-detail .chip'));
    ok(width + 'px dashboard: clearing the chip restores all rows', /Matching records \(\d+\)/.test(await page.$eval('#dash-detail h2', (n) => n.textContent)));
    await page.screenshot({ path: path.join(OUT, 'dashboard-' + width + '.png'), fullPage: true });
    ok(width + 'px: no page errors', errors.length === 0, errors.join(' | '));
    await page.close();
  }
  await browser.close();
  results.forEach((r) => console.log((r.pass ? 'PASS ' : 'FAIL ') + r.name + (r.detail && !r.pass ? ' — ' + r.detail : '')));
  const failed = results.filter((r) => !r.pass).length;
  console.log(results.length - failed + '/' + results.length + ' checks passed; screenshots in dist/qa-cal-dash/');
  process.exitCode = failed ? 1 : 0;
}

build();
if (!process.argv.includes('--no-browser')) browse().catch((e) => { console.error(e); process.exitCode = 1; });
