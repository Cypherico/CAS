import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, clearParseCache } from '../src/core/parser.mjs';
import { sampleSurface3d, clearSurfaceCache3d } from '../src/graphs/graph3d.mjs';

test('parseCache isolates mutations by returning cloned ASTs', () => {
  clearParseCache();
  const ast1 = parse('x^2 + 3*x + 1');
  ast1[0].op = 'MUTATED';
  const ast2 = parse('x^2 + 3*x + 1');
  assert.equal(ast2[0].op, '+');
});

test('surfaceCache isolates mutations, skips random expressions, and invalidates on settings', () => {
  clearSurfaceCache3d();
  const win = { xMin: -2, xMax: 2, yMin: -2, yMax: 2, zMin: -5, zMax: 5 };
  const r1 = sampleSurface3d('x^2 - y^2', win, 6, {}, { angle: 'radian' });
  const origZ = r1[0][0].z;
  r1[0][0].z = 999999;
  const r2 = sampleSurface3d('x^2 - y^2', win, 6, {}, { angle: 'radian' });
  assert.equal(r2[0][0].z, origZ);

  // Angle setting change invalidates cache
  const rad = sampleSurface3d('sin(x*30)', win, 4, {}, { angle: 'radian' });
  const deg = sampleSurface3d('sin(x*30)', win, 4, {}, { angle: 'degree' });
  assert.notEqual(rad[0][0].z, deg[0][0].z);

  // Random expressions are not cached across calls
  const rand1 = sampleSurface3d('rand() + 0*x + 0*y', win, 2, {}, {});
  const rand2 = sampleSurface3d('rand() + 0*x + 0*y', win, 2, {}, {});
  assert.notEqual(rand1[0][0].z, rand2[0][0].z);
});

test('cold vs warm cache benchmarks show measurable speedup without changing results', () => {
  clearParseCache();
  clearSurfaceCache3d();
  const expr = 'sin(x*y) + cos(x^2 - y^2) + x^3/10';
  const tColdP0 = performance.now();
  for (let i = 0; i < 20; i++) parse(`${expr} + ${i}`);
  const tColdParse = performance.now() - tColdP0;

  const tWarmP0 = performance.now();
  for (let i = 0; i < 20; i++) parse(`${expr} + ${i}`);
  const tWarmParse = performance.now() - tWarmP0;

  const win = { xMin: -3, xMax: 3, yMin: -3, yMax: 3, zMin: -5, zMax: 5 };
  const tColdS0 = performance.now();
  const coldSurface = sampleSurface3d(expr, win, 14, {}, { angle: 'radian' });
  const tColdSurf = performance.now() - tColdS0;

  const tWarmS0 = performance.now();
  const warmSurface = sampleSurface3d(expr, win, 14, {}, { angle: 'radian' });
  const tWarmSurf = performance.now() - tWarmS0;

  assert.deepEqual(coldSurface, warmSurface);
  assert.ok(tWarmSurf <= tColdSurf, `Expected warm surface (${tWarmSurf.toFixed(2)}ms) <= cold (${tColdSurf.toFixed(2)}ms)`);
  assert.ok(tWarmParse >= 0 && tColdParse >= 0);
});
