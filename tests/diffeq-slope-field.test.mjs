import test from 'node:test';
import assert from 'node:assert/strict';
import { graphEntry, graphWindow, sampleDiffEqTrajectory, sampleSlopeField } from '../src/graphs/graph.mjs';

test('graphEntry parses Diff Eq with initial condition, step size, and method', () => {
  const rk = graphEntry("y' = x - y, y(0) = 1");
  assert.equal(rk.kind, 'slopefield');
  assert.equal(rk.expr, 'x - y');
  assert.deepEqual(rk.initial, { x0: 0, y0: 1 });
  assert.equal(rk.method, 'rk4');

  const eu = graphEntry("y' = y | y(0)=1, h=0.1, euler");
  assert.equal(eu.kind, 'slopefield');
  assert.equal(eu.method, 'euler');
  assert.equal(eu.step, 0.1);
});

test('sampleDiffEqTrajectory integrates y\' = y, y(0) = 1 accurately with RK4', () => {
  const traj = sampleDiffEqTrajectory('y', {}, { digits: 6, angle: 'radian' }, { ...graphWindow, xMin: -1, xMax: 1, yMin: -2, yMax: 5 }, {
    x0: 0, y0: 1, step: 0.05, method: 'rk4',
  });
  const end = traj.points.at(-1);
  assert.ok(Math.abs(end.x - 1) < 1e-9);
  assert.ok(Math.abs(end.y - Math.E) < 1e-5, `Expected ~e, got ${end.y}`);

  const segs = sampleSlopeField('x - y', {}, { digits: 6, angle: 'radian' }, graphWindow);
  assert.ok(segs.length > 50);
});
