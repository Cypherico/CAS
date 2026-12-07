import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('app.mjs initializes and renders cleanly without top-level ReferenceError or TypeError', async () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  ids.add('key-ctrl');
  ids.add('key-shift');
  const makeEl = (tag = 'div') => {
    const el = {
      tagName: tag.toUpperCase(),
      style: {},
      dataset: {},
      classList: { toggle() {}, add() {}, remove() {}, contains: () => false },
      children: [],
      value: '',
      textContent: '',
      hidden: false,
      options: [],
      tBodies: [{ rows: [], insertRow: () => makeEl('tr') }],
      setAttribute() {},
      getAttribute: () => null,
      addEventListener() {},
      removeEventListener() {},
      append(...a) { this.children.push(...a); },
      replaceChildren(...a) { this.children = a; },
      insertBefore() {},
      querySelector: () => makeEl('div'),
      querySelectorAll: () => [],
      closest: () => makeEl('div'),
      getBoundingClientRect: () => ({ width: 400, height: 300, top: 0, left: 0 }),
      getContext: () => ({ fillRect() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, fill() {}, arc() {}, fillText() {}, measureText: () => ({ width: 10 }) }),
      createTHead: () => ({ insertRow: () => makeEl('tr') }),
      createTBody: () => ({ insertRow: () => makeEl('tr') }),
      insertRow: () => makeEl('tr'),
      insertCell: () => makeEl('td'),
      focus() {},
      select() {},
      setSelectionRange() {},
      setCustomValidity() {},
      scrollIntoView() {},
      showModal() {},
      close() {},
      contains: () => false,
      parentNode: null,
    };
    el.parentNode = { insertBefore() {} };
    el.elements = new Proxy({}, { get: () => makeEl('input') });
    return el;
  };
  const elMap = new Map();
  for (const id of ids) elMap.set(id, makeEl());
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const navDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const prevLs = globalThis.localStorage;
  const prevRo = globalThis.ResizeObserver;
  const prevWk = globalThis.Worker;
  try {
    globalThis.document = {
      getElementById: id => elMap.get(id) ?? null,
      querySelector: () => makeEl(),
      querySelectorAll: () => [],
      createElement: tag => makeEl(tag),
      createElementNS: (ns, tag) => makeEl(tag),
      createDocumentFragment: () => makeEl('frag'),
      createTextNode: t => ({ textContent: t }),
      body: makeEl('body'),
      activeElement: makeEl('input'),
      addEventListener() {},
    };
    globalThis.window = { addEventListener() {}, confirm: () => true, location: { origin: 'http://localhost' } };
    if (!navDesc) Object.defineProperty(globalThis, 'navigator', { value: { platform: 'MacIntel' }, configurable: true });
    globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
    globalThis.ResizeObserver = class { observe() {} };
    globalThis.Worker = class { postMessage() {} addEventListener() {} terminate() {} };
    await import('../src/ui/app.mjs');
    assert.ok(true);
  } finally {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    if (!navDesc && Object.getOwnPropertyDescriptor(globalThis, 'navigator')) delete globalThis.navigator;
    globalThis.localStorage = prevLs;
    globalThis.ResizeObserver = prevRo;
    globalThis.Worker = prevWk;
  }
});
