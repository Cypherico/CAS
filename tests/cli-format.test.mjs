import test from 'node:test';
import assert from 'node:assert/strict';
import { createStyler, formatBanner, formatError, formatPrompt } from '../src/cli/format.mjs';

test('createStyler toggles ANSI escape codes', () => {
  const plain = createStyler(false);
  assert.equal(plain.red('err'), 'err');
  const ansi = createStyler(true);
  assert.equal(ansi.red('err'), '\x1b[31merr\x1b[0m');
});

test('formatBanner, formatPrompt, and formatError render cleanly', () => {
  const s = createStyler(false);
  const sess = { exact: true, angle: 'rad', digits: 6, complex: 'real' };
  assert.ok(formatBanner('0.1.0', sess, s).includes('Study CAS v0.1.0 [EXACT · RAD · 6 digits · real]'));
  assert.equal(formatPrompt(sess, s, false), 'cas> ');
  assert.equal(formatPrompt({ ...sess, exact: false }, s, false), 'approx> ');
  assert.equal(formatPrompt(sess, s, true), '... ');
  const errOut = formatError({ message: 'Unexpected token', at: 4 }, '2 + * 3', s);
  assert.ok(errOut.includes('Error: Unexpected token'));
  assert.ok(errOut.includes('    ^'));
});
