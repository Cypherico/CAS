import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeGraph, evaluateGraph, graphFunction, graphHoles, graphMeasurement, graphScope, graphWindow, sampleCurve, tangentSegment } from '../src/graphs/graph.mjs';

const graph = source => graphFunction(source, {}, { angle: 'radian' });

test('an irrational rational hole cannot be reported as an intersection', () => {
  const curve = graph('(x^2-2)/(x^2-2)');
  const line = graph('x/sqrt(2)');
  assert.ok(Number.isNaN(evaluateGraph(curve, Math.sqrt(2))));
  assert.deepEqual(graphHoles(curve, graphWindow), [{ x: -Math.sqrt(2), y: 1 }, { x: Math.sqrt(2), y: 1 }]);
  assert.deepEqual(graphHoles(graph('1/(x^2-2)'), graphWindow), []);
  assert.throws(() => analyzeGraph('intersection', curve, line, 1, 2), /No intersection/);
  assert.equal(analyzeGraph('intersection', curve, graph('x'), .1, 2).x, 1);
  assert.throws(() => graphMeasurement('slope', curve, null, Math.sqrt(2)), /No finite derivative/);
  const inherited = graphFunction('f1(x)+1', graphScope(['(x^2-2)/(x^2-2)'], {}), {});
  assert.ok(Number.isNaN(evaluateGraph(inherited, Math.sqrt(2))));
});

test('graph quadrature separates piecewise jumps and still rejects undefined intervals', () => {
  const cut = .123456789;
  const step = graph('piecewise(0,x<.123456789,1)');
  assert.ok(Math.abs(graphMeasurement('integral', step, null, 0, 1) - (1 - cut)) <= 1e-12);
  assert.ok(Math.abs(graphMeasurement('area', graph('x'), step, 0, 1) - (cut ** 2 + (1 - cut) ** 2) / 2) <= 1e-12);
  assert.throws(() => graphMeasurement('integral', graph('piecewise(0,x<.123456789,1,x>.4)'), null, 0, 1),
    /undefined|converge/);
  assert.throws(() => graphMeasurement('integral', graph('1/(x^2-2)'), null, 1, 2), /undefined|converge/);
});

test('an unattained supremum at a jump is not a graph maximum', () => {
  const jump = graph('piecewise(x,x<.123456789,-x)');
  assert.throws(() => analyzeGraph('maximum', jump, null, 0, 1), /No maximum/);
  const corner = graph('-abs(x-.123456789)');
  assert.ok(Math.abs(analyzeGraph('maximum', corner, null, 0, 1).x - .123456789) < 1e-10);
});

test('an interval of intersections needs tighter bounds for a unique point', () => {
  const plateau = graph('piecewise(0,x<.123456789,x-.123456789)');
  assert.throws(() => analyzeGraph('intersection', plateau, graph('0'), 0, 1), /coincide|isolated/);
});

test('graph slope refines the step to avoid phase aliasing and detects small cusps', () => {
  for (const frequency of [1e6, 1e8]) {
    const slope = graphMeasurement('slope', graph('sin(' + frequency + '*x)'), null, 0);
    assert.ok(Math.abs(slope / frequency - 1) < 1e-8);
  }
  assert.throws(() => graphMeasurement('slope', graph('abs(x)/1e30'), null, 0), /No finite derivative/);
  assert.throws(() => graphMeasurement('slope', graph('sqrt(x)'), null, 0), /No finite derivative/);
});

test('graph tangent clips its line to the viewing window', () => {
  const point = { x: 2, y: 0 };
  assert.deepEqual(tangentSegment(point, 4, graphWindow), [{ x: .5, y: -6 }, { x: 3.5, y: 6 }]);
  assert.deepEqual(tangentSegment(point, -4, graphWindow), [{ x: .5, y: 6 }, { x: 3.5, y: -6 }]);
  assert.deepEqual(tangentSegment(point, 0, graphWindow), [{ x: -10, y: 0 }, { x: 10, y: 0 }]);
  assert.deepEqual(tangentSegment(point, 1e30, graphWindow), [{ x: 2, y: -6 }, { x: 2, y: 6 }]);
  assert.equal(tangentSegment({ x: 1, y: 7 }, 0, graphWindow), null);
});

test('curve sampling splits sub-grid holes, small jumps, and vertical asymptotes', () => {
  const assertBreak = (source, cut, minimum, maximum) => {
    const points = sampleCurve(graph(source), minimum, maximum, 40, 12);
    const straddles = points.some((point, i) => i > 0 && points[i - 1].x < cut && point.x > cut &&
      Number.isFinite(points[i - 1].y) && Number.isFinite(point.y));
    assert.ok(!straddles, source);
    assert.ok(points.some(point => !Number.isFinite(point.y) && Math.abs(point.x - cut) < (maximum - minimum) / 40), source);
    assert.ok(points.some(point => Number.isFinite(point.y) && point.x < cut), source);
    assert.ok(points.some(point => Number.isFinite(point.y) && point.x > cut), source);
  };
  assertBreak('(x^2-2)/(x^2-2)', Math.sqrt(2), 1, 2);
  assertBreak('piecewise(0,x<.123456789,1)', .123456789, 0, 1);
  assertBreak('piecewise(1,x<.123456789,1.000000001)', .123456789, 0, 1);
  assertBreak('tan(x)', Math.PI / 2, 1, 2);
  const continuous = sampleCurve(graph('sqrt(abs(x-.123456789))'), -1, 1, 40, 12);
  assert.ok(continuous.every(point => Number.isFinite(point.y)));
});
