// התחברות עם Google או Apple, ישירות מהדפדפן. אין שרת ביניים.
// הזהות משמשת רק כדי לבחור את הכספת הנכונה במכשיר ולגשת ל-Gmail וליומן.
// מזהה הכספת הוא גיבוב (SHA-256) של הספק והמזהה, כך שהמייל עצמו לא נשמר במכשיר בגלוי.
import { CONFIG } from './config.js';
import { sha256 } from './crypto.js';

const GOOGLE_SRC = 'https://accounts.google.com/gsi/client';
const APPLE_SRC = 'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js';

export const SCOPES = {
  identity: 'openid email profile',
  gmail: 'https://www.googleapis.com/auth/gmail.readonly',
  calendar: 'https://www.googleapis.com/auth/calendar.readonly'
};

const loaded = new Map();
function loadScript(src) {
  if (loaded.has(src)) return loaded.get(src);
  const p = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = resolve;
    s.onerror = () => { loaded.delete(src); reject(new Error('script-blocked')); };
    document.head.appendChild(s);
  });
  loaded.set(src, p);
  return p;
}

// באפליקציית iOS ההתחברות היא טבעית (Sign in with Apple ו-Google Sign-In של המערכת),
// דרך התוסף SocialLogin של Capacitor. בדפדפן משתמשים בספריות הווב של Google ו-Apple.
export const isNative = () => !!window.Capacitor?.isNativePlatform?.();
const plugin = name => window.Capacitor?.Plugins?.[name];
let nativeReady = null;
function initNative() {
  if (!nativeReady) {
    nativeReady = plugin('SocialLogin').initialize({
      google: CONFIG.googleIosClientId ? { iOSClientId: CONFIG.googleIosClientId, mode: 'online' } : undefined,
      apple: {}
    }).catch(e => { nativeReady = null; throw e; });
  }
  return nativeReady;
}

// באפליקציה בלי מזהה iOS של Google מסתירים את החיבורים, כדי שלא יוצגו כפתורים שלא עובדים.
export const googleEnabled = what => (!isNative() || googleConfigured()) && CONFIG.features?.[what] !== false;
export const googleConfigured = () => isNative() ? !!CONFIG.googleIosClientId : !!CONFIG.googleClientId;
export const appleConfigured = () => isNative() || !!(CONFIG.appleClientId && CONFIG.appleRedirectUri);

// אסימון גישה של Google נשמר בזיכרון בלבד ונמחק בנעילה או ברענון.
let gToken = null; // { access_token, expires, scopes:Set }

export function forgetGoogle() {
  if (isNative()) { gToken = null; return; }
  if (gToken && window.google?.accounts?.oauth2) {
    try { google.accounts.oauth2.revoke(gToken.access_token, () => {}); } catch { /* */ }
  }
  gToken = null;
}

export function googleHas(scope) {
  return !!(gToken && gToken.expires > Date.now() + 30000 && gToken.scopes.has(scope));
}

export async function googleToken(scopes, hint) {
  const need = scopes.split(' ');
  if (gToken && gToken.expires > Date.now() + 30000 && need.every(s => gToken.scopes.has(s))) return gToken.access_token;
  if (!googleConfigured()) throw new Error('google-not-configured');
  if (isNative()) return nativeGoogle(need);
  await loadScript(GOOGLE_SRC);
  return new Promise((resolve, reject) => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: CONFIG.googleClientId,
      scope: scopes,
      include_granted_scopes: true,
      hint,
      callback: r => {
        if (r.error) return reject(new Error(r.error));
        gToken = {
          access_token: r.access_token,
          expires: Date.now() + (Number(r.expires_in) || 3600) * 1000,
          scopes: new Set((r.scope || '').split(' ').concat(gToken ? [...gToken.scopes] : []))
        };
        if (!need.every(s => gToken.scopes.has(s))) return reject(new Error('scope-denied'));
        resolve(r.access_token);
      },
      error_callback: e => reject(new Error(e?.type || 'popup-closed'))
    });
    client.requestAccessToken({ prompt: '' });
  });
}

async function nativeGoogle(need) {
  await initNative();
  const extra = need.filter(x => x.startsWith('https://'));
  const prev = gToken ? [...gToken.scopes].filter(x => x.startsWith('https://')) : [];
  const scopes = [...new Set(['email', 'profile', 'openid', ...prev, ...extra])];
  let r;
  try {
    r = (await plugin('SocialLogin').login({ provider: 'google', options: { scopes } })).result;
  } catch (e) {
    throw new Error(/cancel/i.test(e?.message || '') ? 'popup-closed' : (e?.message || 'google-failed'));
  }
  if (!r?.accessToken?.token) throw new Error('scope-denied');
  const granted = r.accessToken.permissions?.length ? r.accessToken.permissions : scopes;
  gToken = {
    access_token: r.accessToken.token,
    expires: r.accessToken.expires ? Date.parse(r.accessToken.expires) : Date.now() + 50 * 60000,
    scopes: new Set([...granted, 'openid', 'email', 'profile']),
    profile: r.profile
  };
  if (!extra.every(x => gToken.scopes.has(x))) throw new Error('scope-denied');
  return gToken.access_token;
}

export async function signInGoogle() {
  if (isNative()) {
    await googleToken(SCOPES.identity);
    const p = gToken.profile || {};
    if (!p.id) throw new Error('userinfo-failed');
    return { provider: 'google', vaultId: 'g-' + (await sha256('google:' + p.id)).slice(0, 32), name: p.givenName || p.name || '', email: p.email || '' };
  }
  const token = await googleToken(SCOPES.identity);
  const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + token } });
  if (!r.ok) throw new Error('userinfo-failed');
  const u = await r.json();
  return {
    provider: 'google',
    vaultId: 'g-' + (await sha256('google:' + u.sub)).slice(0, 32),
    name: u.given_name || u.name || '',
    email: u.email || ''
  };
}

function decodeJwt(t) {
  const part = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  const json = decodeURIComponent(atob(part).split('').map(c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(''));
  return JSON.parse(json);
}

export async function signInApple() {
  if (!appleConfigured()) throw new Error('apple-not-configured');
  if (isNative()) {
    await initNative();
    let r;
    try {
      r = (await plugin('SocialLogin').login({ provider: 'apple', options: { scopes: ['email', 'name'] } })).result;
    } catch (e) {
      throw new Error(/cancel|1001/i.test(e?.message || '') ? 'popup-closed' : (e?.message || 'apple-failed'));
    }
    const sub = r?.profile?.user || (r?.idToken ? decodeJwt(r.idToken).sub : '');
    if (!sub) throw new Error('apple-failed');
    return { provider: 'apple', vaultId: 'a-' + (await sha256('apple:' + sub)).slice(0, 32), name: r.profile?.givenName || '', email: r.profile?.email || '' };
  }
  await loadScript(APPLE_SRC);
  AppleID.auth.init({
    clientId: CONFIG.appleClientId,
    scope: 'name email',
    redirectURI: CONFIG.appleRedirectUri,
    state: crypto.randomUUID(),
    usePopup: true
  });
  const r = await AppleID.auth.signIn();
  const claims = decodeJwt(r.authorization.id_token);
  return {
    provider: 'apple',
    vaultId: 'a-' + (await sha256('apple:' + claims.sub)).slice(0, 32),
    name: r.user?.name?.firstName || '',
    email: claims.email || ''
  };
}

export function localIdentity() {
  return { provider: 'local', vaultId: 'local', name: '', email: '' };
}
