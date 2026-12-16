import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate } from '../src/core/engine.mjs';
import { formatPrettyValue } from '../src/cli/pretty.mjs';

test('formatPrettyValue renders aligned Unicode matrix boxes and symbols', () => {
  const mat = calculate({ source: '[1, 200; 34, 5]', mode: 'exact' }).result;
  const boxed = formatPrettyValue(mat, 6);
  assert.ok(boxed.includes('┌'));
  assert.ok(boxed.includes('┘'));
  assert.ok(boxed.includes('200'));

  const expr = calculate({ source: '2*pi + sqrt(3)', mode: 'exact' }).result;
  const pretty = formatPrettyValue(expr, 6);
  assert.ok(pretty.includes('π'));
  assert.ok(pretty.includes('√('));
});
