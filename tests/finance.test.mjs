import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES, classify, parseAmount, parseCSV, readStatement, readAccounts, fromJSON, summarize } from '../www/js/finance.js';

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
    { name: 'עובר ושב', category: 'checking', balance: 10500, balanceKind: 'balance', asOf: '2026-12-05', count: 3 });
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
  assert.deepEqual(a, { name: 'פירוט ויזה', category: 'credit', balance: 550, balanceKind: 'sum', asOf: '2026-12-04', count: 2 });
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
