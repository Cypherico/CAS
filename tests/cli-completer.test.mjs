import test from 'node:test';
import assert from 'node:assert/strict';
import { createCliSession, evaluateInSession } from '../src/cli/session.mjs';
import { createCompleter } from '../src/cli/completer.mjs';

test('createCompleter completes dot-commands, CAS commands, and session variables', () => {
  const s = createCliSession();
  evaluateInSession(s, 'myRadius := 5');
  const complete = createCompleter(s);

  const [dotHits, dotToken] = complete('.co');
  assert.ok(dotHits.includes('.commands'));
  assert.ok(dotHits.includes('.complex'));
  assert.equal(dotToken, '.co');

  const [varHits, varToken] = complete('2 * myR');
  assert.ok(varHits.includes('myradius'));
  assert.equal(varToken, 'myR');

  const [casHits, casToken] = complete('lap');
  assert.ok(casHits.includes('laplace'));
  assert.equal(casToken, 'lap');
});
