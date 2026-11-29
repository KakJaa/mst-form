'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { loadApp, wire } = require('./harness/load');

const rid = () => crypto.randomUUID();
const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), crypto.randomBytes(200)]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), crypto.randomBytes(100)]);
const EXE = Buffer.concat([Buffer.from('MZ'), crypto.randomBytes(200)]);
const meta = (name, buf, mime, extra) => wire(Object.assign({ filename: name, mimeType: mime || 'application/pdf', size: buf.length }, extra || {}));

function ready() {
  const ctx = loadApp();
  const r = wire(ctx.app.provisionWorkspace(wire({ displayName: 'Aisyah' }), rid()));
  assert.equal(r.ok, true, JSON.stringify(r.error));
  const trip = wire(ctx.app.saveActivity(wire({ title: 'Travel to Penang', startDate: '2027-02-15', endDate: '2027-02-17', allDay: true }), rid())).data.activity;
  return Object.assign(ctx, { trip });
}
const up = (app, name, buf, extra, id) => wire(app.uploadDocument(meta(name, buf, extra && extra.mimeType, extra), buf.toString('base64'), id || rid()));

test('pure: filename sanitizing, extensions, signatures, money parsing', () => {
  const { app } = loadApp();
  assert.equal(app.sanitizeFilename_('../../etc/passwd'), 'passwd');
  assert.equal(app.sanitizeFilename_('C:\\Users\\x\\Surat Mesyuarat?.pdf'), 'Surat Mesyuarat_.pdf');
  assert.equal(app.sanitizeFilename_('...hidden.pdf'), 'hidden.pdf');
  assert.equal(app.fileExtension_('a.b.PDF'), 'pdf');
  assert.equal(app.signatureMatches_('pdf', Array.from(PDF)), true);
  assert.equal(app.signatureMatches_('pdf', Array.from(EXE)), false);
  assert.equal(app.parseMoneyMinor_('12.50', 'MYR'), 1250);
  assert.equal(app.parseMoneyMinor_('1,234.5', 'MYR'), 123450);
  assert.equal(app.parseMoneyMinor_('0', 'MYR'), 0);
  assert.equal(app.parseMoneyMinor_('', 'MYR'), null);
  assert.equal(app.parseMoneyMinor_('500', 'JPY'), 500);
  assert.equal(app.parseMoneyMinor_('1.234', 'KWD'), 1234);
  assert.throws(() => app.parseMoneyMinor_('12.345', 'MYR'), (e) => e.code === 'VALIDATION');
  assert.throws(() => app.parseMoneyMinor_('5.5', 'JPY'), (e) => e.code === 'VALIDATION');
  assert.throws(() => app.parseMoneyMinor_('-3', 'MYR'), (e) => e.code === 'VALIDATION');
  assert.equal(app.formatMoneyMinor_(123450, 'MYR'), '1,234.50');
});

test('upload PDF linked to an activity: private Drive file in Documents/YYYY-MM, metadata row, open link', () => {
  const { app, world, trip } = ready();
  const r = up(app, 'Surat_Mesyuarat.pdf', PDF, { linkType: 'activity', linkId: trip.id, documentType: 'Meeting letter', referenceNo: 'KKM/2027/01' });
  assert.equal(r.ok, true, JSON.stringify(r.error));
  const d = r.data.document;
  assert.equal(d.filename, 'Surat_Mesyuarat.pdf');
  assert.equal(d.state, 'ready');
  assert.equal(d.links.length, 1);
  assert.equal(r.data.attachments.length, 1);
  const file = Object.values(world.files).find((f) => f.name === 'Surat_Mesyuarat.pdf');
  assert.equal(file.sharing, 'PRIVATE');
  assert.equal(file.owner, 'alice@example.com');
  const month = world.files[file.parentId];
  assert.match(month.name, /^\d{4}-\d{2}$/);
  assert.equal(month.parentId, world.userProps['alice@example.com'].LP_DOCUMENTS_FOLDER_ID);
  const open = wire(app.getDocumentOpenUrl(d.id)).data;
  assert.equal(open.kind, 'file');
  assert.match(open.url, /^https:\/\/drive\.google\.com\//);
  assert.ok(!JSON.stringify(r).includes(file.id), 'Drive file ID never sent to the browser');
  const list = wire(app.listActivities(wire({ month: '2027-02' }))).data;
  assert.equal(list.items[0].attachments.length, 1);
});

test('30 attachments across batches on one trip; duplicate filenames kept separately', () => {
  const { app, world, trip } = ready();
  for (let batch = 0; batch < 3; batch++) {
    for (let i = 0; i < 10; i++) {
      const r = up(app, i === 0 ? 'receipt.pdf' : 'grab_' + batch + '_' + i + '.pdf', PDF, { linkType: 'activity', linkId: trip.id });
      assert.equal(r.ok, true, JSON.stringify(r.error));
    }
  }
  const att = wire(app.listAttachments('activity', trip.id)).data;
  assert.equal(att.length, 30);
  assert.equal(att.filter((d) => d.filename === 'receipt.pdf').length, 3, 'identical filenames do not overwrite');
  assert.equal(world.calls.uploads, 30);
});

test('retry with the same request ID: one file, one row; Drive failure then retry: no duplicate', () => {
  const { app, world, trip } = ready();
  const id = rid();
  const a = up(app, 'invoice.pdf', PDF, { linkType: 'activity', linkId: trip.id }, id);
  const b = up(app, 'invoice.pdf', PDF, { linkType: 'activity', linkId: trip.id }, id);
  assert.equal(a.data.document.id, b.data.document.id);
  assert.equal(world.calls.uploads, 1);
  const id2 = rid();
  world.failNext.driveUpload = true;
  const fail = up(app, 'hotel.pdf', PDF, { linkType: 'activity', linkId: trip.id }, id2);
  assert.equal(fail.ok, false);
  assert.equal(fail.error.retryable, true);
  const retry = up(app, 'hotel.pdf', PDF, { linkType: 'activity', linkId: trip.id }, id2);
  assert.equal(retry.ok, true, JSON.stringify(retry.error));
  assert.equal(wire(app.listAttachments('activity', trip.id)).data.length, 2, 'staged row reused, no duplicate');
  assert.equal(world.calls.uploads, 2);
});

test('orphan reconciliation: file created but row not updated -> retry adopts the existing Drive file', () => {
  const { app, world, trip } = ready();
  const id = rid();
  up(app, 'toll.pdf', PDF, { linkType: 'activity', linkId: trip.id }, id);
  // Simulate crash after Drive create: blank the drive_file_id and mark journal stale-pending.
  const ss = app.SpreadsheetApp.openById(world.userProps['alice@example.com'].LP_SPREADSHEET_ID);
  const docs = app.openTable_(ss, 'Documents');
  const row = app.readAll_(docs).find((d) => d.upload_request_id === id);
  app.updateRecordCells_(docs, row._row, { drive_file_id: '', state: 'pending' });
  const ops = app.openTable_(ss, 'Operations');
  const op = app.readAll_(ops).find((o) => o.request_id === id);
  app.updateRecordCells_(ops, op._row, { state: 'failed' });
  const again = up(app, 'toll.pdf', PDF, { linkType: 'activity', linkId: trip.id }, id);
  assert.equal(again.ok, true, JSON.stringify(again.error));
  assert.equal(again.data.document.state, 'ready');
  assert.equal(world.calls.uploads, 1, 'no second Drive file');
});

test('rejections: wrong type, disguised executable, MIME mismatch, too large, truncated', () => {
  const { app } = ready();
  const bad = (r, re) => { assert.equal(r.ok, false); assert.equal(r.error.code, 'VALIDATION'); if (re) assert.match(r.error.message, re); };
  bad(up(app, 'virus.exe', EXE, { mimeType: 'application/x-msdownload' }), /not allowed/);
  bad(up(app, 'page.html', PDF, { mimeType: 'text/html' }), /not allowed/);
  bad(up(app, 'fake.pdf', EXE), /does not look like/);
  bad(up(app, 'photo.png', PNG, { mimeType: 'application/pdf' }), /does not match/);
  bad(wire(app.uploadDocument(meta('big.pdf', PDF, 'application/pdf', { size: 11 * 1024 * 1024 }), PDF.toString('base64'), rid())), /File size/);
  bad(wire(app.uploadDocument(meta('cut.pdf', PDF, 'application/pdf', { size: PDF.length + 5 }), PDF.toString('base64'), rid())), /incomplete/);
  assert.equal(up(app, 'photo.png', PNG, { mimeType: 'image/png' }).ok, true);
});

test('one document linked to an activity and a task without copying; unlink one keeps the other', () => {
  const { app, world, trip } = ready();
  const other = wire(app.saveTask(wire({ title: 'Claim submission', dueDate: '2027-02-20' }), rid())).data.task;
  const d = up(app, 'approval.pdf', PDF, { linkType: 'activity', linkId: trip.id }).data.document;
  const l = wire(app.linkDocument(d.id, 'task', other.id, rid())).data;
  assert.equal(l.document.links.length, 2);
  assert.equal(wire(app.linkDocument(d.id, 'task', other.id, rid())).data.document.links.length, 2, 'no duplicate active link');
  assert.equal(world.calls.uploads, 1);
  const u = wire(app.unlinkDocument(d.id, 'activity', trip.id, rid())).data;
  assert.equal(u.document.links.length, 1);
  assert.equal(wire(app.listAttachments('task', other.id)).data.length, 1);
  assert.equal(wire(app.listAttachments('activity', trip.id)).data.length, 0);
  assert.equal(wire(app.unlinkDocument(d.id, 'activity', trip.id, rid())).error.code, 'NOT_FOUND');
});

test('document-only entry (no activity) and links to any web address', () => {
  const { app, trip } = ready();
  const solo = up(app, 'Certificate.pdf', PDF, { documentType: 'Certificate', documentDate: '2027-03-01' });
  assert.equal(solo.ok, true);
  assert.equal(solo.data.document.links.length, 0);
  assert.equal(wire(app.getBootstrap()).data.workspace.taskCount, 0, 'document-only entry is not a task');
  const link = wire(app.addLinkDocument(wire({ url: 'https://forms.gle/abc123', title: 'Registration form', linkType: 'activity', linkId: trip.id }), rid())).data;
  assert.equal(link.document.isLink, true);
  assert.equal(link.document.title, 'Registration form');
  assert.equal(wire(app.getDocumentOpenUrl(link.document.id)).data.url, 'https://forms.gle/abc123');
  assert.equal(wire(app.addLinkDocument(wire({ url: 'javascript:alert(1)' }), rid())).error.code, 'VALIDATION');
  assert.equal(wire(app.addLinkDocument(wire({ url: 'ftp://x.example' }), rid())).error.code, 'VALIDATION');
});

test('receipt metadata: minor units, null vs zero, currencies kept separate, claim status manual', () => {
  const { app, trip } = ready();
  const d = up(app, 'grab.pdf', PDF, { linkType: 'activity', linkId: trip.id, documentType: 'Receipt', receiptAmount: '23.40', receiptCategory: 'transport' }).data.document;
  assert.equal(d.receiptAmountMinor, 2340);
  assert.equal(d.receiptCurrency, 'MYR');
  assert.equal(d.claimStatus, '', 'uploading a receipt never implies a claim');
  const z = up(app, 'free-parking.pdf', PDF, { documentType: 'Receipt', receiptAmount: '0' }).data.document;
  assert.equal(z.receiptAmountMinor, 0);
  const n = up(app, 'unknown.pdf', PDF, { documentType: 'Receipt' }).data.document;
  assert.equal(n.receiptAmountMinor, null);
  const sg = wire(app.updateDocument(n.id, wire({ receiptAmount: '15.00', receiptCurrency: 'sgd', claimStatus: 'submitted' }), 1, rid())).data.document;
  assert.equal(sg.receiptAmountMinor, 1500);
  assert.equal(sg.receiptCurrency, 'SGD');
  assert.equal(sg.claimStatus, 'submitted');
  assert.equal(wire(app.updateDocument(n.id, wire({ claimStatus: 'paid' }), 2, rid())).error.code, 'VALIDATION');
  assert.equal(wire(app.updateDocument(n.id, wire({ title: 'x' }), 1, rid())).error.code, 'CONFLICT');
});

test('archive/restore document; tags on documents validated', () => {
  const { app } = ready();
  const tag = wire(app.createTag(wire({ name: 'Receipt' }), rid())).data.tag;
  const d = up(app, 'meal.pdf', PDF, { tagIds: [tag.id] }).data.document;
  assert.deepEqual(d.tagIds, [tag.id]);
  assert.equal(up(app, 'x.pdf', PDF, { tagIds: ['not-a-tag'] }).error.code, 'VALIDATION');
  assert.equal(wire(app.archiveDocument(d.id, 1, rid())).data.document.archived, true);
  assert.equal(wire(app.restoreDocument(d.id, 2, rid())).data.document.archived, false);
});

test('missing Drive file is reported, not faked', () => {
  const { app, world } = ready();
  const d = up(app, 'gone.pdf', PDF).data.document;
  Object.values(world.files).find((f) => f.name === 'gone.pdf').trashed = true;
  const r = wire(app.getDocumentOpenUrl(d.id));
  assert.equal(r.ok, false);
  assert.match(r.error.message, /trash/);
});

test('TWO-ACCOUNT ISOLATION: B cannot open, link, edit or attach to A documents/tasks', () => {
  const { app, world, trip } = ready();
  const d = up(app, 'private.pdf', PDF, { linkType: 'activity', linkId: trip.id }).data.document;
  world.currentUser = 'bob@example.com';
  wire(app.provisionWorkspace(wire({ displayName: 'Bob' }), rid()));
  assert.equal(wire(app.getDocumentOpenUrl(d.id)).error.code, 'NOT_FOUND');
  assert.equal(wire(app.updateDocument(d.id, wire({ title: 'x' }), 1, rid())).error.code, 'NOT_FOUND');
  assert.equal(wire(app.listAttachments('activity', trip.id)).error.code, 'NOT_FOUND');
  assert.equal(up(app, 'b.pdf', PDF, { linkType: 'activity', linkId: trip.id }).error.code, 'NOT_FOUND');
});

test('hand-edited javascript: link in the Sheet is refused on open', () => {
  const { app, world } = ready();
  const d = wire(app.addLinkDocument(wire({ url: 'https://example.com/ok' }), rid())).data.document;
  const ss = app.SpreadsheetApp.openById(world.userProps['alice@example.com'].LP_SPREADSHEET_ID);
  const t = app.openTable_(ss, 'Documents');
  const row = app.readAll_(t).find((x) => x.document_id === d.id);
  app.updateRecordCells_(t, row._row, { external_url: 'javascript:alert(document.cookie)' });
  assert.equal(wire(app.getDocumentOpenUrl(d.id)).error.code, 'VALIDATION');
});
