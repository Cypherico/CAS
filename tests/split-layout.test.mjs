import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession, pageOf, pagePanes, activePaneOf, reduce } from '../src/core/session.mjs';
import { decodeDocument, encodeDocument } from '../src/core/documents.mjs';

test('setLayout creates split-h, split-v, and grid-2x2 panes and survives serialization', () => {
  let state = createSession();
  state = reduce(state, { type: 'setLayout', layout: 'split-h' });
  let page = pageOf(state);
  assert.equal(page.layout, 'split-h');
  assert.equal(pagePanes(page).length, 2);
  assert.ok(pagePanes(page)[1].graph);

  state = reduce(state, { type: 'setLayout', layout: 'grid-2x2' });
  page = pageOf(state);
  assert.equal(pagePanes(page).length, 4);

  const decoded = decodeDocument(encodeDocument(state.document));
  assert.equal(decoded.problems[0].pages[0].layout, 'grid-2x2');
  assert.equal(decoded.problems[0].pages[0].panes.length, 3);
});

test('setActivePane and setPaneApp route updates to the focused pane', () => {
  let state = createSession();
  state = reduce(state, { type: 'setLayout', layout: 'split-h' });
  state = reduce(state, { type: 'setActivePane', index: 1 });
  assert.equal(pageOf(state).activePane, 1);

  state = reduce(state, { type: 'setPaneApp', app: 'notes' });
  assert.ok(activePaneOf(pageOf(state)).notes);

  const updatedNotes = {
    blocks: [{ id: 'b1', kind: 'text', text: 'Split note', heading: false }],
  };
  state = reduce(state, { type: 'notes', notes: updatedNotes });
  assert.equal(activePaneOf(pageOf(state)).notes.blocks[0].text, 'Split note');
  // Pane 0 (calculator) remains untouched
  assert.equal(pageOf(state).notes, undefined);
});
