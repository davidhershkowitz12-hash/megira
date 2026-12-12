import { test } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { readXlsx } from '../www/js/xlsx.js';

// zip מינימלי: הקורא לא בודק CRC, ולכן אפשר להשאיר אותו 0
function zip(files) {
  const locals = [], centrals = [];
  let offset = 0;
  for (const f of files) {
    const name = Buffer.from(f.name), data = Buffer.from(f.data);
    const body = f.store ? data : zlib.deflateRawSync(data), method = f.store ? 0 : 8;
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(method, 8);
    lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(name.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(method, 10);
    ch.writeUInt32LE(body.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(offset, 42);
    locals.push(lh, name, body);
    centrals.push(ch, name);
    offset += 30 + name.length + body.length;
  }
  const cd = Buffer.concat(centrals), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  const all = Buffer.concat([...locals, cd, end]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.length);
}

const book = sheetXml => zip([
  { name: '[Content_Types].xml', data: '<?xml version="1.0"?><Types/>', store: true },
  { name: 'xl/workbook.xml', data: '<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="תנועות" sheetId="1" r:id="rId3"/><sheet name="אחר" sheetId="2" r:id="rId4"/></sheets></workbook>' },
  { name: 'xl/_rels/workbook.xml.rels', data: '<Relationships><Relationship Id="rId4" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Target="/xl/worksheets/sheet1.xml"/></Relationships>' },
  { name: 'xl/sharedStrings.xml', data: '<sst><si><t>תאריך</t></si><si><t>תיאור</t></si><si><t>סכום</t></si><si><r><t>שלום</t></r><r><t xml:space="preserve"> עולם</t></r><rPh><t>x</t></rPh></si></sst>' },
  { name: 'xl/worksheets/sheet1.xml', data: sheetXml },
  { name: 'xl/worksheets/sheet2.xml', data: '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>לא זה</t></is></c></row></sheetData></worksheet>' }
]);

test('the first sheet is read with shared, rich and inline strings, numbers and gaps', async () => {
  const sheet = '<worksheet><cols><col min="1" max="3"/></cols><sheetData>'
    + '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s" s="2"><v>2</v></c></row>'
    + '<row r="2"><c r="A2" s="1"><v>46359</v></c><c r="B2" s="1"/><c r="C2"><f>-25/2</f><v>-12.5</v></c></row>'
    + '<row r="3"><c r="A3" t="s"><v>3</v></c><c r="B3" t="inlineStr"><is><t>קפה &amp; עוגה</t></is></c><c r="D3"><v>7</v></c></row>'
    + '</sheetData></worksheet>';
  assert.deepEqual(await readXlsx(book(sheet)), [
    ['תאריך', 'תיאור', 'סכום'],
    ['46359', '', '-12.5'],
    ['שלום עולם', 'קפה & עוגה', '', '7']
  ]);
});

test('a file that is not a zip is rejected', async () => {
  await assert.rejects(readXlsx(new ArrayBuffer(40)));
});
