import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mode, enable, disable, tryUnlock } from '../www/js/quickunlock.js';

const memStorage = (init = {}) => {
  const m = { ...init };
  return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } };
};
// תוסף מזויף: שומר ערכים בזיכרון ורושם כל קריאה
const fakeBio = ({ secureError, setError, dataError } = {}) => {
  const store = {};
  const calls = [];
  return {
    calls,
    store,
    async deleteData({ key }) { calls.push(['deleteData', key]); delete store[key]; },
    async setData(o) { calls.push(['setData', o.key, o.accessControl]); if (setError) throw setError; store[o.key] = o.value; },
    async getData({ key }) { calls.push(['getData', key]); if (dataError) throw dataError; return { value: store[key] }; },
    async getSecureData(o) { calls.push(['getSecureData', o.key]); this.secureOptions = o; if (secureError) throw secureError; return { value: store[o.key] }; },
    async isDataSaved({ key }) { return { isSaved: key in store }; }
  };
};
const fakeVault = ({ bad, error } = {}) => ({
  opened: [],
  async unlock(id, pass) { if (error) throw error; if (bad) throw new Error('bad-pass'); this.opened.push([id, pass]); }
});

test('mode is password when nothing or something foreign is stored', () => {
  assert.equal(mode('v1', memStorage()), 'password');
  assert.equal(mode('v1', memStorage({ 'megira-unlock:v1': 'banana' })), 'password');
});

test('enabling face id replaces any old item and stores it behind biometry', async () => {
  const bio = fakeBio(), storage = memStorage();
  await enable('v1', 'faceid', 'pw', { bio, storage });
  assert.deepEqual(bio.calls, [['deleteData', 'megira-vault:v1'], ['setData', 'megira-vault:v1', 1]]);
  assert.equal(mode('v1', storage), 'faceid');
});

test('enabling no-lock stores the item without biometry', async () => {
  const bio = fakeBio(), storage = memStorage();
  await enable('v1', 'open', 'pw', { bio, storage });
  assert.deepEqual(bio.calls.at(-1), ['setData', 'megira-vault:v1', 0]);
  assert.equal(mode('v1', storage), 'open');
});

test('a failed save leaves the mode unchanged', async () => {
  const bio = fakeBio({ setError: new Error('keychain') }), storage = memStorage();
  await assert.rejects(enable('v1', 'faceid', 'pw', { bio, storage }));
  assert.equal(mode('v1', storage), 'password');
});

test('face id unlock opens the vault with the stored passphrase', async () => {
  const bio = fakeBio(), storage = memStorage(), vault = fakeVault();
  await enable('v1', 'faceid', 'pw', { bio, storage });
  assert.equal(await tryUnlock('v1', { bio, vault, storage }), 'ok');
  assert.deepEqual(vault.opened, [['v1', 'pw']]);
  assert.ok(bio.calls.some(c => c[0] === 'getSecureData'));
});

test('no-lock unlock reads without biometry', async () => {
  const bio = fakeBio(), storage = memStorage(), vault = fakeVault();
  await enable('v1', 'open', 'pw', { bio, storage });
  assert.equal(await tryUnlock('v1', { bio, vault, storage }), 'ok');
  assert.ok(bio.calls.some(c => c[0] === 'getData'));
  assert.ok(!bio.calls.some(c => c[0] === 'getSecureData'));
});

test('cancelling face id keeps the mode and the item', async () => {
  const bio = fakeBio({ secureError: Object.assign(new Error('User canceled biometric authentication'), { code: '16' }) });
  const storage = memStorage();
  await enable('v1', 'faceid', 'pw', { bio, storage });
  assert.equal(await tryUnlock('v1', { bio, vault: fakeVault(), storage }), 'cancel');
  assert.equal(mode('v1', storage), 'faceid');
  assert.equal(bio.store['megira-vault:v1'], 'pw');
});

test('a stale passphrase resets quick unlock', async () => {
  const bio = fakeBio(), storage = memStorage();
  await enable('v1', 'faceid', 'old', { bio, storage });
  assert.equal(await tryUnlock('v1', { bio, vault: fakeVault({ bad: true }), storage }), 'reset');
  assert.equal(mode('v1', storage), 'password');
  assert.equal(bio.store['megira-vault:v1'], undefined);
});

test('an invalidated keychain item (new face enrolled) resets quick unlock', async () => {
  const bio = fakeBio({ secureError: Object.assign(new Error('Item not found'), { code: '21' }) });
  const storage = memStorage();
  await enable('v1', 'faceid', 'pw', { bio, storage });
  assert.equal(await tryUnlock('v1', { bio, vault: fakeVault(), storage }), 'reset');
  assert.equal(mode('v1', storage), 'password');
});

test('password mode does not touch the plugin', async () => {
  const bio = fakeBio();
  assert.equal(await tryUnlock('v1', { bio, vault: fakeVault(), storage: memStorage() }), 'none');
  assert.deepEqual(bio.calls, []);
});

test('disable clears the mode even when deleting the item fails', async () => {
  const storage = memStorage({ 'megira-unlock:v1': 'open' });
  const bio = { async deleteData() { throw new Error('gone'); } };
  await disable('v1', { bio, storage });
  assert.equal(mode('v1', storage), 'password');
});

// סריקת Face ID שנכשלה, תקלה זמנית או שגיאה לא מוכרת לא מוחקות את הסיסמה השמורה: אולי היא העותק היחיד
for (const [label, opts] of [
  ['a face that does not match (code 10)', { secureError: Object.assign(new Error('Authentication failed'), { code: '10' }) }],
  ['an unknown keychain error (code 0)', { secureError: Object.assign(new Error('OSStatus -25308'), { code: '0' }) }]
]) {
  test(`${label} keeps face id and the stored passphrase`, async () => {
    const bio = fakeBio(opts), storage = memStorage();
    await enable('v1', 'faceid', 'pw', { bio, storage });
    assert.equal(await tryUnlock('v1', { bio, vault: fakeVault(), storage }), 'error');
    assert.equal(mode('v1', storage), 'faceid');
    assert.equal(bio.store['megira-vault:v1'], 'pw');
  });
}

test('a storage error while opening the vault keeps the stored passphrase', async () => {
  const bio = fakeBio(), storage = memStorage();
  await enable('v1', 'open', 'pw', { bio, storage });
  const error = new Error('Connection to Indexed Database server lost. Refresh the page to try again');
  assert.equal(await tryUnlock('v1', { bio, vault: fakeVault({ error }), storage }), 'error');
  assert.equal(mode('v1', storage), 'open');
  assert.equal(bio.store['megira-vault:v1'], 'pw');
});

test('a missing item without an error code (no-lock mode) resets quick unlock', async () => {
  const bio = fakeBio({ dataError: new Error('Item not found') }), storage = memStorage({ 'megira-unlock:v1': 'open' });
  assert.equal(await tryUnlock('v1', { bio, vault: fakeVault(), storage }), 'reset');
  assert.equal(mode('v1', storage), 'password');
});

test('the face id prompt has no passcode button, since the app has its own password field', async () => {
  const bio = fakeBio(), storage = memStorage();
  await enable('v1', 'faceid', 'pw', { bio, storage });
  await tryUnlock('v1', { bio, vault: fakeVault(), storage });
  assert.equal(bio.secureOptions.fallbackTitle, '');
});
