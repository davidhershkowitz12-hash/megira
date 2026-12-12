// הכספת: כל פריט (פתק, משימה, מייל מיובא...) מוצפן בנפרד ונשמר מקומית.
import { deriveKey, encryptJSON, decryptJSON, randomBytes, b64, ITERATIONS } from './crypto.js';
import * as db from './db.js';

const CHECK = 'megira-vault-ok';
const SETTINGS_ID = '__settings';

let key = null;
let meta = null;
const items = new Map();
let settings = {};
const listeners = new Set();

export const isOpen = () => !!key;
export const current = () => meta;
export const all = () => [...items.values()];
export const get = id => items.get(id);
export const getSettings = () => settings;
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { listeners.forEach(fn => fn()); }

export async function exists(vaultId) {
  return !!(await db.getVault(vaultId));
}

export async function create(vaultId, provider, passphrase) {
  const salt = randomBytes(16);
  const k = await deriveKey(passphrase, salt);
  meta = {
    id: vaultId,
    provider,
    created: Date.now(),
    salt: b64.to(salt),
    iterations: ITERATIONS,
    check: await encryptJSON(k, CHECK)
  };
  await db.putVault(meta);
  key = k;
  items.clear();
  settings = { autoLockMin: 15 };
  await saveSettings({});
  emit();
}

export async function unlock(vaultId, passphrase) {
  const m = await db.getVault(vaultId);
  if (!m) throw new Error('no-vault');
  const k = await deriveKey(passphrase, b64.from(m.salt), m.iterations);
  try {
    if ((await decryptJSON(k, m.check)) !== CHECK) throw 0;
  } catch {
    throw new Error('bad-pass');
  }
  const rows = await db.getRecords(vaultId);
  items.clear();
  settings = { autoLockMin: 15 };
  for (const r of rows) {
    try {
      const v = await decryptJSON(k, r);
      if (r.id === SETTINGS_ID) settings = { ...settings, ...v };
      else items.set(v.id, v);
    } catch { /* רשומה פגומה: מדלגים */ }
  }
  key = k;
  meta = m;
  emit();
}

export function lock() {
  key = null;
  meta = null;
  items.clear();
  settings = {};
  emit();
}

export async function saveSettings(patch) {
  settings = { ...settings, ...patch };
  await db.putRecords(meta.id, [{ id: SETTINGS_ID, box: await encryptJSON(key, settings) }]);
}

export async function save(list) {
  if (!key) throw new Error('locked');
  const arr = Array.isArray(list) ? list : [list];
  const rows = [];
  for (const it of arr) {
    it.updated = Date.now();
    items.set(it.id, it);
    rows.push({ id: it.id, box: await encryptJSON(key, it) });
  }
  await db.putRecords(meta.id, rows);
  emit();
  return arr;
}

export async function remove(id) {
  items.delete(id);
  await db.deleteRecord(meta.id, id);
  emit();
}

const passOk = async (m, pass) => {
  try { return (await decryptJSON(await deriveKey(pass, b64.from(m.salt), m.iterations), m.check)) === CHECK; } catch { return false; }
};
export const verifyPassphrase = pass => passOk(meta, pass);

export async function changePassphrase(oldPass, newPass) {
  const m = await db.getVault(meta.id);
  if (!(await passOk(m, oldPass))) throw new Error('bad-pass');
  const salt = randomBytes(16);
  const k = await deriveKey(newPass, salt);
  const next = { ...m, salt: b64.to(salt), iterations: ITERATIONS, check: await encryptJSON(k, CHECK) };
  const rows = [{ id: SETTINGS_ID, box: await encryptJSON(k, settings) }];
  for (const it of items.values()) rows.push({ id: it.id, box: await encryptJSON(k, it) });
  await db.putRecords(m.id, rows);
  await db.putVault(next);
  key = k;
  meta = next;
}

// גיבוי: קובץ שמכיל רק נתונים מוצפנים. בלי הסיסמה אי אפשר לקרוא אותו.
export async function exportBackup() {
  const rows = await db.getRecords(meta.id);
  return JSON.stringify({
    format: 'megira-backup',
    version: 1,
    exported: new Date().toISOString(),
    vault: meta,
    records: rows.map(r => ({ id: r.id, iv: r.iv, data: r.data }))
  });
}

export async function importBackup(text, passphrase) {
  const b = JSON.parse(text);
  if (b.format !== 'megira-backup') throw new Error('bad-file');
  const k = await deriveKey(passphrase, b64.from(b.vault.salt), b.vault.iterations);
  try { await decryptJSON(k, b.vault.check); } catch { throw new Error('bad-pass'); }
  await db.putVault(b.vault);
  await db.putRecords(b.vault.id, b.records.map(r => ({ id: r.id, box: { iv: r.iv, data: r.data } })));
  return b.vault.id;
}

export async function destroy() {
  const id = meta.id;
  lock();
  await db.wipeVault(id);
}
