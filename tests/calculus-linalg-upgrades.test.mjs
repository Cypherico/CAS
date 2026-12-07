import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate } from '../src/core/engine.mjs';
import { parse } from '../src/core/parser.mjs';
import { format } from '../src/core/values.mjs';
import { real } from '../src/core/numbers.mjs';
import { deriveSteps } from '../src/core/steps.mjs';

const evalCas = (source, approx = false) =>
  calculate({ source, variables: {}, settings: { digits: 6, angle: 'radian' }, forceApproximate: approx }, parse(source)).result;

test('grad, jacobian, and hessian compute symbolic vector calculus', () => {
  assert.equal(format(evalCas('grad(x^2+y^3,{x,y})'), 6), '{2*x, 3*y^2}');
  assert.equal(format(evalCas('jacobian({x*y,x+y},{x,y})'), 6), '[y, x; 1, 1]');
  assert.equal(format(evalCas('hessian(x^2+y^2,{x,y})'), 6), '[2, 0; 0, 2]');
});

test('laplace and ilaplace transform common engineering functions', () => {
  assert.equal(format(evalCas('laplace(exp(2*t),t,s)'), 6), '1/(s-2)');
  assert.equal(format(evalCas('laplace(sin(3*t),t,s)'), 6), '3/(s^2+9)');
  assert.equal(format(evalCas('ilaplace(1/(s-4),s,t)'), 6), 'exp(4*t)');
});

test('svd decomposes matrix into U, S, V with singular values', () => {
  const res = evalCas('svd([3,0;0,4])', true);
  assert.equal(res.type, 'list');
  assert.equal(res.items.length, 3);
  const S = res.items[1].rows.map(r => r.map(real));
  assert.ok(Math.abs(S[0][0] - 4) < 1e-9);
  assert.ok(Math.abs(S[1][1] - 3) < 1e-9);
});

test('deriveSteps produces deterministic steps for solve and derivative', () => {
  const res = evalCas('derivative(x^3,x)');
  const steps = deriveSteps('derivative(x^3,x)', res, 6);
  assert.equal(steps.length, 3);
  assert.match(steps[2], /3\*x\^2/);
});
