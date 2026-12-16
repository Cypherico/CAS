import test from 'node:test';
import assert from 'node:assert/strict';
import { createCliSession } from '../src/cli/session.mjs';
import { benchmarkExpression } from '../src/cli/bench.mjs';
import { runDotCommand } from '../src/cli/commands.mjs';

test('benchmarkExpression and .bench report min/avg/max timing', () => {
  const s = createCliSession();
  const stats = benchmarkExpression('expand((x+1)^4)', s, 10);
  assert.equal(stats.runs, 10);
  assert.ok(stats.avgMs >= 0);
  assert.ok(stats.maxMs >= stats.minMs);

  let out = '';
  runDotCommand('.bench factor(x^2-1) 5', s, { stdout: { write: t => { out += t; } } });
  assert.ok(out.includes('5 runs'));
  assert.ok(out.includes('avg'));
});
