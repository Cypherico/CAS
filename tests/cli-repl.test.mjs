import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { createCliSession } from '../src/cli/session.mjs';
import { startRepl } from '../src/cli/repl.mjs';

test('startRepl processes expressions, multiline input, dot-commands, and saves history', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cas-repl-'));
  try {
    const histPath = path.join(dir, 'history');
    const input = new PassThrough();
    const outputChunks = [];
    const output = new PassThrough();
    output.on('data', c => outputChunks.push(c.toString()));
    const stderr = new PassThrough();

    const session = createCliSession();
    const done = startRepl(session, { input, output, stderr, historyPath: histPath, quiet: false });

    input.write('a := 6\n');
    input.write('expand(\n(x+1)^2\n)\n');
    input.write('.vars\n');
    input.write('.exit\n');
    input.end();

    const code = await done;
    assert.equal(code, 0);
    const outText = outputChunks.join('');
    assert.ok(outText.includes('Study CAS'));
    assert.ok(outText.includes('6'));
    assert.ok(outText.includes('x^2+2'));
    assert.ok(outText.includes('a = 6'));
    assert.ok(fs.existsSync(histPath));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
