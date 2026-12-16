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

test('runDotCommand supports .commands and .info', () => {
  const s = createCliSession();
  const out = makeOut();
  runDotCommand('.commands laplace', s, out);
  assert.ok(out.read().includes('laplace'));
  assert.ok(out.read().includes('iLaplace'));

  const out2 = makeOut();
  runDotCommand('.info solve', s, out2);
  assert.ok(out2.read().includes('solve:'));
});

test('runDotCommand supports .plot and .table', () => {
  const s = createCliSession();
  const out = makeOut();
  runDotCommand('.plot sin(x) -3 3', s, out);
  assert.ok(out.read().includes('y = sin(x)'));

  const out2 = makeOut();
  runDotCommand('.table x^2 1 1 3', s, out2);
  assert.ok(out2.read().includes(' 3 | 9'));
});
