import test from 'node:test';
import assert from 'node:assert/strict';
import { format } from '../src/core/values.mjs';
import { createCliSession, evaluateInSession, resetSession } from '../src/cli/session.mjs';

test('CLI session evaluates expressions, persists variables/ans, and resets', () => {
  const s = createCliSession({ exact: true, angle: 'deg', steps: true });
  const e1 = evaluateInSession(s, 'a := 3');
  assert.equal(format(e1.result, s.digits), '3');
  const e2 = evaluateInSession(s, 'a^2 + sin(30)');
  assert.equal(format(e2.result, s.digits), '19/2');
  const e3 = evaluateInSession(s, 'ans * 2');
  assert.equal(format(e3.result, s.digits), '19');
  assert.equal(s.history.length, 3);

  const e4 = evaluateInSession(s, 'expand((x+1)^2)');
  assert.ok(e4.steps.length > 0);

  resetSession(s);
  assert.equal(s.ans, null);
  assert.equal(s.history.length, 0);
  assert.equal(Object.keys(s.variables).length, 0);
});
