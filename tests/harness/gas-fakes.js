'use strict';
/**
 * In-memory fakes of the Google Apps Script services used by WorkPlanner.
 * LOCAL TESTS ONLY — production always calls the real Google APIs.
 * The fakes model the behaviours our code relies on, including:
 *  - per-account User Properties and per-account Drive visibility (isolation)
 *  - Sheets interpreting unescaped "=..." strings as formulas (injection tests)
 *  - a leading apostrophe being stored as a text marker, not content
 */
const crypto = require('crypto');

function createGoogleFakes(opts = {}) {
  const world = {
    currentUser: opts.user || 'alice@example.com',
    effectiveUser: null, // null => same as current user (USER_ACCESSING)
    scriptProps: {},
    userProps: {},       // email -> {key: value}
    files: {},           // id -> FakeDriveItem
    spreadsheets: {},    // id -> FakeSpreadsheet
    lockBusy: false,
    calls: { createFolder: 0, createSpreadsheet: 0 },
    failNext: {}         // e.g. {createSpreadsheet: true}
  };
  let idCounter = 0;
  const nextId = (p) => `${p}_${(++idCounter).toString(36)}_${crypto.randomBytes(3).toString('hex')}`;

  /* ---------- Drive ---------- */
  class FakeDriveItem {
    constructor(kind, name, owner, parentId) {
      this.id = nextId(kind === 'folder' ? 'fld' : 'fil');
      this.kind = kind; this.name = name; this.owner = owner; this.parentId = parentId || 'root:' + owner;
      this.trashed = false; this.sharing = 'PRIVATE'; this.sharedWith = [];
      this.mimeType = kind === 'folder' ? 'application/vnd.google-apps.folder' : 'application/vnd.google-apps.spreadsheet';
      world.files[this.id] = this;
    }
  }
  function ensureAccess(item) {
    if (!item || (item.owner !== world.currentUser && !item.sharedWith.includes(world.currentUser))) {
      throw new Error('Exception: No item with the given ID could be found, or you do not have permission to access it.');
    }
  }
  function wrapItem(item) {
    const api = {
      getId: () => item.id,
      getName: () => item.name,
      isTrashed: () => item.trashed,
      getOwner: () => ({ getEmail: () => item.owner }),
      getSharingAccess: () => item.sharing,
      moveTo: (folder) => { item.parentId = folder.getId(); return api; },
      createFolder: (name) => {
        if (item.kind !== 'folder') throw new Error('Not a folder');
        world.calls.createFolder++;
        return wrapItem(new FakeDriveItem('folder', name, world.currentUser, item.id));
      }
    };
    return api;
  }
  // Real runtime (verified 29 Nov 2026): DriveApp calls fail under the drive.file scope.
  const driveAppDenied = (m) => () => { throw new Error('Specified permissions are not sufficient to call DriveApp.' + m + '. Required permissions: https://www.googleapis.com/auth/drive'); };
  const DriveAppReal = {
    Access: { PRIVATE: 'PRIVATE', ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' },
    createFolder(name) {
      world.calls.createFolder++;
      return wrapItem(new FakeDriveItem('folder', name, world.currentUser));
    },
    getFolderById(id) {
      const it = world.files[id]; ensureAccess(it);
      if (it.kind !== 'folder') throw new Error('Not a folder');
      return wrapItem(it);
    },
    getFileById(id) {
      const it = world.files[id]; ensureAccess(it);
      return wrapItem(it);
    }
  };

  const DriveApp = { Access: DriveAppReal.Access, createFolder: driveAppDenied('createFolder'), getFolderById: driveAppDenied('getFolderById'), getFileById: driveAppDenied('getFileById') };

  /* ---------- Drive API v3 advanced service (works with drive.file) ---------- */
  const Drive = {
    Files: {
      create(resource) {
        const parent = resource.parents && resource.parents[0];
        if (parent) ensureAccess(world.files[parent]);
        if (resource.mimeType === 'application/vnd.google-apps.folder') {
          world.calls.createFolder++;
          const f = new FakeDriveItem('folder', resource.name, world.currentUser, parent);
          return { id: f.id, name: f.name, mimeType: f.mimeType };
        }
        if (resource.mimeType === 'application/vnd.google-apps.spreadsheet') {
          if (world.failNext.createSpreadsheet) { delete world.failNext.createSpreadsheet; throw new Error('Service error: Spreadsheets'); }
          world.calls.createSpreadsheet++;
          const ss = new FakeSpreadsheet(resource.name, world.currentUser);
          if (parent) ss.item.parentId = parent;
          return { id: ss.id, name: resource.name, mimeType: ss.item.mimeType };
        }
        if (world.failNext.driveUpload) { delete world.failNext.driveUpload; throw new Error('Service error: Drive'); }
        world.calls.uploads = (world.calls.uploads || 0) + 1;
        const f = new FakeDriveItem('file', resource.name, world.currentUser, parent);
        f.mimeType = resource.mimeType; f.appProperties = resource.appProperties || {}; f.blob = arguments[1] || null;
        f.size = f.blob ? f.blob.bytes.length : 0;
        return { id: f.id, name: f.name, mimeType: f.mimeType };
      },
      copy(resource, fileId) {
        const src = world.spreadsheets[fileId];
        if (!src) throw new Error('File not found');
        ensureAccess(src.item);
        const ss = new FakeSpreadsheet(resource.name, world.currentUser);
        ss.sheets = JSON.parse(JSON.stringify(src.sheets)).map((sh) => Object.assign(new FakeSheet(sh.name), sh));
        if (resource.parents) ss.item.parentId = resource.parents[0];
        ss.item.createdTime = new Date().toISOString();
        return { id: ss.id, name: resource.name };
      },
      list(opts) {
        const inParent = /'([^']+)' in parents/.exec((opts && opts.q) || '');
        if (inParent) {
          const files = Object.values(world.files).filter((f) => f.parentId === inParent[1] && !f.trashed && f.owner === world.currentUser);
          return { files: files.map((f) => ({ id: f.id, name: f.name, createdTime: f.createdTime || '', webViewLink: 'https://docs.google.com/spreadsheets/d/' + f.id })) };
        }
        const m = /key='([^']+)' and value='([^']+)'/.exec((opts && opts.q) || '');
        const files = Object.values(world.files).filter((f) => (f.owner === world.currentUser) && !f.trashed &&
          m && f.appProperties && f.appProperties[m[1]] === m[2]);
        return { files: files.map((f) => ({ id: f.id, size: String(f.size || 0) })) };
      },
      get(id, opts) {
        world.calls.driveGet = (world.calls.driveGet || 0) + 1;
        const it = world.files[id]; ensureAccess(it);
        return { id: it.id, mimeType: it.mimeType, trashed: it.trashed, owners: [{ emailAddress: it.owner }], webViewLink: 'https://drive.google.com/file/d/' + it.id + '/view' };
      }
    },
    Permissions: {
      list(id) {
        const it = world.files[id]; ensureAccess(it);
        const perms = [{ type: 'user', role: 'owner' }];
        if (it.sharing === 'ANYONE_WITH_LINK') perms.push({ type: 'anyone', role: 'reader' });
        if (it.sharing === 'DOMAIN_WITH_LINK') perms.push({ type: 'domain', role: 'reader' });
        return { permissions: perms };
      }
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
      const row = this.cells[r - 1] || [];
      const v = row[c - 1];
      if (v && typeof v === 'object' && v.formula) return '#FORMULA:' + v.formula;
      return v === undefined ? '' : v;
    }
  }
  function storeValue(v) {
    if (typeof v === 'string') {
      if (v.startsWith("'")) return v.slice(1);   // apostrophe = text marker (not stored)
      if (v.startsWith('=')) return { formula: v };  // Sheets would evaluate this
    }
    return v;
  }
  function wrapSheet(sheet) {
    const api = {
      getName: () => sheet.name,
      getLastRow: () => { world.calls.sheetOps = (world.calls.sheetOps || 0) + 1; return sheet.lastRow(); },
      getLastColumn: () => { world.calls.sheetOps = (world.calls.sheetOps || 0) + 1; return sheet.lastCol(); },
      getMaxRows: () => Math.max(1000, sheet.cells.length),
      deleteRow: (r) => { if (r < 2) throw new Error('Refusing to delete header row in fake'); sheet.cells.splice(r - 1, 1); },
      setFrozenRows: (n) => { sheet.frozen = n; },
      getDataRange() { return api.getRange(1, 1, Math.max(sheet.lastRow(), 1), Math.max(sheet.lastCol(), 1)); },
      getRange(row, col, numRows = 1, numCols = 1) {
        if (row < 1 || col < 1 || numRows < 1 || numCols < 1) throw new Error('Range out of bounds');
        return {
          getValues() {
            world.calls.sheetOps = (world.calls.sheetOps || 0) + 1;
            const out = [];
            for (let r = 0; r < numRows; r++) {
              const line = [];
              for (let c = 0; c < numCols; c++) line.push(sheet.get(row + r, col + c));
              out.push(line);
            }
            return out;
          },
          getFormulas() {
            world.calls.sheetOps = (world.calls.sheetOps || 0) + 1;
            const out = [];
            for (let r = 0; r < numRows; r++) {
              const line = [];
              for (let c = 0; c < numCols; c++) {
                const raw = (sheet.cells[row + r - 1] || [])[col + c - 1];
                line.push(raw && typeof raw === 'object' && raw.formula ? raw.formula : '');
              }
              out.push(line);
            }
            return out;
          },
          setValues(values) {
            world.calls.sheetOps = (world.calls.sheetOps || 0) + 1;
            if (values.length !== numRows || values.some((l) => l.length !== numCols)) {
              throw new Error('The number of rows or columns in the data does not match the range.');
            }
            values.forEach((line, r) => line.forEach((v, c) => sheet.set(row + r, col + c, v)));
            return this;
          },
          setValue(v) { world.calls.sheetOps = (world.calls.sheetOps || 0) + 1; sheet.set(row, col, v); return this; },
          setNumberFormat(fmt) { for (let c = 0; c < numCols; c++) sheet.formats[col + c] = fmt; return this; }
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
      setSpreadsheetTimeZone: (tz) => { ss.tz = tz; },
      getSpreadsheetTimeZone: () => ss.tz,
      getSheetByName: (n) => { const s = ss.sheets.find((x) => x.name === n); return s ? wrapSheet(s) : null; },
      getSheets: () => ss.sheets.map(wrapSheet),
      insertSheet: (n) => {
        if (ss.sheets.some((x) => x.name === n)) throw new Error('A sheet with the name "' + n + '" already exists.');
        const s = new FakeSheet(n); ss.sheets.push(s); return wrapSheet(s);
      },
      deleteSheet: (w) => { ss.sheets = ss.sheets.filter((x) => x.name !== w.getName()); }
    };
  }
  const SpreadsheetApp = {
    create(name) {
      if (world.failNext.createSpreadsheet) { delete world.failNext.createSpreadsheet; throw new Error('Service error: Spreadsheets'); }
      world.calls.createSpreadsheet++;
      return wrapSpreadsheet(new FakeSpreadsheet(name, world.currentUser));
    },
    openById(id) {
      const ss = world.spreadsheets[id];
      if (!ss) throw new Error('Unexpected error while getting the method or property openById');
      ensureAccess(ss.item);
      return wrapSpreadsheet(ss);
    }
  };

  /* ---------- Properties ---------- */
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
      if (!world.userProps[world.currentUser]) world.userProps[world.currentUser] = {};
      return world.userProps[world.currentUser];
    })
  };

  /* ---------- Session / Lock / Utilities ---------- */
  const Session = {
    getActiveUser: () => ({ getEmail: () => world.currentUser || '' }),
    getEffectiveUser: () => ({ getEmail: () => (world.effectiveUser === null ? world.currentUser || '' : world.effectiveUser) }),
    getScriptTimeZone: () => 'Asia/Kuala_Lumpur'
  };
  const LockService = {
    getUserLock: () => ({
      tryLock: () => !world.lockBusy,
      waitLock: () => { if (world.lockBusy) throw new Error('Lock timeout'); },
      releaseLock: () => {}
    })
  };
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
    base64Decode: (b64) => {
      if (typeof Buffer !== 'undefined') return Array.from(Buffer.from(b64, 'base64')).map((b) => (b > 127 ? b - 256 : b));
      const bin = atob(b64); const out = new Array(bin.length);
      for (let i = 0; i < bin.length; i++) { const c = bin.charCodeAt(i); out[i] = c > 127 ? c - 256 : c; }
      return out;
    },
    newBlob: (bytes, mime, name) => ({ bytes, mime, name, getBytes: () => bytes }),
    formatDate,
    DigestAlgorithm: { SHA_256: 'sha256' },
    Charset: { UTF_8: 'utf8' },
    computeDigest: (alg, value) => Array.from(crypto.createHash(alg).update(String(value), 'utf8').digest()).map((b) => (b > 127 ? b - 256 : b))
  };

  /* ---------- HtmlService (enough for doGet/include_ tests) ---------- */
  const HtmlService = {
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

  /* ---------- MailApp / UrlFetchApp / ScriptApp (local tests never send or fetch anything real) ---------- */
  world.sentEmails = [];
  world.fetches = [];
  const MailApp = {
    sendEmail(msg) {
      if (world.failNext.sendEmail) { delete world.failNext.sendEmail; throw new Error('Service invoked too many times: email'); }
      world.sentEmails.push(JSON.parse(JSON.stringify(Object.assign({}, msg, { attachments: (msg.attachments || []).map((b) => ({ name: b.name, mime: b.mime, size: (b.bytes || []).length })) }))));
    },
    getRemainingDailyQuota: () => 100 - world.sentEmails.length
  };
  const UrlFetchApp = {
    fetch(url, opts) {
      world.fetches.push({ url, headers: (opts && opts.headers) || {} });
      if (world.failNext.fetch) { delete world.failNext.fetch; return { getResponseCode: () => 500, getContentText: () => 'error', getBlob: () => null }; }
      const m = /\/files\/([^/?]+)\?alt=media/.exec(url);
      let bytes = [80, 75, 3, 4].concat('fake-xlsx-content'.split('').map((c) => c.charCodeAt(0)));
      let name = 'export.xlsx';
      if (m && world.files[m[1]]) { const f = world.files[m[1]]; bytes = f.blob ? f.blob.bytes : []; name = f.name; }
      return { getResponseCode: () => 200, getContentText: () => 'ok', getBlob: () => ({ bytes, name, mime: 'application/octet-stream', getBytes: () => bytes, setName(n) { this.name = n; return this; }, getName() { return this.name; } }) };
    }
  };
  const ScriptApp = { getOAuthToken: () => 'fake-oauth-token-for-tests' };
  /* CacheService user cache: per user; tests can expire everything with world.cache = {} */
  world.cache = {};
  const CacheService = {
    getUserCache() {
      const u = world.currentUser;
      return {
        get: (k) => (world.cache[u + '|' + k] === undefined ? null : world.cache[u + '|' + k]),
        put: (k, v) => { world.cache[u + '|' + k] = String(v); },
        remove: (k) => { delete world.cache[u + '|' + k]; }
      };
    }
  };

  const consoleSink = { errors: [], error: (m) => consoleSink.errors.push(String(m)), log() {}, warn() {} };

  return {
    world,
    globals: { CacheService, MailApp, UrlFetchApp, ScriptApp, Drive, DriveApp, SpreadsheetApp, PropertiesService, Session, LockService, Utilities, HtmlService, console: consoleSink }
  };
}

module.exports = { createGoogleFakes };
