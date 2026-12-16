import test from 'node:test';
import assert from 'node:assert/strict';
import { createCliSession, evaluateInSession } from '../src/cli/session.mjs';
import { formatValueAsLatex, renderEntry } from '../src/cli/output.mjs';
import { createStyler } from '../src/cli/format.mjs';

test('renderEntry supports plain text, JSON, LaTeX, steps, and timing', () => {
  const styler = createStyler(false);
  const s1 = createCliSession({ steps: true, time: true });
  const e1 = evaluateInSession(s1, 'expand((x+1)^2)');
  const plainOut = renderEntry(e1, s1, styler);
  assert.ok(plainOut.includes('Steps:'));
  assert.ok(plainOut.includes('Expanded form'));
  assert.ok(plainOut.includes('x^2+2·x+1') || plainOut.includes('x^2+2*x+1'));
  assert.ok(plainOut.includes('ms)'));

  const s2 = createCliSession({ json: true, time: true });
  const e2 = evaluateInSession(s2, '2+3');
  const parsed = JSON.parse(renderEntry(e2, s2, styler));
  assert.equal(parsed.output, '5');
  assert.equal(typeof parsed.elapsedMs, 'number');

  assert.equal(formatValueAsLatex('2*pi + sqrt(3)'), '2 \\cdot \\pi  + \\sqrt{3}');
});

test('renderEntry uses Unicode box formatting when pretty is enabled', () => {
  const s = createCliSession({ pretty: true });
  const e = evaluateInSession(s, '[1, 2; 3, 4]');
  const out = renderEntry(e, s, createStyler(false));
  assert.ok(out.includes('┌'));
  assert.ok(out.includes('┘'));
});
