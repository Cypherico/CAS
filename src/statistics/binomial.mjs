import { probabilityParts } from './distribution-tails.mjs';

function trials(n) {
  if (!Number.isInteger(n) || n < 0 || n > 10000) throw new RangeError('Use an integer trial count from 0 to 10000.');
}

function weights(n, p) {
  trials(n);
  const masses = Array(n + 1).fill(0);
  const mode = Math.min(n, Math.floor((n + 1) * p.lower));
  masses[mode] = 1;
  for (let k = mode; k > 0 && p.lower > 0; k--) {
    masses[k - 1] = masses[k] * (k / (n - k + 1)) * p.upper / p.lower;
  }
  for (let k = mode; k < n && p.upper > 0; k++) {
    masses[k + 1] = masses[k] * ((n - k) / (k + 1)) * p.lower / p.upper;
  }
  return masses;
}

export function binomialDistribution(n, input) {
  const p = probabilityParts(input);
  const masses = weights(n, p);
  const sum = (low, high) => {
    let total = 0;
    for (let k = low; k <= high; k++) total += masses[k];
    return total;
  };
  const total = sum(0, n);
  return {
    mass: (low, high) => sum(Math.max(0, Math.ceil(low)), Math.min(n, Math.floor(high))) / total,
    values(cumulative) {
      let running = 0;
      return masses.map(m => (cumulative ? running += m : m) / total);
    },
  };
}

// Compare P(X <= k) to the target exactly when roundoff could flip a
// discrete answer. Sum whichever half has fewer binomial coefficients.
function exactComparison(n, p, k, area) {
  const right = k + 1 > n - k;
  const last = right ? n - k - 1 : k;
  const d = p.denominator;
  if (n * d.toString(2).length > 262144) throw new RangeError('Exact binomial boundary exceeds the calculation size limit.');
  const a = right ? d - p.numerator : p.numerator, b = d - a;
  let term = b ** BigInt(n), total = term;
  for (let i = 0; i < last; i++) {
    term = term * BigInt(n - i) * a / (BigInt(i + 1) * b);
    total += term;
  }
  const target = right ? area.denominator - area.numerator : area.numerator;
  const difference = total * area.denominator - target * d ** BigInt(n);
  return (difference < 0n ? -1 : difference > 0n ? 1 : 0) * (right ? -1 : 1);
}

function firstInteger(high, predicate) {
  let low = 0;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (predicate(middle)) high = middle;
    else low = middle + 1;
  }
  return low;
}

export function inverseBinomial(byTrials, areaValue, nOrK, probabilityValue) {
  trials(nOrK);
  const p = probabilityParts(probabilityValue), area = probabilityParts(areaValue);
  const useRight = area.numerator * 2n > area.denominator;
  const threshold = useRight ? area.upper : area.lower;
  function compare(n, k, model) {
    if (k < 0 || (p.upper === 0 && k < n)) return area.numerator === 0n ? 0 : -1;
    if (k >= n || p.lower === 0) return area.numerator === area.denominator ? 0 : 1;
    // For 0 < p < 1 and 0 <= k < n, the exact cumulative probability
    // is strictly between zero and one, even if a machine tail underflows.
    if (area.numerator === 0n) return 1;
    if (area.numerator === area.denominator) return -1;
    model ??= binomialDistribution(n, probabilityValue);
    const mass = useRight ? model.mass(k + 1, n) : model.mass(0, k);
    const difference = (mass - threshold) * (useRight ? -1 : 1);
    const uncertainty = (n + 8) * Number.EPSILON * Math.max(mass, threshold) + Number.MIN_VALUE * (n + 1);
    if (Math.abs(difference) > uncertainty) return Math.sign(difference);
    return exactComparison(n, p, k, area);
  }
  if (byTrials) {
    const reached = n => compare(n, nOrK) <= 0;
    if (!reached(10000)) throw new RangeError('No trial count through 10000 reaches this cumulative probability.');
    return firstInteger(10000, reached);
  }
  const model = binomialDistribution(nOrK, probabilityValue);
  return firstInteger(nOrK, k => compare(nOrK, k, model) >= 0);
}

export function sampleBinomial(n, input) {
  const cumulative = binomialDistribution(n, input).values(true);
  return () => {
    const u = Math.random();
    return firstInteger(n, k => cumulative[k] > u);
  };
}
