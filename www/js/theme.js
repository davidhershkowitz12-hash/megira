// עיצוב אישי: מצב בהיר/כהה, צבע ראשי, גופן וגודל טקסט.
// נשמר ב-localStorage ולא בכספת: זה לא מידע רגיש, והוא צריך לחול כבר על מסך הכניסה.
const KEY = 'megira-theme';
const DARK_SHADE = 0.7; // במצב כהה הצבע הראשי מעורבב עם 30% שחור
const INK_LIGHT = '#ffffff', INK_DARK = '#11132b';
const VARS = ['--drawer', '--drawer-deep', '--drawer-dim', '--task', '--drawer-ink'];

export const DEFAULTS = { mode: 'system', accent: null, font: 'assistant', size: 'm' };

export const PRESETS = [
  { id: 'blue', name: 'כחול', color: '#2438e8' },
  { id: 'green', name: 'ירוק', color: '#0f8a6a' },
  { id: 'violet', name: 'סגול', color: '#6b4cff' },
  { id: 'pink', name: 'ורוד', color: '#d6336c' },
  { id: 'orange', name: 'כתום', color: '#e8590c' },
  { id: 'gray', name: 'אפור', color: '#495057' }
];

const pick = (v, allowed, def) => (allowed.includes(v) ? v : def);

export function normalize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    mode: pick(r.mode, ['system', 'light', 'dark'], DEFAULTS.mode),
    accent: typeof r.accent === 'string' && /^#[0-9a-f]{6}$/i.test(r.accent) ? r.accent.toLowerCase() : null,
    font: pick(r.font, ['assistant', 'rubik'], DEFAULTS.font),
    size: pick(r.size, ['s', 'm', 'l'], DEFAULTS.size)
  };
}

export function load(storage = globalThis.localStorage) {
  try { return normalize(JSON.parse(storage.getItem(KEY))); } catch { return { ...DEFAULTS }; }
}

export function save(theme, storage = globalThis.localStorage) {
  const t = normalize(theme);
  try { storage.setItem(KEY, JSON.stringify(t)); } catch { /* אחסון חסום: העיצוב יחול רק עד הרענון */ }
  return t;
}

const channels = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const luminance = rgb => {
  const [r, g, b] = rgb.map(c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
// הטקסט שנותן ניגודיות גבוהה יותר (WCAG) מול הצבע
const inkForRgb = rgb => {
  const l = luminance(rgb);
  return 1.05 / (l + 0.05) >= (l + 0.05) / (luminance(channels(INK_DARK)) + 0.05) ? INK_LIGHT : INK_DARK;
};
export const inkFor = hex => inkForRgb(channels(hex));

export function apply(theme, el = document.documentElement) {
  const t = normalize(theme);
  if (t.mode === 'system') el.removeAttribute('data-theme'); else el.dataset.theme = t.mode;
  el.dataset.font = t.font;
  el.dataset.size = t.size;
  if (!t.accent) { VARS.forEach(v => el.style.removeProperty(v)); return; }
  const a = t.accent;
  const darkInk = inkForRgb(channels(a).map(c => Math.round(c * DARK_SHADE)));
  el.style.setProperty('--drawer', `light-dark(${a}, color-mix(in srgb, ${a} ${DARK_SHADE * 100}%, black))`);
  el.style.setProperty('--drawer-deep', `light-dark(color-mix(in srgb, ${a} 85%, black), color-mix(in srgb, ${a} 50%, black))`);
  el.style.setProperty('--drawer-ink', `light-dark(${inkFor(a)}, ${darkInk})`);
  el.style.setProperty('--drawer-dim', 'color-mix(in srgb, var(--drawer-ink) 72%, var(--drawer))');
  el.style.setProperty('--task', `light-dark(${a}, color-mix(in srgb, ${a} 60%, white))`);
}
