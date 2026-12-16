import test from 'node:test';
import assert from 'node:assert/strict';
import { createCliSession, evaluateInSession } from '../src/cli/session.mjs';
import { isDotCommand, runDotCommand } from '../src/cli/commands.mjs';

function makeOut() {
  let buf = '';
  return { stdout: { write: s => { buf += s; } }, read: () => buf };
}

test('runDotCommand updates settings, lists/deletes vars, and handles exit', () => {
  const s = createCliSession();
  assert.equal(isDotCommand('  .help '), true);
  assert.equal(isDotCommand('2+2'), false);

  evaluateInSession(s, 'k := 7');
  const out = makeOut();
  runDotCommand('.vars', s, out);
  assert.ok(out.read().includes('k = 7'));

  runDotCommand('.delvar k', s, out);
  assert.equal(Object.hasOwn(s.variables, 'k'), false);

  runDotCommand('.mode approx', s, out);
  assert.equal(s.exact, false);
  runDotCommand('.angle deg', s, out);
  assert.equal(s.angle, 'deg');
  runDotCommand('.digits 10', s, out);
  assert.equal(s.digits, 10);
  runDotCommand('.steps on', s, out);
  assert.equal(s.steps, true);

  assert.deepEqual(runDotCommand('.quit', s, out), { exit: true });
  assert.throws(() => runDotCommand('.nope', s, out), /Unknown command/);
});
