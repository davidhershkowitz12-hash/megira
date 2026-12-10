// אחסון מקומי ב-IndexedDB. נשמרים כאן רק נתונים מוצפנים (iv + ciphertext).
// אם הדפדפן חוסם IndexedDB (מצב פרטי, iframe מוגבל), עוברים לזיכרון בלבד.

const DB_NAME = 'megira';
const VERSION = 1;
let dbp = null;
let memory = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('vaults')) db.createObjectStore('vaults', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('records')) {
          const s = db.createObjectStore('records', { keyPath: 'k' });
          s.createIndex('vault', 'vault');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  }).then(db => {
    if (!db) memory = { vaults: new Map(), records: new Map() };
    return db;
  });
  return dbp;
}

export async function isPersistent() {
  return !!(await open());
}

function tx(db, store, mode, fn) {
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let out;
    Promise.resolve(fn(s)).then(v => { out = v; });
    t.oncomplete = () => resolve(out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

function req(r) {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export async function listVaults() {
  const db = await open();
  if (!db) return [...memory.vaults.values()];
  return tx(db, 'vaults', 'readonly', s => req(s.getAll()));
}

export async function getVault(id) {
  const db = await open();
  if (!db) return memory.vaults.get(id) || null;
  return tx(db, 'vaults', 'readonly', s => req(s.get(id))).then(v => v || null);
}

export async function putVault(v) {
  const db = await open();
  if (!db) { memory.vaults.set(v.id, v); return; }
  return tx(db, 'vaults', 'readwrite', s => req(s.put(v)));
}

export async function getRecords(vault) {
  const db = await open();
  if (!db) return [...memory.records.values()].filter(r => r.vault === vault);
  return tx(db, 'records', 'readonly', s => req(s.index('vault').getAll(vault)));
}

export async function putRecords(vault, list) {
  const db = await open();
  const rows = list.map(({ id, box }) => ({ k: vault + '/' + id, vault, id, iv: box.iv, data: box.data }));
  if (!db) { rows.forEach(r => memory.records.set(r.k, r)); return; }
  return tx(db, 'records', 'readwrite', s => { rows.forEach(r => s.put(r)); });
}

export async function deleteRecord(vault, id) {
  const db = await open();
  if (!db) { memory.records.delete(vault + '/' + id); return; }
  return tx(db, 'records', 'readwrite', s => req(s.delete(vault + '/' + id)));
}

export async function wipeVault(vault) {
  const rows = await getRecords(vault);
  const db = await open();
  if (!db) {
    rows.forEach(r => memory.records.delete(r.k));
    memory.vaults.delete(vault);
    return;
  }
  await tx(db, 'records', 'readwrite', s => { rows.forEach(r => s.delete(r.k)); });
  await tx(db, 'vaults', 'readwrite', s => req(s.delete(vault)));
}
