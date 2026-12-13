import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toItems, sync, errorText, due } from '../www/js/devicecal.js';

const H = 3600000;
const NOW = new Date(2026, 11, 13, 10, 0).getTime();
const DAY0 = new Date(2026, 11, 12).getTime(); // אתמול בחצות
const DAY31 = new Date(2026, 11, 13 + 30).getTime();

test('iPhone events become calendar entries with their own source', () => {
  const [a, b] = toItems([
    { id: 'E1|100', title: 'רופא שיניים', start: NOW, end: NOW + H, allDay: false, location: 'חיפה', notes: 'להביא הפניה' },
    { id: 'E2|200', title: '', start: DAY0, end: DAY0 + 24 * H - 1000, allDay: true }
  ]);
  assert.deepEqual(a, {
    id: 'dcal:E1|100', type: 'event', source: 'dcal', title: 'רופא שיניים', body: 'להביא הפניה',
    location: 'חיפה', start: NOW, end: NOW + H, allDay: false, link: '', tags: [], created: NOW
  });
  assert.equal(b.title, '(ללא כותרת)');
  assert.equal(b.allDay, true);
  assert.equal(b.location, '');
  assert.equal(b.body, '');
});

test('long notes are cut so one event cannot fill the vault', () => {
  const [a] = toItems([{ id: 'E', title: 'x', start: NOW, end: NOW, notes: 'א'.repeat(5000) }]);
  assert.equal(a.body.length, 2000);
});

function fakeVault(items, settings = {}) {
  const store = new Map(items.map(i => [i.id, i]));
  return {
    store, settings,
    all: () => [...store.values()],
    remove: async id => { store.delete(id); },
    save: async list => { for (const i of [].concat(list)) store.set(i.id, i); },
    saveSettings: async s => { Object.assign(settings, s); }
  };
}

test('sync asks the iPhone for yesterday to 30 days ahead, saves the events and removes ones deleted there', async () => {
  const vault = fakeVault([
    { id: 'dcal:gone', source: 'dcal', type: 'event', start: NOW + H },
    { id: 'dcal:old', source: 'dcal', type: 'event', start: DAY0 - 5 * 24 * H }, // לפני הטווח: נשאר
    { id: 'gcal:x', source: 'gcal', type: 'event', start: NOW + H }, // מקור אחר: נשאר
    { id: 'n1', source: 'me', type: 'note' }
  ]);
  let asked;
  const plugin = { events: async r => { asked = r; return { events: [{ id: 'E1', title: 'פגישה', start: NOW + 2 * H, end: NOW + 3 * H }] }; } };
  const n = await sync({ plugin, vault, now: NOW, merge: l => l });
  assert.equal(n, 1);
  assert.deepEqual(asked, { from: DAY0, to: DAY31 });
  assert.deepEqual([...vault.store.keys()].sort(), ['dcal:E1', 'dcal:old', 'gcal:x', 'n1']);
  assert.equal(vault.settings.lastDeviceCal, NOW);
});

test('a refused permission is passed on and nothing is deleted', async () => {
  const vault = fakeVault([{ id: 'dcal:a', source: 'dcal', type: 'event', start: NOW }]);
  const plugin = { events: async () => { throw Object.assign(new Error('denied'), { code: 'denied' }); } };
  await assert.rejects(sync({ plugin, vault, now: NOW, merge: l => l }), e => e.code === 'denied');
  assert.ok(vault.store.has('dcal:a'));
  assert.match(errorText({ code: 'denied' }), /הגדרות/);
  assert.equal(errorText(new Error('x')), 'לא הצלחנו לקרוא את היומן של האייפון.');
});

test('automatic sync runs only when turned on and not more than every 10 minutes', () => {
  assert.equal(due({ deviceCal: true }, NOW), true);
  assert.equal(due({ deviceCal: true, lastDeviceCal: NOW - 5 * 60000 }, NOW), false);
  assert.equal(due({ deviceCal: true, lastDeviceCal: NOW - 11 * 60000 }, NOW), true);
  assert.equal(due({ lastDeviceCal: 0 }, NOW), false);
});
