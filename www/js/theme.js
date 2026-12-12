// עיצוב אישי: מצב בהיר/כהה, צבע ראשי, גופן וגודל טקסט.
// נשמר ב-localStorage ולא בכספת: זה לא מידע רגיש, והוא צריך לחול כבר על מסך הכניסה.
const KEY = 'megira-theme';
const DARK_SHADE = 0.7; // במצב כהה הצבע הראשי מעורבב עם 30% שחור
const INK_LIGHT = '#ffffff', INK_DARK = '#11132b';
const VARS = ['--drawer', '--drawer-deep', '--drawer-dim', '--task', '--drawer-ink', '--drawer-text', '--task-ink'];

export const DEFAULTS = { mode: 'system', accent: null, font: 'assistant', size: 'm' };

export const PRESETS = [
  { id: 'blue', name: 'כחול', color: '#2438e8' },
  { id: 'green', name: 'ירוק', color: '#0b7a5d' },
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

export function load(storage) {
  try { return normalize(JSON.parse((storage ?? globalThis.localStorage).getItem(KEY))); } catch { return { ...DEFAULTS }; }
}

export function save(theme, storage) {
  const t = normalize(theme);
  try { (storage ?? globalThis.localStorage).setItem(KEY, JSON.stringify(t)); } catch { /* אחסון חסום: העיצוב יחול רק עד הרענון */ }
  return t;
}

const channels = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const hex = rgb => '#' + rgb.map(c => Math.round(c).toString(16).padStart(2, '0')).join('');
const BLACK = [0, 0, 0], WHITE = [255, 255, 255];
const BG = [channels('#ffffff'), channels('#0c0e22')]; // --bg בבהיר ובכהה, כמו ב-app.css
const mix = (a, b, share) => a.map((c, i) => Math.round(c * share + b[i] * (1 - share)));
const luminance = rgb => {
  const [r, g, b] = rgb.map(c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (x, y) => { const [a, b] = [luminance(x), luminance(y)].sort((p, q) => q - p); return (a + 0.05) / (b + 0.05); };
// הטקסט שנותן ניגודיות גבוהה יותר (WCAG) מול הצבע
const inkForRgb = rgb => (contrast(WHITE, rgb) >= contrast(channels(INK_DARK), rgb) ? INK_LIGHT : INK_DARK);
export const inkFor = hex => inkForRgb(channels(hex));
// הצבע הראשי כטקסט על הרקע: מכהים או מבהירים בצעדים עד ניגודיות 4.5
const readableOn = (rgb, bg, toward) => {
  for (let s = 1; s > 0; s -= 0.05) { const c = mix(rgb, toward, s); if (contrast(c, bg) >= 4.5) return c; }
  return toward;
};
// רקע במעבר עכבר: כהה יותר מתחת לטקסט לבן, בהיר יותר מתחת לטקסט כהה
const deepen = (rgb, ink) => (ink === INK_DARK ? mix(rgb, WHITE, 0.8) : mix(rgb, BLACK, 0.85));

function palette(accent) {
  const light = channels(accent), dark = light.map(c => Math.round(c * DARK_SHADE));
  const ink = [inkForRgb(light), inkForRgb(dark)];
  const text = [readableOn(light, BG[0], BLACK), readableOn(light, BG[1], WHITE)];
  return { light, dark, ink, text };
}

export function statusStyle(theme, prefersDark) {
  const t = normalize(theme);
  const dark = t.mode === 'dark' || (t.mode === 'system' && prefersDark);
  const ink = t.accent ? palette(t.accent).ink[dark ? 1 : 0] : INK_LIGHT; // בלי צבע אישי הטקסט על הפס לבן
  return ink === INK_LIGHT ? 'DARK' : 'LIGHT';
}

export function apply(theme, el = document.documentElement) {
  const t = normalize(theme);
  if (t.mode === 'system') el.removeAttribute('data-theme'); else el.dataset.theme = t.mode;
  el.dataset.font = t.font;
  el.dataset.size = t.size;
  const sb = globalThis.Capacitor?.isNativePlatform?.() && globalThis.Capacitor.Plugins?.StatusBar;
  if (sb) sb.setStyle({ style: statusStyle(t, !!globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches) }).catch(() => {});
  if (!t.accent) { VARS.forEach(v => el.style.removeProperty(v)); return; }
  const p = palette(t.accent);
  const ld = (l, d) => `light-dark(${l}, ${d})`;
  const ink = ld(p.ink[0], p.ink[1]), text = ld(hex(p.text[0]), hex(p.text[1]));
  el.style.setProperty('--drawer', ld(hex(p.light), hex(p.dark)));
  el.style.setProperty('--drawer-deep', ld(hex(deepen(p.light, p.ink[0])), hex(deepen(p.dark, p.ink[1]))));
  el.style.setProperty('--drawer-ink', ink);
  el.style.setProperty('--drawer-dim', ink); // תוויות הניווט בניגודיות מלאה. העמוד הנוכחי מסומן ברקע
  el.style.setProperty('--drawer-text', text);
  el.style.setProperty('--task', text);
  el.style.setProperty('--task-ink', ld(inkForRgb(p.text[0]), inkForRgb(p.text[1])));
}
