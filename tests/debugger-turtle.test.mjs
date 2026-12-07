import test from 'node:test';
import assert from 'node:assert/strict';
import { compilePython, createPythonSession } from '../src/python/python.mjs';
import { compileProgram, traceProgram } from '../src/core/program-runner.mjs';

test('turtle module emits drawCommands and Python trace records variable snapshots', () => {
  const src = [
    'import turtle as t',
    'x = 40',
    't.forward(x)',
    't.left(90)',
    't.circle(15)',
  ].join('\n');
  const session = createPythonSession();
  const res = session.run(compilePython(src), false, { trace: true });
  assert.equal(res.error, undefined);
  assert.ok(res.drawCommands.some(c => c.cmd === 'draw_line'));
  assert.ok(res.drawCommands.some(c => c.cmd === 'draw_circle'));
  assert.ok(res.trace.length >= 4);
  assert.equal(res.trace[1].vars.x, '40');
});

test('traceProgram records line-by-line snapshots for TI-Basic programs', () => {
  const callable = compileProgram({
    name: 'demo',
    kind: 'prgm',
    params: [],
    source: 'a:=3\nb:=a*2\nDisp b',
  });
  const traced = traceProgram(callable.value, [], {}, { mode: 'auto', angle: 'radian', complex: 'real', digits: 6 });
  assert.equal(traced.error, null);
  assert.equal(traced.steps.length, 3);
  assert.equal(traced.steps[0].vars.a, '3');
  assert.equal(traced.steps[1].vars.b, '6');
});
