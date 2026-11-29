/**
 * LifePlanner OS v2 — Contacts.gs (Module 4: Contacts used by the Project Planner)
 * A private address book inside the caller's own workbook. A contact is only a
 * name/email label for assignments and project emails: assigning a contact
 * NEVER grants anyone access to the workspace, the workbook or Drive files.
 * normalized_email is unique among ACTIVE contacts. Creating a contact whose
 * email already exists returns the existing contact with status 'existing'.
 * is_me marks the signed-in user's own contact (used for "assigned to me").
 */

var CONTACT_FIELDS = Object.freeze(['name', 'email', 'organization', 'department', 'role', 'phone', 'notes', 'isMe']);
var CONTACT_LIMITS = Object.freeze({ NAME: 120, EMAIL: 254, ORG: 200, PHONE: 40, NOTES: 2000, LIST_MAX: 1000 });

/* ===================== Pure helpers ===================== */

function validateContactEmail_(value, required) {
  var s = cleanText_(value === undefined || value === null ? '' : value, { label: 'Email', max: CONTACT_LIMITS.EMAIL });
  if (!s) { if (required) fail_(ERR.VALIDATION, 'Email is required.'); return ''; }
  var n = normalizeEmail_(s);
  if (!looksLikeEmail_(n) || /[,;<>"()\[\]\\]/.test(n)) fail_(ERR.VALIDATION, 'Email address is not valid: ' + s.slice(0, 60));
  return n;
}

/** Validate a contact DTO into Contacts columns (pure). */
function validateContactInput_(input) {
  var p = whitelist_(input, CONTACT_FIELDS, 'Contact');
  var rec = {};
  rec.name = cleanText_(p.name, { label: 'Contact name', required: true, max: CONTACT_LIMITS.NAME });
  rec.email = validateContactEmail_(p.email, false);
  rec.normalized_email = rec.email;
  rec.organization = cleanText_(p.organization === undefined ? '' : p.organization, { label: 'Organization', max: CONTACT_LIMITS.ORG });
  rec.department = cleanText_(p.department === undefined ? '' : p.department, { label: 'Department', max: CONTACT_LIMITS.ORG });
  rec.role = cleanText_(p.role === undefined ? '' : p.role, { label: 'Role', max: CONTACT_LIMITS.ORG });
  rec.phone = cleanText_(p.phone === undefined ? '' : p.phone, { label: 'Phone', max: CONTACT_LIMITS.PHONE });
  if (rec.phone && !/^[0-9+()\-.\s\/x]+$/i.test(rec.phone)) fail_(ERR.VALIDATION, 'Phone may contain digits, spaces and + ( ) - only.');
  rec.notes = cleanText_(p.notes === undefined ? '' : p.notes, { label: 'Notes', max: CONTACT_LIMITS.NOTES, multiline: true });
  if (p.isMe !== undefined && typeof p.isMe !== 'boolean') fail_(ERR.VALIDATION, 'isMe must be true or false.');
  rec.is_me = p.isMe === true;
  return rec;
}

function toClientContact_(c) {
  return {
    id: c.contact_id, name: c.name, email: c.email || '', organization: c.organization || '', department: c.department || '',
    role: c.role || '', phone: c.phone || '', notes: c.notes || '', isMe: parseBool_(c.is_me), archived: !!c.archived_at,
    createdAt: c.created_at, updatedAt: c.updated_at, version: c.version || 1
  };
}

/** Does this contact represent the caller? (is_me flag OR same email). Pure. */
function contactIsMe_(c, callerEmail) {
  if (!c) return false;
  if (parseBool_(c.is_me)) return true;
  return !!callerEmail && !!c.normalized_email && c.normalized_email === normalizeEmail_(callerEmail);
}

/** assigned_to_me for a list of assignee ids given a contact map. Pure. */
function assignedToMe_(ids, contactsById, callerEmail) {
  return (ids || []).some(function (id) { return contactIsMe_(contactsById[id], callerEmail); });
}

/* ===================== Storage ===================== */

function loadContacts_(ss) {
  var table = openTable_(ss, 'Contacts');
  return { table: table, rows: readAll_(table) };
}

function findContact_(rows, id) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(id)) fail_(ERR.NOT_FOUND, 'Contact not found.');
  for (var i = 0; i < rows.length; i++) if (rows[i].contact_id === id) return rows[i];
  fail_(ERR.NOT_FOUND, 'Contact not found.');
}

/** contact_id -> row (all contacts, including archived; archived names still display on old assignments). */
function contactsById_(ss) {
  var m = {};
  loadContacts_(ss).rows.forEach(function (c) { m[c.contact_id] = c; });
  return m;
}

function activeContactByEmail_(rows, normalizedEmail, excludeId) {
  if (!normalizedEmail) return null;
  for (var i = 0; i < rows.length; i++) {
    var c = rows[i];
    if (!c.archived_at && c.contact_id !== excludeId && c.normalized_email === normalizedEmail) return c;
  }
  return null;
}

/**
 * Keep ProjectTasks.assigned_to_me in step with contact changes (is_me / email).
 * Caller must hold the user lock. Secondary write; returns number of rows changed.
 */
function refreshAssignedToMe_(ss, callerEmail) {
  var byId = contactsById_(ss);
  var t;
  try { t = openTable_(ss, 'ProjectTasks'); } catch (e) { return 0; }
  var n = 0;
  readAll_(t).forEach(function (r) {
    var want = assignedToMe_(parseJsonArray_(r.assignee_contact_ids_json), byId, callerEmail);
    if (want !== parseBool_(r.assigned_to_me)) { updateRecordCells_(t, r._row, { assigned_to_me: want }); n += 1; }
  });
  return n;
}

/* ===================== Operations ===================== */

function contactResult_(ss, id, status) {
  var row = null;
  loadContacts_(ss).rows.forEach(function (c) { if (c.contact_id === id) row = c; });
  return { contact: row ? toClientContact_(row) : null, status: status };
}

/**
 * Create or update a contact. Create with an email that an active contact
 * already uses returns that contact with status 'existing' (no duplicate row).
 */
function saveContact_(ctx, input, requestId, contactId, expectedVersion) {
  var rec = validateContactInput_(input);
  if (rec.email && rec.email === ctx.identity.email) rec.is_me = true;
  var isNew = !contactId;
  var newId = isNew ? newId_() : contactId;
  var out = withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, isNew ? 'createContact' : 'updateContact', { id: contactId || null, rec: rec, ev: expectedVersion || null }, function () {
      var data = loadContacts_(ctx.ss);
      var now = nowIso_();
      if (isNew) {
        var dup = activeContactByEmail_(data.rows, rec.normalized_email, null);
        if (dup) return { entityId: dup.contact_id, result: { id: dup.contact_id, status: 'existing' } };
        appendRecords_(data.table, [Object.assign({ contact_id: newId, created_at: now, updated_at: now, archived_at: '', version: 1 }, rec)]);
        auditLog_(ctx.ss, 'contact', newId, 'create', null, { name_set: true }, requestId);
        if (rec.is_me) refreshAssignedToMe_(ctx.ss, ctx.identity.email);
        return { entityId: newId, result: { id: newId, status: 'created' } };
      }
      var row = findContact_(data.rows, contactId);
      if (row.archived_at) fail_(ERR.VALIDATION, 'Reactivate this contact before editing it.');
      checkVersion_(row, expectedVersion);
      var clash = activeContactByEmail_(data.rows, rec.normalized_email, contactId);
      if (clash) fail_(ERR.CONFLICT, 'Another contact (' + clash.name + ') already uses this email.');
      rec.updated_at = now; rec.version = (row.version || 1) + 1;
      updateRecordCells_(data.table, row._row, rec);
      auditLog_(ctx.ss, 'contact', contactId, 'update', null, { fields_changed: true }, requestId);
      refreshAssignedToMe_(ctx.ss, ctx.identity.email);
      return { entityId: contactId, result: { id: contactId, status: 'updated' } };
    }, { entityId: newId, recover: isNew ? function (x) {
      return loadContacts_(ctx.ss).rows.some(function (c) { return c.contact_id === x; }) ? { id: x, status: 'created' } : null;
    } : null });
  });
  return contactResult_(ctx.ss, out.id, out.status);
}

function setContactArchived_(ctx, id, archived, expectedVersion, requestId) {
  withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, archived ? 'archiveContact' : 'reactivateContact', { id: id, ev: expectedVersion }, function () {
      var data = loadContacts_(ctx.ss);
      var row = findContact_(data.rows, id);
      checkVersion_(row, expectedVersion);
      if (!archived) {
        var clash = activeContactByEmail_(data.rows, row.normalized_email, id);
        if (clash) fail_(ERR.CONFLICT, 'An active contact (' + clash.name + ') already uses this email.');
      }
      var now = nowIso_();
      updateRecordCells_(data.table, row._row, { archived_at: archived ? now : '', updated_at: now, version: (row.version || 1) + 1 });
      auditLog_(ctx.ss, 'contact', id, archived ? 'archive' : 'reactivate', null, null, requestId);
      return { entityId: id, result: { id: id } };
    });
  });
  return contactResult_(ctx.ss, id, archived ? 'archived' : 'reactivated');
}

function listContacts_(ctx, query) {
  var q = whitelist_(query || {}, ['search', 'includeArchived'], 'Contact filters');
  var s = cleanText_(q.search === undefined ? '' : q.search, { label: 'Search', max: 100 }).toLowerCase();
  var rows = loadContacts_(ctx.ss).rows.filter(function (c) {
    if (c.archived_at && q.includeArchived !== true) return false;
    if (!s) return true;
    return [c.name, c.email, c.organization, c.department, c.role, c.phone].join(' ').toLowerCase().indexOf(s) !== -1;
  }).sort(function (a, b) {
    if (parseBool_(a.is_me) !== parseBool_(b.is_me)) return parseBool_(a.is_me) ? -1 : 1;
    var x = String(a.name || '').toLowerCase(), y = String(b.name || '').toLowerCase();
    return x < y ? -1 : x > y ? 1 : (a.contact_id < b.contact_id ? -1 : 1);
  });
  return { items: rows.slice(0, CONTACT_LIMITS.LIST_MAX).map(toClientContact_), total: rows.length };
}

function getContact_(ctx, id) {
  return toClientContact_(findContact_(loadContacts_(ctx.ss).rows, id));
}

/**
 * Create (once) the caller's own contact (is_me = true). If an active contact
 * with the caller's email exists it is flagged is_me instead. Idempotent:
 * existence is checked under the user lock, so repeated calls never duplicate.
 */
function ensureMeContact_(ctx, requestId) {
  var email = ctx.identity.email;
  var name = cleanText_(String(ctx.settings && ctx.settings.display_name || ''), { max: CONTACT_LIMITS.NAME }) || email.split('@')[0];
  var work = function () {
    var data = loadContacts_(ctx.ss);
    var me = activeContactByEmail_(data.rows, email, null);
    var now = nowIso_();
    if (me) {
      if (!parseBool_(me.is_me)) {
        updateRecordCells_(data.table, me._row, { is_me: true, updated_at: now, version: (me.version || 1) + 1 });
        refreshAssignedToMe_(ctx.ss, email);
      }
      return { entityId: me.contact_id, result: { id: me.contact_id, status: 'existing' } };
    }
    var id = newId_();
    appendRecords_(data.table, [{ contact_id: id, name: name, email: email, normalized_email: email, organization: '', department: '',
      role: '', phone: '', notes: '', is_me: true, created_at: now, updated_at: now, archived_at: '', version: 1 }]);
    auditLog_(ctx.ss, 'contact', id, 'create_me', null, null, requestId || '');
    refreshAssignedToMe_(ctx.ss, email);
    return { entityId: id, result: { id: id, status: 'created' } };
  };
  var out = withUserLock_(function () {
    if (requestId) return runJournaled_(ctx.ss, requestId, 'ensureMeContact', { e: true }, work);
    return work().result;
  });
  return contactResult_(ctx.ss, out.id, out.status);
}

/* ---------- Public endpoints ---------- */
function listContacts(query) { return respond_(null, function () { return listContacts_(requireWorkspace_(), query); }); }
function getContact(id) { return respond_(null, function () { return getContact_(requireWorkspace_(), id); }); }
function saveContact(payload, requestId, contactId, expectedVersion) {
  return respond_(requestId, function () { return saveContact_(requireWorkspace_(), payload, requestId, contactId || null, contactId ? expectedVersion : null); });
}
function archiveContact(id, expectedVersion, requestId) {
  return respond_(requestId, function () { return setContactArchived_(requireWorkspace_(), id, true, expectedVersion, requestId); });
}
function reactivateContact(id, expectedVersion, requestId) {
  return respond_(requestId, function () { return setContactArchived_(requireWorkspace_(), id, false, expectedVersion, requestId); });
}
function ensureMeContact(requestId) {
  return respond_(requestId || null, function () { return ensureMeContact_(requireWorkspace_(), requestId || null); });
}
