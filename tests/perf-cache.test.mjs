import test from 'node:test';
import assert from 'node:assert/strict';
import { clearParseCache, parse } from '../src/core/parser.mjs';
import { clearMathDisplayCache, mathDisplay } from '../src/ui/math-display.mjs';
import { exact } from '../src/core/numbers.mjs';

test('parse() caches identical expressions and handles cache eviction', () => {
  clearParseCache();
  const a1 = parse('sin(x)^2 + cos(x)^2');
  const a2 = parse('sin(x)^2 + cos(x)^2');
  assert.deepEqual(a1, a2);
  assert.notStrictEqual(a1, a2);
  // Evict beyond 512 entries
  for (let i = 0; i < 520; i++) parse(`x + ${i}`);
  const a3 = parse('sin(x)^2 + cos(x)^2');
  assert.notStrictEqual(a1, a3);
  assert.deepEqual(a1, a3);
});

test('mathDisplay() returns independent cloned MathML nodes on cache hits', () => {
  clearMathDisplayCache();
  const nodes = [];
  globalThis.document = {
    createElementNS(ns, tag) {
      const el = {
        ns,
        tag,
        children: [],
        classList: { add() {} },
        append(...args) { this.children.push(...args); },
        cloneNode() {
          const copy = { ...this, children: this.children.map(c => typeof c === 'object' ? c.cloneNode(true) : c) };
          nodes.push(copy);
          return copy;
        },
      };
      return el;
    },
  };
  try {
    const val = { type: 'operation', op: '+', left: exact(1n), right: exact(2n) };
    const m1 = mathDisplay(val, 6, { base: 'decimal' }, {});
    const m2 = mathDisplay(val, 6, { base: 'decimal' }, {});
    assert.notStrictEqual(m1, m2);
    assert.equal(m1.tag, 'math');
    assert.equal(m2.tag, 'math');
  } finally {
    delete globalThis.document;
  }
});
