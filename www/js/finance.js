// כספים: סיווג חשבונות, פענוח סכומים ודפי חשבון, וסיכום. הכול במכשיר, בלי רשת.
export const CATEGORIES = [
  { id: 'checking', name: 'עו"ש', kind: 'asset' },
  { id: 'savings', name: 'חסכונות ופיקדונות', kind: 'asset' },
  { id: 'pension', name: 'קופות גמל, פנסיה והשתלמות', kind: 'asset' },
  { id: 'investment', name: 'בית השקעות', kind: 'asset' },
  { id: 'bit', name: 'ביט', kind: 'asset' },
  { id: 'paybox', name: 'פייבוקס', kind: 'asset' },
  { id: 'cash', name: 'מזומן', kind: 'asset' },
  { id: 'other', name: 'אחר', kind: 'asset' },
  { id: 'credit', name: 'כרטיסי אשראי', kind: 'debt' },
  { id: 'loan', name: 'הלוואות ומשכנתא', kind: 'debt' }
];
const KIND = Object.fromEntries(CATEGORIES.map(c => [c.id, c.kind]));

// מילה עברית שלמה, אולי עם אות שימוש לפניה ("בביט"), כדי ש"ביטוח" לא ייחשב ביט
const W = w => new RegExp(`(?:^|[^א-ת])[ובלמהש]?(?:${w})(?![א-ת])`, 'i');
const RULES = [
  ['bit', [W('ביט'), /\bbit\b/i]],
  ['paybox', [/paybox|פייבוקס|פיי בוקס/i]],
  ['loan', [/הלווא|משכנת|\bloan|mortgage/i]],
  ['credit', [/אשראי|ויזה|ישראכרט|אמריקן אקספרס|דיינרס|\bvisa\b|isracard|mastercard|amex|diners|\bmax\b/i, W('מקס|כאל')]],
  ['pension', [/פנסי|גמל|השתלמות|ביטוח מנהלים|pension|provident/i]],
  ['investment', [/השקעות|ני["״]ע|ניירות ערך|מניות|ברוקר|broker|invest|portfolio|stocks/i]],
  ['savings', [/חיסכון|חסכון|חסכונות|פיקדון|פקדון|פק["״]מ|savings/i]]
];
export const classify = text => (RULES.find(([, res]) => res.some(r => r.test(String(text ?? '')))) ?? ['checking'])[0];

export function parseAmount(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  let t = String(v ?? '')
    .replace(/[\s ‎‏‪-‮⁦-⁩]/g, '')
    .replace(/₪|ש["״]ח|NIS|ILS|\$|€/gi, '')
    .replace(/−/g, '-');
  let neg = false;
  if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1); }
  if (t.startsWith('-')) { neg = !neg; t = t.slice(1); } else if (t.endsWith('-')) { neg = !neg; t = t.slice(0, -1); }
  t = t.replace(/^\+/, '').replace(/,/g, '');
  if (!/^(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i.test(t)) return null;
  return neg ? -Number(t) : Number(t);
}

const iso = (y, m, d) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null);
export function parseDate(v) {
  const s = String(v ?? '').trim();
  let m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return iso(+m[1], +m[2], +m[3]);
  if ((m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})(?:\s.*)?$/))) return iso(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  if (/^\d{5}(\.\d+)?$/.test(s)) return new Date(Date.UTC(1899, 11, 30) + Math.floor(+s) * 864e5).toISOString().slice(0, 10); // מספר סידורי של Excel
  return null;
}

export function parseCSV(text) {
  const s = String(text).replace(/^﻿/, '');
  const first = s.split(/\r?\n/).find(l => l.trim()) ?? '';
  const delim = [',', ';', '\t'].reduce((a, b) => (first.split(b).length > first.split(a).length ? b : a));
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  row.push(cell); rows.push(row);
  return rows.filter(r => r.some(c => c.trim() !== ''));
}

const H = {
  date: /תאריך|date/i,
  desc: /תיאור|פרטים|פעולה|בית העסק|description|details|payee|merchant|memo/i,
  amount: /סכום|amount/i,
  debit: /חובה|debit|withdraw/i,
  credit: /זכות|^credit$|deposit/i,
  balance: /יתרה|צבירה|שווי|balance/i,
  name: /סוג|שם|מוצר|קופה|קרן|חשבון|חברה|account|name|product|fund/i
};
const TOTAL = /סה["״]?כ|total/i;
const r2 = n => Math.round(n * 100) / 100;
const text = c => String(c ?? '').trim();
const fileTitle = f => String(f ?? '').replace(/\.[^.]+$/, '').replace(/_+/g, ' ').trim() || 'חשבון';

function columns(row) {
  const h = row.map(text);
  const col = re => h.findIndex(c => re.test(c));
  const charged = h.findIndex(c => H.amount.test(c) && /חיוב/.test(c));
  const k = { date: col(H.date), desc: col(H.desc), amount: charged >= 0 ? charged : col(H.amount), debit: col(H.debit), credit: col(H.credit), balance: col(H.balance), name: col(H.name) };
  if (k.debit >= 0 && k.debit === k.credit) { if (k.amount < 0) k.amount = k.debit; k.debit = k.credit = -1; } // עמודה אחת "זכות/חובה"
  return k;
}

// דף חשבון: תנועות עם תאריך. היתרה מהתנועה האחרונה, ואם אין עמודת יתרה, סכום התנועות.
export function readStatement(rows, fileName) {
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const k = columns(rows[i]);
    if (k.date < 0 || (k.desc < 0 && k.amount < 0 && k.debit < 0 && k.credit < 0)) continue;
    const data = [];
    for (const r of rows.slice(i + 1)) {
      const date = parseDate(r[k.date]);
      if (!date || r.some(c => TOTAL.test(text(c)))) continue;
      const bal = k.balance >= 0 ? parseAmount(r[k.balance]) : null;
      const cr = k.credit >= 0 ? parseAmount(r[k.credit]) : null, db = k.debit >= 0 ? parseAmount(r[k.debit]) : null;
      const amt = k.amount >= 0 ? parseAmount(r[k.amount]) : (cr === null && db === null ? null : (cr ?? 0) - Math.abs(db ?? 0));
      if (bal !== null || amt !== null) data.push({ date, bal, amt });
    }
    if (!data.length) return null;
    const newestFirst = data[0].date > data[data.length - 1].date;
    const latest = list => list.reduce((m, d) => (d.date > m ? d.date : m), '');
    const withBal = data.filter(d => d.bal !== null);
    const category = classify([fileName, ...rows.slice(0, i + 1).flat()].join(' '));
    const base = { name: fileTitle(fileName), category };
    if (withBal.length) {
      const asOf = latest(withBal);
      const same = withBal.filter(d => d.date === asOf);
      const pick = newestFirst ? same[0] : same[same.length - 1];
      return { ...base, balance: pick.bal, balanceKind: 'balance', asOf, count: data.length };
    }
    return { ...base, balance: r2(data.reduce((s, d) => s + (d.amt ?? 0), 0)), balanceKind: 'sum', asOf: latest(data), count: data.length };
  }
  return null;
}

// רשימת אחזקות (למשל דוח המסלקה הפנסיונית): שורה לכל חשבון, עם עמודת יתרה ובלי עמודת תיאור.
function readHoldings(rows, fileName) {
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const k = columns(rows[i]);
    if (k.balance < 0 || k.name < 0 || k.desc >= 0 || k.debit >= 0 || k.credit >= 0) continue;
    const fileCat = classify([fileName, ...rows.slice(0, i + 1).flat()].join(' '));
    const list = [];
    for (const r of rows.slice(i + 1)) {
      const balance = parseAmount(r[k.balance]);
      const name = r.map(text).filter((c, j) => j !== k.balance && c && parseAmount(c) === null && !parseDate(c)).join(' ');
      if (balance === null || !name || TOTAL.test(name)) continue;
      const own = classify(name);
      list.push({ name, category: own === 'checking' ? fileCat : own, balance, balanceKind: 'balance', asOf: null, count: 1 });
    }
    if (list.length) return list;
  }
  return [];
}

export function readAccounts(rows, fileName) {
  const held = readHoldings(rows, fileName);
  if (held.length) return held;
  const st = readStatement(rows, fileName);
  return st ? [st] : [];
}

const IDS = new Set(CATEGORIES.map(c => c.id));
export function fromJSON(data, fileName) {
  const list = Array.isArray(data) ? data : Array.isArray(data?.accounts) ? data.accounts : Array.isArray(data?.transactions) ? data.transactions : null;
  if (!list?.length || !list.every(o => o && typeof o === 'object')) return [];
  if (list.every(o => 'name' in o && ('balance' in o || 'amount' in o))) {
    return list.map(o => {
      const balance = parseAmount(o.balance ?? o.amount);
      const hint = text(o.category ?? o.type);
      return balance === null ? null : {
        name: text(o.name) || fileTitle(fileName), category: IDS.has(hint) ? hint : classify(`${hint} ${o.name}`),
        balance, balanceKind: 'balance', asOf: parseDate(o.asOf ?? o.date), count: 1
      };
    }).filter(Boolean);
  }
  const keys = [...new Set(list.flatMap(o => Object.keys(o)))];
  return readAccounts([keys, ...list.map(o => keys.map(key => o[key] ?? ''))], fileName);
}

export function summarize(accounts) {
  const byCategory = {};
  let assets = 0, debts = 0;
  for (const a of accounts) {
    const cat = KIND[a.category] ? a.category : 'other';
    const v = KIND[cat] === 'debt' ? Math.abs(+a.balance || 0) : +a.balance || 0;
    byCategory[cat] = r2((byCategory[cat] ?? 0) + v);
    if (KIND[cat] === 'debt') debts += v; else assets += v;
  }
  return { byCategory, assets: r2(assets), debts: r2(debts), net: r2(assets - debts) };
}

// קובצי CSV מבנקים בישראל נשמרים לא פעם בקידוד Windows-1255 ולא ב-UTF-8
export function decodeText(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1255').decode(bytes); }
}
