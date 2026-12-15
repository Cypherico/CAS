import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { newDocument, validDocument } from '../src/core/documents.mjs';

test('matrix widget is registered in documents, index.html, and widget-workspace', () => {
  const doc = newDocument();
  doc.problems[0].pages[0].widget = { kind: 'matrix', params: { size: 2 } };
  assert.equal(validDocument(doc), true);
  assert.ok(fs.readFileSync('index.html', 'utf8').includes('data-widget-kind="matrix"'));
  assert.ok(fs.readFileSync('src/ui/widget-workspace.mjs', 'utf8').includes('function renderMatrix'));
});
