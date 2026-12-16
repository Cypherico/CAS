import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createCliSession } from '../src/cli/session.mjs';
import { runBatchFile, runBatchText } from '../src/cli/batch.mjs';

test('runBatchText executes scripts with comments, multiline expressions, and dot-commands', () => {
  const s = createCliSession();
  let out = '';
  let err = '';
  const io = {
    stdout: { write: t => { out += t; } },
    stderr: { write: t => { err += t; } },
  };
  const script = `
# Comment line
// Another comment
a := 10
solve(
  x^2 - a*x = 0,
  x
)
.vars
.exit
999
`;
  const code = runBatchText(script, s, io);
  assert.equal(code, 0);
  assert.equal(err, '');
  assert.ok(out.includes('x=0 or x=10'));
  assert.ok(out.includes('a = 10'));
  assert.ok(!out.includes('999'));
});

test('runBatchFile reads and runs a .cas script file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cas-batch-'));
  try {
    const file = path.join(dir, 'calc.cas');
    fs.writeFileSync(file, 'expand((x+1)^2)\n', 'utf8');
    let out = '';
    const code = runBatchFile(file, createCliSession(), { stdout: { write: t => { out += t; } } });
    assert.equal(code, 0);
    assert.ok(out.includes('x^2+2'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
