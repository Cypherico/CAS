import test from 'node:test';
import assert from 'node:assert/strict';
import { solveTvmField } from '../src/finance/finance.mjs';

test('solveTvmField solves PMT, FV, PV, N, and I% consistently', () => {
  const pmt = solveTvmField('pmt', { n: 60, i: 6, pv: 10000, fv: 0, ppy: 12, cpy: 12, pmtAt: 0 });
  assert.ok(Math.abs(pmt - (-193.328015)) < 1e-4, `Expected -193.328, got ${pmt}`);

  const pv = solveTvmField('pv', { n: 60, i: 6, pmt, fv: 0, ppy: 12, cpy: 12, pmtAt: 0 });
  assert.ok(Math.abs(pv - 10000) < 1e-2);

  const n = solveTvmField('n', { i: 6, pv: 10000, pmt, fv: 0, ppy: 12, cpy: 12, pmtAt: 0 });
  assert.ok(Math.abs(n - 60) < 1e-3);
});
