import test from 'node:test';
import assert from 'node:assert/strict';
import { graphEntry, graphWindow, sampleInequalityRegion } from '../src/graphs/graph.mjs';

test('graphEntry parses strict and inclusive inequalities', () => {
  const strict = graphEntry('y < x^2');
  assert.equal(strict.kind, 'inequality');
  assert.equal(strict.op, '<');
  assert.equal(strict.strict, true);

  const incl = graphEntry('x^2 + y^2 ≤ 9');
  assert.equal(incl.kind, 'inequality');
  assert.equal(incl.op, '<=');
  assert.equal(incl.strict, false);
});

test('sampleInequalityRegion returns shaded cells and boundary segments', () => {
  const { cells, segments } = sampleInequalityRegion('x^2 + y^2', '9', '<=', {}, { digits: 6, angle: 'radian' }, graphWindow, 20, 20);
  assert.ok(cells.length > 0 && cells.length < 400);
  assert.ok(segments.length > 0);
});
