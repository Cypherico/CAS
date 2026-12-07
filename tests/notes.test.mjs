import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession, pageOf, reduce } from '../src/core/session.mjs';
import { decodeDocument, encodeDocument, newDocument } from '../src/core/documents.mjs';

test('session adds Notes pages, updates blocks, and preserves them through document encoding', () => {
  let state = createSession(newDocument());
  state = reduce(state, { type: 'addPage', notes: true });
  assert.equal(state.page, 1);
  assert.deepEqual(pageOf(state).notes, { blocks: [{ kind: 'text', text: '', style: 'body' }] });

  const notes = {
    blocks: [
      { kind: 'text', text: 'Quadratic Formula Notes', style: 'heading' },
      { kind: 'text', text: 'Solve x^2 - 5x + 6 = 0 below:', style: 'body' },
      { kind: 'math', source: 'solve(x^2-5x+6=0,x)', output: 'x=2 or x=3' },
    ],
  };
  state = reduce(state, { type: 'notes', notes });
  assert.equal(pageOf(state).notes.blocks.length, 3);

  const decoded = decodeDocument(encodeDocument(state.document));
  assert.equal(decoded.problems[0].pages[1].notes.blocks[0].style, 'heading');
  assert.equal(decoded.problems[0].pages[1].notes.blocks[2].output, 'x=2 or x=3');
});

test('document validation rejects malformed notes pages and mixed page types', () => {
  const doc = newDocument();
  doc.problems[0].pages[0].notes = { blocks: [] };
  assert.throws(() => decodeDocument(JSON.stringify(doc)), /Invalid/);

  const doc2 = newDocument();
  doc2.problems[0].pages[0].notes = { blocks: [{ kind: 'unknown', text: 'hi' }] };
  assert.throws(() => decodeDocument(JSON.stringify(doc2)), /Invalid/);

  const doc3 = newDocument();
  doc3.problems[0].pages[0].notes = { blocks: [{ kind: 'text', text: 'hi' }] };
  doc3.problems[0].pages[0].python = { source: 'x = 1' };
  assert.throws(() => decodeDocument(JSON.stringify(doc3)), /Invalid/);
});
