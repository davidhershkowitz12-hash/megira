// הצפנה מקומית: AES-GCM 256 עם מפתח שנגזר מסיסמה (PBKDF2-SHA256).
// המפתח לא נשמר בשום מקום ולא יוצא מהמכשיר: הוא חי בזיכרון רק כשהכספת פתוחה.

const enc = new TextEncoder();
const dec = new TextDecoder();
export const ITERATIONS = 600000;

export const b64 = {
  to(buf) {
    const bytes = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  },
  from(str) {
    const s = atob(str);
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
};

export function randomBytes(n) {
  return crypto.getRandomValues(new Uint8Array(n));
}

export async function sha256(text) {
  const h = await crypto.subtle.digest('SHA-256', enc.encode(text));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function deriveKey(passphrase, salt, iterations = ITERATIONS) {
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptJSON(key, value) {
  const iv = randomBytes(12);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(value)));
  return { iv: b64.to(iv), data: b64.to(data) };
}

export async function decryptJSON(key, box) {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64.from(box.iv) }, key, b64.from(box.data));
  return JSON.parse(dec.decode(plain));
}
