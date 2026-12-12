import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, PRESETS, normalize, load, save, apply, inkFor } from '../www/js/theme.js';

const memStorage = (init = {}) => {
  const m = { ...init };
  return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } };
};
const fakeEl = () => {
  const props = new Map();
  const attrs = {};
  return {
    props,
    attrs,
    dataset: attrs,
    removeAttribute(name) { delete attrs[name.replace(/^data-/, '')]; },
    style: { setProperty: (k, v) => props.set(k, v), removeProperty: k => props.delete(k) }
  };
};
const VARS = ['--drawer', '--drawer-deep', '--drawer-dim', '--task', '--drawer-ink'];

test('normalize replaces every invalid field with its default', () => {
  assert.deepEqual(normalize({ mode: 'x', accent: 'red', font: 'comic', size: 'xl' }), DEFAULTS);
  assert.deepEqual(normalize(null), DEFAULTS);
});

test('normalize keeps valid values and lowercases the accent', () => {
  const t = normalize({ mode: 'dark', accent: '#ABCDEF' });
  assert.equal(t.mode, 'dark');
  assert.equal(t.accent, '#abcdef');
});

test('load returns the defaults when the stored value is broken JSON', () => {
  assert.deepEqual(load(memStorage({ 'megira-theme': '{bad json' })), DEFAULTS);
});

test('load returns the defaults when storage throws', () => {
  assert.deepEqual(load({ getItem() { throw new Error('denied'); } }), DEFAULTS);
});

test('save then load round-trips the theme', () => {
  const s = memStorage();
  const t = { mode: 'light', accent: '#d6336c', font: 'rubik', size: 'l' };
  assert.deepEqual(save(t, s), t);
  assert.deepEqual(load(s), t);
});

test('inkFor picks dark text on a light colour and white on a dark one', () => {
  assert.equal(inkFor('#ffcf3a'), '#11132b');
  assert.equal(inkFor('#2438e8'), '#ffffff');
});

test('every preset is a valid accent', () => {
  assert.equal(PRESETS.length, 6);
  for (const p of PRESETS) assert.equal(normalize({ accent: p.color }).accent, p.color);
});

test('apply with an accent sets the colour variables and attributes', () => {
  const el = fakeEl();
  apply({ mode: 'dark', accent: '#ffcf3a', font: 'rubik', size: 's' }, el);
  for (const v of VARS) assert.ok(el.props.has(v), v);
  assert.equal(el.props.get('--drawer-ink'), 'light-dark(#11132b, #11132b)');
  assert.equal(el.attrs.theme, 'dark');
  assert.equal(el.attrs.font, 'rubik');
  assert.equal(el.attrs.size, 's');
});

test('orange gets dark text in light mode and white text on its darker dark-mode shade', () => {
  const el = fakeEl();
  apply({ ...DEFAULTS, accent: '#e8590c' }, el);
  assert.equal(el.props.get('--drawer-ink'), 'light-dark(#11132b, #ffffff)');
});

test('apply with the defaults removes every variable and the mode attribute', () => {
  const el = fakeEl();
  apply({ mode: 'dark', accent: '#0f8a6a', font: 'assistant', size: 'm' }, el);
  apply(DEFAULTS, el);
  for (const v of VARS) assert.ok(!el.props.has(v), v);
  assert.ok(!('theme' in el.attrs));
});
