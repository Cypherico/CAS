const lanczos = [676.5203681218851, -1259.1392167224028, 771.3234287776531, -176.6150291621406,
  12.507343278686905, -0.13857109526572012, 9.984369578019572e-6, 1.5056327351493116e-7];
const floor = 1e-300;
const nonzero = value => Math.abs(value) < floor ? (value < 0 ? -floor : floor) : value;
const probability = value => Math.max(0, Math.min(1, value));

export function logGamma(z) {
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  const x = z - 1;
  const sum = lanczos.reduce((total, coefficient, i) => total + coefficient / (x + i + 1), 0.9999999999998099);
  const t = x + 7.5;
  return 0.9189385332046727 + (x + 0.5) * Math.log(t) - t + Math.log(sum);
}

function betaFraction(a, b, x) {
  let c = 1, d = 1 / nonzero(1 - (a + b) * x / (a + 1)), value = d;
  for (let m = 1; m <= 512; m++) {
    const k = a + 2 * m;
    let coefficient = m * (b - m) * x / ((k - 1) * k);
    d = 1 / nonzero(1 + coefficient * d);
    c = nonzero(1 + coefficient / c);
    value *= d * c;
    coefficient = -(a + m) * (a + b + m) * x / (k * (k + 1));
    d = 1 / nonzero(1 + coefficient * d);
    c = nonzero(1 + coefficient / c);
    const ratio = d * c;
    value *= ratio;
    if (Math.abs(ratio - 1) < 4e-15) return value;
  }
  throw new RangeError('The beta calculation did not converge.');
}

// Pass x and its complement separately so extreme tails retain their precision.
export function betaTails(a, b, x, y = 1 - x) {
  if (x === 0) return [0, 1];
  if (y === 0) return [1, 0];
  const logX = x < 0.5 ? Math.log(x) : Math.log1p(-y);
  const logY = y < 0.5 ? Math.log(y) : Math.log1p(-x);
  const factor = logGamma(a + b) - logGamma(a) - logGamma(b) + a * logX + b * logY;
  if (x <= (a + 1) / (a + b + 2)) {
    const left = probability(Math.exp(factor + Math.log(betaFraction(a, b, x) / a)));
    return [left, 1 - left];
  }
  const right = probability(Math.exp(factor + Math.log(betaFraction(b, a, y) / b)));
  return [1 - right, right];
}

export function gammaTails(a, x) {
  if (x <= 0) return [0, 1];
  if (x === Infinity) return [1, 0];
  const scale = -x + a * Math.log(x) - logGamma(a);
  if (x < a + 1) {
    let term = 1 / a, sum = term;
    for (let i = 1; i <= 8192; i++) {
      term *= x / (a + i);
      sum += term;
      if (term <= 4e-15 * sum) {
        const left = probability(Math.exp(scale + Math.log(sum)));
        return [left, 1 - left];
      }
    }
  } else {
    let b = x + 1 - a, c = 1 / floor, d = 1 / b, value = d;
    for (let i = 1; i <= 8192; i++) {
      const coef = i * (a - i);
      b += 2;
      d = 1 / nonzero(b + coef * d);
      c = nonzero(b + coef / c);
      const ratio = d * c;
      value *= ratio;
      if (Math.abs(ratio - 1) <= 4e-15) {
        const right = probability(Math.exp(scale + Math.log(value)));
        return [1 - right, right];
      }
    }
  }
  throw new RangeError('The gamma calculation did not converge.');
}

export function intervalMass(lower, upper, tails) {
  if (!(upper >= lower)) throw new RangeError('The upper bound must be at least the lower bound.');
  if (lower === upper) return 0;
  const [left, afterLower] = tails(lower), [beforeUpper, right] = tails(upper);
  return probability(left < right ? beforeUpper - left : afterLower - right);
}

// A short interval can be smaller than one ULP of either cumulative probability.
// Use a three-point Gauss rule when the density changes little over the interval.
export function shortIntervalMass(lower, upper, density, width = upper - lower) {
  if (!(width > 0 && width * Math.max(1, Math.abs(lower), Math.abs(upper)) <= 1e-3)) return null;
  const center = lower / 2 + upper / 2;
  const offset = width * Math.sqrt(3 / 5) / 2;
  return width * ((5 / 18) * (density(center - offset) + density(center + offset)) + (4 / 9) * density(center));
}

export function positiveQuantile(target, exceeds, start = 1) {
  let low = 0, high = start;
  while (!exceeds(high, target)) {
    low = high;
    high *= 2;
    if (!Number.isFinite(high)) throw new RangeError('Quantile is outside the finite range.');
  }
  // A geometric midpoint brackets both subnormal and ordinary quantiles.
  if (low === 0) low = Number.MIN_VALUE;
  for (let i = 0; i < 120; i++) {
    const middle = high / low > 2 ? Math.sqrt(high) * Math.sqrt(low) : low + (high - low) / 2;
    if (middle <= low || middle >= high) break;
    if (exceeds(middle, target)) high = middle;
    else low = middle;
  }
  return high;
}

// Keep both tails of a probability independently, including for exact inputs
// such as 1-10^-20 that round to one when converted directly to binary64.
export function probabilityParts(value) {
  let numerator, denominator;
  if (value.type === 'exact') {
    numerator = BigInt(value.n);
    denominator = BigInt(value.d);
  } else if (value.type === 'approximate' && value.value >= 0 && value.value <= 1) {
    const [mantissa, exponent = '0'] = String(value.value).split('e');
    const fractionLength = (mantissa.split('.')[1] ?? '').length - Number(exponent);
    numerator = BigInt(mantissa.replace('.', '')) * 10n ** BigInt(Math.max(0, -fractionLength));
    denominator = 10n ** BigInt(Math.max(0, fractionLength));
  } else throw new RangeError('Use a probability between 0 and 1.');
  if (numerator < 0n || numerator > denominator) throw new RangeError('Use a probability between 0 and 1.');
  // Denominators reconstructed from subnormal decimal inputs can exceed 1e308.
  const ratio = part => Number.isFinite(Number(denominator)) ? Number(part) / Number(denominator) :
    Number((part * 10n ** 324n / denominator).toString() + 'e-324');
  return { numerator, denominator, lower: ratio(numerator), upper: ratio(denominator - numerator) };
}
