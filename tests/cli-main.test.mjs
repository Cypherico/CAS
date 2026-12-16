import test from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import { runCli } from '../src/cli/main.mjs';

function makeIo(stdinText = null) {
  const stdin = new PassThrough();
  stdin.isTTY = false;
  if (stdinText !== null) {
    stdin.write(stdinText);
    stdin.end();
  }
  let out = '';
  let err = '';
  return {
    stdin,
    stdout: { isTTY: false, write: s => { out += s; } },
    stderr: { isTTY: false, write: s => { err += s; } },
    getOut: () => out,
    getErr: () => err,
  };
}

test('runCli handles --help, --version, -e, piped stdin, and invalid flags', async () => {
  const ioHelp = makeIo('');
  assert.equal(await runCli(['--help'], ioHelp), 0);
  assert.ok(ioHelp.getOut().includes('Usage:'));

  const ioVer = makeIo('');
  assert.equal(await runCli(['--version'], ioVer), 0);
  assert.ok(ioVer.getOut().includes('study-cas'));

  const ioEval = makeIo('');
  assert.equal(await runCli(['--angle', 'deg', '-e', 'sin(30)'], ioEval), 0);
  assert.equal(ioEval.getOut().trim(), '1/2');

  const ioPipe = makeIo('2+2\nexpand((x+1)^2)\n');
  assert.equal(await runCli([], ioPipe), 0);
  assert.ok(ioPipe.getOut().includes('4'));
  assert.ok(ioPipe.getOut().includes('x^2+2'));

  const ioBad = makeIo('');
  assert.equal(await runCli(['--bad-flag'], ioBad), 2);
  assert.ok(ioBad.getErr().includes('Error:'));
});
