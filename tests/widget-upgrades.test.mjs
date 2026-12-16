import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { decodeDocument, encodeDocument, newDocument } from '../src/core/documents.mjs';
import { WIDGET_DEFAULTS } from '../src/ui/widget-workspace.mjs';

test('matrix widget is registered in documents, index.html, and widget-workspace', () => {
  const doc = newDocument();
  doc.problems[0].pages[0].widget = { kind: 'matrix', params: { ...WIDGET_DEFAULTS.matrix, size: 2 } };
  const decoded = decodeDocument(encodeDocument(doc));
  assert.equal(decoded.problems[0].pages[0].widget.kind, 'matrix');
  assert.equal(decoded.problems[0].pages[0].widget.params.size, 2);
  assert.ok(fs.readFileSync('index.html', 'utf8').includes('data-widget-kind="matrix"'));
  assert.ok(fs.readFileSync('src/ui/widget-workspace.mjs', 'utf8').includes('function renderMatrix'));
});
