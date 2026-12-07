import { shortIntervalMass } from './distribution-tails.mjs';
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

function binomialMasses(n, p) {
  if (!Number.isInteger(n) || n < 0 || n > 10000 || !(p >= 0 && p <= 1)) {
    throw new RangeError('Use an integer trial count from 0 to 10000 and a probability between 0 and 1.');
  }
  const masses = Array(n + 1).fill(0);
  const mode = Math.min(n, Math.floor((n + 1) * p));
  masses[mode] = 1;
  for (let k = mode; k > 0 && p > 0; k--) masses[k - 1] = masses[k] * (k / (n - k + 1)) * ((1 - p) / p);
  for (let k = mode; k < n && p < 1; k++) masses[k + 1] = masses[k] * ((n - k) / (k + 1)) * (p / (1 - p));
  return masses;
}

function binomial(name, n, p, lower, upper) {
  if (lower === undefined && n >= 512) throw new RangeError('Use an explicit bound for 512 or more trials.');
  const masses = binomialMasses(n, p);
  const total = masses.reduce((sum, item) => sum + item, 0);
  if (name === 'binompdf') {
    if (lower === undefined) return list(masses.map(item => approximate(item / total)));
    return approximate((Number.isInteger(lower) ? masses[lower] ?? 0 : 0) / total);
  }
  if (lower === undefined) {
    let sum = 0;
    return list(masses.map(item => approximate((sum += item) / total)));
  }
  const low = Math.max(0, Math.ceil(upper === undefined ? 0 : lower));
  const high = Math.min(n, Math.floor(upper ?? lower));
  if (high < low) return approximate(0);
  return approximate(masses.slice(low, high + 1).reduce((sum, item) => sum + item, 0) / total);
}

function randomResult(draw, count) {
  if (count === undefined) return draw();
  if (!Number.isInteger(count) || count < 1 || count > 512) throw new RangeError('Trial count must be an integer from 1 to 512.');
  return list(Array.from({ length: count }, draw));
}

function binomialQuantiles(n, p) {
  let sum = 0;
  const cumulative = binomialMasses(n, p).map(mass => sum += mass);
  return area => {
    if (area === 1) return p === 0 ? 0 : n;
    const threshold = area * sum;
    let low = 0, high = n;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (cumulative[mid] >= threshold && cumulative[mid] > 0) high = mid;
      else low = mid + 1;
    }
    return low;
  };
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
  if (name.startsWith('binom')) return binomial(name, ...args.map(number));
  if (name === 'invbinom' || name === 'invbinomn') {
    const [area, second, third, form = 0] = args.map(number);
    if (!(area >= 0 && area <= 1) || ![0, 1].includes(form)) {
      throw new RangeError('Use a cumulative probability between 0 and 1 and output form 0 or 1.');
    }
    let value, cdf;
    if (name === 'invbinom') {
      const [n, p] = [second, third];
      const quantile = binomialQuantiles(n, p);
      value = area === 0 ? 0 : quantile(area);
      cdf = k => binomial('binomcdf', n, p, k);
    } else {
      const [p, k] = [second, third];
      if (!(p >= 0 && p <= 1) || !Number.isInteger(k) || k < 0 || k > 10000) {
        throw new RangeError('Use a probability between 0 and 1 and an integer success count from 0 to 10000.');
      }
      cdf = n => n < 0 ? approximate(1) : binomial('binomcdf', n, p, k);
      let low = 0, high = 10000;
      if (real(cdf(high)) > area) throw new RangeError('No trial count through 10000 reaches this cumulative probability.');
      while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if (real(cdf(middle)) <= area) high = middle;
        else low = middle + 1;
      }
      value = low;
    }
    const answer = exact(BigInt(value));
    return form === 0 ? answer : matrix([[exact(BigInt(value - 1)), cdf(value - 1)], [answer, cdf(value)]]);
  }
  if (name.startsWith('rand')) {
    const [a, b, count] = args.map(number);
    if (name === 'rand') return randomResult(() => approximate(Math.random()), a);
    if (name === 'randbin') {
      const quantile = binomialQuantiles(a, b);
      return randomResult(() => exact(BigInt(quantile(Math.random()))), count);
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
    if (!(x > 0 && x < 1)) throw new RangeError('Area must be between 0 and 1, exclusive.');
    if (x === 0.5) return approximate(mean);
    const target = Math.min(x, 1 - x);
    let low = 0, high = 40;
    for (let i = 0; i < 60; i++) {
      const mid = (low + high) / 2;
      if (normalTail(mid) > target) low = mid;
      else high = mid;
    }
    const quantile = Math.sign(x - 0.5) * (low + high) / 2;
    const value = mean + sigma * quantile;
    return approximate(Number.isFinite(value) ? value : 2 * (mean / 2 + sigma / 2 * quantile));
  }
  const z = standardizedDifference(x, mean, sigma);
  if (name === 'normpdf') return approximate((Math.exp(-z * z / 2) / rootTwoPi) / sigma);
  if (second < x) throw new RangeError('The upper bound must be at least the lower bound.');
  const upper = standardizedDifference(second, mean, sigma);
  const width = standardizedDifference(second, x, sigma);
  const narrow = shortIntervalMass(z, upper, point => Math.exp(-point * point / 2) / rootTwoPi, width);
  if (narrow !== null) return approximate(narrow);
  const left = normalTail(Math.abs(z)), right = normalTail(Math.abs(upper));
  return approximate(z >= 0 ? left - right : upper <= 0 ? right - left : 1 - left - right);
}
