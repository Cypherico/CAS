import test from 'node:test';
import assert from 'node:assert/strict';
import { createCliSession } from '../src/cli/session.mjs';
import { runEvaluations } from '../src/cli/eval.mjs';

function makeIo() {
  let out = '';
  let err = '';
  return {
    stdout: { write: s => { out += s; } },
    stderr: { write: s => { err += s; } },
    getOut: () => out,
    getErr: () => err,
  };
}

test('runEvaluations executes sequential expressions and reports errors', () => {
  const s = createCliSession();
  const io = makeIo();
  const code = runEvaluations(['x := 4', 'x^2 + 1'], s, io);
  assert.equal(code, 0);
  assert.equal(io.getOut(), '4\n17\n');
  assert.equal(io.getErr(), '');

  const ioErr = makeIo();
  const errCode = runEvaluations(['2 + * 3'], s, ioErr);
  assert.equal(errCode, 1);
  assert.ok(ioErr.getErr().includes('Error:'));
});
