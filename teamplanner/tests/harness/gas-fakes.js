'use strict';
/**
 * In-memory fakes of the Google Apps Script services used by TeamPlanner OS 2027.
 * LOCAL TESTS ONLY — production always calls the real Google APIs.
 *
 * Adapted (copied and renamed, not linked) from the WorkPlanner v2.1 harness
 * (branch claude/lifeplanner-os-2027-g49n2o, tests/harness/gas-fakes.js) and extended for
 * TeamPlanner's shared, multi-user model:
 *  - several signed-in users; `world.currentUser` is the person at the keyboard
 *  - owner-effective execution: `world.effectiveUser` is who the script RUNS AS
 *    (null => USER_ACCESSING, i.e. same as currentUser). Drive/Sheets access and
 *    ownership follow the effective user, exactly like Apps Script.
 *  - per-file Viewer / Editor sharing (Viewer can read a Sheet but not write it)
 *  - Session.getActiveUser() returns '' for callers outside the owner's domain when the
 *    script runs as the owner (documented Apps Script behaviour) — `world.ownerDomain`
 *  - ScriptApp.getOAuthToken() issues per-identity fake tokens; UrlFetchApp routes
 *    Google tokeninfo and the Writer web-app URL to in-memory handlers (Mode B relay)
 *  - ScriptLock / script cache / ContentService
 *  - DriveApp throws like the real runtime under the drive.file scope (WorkPlanner D-013)
 *  - Sheets interpret unescaped "=..." strings as formulas (injection tests)
 */
const crypto = require('crypto');

function createGoogleFakes(opts = {}) {
  const world = {
    currentUser: opts.user || 'owner@example.test',
    effectiveUser: null,          // null => USER_ACCESSING
    ownerDomain: opts.ownerDomain || 'example.test',
    projectClientId: 'fake-client-id.apps.googleusercontent.com',
    scriptProps: {},
    userProps: {},
    files: {},
    spreadsheets: {},
    lockBusy: false,
    calls: { createFolder: 0, createSpreadsheet: 0, uploads: 0, tokeninfo: 0, writer: 0 },
    failNext: {},
    tokens: {},                   // token -> {email, azp, expires_in, email_verified, scope}
    routes: {},                   // url -> function(request) => {code, body}
    fetches: [],
    cache: {},
    scriptCache: {}
  };
  let idCounter = 0;
  const nextId = (p) => `${p}_${(++idCounter).toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  /** The identity the script is running as (owner under "Execute as me"). */
  const actor = () => (world.effectiveUser === null ? world.currentUser : world.effectiveUser);

  /* ---------- Drive ---------- */
  class FakeDriveItem {
    constructor(kind, name, owner, parentId) {
      this.id = nextId(kind === 'folder' ? 'fld' : 'fil');
      this.kind = kind; this.name = name; this.owner = owner; this.parentId = parentId || 'root:' + owner;
      this.trashed = false; this.sharing = 'PRIVATE';
      this.editors = []; this.viewers = [];
      this.mimeType = kind === 'folder' ? 'application/vnd.google-apps.folder' : 'application/vnd.google-apps.spreadsheet';
      world.files[this.id] = this;
    }
  }
  function canRead(item, who) { return item.owner === who || item.editors.includes(who) || item.viewers.includes(who); }
  function canWrite(item, who) { return item.owner === who || item.editors.includes(who); }
  function ensureAccess(item, mode) {
    const who = actor();
    const ok = item && (mode === 'write' ? canWrite(item, who) : canRead(item, who));
    if (!ok) {
      if (item && mode === 'write' && canRead(item, who)) {
        throw new Error('Exception: You do not have permission to access the requested document.');
      }
      throw new Error('Exception: No item with the given ID could be found, or you do not have permission to access it.');
    }
  }
  /** Test helper: share like the owner would in the Drive UI (the app itself never does this). */
  world.share = (id, email, role) => {
    const it = world.files[id];
    if (!it) throw new Error('share: no file ' + id);
    (role === 'editor' ? it.editors : it.viewers).push(email);
  };

  const driveAppDenied = (m) => () => { throw new Error('Specified permissions are not sufficient to call DriveApp.' + m + '. Required permissions: https://www.googleapis.com/auth/drive'); };
  const DriveApp = { createFolder: driveAppDenied('createFolder'), getFolderById: driveAppDenied('getFolderById'), getFileById: driveAppDenied('getFileById') };

  const Drive = {
    Files: {
      create(resource, blob) {
        const parent = resource.parents && resource.parents[0];
        if (parent) ensureAccess(world.files[parent], 'write');
        if (resource.mimeType === 'application/vnd.google-apps.folder') {
          world.calls.createFolder++;
          const f = new FakeDriveItem('folder', resource.name, actor(), parent);
          return { id: f.id, name: f.name, mimeType: f.mimeType };
        }
        if (resource.mimeType === 'application/vnd.google-apps.spreadsheet') {
          if (world.failNext.createSpreadsheet) { delete world.failNext.createSpreadsheet; throw new Error('Service error: Spreadsheets'); }
          world.calls.createSpreadsheet++;
          const ss = new FakeSpreadsheet(resource.name, actor());
          if (parent) ss.item.parentId = parent;
          return { id: ss.id, name: resource.name, mimeType: ss.item.mimeType };
        }
        if (world.failNext.driveUpload) { delete world.failNext.driveUpload; throw new Error('Service error: Drive'); }
        world.calls.uploads++;
        const f = new FakeDriveItem('file', resource.name, actor(), parent);
        f.mimeType = resource.mimeType; f.appProperties = resource.appProperties || {}; f.blob = blob || null;
        f.size = f.blob ? f.blob.bytes.length : 0;
        return { id: f.id, name: f.name, mimeType: f.mimeType };
      },
      get(id) {
        const it = world.files[id]; ensureAccess(it, 'read');
        return { id: it.id, name: it.name, mimeType: it.mimeType, trashed: it.trashed, owners: [{ emailAddress: it.owner }], webViewLink: 'https://drive.google.com/file/d/' + it.id + '/view' };
      },
      list(o) {
        const inParent = /'([^']+)' in parents/.exec((o && o.q) || '');
        const files = Object.values(world.files).filter((f) => !f.trashed && canRead(f, actor()) && (!inParent || f.parentId === inParent[1]));
        return { files: files.map((f) => ({ id: f.id, name: f.name, mimeType: f.mimeType })) };
      }
    },
    Permissions: {
      list(id) {
        const it = world.files[id]; ensureAccess(it, 'read');
        const perms = [{ type: 'user', role: 'owner', emailAddress: it.owner }]
          .concat(it.editors.map((e) => ({ type: 'user', role: 'writer', emailAddress: e })))
          .concat(it.viewers.map((e) => ({ type: 'user', role: 'reader', emailAddress: e })));
        if (it.sharing === 'ANYONE_WITH_LINK') perms.push({ type: 'anyone', role: 'reader' });
        return { permissions: perms };
      }
      // create/update/delete intentionally absent: TeamPlanner never changes sharing.
    }
  };

  /* ---------- Sheets ---------- */
  class FakeSheet {
    constructor(name) { this.name = name; this.cells = []; this.formats = {}; this.frozen = 0; }
    lastRow() {
      for (let r = this.cells.length - 1; r >= 0; r--) {
        if ((this.cells[r] || []).some((v) => v !== '' && v !== undefined && v !== null)) return r + 1;
      }
      return 0;
    }
    lastCol() {
      let max = 0;
      this.cells.forEach((row) => {
        for (let c = (row || []).length - 1; c >= 0; c--) {
          if (row[c] !== '' && row[c] !== undefined && row[c] !== null) { max = Math.max(max, c + 1); break; }
        }
      });
      return max;
    }
    set(r, c, v) {
      while (this.cells.length < r) this.cells.push([]);
      const row = this.cells[r - 1];
      while (row.length < c) row.push('');
      row[c - 1] = storeValue(v);
    }
    get(r, c) {
      const v = (this.cells[r - 1] || [])[c - 1];
      if (v && typeof v === 'object' && v.formula) return '#FORMULA:' + v.formula;
      return v === undefined ? '' : v;
    }
  }
  function storeValue(v) {
    if (typeof v === 'string') {
      if (v.startsWith("'")) return v.slice(1);       // apostrophe = text marker (not stored)
      if (v.startsWith('=')) return { formula: v };    // Sheets would evaluate this
    }
    return v;
  }
  function wrapSheet(sheet, ss) {
    const op = () => { world.calls.sheetOps = (world.calls.sheetOps || 0) + 1; };
    const api = {
      getName: () => sheet.name,
      getLastRow: () => { op(); return sheet.lastRow(); },
      getLastColumn: () => { op(); return sheet.lastCol(); },
      setFrozenRows: (n) => { ensureAccess(ss.item, 'write'); sheet.frozen = n; },
      getMaxRows: () => Math.max(1000, sheet.cells.length),
      appendRow(values) { ensureAccess(ss.item, 'write'); op(); const r = sheet.lastRow() + 1; values.forEach((v, c) => sheet.set(r, c + 1, v)); return api; },
      getDataRange() { return api.getRange(1, 1, Math.max(sheet.lastRow(), 1), Math.max(sheet.lastCol(), 1)); },
      getRange(row, col, numRows = 1, numCols = 1) {
        if (row < 1 || col < 1 || numRows < 1 || numCols < 1) throw new Error('Range out of bounds');
        return {
          getValues() {
            ensureAccess(ss.item, 'read'); op();
            const out = [];
            for (let r = 0; r < numRows; r++) {
              const line = [];
              for (let c = 0; c < numCols; c++) line.push(sheet.get(row + r, col + c));
              out.push(line);
            }
            return out;
          },
          setValues(values) {
            ensureAccess(ss.item, 'write'); op();
            if (values.length !== numRows || values.some((l) => l.length !== numCols)) {
              throw new Error('The number of rows or columns in the data does not match the range.');
            }
            values.forEach((line, r) => line.forEach((v, c) => sheet.set(row + r, col + c, v)));
            return this;
          },
          setNumberFormat(fmt) { ensureAccess(ss.item, 'write'); for (let c = 0; c < numCols; c++) sheet.formats[col + c] = fmt; return this; },
          setDataValidation(rule) { ensureAccess(ss.item, 'write'); sheet.validation = sheet.validation || {}; for (let c = 0; c < numCols; c++) sheet.validation[col + c] = rule; return this; }
        };
      }
    };
    return api;
  }
  class FakeSpreadsheet {
    constructor(name, owner) {
      this.item = new FakeDriveItem('file', name, owner);
      this.id = this.item.id;
      this.sheets = [new FakeSheet('Sheet1')];
      this.tz = 'America/Los_Angeles';
      world.spreadsheets[this.id] = this;
    }
  }
  function wrapSpreadsheet(ss) {
    return {
      getId: () => ss.id,
      getName: () => ss.item.name,
      setSpreadsheetTimeZone: (tz) => { ensureAccess(ss.item, 'write'); ss.tz = tz; },
      getSpreadsheetTimeZone: () => ss.tz,
      getSheetByName: (n) => { const s = ss.sheets.find((x) => x.name === n); return s ? wrapSheet(s, ss) : null; },
      getSheets: () => ss.sheets.map((s) => wrapSheet(s, ss)),
      insertSheet: (n) => {
        ensureAccess(ss.item, 'write');
        if (ss.sheets.some((x) => x.name === n)) throw new Error('A sheet with the name "' + n + '" already exists.');
        const s = new FakeSheet(n); ss.sheets.push(s); return wrapSheet(s, ss);
      }
    };
  }
  const SpreadsheetApp = {
    newDataValidation() {
      const rule = { list: null, allowInvalid: true, help: '' };
      const b = {
        requireValueInList(list, dropdown) { rule.list = list.slice(); rule.dropdown = !!dropdown; return b; },
        setAllowInvalid(v) { rule.allowInvalid = !!v; return b; },
        setHelpText(t) { rule.help = t; return b; },
        build() { return Object.assign({}, rule); }
      };
      return b;
    },
    create(name) {
      world.calls.createSpreadsheet++;
      return wrapSpreadsheet(new FakeSpreadsheet(name, actor()));
    },
    openById(id) {
      const ss = world.spreadsheets[id];
      if (!ss) throw new Error('Unexpected error while getting the method or property openById');
      ensureAccess(ss.item, 'read');
      return wrapSpreadsheet(ss);
    }
  };

  /* ---------- Properties / Cache ---------- */
  function propStore(getObj) {
    return {
      getProperty: (k) => (Object.prototype.hasOwnProperty.call(getObj(), k) ? getObj()[k] : null),
      setProperty(k, v) { getObj()[k] = String(v); return this; },
      deleteProperty(k) { delete getObj()[k]; return this; },
      getProperties: () => Object.assign({}, getObj())
    };
  }
  const PropertiesService = {
    getScriptProperties: () => propStore(() => world.scriptProps),
    getUserProperties: () => propStore(() => {
      const u = actor();
      if (!world.userProps[u]) world.userProps[u] = {};
      return world.userProps[u];
    })
  };
  function cacheOver(store, prefix) {
    return {
      get: (k) => (store[prefix + k] === undefined ? null : store[prefix + k]),
      put: (k, v) => { store[prefix + k] = String(v); },
      remove: (k) => { delete store[prefix + k]; }
    };
  }
  const CacheService = {
    getScriptCache: () => cacheOver(world.scriptCache, ''),
    getUserCache: () => cacheOver(world.cache, actor() + '|')
  };

  /* ---------- Session / Lock / Utilities ---------- */
  const domainOf = (e) => String(e || '').split('@')[1] || '';
  const Session = {
    getActiveUser: () => ({
      getEmail: () => {
        const me = world.currentUser || '';
        // Under "Execute as me", Google hides the visitor's email unless they share the owner's Workspace domain.
        if (world.effectiveUser !== null && me && me !== world.effectiveUser && domainOf(me) !== world.ownerDomain) return '';
        return me;
      }
    }),
    getEffectiveUser: () => ({ getEmail: () => actor() || '' }),
    getScriptTimeZone: () => 'Asia/Kuala_Lumpur'
  };
  const lockApi = () => ({
    tryLock: () => !world.lockBusy,
    waitLock: () => { if (world.lockBusy) throw new Error('Lock timeout'); },
    hasLock: () => !world.lockBusy,
    releaseLock: () => {}
  });
  const LockService = { getScriptLock: lockApi, getUserLock: lockApi };
  function formatDate(date, tz, fmt) {
    const parts = {};
    new Intl.DateTimeFormat('en-CA', {
      timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
    }).formatToParts(date).forEach((p) => { parts[p.type] = p.value; });
    return fmt.replace('yyyy', parts.year).replace('MM', parts.month).replace('dd', parts.day)
      .replace('HH', parts.hour).replace('mm', parts.minute).replace('ss', parts.second);
  }
  const Utilities = {
    getUuid: () => crypto.randomUUID(),
    newBlob: (bytes, mime, name) => ({ bytes: typeof bytes === 'string' ? Array.from(Buffer.from(bytes, 'utf8')) : bytes, mime, name, getBytes() { return this.bytes; } }),
    formatDate,
    sleep: () => {}
  };

  /* ---------- HtmlService / ContentService ---------- */
  const HtmlService = {
    XFrameOptionsMode: { DEFAULT: 'DEFAULT', ALLOWALL: 'ALLOWALL' },
    createTemplateFromFile(name) {
      const t = { _file: name, evaluate() {
        const out = { _file: name, _template: t, title: null, meta: {},
          setTitle(x) { out.title = x; return out; },
          addMetaTag(k, v) { out.meta[k] = v; return out; },
          setXFrameOptionsMode() { throw new Error('XFrame mode must not be changed'); } };
        return out;
      } };
      return t;
    },
    createHtmlOutputFromFile: (name) => ({ getContent: () => '<!--' + name + '-->' })
  };
  const ContentService = {
    MimeType: { JSON: 'application/json', TEXT: 'text/plain' },
    createTextOutput(text) {
      const out = { text: String(text), mime: 'text/plain', setMimeType(m) { out.mime = m; return out; }, getContent: () => out.text };
      return out;
    }
  };

  /* ---------- OAuth tokens, tokeninfo and web-app routing (Mode B relay) ---------- */
  /** Test helper: mint a token as Google would for `email` signed in to THIS project. */
  world.issueToken = (email, overrides) => {
    const token = 'fake-token-' + crypto.randomBytes(8).toString('hex');
    world.tokens[token] = Object.assign({
      email, azp: world.projectClientId, aud: world.projectClientId, expires_in: '3500', email_verified: 'true',
      scope: 'https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/spreadsheets'
    }, overrides || {});
    return token;
  };
  const issued = {};
  const ScriptApp = {
    getOAuthToken: () => {
      const who = actor();
      if (!issued[who] || !world.tokens[issued[who]]) issued[who] = world.issueToken(who);
      return issued[who];
    }
  };
  function response(code, body) {
    return { getResponseCode: () => code, getContentText: () => (typeof body === 'string' ? body : JSON.stringify(body)) };
  }
  const UrlFetchApp = {
    fetch(url, o) {
      o = o || {};
      world.fetches.push({ url, method: o.method || 'get', headers: o.headers || {} });
      if (world.failNext.fetch) { delete world.failNext.fetch; throw new Error('Address unavailable: ' + url); }
      const ti = /^https:\/\/oauth2\.googleapis\.com\/tokeninfo\?access_token=(.*)$/.exec(url);
      if (ti) {
        world.calls.tokeninfo++;
        const info = world.tokens[decodeURIComponent(ti[1])];
        if (!info || Number(info.expires_in) <= 0) return response(400, { error: 'invalid_token', error_description: 'Invalid Value' });
        return response(200, info);
      }
      if (world.routes[url]) {
        world.calls.writer++;
        const auth = (o.headers && (o.headers.Authorization || o.headers.authorization)) || '';
        const r = world.routes[url]({ payload: o.payload, authorization: auth });
        return response(r.code, r.body);
      }
      return response(404, 'not routed in fakes: ' + url);
    }
  };

  const consoleSink = { errors: [], logs: [], error: (...m) => consoleSink.errors.push(m.join(' ')), log: (...m) => consoleSink.logs.push(m.join(' ')), warn() {}, info() {} };

  return {
    world,
    globals: { CacheService, UrlFetchApp, ScriptApp, Drive, DriveApp, SpreadsheetApp, PropertiesService, Session, LockService, Utilities, HtmlService, ContentService, console: consoleSink }
  };
}

module.exports = { createGoogleFakes };
