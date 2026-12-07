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
