const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const source = name => fs.readFileSync(path.resolve(__dirname, '../..', name), 'utf8');

function server() {
  const values = new Map();
  const props = {
    getProperties: () => Object.fromEntries(values),
    getProperty: key => values.get(key),
    setProperty: (key, value) => values.set(key, value),
    deleteProperty: key => values.delete(key)
  };
  const ctx = vm.createContext({ TextEncoder, TextDecoder });
  vm.runInContext(source('gas/Kucharka.gs').split('const SECURE_HTML_')[0], ctx);
  const user = { id: 'legacy', hash: 'hash1' };
  Object.assign(ctx, {
    lock_: fn => fn(), props_: () => props, tab_: () => null, config_: () => ({ site: 'https://example.test/' }),
    accounts_: () => [user], digest_: text => crypto.createHash('sha256').update(text).digest('base64url'),
    random_: () => crypto.randomBytes(32).toString('hex')
  });
  const signIn = rememberDevice => {
    const verifier = 'x'.repeat(43);
    const { code } = ctx.issueGrant_({ id: user.id, version: ctx.digest_(user.hash), display: 'Test' }, ctx.digest_(verifier));
    return ctx.dispatch_({ action: 'exchange', verifier, code, rememberDevice });
  };
  return { ctx, signIn, user, values, props };
}

test('Browser keeps the 12 hour expiry, mobile gets a separate revocable grant', () => {
  const { ctx, signIn, user, values } = server();
  const web = signIn(false);
  assert(!web.device);
  assert(Math.abs(web.expires - Date.now() - 12 * 3600000) < 2000);
  const phone = signIn(true);
  assert.match(phone.device, /^[a-f0-9]{64}$/);
  assert(!JSON.stringify([...values]).includes(phone.device));
  values.delete('session:' + ctx.digest_(phone.token));
  const resumed = ctx.dispatch_({ action: 'resume', device: phone.device });
  assert.equal(ctx.authorize_(resumed.token).id, user.id);
  ctx.dispatch_({ action: 'forget-device', device: phone.device });
  assert.throws(() => ctx.resumeDevice_(phone.device), { publicCode: 'AUTH' });
  assert.throws(() => ctx.authorize_(resumed.token), { publicCode: 'AUTH' });
  assert.equal(ctx.authorize_(web.token).id, user.id);
});

test('Changed password and revoked account invalidate access', () => {
  const { ctx, user, props, signIn } = server();
  const first = signIn(true);
  user.hash = 'changed';
  assert.throws(() => ctx.resumeDevice_(first.device), { publicCode: 'AUTH' });
  assert.throws(() => ctx.authorize_(first.token), { publicCode: 'AUTH' });
  const second = signIn(true);
  ctx.revokeSessions_(props, user.id);
  assert.throws(() => ctx.resumeDevice_(second.device), { publicCode: 'AUTH' });
  assert.throws(() => ctx.authorize_(second.token), { publicCode: 'AUTH' });
});

function phone() {
  const bridge = {
    postMessage: message => bridge.onmessage({ data: JSON.stringify({ id: JSON.parse(message).id, value: '' }) })
  };
  const ctx = vm.createContext({ crypto: crypto.webcrypto, Intl, setTimeout, clearTimeout, clearInterval, Event, EventTarget, console,
    window: { CookbookAndroid: bridge, addEventListener() {}, removeEventListener() {} },
    document: { addEventListener() {}, removeEventListener() {} } });
  for (const file of ['model.js', 'sync.js', 'android/web/device.js', 'android/web/offline.js']) vm.runInContext(source(file), ctx);
  return ctx.window;
}

test('Selective sync sends only index entries for other recipes and hides their progress', () => {
  const { ctx } = server();
  const { CookOffline: O } = phone();
  const records = ['a', 'b'].flatMap(id => [
    { key: 'r:' + id, rev: 5, value: { id, title: 'Food', notes: [{ text: 'private' }], ingredients: [{ name: 'sůl', qty: 1 }] } },
    { key: 'c:' + id, rev: 3, value: { servings: 3 } }
  ]);
  const data = { items: {} };
  O.select(data, false, ['a'], false);
  const rows = ctx.mobileRecords_(records, data.offline);
  assert.equal(rows.length, 3);
  assert.equal(rows[2].value.notes, undefined);
  assert.equal(rows[2].value.ingredients[0].qty, undefined);
  O.merge(data, rows);
  assert.equal(data.items['r:b'].summary, true);
  O.select(data, true, [], false);
  O.merge(data, ctx.mobileRecords_(records, data.offline));
  assert.equal(data.items['r:b'].value.notes[0].text, 'private');
  O.merge(data, ctx.mobileRecords_(rows, { ids: [] }));
  assert(!data.items['r:a'].summary);
  data.items['c:b'].draft = { value: { servings: 2 } };
  O.select(data, false, [], false);
  assert(data.items['r:a'].summary);
  assert(!data.items['c:a']);
  assert(!data.items['r:b'].summary);
  assert(data.offline.ids.includes('b'));
  O.merge(data, [{ key: 'r:b', rev: 6, value: null }]);
  assert.equal(data.items['r:b'].value, null);
});

test('Offline changes survive a failed upload, retry idempotently and detect conflicts', async () => {
  const { CookOffline: { OfflineStore } } = phone();
  let db = { items: {} }, attempts = 0, operation;
  const ledger = async (_, update) => { if (update) update(db); return db; };
  const api = { request: async (_, { entries }) => {
    attempts++;
    if (attempts === 1) { operation = entries[0].op; throw new Error('offline'); }
    assert.equal(entries[0].op, operation);
    return [{ ...entries[0], rev: 2, conflict: true, value: { id: 'a', title: 'server' } }];
  } };
  const store = new OfflineStore('sandbox', api, ledger);
  store.schedule = store.prepareMedia = () => {};
  await store.set('r:a', { id: 'a', title: 'local' });
  assert(store.selection.ids.includes('a'));
  await assert.rejects(() => store.flush());
  assert.equal(store.pending, 1);
  await store.flush();
  assert.equal(store.conflicts.length, 1);
  assert.equal(store.get('r:a').title, 'local');
  await store.resolve('r:a', false);
  assert.equal(store.get('r:a').title, 'server');
  await store.select(false, []);
  await assert.rejects(() => store.set('r:a', { id: 'a', title: 'unsafe' }));
  store.close();
});

test('Concurrent requests share a refresh and do not send a stale token', async () => {
  const { CookDevice } = phone();
  let count = 0;
  const api = { accountId: 'legacy', request: async action => {
    if (action !== 'resume') return api.token;
    count++;
    return { token: 'new', accountId: 'legacy', expires: Date.now() + 600000 };
  } };
  CookDevice.attach(api, { expires: 0, device: 'xx' }, () => true);
  const values = await Promise.all(['load', 'save', 'media-read'].map(action => api.request(action)));
  assert.equal(count, 1);
  assert(values.every(value => value === 'new'));
});
