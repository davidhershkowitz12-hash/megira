import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES, classify, parseAmount, parseCSV, readStatement, readAccounts, fromJSON, summarize, mergeAccounts, parseHTMLTable, accountsFromFile, editAccount } from '../www/js/finance.js';

test('categories cover the requested kinds, with loans and credit cards as debts', () => {
  const ids = CATEGORIES.map(c => c.id);
  for (const id of ['checking', 'savings', 'pension', 'investment', 'bit', 'paybox', 'loan', 'credit']) assert.ok(ids.includes(id), id);
  const kind = id => CATEGORIES.find(c => c.id === id).kind;
  assert.equal(kind('loan'), 'debt');
  assert.equal(kind('credit'), 'debt');
  assert.equal(kind('savings'), 'asset');
});

test('classify reads Hebrew and English hints, and "ביטוח" is not Bit', () => {
  assert.equal(classify('פירוט תנועות בביט'), 'bit');
  assert.equal(classify('ביטוח מנהלים מגדל'), 'pension');
  assert.equal(classify('PayBox history'), 'paybox');
  assert.equal(classify('יתרת משכנתא'), 'loan');
  assert.equal(classify('פירוט חיובים ויזה כאל'), 'credit');
  assert.equal(classify('מקסימום'), 'checking');
  assert.equal(classify('קרן השתלמות'), 'pension');
  assert.equal(classify('תיק ני"ע'), 'investment');
  assert.equal(classify('פק"מ 3 חודשים'), 'savings');
  assert.equal(classify('Date Description Deposit Balance'), 'checking');
  assert.equal(classify('תנועות בחשבון'), 'checking');
});

test('amounts in Israeli formats', () => {
  assert.equal(parseAmount('₪1,234.50'), 1234.5);
  assert.equal(parseAmount('1,234.50-'), -1234.5);
  assert.equal(parseAmount('(1,234)'), -1234);
  assert.equal(parseAmount('-1234'), -1234);
  assert.equal(parseAmount('‏-1,200.00 ₪'), -1200);
  assert.equal(parseAmount('12 ש"ח'), 12);
  assert.equal(parseAmount('−7'), -7);
  assert.equal(parseAmount(5), 5);
  assert.equal(parseAmount(''), null);
  assert.equal(parseAmount('אין'), null);
  assert.equal(parseAmount('12/03/2026'), null);
});

test('CSV with a BOM, quoted commas, doubled quotes and other delimiters', () => {
  assert.deepEqual(parseCSV('﻿א,ב\r\n"1,000",2\r\n'), [['א', 'ב'], ['1,000', '2']]);
  assert.deepEqual(parseCSV('a;b\n1;"x ""y"""'), [['a', 'b'], ['1', 'x "y"']]);
  assert.deepEqual(parseCSV('a\tb\n1\t2'), [['a', 'b'], ['1', '2']]);
  assert.deepEqual(parseCSV('a,b\n\n1,2\n'), [['a', 'b'], ['1', '2']]);
});

test('a bank statement gives the balance on the latest date', () => {
  const rows = [
    ['בנק לדוגמה - תנועות בחשבון'],
    ['תאריך', 'תיאור', 'בחובה', 'בזכות', 'היתרה בש"ח'],
    ['01/12/2026', 'משכורת', '', '12,000.00', '15,000.00'],
    ['05/12/2026', 'שכר דירה', '4,500.00', '', '10,500.00'],
    ['03/12/2026', 'סופר', '500.00', '', '14,500.00'],
    ['', 'סה"כ', '5,000.00', '12,000.00', ''],
  ];
  assert.deepEqual(readStatement(rows, 'עובר_ושב.csv'),
    { name: 'עובר ושב', key: 's|עובר ושב', category: 'checking', balance: 10500, balanceKind: 'balance', asOf: '2026-12-05', count: 3 });
});

test('a newest-first statement picks the newest balance of the newest day', () => {
  const rows = [
    ['Date', 'Description', 'Amount', 'Balance'],
    ['2026-12-06', 'Coffee', '-12', '988'],
    ['2026-12-06', 'Refund', '100', '1000'],
    ['2026-12-01', 'Opening', '900', '900'],
  ];
  assert.equal(readStatement(rows, 'export.csv').balance, 988);
});

test('one column for both debit and credit is read as a signed amount', () => {
  const rows = [['תאריך', 'תיאור התנועה', '₪ זכות/חובה'], ['01/12/2026', 'א', '-100'], ['02/12/2026', 'ב', '40']];
  const a = readStatement(rows, 'דיסקונט.csv');
  assert.equal(a.balance, -60);
  assert.equal(a.balanceKind, 'sum');
});

test('a statement without a balance column sums the charges and says so', () => {
  const rows = [
    ['תאריך עסקה', 'שם בית העסק', 'סכום עסקה', 'סכום חיוב'],
    ['02/12/26', 'סופר', '₪260.00', '₪250.00'],
    ['04/12/26', 'דלק', '₪300.00', '₪300.00'],
    ['', 'סה"כ לחיוב', '', '₪550.00'],
  ];
  const a = readStatement(rows, 'פירוט ויזה.xlsx');
  assert.deepEqual(a, { name: 'פירוט ויזה', key: 's|פירוט ויזה', category: 'credit', balance: 550, balanceKind: 'sum', asOf: '2026-12-04', count: 2 });
});

test('Excel serial dates are understood', () => {
  const rows = [['תאריך', 'סכום', 'יתרה'], ['46358', '10', '110'], ['46359', '-5', '105']];
  assert.equal(readStatement(rows, 'a.xlsx').asOf, '2026-12-03');
});

test('a file without a recognizable table gives nothing', () => {
  assert.equal(readStatement([['שלום'], ['עולם']], 'x.csv'), null);
  assert.equal(readStatement([['תאריך', 'יתרה']], 'x.csv'), null);
  assert.deepEqual(readAccounts([['שלום']], 'x.csv'), []);
});

test('a holdings list becomes one account per row, even with a join date column', () => {
  const rows = [
    ['סוג מוצר', 'שם החברה המנהלת', 'מספר חשבון', 'תאריך הצטרפות', 'יתרה'],
    ['קרן השתלמות', 'אלטשולר', '12345', '01/01/2020', '85,000'],
    ['קופת גמל', 'מור', '67890', '01/06/2018', '40,000'],
    ['פוליסת חיסכון', 'הראל', '11111', '01/01/2021', '12,500'],
    ['סה"כ', '', '', '', '137,500'],
  ];
  assert.deepEqual(readAccounts(rows, 'מסלקה.xlsx').map(a => [a.name, a.category, a.balance]), [
    ['קרן השתלמות אלטשולר', 'pension', 85000],
    ['קופת גמל מור', 'pension', 40000],
    ['פוליסת חיסכון הראל', 'savings', 12500],
  ]);
});

test('holdings whose names say nothing take the category of the file', () => {
  const rows = [['שם נייר', 'כמות', 'שווי'], ['טבע', '10', '3,500'], ['אלביט', '2', '1,800']];
  assert.deepEqual(readAccounts(rows, 'תיק השקעות.csv').map(a => a.category), ['investment', 'investment']);
});

test('JSON: account lists with free-text categories, and transaction arrays', () => {
  const list = fromJSON({ accounts: [
    { name: 'עו"ש לאומי', category: 'checking', balance: 3200 },
    { name: 'ביט', balance: '150' },
    { name: 'משכנתא', type: 'הלוואה', amount: -450000 },
  ] }, 'x.json');
  assert.deepEqual(list.map(a => [a.name, a.category, a.balance]),
    [['עו"ש לאומי', 'checking', 3200], ['ביט', 'bit', 150], ['משכנתא', 'loan', -450000]]);
  assert.equal(fromJSON([{ date: '2026-12-01', description: 'x', amount: 10, balance: 110 }], 'bank.json')[0].balance, 110);
  assert.deepEqual(fromJSON({ hello: 1 }, 'x.json'), []);
});

test('summary: debts count as amounts owed and the net subtracts them', () => {
  const s = summarize([
    { category: 'checking', balance: 10000.1 },
    { category: 'checking', balance: -2000.2 },
    { category: 'pension', balance: 85000 },
    { category: 'credit', balance: 550 },
    { category: 'loan', balance: -450000 },
    { category: 'nonsense', balance: 5 },
  ]);
  assert.deepEqual(s, { byCategory: { checking: 7999.9, pension: 85000, credit: 550, loan: 450000, other: 5 }, assets: 93004.9, debts: 450550, net: -357545.1 });
});

test('file text is read as UTF-8, or as Windows Hebrew (1255) when it is not valid UTF-8', async () => {
  const { decodeText } = await import('../www/js/finance.js');
  assert.equal(decodeText(new Uint8Array([0xf9, 0xec, 0xe5, 0xed])), 'שלום');
  assert.equal(decodeText(new TextEncoder().encode('יתרה,1')), 'יתרה,1');
});

test('a decimal comma (European CSV) is read as a decimal point, thousands commas stay', () => {
  assert.equal(parseAmount('10500,50'), 10500.5);
  assert.equal(parseAmount('1.234,50'), 1234.5);
  assert.equal(parseAmount('12,5'), 12.5);
  assert.equal(parseAmount('1,234'), 1234);
  assert.equal(parseAmount('1,000,000'), 1000000);
});

test('the category of a statement comes from the file name and the columns, not from a credit line above the table', () => {
  const rows = [['מסגרת אשראי: 10,000'], ['תאריך', 'תיאור', 'חובה', 'זכות', 'יתרה'], ['01/12/2026', 'משכורת', '', '12000', '10500']];
  assert.equal(readStatement(rows, 'export.csv').category, 'checking');
});

test('a card statement with a neutral file name is a credit card by its columns', () => {
  const rows = [['תאריך עסקה', 'שם בית עסק', 'סכום חיוב', "מס' שובר"], ['02/12/26', 'סופר', '₪250.00', '123']];
  assert.equal(readStatement(rows, 'export.csv').category, 'credit');
});

test('a title above the table can still name a non-debt kind', () => {
  const rows = [['היסטוריית פעולות בביט'], ['תאריך', 'תיאור', 'סכום'], ['01/12/2026', 'העברה', '100']];
  assert.equal(readStatement(rows, 'export.csv').category, 'bit');
});

test('"יתרת…" headers are balance columns, in statements and in holdings', () => {
  const loan = [['תאריך', 'תיאור', 'סכום', 'יתרת קרן'], ['01/11/2026', 'תשלום', '3000', '450500'], ['01/12/2026', 'תשלום', '3000', '447500']];
  const a = readStatement(loan, 'משכנתא.csv');
  assert.deepEqual([a.category, a.balance, a.balanceKind], ['loan', 447500, 'balance']);
  assert.deepEqual(readAccounts([['סוג מוצר', 'שם החברה', 'יתרת חיסכון'], ['קרן פנסיה', 'מגדל', '300,000']], 'x.xlsx').map(x => x.balance), [300000]);
});

test('a holding is named by its name and type columns only, and keyed with its account number', () => {
  const head = ['סוג מוצר', 'שם החברה המנהלת', 'מספר חשבון', 'סטטוס', 'יתרה'];
  const [a] = readAccounts([head, ['קרן פנסיה', 'מגדל', '555', 'פעיל', '300,000']], 'מסלקה.xlsx');
  const [b] = readAccounts([head, ['קרן פנסיה', 'מגדל', '555', 'לא פעיל', '310,000']], 'מסלקה (1).xlsx');
  assert.equal(a.name, 'קרן פנסיה מגדל');
  assert.equal(a.key, b.key);
  const [c] = readAccounts([head, ['קרן פנסיה', 'מגדל', '777', 'פעיל', '1']], 'מסלקה.xlsx');
  assert.notEqual(a.key, c.key);
});

test('re-downloaded statements keep their key: copies, dates and export dates are ignored, account numbers are not', () => {
  const rows = [['תאריך', 'תיאור', 'סכום'], ['01/12/2026', 'א', '1']];
  const key = f => readStatement(rows, f).key;
  assert.equal(key('shekel_transactions.xlsx'), key('shekel_transactions (1).xlsx'));
  assert.equal(key('export.csv'), key('export 2.csv'));
  assert.equal(key('תנועות_2026-12-05.csv'), key('תנועות_2026-11-30.csv'));
  assert.equal(key('פירוט 12_2026.xlsx'), key('פירוט 11_2026.xlsx'));
  assert.equal(key('פירוט-חיובים-20261201.csv'), key('פירוט-חיובים-20261101.csv'));
  assert.notEqual(key('עו"ש 123456.csv'), key('עו"ש 654321.csv'));
});

let n = 0;
const ids = () => 'id' + ++n;
test('merging an import updates by key, keeps the name and category the user chose, and adds the rest', () => {
  const existing = [
    { id: 'a', type: 'account', key: 's|עובר ושב', name: 'העו"ש שלי', category: 'savings', balance: 1, balanceKind: 'balance', asOf: '2026-11-30', note: 'x', created: 1 },
    { id: 'm', type: 'account', name: 'מזומן', category: 'cash', balance: 5, asOf: '2026-12-01', created: 1 }
  ];
  const found = [
    { name: 'עובר ושב (1)', key: 's|עובר ושב', category: 'checking', balance: 10500, balanceKind: 'balance', asOf: '2026-12-05', count: 3 },
    { name: 'מזומן', key: 'j|מזומן', category: 'cash', balance: 9, balanceKind: 'balance', asOf: null, count: 1 }
  ];
  const r = mergeAccounts(existing, found, { now: 7, uid: ids });
  assert.deepEqual([r.added, r.updated, r.older], [1, 1, 0]);
  assert.deepEqual(r.save[0], { ...existing[0], balance: 10500, balanceKind: 'balance', asOf: '2026-12-05', updated: 7 });
  assert.equal(r.save[1].key, 'j|מזומן');
  assert.equal(r.save[1].type, 'account');
});

test('an older file does not overwrite a newer balance, and two accounts with one key in an import stay two', () => {
  const existing = [{ id: 'a', type: 'account', key: 'h|קרן', name: 'קרן', category: 'pension', balance: 100, asOf: '2026-12-05', created: 1 }];
  const old = mergeAccounts(existing, [{ name: 'קרן', key: 'h|קרן', category: 'pension', balance: 90, balanceKind: 'balance', asOf: '2026-11-01', count: 1 }], { now: 1, uid: ids });
  assert.deepEqual([old.save.length, old.older], [0, 1]);
  const twice = mergeAccounts(existing, [
    { name: 'קרן', key: 'h|קרן', category: 'pension', balance: 110, balanceKind: 'balance', asOf: null, count: 1 },
    { name: 'קרן', key: 'h|קרן', category: 'pension', balance: 50, balanceKind: 'balance', asOf: null, count: 1 }
  ], { now: 1, uid: ids });
  assert.deepEqual([twice.updated, twice.added], [1, 1]);
});

test('HTML tables (old ".xls" exports) are read as rows', () => {
  const html = '<html><body><table><tr><th>תאריך</th><th>סכום</th></tr><tr><td>01/12/2026</td><td><b>1,000</b>&nbsp;</td><tr><td>02/12/2026<td>5</table></body></html>';
  assert.deepEqual(parseHTMLTable(html), [['תאריך', 'סכום'], ['01/12/2026', '1,000'], ['02/12/2026', '5']]);
});

test('files are recognized by their content: HTML, Windows-1255 CSV, JSON, and old binary xls with a clear error', async () => {
  const enc = s => new Uint8Array([...s].map(ch => { const c = ch.charCodeAt(0); return c >= 0x5d0 && c <= 0x5ea ? 0xe0 + c - 0x5d0 : c; }));
  const html = new TextEncoder().encode('<table><tr><td>תאריך</td><td>תיאור</td><td>יתרה</td></tr><tr><td>01/12/2026</td><td>א</td><td>70</td></tr></table>');
  assert.equal((await accountsFromFile('תנועות.xls', html))[0].balance, 70);
  assert.equal((await accountsFromFile('a.csv', enc('תאריך,תיאור,יתרה\n01/12/2026,א,80')))[0].balance, 80);
  assert.equal((await accountsFromFile('a.json', new TextEncoder().encode('[{"name":"ביט","balance":3}]')))[0].category, 'bit');
  await assert.rejects(accountsFromFile('old.xls', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0])), /old-xls/);
});

test('a fee or yield column is not taken for the balance, even when it comes first', () => {
  const rows = [['סוג מוצר', 'שם החברה', 'דמי ניהול מצבירה', 'תשואה מצטברת', 'יתרה צבורה'], ['קרן פנסיה', 'מגדל', '0.25%', '6.1%', '300,000']];
  assert.deepEqual(readAccounts(rows, 'x.xlsx').map(a => a.balance), [300000]);
});

test('a manual edit keeps the balance kind and date unless the amount changed', () => {
  const a = { id: 'a', name: 'ויזה', category: 'checking', balance: 550, balanceKind: 'sum', asOf: '2026-12-04', note: '' };
  const same = editAccount(a, { name: 'ויזה', category: 'credit', balance: 550, note: 'x' }, Date.UTC(2026, 11, 12));
  assert.deepEqual([same.category, same.balanceKind, same.asOf, same.note], ['credit', 'sum', '2026-12-04', 'x']);
  const moved = editAccount(a, { name: 'ויזה', category: 'credit', balance: 600, note: '' }, Date.UTC(2026, 11, 12));
  assert.deepEqual([moved.balance, moved.balanceKind, moved.asOf], [600, 'balance', '2026-12-12']);
});
