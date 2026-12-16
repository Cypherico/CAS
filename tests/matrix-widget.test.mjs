import test from 'node:test';
import assert from 'node:assert/strict';
import { solveMatrixWidget, WIDGET_DEFAULTS } from '../src/ui/widget-workspace.mjs';
import { newDocument, encodeDocument, decodeDocument } from '../src/core/documents.mjs';

test('solveMatrixWidget classifies unique, inconsistent, and underdetermined systems with exact arithmetic', () => {
  const uniq = solveMatrixWidget([[2, 1], [1, 3]], [5, 10]);
  assert.equal(uniq.status, 'unique');
  assert.equal(uniq.det, '5');
  assert.equal(uniq.trace, '5');
  assert.equal(uniq.solutionLabel, '[1; 3]');

  const frac = solveMatrixWidget([[3, 0], [0, 2]], [1, 1]);
  assert.equal(frac.status, 'unique');
  assert.equal(frac.solutionLabel, '[1/3; 1/2]');

  const incon = solveMatrixWidget([[1, 1], [2, 2]], [1, 5]);
  assert.equal(incon.status, 'inconsistent');
  assert.match(incon.solutionLabel, /No solution/i);

  const under = solveMatrixWidget([[1, 1], [2, 2]], [1, 2]);
  assert.equal(under.status, 'underdetermined');
  assert.match(under.solutionLabel, /Infinitely many solutions/i);
});

test('Matrix widget persists in documents and validates size, a, and b strictly', () => {
  const doc = newDocument();
  doc.problems[0].pages.push({
    history: [],
    ans: null,
    widget: { kind: 'matrix', params: structuredClone(WIDGET_DEFAULTS.matrix) },
  });
  const encoded = encodeDocument(doc);
  const decoded = decodeDocument(encoded);
  assert.equal(decoded.problems[0].pages[1].widget.kind, 'matrix');
  assert.equal(decoded.problems[0].pages[1].widget.params.size, 2);

  const badSize = JSON.parse(encoded);
  badSize.problems[0].pages[1].widget.params.size = 4;
  assert.throws(() => decodeDocument(JSON.stringify(badSize)), /Invalid/);

  const badRow = JSON.parse(encoded);
  badRow.problems[0].pages[1].widget.params.a = [[1]];
  assert.throws(() => decodeDocument(JSON.stringify(badRow)), /Invalid/);
});
