import { binomialDistribution, inverseBinomial, sampleBinomial } from './binomial.mjs';
import { probabilityParts, shortIntervalMass } from './distribution-tails.mjs';
import { approximate, exact, numeric, real } from '../core/numbers.mjs';
import { matrix } from '../core/collections.mjs';
import { extraDistribution, extraDistributionCommands } from './extra-distributions.mjs';
import { constant, infinitySign, isInfinity, list } from '../core/values.mjs';

export const distributionCommands = {
  ...extraDistributionCommands,
  binompdf: [2, 3], binomcdf: [2, 3, 4], normpdf: [1, 2, 3],
  normcdf: [2, 3, 4], invnorm: [1, 2, 3], invbinom: [3, 4], invbinomn: [3, 4],
  rand: [0, 1], randint: [2, 3], randnorm: [2, 3], randbin: [2, 3],
};

function number(value) {
  if (isInfinity(value)) return infinitySign(value) * Infinity;
  if (!numeric(value)) throw new TypeError('Expected numeric distribution arguments.');
  return real(value);
}
const rootTwoPi = Math.sqrt(2 * Math.PI);
const standardizedDifference = (x, mean, sigma) => {
  const difference = x - mean;
  if (Number.isFinite(difference) || !Number.isFinite(x) || !Number.isFinite(mean)) return difference / sigma;
  return x / sigma - mean / sigma;
};

// Evaluate Q(1/2, z²/2) with a power series near zero and a continued fraction in the tail.
function normalTail(z) {
  const x = z * z / 2;
  if (x === 0) return 0.5;
  if (x > 745) return 0;
  const scale = Math.exp(-x + Math.log(x) / 2) / Math.sqrt(Math.PI);
  if (x < 1.5) {
    let term = 2, sum = term;
    for (let k = 1; k <= 100; k++) {
      term *= x / (k + 0.5);
      sum += term;
      if (term < sum * 1e-16) break;
    }
    return (1 - scale * sum) / 2;
  }
  let b = x + 0.5, c = 1e300, d = 1 / b, h = d;
  for (let k = 1; k <= 200; k++) {
    const a = -k * (k - 0.5);
    b += 2;
    d = 1 / (a * d + b);
    c = b + a / c;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < 1e-15) break;
  }
  return scale * h / 2;
}

function binomial(name, n, p, lower, upper) {
  if (lower === undefined && n >= 512) throw new RangeError('Use an explicit bound for 512 or more trials.');
  const model = binomialDistribution(n, p);
  if (lower === undefined) return list(model.values(name === 'binomcdf').map(approximate));
  if (name === 'binompdf') return approximate(model.mass(lower, lower));
  return approximate(model.mass(upper === undefined ? 0 : lower, upper ?? lower));
}

function randomResult(draw, count) {
  if (count === undefined) return draw();
  if (!Number.isInteger(count) || count < 1 || count > 512) throw new RangeError('Trial count must be an integer from 1 to 512.');
  return list(Array.from({ length: count }, draw));
}

export function distribution(name, args) {
  const vectors = args.filter(value => value.type === 'list');
  if (vectors.length) {
    if (vectors.some(value => value.items.length !== vectors[0].items.length)) throw new RangeError('Distribution lists must have equal lengths.');
    return list(vectors[0].items.map((_, i) => distribution(name, args.map(value => value.type === 'list' ? value.items[i] : value))));
  }
  if (Object.hasOwn(extraDistributionCommands, name)) {
    const result = extraDistribution(name, args.map(number));
    return result === Infinity ? constant('infinity') : approximate(result);
  }
  if (name.startsWith('binom')) return binomial(name, number(args[0]), args[1], ...args.slice(2).map(number));
  if (name === 'invbinom' || name === 'invbinomn') {
    const [area, second, third, formValue] = args;
    const form = formValue ? number(formValue) : 0;
    if (![0, 1].includes(form)) throw new RangeError('Use output form 0 or 1.');
    const byTrials = name === 'invbinomn';
    const p = byTrials ? second : third;
    const count = number(byTrials ? third : second);
    const value = inverseBinomial(byTrials, area, count, p);
    const cdf = byTrials ? n => n < 0 ? approximate(1) : binomial('binomcdf', n, p, count) :
      k => binomial('binomcdf', count, p, k);
    const answer = exact(BigInt(value));
    return form === 0 ? answer : matrix([[exact(BigInt(value - 1)), cdf(value - 1)], [answer, cdf(value)]]);
  }
  if (name.startsWith('rand')) {
    const [a, b, count] = args.map(number);
    if (name === 'rand') return randomResult(() => approximate(Math.random()), a);
    if (name === 'randbin') {
      const sample = sampleBinomial(a, args[1]);
      return randomResult(() => exact(BigInt(sample())), count);
    }
    if (name === 'randint') {
      if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || b < a || b - a >= Number.MAX_SAFE_INTEGER) {
        throw new RangeError('Use increasing integer bounds within the safe range.');
      }
      return randomResult(() => exact(BigInt(a + Math.floor((b - a + 1) * Math.random()))), count);
    }
    if (!Number.isFinite(a) || !Number.isFinite(b) || b <= 0) throw new RangeError('Use a finite mean and positive standard deviation.');
    return randomResult(() => approximate(a + b * Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random())), count);
  }
  const [x, second, third, fourth] = args.map(number);
  const mean = (name === 'normcdf' ? third : second) ?? 0;
  const sigma = (name === 'normcdf' ? fourth : third) ?? 1;
  if (!Number.isFinite(mean) || !Number.isFinite(sigma) || sigma <= 0) {
    throw new RangeError('Use a finite mean and a positive standard deviation.');
  }
  if (name === 'invnorm') {
    const area = probabilityParts(args[0]);
    if (!area.numerator || area.numerator === area.denominator) throw new RangeError('Area must be between 0 and 1, exclusive.');
    if (area.numerator * 2n === area.denominator) return approximate(mean);
    const target = Math.min(area.lower, area.upper);
    let quantile;
    if (target > 0.49999) {
      // Invert Phi(z) - 1/2 near its zero without subtracting rounded tails.
      const offset = Number(2n * area.numerator - area.denominator) / Number(area.denominator) / 2;
      const t = rootTwoPi * offset;
      quantile = t * (1 + t * t / 6);
    } else {
      let low = 0, high = 40;
      for (let i = 0; i < 60; i++) {
        const mid = (low + high) / 2;
        if (normalTail(mid) > target) low = mid;
        else high = mid;
      }
      quantile = (area.lower < area.upper ? -1 : 1) * (low + high) / 2;
    }
    const value = mean + sigma * quantile;
    return approximate(Number.isFinite(value) ? value : 2 * (mean / 2 + sigma / 2 * quantile));
  }
  const z = standardizedDifference(x, mean, sigma);
  if (name === 'normpdf') {
    // Apply the scale in log space when the standard density alone underflows.
    const exponent = -z * z / 2;
    return approximate(exponent < -700 ? Math.exp(exponent - Math.log(sigma) - Math.log(rootTwoPi)) :
      (Math.exp(exponent) / rootTwoPi) / sigma);
  }
  if (second < x) throw new RangeError('The upper bound must be at least the lower bound.');
  const upper = standardizedDifference(second, mean, sigma);
  const width = standardizedDifference(second, x, sigma);
  const narrow = shortIntervalMass(z, upper, point => Math.exp(-point * point / 2) / rootTwoPi, width);
  if (narrow !== null) return approximate(narrow);
  const left = normalTail(Math.abs(z)), right = normalTail(Math.abs(upper));
  return approximate(z >= 0 ? left - right : upper <= 0 ? right - left : 1 - left - right);
}
