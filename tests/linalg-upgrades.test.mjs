import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate } from '../src/core/engine.mjs';
import { parse } from '../src/core/parser.mjs';
import { real } from '../src/core/numbers.mjs';
import { format } from '../src/core/values.mjs';

const evalCas = (source, forceApproximate = true) =>
  calculate({ source, variables: {}, settings: { digits: 8, angle: 'radian' }, forceApproximate }, parse(source)).result;

test('rank and norm compute matrix rank and vector/matrix norms', () => {
  assert.equal(real(evalCas('rank([1,2;2,4])')), 1);
  assert.equal(real(evalCas('rank([1,0;0,1])')), 2);
  assert.equal(real(evalCas('norm([3,4])')), 5);
  assert.ok(Math.abs(real(evalCas('norm([1,2;2,0])')) - 3) < 1e-9);
});

test('lu decomposes A into L, U, P matrices with P*A = L*U', () => {
  const res = evalCas('lu([2,1;4,3])');
  assert.equal(res.type, 'list');
  assert.equal(res.items.length, 3);
  const [L, U, P] = res.items.map(m => m.rows.map(r => r.map(real)));
  // Verify L*U == P*A
  const A = [[2, 1], [4, 3]];
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 2; j++) {
      const luVal = L[i][0] * U[0][j] + L[i][1] * U[1][j];
      const paVal = P[i][0] * A[0][j] + P[i][1] * A[1][j];
      assert.ok(Math.abs(luVal - paVal) < 1e-9);
    }
  }
});

test('qr decomposes A into orthogonal Q and upper-triangular R', () => {
  const res = evalCas('qr([1,1;0,1;1,0])');
  assert.equal(res.type, 'list');
  assert.equal(res.items.length, 2);
  const [Q, R] = res.items.map(m => m.rows.map(r => r.map(real)));
  // Q^T * Q == I
  const qtq00 = Q[0][0] ** 2 + Q[1][0] ** 2 + Q[2][0] ** 2;
  const qtq01 = Q[0][0] * Q[0][1] + Q[1][0] * Q[1][1] + Q[2][0] * Q[2][1];
  assert.ok(Math.abs(qtq00 - 1) < 1e-9);
  assert.ok(Math.abs(qtq01) < 1e-9);
  assert.ok(Math.abs(R[1][0]) < 1e-9);
});

test('trace, corrMat, delVoid, and isVoid evaluate accurately', () => {
  assert.equal(format(calculate({ source: 'trace([1,2;3,a])' }).result), '1+a');
  assert.equal(format(calculate({ source: 'corrMat({1,2,3},{3,2,1})' }).result), '[1, -1; -1, 1]');
  assert.equal(format(calculate({ source: 'delVoid({1,undef,2,undef,3})' }).result), '{1, 2, 3}');
  assert.equal(format(calculate({ source: 'isVoid(undef)' }).result), 'true');
  assert.equal(format(calculate({ source: 'isVoid(5)' }).result), 'false');
});
