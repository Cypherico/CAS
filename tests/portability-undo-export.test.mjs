import test from 'node:test';
import assert from 'node:assert/strict';
import { exportCalculatorMarkdown, exportNotesMarkdown } from '../src/core/export-views.mjs';
import { approximate } from '../src/core/numbers.mjs';
import { decodeDocument, encodeDocument, newDocument } from '../src/core/documents.mjs';

test('exportNotesMarkdown formats headings, text, and math boxes', () => {
  const md = exportNotesMarkdown({
    blocks: [
      { id: '1', kind: 'text', text: 'Calculus Notes', heading: true },
      { id: '2', kind: 'text', text: 'Derivative of x^2:', heading: false },
      { id: '3', kind: 'math', expression: 'derivative(x^2, x)', output: '2*x' },
    ],
  });
  assert.equal(md, '## Calculus Notes\n\nDerivative of x^2:\n\n$$derivative(x^2, x) = 2*x$$');
});

test('exportCalculatorMarkdown formats history items', () => {
  const md = exportCalculatorMarkdown([
    { source: '2+3', result: approximate(5) },
    { source: '10/4', result: approximate(2.5) },
  ], 6);
  assert.equal(md, '1. `2+3` → `5`\n2. `10/4` → `2.5`');
});

test('portable .cas.json encodeDocument / decodeDocument round-trips cleanly', () => {
  const doc = newDocument();
  const decoded = decodeDocument(encodeDocument(doc));
  assert.deepEqual(decoded, doc);
});
