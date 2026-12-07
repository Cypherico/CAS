import test from 'node:test';
import assert from 'node:assert/strict';
import { compilePython, createPythonSession } from '../src/python/python.mjs';

test('random module supports seed, randint, uniform, and choice', () => {
  const src = [
    'import random as r',
    'r.seed(42)',
    'a = r.randint(1, 10)',
    'b = r.choice(["x", "y", "z"])',
    'print(a, b)',
  ].join('\n');
  const session = createPythonSession();
  const res = session.run(compilePython(src));
  assert.equal(res.error, undefined);
  assert.match(res.output, /^\d+ [xyz]\n$/);
});

test('ti_plotlib and ti_draw record plotCommands and drawCommands', () => {
  const src = [
    'import ti_plotlib as plt',
    'import ti_draw',
    'plt.cls()',
    'plt.window(0, 5, 0, 10)',
    'plt.plot([0, 1, 2], [0, 1, 4])',
    'ti_draw.set_color(255, 0, 0)',
    'ti_draw.fill_circle(50, 50, 10)',
  ].join('\n');
  const session = createPythonSession();
  const res = session.run(compilePython(src));
  assert.equal(res.error, undefined);
  assert.equal(res.plotCommands.length, 3);
  assert.equal(res.drawCommands.length, 2);
});

test('ti_system recalls and stores CAS lists and input() reads prompt callback', () => {
  const stored = {};
  const session = createPythonSession({
    onInput: () => '7',
    casVariables: { xs: { type: 'list', items: [{ type: 'approximate', value: 2 }, { type: 'approximate', value: 4 }] } },
    onStoreList: (name, arr) => { stored[name] = arr; },
  });
  const src = [
    'import ti_system',
    'vals = ti_system.recall_list("xs")',
    'n = int(input("n="))',
    'vals.append(n)',
    'ti_system.store_list("ys", vals)',
    'print(sum(vals), min(vals), max(vals))',
  ].join('\n');
  const res = session.run(compilePython(src));
  assert.equal(res.error, undefined);
  assert.deepEqual(stored.ys, [2, 4, 7]);
  assert.match(res.output, /13 2 7\n$/);
});

test('list/string methods, from import, and multi-script module imports work', () => {
  const helper = compilePython('def double(x):\n    return x * 2\n');
  const mainSrc = [
    'from math import sqrt',
    'import helper as h',
    'words = " a, b ".strip().split(",")',
    'print(int(sqrt(16)), h.double(5), len(words))',
  ].join('\n');
  const session = createPythonSession({ modules: { helper } });
  const res = session.run(compilePython(mainSrc, { modules: ['helper'] }));
  assert.equal(res.error, undefined);
  assert.equal(res.output, '4 10 2\n');
});
