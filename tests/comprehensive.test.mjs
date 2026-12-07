import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate } from '../src/core/engine.mjs';
import { format } from '../src/core/values.mjs';
import { real } from '../src/core/numbers.mjs';

const evalOut = (source, options = {}) => format(calculate({ source, ...options }).result, 12);

test('fPart, iPart, and int preserve exact rational and BigInt precision', () => {
  assert.equal(evalOut('fPart(7/3)'), '1/3');
  assert.equal(evalOut('fPart(-7/3)'), '-1/3');
  assert.equal(evalOut('iPart(7/3)'), '2');
  assert.equal(evalOut('iPart(-7/3)'), '-2');
  assert.equal(evalOut('int(7/3)'), '2');
  assert.equal(evalOut('int(-7/3)'), '-3');
  assert.equal(evalOut('iPart(10^20 + 1/2)'), '100000000000000000000');
  assert.equal(evalOut('fPart(10^20 + 1/2)'), '1/2');
});

test('scalar functions vectorize across lists and matrices', () => {
  assert.equal(evalOut('floor({1.2, -1.2, 3})'), '{1, -2, 3}');
  assert.equal(evalOut('ceiling([1.2, -1.2; 0, 2.5])'), '[2, -1; 0, 3]');
  assert.equal(evalOut('round({1.234, 5.678}, 1)'), '{1.2, 5.7}');
  assert.equal(evalOut('abs([-1, 2; -3, 4])'), '[1, 2; 3, 4]');
  assert.equal(evalOut('isPrime({2, 4, 17, 1, -7})'), '{true, false, true, false, false}');
});

test('logical operators xor, nand, nor, implies, and iff evaluate for booleans and integers', () => {
  assert.equal(evalOut('true xor false'), 'true');
  assert.equal(evalOut('true xor true'), 'false');
  assert.equal(evalOut('true nand true'), 'false');
  assert.equal(evalOut('false nor false'), 'true');
  assert.equal(evalOut('true => false'), 'false');
  assert.equal(evalOut('false => false'), 'true');
  assert.equal(evalOut('true <=> false'), 'false');
  assert.equal(evalOut('false <=> false'), 'true');
  assert.equal(evalOut('0b1010 xor 0b1100'), '6');
  assert.equal(evalOut('0b1010 nand 0b1100'), '-9');
  assert.equal(evalOut('0b1010 nor 0b1100'), '-15');
});

test('units, unit conversions, temperature conversions, and angle suffixes evaluate', () => {
  assert.equal(evalOut('5_m + 50_cm'), '5.5*_m');
  assert.equal(evalOut('5_m @> 1_cm'), '500*_cm');
  assert.equal(evalOut('tmpCnv(0_°C, _°F)'), '32*_°F');
  assert.equal(evalOut('tmpCnv(212_°F, _°C)'), '100*_°C');
  assert.equal(evalOut('ΔtmpCnv(100_°C, _°F)'), '180*_°F');
  assert.ok(Math.abs(real(calculate({ source: 'sin(100ᵍ)', forceApproximate: true }).result) - 1) < 1e-12);
  assert.ok(Math.abs(real(calculate({ source: 'sin(1ʳ)', settings: { angle: 'degree' }, forceApproximate: true }).result) - Math.sin(1)) < 1e-12);
});

test('subscripts and comments work without top-level storage errors', () => {
  assert.equal(evalOut('{10, 20, 30}[2]'), '20');
  assert.equal(evalOut('[1, 2; 3, 4][2, 1]'), '3');
  assert.equal(evalOut('[1, 2; 3, 4][2]'), '[3, 4]');
  assert.equal(evalOut('"hello"[2]'), '"e"');
  assert.equal(evalOut('© comment only'), 'Done');
  assert.throws(() => evalOut('{1, 2}[3]'), /outside the collection bounds/);
});

test('comprehensive CAS commands: algebra, collections, calculus, coordinates, and strings', () => {
  assert.equal(evalOut('cFactor(x^2 + 2*x + 2, x)'), '(x+1+i)*(x+1-i)');
  assert.equal(evalOut('polyGcd(x^2 - 1, x^2 - 2*x + 1, x)'), 'x-1');
  assert.equal(evalOut('charPoly([2, 0; 0, 3], x)'), 'x^2-5*x+6');
  assert.equal(evalOut('charPoly([1, 2, 0; 0, 2, 0; 0, 0, 3], x)'), 'x^3-6*x^2+11*x-6');
  assert.equal(evalOut('ΔList({2, 5, 11, 20})'), '{3, 6, 9}');
  assert.equal(evalOut('shift({1, 2, 3, 4}, -2)'), '{3, 4, undef, undef}');
  assert.equal(evalOut('rotate({1, 2, 3, 4}, -1)'), '{2, 3, 4, 1}');
  assert.equal(evalOut('min([4, 1; 2, 5])'), '[2, 1]');
  assert.equal(evalOut('max({1, 5}, {3, 2})'), '{3, 5}');
  assert.equal(evalOut('countIf({1, 5, 3, 8}, ">=3")'), '3');
  assert.equal(evalOut('sumIf({1, 5, 3, 8}, ">=3", {10, 20, 30, 40})'), '90');
  assert.equal(evalOut('constructMat(r*10 + c, r, c, 2, 3)'), '[11, 12, 13; 21, 22, 23]');
  assert.equal(evalOut('avgRC(x^2, x, 2) | x=3'), '8');
  assert.equal(evalOut('centralDiff(x^3, x, 1) | x=2'), '13');
  assert.equal(evalOut('P►Rx(2, pi/3)'), '1');
  assert.equal(evalOut('R►Pr(3, 4)'), '5');
  assert.equal(evalOut('getType(unassignedVar)'), '"NONE"');
  assert.equal(evalOut('getType({1, 2})'), '"LIST"');
  assert.equal(evalOut('inString("banana", "na", 4)'), '5');
  assert.equal(evalOut('mid({10, 20, 30, 40}, 2, 2)'), '{20, 30}');
  assert.equal(evalOut('ord("A")'), '65');
  assert.equal(evalOut('char(65)'), '"A"');
});
