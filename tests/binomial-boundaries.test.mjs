import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate } from '../src/core/engine.mjs';
import { exact, real } from '../src/core/numbers.mjs';
import { inverseBinomial } from '../src/statistics/binomial.mjs';

const result = source => calculate({ source }).result;

test('discrete inversion distinguishes strict probability tails from machine zero and one', () => {
  assert.throws(() => result('invBinomN(0,0.5,0)'), /No trial count/);
  assert.equal(real(result('invBinomN(0,1,0)')), 1);
  assert.equal(real(result('invBinom(0.5,13,0.5)')), 6);
  assert.equal(real(result('invBinom(0.9999999999999999,100,1/2)')), 89);
  assert.equal(real(result('invBinom(1-1/10^20,100,1/2)')), 93);
  assert.deepEqual(result('invBinom({1/10^20,1-1/10^20},100,1/2)').items.map(real), [7, 93]);
  assert.equal(real(result('binomPdf(1,1-1/10^20,0)')), 1e-20);
  assert.equal(real(result('invBinomN(1-1/10^20,1/10^20,0)')), 1);
});

test('inverse binomial includes the boundary on both axes across rational Bernoulli experiments', () => {
  // Reference distribution from repeated convolution of independent trials,
  // using integer counts for equally likely elementary outcomes.
  for (const [a, d] of [[1n, 2n], [1n, 3n], [2n, 3n], [1n, 7n], [6n, 7n]]) {
    const p = exact(a, d);
    let masses = [1n];
    for (let n = 1; n <= 16; n++) {
      masses = Array.from({ length: n + 1 }, (_, i) => (masses[i] ?? 0n) * (d - a) + (masses[i - 1] ?? 0n) * a);
      const total = d ** BigInt(n);
      let left = 0n;
      for (let k = 0; k < n; k++) {
        left += masses[k];
        const area = exact(left, total);
        assert.equal(inverseBinomial(false, area, n, p), k);
        assert.equal(inverseBinomial(true, area, k, p), n);
        // Half an elementary outcome is strictly between neighboring CDF steps.
        assert.equal(inverseBinomial(false, exact(2n * left + 1n, 2n * total), n, p), k + 1);
      }
    }
  }
});

test('scaled normal densities can be representable beyond the standard density underflow point', () => {
  const actual = real(result('normPdf(4e-99,0,1e-100)'));
  // exp(-800) * 10^100 / sqrt(2*pi), independently evaluated to 70 digits.
  assert.ok(Math.abs(actual / 1.4632702508383032e-248 - 1) < 2e-13);
});

test('inverse normal retains exact complementary tails and offsets from its median', () => {
  // Python statistics.NormalDist.inv_cdf(1e-20), reflected by symmetry.
  assert.ok(Math.abs(real(result('invNorm(1-1/10^20)')) - 9.262340089798407) < 2e-14);
  for (const sign of ['-', '+']) {
    const z = real(result('invNorm(1/2' + sign + '1/10^20)'));
    const expected = (sign === '-' ? -1 : 1) * Math.sqrt(2 * Math.PI) * 1e-20;
    assert.ok(Math.abs(z / expected - 1) < 1e-14);
  }
});
