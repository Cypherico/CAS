import assert from 'node:assert/strict';
import test from 'node:test';
import { newDocument } from '../src/core/documents.mjs';
import { createSession, reduce } from '../src/core/session.mjs';

test('notify sets the status notice and clears any stale error', () => {
  const failed = reduce(createSession(newDocument()), { type: 'notify', error: 'Import failed.' });
  assert.equal(failed.error, 'Import failed.');
  const done = reduce(failed, { type: 'notify', notice: 'Undid last change.' });
  assert.equal(done.notice, 'Undid last change.');
  assert.equal(done.error, '');
});

test('notify leaves the document and entry untouched', () => {
  const state = createSession(newDocument());
  const next = reduce(state, { type: 'notify', notice: 'Exported cas-view.svg.' });
  assert.equal(next.document, state.document);
  assert.equal(next.input, state.input);
});
