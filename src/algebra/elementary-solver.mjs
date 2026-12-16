import { exact, numeric, real } from '../core/numbers.mjs';
import { approximateValue, collectExactSum, combine, constant, operation, squareRoot, truth, zero } from '../core/values.mjs';
import { trig as evaluateTrig, trigNames } from '../calculus/numeric-functions.mjs';

const one = exact(1n), minusOne = exact(-1n);
const negate = value => combine('*', minusOne, value);
const approximateScalar = (value, angle) => approximateValue(value, (name, args, radians) => {
  if (angle && trigNames.has(name) && numeric(args[0])) return evaluateTrig(name, args[0], radians ? 'radian' : angle);
  return name === 'sqrt' ? squareRoot(args[0]) : { type: 'function', name, args };
});

function specialInverseAngle(name, target, magnitude, halfTurn) {
  let coefficient = one, radical = target;
  if (target.op === '*') [coefficient, radical] = [target.left, target.right];
  if (target.op === '/' && target.right.type === 'exact' && !zero(target.right)) {
    [coefficient, radical] = [combine('/', one, target.right), target.left];
  }
  if (coefficient.type !== 'exact') return null;
  const isExactRadical = value => value.type === 'function' && value.name === 'sqrt' && value.args[0].type === 'exact';
  const square = value => combine('^', value, exact(2n));
  let squared;
  if (isExactRadical(radical)) {
    squared = combine('*', square(coefficient), radical.args[0]);
  } else if (radical.op === '/' && radical.left.type === 'exact' && isExactRadical(radical.right)) {
    squared = combine('/', square(combine('*', coefficient, radical.left)), radical.right.args[0]);
  } else return null;
  const key = squared.n + '/' + squared.d;
  const angles = name === 'tan' ? { '1/3': 30, '1/1': 45, '3/1': 60 }
    : name === 'sin' ? { '1/4': 30, '1/2': 45, '3/4': 60 }
      : { '1/4': 60, '1/2': 45, '3/4': 30 };
  if (!Object.hasOwn(angles, key)) return null;
  const angle = magnitude >= 0 ? angles[key] : name === 'cos' ? 180 - angles[key] : -angles[key];
  return combine('*', exact(BigInt(angle), 180n), halfTurn);
}
const disjoin = (left, right) => {
  const branches = value => value.type === 'operation' && value.op === 'or'
    ? [...branches(value.left), ...branches(value.right)] : [value];
  const all = [...branches(left), ...branches(right)];
  if (all.some(value => value.type === 'boolean' && value.value)) return truth(true);
  const real = all.filter(value => !(value.type === 'boolean' && !value.value));
  if (!real.length) return truth(false);
  return real.reduce((a, b) => operation('or', a, b));
};
function contains(value, variable) {
  if (value.type === 'symbol') return value.name === variable.name;
  if (value.type === 'operation') return contains(value.left, variable) || contains(value.right, variable);
  if (value.type === 'function') return value.args.some(arg => contains(arg, variable));
  return false;
}

function logarithm(target, base) {
  if (target.type === 'exact' && (base.type === 'exact' || base.name === 'e')) {
    if (target.n === target.d) return exact(0n);
    if (base.type === 'exact') {
      const growth = real(base) > 1;
      const inverse = (real(target) > 1) !== growth;
      const ratio = inverse ? combine('/', one, base) : base;
      let power = one;
      for (let exponent = 1n; exponent <= 64n; exponent++) {
        try { power = combine('*', power, ratio); } catch (error) {
          if (!(error instanceof RangeError)) throw error;
          break;
        }
        if (power.n === target.n && power.d === target.d) return exact(inverse ? -exponent : exponent);
        if ((real(power) > real(target)) === (real(target) > 1)) break;
      }
    }
  }
  return base.name === 'e'
    ? { type: 'function', name: 'ln', args: [target] }
    : { type: 'function', name: 'log', args: [target, base] };
}

function realParameter(value) {
  if (numeric(value) || value.type === 'symbol') return true;
  if (value.type === 'constant') return ['e', 'pi'].includes(value.name);
  if (value.type === 'function') return value.args.every(realParameter);
  return value.type === 'operation' && ['+', '-', '*', '/', '^'].includes(value.op) &&
    realParameter(value.left) && realParameter(value.right);
}

function nonnegativeRadicand(target) {
  const zeroValue = exact(0n);
  const positiveBase = value => value?.op === '^' && (value.left.name === 'e' && value.left.type === 'constant' ||
    numeric(value.left) && real(value.left) > 0);
  if (positiveBase(target)) return truth(true);
  if (target.op === '-' && numeric(target.left) && positiveBase(target.right)) {
    const { left: base, right: exponent } = target.right;
    if (real(target.left) <= 0) return truth(false);
    if (!oneBase(base)) return operation(numeric(base) && real(base) < 1 ? '≥' : '≤', exponent, logarithm(target.left, base));
  }
  return combine('≥', target, zeroValue);
}

const oneBase = value => numeric(value) && real(value) === 1;

export function reduceTrigZero(equation, variable) {
  if (equation.op !== '=') return equation;
  let argument;
  const coefficients = { sin: exact(0n), cos: exact(0n) };
  function collect(value, scale) {
    if (zero(value)) return true;
    if (value.op === '+' || value.op === '-') {
      return collect(value.left, scale) && collect(value.right, value.op === '-' ? negate(scale) : scale);
    }
    if (value.op === '*') {
      if (!contains(value.left, variable)) return collect(value.right, combine('*', scale, value.left));
      if (!contains(value.right, variable)) return collect(value.left, combine('*', scale, value.right));
    }
    if (value.op === '/' && numeric(value.right) && !zero(value.right)) return collect(value.left, combine('/', scale, value.right));
    if (value.type !== 'function' || !Object.hasOwn(coefficients, value.name) || value.args.length !== 1) return false;
    if (argument && JSON.stringify(argument) !== JSON.stringify(value.args[0])) return false;
    argument = value.args[0];
    coefficients[value.name] = combine('+', coefficients[value.name], scale);
    return true;
  }
  if (!collect(equation.left, one) || !collect(equation.right, minusOne) ||
      zero(coefficients.cos)) return equation;
  const sineScale = approximateScalar(coefficients.sin);
  if (!numeric(sineScale) || zero(sineScale)) return equation;
  // At a zero of this combination cos(argument) cannot be zero.
  return operation('=', { type: 'function', name: 'tan', args: [argument] },
    combine('/', negate(coefficients.cos), coefficients.sin));
}

export function removeNonzeroFactors(equation) {
  if (equation.op !== '=') return equation;
  const residual = combine('-', equation.left, equation.right);
  const firstTerm = value => ['+', '-'].includes(value.op) ? firstTerm(value.left) : value;
  const factors = value => value.op === '*' ? [...factors(value.left), ...factors(value.right)] : [value];
  function strip(value, key) {
    if (JSON.stringify(value) === key) return one;
    if (value.op === '*') {
      const left = strip(value.left, key);
      if (left) return combine('*', left, value.right);
      const right = strip(value.right, key);
      return right ? combine('*', value.left, right) : null;
    }
    if (value.op === '+' || value.op === '-') {
      const left = strip(value.left, key), right = strip(value.right, key);
      return left && right ? combine(value.op, left, right) : null;
    }
    return null;
  }
  let result = collectExactSum(residual);
  for (const factor of factors(firstTerm(result))) {
    if (factor.op !== '^' || !(factor.left.name === 'e' && factor.left.type === 'constant' ||
        numeric(factor.left) && real(factor.left) > 0)) continue;
    result = strip(result, JSON.stringify(factor)) ?? result;
  }
  return result === residual ? equation : operation('=', result, exact(0n));
}

// Isolate supported operations and retain the conditions for real branches.
export function isolateElementary(equation, variable, settings, integerParameter, onInversion = () => {}) {
  if (equation.type !== 'operation' || equation.op !== '=') return null;
  const angleMode = settings.angle ?? 'radian';
  function isolate(value, target, transformed = false) {
    if (value.type === 'symbol' && value.name === variable.name) {
      const exactSymbolicTarget = target.type === 'symbol' ||
        (target.type === 'constant' && ['pi', 'e'].includes(target.name)) ||
        (target.type === 'operation' && ['+', '-', '*', '/', '^'].includes(target.op));
      return transformed || exactSymbolicTarget ? operation('=', variable, target) : null;
    }
    if (value.op === '^' && value.right.type === 'exact' && value.right.d !== '1' &&
        contains(value.left, variable) && realParameter(target)) {
      onInversion(value);
      const p = BigInt(value.right.n), q = BigInt(value.right.d);
      if (p < -64n || p > 64n || q > 64n) return null;
      const evenNumerator = p % 2n === 0n;
      const nonnegativeBase = q % 2n === 0n;
      const nonnegativeTarget = evenNumerator || nonnegativeBase;
      const domain = combine(nonnegativeTarget ? (p < 0n ? '>' : '≥') : '≠', target, exact(0n));
      if ((nonnegativeTarget || p < 0n) && domain.type === 'boolean' && !domain.value) return domain;
      let inverse = combine('^', target, exact(q, p));
      if ((p === 2n || p === -2n) && inverse.op === '^') {
        try { inverse = squareRoot(combine('^', target, exact(p > 0n ? q : -q))); }
        catch (error) { if (!(error instanceof RangeError)) throw error; }
      }
      const positive = isolate(value.left, inverse, true);
      if (!positive) return null;
      const twoBranches = evenNumerator && !zero(inverse);
      const negative = twoBranches ? isolate(value.left, negate(inverse), true) : null;
      if (twoBranches && !negative) return null;
      const roots = negative ? disjoin(negative, positive) : positive;
      return (nonnegativeTarget || p < 0n) && domain.type !== 'boolean' ? operation('and', domain, roots) : roots;
    }
    if (value.type === 'operation' && value.op === '^' && contains(value.left, variable) &&
        !contains(value.right, variable) && numeric(value.right) &&
        Number.isInteger(real(value.right)) && real(value.right) >= 2 && real(value.right) <= 8) {
      const exponent = real(value.right);
      const evaluated = approximateScalar(target);
      if (!numeric(evaluated)) {
        if (!realParameter(target)) return null;
        const even = exponent % 2 === 0;
        const domain = even ? nonnegativeRadicand(target) : truth(true);
        if (domain.type === 'boolean' && !domain.value) return domain;
        const root = exponent === 2 ? squareRoot(target)
          : { type: 'function', name: 'root', args: [target, exact(BigInt(exponent))] };
        const positive = isolate(value.left, root, true);
        if (!positive || !even) return positive;
        const negative = isolate(value.left, negate(root), true);
        if (!negative) return null;
        const branches = disjoin(negative, positive);
        return domain.type === 'boolean' ? branches : operation('and', domain, branches);
      }
      const y = real(evaluated);
      if (y < 0) {
        if (exponent % 2 === 0) return truth(false);
        const root = combine('*', minusOne, combine('^', negate(target), exact(1n, BigInt(exponent))));
        return isolate(value.left, root, true);
      }
      const root = exponent === 2 ? squareRoot(target) : combine('^', target, exact(1n, BigInt(exponent)));
      const positive = isolate(value.left, root, true);
      if (exponent % 2 === 1 || zero(root)) return positive;
      const negative = isolate(value.left, negate(root), true);
      return positive && negative ? disjoin(negative, positive) : null;
    }
    if (value.type === 'function' && value.args.length >= 1) {
      const trig = ['sin', 'cos', 'tan'].includes(value.name);
      const evaluated = trig ? approximateScalar(target, angleMode) : target;
      const symbolicTangent = value.name === 'tan' && !numeric(evaluated) && !contains(target, variable);
      const arg = value.args[0];
      if (!contains(arg, variable)) return null;
      onInversion(value);
      if (value.name === 'ln' || value.name === 'log') {
        if (!realParameter(target)) return null;
        const base = value.name === 'ln' ? constant('e') : value.args[1] ?? exact(10n);
        if (base.name !== 'e' && (!numeric(base) || real(base) <= 0 || oneBase(base))) return null;
        const sameLog = target.type === 'function' && (base.name === 'e' && target.name === 'ln' ||
          target.name === 'log' && JSON.stringify(target.args[1] ?? exact(10n)) === JSON.stringify(base));
        const argument = target.args?.[0];
        const inverse = sameLog && numeric(argument) && real(argument) > 0 ? argument : combine('^', base, target);
        return isolate(arg, inverse, true);
      }
      if (value.name === 'sqrt' && !numeric(evaluated) && realParameter(target)) {
        const solution = isolate(arg, combine('^', target, exact(2n)), true);
        return solution && operation('and', combine('≥', target, exact(0n)), solution);
      }
      if (!numeric(evaluated) && !symbolicTangent) return null;
      if (value.name === 'sqrt') {
        if (real(target) < 0) return truth(false);
        return isolate(arg, combine('^', target, exact(2n)), true);
      }
      if (value.name === 'abs') {
        if (real(target) < 0) return truth(false);
        const positive = isolate(arg, target, true);
        if (zero(target)) return positive;
        const negative = isolate(arg, negate(target), true);
        return positive && negative ? operation('or', negative, positive) : null;
      }
      if (trig) {
        const y = symbolicTangent ? NaN : real(evaluated);
        const boundary = numeric(target) ? target : evaluated;
        const atPositiveEnd = combine('=', boundary, one).value;
        const atNegativeEnd = combine('=', boundary, minusOne).value;
        const endpoint = atPositiveEnd || atNegativeEnd;
        if (value.name !== 'tan' && (combine('>', boundary, one).value || combine('<', boundary, minusOne).value)) return truth(false);
        const halfTurn = settings.angle === 'degree' ? exact(180n) : settings.angle === 'gradian' ? exact(200n) : constant('pi');
        const quarterTurn = settings.angle === 'degree' ? exact(90n) : combine('/', halfTurn, exact(2n));
        const isVariable = node => node.type === 'symbol' && node.name === variable.name;
        let coefficient;
        if (arg.op === '*' && (isVariable(arg.left) || isVariable(arg.right))) {
          const fixed = isVariable(arg.left) ? arg.right : arg.left;
          if (!contains(fixed, variable) && !numeric(approximateScalar(fixed))) coefficient = fixed;
        }
        const compactSine = coefficient && value.name === 'sin' && y === 0;
        const offset = combine('*', value.name === 'tan' || compactSine ? halfTurn : combine('*', exact(2n), halfTurn), integerParameter);
        const isolatePhase = phase => coefficient ? operation('=', variable, combine('/', phase, coefficient))
          : isolate(arg, phase, true);
        let principal = specialInverseAngle(value.name, target, y, halfTurn) ??
          { type: 'function', name: 'arc' + value.name,
            args: [numeric(target) || symbolicTangent || settings.mode === 'exact' ? target : evaluated] };
        if (zero(target)) principal = value.name === 'cos' ? quarterTurn : exact(0n);
        else if (value.name === 'cos' && atPositiveEnd) principal = exact(0n);
        else if (value.name === 'cos' && atNegativeEnd) principal = halfTurn;
        else if (value.name === 'sin' && endpoint) principal = y > 0 ? quarterTurn : negate(quarterTurn);
        const base = isolatePhase(combine('+', principal, offset));
        if (!base) return null;
        let solutions = base;
        if (value.name !== 'tan' && !endpoint && !compactSine) {
          const mirror = value.name === 'sin' ? combine('-', halfTurn, principal) : negate(principal);
          const other = isolatePhase(combine('+', mirror, offset));
          if (!other) return null;
          solutions = operation('or', base, other);
        }
        if (!coefficient) return solutions;
        const nonzero = operation('and', combine('≠', coefficient, exact(0n)), solutions);
        const zeroScale = combine('=', coefficient, exact(0n));
        if (symbolicTangent) {
          const zeroTarget = combine('=', target, exact(0n));
          const degenerate = JSON.stringify(zeroTarget) === JSON.stringify(zeroScale)
            ? zeroScale : operation('and', zeroScale, zeroTarget);
          return operation('or', nonzero, degenerate);
        }
        const zeroIsSolution = value.name === 'cos' ? atPositiveEnd : zero(target);
        return zeroIsSolution ? operation('or', nonzero, zeroScale) : nonzero;
      }
    }
    if (value.type !== 'operation') return null;
    const { op, left, right } = value;
    const leftHas = contains(left, variable), rightHas = contains(right, variable);
    if (leftHas === rightHas) return null;
    if (op === '^' && rightHas && (left.name === 'e' || numeric(left)) && realParameter(target)) {
      if (numeric(left) && (real(left) <= 0 || real(left) === 1)) return null;
      const positive = combine('>', target, exact(0n));
      if (positive.type === 'boolean' && !positive.value) return positive;
      const solution = isolate(right, logarithm(target, left), true);
      if (!solution || positive.type === 'boolean') return solution;
      return operation('and', positive, solution);
    }
    const fixed = leftHas ? right : left;
    const variableSide = leftHas ? left : right;
    if (op === '+') return isolate(variableSide, combine('-', target, fixed), transformed);
    if (op === '-') return isolate(variableSide, leftHas ? combine('+', target, fixed) : combine('-', fixed, target), transformed);
    if (op !== '*' && !(op === '/' && leftHas)) return null;
    const magnitude = approximateScalar(fixed, angleMode);
    if (!numeric(magnitude) || zero(magnitude)) return null;
    return isolate(variableSide, op === '*' ? combine('/', target, fixed) : combine('*', target, fixed), transformed);
  }
  if (contains(equation.left, variable) && !contains(equation.right, variable)) return isolate(equation.left, equation.right);
  if (contains(equation.right, variable) && !contains(equation.left, variable)) return isolate(equation.right, equation.left);
  return null;
}
