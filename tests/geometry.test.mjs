import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession, pageOf, reduce } from '../src/core/session.mjs';
import { decodeDocument, encodeDocument, newDocument } from '../src/core/documents.mjs';

test('session adds Geometry pages, stores constructions, and round-trips through document encoding', () => {
  let state = createSession(newDocument());
  state = reduce(state, { type: 'addPage', geometry: true });
  assert.equal(state.page, 1);
  assert.deepEqual(pageOf(state).geometry, { objects: [], axes: true, grid: true, measurements: [] });

  const geometry = {
    objects: [
      { id: 'p1', kind: 'point', x: 0, y: 0, label: 'A' },
      { id: 'p2', kind: 'point', x: 3, y: 4, label: 'B' },
      { id: 's1', kind: 'segment', a: 'p1', b: 'p2' },
    ],
    axes: true,
    grid: true,
    measurements: [{ kind: 'length', a: 'p1', b: 'p2' }],
  };
  state = reduce(state, { type: 'geometry', geometry });
  const decoded = decodeDocument(encodeDocument(state.document));
  assert.equal(decoded.problems[0].pages[1].geometry.objects.length, 3);
  assert.equal(decoded.problems[0].pages[1].geometry.measurements[0].kind, 'length');
});

test('document validation rejects invalid geometry objects', () => {
  const doc = newDocument();
  doc.problems[0].pages[0].geometry = { objects: [{ id: 'x', kind: 'point', x: 'bad', y: 0 }] };
  assert.throws(() => decodeDocument(JSON.stringify(doc)), /Invalid/);
});
