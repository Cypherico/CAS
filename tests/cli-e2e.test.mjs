import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

test('bin/study-cas.mjs runs as a standalone CLI subprocess', () => {
  const out = execFileSync(process.execPath, ['bin/study-cas.mjs', '--exact', '-e', 'integral(x^2, x)'], {
    encoding: 'utf8',
  });
  assert.ok(out.includes('x^3/3'));

  const jsonOut = execFileSync(process.execPath, ['bin/study-cas.mjs', '--json', '-e', 'det([2,1;1,3])'], {
    encoding: 'utf8',
  });
  const parsed = JSON.parse(jsonOut.trim());
  assert.equal(parsed.output, '5');

  const piped = execFileSync(process.execPath, ['bin/study-cas.mjs'], {
    input: 'a := 3\na^3\n',
    encoding: 'utf8',
  });
  assert.equal(piped.trim(), '3\n27');
});
