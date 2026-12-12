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
const VARS = ['--drawer', '--drawer-deep', '--drawer-dim', '--task', '--drawer-ink', '--drawer-text', '--task-ink'];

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

// --- ניגודיות: כל צבע מובנה, בשני המצבים ---
import { statusStyle } from '../www/js/theme.js';
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const lum = h => {
  const [r, g, b] = rgb(h).map(c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (x, y) => { const [a, b] = [lum(x), lum(y)].sort((p, q) => q - p); return (a + 0.05) / (b + 0.05); };
// light-dark(#aaaaaa, #bbbbbb) → [light, dark]
const pair = v => { const m = /^light-dark\((#[0-9a-f]{6}), (#[0-9a-f]{6})\)$/.exec(v); assert.ok(m, `not a hex pair: ${v}`); return [m[1], m[2]]; };
const BG = ['#ffffff', '#0c0e22'];
const ACCENTS = [...PRESETS.map(p => p.color), '#ffcf3a'];

for (const accent of ACCENTS) {
  test(`${accent}: nav text, hover, accent text and checkmark stay readable in both modes`, () => {
    const el = fakeEl();
    apply({ ...DEFAULTS, accent }, el);
    const [drawer, deep, ink, dim, text, task, taskInk] = ['--drawer', '--drawer-deep', '--drawer-ink', '--drawer-dim', '--drawer-text', '--task', '--task-ink'].map(v => pair(el.props.get(v)));
    for (const i of [0, 1]) {
      const mode = i ? 'dark' : 'light';
      assert.ok(ratio(ink[i], drawer[i]) >= 4.5, `${mode} nav ${ratio(ink[i], drawer[i]).toFixed(2)}`);
      assert.ok(ratio(dim[i], drawer[i]) >= 4.5, `${mode} nav labels ${ratio(dim[i], drawer[i]).toFixed(2)}`);
      assert.ok(ratio(ink[i], deep[i]) >= 4.5, `${mode} hover ${ratio(ink[i], deep[i]).toFixed(2)}`);
      assert.ok(ratio(text[i], BG[i]) >= 4.5, `${mode} accent text ${ratio(text[i], BG[i]).toFixed(2)}`);
      assert.ok(ratio(taskInk[i], task[i]) >= 3, `${mode} checkmark ${ratio(taskInk[i], task[i]).toFixed(2)}`);
    }
  });
}

test('status bar text follows the nav strip ink', () => {
  assert.equal(statusStyle(DEFAULTS, false), 'DARK');
  assert.equal(statusStyle({ ...DEFAULTS, accent: '#ffcf3a' }, false), 'LIGHT');
  assert.equal(statusStyle({ ...DEFAULTS, accent: '#e8590c' }, true), 'DARK');
  assert.equal(statusStyle({ ...DEFAULTS, mode: 'light', accent: '#e8590c' }, true), 'LIGHT');
  assert.equal(statusStyle({ ...DEFAULTS, mode: 'dark', accent: '#e8590c' }, false), 'DARK');
});

test('load and save survive a browser that throws on localStorage itself', () => {
  const desc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('SecurityError'); } });
  try {
    assert.deepEqual(load(), DEFAULTS);
    assert.deepEqual(save({ mode: 'dark' }), { ...DEFAULTS, mode: 'dark' });
  } finally {
    if (desc) Object.defineProperty(globalThis, 'localStorage', desc); else delete globalThis.localStorage;
  }
});
