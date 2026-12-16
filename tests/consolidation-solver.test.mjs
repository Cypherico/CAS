import assert from 'node:assert/strict';
import test from 'node:test';
import { calculate } from '../src/core/engine.mjs';
import { format } from '../src/core/values.mjs';

const answer = source => format(calculate({ source }).result);

test('bounds enumerate generated integer families only', () => {
  for (const name of ['n1', 'n2']) {
    assert.equal(answer('solve(x=' + name + ',x)|0<x<3'), 'x=' + name + '|0<x and x<3');
  }
  assert.equal(answer('solve(sin(x)=0,x)|0<x<7'), 'x=pi or x=2*pi');
});

test('elementary inverse steps preserve exclusions from other terms', () => {
  for (const expr of ['0*(1/(x-1))+ln(x)', 'ln(x)*((x-1)/(x-1))']) {
    assert.equal(answer('solve(' + expr + '=0,x)'), 'false');
    assert.equal(answer('nSolve(' + expr + '=0,x,0,2)'), '"no solution found"');
  }
  assert.equal(answer('solve(0*(1/(x-2))+ln(x)=0,x)'), 'x=1');
});

test('limits at infinity distinguish growth, aliasing and exact asymptotes', () => {
  assert.equal(answer('limit(cos(pi*x),x,∞)'), 'limit(cos(pi*x), x, ∞)');
  assert.equal(answer('limit(exp(x/10^20),x,∞)'), '∞');
  assert.equal(answer('limit(x^2/(1+x^2/10^20),x,∞)'), '100000000000000000000');
  assert.equal(answer('limit((2*x+1)/(3*x-1),x,-∞)'), '2/3');
  assert.equal(answer('limit((1+1/x)^x,x,∞)'), 'e');
  assert.equal(answer('limit((1+1/x^2)^x,x,∞)'), '1');
});

test('exact integer and fractional parts preserve rational arithmetic at both signs', () => {
  for (const [expr, expected] of [
    ['fPart(-7/3)', '-1/3'], ['fPart(7/3)', '1/3'], ['int(-7/3)', '-3'],
    ['iPart(-7/3)', '-2'], ['ceiling(-7/3)', '-2'],
    ['floor(9007199254740993/2)', '4503599627370496'],
    ['iPart(27021597764222979/3)', '9007199254740993'],
  ]) assert.equal(answer(expr), expected);
});

test('one-sided step limits use the local direction of the argument', () => {
  for (const [expr, expected] of [
    ['limit(sign(x),x,0,1)', '1'], ['limit(sign(x),x,0,-1)', '-1'],
    ['limit(floor(x),x,1,-1)', '0'], ['limit(floor(x),x,1)', 'undef'],
    ['limit(ceiling(3-x^2),x,0)', '3'], ['limit(fPart(-2+x),x,0,1)', '-1'],
    ['limit(sqrt(x),x,0,-1)', 'undef'], ['limit(sqrt(x),x,0,1)', '0'],
    ['limit(sign((x-2)^4),x,2)', '1'],
  ]) assert.equal(answer(expr), expected, expr);
});

test('the returned parametric quadratic predicate can be reused for every degree and discriminant', () => {
  const predicate = answer('solve(a*x^2+b*x+c=0,x)');
  for (let a = -2; a <= 2; a++) {
    for (let b = -2; b <= 2; b++) {
      for (let c = -2; c <= 2; c++) {
        for (let x = -2; x <= 2; x++) {
          const source = 'a:=' + a + ':b:=' + b + ':c:=' + c + ':x:=' + x + ':(' + predicate + ')';
          assert.equal(answer(source), String(a*x*x + b*x + c === 0), source);
        }
      }
    }
  }
});

test('unbounded extrema distinguish an artificial search edge from a mathematical result', () => {
  assert.equal(answer('fMax(-(x-1000)^2,x)'), 'x=1000');
  assert.equal(answer('nfMin((x+5000)^2,x)'), '-5000');
  assert.equal(answer('fMin((x-2)^2,x,3)'), 'x=3');
  assert.equal(answer('fMax(x^4,x)'), 'false');
  assert.throws(() => answer('fMax(exp(x),x)'), /closed interval/);
});

test('numerical turning points resolve the abscissa across runtime rounding ties', () => {
  const source = 'define f(x)=exp(-x/5)-exp(-9*x/10):nfMax(f(x),x,0,6)';
  const expected = 10 * Math.log(4.5) / 7;
  assert.ok(Math.abs(Number(answer(source)) - expected) < 1e-9);
});

test('clearing a real rational denominator retains excluded roots of sparse power equations', () => {
  assert.equal(answer('solve(x-a/x^2=0,x)'), 'x=root(a, 3) and a≠0');
  assert.equal(answer('solve((x^5-a)/x=0,x)'), 'x=root(a, 5) and a≠0');
  assert.equal(answer('solve((x^3-a)/x=0,x)|a=0'), 'false');
});
