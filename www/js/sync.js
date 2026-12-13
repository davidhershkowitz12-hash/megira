// סנכרון מ-Gmail ומ-Google Calendar: הדפדפן פונה ישירות ל-Google עם הרשאת קריאה בלבד.
// התוצאות מוצפנות ונשמרות בכספת. שום שרת אחר לא רואה אותן.
import { googleToken, SCOPES } from './auth.js';
import * as vault from './vault.js';

async function gfetch(url, scope) {
  const token = await googleToken(scope);
  const r = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
  if (r.status === 401) throw new Error('auth-expired');
  if (!r.ok) throw new Error('google-' + r.status);
  return r.json();
}

export function mergeImported(list) {
  const dismissed = new Set(vault.getSettings().dismissed || []);
  const out = [];
  for (const it of list) {
    if (dismissed.has(it.id)) continue;
    const old = vault.get(it.id);
    out.push(old ? { ...old, ...it, created: old.created, done: old.done, pinned: old.pinned } : it);
  }
  return out;
}

function header(msg, name) {
  return msg.payload?.headers?.find(h => h.name.toLowerCase() === name.toLowerCase())?.value || '';
}

function cleanFrom(v) {
  const m = v.match(/^\s*"?([^"<]+?)"?\s*<[^>]+>/);
  return (m ? m[1] : v).trim();
}

export async function syncGmail({ days = 7, max = 25 } = {}) {
  const q = encodeURIComponent(`in:inbox newer_than:${days}d -category:promotions -category:social`);
  const list = await gfetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${max}&q=${q}`, SCOPES.gmail);
  const ids = (list.messages || []).map(m => m.id);
  const msgs = [];
  for (let i = 0; i < ids.length; i += 5) {
    const chunk = await Promise.all(ids.slice(i, i + 5).map(id =>
      gfetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`, SCOPES.gmail)
    ));
    msgs.push(...chunk);
  }
  const items = msgs.map(m => ({
    id: 'gmail:' + m.id,
    type: 'inbox',
    source: 'gmail',
    title: header(m, 'Subject') || '(ללא נושא)',
    body: decodeEntities(m.snippet || ''),
    from: cleanFrom(header(m, 'From')),
    date: Number(m.internalDate) || Date.now(),
    unread: (m.labelIds || []).includes('UNREAD'),
    link: `https://mail.google.com/mail/u/0/#all/${m.threadId}`,
    tags: [],
    created: Number(m.internalDate) || Date.now()
  }));
  const merged = mergeImported(items);
  await vault.save(merged);
  await vault.saveSettings({ lastGmail: Date.now() });
  return merged.length;
}

function decodeEntities(s) {
  const t = document.createElement('textarea');
  t.innerHTML = s;
  return t.value;
}

export async function syncCalendar({ back = 1, ahead = 30 } = {}) {
  const now = new Date();
  const min = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back).toISOString();
  const max = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ahead).toISOString();
  const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=250&timeMin=${encodeURIComponent(min)}&timeMax=${encodeURIComponent(max)}`;
  const data = await gfetch(url, SCOPES.calendar);
  const items = (data.items || []).filter(e => e.status !== 'cancelled').map(e => {
    const allDay = !!e.start?.date;
    const start = allDay ? localDate(e.start.date) : new Date(e.start.dateTime).getTime();
    const end = allDay ? localDate(e.end.date) : new Date(e.end?.dateTime || e.start.dateTime).getTime();
    return {
      id: 'gcal:' + e.id,
      type: 'event',
      source: 'gcal',
      title: e.summary || '(ללא כותרת)',
      body: e.description ? stripHtml(e.description).slice(0, 2000) : '',
      location: e.location || '',
      start, end, allDay,
      link: e.htmlLink || '',
      tags: [],
      created: start
    };
  });
  // אירועים שנמחקו ביומן נמחקים גם כאן (רק בטווח שסונכרן)
  const fresh = new Set(items.map(i => i.id));
  const minT = new Date(min).getTime(), maxT = new Date(max).getTime();
  for (const old of vault.all()) {
    if (old.source === 'gcal' && old.start >= minT && old.start < maxT && !fresh.has(old.id)) await vault.remove(old.id);
  }
  await vault.save(mergeImported(items));
  await vault.saveSettings({ lastCalendar: Date.now() });
  return items.length;
}

export function localDate(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
}

function stripHtml(s) {
  const d = new DOMParser().parseFromString(s, 'text/html');
  return d.body.textContent || '';
}
