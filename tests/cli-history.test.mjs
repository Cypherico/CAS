import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadCliHistory, saveCliHistory } from '../src/cli/history.mjs';

test('CLI history saves deduplicated bounded entries and reloads cleanly', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cas-hist-'));
  try {
    const file = path.join(dir, 'hist');
    assert.deepEqual(loadCliHistory(file), []);
    assert.equal(saveCliHistory(['2+2', '2+2', '3+3', '4+4', '5+5'], file, 3), true);
    assert.deepEqual(loadCliHistory(file, 3), ['3+3', '4+4', '5+5']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
