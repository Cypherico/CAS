import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeConic, emptyGraph, graphEntry, graphWindow, sampleRelation, sampleSequence } from '../src/graphs/graph.mjs';
import { decodeDocument, encodeDocument, newDocument } from '../src/core/documents.mjs';
import { graphAnalysis, graphMenu } from '../src/ui/menus.mjs';

test('graphEntry and sampling support relations, conics, and sequences', () => {
  const circle = graphEntry('(x - 1)^2 + (y + 2)^2 = 9');
  assert.equal(circle.kind, 'relation');
  const segs = sampleRelation(circle.lhs, circle.rhs, {}, { angle: 'radian' }, graphWindow);
  assert.ok(segs.length > 20, 'circle should produce contour segments');

  const seq = graphEntry('u(n) = n^2 + 1');
  assert.equal(seq.kind, 'sequence');
  const pts = sampleSequence(seq.expr, {}, { angle: 'radian' }, graphWindow);
  assert.equal(pts[0].x, 1);
  assert.equal(pts[0].y, 2);
  assert.equal(pts[2].x, 3);
  assert.equal(pts[2].y, 10);
});

test('analyzeConic classifies Circle, Ellipse, Hyperbola, and Parabola accurately', () => {
  const circle = analyzeConic('(x - 2)^2 + (y + 1)^2 = 16');
  assert.equal(circle.kind, 'Circle');
  assert.ok(Math.abs(circle.center.x - 2) < 1e-6);
  assert.ok(Math.abs(circle.center.y + 1) < 1e-6);
  assert.ok(Math.abs(circle.radius - 4) < 1e-6);

  const ellipse = analyzeConic('x^2/25 + y^2/9 = 1');
  assert.equal(ellipse.kind, 'Ellipse');
  assert.ok(Math.abs(ellipse.eccentricity - 0.8) < 1e-6);
  assert.ok(Math.abs(ellipse.foci[0].x + 4) < 1e-6);
  assert.ok(Math.abs(ellipse.foci[1].x - 4) < 1e-6);

  const hyperbola = analyzeConic('x^2/9 - y^2/16 = 1');
  assert.equal(hyperbola.kind, 'Hyperbola');
  assert.ok(Math.abs(hyperbola.eccentricity - 5 / 3) < 1e-6);

  const parabola = analyzeConic('(x - 1)^2 = 8*(y + 2)');
  assert.equal(parabola.kind, 'Parabola');
  assert.ok(Math.abs(parabola.vertex.x - 1) < 1e-6);
  assert.ok(Math.abs(parabola.vertex.y + 2) < 1e-6);
  assert.ok(Math.abs(parabola.foci[0].y - 0) < 1e-6);
});

test('graphMenu unlocks Graph Entry/Edit, Analyze Conics, and Geometry overlays', () => {
  const menu = graphMenu(emptyGraph());
  const entryGroup = menu.find(g => g.key === '3');
  assert.equal(entryGroup?.label, 'Graph Entry/Edit');
  assert.equal(entryGroup?.items.length, 7);
  const eqTemplates = entryGroup.items.find(i => i.key === '3');
  assert.equal(eqTemplates?.items.length, 5);

  const conicItem = graphAnalysis.find(i => i.key === '9');
  assert.equal(conicItem?.label, 'Analyze Conics');
  assert.equal(conicItem?.action, 'graph:conics');
  assert.equal(conicItem?.unavailable, undefined);

  const geomGroup = menu.find(g => g.key === '8')?.items?.[0];
  assert.equal(geomGroup?.items.length, 10);
  assert.ok(geomGroup.items.every(i => !i.unavailable));
});

test('graph geometry overlays persist through document encoding', () => {
  const doc = newDocument();
  doc.problems[0].pages.push({
    history: [],
    ans: null,
    graph: {
      ...emptyGraph(),
      geometry: {
        objects: [
          { id: 'gp1', kind: 'point', x: 1, y: 2, label: 'A' },
          { id: 'gp2', kind: 'point', x: 4, y: 5, label: 'B' },
          { id: 'gl3', kind: 'segment', a: 'gp1', b: 'gp2' },
        ],
        axes: true,
        grid: true,
        measurements: [],
      },
    },
  });
  const decoded = decodeDocument(encodeDocument(doc));
  assert.equal(decoded.problems[0].pages[1].graph.geometry.objects.length, 3);
});
