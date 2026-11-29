/**
 * LifePlanner OS v2 — Email.gs (Module 4: project emails via MailApp)
 * Two steps, never automatic:
 *   1. prepareProjectEmail(projectTaskId|null, projectId, purpose) -> editable draft
 *   2. sendProjectEmail(draft, requestId) with draft.confirm === true
 * Emails are sent AS the signed-in user (MailApp, scope script.send_mail).
 * Selected attachments are the caller's own Drive files that are linked to the
 * same project/task; they are fetched with the caller's own OAuth token and
 * attached as file blobs. Sharing permissions are NEVER changed: a private
 * file is attached as a copy, and its Drive link may not open for recipients.
 * Every send attempt writes an EmailLog row (sent | failed). The Operations
 * journal guarantees that a retried requestId never sends twice.
 */

var EMAIL_PURPOSES = Object.freeze(['new_assignment', 'task_reminder', 'deadline_reminder', 'progress_request', 'project_update',
  'meeting_invitation', 'document_reminder']);
var EMAIL_LIMITS = Object.freeze({ RECIPIENTS: 50, SUBJECT: 200, BODY: 20000, ATTACH_BYTES: 20 * 1024 * 1024, ATTACH_COUNT: 20, LINKS: 30 });
var EMAIL_DRAFT_FIELDS = Object.freeze(['projectId', 'projectTaskId', 'purpose', 'to', 'cc', 'bcc', 'subject', 'body', 'linkIds', 'docIds',
  'confirm', 'availableLinks', 'availableDocs', 'maxAttachmentBytes', 'recipientsMax', 'purposeLabel', 'missingEmail', 'note']);
var PURPOSE_LABELS = Object.freeze({
  new_assignment: 'New task assignment', task_reminder: 'Task reminder', deadline_reminder: 'Deadline reminder',
  progress_request: 'Progress update request', project_update: 'Project update', meeting_invitation: 'Meeting invitation',
  document_reminder: 'Document reminder'
});
var INSTRUCTIONS_PLACEHOLDER = '[Add your instructions here]';

/* ===================== Pure helpers ===================== */

function emailDate_(iso) {
  return iso && isIsoDate_(iso) ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : 'Not set';
}

function emailStatusLabel_(s) {
  return String(s || '').replace(/_/g, ' ').replace(/^./, function (c) { return c.toUpperCase(); });
}

/** Parse a recipient list (array or comma/semicolon separated text) into unique normalized emails. Pure. */
function parseRecipients_(v, label) {
  var parts;
  if (v === undefined || v === null || v === '') parts = [];
  else if (Array.isArray(v)) parts = v;
  else if (typeof v === 'string') parts = v.split(/[,;\n]+/);
  else fail_(ERR.VALIDATION, label + ' must be a list of email addresses.');
  if (parts.length > EMAIL_LIMITS.RECIPIENTS) fail_(ERR.VALIDATION, 'Up to ' + EMAIL_LIMITS.RECIPIENTS + ' recipients per email.');
  var out = [];
  parts.forEach(function (x) {
    if (typeof x !== 'string') fail_(ERR.VALIDATION, label + ' contains an invalid entry.');
    var s = x.trim();
    if (!s) return;
    var e = normalizeEmail_(s);
    if (e.length > 254 || !looksLikeEmail_(e) || /[,;<>"()\[\]\\\s]/.test(e)) fail_(ERR.VALIDATION, label + ': "' + s.slice(0, 60) + '" is not a valid email address.');
    if (out.indexOf(e) === -1) out.push(e);
  });
  return out;
}

/** Plain-text subject + body for a purpose (pure). info: {project, task, people[], senderName, counts} */
function emailDraftText_(purpose, info) {
  var p = info.project, t = info.task;
  var names = (info.people || []).map(function (c) { return c.name; });
  var subject = {
    new_assignment: 'New task assigned: ' + (t ? t.title : p.name) + ' (' + p.name + ')',
    task_reminder: 'Reminder: ' + (t ? t.title : p.name) + ' (' + p.name + ')',
    deadline_reminder: 'Deadline reminder: ' + (t ? t.title + ' due ' + emailDate_(t.deadline) : p.name + ' target ' + emailDate_(p.target_date)) + (t ? ' (' + p.name + ')' : ''),
    progress_request: 'Progress update requested: ' + (t ? t.title : p.name) + (t ? ' (' + p.name + ')' : ''),
    project_update: 'Project update: ' + p.name,
    meeting_invitation: 'Meeting invitation: ' + p.name + (t ? ' (' + t.title + ')' : ''),
    document_reminder: 'Document reminder: ' + (t ? t.title + ' (' + p.name + ')' : p.name)
  }[purpose];
  var intro = {
    new_assignment: 'You have been assigned the following task.',
    task_reminder: 'This is a friendly reminder about the following task.',
    deadline_reminder: 'This is a reminder that the deadline below is approaching.',
    progress_request: 'Could you please share a short progress update on the following?',
    project_update: 'Here is the latest update on the project.',
    meeting_invitation: 'You are invited to a meeting about the following. Date, time and venue are given below.',
    document_reminder: 'This is a reminder to submit or review the document(s) for the following.'
  }[purpose];
  var lines = ['Dear ' + (names.length ? names.join(', ') : 'colleague') + ',', '', intro, '', 'Project: ' + p.name];
  if (t) {
    lines.push('Task: ' + t.title);
    lines.push('Responsible: ' + (names.length ? names.join(', ') : 'Not assigned'));
    if (t.start_date) lines.push('Start date: ' + emailDate_(t.start_date));
    lines.push('Deadline: ' + emailDate_(t.deadline));
    lines.push('Status: ' + emailStatusLabel_(t.status) + ' (' + (t.status === 'completed' ? 100 : (t.progress || 0)) + '%)');
    if (t.description) { lines.push(''); lines.push('Details: ' + t.description); }
  } else {
    if (p.owner) lines.push('Project owner: ' + p.owner);
    lines.push('Start date: ' + emailDate_(p.start_date));
    lines.push('Target date: ' + emailDate_(p.target_date));
    lines.push('Status: ' + emailStatusLabel_(p.status) + (info.progress === null || info.progress === undefined ? '' : ' (' + info.progress + '% complete)'));
    if (info.counts) lines.push('Tasks: ' + info.counts.completed + ' completed, ' + info.counts.pending + ' pending, ' + info.counts.overdue + ' overdue');
    if (names.length) lines.push('Team: ' + names.join(', '));
  }
  if (purpose === 'meeting_invitation') { lines.push(''); lines.push('Date: [date]'); lines.push('Time: [time]'); lines.push('Venue / online link: [venue]'); }
  lines.push('', 'Instructions:', INSTRUCTIONS_PLACEHOLDER, '', 'Thank you.', '', info.senderName || '');
  return { subject: cleanText_(subject, { max: EMAIL_LIMITS.SUBJECT + 1000 }).slice(0, EMAIL_LIMITS.SUBJECT), body: lines.join('\n').trim() };
}

/** Safe, secret-free error text for the log/UI. */
function mailErrorText_(err) {
  if (err instanceof AppError_) return String(err.message || err.code).slice(0, 300);
  var m = String((err && err.message) || '');
  if (/too many times|quota|limit/i.test(m)) return 'Google daily email limit reached. Try again tomorrow.';
  if (/invalid email|recipient/i.test(m)) return 'Google rejected one of the email addresses.';
  if (/attachment|size/i.test(m)) return 'Google rejected the attachments (too large or not allowed).';
  return 'Google could not send this email (' + String((err && err.name) || 'Error').slice(0, 40) + ').';
}

/* ===================== Context helpers ===================== */

/** Resolve project + optional task (must belong to the caller and to each other). */
function emailContext_(ss, projectTaskId, projectId) {
  var project = findProject_(loadProjects_(ss).rows, projectId);
  if (project.deleted_at) fail_(ERR.NOT_FOUND, 'Project not found.');
  var ptRows = loadPTasks_(ss).rows;
  var task = null;
  if (projectTaskId) {
    task = findPTask_(ptRows, projectTaskId);
    if (task.project_id !== project.project_id || task.deleted_at) fail_(ERR.NOT_FOUND, 'Project task not found.');
  }
  return { project: project, task: task, tasks: ptRows.filter(function (t) { return t.project_id === project.project_id && !t.archived_at && !t.deleted_at; }) };
}

/** Entities whose files/links may be used in this email. */
function emailEntities_(ec) {
  var keys = [['project', ec.project.project_id]];
  if (ec.task) keys.unshift(['project_task', ec.task.project_task_id]);
  return keys;
}

function emailDocCandidates_(ss, ec) {
  var docs = {};
  loadDocs_(ss).rows.forEach(function (d) { docs[d.document_id] = d; });
  var out = [], seen = {};
  var ents = emailEntities_(ec);
  loadLinks_(ss).rows.forEach(function (l) {
    if (l.archived_at) return;
    var hit = ents.some(function (e) { return l.entity_type === e[0] && l.entity_id === e[1]; });
    var d = docs[l.document_id];
    if (!hit || !d || d.archived_at || d.state !== 'ready' || seen[d.document_id]) return;
    seen[d.document_id] = true;
    out.push({ row: d, source: l.entity_type });
  });
  return out;
}

function emailLinkCandidates_(ss, ec, docCands) {
  var out = [];
  emailEntities_(ec).forEach(function (e) {
    refsFor_(ss, e[0], e[1]).forEach(function (r) { if (r.url) out.push({ id: r.id, label: r.label, url: r.url, source: e[0] }); });
  });
  // Saved web-link "documents" are offered as links (they cannot be attached as files).
  docCands.forEach(function (c) {
    var d = c.row;
    if (d.external_url && !d.drive_file_id && /^https?:\/\/[^\s<>"']+$/i.test(d.external_url)) out.push({ id: d.document_id, label: d.title || d.external_url, url: d.external_url, source: c.source });
  });
  return out;
}

function peopleFor_(ec, contacts) {
  var ids = [];
  var src = ec.task ? [ec.task] : ec.tasks.filter(function (t) { return t.status !== 'cancelled'; });
  src.forEach(function (t) { parseJsonArray_(t.assignee_contact_ids_json).forEach(function (id) { if (ids.indexOf(id) === -1) ids.push(id); }); });
  return ids.map(function (id) { return contacts[id]; }).filter(function (c) { return c && !c.archived_at; });
}

/* ===================== Operations ===================== */

function prepareProjectEmail_(ctx, projectTaskId, projectId, purpose) {
  oneOf_(purpose, EMAIL_PURPOSES, 'Email purpose');
  var ec = emailContext_(ctx.ss, projectTaskId || null, projectId);
  var contacts = contactsById_(ctx.ss);
  var people = peopleFor_(ec, contacts);
  var today = localNow_().date;
  var st = projectStats_(ec.project, ec.tasks, today);
  var text = emailDraftText_(purpose, { project: ec.project, task: ec.task, people: people, counts: st, progress: st.progress,
    senderName: (ctx.settings && ctx.settings.display_name) || '' });
  var to = [];
  people.forEach(function (c) { var e = normalizeEmail_(c.email); if (e && looksLikeEmail_(e) && e !== ctx.identity.email && to.indexOf(e) === -1) to.push(e); });
  var docCands = emailDocCandidates_(ctx.ss, ec);
  var availableDocs = docCands.filter(function (c) { return c.row.drive_file_id; }).map(function (c) {
    var d = c.row;
    var sharing = sharingStatus_(d.drive_file_id);
    return { id: d.document_id, title: d.title || d.original_filename, filename: d.original_filename || '', sizeBytes: d.size_bytes || 0,
      mimeType: d.mime_type || '', source: c.source, sharing: sharing,
      sharingNote: sharing === 'private' ? 'private: recipients may not be able to open the link (the file itself is attached)' :
        sharing === 'link_shared' ? 'shared by link' : 'sharing unknown' };
  });
  return {
    projectId: ec.project.project_id, projectTaskId: ec.task ? ec.task.project_task_id : '', purpose: purpose, purposeLabel: PURPOSE_LABELS[purpose],
    to: to, cc: [], bcc: [], subject: text.subject, body: text.body,
    missingEmail: people.filter(function (c) { return !c.email; }).map(function (c) { return c.name; }),
    linkIds: [], docIds: [], availableLinks: emailLinkCandidates_(ctx.ss, ec, docCands), availableDocs: availableDocs,
    maxAttachmentBytes: EMAIL_LIMITS.ATTACH_BYTES, recipientsMax: EMAIL_LIMITS.RECIPIENTS,
    note: 'Sending uses your own Gmail account. Sharing settings of your files are never changed.'
  };
}

/** Validate a draft from the composer (pure apart from lookups done by the caller). */
function validateEmailDraft_(draft) {
  var d = whitelist_(draft, EMAIL_DRAFT_FIELDS, 'Email');
  if (d.confirm !== true) fail_(ERR.VALIDATION, 'Please review the email and press Send to confirm.');
  var out = {
    projectId: typeof d.projectId === 'string' ? d.projectId : '',
    projectTaskId: typeof d.projectTaskId === 'string' ? d.projectTaskId : '',
    purpose: oneOf_(d.purpose, EMAIL_PURPOSES, 'Email purpose'),
    to: parseRecipients_(d.to, 'To'), cc: parseRecipients_(d.cc, 'Cc'), bcc: parseRecipients_(d.bcc, 'Bcc'),
    subject: cleanText_(d.subject, { label: 'Subject', required: true, max: EMAIL_LIMITS.SUBJECT }),
    body: cleanText_(d.body, { label: 'Message', required: true, max: EMAIL_LIMITS.BODY, multiline: true }),
    linkIds: projectIdList_(d.linkIds, 'Links', EMAIL_LIMITS.LINKS),
    docIds: projectIdList_(d.docIds, 'Attachments', EMAIL_LIMITS.ATTACH_COUNT)
  };
  if (!out.to.length) fail_(ERR.VALIDATION, 'Add at least one recipient in To.');
  if (out.to.length + out.cc.length + out.bcc.length > EMAIL_LIMITS.RECIPIENTS) fail_(ERR.VALIDATION, 'Up to ' + EMAIL_LIMITS.RECIPIENTS + ' recipients per email (To + Cc + Bcc).');
  return out;
}

function appendEmailLog_(ss, row) {
  appendRecords_(openTable_(ss, 'EmailLog'), [row]);
}

/** Fetch one of the caller's own Drive files as a blob (caller's token; read-only). */
function fetchOwnDriveBlob_(ctx, d) {
  var meta;
  try { meta = Drive.Files.get(d.drive_file_id, { fields: 'id,trashed,owners(emailAddress)' }); }
  catch (e) { fail_(ERR.STORAGE_ERROR, '"' + (d.original_filename || d.title) + '" is no longer available in your Drive.'); }
  if (!meta || meta.trashed) fail_(ERR.STORAGE_ERROR, '"' + (d.original_filename || d.title) + '" is in your Drive trash.');
  var owners = (meta.owners || []).map(function (o) { return normalizeEmail_(o.emailAddress); });
  if (owners.indexOf(ctx.identity.email) === -1) fail_(ERR.VALIDATION, 'Only files you own can be attached.');
  var res = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(d.drive_file_id) + '?alt=media', {
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true
  });
  if (!res || res.getResponseCode() !== 200) fail_(ERR.STORAGE_ERROR, '"' + (d.original_filename || d.title) + '" could not be read from your Drive.', true);
  var blob = res.getBlob();
  if (!blob) fail_(ERR.STORAGE_ERROR, '"' + (d.original_filename || d.title) + '" could not be read from your Drive.', true);
  if (blob.setName) blob.setName(d.original_filename || d.title || 'attachment');
  return blob;
}

function sendProjectEmail_(ctx, draft, requestId) {
  validRequestId_(requestId);
  var v = validateEmailDraft_(draft);
  var ec = emailContext_(ctx.ss, v.projectTaskId || null, v.projectId);
  var docCands = emailDocCandidates_(ctx.ss, ec);
  var docById = {};
  docCands.forEach(function (c) { docById[c.row.document_id] = c.row; });
  var docs = v.docIds.map(function (id) {
    var d = docById[id];
    if (!d) fail_(ERR.NOT_FOUND, 'One of the attachments is not linked to this project or task.');
    if (!d.drive_file_id) fail_(ERR.VALIDATION, '"' + (d.title || 'This link') + '" is a web link; add it under Links instead.');
    return d;
  });
  var declared = 0;
  docs.forEach(function (d) { declared += Number(d.size_bytes) || 0; });
  if (declared > EMAIL_LIMITS.ATTACH_BYTES) fail_(ERR.VALIDATION, 'Attachments are larger than 20 MB in total. Remove some files or share links instead.');
  var linkCands = emailLinkCandidates_(ctx.ss, ec, docCands);
  var links = v.linkIds.map(function (id) {
    var l = linkCands.filter(function (x) { return x.id === id; })[0];
    if (!l) fail_(ERR.NOT_FOUND, 'One of the links is not part of this project or task.');
    return l;
  });
  var body = v.body;
  if (links.length) body += '\n\nLinks:\n' + links.map(function (l) { return '- ' + l.label + ': ' + l.url; }).join('\n');
  var senderName = cleanText_(String((ctx.settings && ctx.settings.display_name) || ''), { max: 80 });
  var logId = newId_();
  var payload = { p: ec.project.project_id, t: ec.task ? ec.task.project_task_id : '', u: v.purpose, to: v.to, cc: v.cc, bcc: v.bcc, s: v.subject, b: body, d: v.docIds };
  return withUserLock_(function () {
    return runJournaled_(ctx.ss, requestId, 'sendProjectEmail', payload, function () {
      var logBase = {
        email_log_id: logId, project_id: ec.project.project_id, project_task_id: ec.task ? ec.task.project_task_id : '', purpose: v.purpose,
        to_json: JSON.stringify(v.to), cc_json: JSON.stringify(v.cc), bcc_json: JSON.stringify(v.bcc), subject: v.subject,
        attachment_refs_json: JSON.stringify(docs.map(function (d) { return { id: d.document_id, filename: d.original_filename || d.title }; })),
        link_refs_json: JSON.stringify(links.map(function (l) { return { id: l.id, label: l.label, url: l.url }; })),
        sent_at: '', request_id: requestId
      };
      try {
        var remaining = MailApp.getRemainingDailyQuota();
        if (typeof remaining === 'number' && remaining < v.to.length + v.cc.length + v.bcc.length) {
          fail_(ERR.QUOTA, 'Your Google daily email limit is reached (' + Math.max(0, remaining) + ' left). Try again tomorrow.', true);
        }
        var blobs = [], total = 0;
        docs.forEach(function (d) {
          var b = fetchOwnDriveBlob_(ctx, d);
          total += (b.getBytes ? b.getBytes().length : 0);
          if (total > EMAIL_LIMITS.ATTACH_BYTES) fail_(ERR.VALIDATION, 'Attachments are larger than 20 MB in total.');
          blobs.push(b);
        });
        var msg = { to: v.to.join(','), subject: v.subject, body: body };
        if (v.cc.length) msg.cc = v.cc.join(',');
        if (v.bcc.length) msg.bcc = v.bcc.join(',');
        if (blobs.length) msg.attachments = blobs;
        if (senderName) msg.name = senderName;
        MailApp.sendEmail(msg);
      } catch (err) {
        var text = mailErrorText_(err);
        try { appendEmailLog_(ctx.ss, Object.assign({}, logBase, { status: 'failed', error: text, sent_at: nowIso_() })); } catch (e) { /* log is secondary */ }
        auditLog_(ctx.ss, 'project_email', logId, 'send_failed', null, { purpose: v.purpose }, requestId);
        if (err instanceof AppError_) throw err;
        fail_(/limit/.test(text) ? ERR.QUOTA : ERR.STORAGE_ERROR, text + ' Nothing was sent.', true);
      }
      // The email is out: from here on nothing may throw (a retry must not send again).
      var sentAt = nowIso_();
      try { appendEmailLog_(ctx.ss, Object.assign({}, logBase, { status: 'sent', error: '', sent_at: sentAt })); } catch (e2) { /* log is secondary */ }
      auditLog_(ctx.ss, 'project_email', logId, 'sent', null, { purpose: v.purpose, recipients: v.to.length + v.cc.length + v.bcc.length }, requestId);
      return { entityId: logId, result: { status: 'sent', emailLogId: logId, sentAt: sentAt, recipients: v.to.length + v.cc.length + v.bcc.length, attachments: docs.length } };
    }, { entityId: logId, recover: function () {
      var hit = readAll_(openTable_(ctx.ss, 'EmailLog')).filter(function (r) { return r.request_id === requestId && r.status === 'sent'; })[0];
      return hit ? { status: 'sent', emailLogId: hit.email_log_id, sentAt: hit.sent_at, recipients: null, attachments: null } : null;
    } });
  });
}

function listEmailLog_(ctx, projectId) {
  var project = findProject_(loadProjects_(ctx.ss).rows, projectId);
  var titles = {};
  loadPTasks_(ctx.ss).rows.forEach(function (t) { if (t.project_id === project.project_id) titles[t.project_task_id] = t.title; });
  var items = readAll_(openTable_(ctx.ss, 'EmailLog')).filter(function (r) { return r.project_id === project.project_id; })
    .sort(function (a, b) { return (a.sent_at || '') < (b.sent_at || '') ? 1 : -1; })
    .map(function (r) {
      return {
        id: r.email_log_id, projectTaskId: r.project_task_id || '', taskTitle: titles[r.project_task_id] || '', purpose: r.purpose,
        purposeLabel: PURPOSE_LABELS[r.purpose] || r.purpose, to: parseJsonArray_(r.to_json), cc: parseJsonArray_(r.cc_json),
        bcc: parseJsonArray_(r.bcc_json), subject: r.subject,
        attachments: parseJsonArray_(r.attachment_refs_json).map(function (a) { return a && a.filename ? String(a.filename) : ''; }),
        links: parseJsonArray_(r.link_refs_json).map(function (l) { return { label: l && l.label ? String(l.label) : '', url: l && /^https?:\/\/[^\s<>"']+$/i.test(l.url) ? l.url : '' }; }),
        status: r.status, error: r.error || '', sentAt: r.sent_at
      };
    });
  return { items: items, total: items.length };
}

/* ---------- Public endpoints ---------- */
function prepareProjectEmail(projectTaskId, projectId, purpose) {
  return respond_(null, function () { return prepareProjectEmail_(requireWorkspace_(), projectTaskId || null, projectId, purpose); });
}
function sendProjectEmail(draft, requestId) {
  return respond_(requestId, function () { return sendProjectEmail_(requireWorkspace_(), draft, requestId); });
}
function listEmailLog(projectId) {
  return respond_(null, function () { return listEmailLog_(requireWorkspace_(), projectId); });
}
