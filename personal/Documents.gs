/**
 * WorkPlanner — Documents.gs (Sprint 4)
 * Private Drive attachments + web links + receipt metadata.
 *  - One file per call (base64 from the browser; see DECISIONS D-014).
 *  - Validated by extension, MIME and file signature ("magic bytes"); size cap.
 *  - Files are created by this app in the user's own Documents/YYYY-MM folder
 *    (drive.file scope: the app sees only files it created). Never shared.
 *  - Idempotent: upload_request_id + Drive appProperties marker reconcile retries.
 *  - DocumentLinks join documents to tasks/goals (unique active pair); unlink
 *    removes only the association; archive hides; nothing is hard-deleted.
 *  - Receipt amounts in integer minor units; blank = unknown, 0 = explicit zero.
 */

var DOC_TYPES = Object.freeze(['Meeting letter', 'Invitation', 'Agenda', 'Minutes', 'Course material', 'Certificate',
  'Receipt', 'Report', 'Link', 'Other']);
var RECEIPT_CATEGORIES = Object.freeze(['transport', 'hotel', 'meals', 'toll', 'parking', 'other']);
var CLAIM_STATUSES = Object.freeze(['not_applicable', 'pending', 'submitted', 'reimbursed']);
var UPLOAD = Object.freeze({
  MAX_BYTES: 10 * 1024 * 1024,
  MAX_PER_ENTITY: 100,
  TYPES: {
    pdf: { mimes: ['application/pdf'], sig: 'pdf' },
    jpg: { mimes: ['image/jpeg', 'image/pjpeg'], sig: 'jpeg' },
    jpeg: { mimes: ['image/jpeg', 'image/pjpeg'], sig: 'jpeg' },
    png: { mimes: ['image/png'], sig: 'png' },
    heic: { mimes: ['image/heic', 'image/heif', 'application/octet-stream', ''], sig: 'heic' },
    heif: { mimes: ['image/heic', 'image/heif', 'application/octet-stream', ''], sig: 'heic' },
    docx: { mimes: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/octet-stream', 'application/zip', ''], sig: 'zip' },
    xlsx: { mimes: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/octet-stream', 'application/zip', ''], sig: 'zip' }
  }
});
var STORED_MIME = Object.freeze({
  pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', heic: 'image/heic', heif: 'image/heif',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
});
var CURRENCY_DIGITS = Object.freeze({ JPY: 0, KRW: 0, VND: 0, IDR: 0, CLP: 0, ISK: 0, BHD: 3, KWD: 3, OMR: 3, JOD: 3, TND: 3 });

/* ===================== Pure helpers (unit-tested) ===================== */

/** Safe display filename: no paths, control chars or reserved characters; keeps extension. */
function sanitizeFilename_(name) {
  var s = String(name || '').replace(/^.*[\\\/]/, '');
  s = s.normalize ? s.normalize('NFC') : s;
  s = s.replace(/[\u0000-\u001F\u007F<>:"|?*\\\/]/g, '_').replace(/\s+/g, ' ').trim();
  s = s.replace(/^[.\s]+/, '');
  if (!s) s = 'file';
  if (s.length > 150) {
    var dot = s.lastIndexOf('.');
    var ext = dot > 0 ? s.slice(dot) : '';
    s = s.slice(0, 150 - ext.length) + ext;
  }
  return s;
}

function fileExtension_(name) {
  var m = /\.([A-Za-z0-9]{1,8})$/.exec(String(name || ''));
  return m ? m[1].toLowerCase() : '';
}

/** Check a file's leading bytes match its declared kind (bytes = signed or unsigned ints). */
function signatureMatches_(kind, bytes) {
  var b = function (i) { var v = bytes[i]; return v < 0 ? v + 256 : v; };
  if (!bytes || bytes.length < 12) return false;
  if (kind === 'pdf') return b(0) === 0x25 && b(1) === 0x50 && b(2) === 0x44 && b(3) === 0x46; // %PDF
  if (kind === 'png') return b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4E && b(3) === 0x47;
  if (kind === 'jpeg') return b(0) === 0xFF && b(1) === 0xD8 && b(2) === 0xFF;
  if (kind === 'zip') return b(0) === 0x50 && b(1) === 0x4B && (b(2) === 0x03 || b(2) === 0x05 || b(2) === 0x07);
  if (kind === 'heic') return b(4) === 0x66 && b(5) === 0x74 && b(6) === 0x79 && b(7) === 0x70; // ....ftyp
  return false;
}

/** Validate upload metadata (pure part). Returns {ext, storedMime, filename}. */
function validateUploadMeta_(filename, mimeType, size) {
  var clean = sanitizeFilename_(filename);
  var ext = fileExtension_(clean);
  var spec = UPLOAD.TYPES[ext];
  if (!spec) fail_(ERR.VALIDATION, 'This file type is not allowed. Use PDF, JPG, PNG, HEIC, DOCX or XLSX.');
  var mime = String(mimeType || '').toLowerCase();
  if (spec.mimes.indexOf(mime) === -1) fail_(ERR.VALIDATION, 'The file type does not match its name (' + ext.toUpperCase() + ').');
  var n = intInRange_(size, 1, UPLOAD.MAX_BYTES, 'File size');
  return { ext: ext, storedMime: STORED_MIME[ext], filename: clean, size: n, sig: spec.sig };
}

/** Parse "12.50" / "1,234.5" into integer minor units for a currency. Blank -> null. */
function parseMoneyMinor_(text, currency) {
  if (text === undefined || text === null || String(text).trim() === '') return null;
  var digits = CURRENCY_DIGITS[currency] === undefined ? 2 : CURRENCY_DIGITS[currency];
  var s = String(text).trim().replace(/,/g, '');
  var re = digits === 0 ? /^\d{1,12}$/ : new RegExp('^\\d{1,12}(\\.\\d{1,' + digits + '})?$');
  if (!re.test(s)) fail_(ERR.VALIDATION, 'Amount must be a number with at most ' + digits + ' decimal places.');
  var parts = s.split('.');
  var frac = (parts[1] || '') + '000'.slice(0, digits);
  return parseInt(parts[0], 10) * Math.pow(10, digits) + (digits ? parseInt(frac.slice(0, digits), 10) : 0);
}

function formatMoneyMinor_(minor, currency) {
  if (minor === null || minor === undefined || minor === '') return '';
  var digits = CURRENCY_DIGITS[currency] === undefined ? 2 : CURRENCY_DIGITS[currency];
  var neg = minor < 0;
  var a = Math.abs(minor);
  var whole = Math.floor(a / Math.pow(10, digits));
  var frac = digits ? ('000' + (a % Math.pow(10, digits))).slice(-digits) : '';
  return (neg ? '-' : '') + whole.toLocaleString('en-US') + (digits ? '.' + frac : '');
}

function validCurrency_(c) {
  var s = String(c || 'MYR').toUpperCase();
  if (!/^[A-Z]{3}$/.test(s)) fail_(ERR.VALIDATION, 'Currency must be a 3-letter code such as MYR or SGD.');
  return s;
}

var DOC_META_FIELDS = Object.freeze(['title', 'documentType', 'documentDate', 'referenceNo', 'sender', 'notes', 'description', 'tagIds',
  'receiptAmount', 'receiptCurrency', 'receiptVendor', 'receiptCategory', 'claimStatus']);

/** Validate editable metadata into Documents columns (pure; only provided keys). */
function validateDocMeta_(input, tagIds) {
  var p = whitelist_(input || {}, DOC_META_FIELDS, 'Document details');
  var out = {};
  if ('title' in p) out.title = cleanText_(p.title, { label: 'Title', max: LIMITS.TITLE });
  if ('documentType' in p) out.document_type = p.documentType ? oneOf_(p.documentType, DOC_TYPES, 'Document type') : '';
  if ('documentDate' in p) out.document_date = optionalDate_(p.documentDate, 'Document date');
  if ('referenceNo' in p) out.reference_no = cleanText_(p.referenceNo, { label: 'Reference number', max: 100 });
  if ('sender' in p) out.sender = cleanText_(p.sender, { label: 'Sender', max: 200 });
  if ('notes' in p) out.notes = cleanText_(p.notes, { label: 'Notes', max: 5000, multiline: true });
  if ('description' in p) out.description = cleanText_(p.description, { label: 'Description', max: 1000, multiline: true });
  if ('tagIds' in p) out.tag_ids_json = JSON.stringify(validateTagIdList_(p.tagIds, tagIds));
  var currency = validCurrency_(p.receiptCurrency === undefined || p.receiptCurrency === '' ? 'MYR' : p.receiptCurrency);
  if ('receiptCurrency' in p) out.receipt_currency = currency;
  if ('receiptAmount' in p) { out.receipt_amount_minor = parseMoneyMinor_(p.receiptAmount, currency); out.receipt_currency = currency; }
  if ('receiptVendor' in p) out.receipt_vendor = cleanText_(p.receiptVendor, { label: 'Vendor', max: 200 });
  if ('receiptCategory' in p) out.receipt_category = p.receiptCategory ? oneOf_(p.receiptCategory, RECEIPT_CATEGORIES, 'Receipt category') : '';
  if ('claimStatus' in p) out.claim_status = p.claimStatus ? oneOf_(p.claimStatus, CLAIM_STATUSES, 'Claim status') : '';
  return out;
}

/* ===================== Storage helpers ===================== */

function loadDocs_(ss) {
  var table = openTable_(ss, 'Documents');
  return { table: table, rows: readAll_(table) };
}

function loadLinks_(ss) {
  var table = openTable_(ss, 'DocumentLinks');
  return { table: table, rows: readAll_(table) };
}

function findDoc_(rows, id) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(id)) fail_(ERR.NOT_FOUND, 'Document not found.');
  for (var i = 0; i < rows.length; i++) if (rows[i].document_id === id) return rows[i];
  fail_(ERR.NOT_FOUND, 'Document not found.');
}

/** Verify the link target belongs to this workspace. */
function checkEntity_(ss, entityType, entityId) {
  return checkParent_(ss, entityType, entityId);
}

/** Month folder Documents/YYYY-MM, created on demand; ID cached in Settings. */
function monthFolderId_(ss) {
  var month = localNow_().date.slice(0, 7);
  var key = 'docs_folder:' + month;
  var settings = readSettings_(ss);
  if (settings[key]) {
    try {
      var meta = Drive.Files.get(settings[key], { fields: 'id,trashed,mimeType' });
      if (meta && !meta.trashed) return settings[key];
    } catch (e) { /* recreate below */ }
  }
  var docsRoot = userProps_().getProperty(USER_PROP.DOCUMENTS_FOLDER_ID);
  if (!docsRoot) fail_(ERR.STORAGE_ERROR, 'Your Documents folder is missing. Reopen WorkPlanner to repair setup.');
  var id = driveCreate_(month, MIME_FOLDER, docsRoot);
  var v = {}; v[key] = id;
  writeSettings_(ss, v);
  return id;
}

/** Find a Drive file this app already created for a request (retry reconciliation). */
function findUploadedFile_(requestId) {
  try {
    var res = Drive.Files.list({
      q: "appProperties has { key='lpRequestId' and value='" + requestId.replace(/'/g, '') + "' } and trashed = false",
      fields: 'files(id,size)', pageSize: 2
    });
    return res && res.files && res.files.length ? res.files[0].id : null;
  } catch (e) {
    return null;
  }
}

function linkCounts_(ss) {
  var counts = {};
  readAll_(openTable_(ss, 'DocumentLinks')).forEach(function (l) {
    if (l.archived_at) return;
    var k = l.entity_type + ':' + l.entity_id;
    counts[k] = (counts[k] || 0) + 1;
  });
  return counts;
}

/** Per record: {files: n, links: n} — link-type documents count as links, uploaded files as files. */
function linkCountsByKind_(ss) {
  var isLink = {};
  loadDocs_(ss).rows.forEach(function (d) { if (!d.archived_at) isLink[d.document_id] = !!d.external_url && !d.drive_file_id; });
  var out = {};
  readAll_(openTable_(ss, 'DocumentLinks')).forEach(function (l) {
    if (l.archived_at || !(l.document_id in isLink)) return;
    var k = l.entity_type + ':' + l.entity_id;
    var c = out[k] = out[k] || { files: 0, links: 0 };
    if (isLink[l.document_id]) c.links += 1; else c.files += 1;
  });
  return out;
}

function addLinkRow_(ss, docId, entityType, entityId) {
  var links = loadLinks_(ss);
  var dup = links.rows.some(function (l) { return !l.archived_at && l.document_id === docId && l.entity_type === entityType && l.entity_id === entityId; });
  if (dup) return false;
  var count = links.rows.filter(function (l) { return !l.archived_at && l.entity_type === entityType && l.entity_id === entityId; }).length;
  if (count >= UPLOAD.MAX_PER_ENTITY) fail_(ERR.VALIDATION, 'This activity already has ' + UPLOAD.MAX_PER_ENTITY + ' attachments.');
  appendRecords_(links.table, [{ link_id: newId_(), document_id: docId, entity_type: entityType, entity_id: entityId, created_at: nowIso_(), archived_at: '' }]);
  return true;
}

function toClientDoc_(d, links, taskTitles) {
  var linked = links.filter(function (l) { return !l.archived_at && l.document_id === d.document_id; }).map(function (l) {
    return { linkId: l.link_id, type: l.entity_type, id: l.entity_id, title: taskTitles[l.entity_type + ':' + l.entity_id] || '' };
  });
  return {
    id: d.document_id, title: d.title || d.original_filename, filename: d.original_filename, mimeType: d.mime_type,
    sizeBytes: d.size_bytes, documentType: d.document_type, documentDate: d.document_date, referenceNo: d.reference_no,
    sender: d.sender, notes: d.notes, tagIds: parseJsonArray_(d.tag_ids_json), isLink: !!d.external_url && !d.drive_file_id,
    url: d.external_url || '', receiptAmountMinor: d.receipt_amount_minor, receiptCurrency: d.receipt_currency || '',
    receiptAmountText: formatMoneyMinor_(d.receipt_amount_minor, d.receipt_currency || 'MYR'),
    receiptVendor: d.receipt_vendor, receiptCategory: d.receipt_category, claimStatus: d.claim_status || '',
    state: d.state, archived: !!d.archived_at, uploadedAt: d.created_at, version: d.version || 1, links: linked,
    description: d.description || '', isImage: /^image\//.test(d.mime_type || '')
  };
}

function entityTitles_(ss) {
  var t = {};
  var add = function (tab, idCol, type, titleCol, dateCol) {
    try {
      readAll_(openTable_(ss, tab)).forEach(function (x) { t[type + ':' + x[idCol]] = x[titleCol] + (x[dateCol] ? ' (' + x[dateCol] + ')' : ''); });
    } catch (e) { /* tab may not exist in very old workbooks */ }
  };
  add('Tasks', 'task_id', 'task', 'title', 'due_date');
  add('Activities', 'activity_id', 'activity', 'title', 'start_date');
  add('Projects', 'project_id', 'project', 'name', 'start_date');
  add('ProjectTasks', 'project_task_id', 'project_task', 'title', 'deadline');
  return t;
}

/** Quick search for "Attach existing" (title, filename, reference). */
function searchDocuments_(ctx, query) {
  var q = whitelist_(query || {}, ['search'], 'Query');
  var s = cleanText_(q.search === undefined ? '' : q.search, { label: 'Search', max: 100 }).toLowerCase();
  var links = loadLinks_(ctx.ss).rows;
  var titles = entityTitles_(ctx.ss);
  return loadDocs_(ctx.ss).rows.filter(function (d) {
    return !d.archived_at && d.state === 'ready' &&
      (!s || [d.title, d.original_filename, d.reference_no, d.external_url].join(' ').toLowerCase().indexOf(s) !== -1);
  }).sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; }).slice(0, 30)
    .map(function (d) { return toClientDoc_(d, links, titles); });
}

function docsFor_(ss, entityType, entityId) {
  var links = loadLinks_(ss).rows;
  var ids = {};
  links.forEach(function (l) { if (!l.archived_at && l.entity_type === entityType && l.entity_id === entityId) ids[l.document_id] = true; });
  var titles = entityTitles_(ss);
  return loadDocs_(ss).rows.filter(function (d) { return ids[d.document_id] && !d.archived_at; })
    .sort(function (a, b) { return a.created_at < b.created_at ? -1 : 1; })
    .map(function (d) { return toClientDoc_(d, links, titles); });
}

function docResult_(ctx, docId, entityType, entityId) {
  var links = loadLinks_(ctx.ss).rows;
  var titles = entityTitles_(ctx.ss);
  var d = null;
  loadDocs_(ctx.ss).rows.forEach(function (r) { if (r.document_id === docId) d = r; });
  return {
    document: d ? toClientDoc_(d, links, titles) : null,
    attachments: entityType && entityId ? docsFor_(ctx.ss, entityType, entityId) : null
  };
}

/* ===================== Operations ===================== */

/**
 * Upload ONE file. meta: {filename, mimeType, size, linkType, linkId, + DOC_META_FIELDS}.
 * Retry with the same requestId never creates a second file or row.
 */
function uploadDocument_(ctx, meta, base64, requestId) {
  validRequestId_(requestId);
  var m = whitelist_(meta, ['filename', 'mimeType', 'size', 'linkType', 'linkId'].concat(DOC_META_FIELDS), 'Upload');
  var info = validateUploadMeta_(m.filename, m.mimeType, m.size);
  if (typeof base64 !== 'string' || !base64) fail_(ERR.VALIDATION, 'The file content is missing. Please choose the file again.');
  var metaFields = {};
  DOC_META_FIELDS.forEach(function (k) { if (k in m) metaFields[k] = m[k]; });
  var extra = validateDocMeta_(metaFields, activeTagIds_(ctx.ss));
  if (m.linkType) checkEntity_(ctx.ss, m.linkType, m.linkId);
  var bytes;
  try { bytes = Utilities.base64Decode(base64); } catch (e) { fail_(ERR.VALIDATION, 'The file could not be read. Please choose it again.'); }
  if (bytes.length !== info.size) fail_(ERR.VALIDATION, 'The file arrived incomplete. Please retry.', true);
  if (!signatureMatches_(info.sig, bytes)) fail_(ERR.VALIDATION, 'The file content does not look like a real ' + info.ext.toUpperCase() + ' file.');

  var digestInput = { f: info.filename, s: info.size, h: base64.slice(0, 64) + base64.slice(-64), m: extra, l: [m.linkType || '', m.linkId || ''] };
  var ref = withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'uploadDocument', digestInput, function () {
      var docs = loadDocs_(ctx.ss);
      var row = null;
      docs.rows.forEach(function (d) { if (d.upload_request_id === requestId) row = d; });
      var docId = row ? row.document_id : newId_();
      var now = nowIso_();
      if (!row) {
        appendRecords_(docs.table, [Object.assign({
          document_id: docId, drive_file_id: '', title: info.filename.replace(/\.[^.]+$/, ''), original_filename: info.filename,
          mime_type: info.storedMime, size_bytes: info.size, document_type: '', document_date: '', reference_no: '', sender: '',
          tag_ids_json: '[]', notes: '', receipt_amount_minor: null, receipt_currency: '', receipt_vendor: '', receipt_category: '',
          claim_status: '', upload_request_id: requestId, state: 'pending', created_at: now, updated_at: now, archived_at: '',
          version: 1, external_url: ''
        }, extra)]);
        docs = loadDocs_(ctx.ss);
        row = findDoc_(docs.rows, docId);
      }
      if (!row.drive_file_id) {
        var fileId = findUploadedFile_(requestId);
        if (!fileId) {
          var blob = Utilities.newBlob(bytes, info.storedMime, info.filename);
          var created = Drive.Files.create({
            name: info.filename, mimeType: info.storedMime, parents: [monthFolderId_(ctx.ss)],
            appProperties: { lpRequestId: requestId, lpDocumentId: docId }
          }, blob);
          fileId = created.id;
        }
        updateRecordCells_(docs.table, row._row, { drive_file_id: fileId, state: 'ready', updated_at: nowIso_() });
      }
      if (m.linkType) addLinkRow_(ctx.ss, docId, m.linkType, m.linkId);
      return { entityId: docId, result: { documentId: docId } };
    });
  });
  return docResult_(ctx, ref.documentId, m.linkType, m.linkId);
}

/** Save a web link as a document (any https/http URL). */
function addLinkDocument_(ctx, input, requestId) {
  var p = whitelist_(input, ['url', 'linkType', 'linkId'].concat(DOC_META_FIELDS), 'Link');
  var url = optionalUrl_(p.url);
  if (!url) fail_(ERR.VALIDATION, 'Enter a web address starting with https://');
  var metaFields = {};
  DOC_META_FIELDS.forEach(function (k) { if (k in p) metaFields[k] = p[k]; });
  var extra = validateDocMeta_(metaFields, activeTagIds_(ctx.ss));
  if (p.linkType) checkEntity_(ctx.ss, p.linkType, p.linkId);
  var docId = newId_();
  var ref = withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'addLink', { url: url, m: extra, l: [p.linkType || '', p.linkId || ''] }, function () {
      var now = nowIso_();
      var host = url.replace(/^https?:\/\//i, '').split(/[\/?#]/)[0];
      appendRecords_(loadDocs_(ctx.ss).table, [Object.assign({
        document_id: docId, drive_file_id: '', title: host, original_filename: '', mime_type: 'text/uri-list', size_bytes: null,
        document_type: 'Link', document_date: '', reference_no: '', sender: '', tag_ids_json: '[]', notes: '',
        receipt_amount_minor: null, receipt_currency: '', receipt_vendor: '', receipt_category: '', claim_status: '',
        upload_request_id: requestId, state: 'ready', created_at: now, updated_at: now, archived_at: '', version: 1, external_url: url
      }, extra)]);
      if (p.linkType) addLinkRow_(ctx.ss, docId, p.linkType, p.linkId);
      return { entityId: docId, result: { documentId: docId } };
    }, { entityId: docId, recover: function (id) {
      return loadDocs_(ctx.ss).rows.some(function (d) { return d.document_id === id; }) ? { documentId: id } : null;
    } });
  });
  return docResult_(ctx, ref.documentId, p.linkType, p.linkId);
}

function updateDocument_(ctx, docId, input, expectedVersion, requestId) {
  var changes = validateDocMeta_(input, activeTagIds_(ctx.ss));
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'updateDocument', { id: docId, c: changes, v: expectedVersion }, function () {
      var docs = loadDocs_(ctx.ss);
      var row = findDoc_(docs.rows, docId);
      if ((row.version || 1) !== intInRange_(expectedVersion, 1, 1e9, 'Version')) fail_(ERR.CONFLICT, 'This document was changed in another window. Reload it.');
      if ('receipt_amount_minor' in changes && !('receipt_currency' in changes)) changes.receipt_currency = row.receipt_currency || 'MYR';
      changes.updated_at = nowIso_();
      changes.version = (row.version || 1) + 1;
      updateRecordCells_(docs.table, row._row, changes);
      return { entityId: docId, result: { documentId: docId } };
    });
  });
  return docResult_(ctx, docId);
}

function linkDocument_(ctx, docId, entityType, entityId, requestId) {
  checkEntity_(ctx.ss, entityType, entityId);
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'linkDocument', { d: docId, t: entityType, e: entityId }, function () {
      var row = findDoc_(loadDocs_(ctx.ss).rows, docId);
      if (row.archived_at) fail_(ERR.VALIDATION, 'Restore this document before linking it.');
      addLinkRow_(ctx.ss, docId, entityType, entityId);
      return { entityId: docId, result: { documentId: docId } };
    });
  });
  return docResult_(ctx, docId, entityType, entityId);
}

/** Remove only the association; the document and its other links stay. */
function unlinkDocument_(ctx, docId, entityType, entityId, requestId) {
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'unlinkDocument', { d: docId, t: entityType, e: entityId }, function () {
      findDoc_(loadDocs_(ctx.ss).rows, docId);
      var links = loadLinks_(ctx.ss);
      var hit = false;
      links.rows.forEach(function (l) {
        if (!l.archived_at && l.document_id === docId && l.entity_type === entityType && l.entity_id === entityId) {
          updateRecordCells_(links.table, l._row, { archived_at: nowIso_() });
          hit = true;
        }
      });
      if (!hit) fail_(ERR.NOT_FOUND, 'That document is not attached here.');
      return { entityId: docId, result: { documentId: docId } };
    });
  });
  return docResult_(ctx, docId, entityType, entityId);
}

function setDocArchived_(ctx, docId, archived, expectedVersion, requestId) {
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, archived ? 'archiveDocument' : 'restoreDocument', { id: docId, v: expectedVersion }, function () {
      var docs = loadDocs_(ctx.ss);
      var row = findDoc_(docs.rows, docId);
      if ((row.version || 1) !== intInRange_(expectedVersion, 1, 1e9, 'Version')) fail_(ERR.CONFLICT, 'This document was changed in another window. Reload it.');
      updateRecordCells_(docs.table, row._row, { archived_at: archived ? nowIso_() : '', updated_at: nowIso_(), version: (row.version || 1) + 1 });
      return { entityId: docId, result: { documentId: docId } };
    });
  });
  return docResult_(ctx, docId);
}

/** Authorized open: verifies the file is the caller's own and still exists. */
function getDocumentOpenUrl_(ctx, docId) {
  var row = findDoc_(loadDocs_(ctx.ss).rows, docId);
  if (row.external_url && !row.drive_file_id) {
    // Re-validate on read: the Sheet could have been edited by hand.
    if (!/^https?:\/\/[^\s<>"']+$/i.test(row.external_url)) fail_(ERR.VALIDATION, 'This link is not a valid web address.');
    return { url: row.external_url, kind: 'link' };
  }
  if (!row.drive_file_id || row.state !== 'ready') fail_(ERR.STORAGE_ERROR, 'This upload did not finish. Please upload the file again.');
  var meta;
  try {
    meta = Drive.Files.get(row.drive_file_id, { fields: 'id,webViewLink,trashed,owners(emailAddress)' });
  } catch (e) {
    fail_(ERR.STORAGE_ERROR, 'This file is no longer available in your Drive (it may have been deleted).');
  }
  if (meta.trashed) fail_(ERR.STORAGE_ERROR, 'This file is in your Drive trash. Restore it in Drive to open it.');
  var owners = (meta.owners || []).map(function (o) { return normalizeEmail_(o.emailAddress); });
  if (owners.indexOf(ctx.identity.email) === -1) fail_(ERR.STORAGE_ERROR, 'This file is not owned by your account.');
  return { url: meta.webViewLink, kind: 'file' };
}

function listAttachments_(ctx, entityType, entityId) {
  checkEntity_(ctx.ss, entityType, entityId);
  return docsFor_(ctx.ss, entityType, entityId);
}
