// קורא Excel ‏(xlsx) מינימלי: הגיליון הראשון בלבד, כטבלת מחרוזות. בלי ספרייה: zip נפתח עם DecompressionStream של הדפדפן.
const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16)) + b[o + 3] * 0x1000000;

function entries(buf) {
  const b = new Uint8Array(buf);
  let end = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error('not-xlsx');
  const map = new Map();
  let p = u32(b, end + 16);
  for (let n = u16(b, end + 10); n > 0; n--) {
    if (u32(b, p) !== 0x02014b50) throw new Error('not-xlsx');
    const nameLen = u16(b, p + 28), local = u32(b, p + 42);
    const start = local + 30 + u16(b, local + 26) + u16(b, local + 28); // הגדלים מהספרייה המרכזית: בכותרת המקומית הם עשויים להיות 0
    map.set(new TextDecoder().decode(b.subarray(p + 46, p + 46 + nameLen)), { method: u16(b, p + 10), data: b.subarray(start, start + u32(b, p + 20)) });
    p += 46 + nameLen + u16(b, p + 30) + u16(b, p + 32);
  }
  return map;
}

async function file(zip, name) {
  const e = zip.get(name);
  if (!e) return null;
  let bytes = e.data;
  if (e.method === 8) {
    if (typeof DecompressionStream === 'undefined') throw new Error('xlsx-unsupported'); // iOS לפני 16.4
    bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  } else if (e.method !== 0) throw new Error('not-xlsx');
  return new TextDecoder().decode(bytes);
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unxml = s => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, k) => (k[0] === '#'
  ? String.fromCodePoint(k[1].toLowerCase() === 'x' ? parseInt(k.slice(2), 16) : +k.slice(1))
  : ENT[k] ?? m));
// טקסט של תא: כל רצפי <t>, בלי הגייה פונטית (<rPh>)
const texts = xml => [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(m => unxml(m[1])).join('');
const attr = (tag, name) => tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];
const colIndex = letters => [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

export async function readXlsx(buf) {
  const zip = entries(buf);
  const wb = await file(zip, 'xl/workbook.xml');
  if (!wb) throw new Error('not-xlsx');
  const rid = attr(wb.match(/<sheet\b[^>]*>/)?.[0] ?? '', 'r:id');
  const rel = [...((await file(zip, 'xl/_rels/workbook.xml.rels')) ?? '').matchAll(/<Relationship\b[^>]*>/g)].map(m => m[0]).find(t => attr(t, 'Id') === rid);
  const target = rel ? attr(rel, 'Target') : 'worksheets/sheet1.xml';
  const sheet = await file(zip, target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`);
  if (!sheet) throw new Error('not-xlsx');
  const shared = [...((await file(zip, 'xl/sharedStrings.xml')) ?? '').matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map(m => texts(m[1]));
  const rows = [];
  for (const [, body = ''] of sheet.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const row = [];
    for (const [, attrs, inner = ''] of body.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = attrs.match(/\br="([A-Z]+)\d+"/);
      const i = ref ? colIndex(ref[1]) : row.length;
      const t = attr(attrs, 't'), v = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      while (row.length < i) row.push('');
      row[i] = t === 's' ? shared[+v] ?? '' : t === 'inlineStr' ? texts(inner) : t === 'e' ? '' : unxml(v ?? '');
    }
    rows.push(row);
  }
  return rows;
}
