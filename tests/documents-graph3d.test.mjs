import assert from 'node:assert/strict';
import test from 'node:test';
import { decodeDocument, encodeDocument, newDocument } from '../src/core/documents.mjs';
import { emptyGraph } from '../src/graphs/graph.mjs';
import { emptyGraph3d } from '../src/graphs/graph3d.mjs';

const documentWith = graph3d => {
  const doc = newDocument();
  doc.problems[0].pages.push({ history: [], ans: null, graph: { ...emptyGraph(), mode3d: true, graph3d } });
  return doc;
};

test('a document with a 3D graph survives encode and decode', () => {
  const graph3d = { ...emptyGraph3d(), expressions: ['x^2 - y^2', '', '', ''] };
  const decoded = decodeDocument(encodeDocument(documentWith(graph3d)));
  const graph = decoded.problems[0].pages[1].graph;
  assert.equal(graph.mode3d, true);
  assert.deepEqual(graph.graph3d.expressions, graph3d.expressions);
});

test('a malformed 3D graph is rejected as an invalid document, not a ReferenceError', () => {
  const broken = emptyGraph3d();
  broken.window.xMin = broken.window.xMax;
  assert.throws(() => decodeDocument(encodeDocument(documentWith(broken))), TypeError);
});
