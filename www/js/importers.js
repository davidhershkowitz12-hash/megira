// ייבוא מקבצים: הקובץ נקרא בדפדפן ולא עולה לשום מקום.
// אינסטגרם: Meta סגרה ב-2024 את ה-API לחשבונות אישיים, ולכן הדרך הפרטית והיציבה היא
// קובץ "הורדת המידע שלך" (JSON). אותו דבר ל-Google Keep (Takeout) וליומן של Apple (ICS).
import { localDate } from './sync.js';

const uid = () => crypto.randomUUID();
const readText = f => f.text();

// טקסט של אינסטגרם מגיע כ-UTF-8 שקודד כ-latin1. מתקנים לעברית תקינה.
function fixMeta(s) {
  if (typeof s !== 'string') return '';
  try { return decodeURIComponent(escape(s)); } catch { return s; }
}

function walk(node, fn, depth = 0) {
  if (depth > 12 || node == null) return;
  if (Array.isArray(node)) { node.forEach(n => walk(n, fn, depth + 1)); return; }
  if (typeof node === 'object') {
    fn(node);
    Object.values(node).forEach(v => walk(v, fn, depth + 1));
  }
}

export async function importInstagram(files) {
  const out = [];
  const seen = new Set();
  for (const f of files) {
    if (!/\.json$/i.test(f.name)) continue;
    let data;
    try { data = JSON.parse(await readText(f)); } catch { continue; }
    const kind = /saved/i.test(f.name) ? 'שמור' : /liked/i.test(f.name) ? 'לייק' : /post|reel|stor/i.test(f.name) ? 'פוסט שלי' : 'אינסטגרם';
    walk(data, o => {
      // שמורים / לייקים: string_map_data או string_list_data עם href
      const sm = o.string_map_data && Object.values(o.string_map_data).find(v => v && v.href);
      const sl = Array.isArray(o.string_list_data) && o.string_list_data.find(v => v && v.href);
      const hit = sm || sl;
      if (hit && /instagram\.com/.test(hit.href)) {
        const id = 'ig:' + hit.href;
        if (seen.has(id)) return;
        seen.add(id);
        const ts = (hit.timestamp || 0) * 1000 || Date.now();
        out.push({
          id, type: 'inbox', source: 'instagram',
          title: (o.title ? '@' + fixMeta(o.title) : 'פוסט באינסטגרם'),
          body: kind, link: hit.href, date: ts, created: ts, tags: [kind]
        });
        return;
      }
      // הפוסטים שלי: media[] עם creation_timestamp ו-title (כיתוב)
      if (Array.isArray(o.media) && o.media.length && (o.creation_timestamp || o.media[0].creation_timestamp)) {
        const ts = (o.creation_timestamp || o.media[0].creation_timestamp) * 1000;
        const caption = fixMeta(o.title || o.media[0].title || '');
        const id = 'ig:post:' + ts;
        if (seen.has(id)) return;
        seen.add(id);
        out.push({
          id, type: 'inbox', source: 'instagram',
          title: caption.split('\n')[0].slice(0, 80) || 'פוסט שלי',
          body: caption, date: ts, created: ts, tags: ['פוסט שלי']
        });
      }
    });
  }
  return out;
}

// ---- ICS (יומן Apple / iCloud / Outlook / כל יומן) ----
function icsDate(v, params) {
  if (/VALUE=DATE(;|$)/.test(params) || /^\d{8}$/.test(v)) {
    return { t: localDate(`${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`), allDay: true };
  }
  const m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/);
  if (!m) return { t: Date.now(), allDay: false };
  const [, y, mo, d, h, mi, s = '0', z] = m;
  const t = z ? Date.UTC(+y, mo - 1, +d, +h, +mi, +s) : new Date(+y, mo - 1, +d, +h, +mi, +s).getTime();
  return { t, allDay: false };
}

const icsText = s => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');

export async function importICS(files) {
  const out = [];
  for (const f of files) {
    const raw = (await readText(f)).replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
    const blocks = raw.split('BEGIN:VEVENT').slice(1);
    for (const b of blocks) {
      const body = b.split('END:VEVENT')[0];
      const ev = {};
      for (const line of body.split(/\r?\n/)) {
        const i = line.indexOf(':');
        if (i < 0) continue;
        const [name, ...p] = line.slice(0, i).split(';');
        ev[name.toUpperCase()] = { v: line.slice(i + 1), p: p.join(';') };
      }
      if (!ev.DTSTART) continue;
      const s = icsDate(ev.DTSTART.v, ev.DTSTART.p);
      const e = ev.DTEND ? icsDate(ev.DTEND.v, ev.DTEND.p) : s;
      out.push({
        id: 'ics:' + (ev.UID?.v || uid()) + ':' + s.t,
        type: 'event', source: 'ics',
        title: icsText(ev.SUMMARY?.v || '(ללא כותרת)'),
        body: icsText(ev.DESCRIPTION?.v || '').slice(0, 2000),
        location: icsText(ev.LOCATION?.v || ''),
        start: s.t, end: e.t, allDay: s.allDay,
        repeats: !!ev.RRULE,
        tags: [], created: s.t
      });
    }
  }
  return out;
}

// ---- Google Keep (Google Takeout) ----
export async function importKeep(files) {
  const out = [];
  for (const f of files) {
    if (!/\.json$/i.test(f.name)) continue;
    let n;
    try { n = JSON.parse(await readText(f)); } catch { continue; }
    if (n.isTrashed || (!n.textContent && !n.listContent && !n.title)) continue;
    const list = (n.listContent || []).map(x => (x.isChecked ? '☑ ' : '☐ ') + x.text).join('\n');
    const ts = Math.round((n.createdTimestampUsec || n.userEditedTimestampUsec || Date.now() * 1000) / 1000);
    out.push({
      id: 'keep:' + f.name + ':' + ts,
      type: 'note', source: 'keep',
      title: n.title || '',
      body: [n.textContent, list].filter(Boolean).join('\n'),
      tags: (n.labels || []).map(l => l.name),
      pinned: !!n.isPinned,
      created: ts
    });
  }
  return out;
}

// ---- קבצי טקסט / Markdown / JSON כלליים ----
export async function importFiles(files, type = 'note') {
  const out = [];
  for (const f of files) {
    const text = await readText(f);
    if (/\.json$/i.test(f.name)) {
      try {
        const data = JSON.parse(text);
        const arr = Array.isArray(data) ? data : data.items || data.notes || [];
        for (const o of arr) {
          if (!o || typeof o !== 'object') continue;
          const body = o.body || o.text || o.content || o.description || '';
          const title = o.title || o.name || '';
          if (!body && !title) continue;
          out.push({ id: uid(), type: ['note', 'task', 'idea', 'dream'].includes(o.type) ? o.type : type, source: 'file', title: String(title), body: String(body), tags: Array.isArray(o.tags) ? o.tags.map(String) : [], created: Date.parse(o.created || o.date) || f.lastModified || Date.now() });
        }
        continue;
      } catch { /* נופל לטקסט רגיל */ }
    }
    const lines = text.replace(/\r/g, '').split('\n');
    const first = (lines[0] || '').replace(/^#+\s*/, '').trim();
    out.push({ id: uid(), type, source: 'file', title: first.slice(0, 120) || f.name, body: lines.slice(1).join('\n').trim(), tags: [], created: f.lastModified || Date.now() });
  }
  return out;
}
