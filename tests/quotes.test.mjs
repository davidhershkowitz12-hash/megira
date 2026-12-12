import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QUOTES, quoteFor } from '../www/js/quotes.js';

test('same local day gives the same quote at any hour', () => {
  assert.deepEqual(quoteFor(new Date(2027, 0, 5, 8)), quoteFor(new Date(2027, 0, 5, 23, 59)));
});

test('the quote changes across the new year', () => {
  assert.notDeepEqual(quoteFor(new Date(2026, 11, 31)), quoteFor(new Date(2027, 0, 1)));
});

test('no two consecutive days share a quote over 60 days', () => {
  for (let i = 0; i < 60; i++) {
    assert.notDeepEqual(quoteFor(new Date(2027, 2, 1 + i)), quoteFor(new Date(2027, 2, 2 + i)));
  }
});

test('at least 60 quotes, each with text and a source string', () => {
  assert.ok(QUOTES.length >= 60);
  for (const q of QUOTES) {
    assert.ok(q.text.trim().length > 0);
    assert.equal(typeof q.src, 'string');
  }
});
