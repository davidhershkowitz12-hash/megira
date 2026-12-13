// היומן של האייפון (EventKit), דרך התוסף הנייטיב DeviceCalendar (iOS בלבד).
// כולל כל יומן שמחובר באייפון: Google, iCloud, Outlook. קריאה בלבד, בלי שרת.
const DAY = 86400000;
const EVERY = 10 * 60000;

export const toItems = events => events.map(e => ({
  id: 'dcal:' + e.id,
  type: 'event',
  source: 'dcal',
  title: e.title || '(ללא כותרת)',
  body: (e.notes || '').slice(0, 2000),
  location: e.location || '',
  start: e.start, end: e.end, allDay: !!e.allDay,
  link: '', tags: [],
  created: e.start
}));

// אותו טווח כמו יומן Google: מאתמול ועד 30 יום קדימה
export async function sync({ plugin, vault, merge, now = Date.now() }) {
  const d = new Date(now);
  const from = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1).getTime();
  const to = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 30).getTime();
  const { events = [] } = await plugin.events({ from, to });
  const items = toItems(events);
  const fresh = new Set(items.map(i => i.id));
  for (const old of vault.all()) {
    if (old.source === 'dcal' && old.start >= from && old.start < to && !fresh.has(old.id)) await vault.remove(old.id);
  }
  await vault.save(merge(items));
  await vault.saveSettings({ lastDeviceCal: now });
  return items.length;
}

export const due = (settings, now = Date.now()) => !!settings.deviceCal && now - (settings.lastDeviceCal || 0) > EVERY;

export const errorText = e => (e?.code === 'denied'
  ? 'אין הרשאה ליומן. אפשר לאשר בהגדרות ← מגירה ← יומנים.'
  : 'לא הצלחנו לקרוא את היומן של האייפון.');

export const plugin = () => (globalThis.Capacitor?.isNativePlatform?.() && globalThis.Capacitor.Plugins?.DeviceCalendar) || null;
