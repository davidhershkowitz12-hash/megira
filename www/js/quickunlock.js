// פתיחה מהירה (iOS בלבד): הסיסמה נשמרת ב-Keychain של המכשיר, ורק אחרי שהמשתמש בחר בזה.
// faceid: הפריט נשמר עם biometryCurrentSet, כך ש-iOS דורש Face ID כדי לקרוא אותו.
// open: בלי דרישה כזו, כלומר המגירה נפתחת לבד.
export const MODES = ['password', 'faceid', 'open'];
const modeKey = id => `megira-unlock:${id}`;
const itemKey = id => `megira-vault:${id}`;

export function mode(vaultId, storage = globalThis.localStorage) {
  try {
    const m = storage.getItem(modeKey(vaultId));
    return MODES.includes(m) ? m : 'password';
  } catch { return 'password'; }
}

export async function enable(vaultId, m, passphrase, { bio, storage = globalThis.localStorage }) {
  await bio.deleteData({ key: itemKey(vaultId) }); // התוסף נכשל אם הפריט כבר קיים
  await bio.setData({ key: itemKey(vaultId), value: passphrase, accessControl: m === 'faceid' ? 1 : 0 });
  storage.setItem(modeKey(vaultId), m);
}

export async function disable(vaultId, { bio, storage = globalThis.localStorage }) {
  storage.removeItem(modeKey(vaultId));
  try { await bio?.deleteData({ key: itemKey(vaultId) }); } catch { /* אין פריט, או שכבר נמחק */ }
}

const cancelled = e => String(e?.code) === '16' || /cancel/i.test(e?.message || '');

export async function tryUnlock(vaultId, { bio, vault, storage = globalThis.localStorage }) {
  const m = mode(vaultId, storage);
  if (m === 'password') return 'none';
  try {
    const { value } = m === 'faceid'
      ? await bio.getSecureData({ key: itemKey(vaultId), reason: 'פתיחת המגירה', fallbackTitle: '' })
      : await bio.getData({ key: itemKey(vaultId) });
    await vault.unlock(vaultId, value);
    return 'ok';
  } catch (e) {
    if (cancelled(e)) return 'cancel';
    // מוחקים רק כשהסיסמה השמורה בטוח לא שימושית: סיסמה ישנה, או ש-iOS מחק את הפריט (למשל אחרי שינוי ב-Face ID).
    // סריקה שנכשלה או תקלה זמנית לא מוחקות, כי זה אולי העותק היחיד של הסיסמה.
    const gone = ['bad-pass', 'no-vault'].includes(e?.message) || String(e?.code) === '21'
      || !(await bio.isDataSaved({ key: itemKey(vaultId) }).then(r => r.isSaved, () => true));
    if (!gone) return 'error';
    await disable(vaultId, { bio, storage });
    return 'reset';
  }
}

export const plugin = () => (globalThis.Capacitor?.isNativePlatform?.() && globalThis.Capacitor.Plugins?.NativeBiometric) || null;

export async function faceIdAvailable(bio) {
  try { return !!(await bio.isAvailable()).isAvailable; } catch { return false; }
}
