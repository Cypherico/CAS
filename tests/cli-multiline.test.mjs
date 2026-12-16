import test from 'node:test';
import assert from 'node:assert/strict';
import { needsContinuation } from '../src/cli/multiline.mjs';

test('needsContinuation detects unclosed delimiters, quotes, and trailing operators', () => {
  assert.equal(needsContinuation('2 + 3'), false);
  assert.equal(needsContinuation('solve(x^2 - 1 = 0, x)'), false);
  assert.equal(needsContinuation('solve(x^2 - 1 = 0,'), true);
  assert.equal(needsContinuation('[1, 2;'), true);
  assert.equal(needsContinuation('[1, 2; 3, 4]'), false);
  assert.equal(needsContinuation('a :='), true);
  assert.equal(needsContinuation('"hello'), true);
  assert.equal(needsContinuation('"hello"'), false);
  assert.equal(needsContinuation('1 + 2 \\'), true);
});
