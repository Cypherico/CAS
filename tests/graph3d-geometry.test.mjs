import test from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyGraph3d,
  validGraph3d,
  projectPoint3d,
  sampleSurface3d,
  buildMeshFaces3d,
  zoomView3d,
  zoomWindow3d,
  normalizeAzimuth3d,
} from '../src/graphs/graph3d.mjs';
import { newDocument, encodeDocument, decodeDocument } from '../src/core/documents.mjs';

test('Graph3D validation, azimuth normalization, camera zoom vs domain zoom, and mesh projection', () => {
  const g3 = emptyGraph3d();
  assert.equal(validGraph3d(g3), true);

  // Backward compatibility: older document without wireframe or zoom
  const legacy = {
    expressions: ['x^2+y^2', '', '', ''],
    window: { xMin: -5, xMax: 5, yMin: -5, yMax: 5, zMin: -5, zMax: 5 },
    view: { azimuth: 35, elevation: 25, grid: 16 },
  };
  assert.equal(validGraph3d(legacy), true);

  // Invalid wireframe or zoom rejected
  assert.equal(validGraph3d({ ...g3, view: { ...g3.view, wireframe: 'yes' } }), false);
  assert.equal(validGraph3d({ ...g3, view: { ...g3.view, zoom: -1 } }), false);

  // Azimuth normalization handles large negative & positive angles
  assert.equal(normalizeAzimuth3d(-725), 355);
  assert.equal(normalizeAzimuth3d(725), 5);

  // Camera zoom bounds [0.25, 4] without altering sampling domain
  let v = { ...g3.view, zoom: 1 };
  for (let i = 0; i < 20; i++) v = zoomView3d(v, 2);
  assert.equal(v.zoom, 4);
  for (let i = 0; i < 40; i++) v = zoomView3d(v, 0.5);
  assert.equal(v.zoom, 0.25);

  // Domain zoom remains bounded and non-degenerate
  let w = g3.window;
  for (let i = 0; i < 30; i++) w = zoomWindow3d(w, 0.2);
  assert.ok(w.xMax > w.xMin && w.xMax - w.xMin >= 1e-4);

  // Projection scales with camera zoom and mesh builds faces
  const p1 = projectPoint3d(2, 1, 0, g3.window, { ...g3.view, zoom: 1 }, 800, 600);
  const p2 = projectPoint3d(2, 1, 0, g3.window, { ...g3.view, zoom: 2 }, 800, 600);
  assert.ok(Math.abs(p2.sx - 400) > Math.abs(p1.sx - 400));

  const rows = sampleSurface3d('x^2 - y^2', g3.window, 8);
  const faces = buildMeshFaces3d(rows, g3.window, g3.view, 800, 600);
  assert.equal(faces.length, 64);
});

test('Geometry document validation accepts area measurements and reactive constraints, rejects dangling refs', () => {
  const doc = newDocument();
  doc.problems[0].pages.push({
    history: [],
    ans: null,
    geometry: {
      axes: true,
      grid: true,
      snap: true,
      objects: [
        { id: 'p1', kind: 'point', x: 0, y: 0, label: 'A' },
        { id: 'p2', kind: 'point', x: 4, y: 0, label: 'B' },
        { id: 'p3', kind: 'point', x: 0, y: 3, label: 'C' },
        { id: 'p4', kind: 'point', x: 2, y: 0, label: 'M', constraint: { kind: 'midpoint', a: 'p1', b: 'p2' } },
        { id: 's1', kind: 'polygon', points: ['p1', 'p2', 'p3'] },
      ],
      measurements: [
        { kind: 'length', a: 'p1', b: 'p2' },
        { kind: 'angle', a: 'p2', b: 'p1', c: 'p3' },
        { kind: 'area', a: 'p1', b: 'p2', c: 'p3' },
      ],
    },
  });
  const encoded = encodeDocument(doc);
  const decoded = decodeDocument(encoded);
  assert.equal(decoded.problems[0].pages[1].geometry.measurements[2].kind, 'area');
  assert.equal(decoded.problems[0].pages[1].geometry.objects[3].constraint.kind, 'midpoint');

  // Dangling measurement reference rejected
  const bad = JSON.parse(encoded);
  bad.problems[0].pages[1].geometry.measurements.push({ kind: 'area', a: 'p1', b: 'p2', c: 'missing_pt' });
  assert.throws(() => decodeDocument(JSON.stringify(bad)), /Invalid/);
});
