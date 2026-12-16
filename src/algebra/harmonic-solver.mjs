import { approximate, exact, gcd, real } from '../core/numbers.mjs';
import { combine, constant, operation, symbol, truth, zero } from '../core/values.mjs';
import { matchLinear } from '../calculus/calculus.mjs';
import { angleScale } from '../calculus/numeric-functions.mjs';
import { polynomialCommand } from './polynomial.mjs';

const z = exact(0n), one = exact(1n), negative = exact(-1n);
const maxHarmonic = 8n;

// sin(u)=sin(v) iff u−v is a full turn or u+v is a half turn
// plus a full turn. Cosine uses full turns in both branches.
function solveMatchingWaves(equation, variable, settings, parameter, piMultiple) {
  const { left, right } = equation;
  if (left.type !== 'function' || right.type !== 'function' || left.name !== right.name ||
      !['sin', 'cos'].includes(left.name) || left.radians || right.radians) return null;
  const u = matchLinear(left.args[0], variable.name), v = matchLinear(right.args[0], variable.name);
  if (!u || !v || u.a.type !== 'exact' || v.a.type !== 'exact') return null;
  const halfTurn = settings.angle === 'degree' ? exact(180n) : settings.angle === 'gradian' ? exact(200n) : constant('pi');
  const angleUnits = value => halfTurn.type === 'exact' ? value.type === 'exact' ? value : null : piMultiple(value);
  const period = combine('*', exact(2n), halfTurn);
  const family = (slope, offset) => {
    if (zero(slope)) {
      const units = angleUnits(offset);
      if (!units) return null;
      const turns = combine('/', units, halfTurn.type === 'exact' ? period : exact(2n));
      return truth(turns.type === 'exact' && turns.d === '1');
    }
    const intercept = combine('/', offset, slope);
    const step = combine('/', period, slope.n.startsWith('-') ? combine('*', negative, slope) : slope);
    return operation('=', variable, combine('+', intercept, combine('*', step, parameter)));
  };
  const difference = family(combine('-', u.a, v.a), combine('-', v.b, u.b));
  const mirror = family(combine('+', u.a, v.a), combine('-', left.name === 'sin' ? halfTurn : z, combine('+', u.b, v.b)));
  if (difference?.type === 'boolean' && difference.value || mirror?.type === 'boolean' && mirror.value) return truth(true);
  if (!difference || !mirror) return null;
  if (difference.type === 'boolean') return mirror;
  if (mirror.type === 'boolean') return difference;
  return operation('or', difference, mirror);
}

export function solveHarmonics(equation, variable, settings, parameter, piMultiple) {
  if (equation.op !== '=') return null;
  const matching = solveMatchingWaves(equation, variable, settings, parameter, piMultiple);
  if (matching) return matching;
  const terms = [];
  let offset = z;
  // Split constant multipliers on either side of a wave, including the
  // common angle conversion factor introduced by differentiation in DEG.
  function collect(value, scale) {
    if (value.op === '+' || value.op === '-') {
      return collect(value.left, scale) &&
        collect(value.right, value.op === '-' ? combine('*', negative, scale) : scale);
    }
    if (value.op === '*') {
      if (value.left.type === 'exact' || piMultiple(value.left)) {
        return collect(value.right, combine('*', scale, value.left));
      }
      if (value.right.type === 'exact' || piMultiple(value.right)) {
        return collect(value.left, combine('*', scale, value.right));
      }
    }
    if (value.op === '/' && value.right.type === 'exact' && !zero(value.right)) {
      return collect(value.left, combine('/', scale, value.right));
    }
    if (value.type === 'exact' || piMultiple(value)) {
      offset = combine('+', offset, combine('*', scale, value));
      return true;
    }
    if (value.type !== 'function' || !['sin', 'cos'].includes(value.name) || value.radians) return false;
    const frequency = linearFrequency(value.args[0], variable);
    if (!frequency || zero(frequency)) return false;
    if (!zero(scale)) terms.push({ name: value.name, frequency, scale });
    return true;
  }
  if (!collect(equation.left, one) || !collect(equation.right, negative) || terms.length < 2) return null;

  const coefficients = [...terms.map(term => term.scale), offset];
  const weights = coefficients.every(value => value.type === 'exact') ? coefficients
    : coefficients.map(value => zero(value) ? z : piMultiple(value));
  if (weights.some(value => !value)) return null;

  const denominator = terms.reduce((lcm, { frequency }) => {
    const d = BigInt(frequency.d);
    return lcm / gcd(lcm, d) * d;
  }, 1n);
  const frequencies = terms.map(({ frequency }) => BigInt(frequency.n) * (denominator / BigInt(frequency.d)));
  const fundamental = frequencies.reduce(gcd, 0n);
  const harmonics = frequencies.map(frequency => frequency / fundamental);
  const order = harmonics.reduce((max, k) => max > abs(k) ? max : abs(k), 0n);
  if (order > maxHarmonic) return null;

  // With t=tan(θ/2), exp(iθ)=(1+it)²/(1+t²).
  // Use the real/imaginary coefficients of (1+it)^(2k), then bring
  // each harmonic to the shared, strictly positive denominator.
  const polynomial = Array(2 * Number(order) + 1).fill(z);
  function addHarmonic(k, sine, scale) {
    for (let i = sine ? 1 : 0; i <= 2 * k; i += 2) {
      const sign = i % 4 < 2 ? one : negative;
      const coefficient = combine('*', scale, combine('*', sign, exact(binomial(2 * k, i))));
      for (let j = 0; j <= Number(order) - k; j++) {
        const index = i + 2 * j;
        polynomial[index] = combine('+', polynomial[index],
          combine('*', coefficient, exact(binomial(Number(order) - k, j))));
      }
    }
  }
  addHarmonic(0, false, weights.at(-1));
  terms.forEach(({ name }, i) => {
    const k = harmonics[i], sine = name === 'sin';
    addHarmonic(Number(abs(k)), sine, sine && k < 0n ? combine('*', negative, weights[i]) : weights[i]);
  });
  if (polynomial.every(zero)) return truth(true);

  const turn = settings.angle === 'degree' ? exact(360n) : settings.angle === 'gradian' ? exact(400n)
    : combine('*', exact(2n), constant('pi'));
  const frequency = exact(fundamental, denominator);
  const offsetByPeriod = combine('*', combine('/', turn, frequency), parameter);
  const atPhase = phase => operation('=', variable, combine('+', combine('/', phase, frequency), offsetByPeriod));

  // The half-angle chart omits θ=π. The leading coefficient of the
  // common numerator equals the residual there, up to a positive factor.
  const atHalfTurn = zero(polynomial.at(-1));
  const t = symbol('halfangle');
  const roots = polynomialCommand('polyroots', { type: 'list', items: [...polynomial].reverse() }, t, [], settings);
  const families = roots.items.map(root => {
    if (zero(root)) return atPhase(z);
    if (root.type === 'approximate') {
      const radians = 2 * Math.atan(real(root));
      const phase = (radians < 0 ? radians + 2 * Math.PI : radians) / angleScale(settings.angle);
      return atPhase(approximate(phase));
    }
    const inverse = { type: 'function', name: 'arctan', args: [root] };
    return atPhase(combine('*', exact(2n), inverse));
  });
  if (roots.items.every(root => root.type === 'approximate')) {
    families.sort((left, right) => real(left.right.left) - real(right.right.left));
  }
  if (atHalfTurn) families.push(atPhase(combine('/', turn, exact(2n))));
  return families.reduce((left, right) => left ? operation('or', left, right) : right, null) ?? truth(false);
}

// Collect an affine trend and a bound on the summed wave amplitudes.
export function waveRootInterval(equation, variable, scalar) {
  let slope = 0, offset = 0, amplitude = 0;
  function collect(value, weight) {
    if (value.op === '+' || value.op === '-') {
      return collect(value.left, weight) && collect(value.right, value.op === '-' ? -weight : weight);
    }
    if (value.op === '*') {
      const left = scalar(value.left), right = scalar(value.right);
      if (Number.isFinite(left)) return collect(value.right, weight * left);
      if (Number.isFinite(right)) return collect(value.left, weight * right);
    }
    if (value.op === '/') {
      const divisor = scalar(value.right);
      if (Number.isFinite(divisor) && divisor !== 0) return collect(value.left, weight / divisor);
    }
    if (value.type === 'symbol' && value.name === variable.name) slope += weight;
    else if (value.type === 'function' && ['sin', 'cos'].includes(value.name) && value.args.length === 1) {
      amplitude += Math.abs(weight);
    } else {
      const constantValue = scalar(value);
      if (!Number.isFinite(constantValue)) return false;
      offset += weight * constantValue;
    }
    return true;
  }
  if (equation.op !== '=' || !collect(equation.left, 1) || !collect(equation.right, -1) ||
      !slope || !amplitude || ![slope, offset, amplitude].every(Number.isFinite)) return null;
  const center = -offset / slope;
  const radius = amplitude / Math.abs(slope);
  const margin = 16 * Number.EPSILON * Math.max(Math.abs(center), radius);
  const lower = center - radius - margin, upper = center + radius + margin;
  return Number.isFinite(lower) && Number.isFinite(upper) && lower < upper ? [lower, upper] : null;
}

function linearFrequency(value, variable) {
  if (value.type === 'symbol' && value.name === variable.name) return one;
  if (value.op === '*' && (value.left.type === 'exact' || value.right.type === 'exact')) {
    const [scale, term] = value.left.type === 'exact' ? [value.left, value.right] : [value.right, value.left];
    const frequency = linearFrequency(term, variable);
    return frequency && combine('*', scale, frequency);
  }
  if (value.op === '/' && value.right.type === 'exact' && !zero(value.right)) {
    const frequency = linearFrequency(value.left, variable);
    return frequency && combine('/', frequency, value.right);
  }
  return null;
}

const abs = n => n < 0n ? -n : n;

function binomial(n, k) {
  let value = 1n;
  for (let i = 1; i <= k; i++) value = value * BigInt(n - i + 1) / BigInt(i);
  return value;
}
