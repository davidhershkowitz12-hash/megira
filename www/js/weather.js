// מזג אוויר מ-WeatherKit של Apple, דרך התוסף הנייטיב Weather (iOS בלבד).
// המיקום לא נשמר. התוצאה נשמרת בזיכרון בלבד, ל-30 דקות.
export const CONDITION_HE = {
  clear: 'בהיר', mostlyClear: 'בהיר ברובו', partlyCloudy: 'מעונן חלקית', mostlyCloudy: 'מעונן ברובו', cloudy: 'מעונן',
  foggy: 'ערפל', haze: 'אובך', smoky: 'עשן', blowingDust: 'סופת אבק', breezy: 'משב רוח', windy: 'רוחות חזקות',
  drizzle: 'טפטוף', rain: 'גשם', heavyRain: 'גשם כבד', sunShowers: 'ממטרים', freezingDrizzle: 'טפטוף קפוא', freezingRain: 'גשם קפוא',
  isolatedThunderstorms: 'סופות רעמים מקומיות', scatteredThunderstorms: 'סופות רעמים', thunderstorms: 'סופות רעמים', strongStorms: 'סערה',
  hail: 'ברד', sleet: 'שלג מעורב בגשם', wintryMix: 'שלג וגשם', flurries: 'פתיתי שלג', sunFlurries: 'פתיתי שלג', snow: 'שלג',
  heavySnow: 'שלג כבד', blowingSnow: 'סופת שלג', blizzard: 'סופת שלגים', frigid: 'קור עז', hot: 'חם מאוד',
  hurricane: 'הוריקן', tropicalStorm: 'סערה טרופית'
};
const TTL = 30 * 60000;
let cache = null;

export const conditionHe = raw => (Object.hasOwn(CONDITION_HE, raw) ? CONDITION_HE[raw] : 'מזג אוויר');

export function temp(c) {
  const r = Math.round(c) || 0; // בלי "-0"
  return r < 0 ? `⁦${r}°⁩` : `${r}°`; // בידוד כיוון: המינוס נשאר משמאל למספר
}

export const line = w => `${temp(w.temp)} · ${conditionHe(w.condition)} · ${temp(w.high)}/${temp(w.low)}`;

export const errorText = e => (e?.code === 'denied'
  ? 'אין הרשאת מיקום. אפשר לאשר בהגדרות ← מגירה ← מיקום.'
  : 'לא הצלחנו לטעון את מזג האוויר.');

export async function get({ plugin, now = Date.now() }) {
  if (cache && now - cache.at < TTL) return cache.data;
  const data = await plugin.current();
  cache = { at: now, data };
  return data;
}

export const clearCache = () => { cache = null; };

export const plugin = () => (globalThis.Capacitor?.isNativePlatform?.() && globalThis.Capacitor.Plugins?.Weather) || null;
