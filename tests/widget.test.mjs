import assert from 'node:assert/strict';
import test from 'node:test';
import { createSession, pageOf, reduce } from '../src/core/session.mjs';
import { decodeDocument, emptyWidget, encodeDocument, newDocument } from '../src/core/documents.mjs';
import { insertMenu, widgetMenu } from '../src/ui/menus.mjs';
import { WIDGET_DEFAULTS } from '../src/ui/widget-workspace.mjs';

test('widget page can be added, updated, and round-tripped through document encoding', () => {
  let state = createSession(newDocument());
  state = reduce(state, { type: 'addPage', widget: true });
  const page = pageOf(state);
  assert.deepEqual(page.widget, emptyWidget());

  const updated = { kind: 'tvm', params: { ...WIDGET_DEFAULTS.tvm, pv: 15000 } };
  state = reduce(state, { type: 'widget', widget: updated });
  assert.equal(pageOf(state).widget.kind, 'tvm');
  assert.equal(pageOf(state).widget.params.pv, 15000);

  const decoded = decodeDocument(encodeDocument(state.document));
  assert.deepEqual(decoded.problems[0].pages[1].widget, updated);
});

test('widget page rejects invalid widget kind on decode', () => {
  const doc = newDocument();
  doc.problems[0].pages.push({ history: [], ans: null, widget: { kind: 'unknown', params: {} } });
  assert.throws(() => decodeDocument(encodeDocument(doc)), /Invalid or unsupported/);
});

test('insertMenu enables Widget (8) and widgetMenu exposes built-in widgets', () => {
  const widgetItem = insertMenu.find(item => item.key === '8');
  assert.equal(widgetItem?.label, 'Widget');
  assert.equal(widgetItem?.action, 'addWidget');
  assert.equal(widgetItem?.unavailable, undefined);
  assert.ok(widgetMenu.some(g => g.label === 'Select Widget' && g.items.length === 4));
});
