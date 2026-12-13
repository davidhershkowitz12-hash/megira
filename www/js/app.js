// מגירה: הממשק. כל הנתונים מגיעים מהכספת המפוענחת בזיכרון, ונכתבים חזרה מוצפנים.
import * as vault from './vault.js';
import * as auth from './auth.js';
import * as sync from './sync.js';
import * as imp from './importers.js';
import * as db from './db.js';
import { quoteFor } from './quotes.js';
import * as theme from './theme.js';
import * as quick from './quickunlock.js';
import * as weather from './weather.js';
import * as fin from './finance.js';
import * as dcal from './devicecal.js';

{
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = $('#root');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ic = (name, cls = 'ic') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const uid = () => crypto.randomUUID();

const TYPES = {
  note: { one: 'פתק', many: 'פתקים', icon: 'note' },
  task: { one: 'משימה', many: 'משימות', icon: 'task' },
  idea: { one: 'רעיון', many: 'רעיונות', icon: 'idea' },
  dream: { one: 'חלום', many: 'חלומות', icon: 'dream' }
};
const SOURCES = {
  gmail: { name: 'Gmail', icon: 'mail' },
  gcal: { name: 'יומן Google', icon: 'cal' },
  dcal: { name: 'יומן האייפון', icon: 'cal' },
  instagram: { name: 'אינסטגרם', icon: 'insta' },
  ics: { name: 'יומן מקובץ', icon: 'cal' },
  keep: { name: 'Google Keep', icon: 'note' },
  file: { name: 'קובץ', icon: 'file' },
  sample: { name: 'דוגמה', icon: 'file' }
};
const IDEA_LANES = [
  { id: 'spark', name: 'ניצוץ', hint: 'עלה בראש, עוד לא נבדק' },
  { id: 'brew', name: 'מתבשל', hint: 'חושבים, אוספים חומר' },
  { id: 'go', name: 'יוצא לדרך', hint: 'יש צעד ראשון' }
];
const MOODS = [
  { id: 'calm', name: 'רגוע', c: '#4fb7a6' },
  { id: 'joy', name: 'שמח', c: '#ffcf3a' },
  { id: 'odd', name: 'מוזר', c: '#a593ff' },
  { id: 'scary', name: 'מפחיד', c: '#ff5b37' },
  { id: 'sad', name: 'עצוב', c: '#7d8cff' }
];

// ---------- תאריכים ----------
const DAY = 86400000;
const startOfDay = (t = Date.now()) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const ymd = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fmt = (t, o) => new Intl.DateTimeFormat('he-IL', o).format(new Date(t));
const hm = t => fmt(t, { hour: '2-digit', minute: '2-digit', hour12: false });
function rel(t) {
  const d = Math.round((startOfDay(t) - startOfDay()) / DAY);
  if (d === 0) return 'היום';
  if (d === 1) return 'מחר';
  if (d === -1) return 'אתמול';
  if (d > 1 && d < 7) return fmt(t, { weekday: 'long' });
  return fmt(t, { day: 'numeric', month: 'short' });
}
function ago(t) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'עכשיו';
  if (m < 60) return `לפני ${m} דק׳`;
  if (m < 1440) return `לפני ${Math.round(m / 60)} שע׳`;
  return rel(t);
}

// ---------- מצב ----------
const S = { identity: null, kind: 'note', query: '', noteTag: '', inboxSrc: 'all', showDone: false, idle: Date.now() };
const items = type => vault.all().filter(i => i.type === type);

// ---------- הודעות ----------
let toastTimer;
function toast(msg, action) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button">${esc(action.label)}</button>` : ''}`;
  t.hidden = false;
  if (action) t.querySelector('button').onclick = () => { t.hidden = true; action.run(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, action ? 6000 : 3200);
}
function ask(title, text, okLabel = 'אישור', danger = false) {
  const d = $('#confirm');
  d.innerHTML = `<form method="dialog" class="dlg"><header><h2>${esc(title)}</h2></header><p>${esc(text)}</p>
    <footer><button class="btn" value="no">ביטול</button><button class="btn ${danger ? 'danger' : 'primary'}" value="yes">${esc(okLabel)}</button></footer></form>`;
  return new Promise(res => { d.onclose = () => res(d.returnValue === 'yes'); d.showModal(); });
}
const ERR = {
  'google-not-configured': 'כדי להתחבר עם Google צריך להוסיף מזהה לקוח בקובץ js/config.js (הסבר ב-README).',
  'apple-not-configured': 'כדי להתחבר עם Apple צריך להוסיף Services ID וכתובת חזרה בקובץ js/config.js (הסבר ב-README).',
  'script-blocked': 'הדפדפן או הסביבה חסמו את חלון ההתחברות. נסו לפתוח את האפליקציה מהכתובת שלה.',
  'popup-closed': 'חלון ההתחברות נסגר לפני שהסתיים.',
  'popup_failed_to_open': 'הדפדפן חסם את החלון הקופץ. אפשרו חלונות קופצים לאתר ונסו שוב.',
  'access_denied': 'ההרשאה לא אושרה.',
  'scope-denied': 'לא אישרתם את ההרשאה המבוקשת, לכן לא סונכרן דבר.',
  'auth-expired': 'פג תוקף החיבור. לחצו שוב כדי להתחבר מחדש.',
  'popup_closed_by_user': 'חלון ההתחברות נסגר לפני שהסתיים.',
  'userinfo-failed': 'לא הצלחנו לקבל את פרטי החשבון מ-Google. נסו שוב.',
  'apple-failed': 'ההתחברות עם Apple לא הושלמה. נסו שוב.',
  'google-failed': 'ההתחברות עם Google לא הושלמה. נסו שוב.',
  'xlsx-unsupported': 'כדי לייבא Excel צריך iOS 16.4 ומעלה. אפשר לשמור את הקובץ כ-CSV ולייבא אותו.',
  'not-xlsx': 'קובץ ה-Excel פגום או בפורמט שלא נתמך. אפשר לשמור אותו מחדש כ-xlsx או כ-CSV.',
  'old-xls': 'קובץ Excel בפורמט הישן (xls). אפשר לשמור אותו מחדש כ-xlsx או כ-CSV ולייבא שוב.'
};
const errText = e => ERR[e?.message] || ERR[e?.error] || 'משהו השתבש: ' + (e?.message || e?.error || e);

// =====================================================
//  מסך כניסה
// =====================================================
const DRAWER_ART = (() => {
  const cards = [
    { x: 112, y: 176, c: '#ffcf3a', ink: '#3d2f00', label: 'פתקים', art: x => `<rect x="${x + 12}" y="226" width="60" height="7" rx="3.5" fill="#3d2f00" opacity=".28"/><rect x="${x + 12}" y="242" width="44" height="7" rx="3.5" fill="#3d2f00" opacity=".28"/><rect x="${x + 12}" y="258" width="52" height="7" rx="3.5" fill="#3d2f00" opacity=".28"/>` },
    { x: 202, y: 124, c: '#ff5b37', ink: '#ffffff', label: 'רעיונות', art: x => `<circle cx="${x + 40}" cy="196" r="20" fill="none" stroke="#fff" stroke-width="5"/><path d="M${x + 33} 226h14M${x + 35} 237h10" stroke="#fff" stroke-width="5" stroke-linecap="round"/>` },
    { x: 292, y: 156, c: '#6b4cff', ink: '#ffffff', label: 'חלומות', art: x => `<path d="M${x + 52} 246a26 26 0 0 1-26-26 26 26 0 1 0 26 26z" fill="#ffcf3a"/><circle cx="${x + 64}" cy="212" r="3" fill="#fff"/><circle cx="${x + 70}" cy="236" r="2" fill="#fff"/>` },
    { x: 382, y: 108, c: '#ffffff', ink: '#11132b', label: 'משימות', art: x => [0, 1, 2].map(i => `<rect x="${x + 12}" y="${150 + i * 32}" width="20" height="20" rx="6" fill="none" stroke="#2438e8" stroke-width="3.5"/>${i === 0 ? `<path d="M${x + 17} ${160}l4 4 8-9" stroke="#2438e8" stroke-width="3.5" fill="none" stroke-linecap="round"/>` : ''}<rect x="${x + 40}" y="${156 + i * 32}" width="${56 - i * 12}" height="7" rx="3.5" fill="#11132b" opacity=".2"/>`).join('') }
  ];
  return `<svg viewBox="0 0 600 640" preserveAspectRatio="xMidYMid slice" role="img" aria-label="מגירה פתוחה עם כרטיסים צבעוניים">
  <defs>
    <linearGradient id="gd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3347ff"/><stop offset="1" stop-color="#1a2bc4"/></linearGradient>
    <linearGradient id="gf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a3df0"/><stop offset="1" stop-color="#1525a8"/></linearGradient>
  </defs>
  <rect width="600" height="640" fill="url(#gd)"/>
  <g fill="#ffffff" opacity=".06">${Array.from({ length: 9 }, (_, i) => `<rect x="0" y="${i * 72}" width="600" height="2"/>`).join('')}</g>
  <path d="M100 330 H500 L530 304 H70 Z" fill="#0f1c8f" opacity=".6"/>
  ${cards.map((k, i) => `<g class="cardup" style="animation-delay:${0.05 + i * 0.1}s">
    <rect x="${k.x + 5}" y="${k.y + 6}" width="112" height="${380 - k.y}" rx="12" fill="#0b157a" opacity=".35"/>
    <rect x="${k.x}" y="${k.y}" width="112" height="${380 - k.y}" rx="12" fill="${k.c}"/>
    <rect x="${k.x}" y="${k.y}" width="112" height="5" rx="2.5" fill="#fff" opacity=".35"/>
    <text x="${k.x + 12}" y="${k.y + 30}" font-family="Rubik,Arial" font-weight="700" font-size="19" fill="${k.ink}" text-anchor="end">${k.label}</text>
    ${k.art(k.x)}</g>`).join('')}
  <path d="M86 330 H514 V552 Q514 576 490 576 H110 Q86 576 86 552 Z" fill="url(#gf)"/>
  <path d="M86 330 H514 V344 H86 Z" fill="#4a5cff"/>
  <rect x="240" y="428" width="120" height="24" rx="12" fill="#0f1c8f"/>
  <rect x="240" y="424" width="120" height="24" rx="12" fill="#c9cffd"/>
  <g transform="translate(300 505)" fill="#c9cffd"><rect x="-15" y="-6" width="30" height="24" rx="6"/><path d="M-9 -6v-7a9 9 0 0 1 18 0v7" fill="none" stroke="#c9cffd" stroke-width="5"/></g>
  <ellipse cx="300" cy="598" rx="230" ry="13" fill="#0b157a" opacity=".5"/>
</svg>`;
})();

async function showGate(msg = '') {
  vault.lock();
  const vaults = await db.listVaults();
  const persistent = await db.isPersistent();
  const provName = { google: 'Google', apple: 'Apple', local: 'מקומית' };
  root.innerHTML = `
  <main class="gate">
    <div class="gate-art">${DRAWER_ART}</div>
    <section class="gate-card">
      <div class="brand">${ic('lock')} מגירה</div>
      <h1>כל מה שבראש שלך, במגירה אחת נעולה</h1>
      <p class="lead">פתקים, משימות, רעיונות וחלומות, יחד עם ${auth.googleEnabled('gmail') ? 'המיילים, ' : ''}היומן והאינסטגרם. הכול מוצפן במכשיר שלך בסיסמה שרק את/ה יודע/ת.</p>
      <div class="providers">
        ${auth.isNative() && !auth.googleConfigured() ? '' : `<button class="btn" id="g-in">${ic('google')} המשך עם Google</button>`}
        <button class="btn apple" id="a-in">${ic('apple')} המשך עם Apple</button>
        <button class="btn ghost" id="l-in">${ic('lock')} בלי חשבון, רק במכשיר הזה</button>
      </div>
      <p class="err" id="gate-err">${esc(msg)}</p>
      ${vaults.length ? `<div class="vaults"><span class="muted small">כספות שכבר שמורות במכשיר הזה:</span>${vaults.map(v => `<button data-v="${esc(v.id)}" data-p="${esc(v.provider)}"><span>${ic(v.provider === 'google' ? 'google' : v.provider === 'apple' ? 'apple' : 'lock')} כספת ${esc(provName[v.provider] || '')}</span><span class="muted small">נוצרה ${esc(fmt(v.created, { day: 'numeric', month: 'short', year: 'numeric' }))}</span></button>`).join('')}</div>` : ''}
      <ul class="promise">
        <li>${ic('lock')} ההצפנה קורית בדפדפן (AES-256). אין לנו שרת, ואין עותק של המידע אצל אף אחד.</li>
        <li>${ic('lock')} Google ו-Apple רק מזהים אותך.${(r => r ? ` הגישה ${r} היא לקריאה בלבד ונמחקת בנעילה.` : '')([auth.googleEnabled('gmail') && 'למייל', auth.googleEnabled('calendar') && 'ליומן'].filter(Boolean).join(' ו'))}</li>
        <li>${ic('lock')} בלי פרסומות, בלי מעקב ובלי אנליטיקס.</li>
      </ul>
      ${persistent ? '' : '<p class="note-warn">הדפדפן לא מאפשר שמירה קבועה כאן (אולי מצב גלישה פרטית). אפשר לנסות, אבל המידע יימחק כשהלשונית תיסגר.</p>'}
    </section>
  </main>`;
  const err = $('#gate-err');
  const go = async (fn, btn) => {
    err.textContent = '';
    btn.disabled = true;
    try { showUnlock(await fn()); } catch (e) { err.textContent = errText(e); btn.disabled = false; }
  };
  if ($('#g-in')) $('#g-in').onclick = e => go(auth.signInGoogle, e.currentTarget);
  $('#a-in').onclick = e => go(auth.signInApple, e.currentTarget);
  $('#l-in').onclick = e => go(async () => auth.localIdentity(), e.currentTarget);
  $$('.vaults button').forEach(b => { b.onclick = () => showUnlock({ provider: b.dataset.p, vaultId: b.dataset.v, name: '', email: '' }); });
}

function strength(p) {
  let s = 0;
  if (p.length >= 8) s++;
  if (p.length >= 12) s++;
  if (/[A-Za-z֐-׿]/.test(p) && /\d/.test(p)) s++;
  if (/[^A-Za-z0-9֐-׿]/.test(p) || p.split(' ').length >= 3) s++;
  return s;
}

async function showUnlock(identity, auto = true) {
  S.identity = identity;
  const exists = await vault.exists(identity.vaultId);
  const who = identity.email ? `מחובר/ת בתור ${identity.email}` : identity.provider === 'local' ? 'כספת מקומית' : 'כספת שמורה במכשיר';
  const qm = exists && quick.plugin() ? quick.mode(identity.vaultId) : 'password';
  root.innerHTML = `
  <main class="gate">
    <div class="gate-art">${DRAWER_ART}</div>
    <section class="gate-card">
      <div class="brand">${ic('lock')} מגירה</div>
      <h1>${exists ? 'פתיחת המגירה' : 'בחירת סיסמה למגירה'}</h1>
      <p class="lead">${esc(who)}. ${exists ? 'הקלידו את הסיסמה כדי לפענח את המידע במכשיר.' : 'הסיסמה יוצרת את מפתח ההצפנה. היא לא נשלחת לשום מקום.'}</p>
      <form id="uf" class="providers" autocomplete="off">
        <label class="field"><span>סיסמה</span><input type="password" id="p1" required minlength="${exists ? 1 : 8}" autocomplete="${exists ? 'current-password' : 'new-password'}" ${qm === 'password' ? 'autofocus' : ''}></label>
        ${exists ? '' : `<div class="meter"><i id="meter"></i></div>
        <label class="field"><span>שוב, לאימות</span><input type="password" id="p2" required autocomplete="new-password"></label>
        <label class="toggle"><input type="checkbox" id="sample" checked> להתחיל עם תוכן לדוגמה (אפשר למחוק בלחיצה)</label>
        <p class="note-warn">אין שחזור סיסמה, כי אף אחד מלבדך לא מחזיק את המפתח. שמרו אותה במנהל סיסמאות, ומדי פעם הורידו גיבוי מוצפן.</p>`}
        <button class="btn primary" id="ub">${exists ? 'פתיחה' : 'יצירת המגירה'}</button>
        ${qm === 'password' ? '' : `<button class="btn" type="button" id="qb">${qm === 'faceid' ? 'פתיחה עם Face ID' : 'פתיחה בלי סיסמה'}</button>`}
        <button class="btn ghost" type="button" id="back">חזרה</button>
      </form>
      <p class="err" id="uerr"></p>
    </section>
  </main>`;
  $('#back').onclick = () => showGate();
  const quickOpen = async () => {
    const r = await quick.tryUnlock(identity.vaultId, { bio: quick.plugin(), vault });
    if (r === 'ok') return startApp();
    if (r === 'reset') { $('#uerr').textContent = 'הפתיחה המהירה בוטלה. הקלידו את הסיסמה, ואפשר להפעיל אותה מחדש במסך הפרטיות.'; $('#qb')?.remove(); $('#p1').focus(); }
    if (r === 'error') $('#uerr').textContent = qm === 'faceid' ? 'Face ID לא הצליח. אפשר לנסות שוב או להקליד את הסיסמה.' : 'הפתיחה לא הצליחה. אפשר לנסות שוב או להקליד את הסיסמה.';
  };
  if ($('#qb')) { $('#qb').onclick = quickOpen; if (auto) quickOpen(); }
  const p1 = $('#p1');
  if (!exists) p1.oninput = () => { const s = strength(p1.value); const m = $('#meter'); m.style.width = s * 25 + '%'; m.style.background = s >= 3 ? 'var(--ok)' : s === 2 ? 'var(--note)' : 'var(--warn)'; };
  $('#uf').onsubmit = async e => {
    e.preventDefault();
    const err = $('#uerr');
    err.textContent = '';
    const btn = $('#ub');
    if (!exists) {
      if (p1.value.length < 8) { err.textContent = 'לפחות 8 תווים. משפט קצר עובד הכי טוב.'; return; }
      if (p1.value !== $('#p2').value) { err.textContent = 'שתי הסיסמאות לא זהות.'; return; }
    }
    btn.disabled = true;
    btn.textContent = exists ? 'מפענח…' : 'יוצר מפתח…';
    try {
      if (exists) await vault.unlock(identity.vaultId, p1.value);
      else {
        await vault.create(identity.vaultId, identity.provider, p1.value);
        if ($('#sample').checked) await seed();
      }
      if (identity.name) await vault.saveSettings({ name: identity.name });
      startApp();
    } catch (x) {
      err.textContent = x.message === 'bad-pass' ? 'הסיסמה לא נכונה.' : errText(x);
      btn.disabled = false;
      btn.textContent = exists ? 'פתיחה' : 'יצירת המגירה';
    }
  };
}

// =====================================================
//  מעטפת האפליקציה
// =====================================================
const VIEWS = [
  { id: 'today', name: 'היום', icon: 'today' },
  { id: 'calendar', name: 'יומן', icon: 'cal' },
  { id: 'notes', name: 'פתקים', tab: 'note', type: 'note' },
  { id: 'tasks', name: 'משימות', tab: 'task', type: 'task' },
  { id: 'ideas', name: 'רעיונות', tab: 'idea', type: 'idea' },
  { id: 'dreams', name: 'חלומות', tab: 'dream', type: 'dream' },
  { id: 'finance', name: 'כספים', icon: 'wallet' },
  { sep: true },
  { id: 'inbox', name: 'תיבת קלט', icon: 'inbox' },
  { id: 'sources', name: 'מקורות', icon: 'plug' },
  { id: 'look', name: 'עיצוב', icon: 'palette' },
  { id: 'privacy', name: 'פרטיות', icon: 'lock' }
];
// מסך הכספים מוצג רק אחרי שהמשתמש הפעיל אותו
const shown = v => v.id !== 'finance' || (vault.isOpen() && !!vault.getSettings().finance);
const viewId = () => { const h = location.hash.slice(1); return VIEWS.some(v => v.id === h && shown(v)) ? h : 'today'; };

function startApp() {
  S.idle = Date.now();
  root.innerHTML = `
  <div class="app">
    <aside class="rail">
      <div class="brand">${ic('lock')} <span>מגירה</span></div>
      <nav class="nav" id="nav" aria-label="ניווט"></nav>
      <div class="foot">
        <div class="sealed">${ic('lock')} מוצפן במכשיר · AES-256</div>
        <button class="btn sm only-m" id="findb" aria-label="חיפוש">${ic('search')}</button>
        <button class="btn sm" id="lockb" title="נעילה">${ic('lock')} <span>נעילה</span></button>
      </div>
    </aside>
    <div class="desk">
      <div class="top">
        <form class="capture" id="cap">
          <div class="kinds" role="group" aria-label="סוג">${Object.entries(TYPES).map(([k, t]) => `<button type="button" data-k="${k}" aria-pressed="${S.kind === k}"><i class="tab t-${k}"></i><span class="lbl">${t.one}</span></button>`).join('')}</div>
          <input type="text" id="capin" placeholder="מה בראש? Enter לשמירה" aria-label="רישום מהיר">
          <button class="btn icon primary" aria-label="הוספה">${ic('plus')}</button>
        </form>
        <label class="searchbox">${ic('search')}<input type="search" id="q" placeholder="חיפוש בכל המגירה" aria-label="חיפוש" value="${esc(S.query)}"></label>
      </div>
      <main class="view" id="view"></main>
    </div>
  </div>`;
  $('#lockb').onclick = () => lockNow();
  $('#findb').onclick = () => { const t = $('.top'); t.classList.toggle('searching'); if (t.classList.contains('searching')) $('#q').focus(); };
  $$('.kinds button').forEach(b => { b.onclick = () => { S.kind = b.dataset.k; $$('.kinds button').forEach(x => x.setAttribute('aria-pressed', x === b)); $('#capin').focus(); }; });
  $('#cap').onsubmit = async e => {
    e.preventDefault();
    const inp = $('#capin');
    const text = inp.value.trim();
    if (!text) return;
    const it = newItem(S.kind, text);
    await vault.save(it);
    inp.value = '';
    toast(`נשמר ${TYPES[it.type].one}${it.due ? ' ל' + rel(it.due) : ''}`, { label: 'פתיחה', run: () => openEditor(it.id) });
  };
  $('#q').oninput = e => { S.query = e.target.value.trim(); render(); };
  render();
  autoDeviceCal();
}

const syncDeviceCal = () => dcal.sync({ plugin: dcal.plugin(), vault, merge: sync.mergeImported });

// סנכרון שקט של יומן האייפון בפתיחה ובחזרה לאפליקציה. שגיאה מוצגת רק בסנכרון ידני.
async function autoDeviceCal() {
  if (!vault.isOpen() || !dcal.plugin() || !dcal.due(vault.getSettings())) return;
  try { await syncDeviceCal(); } catch { /* ההרשאה בוטלה או שהיומן לא זמין */ }
}

function newItem(type, text) {
  const it = { id: uid(), type, title: text, body: '', tags: [], created: Date.now(), source: 'me' };
  if (type === 'task') {
    // "מחר" / "היום" בטקסט קובעים תאריך יעד
    if (/(^|\s)מחר(\s|$)/.test(text)) { it.due = startOfDay() + DAY; it.title = text.replace(/(^|\s)מחר(?=\s|$)/, ' ').trim(); }
    else if (/(^|\s)היום(\s|$)/.test(text)) { it.due = startOfDay(); it.title = text.replace(/(^|\s)היום(?=\s|$)/, ' ').trim(); }
    if (/!$/.test(it.title)) { it.prio = true; it.title = it.title.replace(/!+$/, '').trim(); }
  }
  if (type === 'idea') it.lane = 'spark';
  if (type === 'dream') { it.dreamDate = startOfDay(); it.mood = ''; }
  const tags = text.match(/#[\p{L}\p{N}_-]+/gu);
  if (tags) { it.tags = tags.map(t => t.slice(1)); it.title = it.title.replace(/#[\p{L}\p{N}_-]+/gu, '').trim(); }
  return it;
}

let renderQueued = false;
function render() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    if (!vault.isOpen() || !$('#view')) return;
    const id = viewId();
    const counts = {
      notes: items('note').length,
      tasks: items('task').filter(t => !t.done).length,
      ideas: items('idea').filter(i => i.lane !== 'archive').length,
      dreams: items('dream').length,
      inbox: items('inbox').length
    };
    $('#nav').innerHTML = VIEWS.filter(shown).map(v => v.sep ? '<span class="sep"></span>' :
      `<a href="#${v.id}" ${v.id === id && !S.query ? 'aria-current="page"' : ''}>${v.tab ? `<i class="tab t-${v.tab}"></i>` : ic(v.icon)}<span>${v.name}</span>${counts[v.id] ? `<span class="count">${counts[v.id]}</span>` : ''}</a>`).join('');
    const view = $('#view');
    view.innerHTML = S.query ? vSearch() : ({ today: vToday, calendar: vCalendar, notes: vNotes, tasks: vTasks, ideas: vIdeas, dreams: vDreams, finance: vFinance, inbox: vInbox, sources: vSources, look: vLook, privacy: vPrivacy })[id]();
    bindView(view);
  });
}

// ---------- רכיבים משותפים ----------
function sampleBanner() {
  const n = vault.all().filter(i => i.sample).length;
  return n ? `<div class="banner"><span>יש כאן ${n} פריטים לדוגמה, כדי לראות איך זה נראה בשימוש.</span><button class="btn sm" data-act="clear-samples">מחיקת כל הדוגמאות</button></div>` : '';
}
const srcBadge = it => (it.source && SOURCES[it.source]) ? `<span class="src">${ic(SOURCES[it.source].icon)}${esc(SOURCES[it.source].name)}</span>` : '';
const tagChips = it => (it.tags || []).map(t => `<span class="chip">#${esc(t)}</span>`).join('');

function card(it) {
  const extra = it.type === 'dream' && it.mood ? moodTag(it.mood) : it.type === 'idea' && it.lane ? `<span class="chip">${esc(IDEA_LANES.find(l => l.id === it.lane)?.name || '')}</span>` : '';
  return `<article class="card ${it.type} ${it.color ? 'filled' : ''}" data-open="${esc(it.id)}" tabindex="0">
    ${it.pinned ? `<span class="pin">${ic('pin')}</span>` : ''}
    ${it.title ? `<h3>${esc(it.title)}</h3>` : ''}
    ${it.body ? `<p class="body">${esc(it.body)}</p>` : ''}
    <div class="foot">${extra}${tagChips(it)}${it.source && it.source !== 'me' ? srcBadge(it) : ''}<span>${esc(ago(it.created))}</span></div>
  </article>`;
}

function taskRow(t) {
  const late = t.due && !t.done && t.due < startOfDay();
  const today = t.due && t.due >= startOfDay() && t.due < startOfDay() + DAY;
  return `<li class="task ${t.done ? 'done' : ''}">
    <button class="check" data-toggle="${esc(t.id)}" aria-label="${t.done ? 'סמן כלא בוצע' : 'סמן כבוצע'}"><i></i></button>
    <div class="ttl" data-open="${esc(t.id)}">${t.prio ? '<span class="prio" title="חשוב"></span> ' : ''}${esc(t.title || '(ללא כותרת)')}
      ${(t.tags?.length || t.body) ? `<div class="meta">${tagChips(t)}${t.body ? `<span>${esc(t.body.split('\n')[0].slice(0, 60))}</span>` : ''}</div>` : ''}</div>
    ${t.due ? `<span class="due ${late ? 'late' : today ? 'today' : ''}">${esc(rel(t.due))}</span>` : '<span></span>'}
  </li>`;
}

function moodTag(id) {
  const m = MOODS.find(x => x.id === id);
  return m ? `<span class="mood"><i style="background:${m.c}"></i>${m.name}</span>` : '';
}

function eventsBetween(a, b) {
  return items('event').filter(e => e.start < b && (e.end || e.start) >= a && !(e.allDay && e.end && e.end <= a)).sort((x, y) => (y.allDay - x.allDay) || x.start - y.start);
}

function agendaList(list, now = Date.now()) {
  if (!list.length) return '';
  return `<ul class="agenda">${list.map(e => {
    const isNow = !e.allDay && e.start <= now && e.end > now;
    const past = !e.allDay && e.end < now;
    return `<li class="${isNow ? 'now' : ''} ${past ? 'past' : ''}">
      <div class="time">${e.allDay ? 'כל היום' : esc(hm(e.start))}${!e.allDay && e.end > e.start ? `<small>עד ${esc(hm(e.end))}</small>` : ''}</div>
      <div class="what"><b>${esc(e.title)}</b>
        <span class="row small muted">${e.location ? `<span>${esc(e.location)}</span>` : ''}${srcBadge(e)}${e.repeats ? '<span>חוזר</span>' : ''}${e.link ? `<a href="${esc(e.link)}" target="_blank" rel="noopener noreferrer">פתיחה ביומן</a>` : ''}</span>
      </div></li>`;
  }).join('')}</ul>`;
}

// =====================================================
//  תצוגות
// =====================================================
function greeting() {
  const h = new Date().getHours();
  const g = h < 5 ? 'לילה טוב' : h < 12 ? 'בוקר טוב' : h < 17 ? 'צהריים טובים' : h < 21 ? 'ערב טוב' : 'לילה טוב';
  const n = vault.getSettings().name;
  return n ? `${g}, ${n}` : g;
}

// מזג אוויר במסך היום (באפליקציה בלבד, אחרי שהמשתמש הפעיל)
function weatherSlot() {
  if (!weather.plugin()) return '';
  if (!vault.getSettings().weather) return '<button class="btn ghost wx-on" data-act="weather-on">הצגת מזג האוויר כאן</button>';
  return '<p class="wx" id="wx">טוען מזג אוויר…</p>';
}

function vToday() {
  const t0 = startOfDay();
  const todayEv = eventsBetween(t0, t0 + DAY);
  const tomorrowEv = eventsBetween(t0 + DAY, t0 + 2 * DAY);
  const open = items('task').filter(t => !t.done);
  const focus = open.filter(t => t.due && t.due < t0 + DAY).sort((a, b) => a.due - b.due)
    .concat(open.filter(t => !t.due && t.prio)).slice(0, 7);
  const mail = items('inbox').filter(i => i.source === 'gmail' || i.source === 'sample').sort((a, b) => b.date - a.date).slice(0, 4);
  const dreams = items('dream').sort((a, b) => (b.dreamDate || b.created) - (a.dreamDate || a.created));
  const lastDream = dreams[0];
  const dreamToday = lastDream && (lastDream.dreamDate || lastDream.created) >= t0;
  const sparks = items('idea').filter(i => i.lane === 'spark').length;
  const hasCal = items('event').some(e => e.source !== 'sample');
  const gm = auth.googleEnabled('gmail'), gc = auth.googleEnabled('calendar');
  return `${sampleBanner()}
  <div class="head"><div><h1>${esc(fmt(Date.now(), { weekday: 'long', day: 'numeric', month: 'long' }))}</h1>
    <p class="sub">${esc(greeting())}. ${todayEv.length ? `${todayEv.length} אירועים ביומן` : 'היומן פנוי היום'}, ${focus.length ? `${focus.length} משימות לפוקוס` : 'אין משימות דחופות'}${sparks ? `, ${sparks} רעיונות מחכים` : ''}.</p>
    ${(q => `<p class="quote">"${esc(q.text)}"${q.src ? `<span>${esc(q.src)}</span>` : ''}</p>`)(quoteFor())}${weatherSlot()}</div>
    ${auth.googleConfigured() && (gm || gc) ? `<button class="btn" data-act="sync-all">${ic('sync')} סנכרון ${gm && gc ? 'מייל ויומן' : gm ? 'מייל' : 'יומן'}</button>` : ''}</div>
  <div class="today">
    <section class="panel"><h2>${ic('cal')} היום ביומן <a class="more" href="#calendar">כל השבועות</a></h2>
      ${todayEv.length ? agendaList(todayEv) : `<div class="empty">אין אירועים היום.${hasCal ? '' : ` <a href="#sources">${gc ? 'חיבור יומן Google או ' : ''}ייבוא קובץ ICS</a>`}</div>`}
      ${tomorrowEv.length ? `<div class="dayhead">מחר</div>${agendaList(tomorrowEv)}` : ''}
    </section>
    <div class="side">
      <section class="panel"><h2>${ic('task')} לפוקוס <a class="more" href="#tasks">כל המשימות</a></h2>
        ${focus.length ? `<ul class="tasks">${focus.map(taskRow).join('')}</ul>` : '<div class="empty">שום דבר לא בוער. כתבו משימה למעלה, ו"מחר" או "היום" יקבעו לה תאריך.</div>'}
      </section>
      ${gm ? `<section class="panel"><h2>${ic('mail')} דואר אחרון <a class="more" href="#inbox">תיבת קלט</a></h2>
        ${mail.length ? `<ul class="items">${mail.map(m => `<li class="item ${m.unread ? 'unread' : ''}"><span class="badge gmail">${ic('mail')}</span><div><div class="t">${esc(m.title)}</div><div class="s">${esc(m.from || '')} · ${esc(ago(m.date))}</div></div><button class="btn sm" data-totask="${esc(m.id)}">למשימה</button></li>`).join('')}</ul>` : `<div class="empty">עוד לא סונכרן מייל. <a href="#sources">חיבור Gmail</a></div>`}
      </section>` : ''}
      <section class="panel"><h2>${ic('dream')} ${dreamToday ? 'החלום מהלילה' : 'מה חלמת הלילה?'} <a class="more" href="#dreams">יומן החלומות</a></h2>
        ${dreamToday ? card(lastDream) : `<button class="btn" data-new="dream">${ic('plus')} רישום חלום, לפני שהוא נעלם</button>${lastDream ? `<p class="small muted" style="margin-top:10px">האחרון: ${esc(lastDream.title)} (${esc(rel(lastDream.dreamDate || lastDream.created))})</p>` : ''}`}
      </section>
    </div>
  </div>`;
}

function vCalendar() {
  const t0 = startOfDay();
  const days = [];
  for (let d = -1; d < 30; d++) {
    const a = t0 + d * DAY;
    const ev = eventsBetween(a, a + DAY);
    const due = items('task').filter(t => t.due >= a && t.due < a + DAY && !t.done);
    if (ev.length || due.length || d === 0) days.push({ a, ev, due });
  }
  const st = vault.getSettings();
  return `<div class="head"><div><h1>יומן</h1><p class="sub">30 הימים הקרובים, מכל היומנים שחיברת, יחד עם משימות עם תאריך.</p></div>
    <div class="row">${auth.googleConfigured() && auth.googleEnabled('calendar') ? `<button class="btn" data-act="sync-cal">${ic('sync')} סנכרון יומן Google</button>` : ''}<button class="btn" data-act="import-ics">${ic('file')} ייבוא ICS</button></div></div>
    ${st.lastCalendar ? `<p class="small muted" style="margin-bottom:12px">סונכרן ${esc(ago(st.lastCalendar))}</p>` : ''}
    <div class="panel">${days.map(d => `<div class="dayhead">${esc(rel(d.a))}${Math.abs(d.a - t0) >= 2 * DAY ? '' : ' · ' + esc(fmt(d.a, { day: 'numeric', month: 'long' }))}</div>
      ${d.ev.length ? agendaList(d.ev) : d.due.length ? '' : '<p class="muted small">אין אירועים</p>'}
      ${d.due.length ? `<ul class="tasks">${d.due.map(taskRow).join('')}</ul>` : ''}`).join('')}</div>`;
}

function vNotes() {
  const all = items('note');
  const tags = [...new Set(all.flatMap(n => n.tags || []))].sort();
  const list = all.filter(n => !S.noteTag || (n.tags || []).includes(S.noteTag)).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.updated || b.created) - (a.updated || a.created));
  return `${sampleBanner()}<div class="head"><div><h1>פתקים</h1><p class="sub">${all.length} פתקים. נעוצים למעלה.</p></div><button class="btn primary" data-new="note">${ic('plus')} פתק חדש</button></div>
    ${tags.length ? `<div class="filters"><button data-tag="" aria-pressed="${!S.noteTag}">הכול</button>${tags.map(t => `<button data-tag="${esc(t)}" aria-pressed="${S.noteTag === t}">#${esc(t)}</button>`).join('')}</div>` : ''}
    ${list.length ? `<div class="cards">${list.map(card).join('')}</div>` : '<div class="empty">אין עדיין פתקים. כתבו אחד בשורה למעלה.</div>'}`;
}

function vTasks() {
  const t0 = startOfDay();
  const all = items('task');
  const open = all.filter(t => !t.done);
  const by = (a, b) => (a.due || 9e15) - (b.due || 9e15) || (b.prio ? 1 : 0) - (a.prio ? 1 : 0) || a.created - b.created;
  const groups = [
    ['באיחור', open.filter(t => t.due && t.due < t0)],
    ['היום', open.filter(t => t.due >= t0 && t.due < t0 + DAY)],
    ['השבוע', open.filter(t => t.due >= t0 + DAY && t.due < t0 + 7 * DAY)],
    ['בהמשך', open.filter(t => t.due >= t0 + 7 * DAY)],
    ['בלי תאריך', open.filter(t => !t.due)]
  ].filter(g => g[1].length);
  const done = all.filter(t => t.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
  return `${sampleBanner()}<div class="head"><div><h1>משימות</h1><p class="sub">${open.length} פתוחות${done.length ? `, ${done.length} הושלמו` : ''}. טיפ: "מחר" או "היום" בטקסט קובעים תאריך, ו-! בסוף מסמן כחשוב.</p></div><button class="btn primary" data-new="task">${ic('plus')} משימה חדשה</button></div>
    ${groups.length ? groups.map(([n, l]) => `<section class="group"><h3>${n} <span>${l.length}</span></h3><ul class="tasks panel">${l.sort(by).map(taskRow).join('')}</ul></section>`).join('') : '<div class="empty">אין משימות פתוחות. יפה.</div>'}
    ${done.length ? `<section class="group"><h3>הושלמו <span>${done.length}</span> <button class="btn sm ghost" data-act="toggle-done">${S.showDone ? 'הסתרה' : 'הצגה'}</button></h3>${S.showDone ? `<ul class="tasks panel">${done.slice(0, 100).map(taskRow).join('')}</ul>` : ''}</section>` : ''}`;
}

function vIdeas() {
  const all = items('idea');
  const archived = all.filter(i => i.lane === 'archive');
  return `${sampleBanner()}<div class="head"><div><h1>רעיונות</h1><p class="sub">מניצוץ ועד צעד ראשון. העבירו רעיון קדימה כשהוא מבשיל.</p></div><button class="btn primary" data-new="idea">${ic('plus')} רעיון חדש</button></div>
    <div class="board">${IDEA_LANES.map((l, li) => {
      const list = all.filter(i => (i.lane || 'spark') === l.id).sort((a, b) => (b.updated || b.created) - (a.updated || a.created));
      return `<section class="lane"><header><div><h3>${l.name} · ${list.length}</h3><p>${l.hint}</p></div></header>
        ${list.map(i => `<div>${card(i)}<div class="moves">${li > 0 ? `<button class="btn sm ghost" data-lane="${esc(i.id)}" data-to="${IDEA_LANES[li - 1].id}">→ ${IDEA_LANES[li - 1].name}</button>` : ''}${li < 2 ? `<button class="btn sm ghost" data-lane="${esc(i.id)}" data-to="${IDEA_LANES[li + 1].id}">${IDEA_LANES[li + 1].name} ←</button>` : `<button class="btn sm ghost" data-totask-idea="${esc(i.id)}">צעד ראשון למשימות</button>`}<button class="btn sm ghost" data-lane="${esc(i.id)}" data-to="archive">גניזה</button></div></div>`).join('') || '<p class="small muted" style="padding:6px">ריק</p>'}
      </section>`;
    }).join('')}</div>
    ${archived.length ? `<details style="margin-top:24px"><summary class="muted">גנוזים (${archived.length})</summary><div class="cards" style="margin-top:12px">${archived.map(card).join('')}</div></details>` : ''}`;
}

function vDreams() {
  const all = items('dream').sort((a, b) => (b.dreamDate || b.created) - (a.dreamDate || a.created));
  const month = startOfDay(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const thisMonth = all.filter(d => (d.dreamDate || d.created) >= month).length;
  const lucid = all.filter(d => d.lucid).length;
  const tagCount = {};
  all.forEach(d => (d.tags || []).forEach(t => { tagCount[t] = (tagCount[t] || 0) + 1; }));
  const topTag = Object.entries(tagCount).sort((a, b) => b[1] - a[1])[0];
  let streak = 0;
  const days = new Set(all.map(d => ymd(d.dreamDate || d.created)));
  for (let t = startOfDay(); days.has(ymd(t)); t -= DAY) streak++;
  return `${sampleBanner()}<div class="head"><div><h1>יומן חלומות</h1><p class="sub">כתבו מיד כשמתעוררים. גם שבר תמונה אחד שווה רישום.</p></div><button class="btn primary" data-new="dream">${ic('plus')} חלום חדש</button></div>
    <div class="dreamstats">
      <div class="stat"><b>${thisMonth}</b><span>חלומות החודש</span></div>
      <div class="stat"><b>${streak}</b><span>ימים ברצף</span></div>
      <div class="stat"><b>${all.length ? Math.round(lucid / all.length * 100) : 0}%</b><span>חלומות צלולים</span></div>
      <div class="stat"><b>${topTag ? '#' + esc(topTag[0]) : '–'}</b><span>${topTag ? `חוזר ${topTag[1]} פעמים` : 'נושא חוזר'}</span></div>
    </div>
    ${all.length ? `<ul class="journal">${all.map(d => { const t = d.dreamDate || d.created; return `<li class="entry" data-open="${esc(d.id)}" tabindex="0"><div class="date"><b>${new Date(t).getDate()}</b><span>${esc(fmt(t, { month: 'short' }))}</span></div><div><div class="row"><h3>${esc(d.title || 'חלום')}</h3>${moodTag(d.mood)}${d.lucid ? '<span class="chip">צלול</span>' : ''}${tagChips(d)}</div>${d.body ? `<p class="body">${esc(d.body)}</p>` : ''}</div></li>`; }).join('')}</ul>` : '<div class="empty">היומן ריק. הלילה זו הזדמנות.</div>'}`;
}

// ---------- כספים ----------
const money = n => new Intl.NumberFormat('he-IL', { style: 'currency', currency: 'ILS', minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }).format(n);
const catOf = a => (fin.CATEGORIES.some(c => c.id === a.category) ? a.category : 'other');
// בהלוואות ובאשראי מוצג כמה חייבים, כמספר חיובי, כמו בסיכום
const shownBalance = a => (fin.CATEGORIES.find(c => c.id === catOf(a)).kind === 'debt' ? Math.abs(a.balance) : a.balance);

function vFinance() {
  const accts = items('account');
  const sum = fin.summarize(accts);
  const row = a => `<li class="item" data-acct="${esc(a.id)}" tabindex="0"><span class="badge">${ic('wallet')}</span><div><div class="t">${esc(a.name)}</div><div class="s">${a.balanceKind === 'sum' ? 'סכום התנועות בקובץ, לא יתרה · ' : ''}${a.asOf ? 'נכון ל-' + esc(fmt(new Date(a.asOf + 'T12:00').getTime(), { day: 'numeric', month: 'short', year: 'numeric' })) : 'התאריך לא צוין בקובץ'}${a.note ? ' · ' + esc(a.note) : ''}</div></div><b class="amt">${esc(money(shownBalance(a)))}</b></li>`;
  return `<div class="head"><div><h1>כספים</h1><p class="sub">כל הכסף במקום אחד. החשבונות מיובאים מקבצים או מוזנים ידנית, ונשמרים מוצפנים רק במכשיר.</p></div><div class="row"><button class="btn" data-act="fin-import">${ic('file')} ייבוא קבצים</button><button class="btn primary" data-acct="">${ic('plus')} חשבון חדש</button></div></div>
    <div class="dreamstats fin-stats">
      <div class="stat"><b>${esc(money(sum.assets))}</b><span>נכסים</span></div>
      <div class="stat"><b>${esc(money(sum.debts))}</b><span>התחייבויות</span></div>
      <div class="stat"><b>${esc(money(sum.net))}</b><span>שווי נקי</span></div>
    </div>
    ${accts.length ? fin.CATEGORIES.filter(c => c.id in sum.byCategory).map(c => `<section class="panel fin-group"><div class="fin-hd"><h2>${esc(c.name)}</h2><b>${esc(money(sum.byCategory[c.id]))}</b></div>
      <ul class="items">${accts.filter(a => catOf(a) === c.id).sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance)).map(row).join('')}</ul></section>`).join('')
    : '<div class="empty">עוד אין כאן חשבונות. אפשר לייבא דף חשבון מהבנק, פירוט של כרטיס אשראי או דוח מהמסלקה הפנסיונית, או להוסיף חשבון ידנית.</div>'}
    <p class="small muted fin-help">קבצים נתמכים: Excel ‏(xlsx), ‏CSV ו-JSON. הקבצים נקראים במכשיר ולא נשלחים לשום מקום. אחרי ייבוא כדאי לבדוק את הסוג ואת הסכום של כל חשבון. צילומי מסך ו-PDF יגיעו בעדכון הבא.</p>`;
}

function vInbox() {
  const all = items('inbox').sort((a, b) => (b.date || b.created) - (a.date || a.created));
  const srcs = [...new Set(all.map(i => i.source))];
  const list = all.filter(i => S.inboxSrc === 'all' || i.source === S.inboxSrc);
  return `${sampleBanner()}<div class="head"><div><h1>תיבת קלט</h1><p class="sub">מה שנאסף מהמקורות שלך. הפכו פריט למשימה או לפתק, או הסירו אותו, והוא לא יחזור בסנכרון הבא.</p></div><a class="btn" href="#sources">${ic('plug')} ניהול מקורות</a></div>
    ${srcs.length > 1 ? `<div class="filters"><button data-src="all" aria-pressed="${S.inboxSrc === 'all'}">הכול · ${all.length}</button>${srcs.map(s => `<button data-src="${esc(s)}" aria-pressed="${S.inboxSrc === s}">${esc(SOURCES[s]?.name || s)} · ${all.filter(i => i.source === s).length}</button>`).join('')}</div>` : ''}
    ${list.length ? `<ul class="items panel">${list.slice(0, 300).map(i => `<li class="item ${i.unread ? 'unread' : ''}">
      <span class="badge ${esc(i.source)}">${ic(SOURCES[i.source]?.icon || 'file')}</span>
      <div><div class="t">${esc(i.title)}</div><div class="s">${i.from ? esc(i.from) + ' · ' : ''}${esc(i.body || '')}</div><div class="small muted">${esc(ago(i.date || i.created))}</div></div>
      <div class="acts">${i.link ? `<a class="btn sm" href="${esc(i.link)}" target="_blank" rel="noopener noreferrer">${ic('link')} פתיחה</a>` : ''}<button class="btn sm" data-totask="${esc(i.id)}">למשימה</button><button class="btn sm" data-tonote="${esc(i.id)}">לפתק</button><button class="btn sm ghost" data-dismiss="${esc(i.id)}" aria-label="הסרה">${ic('x')}</button></div>
    </li>`).join('')}</ul>` : '<div class="empty">התיבה ריקה. <a href="#sources">חברו מקור</a></div>'}`;
}

function vSources() {
  const st = vault.getSettings();
  const gOK = auth.googleConfigured();
  const cnt = s => vault.all().filter(i => i.source === s).length;
  const status = (on, text) => `<p class="status ${on ? 'on' : ''}"><i></i>${esc(text)}</p>`;
  const priv = t => `<p class="privline">${ic('lock')}<span>${esc(t)}</span></p>`;
  const gNote = gOK ? '' : '<p class="note-warn small">כדי להפעיל צריך להגדיר מזהה לקוח של Google בקובץ js/config.js. ההוראות ב-README.</p>';
  return `<div class="head"><div><h1>מקורות</h1><p class="sub">מכאן המגירה שואבת תוכן. כל מקור מתחבר ישירות מהדפדפן שלך ונשמר מוצפן.</p></div></div>
  <div class="sources">
    ${auth.googleEnabled('gmail') ? `<section class="panel source"><div class="hd"><span class="logo">${ic('google')}</span><div><h3>Gmail</h3>${status(!!st.lastGmail, st.lastGmail ? `סונכרן ${ago(st.lastGmail)} · ${cnt('gmail')} הודעות` : 'לא מחובר')}</div></div>
      <p class="small">מיילים מהשבוע האחרון בתיבה הראשית (בלי קידומי מכירות ורשתות). נושא, שולח ותקציר.</p>
      ${priv('קריאה בלבד. הבקשה יוצאת מהדפדפן ישירות ל-Google, וההרשאה נמחקת בנעילה.')}${gNote}
      <div class="row"><button class="btn primary" data-act="sync-gmail" ${gOK ? '' : 'disabled'}>${ic('sync')} ${st.lastGmail ? 'סנכרון עכשיו' : 'חיבור וסנכרון'}</button>${cnt('gmail') ? '<button class="btn danger sm" data-purge="gmail">מחיקת המיילים שיובאו</button>' : ''}</div></section>` : ''}

    ${auth.googleEnabled('calendar') ? `<section class="panel source"><div class="hd"><span class="logo">${ic('cal')}</span><div><h3>יומן Google</h3>${status(!!st.lastCalendar, st.lastCalendar ? `סונכרן ${ago(st.lastCalendar)} · ${cnt('gcal')} אירועים` : 'לא מחובר')}</div></div>
      <p class="small">אירועים מאתמול ועד 30 יום קדימה, מהיומן הראשי.</p>
      ${priv('קריאה בלבד. המגירה לא יכולה ליצור, לשנות או למחוק אירועים.')}${gNote}
      <div class="row"><button class="btn primary" data-act="sync-cal" ${gOK ? '' : 'disabled'}>${ic('sync')} ${st.lastCalendar ? 'סנכרון עכשיו' : 'חיבור וסנכרון'}</button>${cnt('gcal') ? '<button class="btn danger sm" data-purge="gcal">מחיקת האירועים</button>' : ''}</div></section>` : ''}

    ${dcal.plugin() ? `<section class="panel source"><div class="hd"><span class="logo">${ic('cal')}</span><div><h3>יומן האייפון</h3>${status(!!st.deviceCal, st.deviceCal ? `${st.lastDeviceCal ? `סונכרן ${ago(st.lastDeviceCal)} · ` : ''}${cnt('dcal')} אירועים` : 'לא מחובר')}</div></div>
      <p class="small">כל היומנים שמחוברים באייפון: Google, iCloud, Outlook ועוד. אירועים מאתמול ועד 30 יום קדימה, ומתעדכנים לבד בכל פתיחה. כדי שיומן Google יופיע, הוא צריך להיות מחובר באייפון בהגדרות ← יומן ← חשבונות.</p>
      ${priv('קריאה בלבד. האירועים נשמרים מוצפנים במכשיר, והמגירה לא יוצרת, משנה או מוחקת אירועים.')}
      <div class="row"><button class="btn primary" data-act="dcal-sync">${ic('sync')} ${st.deviceCal ? 'סנכרון עכשיו' : 'חיבור'}</button>${st.deviceCal ? '<button class="btn sm" data-act="dcal-off">ניתוק</button>' : ''}${cnt('dcal') ? '<button class="btn danger sm" data-purge="dcal">מחיקת האירועים</button>' : ''}</div></section>` : ''}

    <section class="panel source"><div class="hd"><span class="logo" style="color:#c13584">${ic('insta')}</span><div><h3>אינסטגרם</h3>${status(cnt('instagram') > 0, cnt('instagram') ? `${cnt('instagram')} פריטים יובאו` : 'לא יובא')}</div></div>
      <p class="small">פוסטים ששמרת, לייקים והפוסטים שלך, מתוך קובץ "הורדת המידע שלך". Meta סגרה ב-2024 את הגישה הישירה לחשבונות אישיים, ולכן זו הדרך היציבה והפרטית.</p>
      <ol class="steps"><li>באפליקציה: הגדרות ← מרכז החשבונות ← המידע וההרשאות שלך</li><li>הורדת המידע שלך ← בחירת "שמורים", "לייקים", "תוכן" ← פורמט JSON</li><li>פותחים את ה-ZIP ובוחרים כאן את קובצי ה-JSON</li></ol>
      ${priv('הקובץ נקרא בדפדפן בלבד ולא עולה לשום מקום.')}
      <div class="row"><button class="btn primary" data-act="import-ig">${ic('file')} בחירת קבצי JSON</button>${cnt('instagram') ? '<button class="btn danger sm" data-purge="instagram">מחיקה</button>' : ''}</div></section>

    <section class="panel source"><div class="hd"><span class="logo">${ic('apple')}</span><div><h3>יומן Apple ויומנים אחרים</h3>${status(cnt('ics') > 0, cnt('ics') ? `${cnt('ics')} אירועים יובאו` : 'לא יובא')}</div></div>
      <p class="small">קובץ ICS מ-iCloud, מ-Outlook או מכל יומן. ב-Mac: אפליקציית לוח שנה ← קובץ ← ייצוא. אירועים חוזרים נכנסים כמופע הראשון ומסומנים "חוזר".</p>
      ${priv('Apple לא מציעה גישה ליומן מאפליקציות ווב, לכן הייבוא הוא מקובץ, מקומית.')}
      <div class="row"><button class="btn primary" data-act="import-ics">${ic('file')} בחירת קובץ ICS</button>${cnt('ics') ? '<button class="btn danger sm" data-purge="ics">מחיקה</button>' : ''}</div></section>

    <section class="panel source"><div class="hd"><span class="logo" style="color:#e8a600">${ic('note')}</span><div><h3>Google Keep</h3>${status(cnt('keep') > 0, cnt('keep') ? `${cnt('keep')} פתקים יובאו` : 'לא יובא')}</div></div>
      <p class="small">פתקים, רשימות ותוויות. דרך takeout.google.com ← Keep בלבד ← פותחים את ה-ZIP ובוחרים את כל קובצי ה-JSON.</p>
      ${priv('נקרא בדפדפן בלבד.')}
      <div class="row"><button class="btn primary" data-act="import-keep">${ic('file')} בחירת קבצים</button>${cnt('keep') ? '<button class="btn danger sm" data-purge="keep">מחיקה</button>' : ''}</div></section>

    <section class="panel source"><div class="hd"><span class="logo">${ic('file')}</span><div><h3>קבצים</h3>${status(cnt('file') > 0, cnt('file') ? `${cnt('file')} פריטים יובאו` : 'טקסט, Markdown, JSON')}</div></div>
      <p class="small">כל קובץ טקסט הופך לפתק (השורה הראשונה היא הכותרת). קובץ JSON עם רשימה של פריטים (title, body, type, tags) נכנס כמו שהוא. אפשר גם לגרור קבצים לחלון.</p>
      ${priv('נקרא בדפדפן בלבד.')}
      <div class="row"><button class="btn primary" data-act="import-files">${ic('file')} בחירת קבצים</button></div></section>

    <section class="panel source"><div class="hd"><span class="logo">${ic('wallet')}</span><div><h3>כספים</h3>${status(!!st.finance, st.finance ? `מופעל · ${items('account').length} חשבונות` : 'כבוי')}</div></div>
      <p class="small">מסך שמרכז את כל הכסף לפי סוגים: עו"ש, חסכונות, קופות גמל ופנסיה, השקעות, ביט, פייבוקס, הלוואות וכרטיסי אשראי. החשבונות מיובאים מקובצי Excel, ‏CSV ו-JSON או מוזנים ידנית.</p>
      ${priv('הקבצים נקראים במכשיר, והחשבונות נשמרים מוצפנים כמו כל השאר.')}
      <div class="row">${st.finance ? '<a class="btn primary" href="#finance">למסך הכספים</a><button class="btn" data-act="finance-off">הסתרת המסך</button>' : '<button class="btn primary" data-act="finance-on">הפעלה</button>'}</div></section>
  </div>`;
}

function vPrivacy() {
  const st = vault.getSettings();
  const m = vault.current();
  const qm = quick.plugin() ? quick.mode(m.id) : 'password';
  const provName = { google: 'Google', apple: 'Apple', local: 'ללא חשבון' }[m.provider];
  return `<div class="head"><div><h1>פרטיות ואבטחה</h1><p class="sub">מה נשמר, איפה, ומי יכול לקרוא אותו. התשובה הקצרה: רק את/ה, במכשיר הזה.</p></div><button class="btn primary" data-act="lock">${ic('lock')} נעילה עכשיו</button></div>
  <div class="privacy">
    <section class="panel"><h2>איפה המידע שלך</h2>
      <div class="scroll"><table>
        <thead><tr><th>מה</th><th>איפה</th><th>מוצפן</th></tr></thead>
        <tbody>
          <tr><td>פתקים, משימות, רעיונות, חלומות</td><td>הדפדפן הזה (IndexedDB)</td><td class="yes">כן, AES-256-GCM</td></tr>
          <tr><td>מיילים, אירועים, אינסטגרם שיובאו</td><td>הדפדפן הזה</td><td class="yes">כן</td></tr>
          <tr><td>הסיסמה ומפתח ההצפנה</td><td>${qm === 'password' ? 'בזיכרון בלבד, כשהמגירה פתוחה' : qm === 'faceid' ? 'הסיסמה ב-Keychain של ה-iPhone, נפתחת רק ב-Face ID' : 'הסיסמה ב-Keychain של ה-iPhone, בלי נעילה'}</td>${qm === 'password' ? '<td>לא נשמרים בכלל</td>' : '<td class="yes">כן, על ידי iOS</td>'}</tr>
          ${weather.plugin() ? `<tr><td>המיקום, למזג האוויר</td><td>${st.weather ? 'לא נשמר. נשלח מעוגל לשירות מזג האוויר של Apple' : 'לא נאסף, מזג האוויר כבוי'}</td><td>–</td></tr>` : ''}
          <tr><td>הרשאת Google</td><td>בזיכרון בלבד, קריאה בלבד</td><td>נמחקת בנעילה</td></tr>
          <tr><td>המייל או השם שלך</td><td>רק בתוך הכספת המוצפנת</td><td class="yes">כן</td></tr>
          <tr><td>שרתים שלנו</td><td>אין. האפליקציה היא קבצים סטטיים</td><td>–</td></tr>
        </tbody></table></div>
      <p class="small muted" style="margin-top:12px">חשבון: ${esc(provName)}. מפתח נגזר עם PBKDF2-SHA256, ${Number(m.iterations).toLocaleString('he-IL')} סבבים. הגופנים נטענים מהאתר עצמו, בלי פנייה ל-Google Fonts, ומדיניות אבטחה (CSP) חוסמת כל פנייה לכתובת שאינה Google או Apple.</p>
    </section>
    <div style="display:grid;gap:20px">
      ${quick.plugin() ? `<section class="panel" id="quick"><h2>פתיחה מהירה</h2>
        <div class="seg">${[['password', 'סיסמה בכל פתיחה'], ['faceid', 'Face ID'], ['open', 'בלי נעילה']].map(([k, label]) => `<label${k === 'faceid' && qm !== 'faceid' ? ' id="q-face" hidden' : ''}><input type="radio" name="qmode" value="${k}" ${qm === k ? 'checked' : ''}>${label}</label>`).join('')}</div>
        <p class="small muted" id="q-note" style="margin-top:12px"></p>
        <form id="qf" class="field" style="gap:10px;margin-top:12px" hidden>
          <input type="password" id="q-pass" placeholder="הסיסמה הנוכחית, לאישור" required autocomplete="current-password">
          <button class="btn primary">הפעלה</button>
        </form>
        <p class="err" id="q-err"></p>
      </section>` : ''}
      ${weather.plugin() ? `<section class="panel"><h2>מזג אוויר</h2>
        <p class="small" style="margin-bottom:12px">כשמזג האוויר מופעל, המיקום שלך מעוגל לכקילומטר ונשלח לשירות מזג האוויר של Apple כדי להביא את התחזית. הוא לא נשמר, לא במכשיר ולא בשום מקום אחר.</p>
        <label class="toggle"><input type="checkbox" id="wx-toggle" ${st.weather ? 'checked' : ''}> הצגת מזג האוויר במסך היום</label>
      </section>` : ''}
      <section class="panel"${qm === 'open' ? ' hidden' : ''}><h2>נעילה אוטומטית</h2>
        <label class="field"><span>לנעול אחרי חוסר פעילות של</span><select id="autolock">${[5, 15, 30, 60, 0].map(v => `<option value="${v}" ${Number(st.autoLockMin) === v ? 'selected' : ''}>${v ? v + ' דקות' : 'אף פעם'}</option>`).join('')}</select></label>
      </section>
      <section class="panel"><h2>גיבוי</h2>
        <p class="small" style="margin-bottom:12px">קובץ הגיבוי מוצפן כמו המגירה עצמה. בלי הסיסמה אי אפשר לקרוא אותו, אז אפשר לשמור אותו גם בענן.</p>
        <div class="row"><button class="btn" data-act="backup">הורדת גיבוי מוצפן</button><button class="btn" data-act="restore">שחזור מגיבוי</button></div>
        <textarea id="backup-out" hidden readonly style="margin-top:12px;min-height:90px" aria-label="גיבוי להעתקה"></textarea>
      </section>
      <section class="panel"><h2>החלפת סיסמה</h2>
        <form id="cpf" class="field" style="gap:10px">
          <input type="password" id="cp-old" placeholder="סיסמה נוכחית" required autocomplete="current-password">
          <input type="password" id="cp-new" placeholder="סיסמה חדשה (לפחות 8 תווים)" required minlength="8" autocomplete="new-password">
          <button class="btn">החלפה והצפנה מחדש</button><p class="err" id="cp-err"></p>
        </form>
      </section>
      <section class="panel"><h2>מחיקה</h2>
        <p class="small" style="margin-bottom:12px">מוחק לצמיתות את כל המגירה מהמכשיר הזה. אין דרך לשחזר בלי גיבוי.</p>
        <div class="row">${m.provider === 'google' ? '<button class="btn" data-act="revoke">ביטול הרשאת Google</button>' : ''}<button class="btn danger" data-act="destroy">מחיקת כל המגירה</button></div>
      </section>
    </div>
  </div>`;
}

function vLook() {
  const t = theme.load();
  const seg = (name, opts) => `<div class="seg">${opts.map(([v, label, style]) => `<label${style ? ` style="${style}"` : ''}><input type="radio" name="${name}" value="${v}" ${t[name] === v ? 'checked' : ''}>${label}</label>`).join('')}</div>`;
  const cur = t.accent || theme.PRESETS[0].color;
  return `<div class="head"><div><h1>עיצוב</h1><p class="sub">הבחירות נשמרות במכשיר הזה וחלות גם על מסך הכניסה.</p></div><button class="btn" data-act="theme-reset">חזרה לעיצוב המקורי</button></div>
  <div class="look">
    <section class="panel"><h2>מצב תצוגה</h2>${seg('mode', [['system', 'לפי המכשיר'], ['light', 'בהיר'], ['dark', 'כהה']])}</section>
    <section class="panel"><h2>צבע ראשי</h2><div class="swatches">${theme.PRESETS.map(p => `<label><input type="radio" name="accent" value="${p.color}" ${cur === p.color ? 'checked' : ''}><i style="background:${p.color}"></i><span>${p.name}</span></label>`).join('')}<label><input type="color" id="accent-free" value="${cur}"><span>צבע משלך</span></label></div></section>
    <section class="panel"><h2>גופן</h2>${seg('font', [['assistant', 'אסיסטנט', 'font-family:Assistant'], ['rubik', 'רוביק', 'font-family:Rubik']])}</section>
    <section class="panel"><h2>גודל טקסט</h2>${seg('size', [['s', 'קטן'], ['m', 'רגיל'], ['l', 'גדול']])}</section>
  </div>`;
}

function vSearch() {
  const q = S.query.toLowerCase();
  const hits = vault.all().filter(i => [i.title, i.body, i.from, i.location, ...(i.tags || [])].some(f => f && String(f).toLowerCase().includes(q)))
    .sort((a, b) => (b.updated || b.created) - (a.updated || a.created)).slice(0, 200);
  const label = i => TYPES[i.type]?.one || (i.type === 'event' ? 'אירוע' : 'תיבת קלט');
  return `<div class="head"><div><h1>חיפוש</h1><p class="sub">${hits.length} תוצאות ל"${esc(S.query)}"</p></div><button class="btn" data-act="clear-q">ניקוי</button></div>
    ${hits.length ? `<ul class="items panel">${hits.map(i => `<li class="item"><span class="badge">${ic(TYPES[i.type]?.icon || (i.type === 'event' ? 'cal' : 'inbox'))}</span><div ${TYPES[i.type] ? `data-open="${esc(i.id)}" style="cursor:pointer"` : ''}><div class="t">${esc(i.title || '(ללא כותרת)')}</div><div class="s">${esc(label(i))} · ${esc(rel(i.start || i.date || i.created))}${i.body ? ' · ' + esc(i.body.slice(0, 120)) : ''}</div></div>${i.link ? `<a class="btn sm" href="${esc(i.link)}" target="_blank" rel="noopener noreferrer">${ic('link')}</a>` : '<span></span>'}</li>`).join('')}</ul>` : '<div class="empty">לא נמצא דבר.</div>'}`;
}

// =====================================================
//  אירועים
// =====================================================
function bindView(v) {
  const wx = $('#wx', v);
  if (wx) weather.get({ plugin: weather.plugin() }).then(w => {
    const dark = document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches);
    const mark = dark ? w.markDark : w.mark;
    wx.innerHTML = `<span>${esc(weather.line(w))}</span><a class="wx-mark" href="${esc(w.legal)}" target="_blank" rel="noopener">${mark ? `<img src="${esc(mark)}" alt="Apple Weather">` : 'Apple Weather'}</a>`;
  }).catch(e => { wx.textContent = weather.errorText(e); });
  const wt = $('#wx-toggle', v);
  if (wt) wt.onchange = async () => { weather.clearCache(); await vault.saveSettings({ weather: wt.checked }); toast(wt.checked ? 'מזג האוויר יוצג במסך היום' : 'מזג האוויר כובה'); };
  v.onclick = async e => {
    const t = e.target.closest('[data-open],[data-toggle],[data-new],[data-act],[data-tag],[data-src],[data-lane],[data-totask],[data-tonote],[data-dismiss],[data-purge],[data-totask-idea],[data-acct]');
    if (!t || t.tagName === 'A') return;
    const d = t.dataset;
    if (d.toggle) return toggleTask(d.toggle);
    if (d.open) return openEditor(d.open);
    if (d.acct !== undefined) return openAccount(d.acct || null);
    if (d.new) return openEditor(null, d.new);
    if (d.tag !== undefined) { S.noteTag = d.tag; return render(); }
    if (d.src) { S.inboxSrc = d.src; return render(); }
    if (d.lane) { const it = vault.get(d.lane); it.lane = d.to; await vault.save(it); return toast(d.to === 'archive' ? 'נגנז' : 'הועבר ל' + IDEA_LANES.find(l => l.id === d.to).name); }
    if (d.totaskIdea) { const i = vault.get(d.totaskIdea); await vault.save({ id: uid(), type: 'task', title: 'צעד ראשון: ' + i.title, body: '', tags: i.tags || [], created: Date.now(), source: 'me' }); return toast('נוספה משימה'); }
    if (d.totask || d.tonote) return convertInbox(d.totask || d.tonote, d.totask ? 'task' : 'note');
    if (d.dismiss) return dismiss(d.dismiss);
    if (d.purge) return purge(d.purge);
    if (d.act) return act(d.act, t);
  };
  v.onkeydown = e => {
    if (e.key === 'Enter' && e.target.matches('[data-open]')) openEditor(e.target.dataset.open);
    if (e.key === 'Enter' && e.target.matches('li[data-acct]')) openAccount(e.target.dataset.acct);
  };
  const look = $('.look', v);
  if (look) {
    look.onchange = e => { if (e.target.name) theme.apply(theme.save({ ...theme.load(), [e.target.name]: e.target.value })); };
    $('#accent-free', v).oninput = e => {
      theme.apply(theme.save({ ...theme.load(), accent: e.target.value }));
      $$('input[name=accent]', v).forEach(r => { r.checked = false; });
    };
  }
  const qp = $('#quick', v);
  if (qp) {
    const id = vault.current().id, bio = quick.plugin();
    const NOTE = {
      password: 'בכל פתיחה מקלידים את הסיסמה. זו האפשרות הבטוחה ביותר.',
      faceid: 'הסיסמה נשמרת ב-Keychain של ה-iPhone ונפתחת רק אחרי Face ID. אם יתווספו פנים חדשות ל-Face ID, תצטרכו להקליד את הסיסמה פעם אחת ולהפעיל מחדש.',
      open: 'המגירה תיפתח בלי סיסמה, וכל מי שמחזיק את הטלפון כשהוא פתוח יוכל לקרוא אותה. הסיסמה נשמרת ב-Keychain של ה-iPhone. עדיין צריך אותה לשחזור מגיבוי.'
    };
    const show = k => {
      // חזרה לסיסמה מוחקת את העותק השמור, ולכן מבקשים אותה קודם: כך מוודאים שהיא עדיין זכורה
      $('#q-note', v).textContent = NOTE[k] + (k === 'password' && quick.mode(id) !== 'password' ? ' כדי לחזור לסיסמה, הקלידו אותה כאן. כך נוודא שהיא זכורה לפני שהעותק השמור יימחק.' : '');
      $('#qf', v).hidden = k === quick.mode(id); $('#q-err', v).textContent = '';
    };
    show(quick.mode(id));
    if ($('#q-face', v)) quick.faceIdAvailable(bio).then(ok => { $('#q-face', v).hidden = !ok; });
    qp.onchange = async e => {
      if (e.target.name !== 'qmode') return;
      show(e.target.value);
      $('#q-pass', v).focus();
    };
    $('#qf', v).onsubmit = async e => {
      e.preventDefault();
      const k = $('input[name=qmode]:checked', v).value, pass = $('#q-pass', v).value;
      if (!(await vault.verifyPassphrase(pass))) { $('#q-err', v).textContent = 'הסיסמה לא נכונה.'; return; }
      try {
        if (k === 'password') await quick.disable(id, { bio }); else await quick.enable(id, k, pass, { bio });
        toast({ password: 'מעכשיו המגירה תיפתח בסיסמה', faceid: 'Face ID הופעל', open: 'המגירה תיפתח בלי סיסמה' }[k]); render();
      }
      catch (x) { $('#q-err', v).textContent = errText(x); }
    };
  }
  const al = $('#autolock', v);
  if (al) al.onchange = () => vault.saveSettings({ autoLockMin: Number(al.value) }).then(() => toast('נשמר'));
  const cpf = $('#cpf', v);
  if (cpf) cpf.onsubmit = async e => {
    e.preventDefault();
    const err = $('#cp-err');
    err.textContent = '';
    try {
      const np = $('#cp-new').value, id = vault.current().id;
      await vault.changePassphrase($('#cp-old').value, np);
      if (quick.mode(id) !== 'password' && quick.plugin()) await quick.enable(id, quick.mode(id), np, { bio: quick.plugin() });
      cpf.reset();
      toast('הסיסמה הוחלפה והמגירה הוצפנה מחדש');
    }
    catch (x) { err.textContent = x.message === 'bad-pass' ? 'הסיסמה הנוכחית לא נכונה.' : errText(x); }
  };
}

async function toggleTask(id) {
  const t = vault.get(id);
  t.done = !t.done;
  t.doneAt = t.done ? Date.now() : null;
  await vault.save(t);
  if (t.done) toast('בוצע', { label: 'ביטול', run: () => toggleTask(id) });
}

async function convertInbox(id, type) {
  const src = vault.get(id);
  const it = { id: uid(), type, title: src.title, body: [src.from && 'מאת: ' + src.from, src.body, src.link].filter(Boolean).join('\n'), tags: src.tags || [], created: Date.now(), source: src.source, link: src.link };
  await vault.save(it);
  toast(`נוצר ${TYPES[type].one}`, { label: 'פתיחה', run: () => openEditor(it.id) });
}

async function dismiss(id) {
  const it = vault.get(id);
  const ds = new Set(vault.getSettings().dismissed || []);
  ds.add(id);
  await vault.saveSettings({ dismissed: [...ds].slice(-5000) });
  await vault.remove(id);
  toast('הוסר', { label: 'ביטול', run: async () => { ds.delete(id); await vault.saveSettings({ dismissed: [...ds] }); await vault.save(it); } });
}

async function purge(source) {
  if (!(await ask('מחיקת פריטים מיובאים', `כל הפריטים מ${SOURCES[source]?.name || source} יימחקו מהמגירה. במקור עצמו לא ישתנה דבר.`, 'מחיקה', true))) return;
  for (const i of vault.all().filter(x => x.source === source && (x.type === 'inbox' || x.type === 'event' || source === 'keep'))) await vault.remove(i.id);
  toast('נמחק');
}

function pickFiles(accept) {
  return new Promise(res => {
    const f = $('#filepick');
    f.value = '';
    f.accept = accept;
    f.onchange = () => res([...f.files]);
    f.click();
  });
}

async function runImport(fn, accept, label) {
  const files = await pickFiles(accept);
  if (!files.length) return;
  try {
    const list = await fn(files);
    if (!list.length) return toast(`לא נמצאו ${label} בקבצים שנבחרו`);
    await vault.save(list);
    toast(`יובאו ${list.length} ${label}`);
  } catch (e) { toast(errText(e)); }
}

async function act(name, btn) {
  const busy = async (fn, ok, bad = errText) => {
    btn.disabled = true;
    try { const n = await fn(); toast(ok(n)); } catch (e) { toast(bad(e)); } finally { btn.disabled = false; }
  };
  switch (name) {
    case 'weather-on': await vault.saveSettings({ weather: true }); return render();
    case 'theme-reset': theme.apply(theme.save(theme.DEFAULTS)); return render();
    case 'sync-gmail': return busy(() => sync.syncGmail(), n => `סונכרנו ${n} מיילים`);
    case 'sync-cal': return busy(() => sync.syncCalendar(), n => `סונכרנו ${n} אירועים`);
    case 'dcal-sync': return busy(async () => { const n = await syncDeviceCal(); await vault.saveSettings({ deviceCal: true }); render(); return n; }, n => `סונכרנו ${n} אירועים מהיומן של האייפון`, dcal.errorText);
    case 'dcal-off': await vault.saveSettings({ deviceCal: false }); toast('היומן של האייפון נותק. האירועים שכבר יובאו נשארו.'); return render();
    case 'sync-all': return busy(async () => {
      const gm = auth.googleEnabled('gmail'), gc = auth.googleEnabled('calendar');
      await auth.googleToken([gm && auth.SCOPES.gmail, gc && auth.SCOPES.calendar].filter(Boolean).join(' '));
      const a = gm ? await sync.syncGmail() : 0;
      const b = gc ? await sync.syncCalendar() : 0;
      return [a, b];
    }, ([a, b]) => [auth.googleEnabled('gmail') && `${a} מיילים`, auth.googleEnabled('calendar') && `${b} אירועים`].filter(Boolean).join(' ו-') + ' עודכנו');
    case 'import-ig': return runImport(imp.importInstagram, '.json,application/json', 'פריטים מאינסטגרם');
    case 'import-ics': return runImport(imp.importICS, '.ics,text/calendar', 'אירועים');
    case 'import-keep': return runImport(imp.importKeep, '.json,application/json', 'פתקים');
    case 'finance-on': await vault.saveSettings({ finance: true }); location.hash = '#finance'; return render();
    case 'finance-off': await vault.saveSettings({ finance: false }); toast('מסך הכספים הוסתר. החשבונות נשארו שמורים.'); return render();
    case 'fin-import': return importFinance();
    case 'import-files': return runImport(f => imp.importFiles(f), '.txt,.md,.markdown,.json,text/*', 'פריטים');
    case 'clear-samples': {
      const s = vault.all().filter(i => i.sample);
      for (const i of s) await vault.remove(i.id);
      return toast(`נמחקו ${s.length} פריטים לדוגמה`);
    }
    case 'toggle-done': S.showDone = !S.showDone; return render();
    case 'clear-q': S.query = ''; $('#q').value = ''; return render();
    case 'lock': return lockNow();
    case 'revoke': auth.forgetGoogle(); return toast('הרשאת Google בוטלה');
    case 'backup': {
      const text = await vault.exportBackup();
      const name = `megira-backup-${ymd(Date.now())}.json`;
      const P = window.Capacitor?.Plugins;
      if (auth.isNative() && P?.Filesystem && P?.Share) {
        try {
          const w = await P.Filesystem.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' });
          await P.Share.share({ title: 'גיבוי מוצפן של מגירה', url: w.uri, dialogTitle: 'שמירת הגיבוי' });
          setTimeout(() => P.Filesystem.deleteFile({ path: name, directory: 'CACHE' }).catch(() => {}), 120000);
        } catch (e) { if (!/cancel/i.test(e?.message || '')) toast(errText(e)); }
        return;
      }
      try {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
        a.download = name;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      } catch { /* */ }
      const out = $('#backup-out');
      out.hidden = false;
      out.value = text;
      try { await navigator.clipboard.writeText(text); toast('הגיבוי הורד והועתק'); } catch { toast('אם ההורדה לא התחילה, העתיקו את הגיבוי מהתיבה'); }
      return;
    }
    case 'restore': {
      const [f] = await pickFiles('.json,application/json');
      if (!f) return;
      const pass = await promptPass('סיסמת הגיבוי');
      if (!pass) return;
      try {
        await vault.importBackup(await f.text(), pass);
        toast('הגיבוי שוחזר. פותחים מחדש…');
        setTimeout(() => showGate(), 900);
      } catch (e) { toast(e.message === 'bad-pass' ? 'הסיסמה לא מתאימה לגיבוי' : 'הקובץ אינו גיבוי של מגירה'); }
      return;
    }
    case 'destroy': {
      if (!(await ask('למחוק את כל המגירה?', 'כל הפתקים, המשימות, הרעיונות, החלומות והפריטים המיובאים יימחקו מהמכשיר הזה לצמיתות.', 'מחיקה לצמיתות', true))) return;
      auth.forgetGoogle();
      await quick.disable(vault.current().id, { bio: quick.plugin() });
      await vault.destroy();
      return showGate('המגירה נמחקה מהמכשיר.');
    }
  }
}

function promptPass(title) {
  const d = $('#confirm');
  d.innerHTML = `<form method="dialog" class="dlg"><header><h2>${esc(title)}</h2></header><input type="password" id="pp" autocomplete="current-password" aria-label="סיסמה"><footer><button class="btn" value="no">ביטול</button><button class="btn primary" value="yes">המשך</button></footer></form>`;
  return new Promise(res => { d.onclose = () => res(d.returnValue === 'yes' ? $('#pp').value : ''); d.showModal(); });
}

// =====================================================
//  עורך
// =====================================================
function openAccount(id) {
  const a = id ? structuredClone(vault.get(id)) : { id: uid(), type: 'account', name: '', category: 'checking', balance: 0, balanceKind: 'balance', asOf: null, note: '', created: Date.now(), source: 'me' };
  if (!a) return;
  const d = $('#editor');
  d.innerHTML = `<form method="dialog" class="dlg" id="acf">
    <button value="save" hidden aria-hidden="true" tabindex="-1"></button>
    <header>${ic('wallet')}<h2>${id ? 'חשבון' : 'חשבון חדש'}</h2><button class="btn icon ghost" type="button" data-close aria-label="סגירה">${ic('x')}</button></header>
    <label class="field"><span>שם</span><input id="ac-name" value="${esc(a.name)}" placeholder="למשל עו״ש בבנק" required></label>
    <div class="grid2">
      <label class="field"><span>סוג</span><select id="ac-cat">${fin.CATEGORIES.map(c => `<option value="${c.id}" ${catOf(a) === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
      <label class="field"><span>סכום בשקלים</span><input id="ac-bal" value="${id ? esc(String(a.balance)) : ''}" placeholder="0" required autocomplete="off"></label>
    </div>
    <p class="small muted">בהלוואות ובכרטיסי אשראי רושמים כמה חייבים. הסכום הזה יורד מהשווי הנקי.</p>
    <label class="field"><span>הערה</span><input id="ac-note" value="${esc(a.note || '')}"></label>
    <footer>${id ? '<button class="btn danger" value="delete" formnovalidate>מחיקה</button>' : '<span></span>'}<div class="row"><button class="btn" value="cancel" formnovalidate>ביטול</button><button class="btn primary" value="save">שמירה</button></div></footer>
  </form>`;
  const bal = $('#ac-bal');
  bal.oninput = () => bal.setCustomValidity(fin.parseAmount(bal.value) === null ? 'סכום לא תקין' : '');
  d.onclose = async () => {
    const r = d.returnValue;
    d.returnValue = '';
    if (r === 'delete') {
      const old = vault.get(a.id);
      await vault.remove(a.id);
      return toast('החשבון נמחק', { label: 'ביטול', run: () => vault.save(old) });
    }
    if (r !== 'save') return;
    const balance = fin.parseAmount($('#ac-bal').value), name = $('#ac-name').value.trim();
    if (!name || balance === null) return;
    Object.assign(a, fin.editAccount(a, { name, category: $('#ac-cat').value, balance, note: $('#ac-note').value.trim() }));
    await vault.save(a);
    toast(id ? 'עודכן' : 'נשמר');
  };
  d.querySelector('[data-close]').onclick = () => d.close('cancel');
  d.showModal();
  setTimeout(() => (id ? bal : $('#ac-name')).focus(), 30);
}

async function importFinance() {
  const files = await pickFiles('.xlsx,.xls,.csv,.txt,.json,.htm,.html,.pdf,.png,.jpg,.jpeg,.heic,image/*,application/pdf');
  if (!files.length) return;
  const found = [], bad = [], notes = new Set();
  let later = 0;
  for (const f of files) {
    const ext = f.name.split('.').pop().toLowerCase();
    if (/^(png|jpe?g|heic|pdf)$/.test(ext) || f.type.startsWith('image/')) { later++; continue; }
    try {
      const list = await fin.accountsFromFile(f.name, new Uint8Array(await f.arrayBuffer()));
      if (list.length) found.push(...list); else bad.push(f.name);
    } catch (e) { bad.push(f.name); if (ERR[e?.message]) notes.add(ERR[e.message]); }
  }
  const { save, added, updated, older } = fin.mergeAccounts(items('account'), found, { uid });
  if (save.length) await vault.save(save);
  const parts = [];
  if (save.length) parts.push(`נוספו ${added} חשבונות ועודכנו ${updated}. כדאי לבדוק את הסוג של כל חשבון חדש.`);
  if (older) parts.push(`${older} חשבונות לא עודכנו, כי בקובץ יש נתונים ישנים מאלה שכבר שמורים.`);
  if (bad.length) parts.push(`לא זיהינו טבלה של חשבון ב: ${bad.join(', ')}.`);
  if (later) parts.push('צילומי מסך ו-PDF עוד לא נתמכים. הם יגיעו בעדכון הבא.');
  toast([...parts, ...notes].join(' '), { label: 'הבנתי', run() {} });
}

function openEditor(id, type) {
  const it = id ? structuredClone(vault.get(id)) : newItem(type, '');
  if (!it) return;
  const isNew = !id;
  const T = TYPES[it.type];
  const d = $('#editor');
  const due = it.due ? ymd(it.due) : '';
  d.innerHTML = `<form method="dialog" class="dlg" id="edf">
    <button value="save" hidden aria-hidden="true" tabindex="-1"></button>
    <header><i class="tab t-${it.type}"></i><h2>${isNew ? T.one + ' חדש' + (it.type === 'task' ? 'ה' : '') : T.one}</h2><button class="btn icon ghost" type="button" data-close aria-label="סגירה">${ic('x')}</button></header>
    <input class="title-in" id="ed-title" value="${esc(it.title)}" placeholder="כותרת" aria-label="כותרת">
    <textarea id="ed-body" placeholder="${it.type === 'dream' ? 'מה ראית? מי היה שם? איך הרגיש?' : 'פרטים…'}" aria-label="תוכן">${esc(it.body)}</textarea>
    <div class="grid2">
      ${it.type === 'task' ? `<label class="field"><span>תאריך יעד</span><input type="date" id="ed-due" value="${due}"></label><label class="toggle"><input type="checkbox" id="ed-prio" ${it.prio ? 'checked' : ''}> חשוב</label>` : ''}
      ${it.type === 'dream' ? `<label class="field"><span>הלילה של</span><input type="date" id="ed-ddate" value="${ymd(it.dreamDate || it.created)}"></label><label class="toggle"><input type="checkbox" id="ed-lucid" ${it.lucid ? 'checked' : ''}> חלום צלול</label>` : ''}
      ${it.type === 'idea' ? `<label class="field"><span>שלב</span><select id="ed-lane">${IDEA_LANES.concat([{ id: 'archive', name: 'גנוז' }]).map(l => `<option value="${l.id}" ${it.lane === l.id ? 'selected' : ''}>${l.name}</option>`).join('')}</select></label>` : ''}
      ${it.type === 'note' ? `<label class="toggle"><input type="checkbox" id="ed-color" ${it.color ? 'checked' : ''}> צבע צהוב</label>` : ''}
      <label class="field"><span>תגיות (מופרדות בפסיק)</span><input type="text" id="ed-tags" value="${esc((it.tags || []).join(', '))}"></label>
      <label class="toggle"><input type="checkbox" id="ed-pin" ${it.pinned ? 'checked' : ''}> נעוץ</label>
    </div>
    ${it.type === 'dream' ? `<div class="field"><span>תחושה</span><div class="seg">${MOODS.map(m => `<label><input type="radio" name="mood" value="${m.id}" ${it.mood === m.id ? 'checked' : ''}><i class="tab" style="width:8px;height:14px;background:${m.c}"></i>${m.name}</label>`).join('')}</div></div>` : ''}
    <div class="field"><span>סוג</span><div class="seg">${Object.entries(TYPES).map(([k, t]) => `<label><input type="radio" name="type" value="${k}" ${it.type === k ? 'checked' : ''}>${t.one}</label>`).join('')}</div></div>
    ${it.link ? `<a href="${esc(it.link)}" target="_blank" rel="noopener noreferrer" class="small">${ic('link')} פתיחה במקור</a>` : ''}
    <footer>${isNew ? '<span></span>' : `<button class="btn danger" value="delete" formnovalidate>מחיקה</button>`}<div class="row"><button class="btn" value="cancel" formnovalidate>ביטול</button><button class="btn primary" value="save">שמירה</button></div></footer>
  </form>`;
  d.onclose = async () => {
    const r = d.returnValue;
    d.returnValue = '';
    if (r === 'delete') {
      const old = vault.get(it.id);
      await vault.remove(it.id);
      return toast('נמחק', { label: 'ביטול', run: () => vault.save(old) });
    }
    if (r !== 'save') return;
    it.title = $('#ed-title').value.trim();
    it.body = $('#ed-body').value.trim();
    if (!it.title && !it.body) return;
    it.tags = $('#ed-tags').value.split(/[,،]/).map(s => s.trim().replace(/^#/, '')).filter(Boolean);
    it.pinned = $('#ed-pin').checked;
    const nt = d.querySelector('input[name=type]:checked')?.value || it.type;
    if ($('#ed-due')) { const v = $('#ed-due').value; it.due = v ? sync.localDate(v) : null; it.prio = $('#ed-prio').checked; }
    if ($('#ed-ddate')) { const v = $('#ed-ddate').value; it.dreamDate = v ? sync.localDate(v) : startOfDay(); it.lucid = $('#ed-lucid').checked; it.mood = d.querySelector('input[name=mood]:checked')?.value || ''; }
    if ($('#ed-lane')) it.lane = $('#ed-lane').value;
    if ($('#ed-color')) it.color = $('#ed-color').checked;
    if (nt !== it.type) { it.type = nt; if (nt === 'idea' && !it.lane) it.lane = 'spark'; if (nt === 'dream' && !it.dreamDate) it.dreamDate = startOfDay(); }
    delete it.sample;
    await vault.save(it);
    toast(isNew ? 'נשמר' : 'עודכן');
  };
  d.querySelector('[data-close]').onclick = () => d.close('cancel');
  d.showModal();
  setTimeout(() => (isNew ? $('#ed-title') : $('#ed-body')).focus(), 30);
}

// =====================================================
//  נעילה אוטומטית, גרירת קבצים, ניווט
// =====================================================
function lockNow() {
  auth.forgetGoogle();
  $('#editor').open && $('#editor').close();
  const id = S.identity;
  vault.lock();
  if (id) showUnlock(id, false); else showGate();
}
['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(ev => addEventListener(ev, () => { S.idle = Date.now(); }, { passive: true, capture: true }));
setInterval(() => {
  if (!vault.isOpen() || quick.mode(vault.current().id) === 'open') return;
  const min = Number(vault.getSettings().autoLockMin);
  if (min && Date.now() - S.idle > min * 60000) { lockNow(); toast('המגירה ננעלה אחרי חוסר פעילות'); }
}, 20000);
addEventListener('dragover', e => { if (vault.isOpen()) e.preventDefault(); });
addEventListener('drop', async e => {
  if (!vault.isOpen()) return;
  e.preventDefault();
  const files = [...e.dataTransfer.files];
  if (!files.length) return;
  const ics = files.filter(f => /\.ics$/i.test(f.name));
  const rest = files.filter(f => !/\.ics$/i.test(f.name));
  const list = [...(await imp.importICS(ics)), ...(await imp.importFiles(rest))];
  await vault.save(list);
  toast(`יובאו ${list.length} פריטים`);
});
addEventListener('hashchange', () => { if (vault.isOpen()) { S.query = ''; const q = $('#q'); if (q) q.value = ''; render(); scrollTo(0, 0); } });
vault.onChange(() => { if (vault.isOpen()) render(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') autoDeviceCal(); });
addEventListener('keydown', e => {
  if (!vault.isOpen() || e.target.matches('input,textarea,select') || e.metaKey || e.ctrlKey) return;
  if (e.key === 'n' || e.key === 'מ') { e.preventDefault(); $('#capin')?.focus(); }
  if (e.key === '/') { e.preventDefault(); $('#q')?.focus(); }
});

// =====================================================
//  תוכן לדוגמה
// =====================================================
async function seed() {
  const t0 = startOfDay();
  const H = h => t0 + h * 3600000;
  const now = Date.now();
  const x = (o) => ({ id: uid(), tags: [], body: '', created: now - Math.random() * 5 * DAY, source: 'me', sample: true, ...o });
  await vault.save([
    x({ type: 'note', title: 'מתכון שקשוקה של סבתא', body: '4 עגבניות בשלות, פלפל חריף אחד, שן שום\nלבשל 20 דקות לפני הביצים\nהסוד: כף סילאן בסוף', tags: ['בישול'], pinned: true, color: true }),
    x({ type: 'note', title: 'ספרים לקרוא', body: 'הסיפור שלא נגמר\nסיפור על אהבה וחושך\nהאדם מחפש משמעות', tags: ['קריאה'] }),
    x({ type: 'note', title: 'מספר הלקוח בחברת החשמל', body: 'בחשבונית האחרונה, בפינה העליונה', tags: ['בית'] }),
    x({ type: 'task', title: 'לשלם ארנונה', due: t0 - DAY, prio: true, tags: ['בית'] }),
    x({ type: 'task', title: 'להתקשר לרופאת השיניים לקבוע תור', due: t0 }),
    x({ type: 'task', title: 'לקנות מתנה ליום ההולדת של נועה', due: t0 + 2 * DAY, tags: ['משפחה'] }),
    x({ type: 'task', title: 'לגבות את התמונות מהטלפון', tags: ['טכני'] }),
    x({ type: 'task', title: 'לחדש דרכון', due: t0 + 12 * DAY }),
    x({ type: 'task', title: 'להחזיר את המקדחה לשכן', done: true, doneAt: now - DAY }),
    x({ type: 'idea', title: 'פודקאסט על מקצועות שנעלמו', body: 'לראיין אנשים מבוגרים: סנדלר, מרכזנית, מסדר דפוס', lane: 'spark', tags: ['יצירה'] }),
    x({ type: 'idea', title: 'גינת תבלינים במרפסת', body: 'בזיליקום, נענע, רוזמרין. לבדוק כמה שמש יש בצהריים', lane: 'brew', tags: ['בית'] }),
    x({ type: 'idea', title: 'טיול אופניים סביב הכנרת', body: 'כ-60 ק״מ. באביב, לפני החום', lane: 'go', tags: ['טיולים'] }),
    x({ type: 'idea', title: 'אפליקציה שמזכירה להשקות עציצים', lane: 'spark' }),
    x({ type: 'dream', title: 'עפתי מעל ירושלים', body: 'הבתים היו מאבן כחולה. ידעתי שאני חולם והחלטתי לנחות ליד הכותל, ואז התעוררתי.', dreamDate: t0 - DAY, mood: 'joy', lucid: true, tags: ['תעופה'] }),
    x({ type: 'dream', title: 'מבחן במתמטיקה שלא למדתי אליו', body: 'שוב. הכיתה הייתה בתוך סופרמרקט.', dreamDate: t0 - 3 * DAY, mood: 'scary', tags: ['בית ספר'] }),
    x({ type: 'dream', title: 'חתול שמדבר צרפתית', body: 'הוא הסביר לי איך להגיע לתחנת רכבת שלא קיימת.', dreamDate: t0 - 6 * DAY, mood: 'odd', tags: ['חיות'] }),
    x({ type: 'event', source: 'sample', title: 'ריצת בוקר בפארק', start: H(7), end: H(8), allDay: false }),
    x({ type: 'event', source: 'sample', title: 'פגישת צוות שבועית', start: H(10), end: H(11), location: 'זום', allDay: false }),
    x({ type: 'event', source: 'sample', title: 'ארוחת צהריים עם אמא', start: H(13.5), end: H(14.5), location: 'קפה נחת', allDay: false }),
    x({ type: 'event', source: 'sample', title: 'שיעור גיטרה', start: H(18), end: H(19), allDay: false }),
    x({ type: 'event', source: 'sample', title: 'יום הולדת לנועה', start: t0 + 2 * DAY, end: t0 + 3 * DAY, allDay: true }),
    x({ type: 'event', source: 'sample', title: 'טיפול לרכב', start: H(24 + 8.5), end: H(24 + 9.5), location: 'מוסך השרון', allDay: false }),
    x({ type: 'inbox', source: 'sample', title: 'אישור הזמנה: כרטיסים להופעה', from: 'קופות', body: 'ההזמנה שלך התקבלה. 2 כרטיסים, שורה 12.', date: now - 2 * 3600000, unread: true }),
    x({ type: 'inbox', source: 'sample', title: 'סיכום הפגישה מאתמול', from: 'דנה', body: 'מצרפת את הנקודות שעלו ואת המשימות לכל אחד.', date: now - 20 * 3600000 }),
    x({ type: 'inbox', source: 'sample', title: 'תזכורת: חידוש ביטוח רכב', from: 'סוכנות הביטוח', body: 'הפוליסה מסתיימת בעוד שבועיים.', date: now - 2 * DAY })
  ]);
}

// =====================================================
// בהפעלה: אם יש כספת אחת עם פתיחה מהירה, הולכים ישר אליה
async function boot() {
  const qv = quick.plugin() ? (await db.listVaults()).filter(x => quick.mode(x.id) !== 'password') : [];
  if (qv.length === 1) showUnlock({ provider: qv[0].provider, vaultId: qv[0].id, name: '', email: '' });
  else showGate();
}
theme.apply(theme.load());
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => theme.apply(theme.load())); // פס הסטטוס במצב "לפי המכשיר"
boot();
}
