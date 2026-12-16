import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate } from '../src/core/engine.mjs';
import { format } from '../src/core/values.mjs';

function evalCas(source, mode = 'exact') {
  return calculate({ source, settings: { mode } }).result;
}

test('trace handles exact, approximate, symbolic, complex, and rejects non-square matrices', () => {
  assert.equal(format(evalCas('trace([1,2,3;4,5,6;7,8,9])'), 6), '15');
  assert.equal(format(evalCas('trace([a,b;c,d])'), 6), 'a+d');
  assert.equal(format(evalCas('trace([1+i,0;0,2-3*i])'), 6), '3-2*i');
  assert.equal(format(evalCas('trace([1.5,0;0,2.5])', 'approximate'), 6), '4');
  assert.throws(() => evalCas('trace([1,2,3;4,5,6])'), /square|dimensions/i);
});

test('isVoid and delVoid distinguish actual void (_) from undef', () => {
  assert.equal(format(evalCas('isVoid(_)'), 6), 'true');
  assert.equal(format(evalCas('isVoid(void)'), 6), 'true');
    assert.equal(format(evalCas('isVoid(undef)'), 6), 'false');
  assert.equal(format(evalCas('isVoid(0)'), 6), 'false');
  assert.equal(format(evalCas('delVoid({1, _, 2, undef, void, 4})'), 6), '{1, 2, undef, 4}');
});

test('corrMat supports matrix and up to 20 lists, constant columns as undef, missing void rows, and large offsets', () => {
  assert.equal(format(evalCas('corrMat({1,2,3},{2,4,6})'), 6), '[1, 1; 1, 1]');
  assert.equal(format(evalCas('corrMat({1,2,3},{5,5,5})'), 6), '[1, undef; undef, undef]');
  assert.equal(format(evalCas('corrMat({1, _, 2, 3}, {2, 99, 4, 6})'), 6), '[1, 1; 1, 1]');

  // Large offset + tiny variation stability
  assert.equal(format(evalCas('corrMat({1e9+1, 1e9+2, 1e9+3}, {1e9+2, 1e9+4, 1e9+6})'), 6), '[1, 1; 1, 1]');
  // Extreme scale stability (no overflow/underflow)
  assert.equal(format(evalCas('corrMat({1e200, 2e200, 3e200}, {1e-200, 2e-200, 3e-200})'), 6), '[1, 1; 1, 1]');

  // 8 lists (beyond previous 6-arg limit) and 20 lists
  const lists8 = Array.from({ length: 8 }, (_, k) => `{${k + 1},${2 * (k + 1)},${3 * (k + 1)}}`).join(',');
  const r8 = evalCas(`corrMat(${lists8})`);
  assert.equal(r8.rows.length, 8);
  assert.equal(r8.rows[0].length, 8);

  const lists20 = Array.from({ length: 20 }, (_, k) => `{${k + 1},${2 * (k + 1)},${3 * (k + 1)}}`).join(',');
  const r20 = evalCas(`corrMat(${lists20})`);
  assert.equal(r20.rows.length, 20);

  // Rejects symbolic, unequal length, insufficient observations
  assert.throws(() => evalCas('corrMat({1, x}, {2, 3})'), /real numeric/i);
  assert.throws(() => evalCas('corrMat({1, 2}, {1, 2, 3})'), /equal length/i);
  assert.throws(() => evalCas('corrMat({1}, {2})'), /at least 2/i);
});
