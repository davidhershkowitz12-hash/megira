import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conditionHe, temp, line, errorText, get, clearCache } from '../www/js/weather.js';

test('known conditions are in Hebrew and unknown ones fall back to a general word', () => {
  assert.equal(conditionHe('partlyCloudy'), 'מעונן חלקית');
  assert.equal(conditionHe('rain'), 'גשם');
  assert.equal(conditionHe('somethingNew'), 'מזג אוויר');
  assert.equal(conditionHe(undefined), 'מזג אוויר');
});

test('temperatures are rounded, and a minus sign is isolated so it reads right in Hebrew', () => {
  assert.equal(temp(21.6), '22°');
  assert.equal(temp(-3.4), '⁦-3°⁩');
  assert.equal(temp(-0.4), '0°');
});

test('the summary line has temperature, condition and today\'s range', () => {
  assert.equal(line({ temp: 21.6, condition: 'partlyCloudy', high: 25.2, low: 16.8 }), '22° · מעונן חלקית · 25°/17°');
});

test('error text explains a denied location and stays generic otherwise', () => {
  assert.match(errorText(Object.assign(new Error('x'), { code: 'denied' })), /הרשאת מיקום/);
  assert.equal(errorText(new Error('network')), 'לא הצלחנו לטעון את מזג האוויר.');
});

test('weather is fetched once per 30 minutes', async () => {
  clearCache();
  let calls = 0;
  const plugin = { async current() { calls++; return { temp: 20, condition: 'clear', high: 24, low: 15 }; } };
  const t0 = 1_800_000_000_000;
  await get({ plugin, now: t0 });
  await get({ plugin, now: t0 + 29 * 60000 });
  assert.equal(calls, 1);
  await get({ plugin, now: t0 + 31 * 60000 });
  assert.equal(calls, 2);
});

test('a failed fetch is not cached', async () => {
  clearCache();
  let fail = true;
  const plugin = { async current() { if (fail) throw new Error('offline'); return { temp: 1, condition: 'clear', high: 2, low: 0 }; } };
  await assert.rejects(get({ plugin, now: 0 }));
  fail = false;
  assert.equal((await get({ plugin, now: 1000 })).temp, 1);
});
