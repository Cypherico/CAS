import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSession, problemOf, pageOf, reduce } from '../src/core/session.mjs';
import { calculate } from '../src/core/engine.mjs';
import { decodeDocument, decodeRecovery, encodeDocument, encodeRecovery } from '../src/core/documents.mjs';
import { format } from '../src/core/values.mjs';

const act = (state, type, fields = {}) => reduce(state, { type, ...fields });
function enter(state, source, id = 1, forceApproximate = false) {
  state = act(state, 'input', { input: source, start: source.length, end: source.length });
  state = act(state, 'start', { pending: { id, source, forceApproximate } });
  const data = calculate({ source, forceApproximate, variables: problemOf(state).variables, ans: pageOf(state).ans });
  return act(state, 'resolve', { response: { id, ...data } });
}

test('page history snapshots share variables within a problem only', () => {
  let state = enter(createSession(), '4→a');
  state = act(state, 'addPage');
  assert.deepEqual(pageOf(state).history, []);
  state = enter(state, 'a+1');
  assert.equal(pageOf(state).ans.n, '5');
  state = act(state, 'addProblem');
  assert.deepEqual(problemOf(state).variables, {});
  state = act(state, 'page', { problem: 0, page: 0 });
  assert.equal(pageOf(state).ans.n, '4');
  state = act(state, 'scratch');
  state = enter(state, '9→a');
  assert.equal(problemOf(state).variables.a.n, '9');
  state = act(state, 'scratch');
  assert.equal(problemOf(state).variables.a.n, '4');
});

test('closing pages keeps the adjacent page, shared variables and at least one page per problem', () => {
  let state = enter(createSession(), '4→d');
  state = act(state, 'addPage', { graph: true });
  const graph = pageOf(state);
  state = act(state, 'addPage', { python: true });
  state = act(state, 'closePage', { problem: 0, page: 2 });
  assert.equal(pageOf(state), graph);
  state = act(state, 'closePage', { problem: 0, page: 0 });
  assert.equal(state.page, 0);
  assert.equal(pageOf(state), graph);
  state = act(state, 'closePage', { problem: 0, page: 0 });
  assert.deepEqual(pageOf(state).history, []);
  assert.equal(pageOf(state).graph, undefined);
  assert.equal(problemOf(state).variables.d.n, '4');
  assert.doesNotThrow(() => decodeDocument(encodeDocument(state.document)));
});

test('closing an inactive page preserves an active draft and pending calculation', () => {
  let state = act(createSession(), 'addPage', { python: true });
  state = act(state, 'addPage');
  const active = pageOf(state);
  state = act(state, 'input', { input: '2+3', start: 3, end: 3 });
  state = act(state, 'start', { pending: { id: 12, source: '2+3' } });
  state = act(state, 'closePage', { problem: 0, page: 1 });
  assert.equal(pageOf(state), active);
  assert.equal(state.input, '2+3');
  assert.equal(state.pending.id, 12);
  state = act(state, 'closePage', { problem: 0, page: 1 });
  assert.equal(state.pending, null);
  assert.equal(state.input, '');
});

test('worker response IDs prevent stale writes and cancellation leaves entry intact', () => {
  const base = createSession();
  const started = act(act(base, 'input', { input: '1', start: 1, end: 1 }), 'start', { pending: { id: 3, source: '1' } });
  assert.equal(act(started, 'resolve', { response: { id: 2 } }), started);
  const cancelled = act(started, 'cancel');
  assert.equal(cancelled.input, '1');
  const response = { id: 3, ...calculate({ source: '1' }) };
  assert.equal(act(cancelled, 'resolve', { response }), cancelled);
  assert.equal(act(act(started, 'addPage'), 'resolve', { response }).document.problems[0].pages[0].history.length, 0);
});

test('history clear, undo and deletion preserve captured values', () => {
  const original = enter(enter(createSession(), '2→k'), '3→k');
  const cleared = act(original, 'clear');
  assert.equal(problemOf(cleared).variables.k.n, '3');
  assert.equal(pageOf(cleared).history.length, 0);
  const restored = act(cleared, 'undo');
  assert.equal(pageOf(restored).history[0].result.n, '2');
  assert.equal(pageOf(restored).history.length, 2);
  const deleted = act(act(restored, 'pick', { index: 3 }), 'delete');
  assert.equal(pageOf(deleted).history.length, 1);
  assert.equal(problemOf(deleted).variables.k.n, '3');
});

test('open format round-trips typed history and rejects malformed imported values', () => {
  const { document } = enter(createSession(), '12/5→a');
  assert.deepEqual(decodeDocument(encodeDocument(document)), JSON.parse(encodeDocument(document)));
  const malformed = JSON.parse(encodeDocument(document));
  malformed.problems[0].variables.a.d = '0';
  assert.throws(() => decodeDocument(JSON.stringify(malformed)), /Invalid or unsupported/);
  assert.throws(() => decodeDocument('{"format":"study-cas","version":2}'), /Invalid or unsupported/);
  malformed.problems[0].variables.a = { type: 'function', name: 'constructor', args: [] };
  assert.throws(() => decodeDocument(JSON.stringify(malformed)), /Invalid or unsupported/);
});

test('degree and DMS results survive document serialization', () => {
  const state = enter(enter(createSession(), '30°'), '1°30′0″', 2);
  const reopened = createSession(decodeDocument(encodeDocument(state.document)));
  assert.deepEqual(pageOf(reopened).history.map(({ result }) => format(result)), ['30°', '1°30′0″']);
});

test('browser recovery retains active document state without restarting a calculation', () => {
  let state = act(createSession(), 'addProblem');
  state = act(state, 'settings', { settings: { ...state.document.settings, angle: 'degree', mode: 'exact' } });
  state = enter(state, '7/3→a');
  state = act(state, 'addPage', { graph: true });
  const graph = { ...pageOf(state).graph, expressions: ['a*x', ''] };
  state = act(state, 'graph', { graph });
  state = act(state, 'addPage');
  state = act(state, 'input', { input: 'a^□+2', start: 2, end: 3 });
  state = act(state, 'start', { pending: { id: 12, source: 'a^□+2' } });
  const recovered = decodeRecovery(encodeRecovery(state));
  const restored = { ...createSession(recovered.document), ...recovered };
  assert.equal(restored.problem, 1);
  assert.equal(restored.page, 2);
  assert.equal(restored.input, 'a^□+2');
  assert.equal(restored.input.slice(restored.start, restored.end), '□');
  assert.equal(restored.pending, null);
  assert.deepEqual(restored.document, state.document);
  assert.deepEqual(decodeRecovery(encodeDocument(state.document)), { document: state.document });
});

test('browser recovery validates documents and can discard invalid editor metadata', () => {
  const state = enter(createSession(), '12/5→a');
  const bad = JSON.parse(encodeRecovery(state));
  bad.end = 1;
  assert.deepEqual(decodeRecovery(JSON.stringify(bad)), { document: state.document, problem: 0, page: 0 });
  bad.page = 4;
  assert.deepEqual(decodeRecovery(JSON.stringify(bad)), { document: state.document });
  bad.document.problems[0].variables.a.d = '0';
  assert.throws(() => decodeRecovery(JSON.stringify(bad)), /Invalid or unsupported/);
  assert.throws(() => decodeRecovery('{"format":"study-cas-recovery","version":2}'), /Invalid or unsupported/);
});

test('shared insertion replaces a selection and selects the first template field', () => {
  let state = act(createSession(), 'input', { input: '2+7', start: 2, end: 3 });
  state = act(state, 'insert', { text: '(□)/(□)', offset: 1 });
  assert.equal(state.input, '2+(□)/(□)');
  assert.equal(state.input.slice(state.start, state.end), '□');
  state = act(state, 'insert', { text: '1', offset: 1 });
  assert.equal(state.input, '2+(1)/(□)');
});
