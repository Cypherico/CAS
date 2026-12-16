import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMeshFaces3d,
  emptyGraph3d,
  projectPoint3d,
  sampleSurface3d,
  validGraph3d,
} from '../src/graphs/graph3d.mjs';

test('emptyGraph3d and validGraph3d validate 3D graph configuration', () => {
  const g = emptyGraph3d();
  assert.equal(validGraph3d(g), true);
  assert.equal(validGraph3d({ ...g, window: { ...g.window, xMin: 10, xMax: 5 } }), false);
  assert.equal(validGraph3d({ ...g, view: { ...g.view, grid: 3 } }), false);
});

test('sampleSurface3d and buildMeshFaces3d evaluate z(x, y) and sort faces by depth', () => {
  const g = emptyGraph3d();
  const rows = sampleSurface3d('x^2 - y^2', g.window, 8, {}, { digits: 6 });
  assert.equal(rows.length, 9);
  assert.equal(rows[0].length, 9);
  const center = projectPoint3d(0, 0, 0, g.window, g.view, 400, 300);
  assert.equal(Math.round(center.sx), 200);
  assert.equal(Math.round(center.sy), 150);

  const faces = buildMeshFaces3d(rows, g.window, g.view, 400, 300);
  assert.equal(faces.length, 64);
  for (let i = 1; i < faces.length; i++) {
    assert.ok(faces[i].depth >= faces[i - 1].depth);
  }
});

import { zoomWindow3d } from '../src/graphs/graph3d.mjs';

test('sampleSurface3d caches identical surface evaluations and supports wireframe faces', () => {
  const g = emptyGraph3d();
  const r1 = sampleSurface3d('x^2 + y^2', g.window, 8);
  const r2 = sampleSurface3d('x^2 + y^2', g.window, 8);
  assert.deepEqual(r1, r2);
  assert.notStrictEqual(r1, r2);
  const wireFaces = buildMeshFaces3d(r1, g.window, { ...g.view, wireframe: true }, 600, 400);
  assert.ok(wireFaces.length > 0);
  assert.equal(wireFaces[0].fill, 'none');
  assert.match(wireFaces[0].stroke, /^hsla\(/);
});

test('zoomWindow3d scales 3D bounds symmetrically', () => {
  const g = emptyGraph3d();
  const zoomed = zoomWindow3d(g.window, 0.5);
  assert.equal(zoomed.xMin, -2.5);
  assert.equal(zoomed.xMax, 2.5);
  assert.equal(zoomed.zMin, -2.5);
  assert.equal(zoomed.zMax, 2.5);
});
