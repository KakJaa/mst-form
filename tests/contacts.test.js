'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { loadApp, wire } = require('./harness/load');

const rid = () => crypto.randomUUID();
const ok = (r) => { r = wire(r); assert.equal(r.ok, true, JSON.stringify(r.error)); return r.data; };
const err = (r) => { r = wire(r); assert.equal(r.ok, false, 'expected an error'); return r.error; };

function ready() {
  const ctx = loadApp();
  ok(ctx.app.provisionWorkspace(wire({ displayName: 'Aisyah' }), rid()));
  return ctx;
}
const contactRows = (world, user) => {
  const ss = world.spreadsheets[world.userProps[user || 'alice@example.com'].LP_SPREADSHEET_ID];
  return ss.sheets.find((s) => s.name === 'Contacts').lastRow() - 1;
};

test('create contact: validation and normalized email', () => {
  const { app } = ready();
  assert.equal(err(app.saveContact(wire({ name: '' }), rid())).code, 'VALIDATION');
  assert.equal(err(app.saveContact(wire({ name: 'X', email: 'not-an-email' }), rid())).code, 'VALIDATION');
  assert.equal(err(app.saveContact(wire({ name: 'X', email: 'a@b.com, c@d.com' }), rid())).code, 'VALIDATION', 'no header-injection style lists');
  assert.equal(err(app.saveContact(wire({ name: 'X', phone: '<script>' }), rid())).code, 'VALIDATION');
  assert.equal(err(app.saveContact(wire({ name: 'X', role: 'r', accessLevel: 'editor' }), rid())).code, 'VALIDATION', 'no access fields exist');
  const r = ok(app.saveContact(wire({ name: 'Dr Lim', email: '  Lim.W@Hospital.gov.my ', organization: 'HKL', department: 'Dietetik', role: 'Dietitian', phone: '+60 3-1234 5678' }), rid()));
  assert.equal(r.status, 'created');
  assert.equal(r.contact.email, 'lim.w@hospital.gov.my');
  assert.equal(r.contact.isMe, false);
  assert.equal(r.contact.organization, 'HKL');
  const noEmail = ok(app.saveContact(wire({ name: 'Porter (no email)' }), rid()));
  assert.equal(noEmail.status, 'created');
  assert.equal(noEmail.contact.email, '');
});

test('duplicate email returns the existing contact (no duplicate row); update clash is rejected', () => {
  const { app, world } = ready();
  const a = ok(app.saveContact(wire({ name: 'Farid', email: 'farid@example.com' }), rid())).contact;
  const dup = ok(app.saveContact(wire({ name: 'Farid Again', email: 'FARID@example.com' }), rid()));
  assert.equal(dup.status, 'existing');
  assert.equal(dup.contact.id, a.id);
  assert.equal(dup.contact.name, 'Farid', 'existing contact is not overwritten');
  assert.equal(contactRows(world), 1);
  const b = ok(app.saveContact(wire({ name: 'Siti', email: 'siti@example.com' }), rid())).contact;
  assert.equal(err(app.saveContact(wire({ name: 'Siti', email: 'farid@example.com' }), rid(), b.id, b.version)).code, 'CONFLICT');
  const upd = ok(app.saveContact(wire({ name: 'Siti Aminah', email: 'siti@example.com', role: 'Lead' }), rid(), b.id, b.version)).contact;
  assert.equal(upd.name, 'Siti Aminah');
  assert.equal(upd.version, 2);
  assert.equal(err(app.saveContact(wire({ name: 'stale' }), rid(), b.id, 1)).code, 'CONFLICT');
});

test('archive / reactivate; archived email can be reused; reactivation clash rejected; search', () => {
  const { app, world } = ready();
  const a = ok(app.saveContact(wire({ name: 'Farid', email: 'farid@example.com', organization: 'KKM' }), rid())).contact;
  const arch = ok(app.archiveContact(a.id, a.version, rid()));
  assert.equal(arch.contact.archived, true);
  assert.equal(ok(app.listContacts(wire({}))).items.length, 0);
  assert.equal(ok(app.listContacts(wire({ includeArchived: true }))).items.length, 1);
  assert.equal(err(app.saveContact(wire({ name: 'x' }), rid(), a.id, arch.contact.version)).code, 'VALIDATION', 'reactivate before editing');
  const again = ok(app.saveContact(wire({ name: 'Farid (new)', email: 'farid@example.com' }), rid()));
  assert.equal(again.status, 'created', 'archived contacts do not block a new one');
  assert.equal(contactRows(world), 2);
  assert.equal(err(app.reactivateContact(a.id, arch.contact.version, rid())).code, 'CONFLICT');
  ok(app.saveContact(wire({ name: 'Siti', email: 'siti@example.com', department: 'Pemakanan' }), rid()));
  assert.deepEqual(ok(app.listContacts(wire({ search: 'pemakanan' }))).items.map((c) => c.name), ['Siti']);
  assert.deepEqual(ok(app.listContacts(wire({ search: 'FARID' }))).items.map((c) => c.name), ['Farid (new)']);
  assert.equal(err(app.listContacts(wire({ bogus: 1 }))).code, 'VALIDATION');
});

test('ensureMeContact creates once, flags an existing contact with my email, sorts first', () => {
  const { app, world } = ready();
  ok(app.saveContact(wire({ name: 'Zed', email: 'zed@example.com' }), rid()));
  const m1 = ok(app.ensureMeContact(rid()));
  assert.equal(m1.status, 'created');
  assert.equal(m1.contact.isMe, true);
  assert.equal(m1.contact.email, 'alice@example.com');
  assert.equal(m1.contact.name, 'Aisyah', 'uses the display name');
  const m2 = ok(app.ensureMeContact(rid()));
  assert.equal(m2.status, 'existing');
  assert.equal(m2.contact.id, m1.contact.id);
  ok(app.ensureMeContact());
  assert.equal(contactRows(world), 2);
  assert.equal(ok(app.listContacts(wire({}))).items[0].isMe, true);
  // second account: an existing contact with my email is flagged instead of duplicated
  world.currentUser = 'bob@example.com';
  ok(app.provisionWorkspace(wire({ displayName: 'Bob' }), rid()));
  const pre = ok(app.saveContact(wire({ name: 'Bob B', email: 'zzz@example.com' }), rid())).contact;
  ok(app.saveContact(wire({ name: 'Bob B', email: 'bob@example.com' }), rid(), pre.id, pre.version));
  const m3 = ok(app.ensureMeContact(rid()));
  assert.equal(m3.status, 'existing');
  assert.equal(m3.contact.id, pre.id);
  assert.equal(m3.contact.isMe, true);
});

test('two-account isolation: B cannot read or edit A\'s contacts', () => {
  const { app, world } = ready();
  const a = ok(app.saveContact(wire({ name: 'Alice private contact', email: 'priv@example.com' }), rid())).contact;
  world.currentUser = 'bob@example.com';
  ok(app.provisionWorkspace(wire({ displayName: 'Bob' }), rid()));
  assert.equal(ok(app.listContacts(wire({}))).items.length, 0);
  assert.equal(err(app.getContact(a.id)).code, 'NOT_FOUND');
  assert.equal(err(app.saveContact(wire({ name: 'hijack' }), rid(), a.id, 1)).code, 'NOT_FOUND');
  assert.equal(err(app.archiveContact(a.id, 1, rid())).code, 'NOT_FOUND');
  // B creating the same email gets their own new contact, not A's
  const b = ok(app.saveContact(wire({ name: 'Mine', email: 'priv@example.com' }), rid()));
  assert.equal(b.status, 'created');
  assert.notEqual(b.contact.id, a.id);
  // B cannot assign A's contact to a task
  const p = ok(app.saveProject(wire({ name: 'B project' }), rid())).project;
  assert.equal(err(app.saveProjectTask(p.id, wire({ title: 't', assigneeContactIds: [a.id] }), rid())).code, 'VALIDATION');
});
