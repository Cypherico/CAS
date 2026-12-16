import { approximate, exact, integer, numeric, real } from '../core/numbers.mjs';
import { angleScale } from './numeric-functions.mjs';
import { decidesBoolean, collectExactSum, combine, constant, infinitySign, isInfinity, list, one, operation, squareRoot, symbol, truth, undefValue, zero } from '../core/values.mjs';
import { matrix } from '../core/collections.mjs';
import { rationalLimitAtInfinity, rationalSideSign } from '../algebra/polynomial.mjs';
import { numericalSolve } from '../algebra/numerical-solver.mjs';

const zeroVal = exact(0n), oneVal = exact(1n), twoVal = exact(2n), minusOne = exact(-1n);
const neg = v => combine('*', minusOne, v);

export function containsSymbol(value, varName) {
  if (!value) return false;
  if (value.type === 'symbol') return value.name === varName;
  if (value.type === 'operation') return containsSymbol(value.left, varName) || containsSymbol(value.right, varName);
  if (value.type === 'function') return value.args.some(arg => containsSymbol(arg, varName));
  if (value.type === 'list') return value.items.some(item => containsSymbol(item, varName));
  if (value.type === 'matrix') return value.rows.some(row => row.some(cell => containsSymbol(cell, varName)));
  return false;
}

export function substituteValue(expr, varName, replacement) {
  if (!expr) return expr;
  if (expr.type === 'symbol') return expr.name === varName ? replacement : expr;
  if (expr.type === 'operation') {
    if (expr.op === '|') {
      const condition = substituteValue(expr.right, varName, replacement);
      if (condition.type === 'boolean' && !condition.value) return undefValue();
      return combine('|', substituteValue(expr.left, varName, replacement), condition);
    }
    const left = expr.left === undefined ? undefined : substituteValue(expr.left, varName, replacement);
    if (decidesBoolean(expr.op, left)) return left;
    const right = substituteValue(expr.right, varName, replacement);
    if (expr.op === 'not') return operation('not', undefined, right);
    if (expr.op === 'and' || expr.op === 'or') {
      if (left.type === 'boolean') return expr.op === 'and' ? (left.value ? right : left) : (left.value ? left : right);
      if (right.type === 'boolean') return expr.op === 'and' ? (right.value ? left : right) : (right.value ? right : left);
      return operation(expr.op, left, right);
    }
    return combine(expr.op, left, right);
  }
  if (expr.type === 'function') {
    const substitute = argument => substituteValue(argument, varName, replacement);
    if (expr.name === 'piecewise') {
      for (let i = 0; i < expr.args.length; i += 2) {
        if (!expr.args[i + 1]) return substitute(expr.args[i]);
        const condition = substitute(expr.args[i + 1]);
        if (condition.type !== 'boolean') return { ...expr, args: expr.args.slice(i).map(substitute) };
        if (condition.value) return substitute(expr.args[i]);
      }
      return undefValue();
    }
    return { ...expr, args: expr.args.map(substitute) };
  }
  if (expr.type === 'list') return list(expr.items.map(i => substituteValue(i, varName, replacement)));
  if (expr.type === 'matrix') return matrix(expr.rows.map(r => r.map(c => substituteValue(c, varName, replacement))));
  return expr;
}

export function simplifySymbolic(val) {
  if (!val || val.type !== 'operation') return val;
  const left = val.left === undefined ? undefined : simplifySymbolic(val.left);
  const right = simplifySymbolic(val.right);
  const { op } = val;
  if (op === '+' || op === '-' || op === '*' || op === '/' || op === '^') {
    if (op === '+' && left && right) {
      if (JSON.stringify(left) === JSON.stringify(right)) return combine('*', twoVal, left);
      if (right.type === 'operation' && right.op === '*' && numeric(right.left) && JSON.stringify(left) === JSON.stringify(right.right)) {
        return combine('*', combine('+', oneVal, right.left), left);
      }
      if (left.type === 'operation' && left.op === '*' && numeric(left.left) && JSON.stringify(left.right) === JSON.stringify(right)) {
        return combine('*', combine('+', left.left, oneVal), right);
      }
      if (left.type === 'operation' && left.op === '*' && right.type === 'operation' && right.op === '*' &&
          numeric(left.left) && numeric(right.left) && JSON.stringify(left.right) === JSON.stringify(right.right)) {
        return combine('*', combine('+', left.left, right.left), left.right);
      }
    }
    if (op === '-' && left && right) {
      if (JSON.stringify(left) === JSON.stringify(right)) return zeroVal;
    }
    if (op === '*' && left && right) {
      if (left.type === 'operation' && left.op === '/' && one(left.left)) return combine('/', right, left.right);
      if (right.type === 'operation' && right.op === '/' && one(right.left)) return combine('/', left, right.right);
      if (JSON.stringify(left) === JSON.stringify(right)) return combine('^', left, twoVal);
    }
    if (op === '/' && left && right) {
      if (JSON.stringify(left) === JSON.stringify(right)) return oneVal;
      if (left.type === 'operation' && left.op === '*' && numeric(left.left) && numeric(right)) {
        return combine('*', combine('/', left.left, right), left.right);
      }
    }
    if (op === '^' && left && right) {
      if (left.type === 'operation' && left.op === '^' && numeric(left.right) && numeric(right)) {
        return combine('^', left.left, combine('*', left.right, right));
      }
    }
    return combine(op, left, right);
  }
  return operation(op, left, right);
}

// Compile affine real predicates into tests at a point and infinitesimally
// to either side of it. Branches retain their original first-match ordering.
function piecewisePartition(node, variable) {
  const boundaries = new Map();
  function compile(condition) {
    if (condition.type === 'boolean') return () => condition.value;
    const { op, left, right } = condition;
    if (op === 'and' || op === 'or') {
      const a = compile(left), b = compile(right);
      if (!a || !b) return null;
      return op === 'and' ? (x, side) => a(x, side) && b(x, side) : (x, side) => a(x, side) || b(x, side);
    }
    if (!['=', '≠', '<', '≤', '>', '≥'].includes(op)) return null;
    const line = matchLinear(combine('-', left, right), variable);
    if (!line || !numeric(line.a) || !numeric(line.b)) return null;
    if (zero(line.a)) return () => combine(op, line.b, zeroVal).value;
    const boundary = combine('/', neg(line.b), line.a);
    const key = real(boundary);
    if (!Number.isFinite(key)) return null;
    boundaries.set(key, boundary);
    const sign = Math.sign(real(line.a));
    return (x, side) => {
      const comparison = combine('=', x, boundary).value
        ? side : combine('<', x, boundary).value ? -1 : 1;
      return combine(op, exact(BigInt(sign * comparison)), zeroVal).value;
    };
  }
  const branches = [];
  for (let i = 0; i < node.args.length; i += 2) {
    const predicate = i + 1 < node.args.length ? compile(node.args[i + 1]) : () => true;
    if (!predicate) return null;
    branches.push({ value: node.args[i], predicate });
  }
  return {
    boundaries: [...boundaries.values()].sort((a, b) => real(a) - real(b)),
    at: (x, side) => branches.find(({ predicate }) => predicate(x, side))?.value,
  };
}

function selectPiecewise(node, variable, at, side, limitSettings) {
  if (node.type === 'function' && node.name === 'piecewise') {
    const partition = piecewisePartition(node, variable);
    if (!partition) return null;
    const branch = partition.at(at, side);
    return branch ? selectPiecewise(branch, variable, at, side, limitSettings) : undefValue();
  }
  if (node.type === 'operation') {
    const left = node.left && selectPiecewise(node.left, variable, at, side, limitSettings);
    const right = selectPiecewise(node.right, variable, at, side, limitSettings);
    if (right === null || left === null) return null;
    if (left === node.left && right === node.right) return node;
    if (left?.type === 'undef' || right?.type === 'undef') return undefValue();
    return operation(node.op, left, right);
  }
  if (node.type === 'function') {
    const args = node.args.map(arg => selectPiecewise(arg, variable, at, side, limitSettings));
    if (args.includes(null)) return null;
    if (args.some(arg => arg.type === 'undef')) return undefValue();
    const steps = ['int', 'floor', 'ceiling', 'ipart', 'fpart', 'sign'];
    if (limitSettings && args.length === 1 && containsSymbol(args[0], variable) &&
        (steps.includes(node.name) || node.name === 'sqrt' && limitSettings.complex !== 'rectangular')) {
      let center;
      try { center = substituteValue(args[0], variable, at); }
      catch (error) { if (!(error instanceof RangeError)) throw error; }
      if (node.name === 'sqrt' || node.name === 'sign') {
        if (!numeric(center) && node.name === 'sign') return null;
        if (zero(center)) {
          const sign = rationalSideSign(args[0], symbol(variable), at, side);
          if (sign === null) return null;
          return node.name === 'sign' ? exact(BigInt(sign)) : sign < 0 ? undefValue() : node;
        }
      } else if (!numeric(center)) return null;
      else if (center.type === 'exact' && center.d === '1') {
        const offset = combine('-', args[0], center);
        const sign = rationalSideSign(offset, symbol(variable), at, side);
        if (sign === null) return null;
        const n = BigInt(center.n);
        const shift = (node.name === 'int' || node.name === 'floor') && sign < 0 ? -1n
          : node.name === 'ceiling' && sign > 0 ? 1n
          : ['ipart', 'fpart'].includes(node.name) && n * BigInt(sign) < 0n ? BigInt(sign) : 0n;
        const rounded = exact(n + shift);
        return node.name === 'fpart' ? combine('-', args[0], rounded) : rounded;
      } else if (Number.isInteger(real(center))) return null;
    }
    return args.every((arg, i) => arg === node.args[i]) ? node : { ...node, args };
  }
  return node;
}

export function piecewiseIntervals(node, variable, lower, upper, lo, hi) {
  if (node.type !== 'function' || node.name !== 'piecewise' || !Number.isFinite(lo) || !Number.isFinite(hi)) return null;
  const partition = piecewisePartition(node, variable);
  if (!partition) return null;
  const ascending = lo <= hi;
  const first = ascending ? lower : upper, last = ascending ? upper : lower;
  const start = Math.min(lo, hi), finish = Math.max(lo, hi);
  const points = [first, ...partition.boundaries.filter(point => real(point) > start && real(point) < finish), last];
  const intervals = [];
  for (let i = 0; i + 1 < points.length && start < finish; i++) {
    const a = points[i], b = points[i + 1];
    intervals.push({
      lower: ascending ? a : b,
      upper: ascending ? b : a,
      expression: partition.at(numeric(a) ? a : approximate(start), 1),
    });
  }
  return intervals;
}

function piecewiseDerivative(node, variable, differentiate, resolve) {
  const partition = piecewisePartition(node, variable);
  if (!partition) return null;
  const args = [], x = symbol(variable);
  const branchDerivative = branch => branch ? differentiate(branch) : undefValue();
  const at = (value, point, side = 0) => {
    try {
      const selected = side ? selectPiecewise(value, variable, point, side) : value;
      return selected ? resolve(substituteValue(selected, variable, point)) : undefValue();
    }
    catch (error) { if (error instanceof RangeError) return undefValue(); throw error; }
  };
  const equal = (a, b) => {
    if (numeric(a) && numeric(b)) return combine('=', a, b).value;
    return a.type !== 'undef' && !isInfinity(a) && a.name !== 'd' &&
      !containsSymbol(a, variable) && JSON.stringify(a) === JSON.stringify(b);
  };
  let lower;
  for (const boundary of partition.boundaries) {
    const before = partition.at(boundary, -1), after = partition.at(boundary, 1), point = partition.at(boundary, 0);
    const beforeSlope = branchDerivative(before), afterSlope = branchDerivative(after);
    const high = operation('<', x, boundary);
    args.push(beforeSlope, lower ? operation('and', lower, high) : high);
    const value = point && at(point, boundary);
    const slope = at(beforeSlope, boundary, -1);
    const smooth = before && after && value && equal(value, at(before, boundary, -1)) &&
      equal(value, at(after, boundary, 1)) && equal(slope, at(afterSlope, boundary, 1));
    args.push(smooth ? slope : undefValue(), operation('=', x, boundary));
    lower = operation('>', x, boundary);
  }
  const last = partition.boundaries.at(-1);
  args.push(branchDerivative(partition.at(last ?? zeroVal, 1)));
  return { type: 'function', name: 'piecewise', args };
}

export function diffExpr(expr, varName, order = 1, settings = {}, resolve = value => value) {
  if (expr.type === 'list') return list(expr.items.map(item => diffExpr(item, varName, order, settings, resolve)));
  if (expr.type === 'matrix') return matrix(expr.rows.map(row => row.map(cell => diffExpr(cell, varName, order, settings, resolve))));

  const radScale = angleScale(settings.angle);
  const scaleFactor = settings.angle === 'degree' ? combine('/', constant('pi'), exact(180n))
    : settings.angle === 'gradian' ? combine('/', constant('pi'), exact(200n)) : oneVal;
  const invScaleFactor = settings.angle === 'degree' ? combine('/', exact(180n), constant('pi'))
    : settings.angle === 'gradian' ? combine('/', exact(200n), constant('pi')) : oneVal;

  function d1(node) {
    if (node.type === 'undef') return node;
    if (node.type === 'function' && node.name === 'piecewise') {
      return piecewiseDerivative(node, varName, d1, resolve) ?? { type: 'function', name: 'd', args: [node, symbol(varName)] };
    }
    if (!containsSymbol(node, varName)) return zeroVal;
    if (node.type === 'symbol') return node.name === varName ? oneVal : zeroVal;
    if (node.type === 'operation') {
      const { op, left, right } = node;
      if (op === '+' || op === '-') return simplifySymbolic(combine(op, d1(left), d1(right)));
      if (op === '*') {
        return simplifySymbolic(combine('+', combine('*', d1(left), right), combine('*', left, d1(right))));
      }
      if (op === '/') {
        if (numeric(right) && !zero(right)) return simplifySymbolic(combine('/', d1(left), right));
        const num = combine('-', combine('*', d1(left), right), combine('*', left, d1(right)));
        return simplifySymbolic(combine('/', num, combine('^', right, twoVal)));
      }
      if (op === '^') {
        const hasBase = containsSymbol(left, varName);
        const hasExp = containsSymbol(right, varName);
        if (!hasExp) {
          const factor = combine('*', right, combine('^', left, combine('-', right, oneVal)));
          return simplifySymbolic(combine('*', factor, d1(left)));
        }
        if (!hasBase) {
          const lnBase = (left.type === 'constant' && left.name === 'e') ? oneVal : { type: 'function', name: 'ln', args: [left] };
          return simplifySymbolic(combine('*', combine('*', node, lnBase), d1(right)));
        }
        const term1 = combine('*', d1(right), { type: 'function', name: 'ln', args: [left] });
        const term2 = combine('/', combine('*', right, d1(left)), left);
        return simplifySymbolic(combine('*', node, combine('+', term1, term2)));
      }
      if (['=', '<', '>', '≤', '≥', '≠'].includes(op)) {
        return operation(op, d1(left), d1(right));
      }
      return { type: 'function', name: 'd', args: [node, symbol(varName)] };
    }
    if (node.type === 'function' && node.args.length >= 1) {
      const u = node.args[0];
      const du = d1(u);
      const fn = node.name;
      const fnNode = (name, arg = u) => ({ type: 'function', name, args: [arg], ...(node.radians ? { radians: true } : {}) });
      if (fn === 'log' && containsSymbol(node.args[1], varName)) {
        return d1(operation('/', fnNode('ln'), fnNode('ln', node.args[1])));
      }
      if (zero(du)) return zeroVal;
      let outer;
      switch (fn) {
        case 'sqrt': outer = combine('/', oneVal, combine('*', twoVal, node)); break;
        case 'ln':
          if (u.type === 'function' && u.name === 'abs' && u.args.length === 1) {
            return simplifySymbolic(combine('/', d1(u.args[0]), u.args[0]));
          }
          outer = combine('/', oneVal, u);
          break;
        case 'log': {
          const base = node.args[1] ?? exact(10n);
          outer = combine('/', oneVal, combine('*', u, fnNode('ln', base)));
          break;
        }
        case 'abs': return { type: 'function', name: 'piecewise', args: [
          du, operation('>', u, zeroVal), neg(du), operation('<', u, zeroVal),
          zeroVal, operation('=', du, zeroVal),
        ] };
        case 'sign': return zeroVal;
        case 'sin': outer = combine('*', node.radians ? oneVal : scaleFactor, fnNode('cos')); break;
        case 'cos': outer = combine('*', node.radians ? minusOne : neg(scaleFactor), fnNode('sin')); break;
        case 'tan': outer = combine('*', scaleFactor, combine('/', oneVal, combine('^', fnNode('cos'), twoVal))); break;
        case 'csc': outer = combine('*', neg(scaleFactor), combine('*', fnNode('csc'), fnNode('cot'))); break;
        case 'sec': outer = combine('*', scaleFactor, combine('*', fnNode('sec'), fnNode('tan'))); break;
        case 'cot': outer = combine('*', neg(scaleFactor), combine('/', oneVal, combine('^', fnNode('sin'), twoVal))); break;
        case 'arcsin': outer = combine('*', invScaleFactor, combine('/', oneVal, squareRoot(combine('-', oneVal, combine('^', u, twoVal))))); break;
        case 'arccos': outer = combine('*', neg(invScaleFactor), combine('/', oneVal, squareRoot(combine('-', oneVal, combine('^', u, twoVal))))); break;
        case 'arctan': outer = combine('*', invScaleFactor, combine('/', oneVal, combine('+', oneVal, combine('^', u, twoVal)))); break;
        case 'arccsc': outer = combine('*', neg(invScaleFactor), combine('/', oneVal, combine('*', fnNode('abs'), squareRoot(combine('-', combine('^', u, twoVal), oneVal))))); break;
        case 'arcsec': outer = combine('*', invScaleFactor, combine('/', oneVal, combine('*', fnNode('abs'), squareRoot(combine('-', combine('^', u, twoVal), oneVal))))); break;
        case 'arccot': outer = combine('*', neg(invScaleFactor), combine('/', oneVal, combine('+', oneVal, combine('^', u, twoVal)))); break;
        case 'sinh': outer = fnNode('cosh'); break;
        case 'cosh': outer = fnNode('sinh'); break;
        case 'tanh': outer = combine('/', oneVal, combine('^', fnNode('cosh'), twoVal)); break;
        case 'csch': outer = neg(combine('*', fnNode('csch'), fnNode('coth'))); break;
        case 'sech': outer = neg(combine('*', fnNode('sech'), fnNode('tanh'))); break;
        case 'coth': outer = neg(combine('/', oneVal, combine('^', fnNode('sinh'), twoVal))); break;
        case 'arcsinh': outer = combine('/', oneVal, squareRoot(combine('+', combine('^', u, twoVal), oneVal))); break;
        case 'arccosh': outer = combine('/', oneVal, squareRoot(combine('-', combine('^', u, twoVal), oneVal))); break;
        case 'arctanh': outer = combine('/', oneVal, combine('-', oneVal, combine('^', u, twoVal))); break;
        case 'arccsch': outer = neg(combine('/', oneVal, combine('*', fnNode('abs'), squareRoot(combine('+', oneVal, combine('^', u, twoVal)))))); break;
        case 'arcsech': outer = neg(combine('/', oneVal, combine('*', u, squareRoot(combine('-', oneVal, combine('^', u, twoVal)))))); break;
        case 'arccoth': outer = combine('/', oneVal, combine('-', oneVal, combine('^', u, twoVal))); break;
        default: return { type: 'function', name: 'd', args: [node, symbol(varName)] };
      }
      return simplifySymbolic(combine('*', outer, du));
    }
    return { type: 'function', name: 'd', args: [node, symbol(varName)] };
  }

  let current = expr;
  for (let step = 0; step < order; step++) {
    current = d1(current);
  }
  return current;
}

export function matchLinear(node, varName) {
  // Returns { a, b } for a*x + b where a, b don't depend on varName, or null.
  if (!containsSymbol(node, varName)) return { a: zeroVal, b: node };
  if (node.type === 'symbol' && node.name === varName) return { a: oneVal, b: zeroVal };
  if (node.type === 'operation') {
    const l = matchLinear(node.left, varName);
    const r = matchLinear(node.right, varName);
    if (node.op === '+' && l && r) return { a: combine('+', l.a, r.a), b: combine('+', l.b, r.b) };
    if (node.op === '-' && l && r) return { a: combine('-', l.a, r.a), b: combine('-', l.b, r.b) };
    if (node.op === '*') {
      if (!containsSymbol(node.left, varName) && r) return { a: combine('*', node.left, r.a), b: combine('*', node.left, r.b) };
      if (!containsSymbol(node.right, varName) && l) return { a: combine('*', node.right, l.a), b: combine('*', node.right, l.b) };
    }
    if (node.op === '/' && !containsSymbol(node.right, varName) && l) {
      return { a: combine('/', l.a, node.right), b: combine('/', l.b, node.right) };
    }
  }
  return null;
}

// Integrate a reciprocal affine term when its two endpoint denominators
// share a symbolic factor. Their ratio is constant on either side of the pole.
export function scaledReciprocalIntegral(expr, variable, lower, upper) {
  if (expr.op !== '/' || containsSymbol(expr.left, variable)) return null;
  const line = matchLinear(expr.right, variable);
  if (!line || !numeric(line.a) || zero(line.a)) return null;
  const at = endpoint => collectExactSum(combine('+', combine('*', line.a, endpoint), line.b));
  const split = value => value.op === '*' && numeric(value.left) ? [value.left, value.right] : [oneVal, value];
  const from = at(lower), to = at(upper);
  const [startScale, start] = split(from), [endScale, end] = split(to);
  const concrete = numeric(from) && numeric(to);
  if (!concrete && (numeric(start) || JSON.stringify(start) !== JSON.stringify(end))) return null;
  if (concrete && (zero(from) || zero(to))) {
    if (zero(from) && zero(to)) return undefValue();
    throw new RangeError('Integral has a pole at an endpoint.');
  }
  const ratio = concrete ? combine('/', to, from) : combine('/', endScale, startScale);
  if (real(ratio) <= 0) throw new RangeError('Integral crosses a pole.');
  const reversed = real(ratio) < 1;
  const coefficient = combine('/', reversed ? neg(expr.left) : expr.left, line.a);
  const argument = reversed ? combine('/', oneVal, ratio) : ratio;
  const logarithm = one(argument) ? zeroVal : { type: 'function', name: 'ln', args: [argument] };
  const value = combine('*', coefficient, logarithm);
  return concrete ? value : combine('|', value, combine('≠', start, zeroVal));
}

export function antiderivative(expr, varName, settings = {}) {
  const x = symbol(varName);
  const absX = u => ({ type: 'function', name: 'abs', args: [u] });
  const lnAbs = u => ({ type: 'function', name: 'ln', args: [absX(u)] });
  const radScale = angleScale(settings.angle);

  const factorize = value => value.op === '*'
    ? [...factorize(value.left), ...factorize(value.right)] : [value];
  const circularWave = value => value?.type === 'function' &&
    ['sin', 'cos'].includes(value.name) && value.args.length === 1;
  const otherWave = wave => ({ ...wave, name: wave.name === 'sin' ? 'cos' : 'sin' });
  const angularFrequency = wave => {
    const turn = settings.angle === 'degree' ? 180n : settings.angle === 'gradian' ? 200n : null;
    return turn && !wave.radians ? combine('/', constant('pi'), exact(turn)) : oneVal;
  };

  function trigMonomial(wave, variable, degree, frequency) {
    const sine = wave.name === 'sin';
    const companion = otherWave(wave);
    const firstTerm = combine('/', combine('*', combine('^', variable, exact(BigInt(degree))), companion), frequency);
    if (degree === 0) return sine ? neg(firstTerm) : firstTerm;
    const lowerIntegral = trigMonomial(companion, variable, degree - 1, frequency);
    const correction = combine('*', combine('/', exact(BigInt(degree)), frequency), lowerIntegral);
    return sine ? combine('-', correction, firstTerm) : combine('-', firstTerm, correction);
  }

  function radicalTrigIntegral(wave, weight) {
    const radical = wave.args[0];
    if (radical?.type !== 'function' || radical.name !== 'sqrt' || radical.args.length !== 1) return null;
    const radicand = matchLinear(radical.args[0], varName);
    const linearWeight = matchLinear(weight, varName);
    if (!radicand || !numeric(radicand.a) || zero(radicand.a) || !linearWeight) return null;

    // u = sqrt(a*x+b) gives x = (u²-b)/a and dx = (2*u/a) du.
    const slope = combine('/', linearWeight.a, radicand.a);
    const offset = combine('-', linearWeight.b, combine('*', radicand.b, slope));
    const frequency = angularFrequency(wave);
    const cubic = combine('*', slope, trigMonomial(wave, radical, 3, frequency));
    const linear = combine('*', offset, trigMonomial(wave, radical, 1, frequency));
    return simplifySymbolic(combine('*', combine('/', twoVal, radicand.a), combine('+', cubic, linear)));
  }

  function exponentialTrigProduct(trig, factors) {
    const dependent = factors.filter(value => containsSymbol(value, varName));
    if (dependent.length !== 1) return null;
    const [exponential] = dependent;
    if (exponential.op !== '^') return null;
    const naturalBase = exponential.left.type === 'constant' && exponential.left.name === 'e';
    const positiveBase = numeric(exponential.left) && real(exponential.left) > 0 && !one(exponential.left);
    if (!naturalBase && !positiveBase) return null;

    const growth = matchLinear(exponential.right, varName);
    const phase = matchLinear(trig.args[0], varName);
    if (!growth || !phase || !numeric(growth.a) || !numeric(phase.a) || zero(growth.a) || zero(phase.a)) return null;
    const rate = naturalBase ? growth.a : combine('*', growth.a, { type: 'function', name: 'ln', args: [exponential.left] });
    const frequency = combine('*', phase.a, angularFrequency(trig));
    const companion = otherWave(trig);
    const oscillation = combine(trig.name === 'sin' ? '-' : '+',
      combine('*', rate, trig), combine('*', frequency, companion));
    const normSquared = combine('+', combine('^', rate, twoVal), combine('^', frequency, twoVal));
    const scale = factors.filter(value => !dependent.includes(value))
      .reduce((acc, value) => combine('*', acc, value), oneVal);
    return simplifySymbolic(combine('*', combine('/', scale, normSquared), combine('*', exponential, oscillation)));
  }

  function anti(node) {
    if (!containsSymbol(node, varName)) return combine('*', node, x);
    if (node.type === 'symbol' && node.name === varName) {
      return combine('/', combine('^', x, twoVal), twoVal);
    }
    if (node.type === 'operation') {
      const { op, left, right } = node;
      if (op === '+' || op === '-') {
        const al = anti(left), ar = anti(right);
        return al && ar ? simplifySymbolic(combine(op, al, ar)) : null;
      }
      if (op === '*') {
        if (!containsSymbol(left, varName)) {
          const ar = anti(right);
          return ar ? simplifySymbolic(combine('*', left, ar)) : null;
        }
        if (!containsSymbol(right, varName)) {
          const al = anti(left);
          return al ? simplifySymbolic(combine('*', right, al)) : null;
        }
        const productFactors = factorize(node);
        const waveIndex = productFactors.findIndex(factor => circularWave(factor) && containsSymbol(factor, varName));
        if (waveIndex >= 0) {
          const [wave] = productFactors.splice(waveIndex, 1);
          const weight = productFactors.reduce((acc, factor) => combine('*', acc, factor), oneVal);
          const integrated = radicalTrigIntegral(wave, weight) ?? exponentialTrigProduct(wave, productFactors);
          if (integrated) return integrated;
        }
        // Check x^k * x^m -> x^(k+m)
        const extractPow = n => {
          if (n.type === 'symbol' && n.name === varName) return oneVal;
          if (n.type === 'operation' && n.op === '^' && n.left.type === 'symbol' && n.left.name === varName && !containsSymbol(n.right, varName)) return n.right;
          return null;
        };
        const p1 = extractPow(left), p2 = extractPow(right);
        if (p1 && p2) return anti(combine('^', x, combine('+', p1, p2)));
        // Simple x * e^(ax), x * sin(ax), x * cos(ax)
        if (left.type === 'symbol' && left.name === varName) {
          if (right.type === 'operation' && right.op === '^' && right.left.type === 'constant' && right.left.name === 'e') {
            const lin = matchLinear(right.right, varName);
            if (lin && !zero(lin.a)) {
              const factor = combine('/', combine('-', combine('*', lin.a, x), oneVal), combine('^', lin.a, twoVal));
              return simplifySymbolic(combine('*', factor, right));
            }
          }
          if (right.type === 'function' && right.args.length === 1 && settings.angle === 'radian') {
            const lin = matchLinear(right.args[0], varName);
            if (lin && !zero(lin.a)) {
              const u = right.args[0];
              if (right.name === 'sin') {
                const s = { type: 'function', name: 'sin', args: [u] };
                const c = { type: 'function', name: 'cos', args: [u] };
                return simplifySymbolic(combine('/', combine('-', s, combine('*', combine('*', lin.a, x), c)), combine('^', lin.a, twoVal)));
              }
              if (right.name === 'cos') {
                const s = { type: 'function', name: 'sin', args: [u] };
                const c = { type: 'function', name: 'cos', args: [u] };
                return simplifySymbolic(combine('/', combine('+', c, combine('*', combine('*', lin.a, x), s)), combine('^', lin.a, twoVal)));
              }
            }
          }
        }
        // General polynomial product fallback: distribute
        if (left.type === 'operation' && (left.op === '+' || left.op === '-')) {
          return anti(combine(left.op, combine('*', left.left, right), combine('*', left.right, right)));
        }
        if (right.type === 'operation' && (right.op === '+' || right.op === '-')) {
          return anti(combine(right.op, combine('*', left, right.left), combine('*', left, right.right)));
        }
        // Simple substitution f(g(x)) * g'(x)
        const checkSub = (partA, partB) => {
          if (partA.type === 'function' && partA.args.length === 1) {
            const g = partA.args[0];
            const dg = diffExpr(g, varName, 1, settings);
            if (!zero(dg)) {
              const ratio = simplifySymbolic(combine('/', partB, dg));
              if (!containsSymbol(ratio, varName)) {
                const outer = anti({ type: 'function', name: partA.name, args: [x] });
                if (outer) return simplifySymbolic(combine('*', ratio, substituteValue(outer, varName, g)));
              }
            }
          }
          return null;
        };
        return checkSub(left, right) ?? checkSub(right, left);
      }
      if (op === '/') {
        if (!containsSymbol(right, varName)) {
          const al = anti(left);
          return al ? simplifySymbolic(combine('/', al, right)) : null;
        }
        if (!containsSymbol(left, varName)) {
          // c / (a*x + b)
          const lin = matchLinear(right, varName);
          if (lin && !zero(lin.a)) {
            return simplifySymbolic(combine('*', combine('/', left, lin.a), lnAbs(right)));
          }
          // c / (x^2 + k)
          if (right.type === 'operation' && right.op === '+' &&
              right.left.type === 'operation' && right.left.op === '^' && right.left.left.type === 'symbol' &&
              right.left.left.name === varName && numeric(right.left.right) && real(right.left.right) === 2 &&
              !containsSymbol(right.right, varName) && numeric(right.right) && real(right.right) > 0) {
            const a = squareRoot(right.right);
            return simplifySymbolic(combine('*', combine('/', left, a), { type: 'function', name: 'arctan', args: [combine('/', x, a)] }));
          }
          // c / (a*x+b)^n
          if (right.type === 'operation' && right.op === '^' && !containsSymbol(right.right, varName)) {
            return anti(combine('*', left, combine('^', right.left, neg(right.right))));
          }
          // c / sqrt(a^2 - x^2)
          if (right.type === 'function' && right.name === 'sqrt' && right.args[0].type === 'operation' && right.args[0].op === '-' &&
              !containsSymbol(right.args[0].left, varName) && numeric(right.args[0].left) && real(right.args[0].left) > 0 &&
              right.args[0].right.type === 'operation' && right.args[0].right.op === '^' &&
              right.args[0].right.left.type === 'symbol' && right.args[0].right.left.name === varName &&
              numeric(right.args[0].right.right) && real(right.args[0].right.right) === 2) {
            const a = squareRoot(right.args[0].left);
            return simplifySymbolic(combine('*', left, { type: 'function', name: 'arcsin', args: [combine('/', x, a)] }));
          }
        }
        // u'/u -> ln|u|
        const du = diffExpr(right, varName, 1, settings);
        if (!zero(du)) {
          const ratio = simplifySymbolic(combine('/', left, du));
          if (!containsSymbol(ratio, varName)) return simplifySymbolic(combine('*', ratio, lnAbs(right)));
        }
      }
      if (op === '^') {
        if (!containsSymbol(right, varName)) {
          const lin = matchLinear(left, varName);
          if (lin && !zero(lin.a)) {
            if (numeric(right) && real(right) === -1) {
              return simplifySymbolic(combine('/', lnAbs(left), lin.a));
            }
            const nextPow = combine('+', right, oneVal);
            return simplifySymbolic(combine('/', combine('^', left, nextPow), combine('*', lin.a, nextPow)));
          }
          if (numeric(right) && right.type === 'exact' && BigInt(right.d) === 1n && BigInt(right.n) >= 2n && BigInt(right.n) <= 6n) {
            // Small power of sum: expand left^2 etc.
            if (left.type === 'operation' && (left.op === '+' || left.op === '-')) {
              let expanded = oneVal;
              for (let k = 0n; k < BigInt(right.n); k++) expanded = combine('*', expanded, left);
              return anti(expanded);
            }
          }
        }
        if (!containsSymbol(left, varName)) {
          const lin = matchLinear(right, varName);
          if (lin && !zero(lin.a)) {
            const lnB = (left.type === 'constant' && left.name === 'e') ? oneVal : { type: 'function', name: 'ln', args: [left] };
            return simplifySymbolic(combine('/', node, combine('*', lin.a, lnB)));
          }
        }
      }
    }
    if (node.type === 'function' && node.args.length === 1) {
      if (circularWave(node)) {
        const integrated = radicalTrigIntegral(node, oneVal);
        if (integrated) return integrated;
      }
      const arg = node.args[0];
      const lin = matchLinear(arg, varName);
      if (!lin || zero(lin.a)) return null;
      const invA = combine('/', oneVal, lin.a);
      const scaleInv = settings.angle === 'degree' || settings.angle === 'gradian'
        ? combine('/', invA, approximate(radScale)) : invA;
      switch (node.name) {
        case 'sin': return simplifySymbolic(combine('*', neg(scaleInv), { type: 'function', name: 'cos', args: [arg] }));
        case 'cos': return simplifySymbolic(combine('*', scaleInv, { type: 'function', name: 'sin', args: [arg] }));
        case 'tan': return simplifySymbolic(combine('*', neg(scaleInv), lnAbs({ type: 'function', name: 'cos', args: [arg] })));
        case 'cot': return simplifySymbolic(combine('*', scaleInv, lnAbs({ type: 'function', name: 'sin', args: [arg] })));
        case 'sinh': return simplifySymbolic(combine('*', invA, { type: 'function', name: 'cosh', args: [arg] }));
        case 'cosh': return simplifySymbolic(combine('*', invA, { type: 'function', name: 'sinh', args: [arg] }));
        case 'sqrt': {
          const p = combine('^', arg, exact(3n, 2n));
          return simplifySymbolic(combine('*', combine('*', exact(2n, 3n), invA), p));
        }
        case 'ln': {
          return simplifySymbolic(combine('*', invA, combine('-', combine('*', arg, node), arg)));
        }
      }
    }
    return null;
  }

  return anti(expr);
}

// Adaptive Gauss-Kronrod G7-K15 quadrature
const GK_X = [
  0,
  0.2077849550078985, 0.4058451513773972, 0.5860872354676911,
  0.7415311855993944, 0.8648644233597691, 0.9491079123427585, 0.9914553711208126,
];
const GK_W15 = [
  0.2094821410847278,
  0.2044329400752989, 0.1903505780647854, 0.1690047266392679,
  0.1406532597155259, 0.1047900103222502, 0.06309209262997855, 0.02293532201052922,
];
const GK_W7 = [
  0.4179591836734694,
  0, 0.3818300505051189, 0, 0.2797053914892767, 0, 0.1294849661688697, 0,
];

function gk15(fn, a, b) {
  const mid = a / 2 + b / 2, half = b / 2 - a / 2;
  const f0 = fn(mid);
  if (!Number.isFinite(f0)) return null;
  // Accumulate weighted means so a finite integrand near MAX_VALUE cannot
  // overflow just because we add two samples before applying their weights.
  let res7 = GK_W7[0] * (f0 / 2);
  let res15 = GK_W15[0] * (f0 / 2);
  for (let i = 1; i < GK_X.length; i++) {
    const dx = half * GK_X[i];
    const f1 = fn(mid - dx), f2 = fn(mid + dx);
    if (!Number.isFinite(f1) || !Number.isFinite(f2)) return null;
    const mean = f1 / 2 + f2 / 2;
    res15 += GK_W15[i] * mean;
    if (GK_W7[i] !== 0) res7 += GK_W7[i] * mean;
  }
  const result = res15 * half * 2;
  const err = Math.abs((res15 - res7) * half * 2);
  return { result, err };
}

export function numericalSlope(fn, x) {
  const center = fn(x);
  if (!Number.isFinite(center)) throw new RangeError('No finite derivative at this point.');
  let step = Math.max(1e-3, 4096 * Number.EPSILON * Math.abs(x));
  let previous, stable = 0;
  for (let i = 0; i < 26; i++, step /= 4) {
    const positions = [x - 2 * step, x - step, x + step, x + 2 * step];
    const [a, b, d, e] = positions;
    if (!(a < b && b < x && x < d && d < e)) break;
    const [ya, yb, yd, ye] = positions.map(point => fn(point));
    const limits = indices => {
      const [near, far, yNear, yFar] = indices;
      const first = (yNear - center) / (near - x), second = (yFar - center) / (far - x);
      return first + (first - second) * ((near - x) / (far - near));
    };
    const left = limits([b, a, yb, ya]), right = limits([d, e, yd, ye]);
    const roundoff = (32 * Number.EPSILON / step) * Math.max(Math.abs(center), Math.abs(ya), Math.abs(yb), Math.abs(yd), Math.abs(ye));
    if (![left, right].every(Number.isFinite) ||
        Math.abs(left - right) > 1e-6 * Math.max(Math.abs(left), Math.abs(right)) + roundoff) {
      previous = undefined;
      stable = 0;
      continue;
    }
    const near = (yd / 2 - yb / 2) / (d / 2 - b / 2);
    const far = (ye / 2 - ya / 2) / (e / 2 - a / 2);
    const ratio = ((d - b) / (e - a)) ** 2;
    const candidate = near + (near - far) * ratio / (1 - ratio);
    if (!Number.isFinite(candidate)) continue;
    const tolerance = 1e-7 * Math.max(1e-12, Math.abs(candidate), Math.abs(previous ?? 0)) + roundoff;
    stable = previous !== undefined && Math.abs(candidate - previous) <= tolerance ? stable + 1 : 0;
    if (stable >= 2) return candidate;
    previous = candidate;
  }
  throw new RangeError('No finite derivative at this point.');
}


export function numericalIntegrate(fn, lower, upper, tol = 1e-8, maxDepth = 16, smoothEndpoints = true) {
  if (Number.isNaN(lower) || Number.isNaN(upper) || !Number.isFinite(tol) || tol <= 0) {
    throw new RangeError('Use valid integral bounds and a positive tolerance.');
  }
  if (lower === upper) {
    if (!Number.isFinite(lower)) throw new RangeError('Equal infinite integration bounds are undefined.');
    return { value: 0, warning: false };
  }
  if (lower > upper) {
    const rev = numericalIntegrate(fn, upper, lower, tol, maxDepth, smoothEndpoints);
    return { value: -rev.value, warning: rev.warning };
  }
  // An improper integral over the real line requires both tails to converge
  // separately. A symmetric quadrature can silently return a principal value.
  if (!Number.isFinite(lower) && !Number.isFinite(upper)) {
    const left = numericalIntegrate(fn, lower, 0, tol / 2, maxDepth);
    const right = numericalIntegrate(fn, 0, upper, tol / 2, maxDepth);
    const value = left.value + right.value;
    return { value, warning: left.warning || right.warning || !Number.isFinite(value) };
  }
  let integrand = fn, a = lower, b = upper;
  if (!Number.isFinite(lower) || !Number.isFinite(upper)) {
    a = 0;
    b = 1;
    // Gauss–Kronrod nodes lie strictly inside each panel.
    integrand = t => {
      const denom = 1 - t;
      const distance = t / denom;
      return fn(Number.isFinite(lower) ? lower + distance : upper - distance) / (denom * denom);
    };
  }
  let absoluteTolerance = Number.isFinite(lower) && Number.isFinite(upper) ? 1e-12 : null;
  const stack = [[a, b, 0]];
  let total = 0, totalErr = 0, warning = false, steps = 0;
  while (stack.length) {
    const [lo, hi, depth] = stack.pop();
    if (++steps > 512) { warning = true; break; }
    const quad = gk15(integrand, lo, hi);
    if (!quad) {
      if (depth < 14) {
        const mid = 0.5 * (lo + hi);
        stack.push([lo, mid, depth + 1], [mid, hi, depth + 1]);
      } else {
        throw new RangeError('Integrand is undefined or singular on the interval.');
      }
      continue;
    }
    absoluteTolerance ??= Math.abs(quad.result) * tol / 100;
    const target = Math.max(tol * Math.abs(quad.result), absoluteTolerance, Number.MIN_VALUE);
    if (quad.err <= target || depth >= maxDepth || Math.abs(hi - lo) <= 1e-13 * Math.max(1, Math.abs(lo))) {
      total += quad.result;
      totalErr += quad.err;
      if (quad.err > target) warning = true;
    } else {
      const mid = 0.5 * (lo + hi);
      stack.push([lo, mid, depth + 1], [mid, hi, depth + 1]);
    }
  }
  if (!Number.isFinite(total)) throw new RangeError('Integral diverges or exceeds numeric range.');
  warning ||= totalErr > 1e-4 * Math.max(1, Math.abs(total));
  const width = upper - lower;
  if (warning && smoothEndpoints && Number.isFinite(width)) {
    // A zero Jacobian at both endpoints smooths integrable root cusps.
    const retry = numericalIntegrate(t => {
      const offset = t <= 0.5 ? t : 1 - t;
      const displacement = width * offset * offset * (3 - 2 * offset);
      const x = t <= 0.5 ? lower + displacement : upper - displacement;
      return fn(x) * (6 * width * t * (1 - t));
    }, 0, 1, tol, maxDepth, false);
    if (!retry.warning) return retry;
  }
  return { value: total, warning };
}

export function limitExpr(expr, varName, point, dir = 0, evalFn, settings = {}) {
  const atInf = point.type === 'constant' && point.name === 'infinity';
  const atNegInf = point.type === 'operation' && point.op === '*' && numeric(point.left) && real(point.left) < 0 && point.right.type === 'constant' && point.right.name === 'infinity';
  if (!containsSymbol(expr, varName)) return expr;

  // Translation by a finite real parameter commutes with a limit, including
  // a one-sided infinite limit. A rational parameter expression may itself
  // be undefined, so restrict this rule to known finite shifts.
  if (['+', '-'].includes(expr.op) && settings.complex !== 'rectangular') {
    const finiteShift = node => numeric(node) || node.type === 'symbol' && node.name !== varName;
    const leftShift = finiteShift(expr.left), rightShift = finiteShift(expr.right);
    if (leftShift || rightShift) {
      const moving = leftShift ? expr.right : expr.left;
      const value = limitExpr(moving, varName, point, dir, evalFn, settings);
      if (value.type === 'undef') return value;
      if (isInfinity(value)) return leftShift && expr.op === '-' ? neg(value) : value;
      if (value.name === 'limit') return { ...value, args: [expr, ...value.args.slice(1)] };
      return leftShift ? combine(expr.op, expr.left, value) : combine(expr.op, value, expr.right);
    }
  }

  const evalAt = val => {
    try {
      return evalFn(substituteValue(expr, varName, val));
    } catch {
      return null;
    }
  };

  if (atInf || atNegInf) {
    const sign = atNegInf ? -1 : 1;
    // Sampling even very distant points cannot distinguish an asymptote
    // from slow growth or an oscillation sampled at the same phase.
    function tail(node) {
      if (!containsSymbol(node, varName)) return node;
      const rational = rationalLimitAtInfinity(node, symbol(varName), sign);
      if (rational) return rational;
      if (node.type === 'function') {
        if (node.args.length !== 1) return null;
        const arg = tail(node.args[0]);
        if (!arg) return null;
        if (isInfinity(arg)) {
          if (node.name === 'exp') return infinitySign(arg) < 0 ? zeroVal : constant('infinity');
          if (['ln', 'sqrt'].includes(node.name) && infinitySign(arg) > 0) return constant('infinity');
        } else if (numeric(arg) && ['exp', 'sin', 'cos', 'ln', 'sqrt'].includes(node.name)) {
          if (['ln', 'sqrt'].includes(node.name) && real(arg) <= 0) return null;
          return evalFn({ ...node, args: [arg] });
        }
        return null;
      }
      if (node.type !== 'operation' || !['+', '-', '*', '/', '^'].includes(node.op)) return null;
      const left = tail(node.left), right = tail(node.right);
      const boundedWave = child => ['sin', 'cos'].includes(child.name) &&
        child.type === 'function' && Boolean(tail(child.args[0]));
      if (node.op === '*' && (zero(left) && boundedWave(node.right) || zero(right) && boundedWave(node.left))) return zeroVal;
      if (!left || !right) return null;
      if (node.op === '/' && zero(right)) return null;
      if (node.op === '^') {
        if (one(left) && isInfinity(right)) {
          // log(b)/(b-1) tends to 1 as b tends to 1. Rational degree
          // comparison can prove the exponent limit without sampling b^p.
          const product = combine('*', node.right, combine('-', node.left, oneVal));
          const rate = rationalLimitAtInfinity(product, symbol(varName), sign);
          if (!rate) return null;
          if (isInfinity(rate)) return infinitySign(rate) > 0 ? constant('infinity') : zeroVal;
          return zero(rate) ? oneVal : one(rate) ? constant('e') : combine('^', constant('e'), rate);
        }
        // Only a fixed positive base different from one supports direct
        // exponent-limit substitution (in particular, avoid the 1^∞ form).
        if (containsSymbol(node.left, varName) || !numeric(left) && left.name !== 'e') return null;
        const base = left.name === 'e' ? Math.E : real(left);
        if (!(base > 0) || base === 1) return null;
        if (isInfinity(right)) return (base > 1) === (infinitySign(right) > 0) ? constant('infinity') : zeroVal;
      }
      const result = combine(node.op, left, right);
      return result.type === 'undef' ? null : result;
    }
    const candidate = tail(expr);
    if (candidate) return candidate;
    return { type: 'function', name: 'limit', args: [expr, symbol(varName), point] };
  }

  // Select branches throughout the expression tree before substituting.
  const numericPoint = numeric(point) ? point : evalFn(point);
  if (numeric(numericPoint)) {
    const a = selectPiecewise(expr, varName, numericPoint, -1, settings), b = selectPiecewise(expr, varName, numericPoint, 1, settings);
    if (dir ? (dir < 0 ? a : b) !== expr : a !== expr || b !== expr) {
      const evaluateConstant = branch => {
        try { return substituteValue(branch, varName, point); }
        catch (error) { if (error instanceof RangeError) return undefValue(); throw error; }
      };
      const from = (branch, side) => branch ? (containsSymbol(branch, varName)
        ? limitExpr(branch, varName, point, side, evalFn, settings)
        : evaluateConstant(branch))
        : { type: 'function', name: 'limit', args: [expr, symbol(varName), point, exact(BigInt(side))] };
      if (dir) return dir < 0 ? from(a, -1) : from(b, 1);
      if (!a || !b) return { type: 'function', name: 'limit', args: [expr, symbol(varName), point] };
      const left = from(a, -1), right = from(b, 1);
      if (numeric(left) && numeric(right) && combine('=', left, right).value) return left;
      if (isInfinity(left) && isInfinity(right) && infinitySign(left) === infinitySign(right)) return left;
      if (left.type !== 'undef' && JSON.stringify(left) === JSON.stringify(right)) return left;
      return undefValue();
    }
  }

  // Finite point
  const direct = evalAt(point);
  if (direct && direct.type !== 'undef') return direct;

  if (dir && settings.complex !== 'rectangular') {
    const valueAtPoint = term => {
      try { return evalFn(substituteValue(term, varName, point)); }
      catch { return null; }
    };
    const logDivergence = term => {
      if (term.type === 'operation' && ['+', '-'].includes(term.op)) {
        const left = valueAtPoint(term.left), right = valueAtPoint(term.right);
        if (numeric(left)) return (term.op === '-' ? -1 : 1) * logDivergence(term.right);
        if (numeric(right)) return logDivergence(term.left);
      }
      if (term.type !== 'function' || !['ln', 'log'].includes(term.name)) return 0;
      const [argument, base] = term.args;
      const argumentAt = valueAtPoint(argument);
      if (!numeric(argumentAt) || !zero(argumentAt)) return 0;
      const slope = valueAtPoint(diffExpr(argument, varName, 1, settings));
      if (!numeric(slope) || real(slope) * dir <= 0) return 0;
      if (!base) return -1;
      const baseAt = valueAtPoint(base);
      if (!numeric(baseAt) || real(baseAt) <= 0 || real(baseAt) === 1) return 0;
      return real(baseAt) > 1 ? -1 : 1;
    };
    const sign = logDivergence(expr);
    if (sign) return sign > 0 ? constant('infinity') : operation('*', minusOne, constant('infinity'));
  }

  if (numeric(numericPoint) && expr.type === 'operation' && ['+', '-'].includes(expr.op)) {
    const at = term => {
      try { return evalFn(substituteValue(term, varName, point)); }
      catch (error) { if (error instanceof RangeError) return undefValue(); throw error; }
    };
    const left = at(expr.left), right = at(expr.right);
    if (numeric(left) && !numeric(right)) {
      const divergent = limitExpr(expr.right, varName, point, dir, evalFn, settings);
      if (isInfinity(divergent)) return combine(expr.op, left, divergent);
    }
    if (!numeric(left) && numeric(right)) {
      const divergent = limitExpr(expr.left, varName, point, dir, evalFn, settings);
      if (isInfinity(divergent)) return combine(expr.op, divergent, right);
    }
  }

  // Indeterminate 0/0: try L'Hopital on rational / differentiable quotients
  let cur = expr;
  for (let step = 0; step < 5; step++) {
    if (cur.type === 'operation' && cur.op === '/') {
      const lAt = (() => { try { return evalFn(substituteValue(cur.left, varName, point)); } catch { return null; } })();
      const rAt = (() => { try { return evalFn(substituteValue(cur.right, varName, point)); } catch { return null; } })();
      if (lAt && rAt && zero(rAt)) {
        if (!zero(lAt) && numeric(lAt)) {
          // Nonzero / 0 -> check directional signs.
          if (!numeric(numericPoint)) return undefValue();
          const p = real(numericPoint);
          const eps = 1e-6 * Math.max(1, Math.abs(p));
          let derivative = cur.right, poleOrder = 0, coefficient;
          for (let k = 1; k <= 6; k++) {
            derivative = diffExpr(derivative, varName, 1, settings);
            try { coefficient = evalFn(substituteValue(derivative, varName, point)); }
            catch { break; }
            if (!numeric(coefficient)) break;
            if (!zero(coefficient)) { poleOrder = k; break; }
          }
          const signFrom = side => {
            if (poleOrder) return Math.sign(real(lAt)) * Math.sign(real(coefficient)) * side ** poleOrder;
            const signs = [eps, eps / 16, eps / 256].map(h => {
              const probe = evalAt(approximate(p + side * h));
              return numeric(probe) ? Math.sign(real(probe)) : 0;
            });
            return signs[1] === signs[2] ? signs[2] : 0;
          };
          const sign = dir ? signFrom(Math.sign(dir)) : signFrom(-1);
          if (sign && (dir || sign === signFrom(1))) {
            return sign > 0 ? constant('infinity') : operation('*', minusOne, constant('infinity'));
          }
          return undefValue();
        }
        const dl = diffExpr(cur.left, varName, 1, settings);
        const dr = diffExpr(cur.right, varName, 1, settings);
        if (zero(dr)) break;
        cur = combine('/', dl, dr);
        const next = (() => { try { return evalFn(substituteValue(cur, varName, point)); } catch { return null; } })();
        if (next && next.type !== 'undef') return next;
        continue;
      }
    }
    break;
  }

  // Numerical directional probe fallback
  if (numeric(numericPoint)) {
    const p = real(numericPoint);
    const sideLimit = s => {
      const hs = [1e-4, 1e-6, 1e-8];
      const vals = hs.map(h => {
        const v = evalAt(approximate(p + s * h * Math.max(1, Math.abs(p))));
        return v && numeric(v) ? real(v) : NaN;
      });
      if (!vals.every(Number.isFinite)) return null;
      if (Math.abs(vals[2] - vals[1]) <= 1e-5 * Math.max(1, Math.abs(vals[2]))) {
        if (Math.abs(vals[2]) < 1e-9) return zeroVal;
        if (Math.abs(vals[2] - Math.round(vals[2])) < 1e-6) return exact(BigInt(Math.round(vals[2])));
        return approximate(vals[2]);
      }
      if (Math.abs(vals[2]) > Math.abs(vals[1]) * 5 && Math.abs(vals[2]) > 1e5) {
        return vals[2] > 0 ? constant('infinity') : operation('*', minusOne, constant('infinity'));
      }
      return null;
    };
    if (dir < 0) return sideLimit(-1) ?? undefValue();
    if (dir > 0) return sideLimit(1) ?? undefValue();
    const L = sideLimit(-1), R = sideLimit(1);
    if (L && R && JSON.stringify(L) === JSON.stringify(R)) return L;
    if (L && R && numeric(L) && numeric(R) && Math.abs(real(L) - real(R)) < 1e-6) return L;
    if (L || R) return undefValue();
  }
  return { type: 'function', name: 'limit', args: [expr, symbol(varName), point] };
}

export function taylorExpr(expr, varName, order, point = zeroVal, evalFn, settings = {}) {
  const n = Number(integer(order));
  if (n < 0 || n > 32) throw new RangeError('Taylor order must be between 0 and 32.');
  if (expr.type === 'list') return list(expr.items.map(i => taylorExpr(i, varName, order, point, evalFn, settings)));
  if (expr.type === 'matrix') return matrix(expr.rows.map(r => r.map(c => taylorExpr(c, varName, order, point, evalFn, settings))));

  const x = symbol(varName);
  const shifted = zero(point) ? x : combine('-', x, point);
  let cur = expr;
  let fact = 1n;
  let poly = zeroVal;
  for (let k = 0; k <= n; k++) {
    if (k > 0) {
      cur = diffExpr(cur, varName, 1, settings);
      fact *= BigInt(k);
    }
    let val;
    try {
      val = evalFn(substituteValue(cur, varName, point));
    } catch {
      return { type: 'function', name: 'taylor', args: [expr, x, order, point] };
    }
    if (!zero(val)) {
      const coeff = combine('/', val, exact(fact));
      const term = k === 0 ? coeff : combine('*', coeff, k === 1 ? shifted : combine('^', shifted, exact(BigInt(k))));
      poly = zero(poly) ? term : combine('+', poly, term);
    }
  }
  return poly;
}

export function seriesExpr(expr, varName, order, point = zeroVal, evalFn, settings = {}) {
  if (expr.type === 'list') return list(expr.items.map(i => seriesExpr(i, varName, order, point, evalFn, settings)));
  if (expr.type === 'matrix') return matrix(expr.rows.map(r => r.map(c => seriesExpr(c, varName, order, point, evalFn, settings))));
  const atInf = point.type === 'constant' && point.name === 'infinity';
  if (atInf) {
    const u = symbol(varName);
    const invExpr = substituteValue(expr, varName, combine('/', oneVal, u));
    const t = taylorExpr(invExpr, varName, order, zeroVal, evalFn, settings);
    return substituteValue(t, varName, combine('/', oneVal, u));
  }
  const direct = (() => { try { return evalFn(substituteValue(expr, varName, point)); } catch { return null; } })();
  if (direct && direct.type !== 'undef') return taylorExpr(expr, varName, order, point, evalFn, settings);
  if (expr.type === 'operation' && expr.op === '/') {
    const denominator = expr.right;
    const power = denominator.type === 'operation' && denominator.op === '^';
    const base = power ? denominator.left : denominator;
    const exponent = power ? denominator.right : oneVal;
    const degree = Number(integer(order));
    const match = matchLinear(base, varName);
    if (match && !zero(match.a) && exponent.type === 'exact' && exponent.d === '1' &&
        zero(evalFn(substituteValue(base, varName, point)))) {
      const k = Number(integer(exponent));
      if (k > 0 && k <= 6 && degree + k <= 32) {
        const numerator = combine('/', expr.left, combine('^', match.a, exponent));
        const t = taylorExpr(numerator, varName, exact(BigInt(degree + k)), point, evalFn, settings);
        if (t.type !== 'function' || t.name !== 'taylor') {
          const shifted = zero(point) ? symbol(varName) : combine('-', symbol(varName), point);
          return simplifySymbolic(combine('/', t, combine('^', shifted, exponent)));
        }
      }
    }
  }
  return { type: 'function', name: 'series', args: [expr, symbol(varName), order, point] };
}

export function dominantTermExpr(expr, varName, point = zeroVal, evalFn, settings = {}) {
  if (expr.type === 'list') return list(expr.items.map(i => dominantTermExpr(i, varName, point, evalFn, settings)));
  if (expr.type === 'matrix') return matrix(expr.rows.map(r => r.map(c => dominantTermExpr(c, varName, point, evalFn, settings))));
  for (let deg = 0; deg <= 8; deg++) {
    const s = seriesExpr(expr, varName, exact(BigInt(deg)), point, evalFn, settings);
    if (!zero(s) && s.type !== 'function') {
      // Return first nonzero additive term
      const terms = [];
      const collect = node => {
        if (node.type === 'operation' && (node.op === '+' || node.op === '-')) {
          collect(node.left);
          terms.push(node.op === '-' ? neg(node.right) : node.right);
        } else terms.push(node);
      };
      if (s.type === 'operation' && s.op === '/') {
        collect(s.left);
        return combine('/', terms[0] ?? s.left, s.right);
      }
      collect(s);
      return terms[0] ?? s;
    }
  }
  return { type: 'function', name: 'dominantterm', args: [expr, symbol(varName), point] };
}

export function tangentOrNormal(isNormal, expr, varName, point, evalFn, settings = {}) {
  const f0 = evalFn(substituteValue(expr, varName, point));
  const df = diffExpr(expr, varName, 1, settings, evalFn);
  const slope = evalFn(substituteValue(df, varName, point));
  const x = symbol(varName);
  if (isNormal) {
    if (zero(slope)) return operation('=', x, point);
    const m = combine('/', minusOne, slope);
    return simplifySymbolic(combine('+', combine('*', m, combine('-', x, point)), f0));
  }
  return simplifySymbolic(combine('+', combine('*', slope, combine('-', x, point)), f0));
}

export function impDifExpr(equation, indepVar, depVar, order = 1, settings = {}) {
  const F = equation.type === 'operation' && equation.op === '=' ? combine('-', equation.left, equation.right) : equation;
  const Fx = diffExpr(F, indepVar, 1, settings);
  const Fy = diffExpr(F, depVar, 1, settings);
  if (zero(Fy)) throw new RangeError('Implicit derivative is undefined when ∂F/∂' + depVar + ' = 0.');
  const dy = simplifySymbolic(combine('/', neg(Fx), Fy));
  if (order === 1) return dy;
  let current = dy;
  for (let step = 1; step < order; step++) {
    // Total derivative d/dx(current) + (d/dy(current)) * dy
    const px = diffExpr(current, indepVar, 1, settings);
    const py = diffExpr(current, depVar, 1, settings);
    current = simplifySymbolic(combine('+', px, combine('*', py, dy)));
  }
  return current;
}

export function numericalExtrema(findMax, fn, lower = -Infinity, upper = Infinity) {
  if (!(lower < upper)) throw new RangeError('Lower bound must precede upper bound.');
  const obj = x => {
    const y = fn(x);
    return Number.isFinite(y) ? (findMax ? -y : y) : Infinity;
  };
  const grid = [];
  if (Number.isFinite(lower) && Number.isFinite(upper)) {
    const N = 64;
    for (let i = 0; i <= N; i++) grid.push(lower + (upper - lower) * i / N);
  } else {
    const lo = Number.isFinite(lower) ? lower : -100;
    const hi = Number.isFinite(upper) ? upper : 100;
    for (let i = 0; i <= 120; i++) grid.push(lo + (hi - lo) * i / 120);
  }
  let bestX = grid[0], bestY = obj(bestX);
  const ys = grid.map(x => {
    const y = obj(x);
    if (y < bestY) { bestY = y; bestX = x; }
    return y;
  });
  const golden = (a, b) => {
    const span = b - a;
    const phi = (Math.sqrt(5) - 1) / 2;
    let c = b - phi * (b - a), d = a + phi * (b - a);
    let fc = obj(c), fd = obj(d);
    for (let k = 0; k < 64; k++) {
      if (fc < fd) { b = d; d = c; fd = fc; c = b - phi * (b - a); fc = obj(c); }
      else { a = c; c = d; fc = fd; d = a + phi * (b - a); fd = obj(d); }
      if (Math.abs(b - a) <= 1e-12 * Math.max(1, Math.abs(a))) break;
    }
    const x = a / 2 + b / 2;
    const y = obj(x);
    // Tied ordinates near a smooth turning point can displace a golden
    // search by sqrt(machine epsilon). Check local quadratic fits at two
    // scales before accepting a displacement inside the original basin.
    function vertex(h) {
      const l = obj(x - h) - y, r = obj(x + h) - y;
      if (!(l > 0 && r > 0)) return NaN;
      return x + h / 2 * ((l - r) / (l + r));
    }
    const h = Math.min(span / 1000, (x - lower) / 2, (upper - x) / 2);
    const wide = vertex(h), narrow = vertex(h / 2);
    if (Math.abs(wide - narrow) < h / 100 && Math.abs(narrow - x) < h / 100) {
      const refined = narrow + (narrow - wide) / 3;
      const value = obj(refined);
      if (value <= y + 4 * Number.EPSILON * Math.abs(y)) return { x: refined, y: value };
    }
    return { x, y };
  };
  for (let i = 1; i < grid.length - 1; i++) {
    if (ys[i] <= ys[i - 1] && ys[i] <= ys[i + 1]) {
      const cand = golden(grid[i - 1], grid[i + 1]);
      if (cand.y < bestY) { bestY = cand.y; bestX = cand.x; }
    }
  }
  // A turning point can lie between an endpoint and the first interior sample
  // even when the endpoint wins the coarse scan.
  for (const [edge, inner] of [[0, 1], [grid.length - 1, grid.length - 2]]) {
    if (ys[edge] < ys[inner]) {
      const cand = golden(Math.min(grid[edge], grid[inner]), Math.max(grid[edge], grid[inner]));
      if (cand.y < bestY) { bestX = cand.x; bestY = cand.y; }
    }
  }
  if (!Number.isFinite(bestY)) throw new RangeError('No finite extremum found.');
  return bestX;
}

export function seqAggregate(isProduct, expr, varName, lowVal, highVal, evalFn) {
  if (numeric(lowVal) && numeric(highVal)) {
    const lo = integer(lowVal), hi = integer(highVal);
    if (hi === lo - 1n) return isProduct ? oneVal : zeroVal;
    const reversed = hi < lo - 1n;
    const start = reversed ? hi + 1n : lo;
    const end = reversed ? lo - 1n : hi;
    if (end - start > 10000n) throw new RangeError('Sequence bounds exceed 10000 terms.');
    let acc = isProduct ? oneVal : zeroVal;
    for (let k = start; k <= end; k++) {
      const term = evalFn(substituteValue(expr, varName, exact(k)));
      acc = combine(isProduct ? '*' : '+', acc, term);
    }
    return reversed ? (isProduct ? combine('/', oneVal, acc) : neg(acc)) : acc;
  }
  // Simple symbolic closed forms for constant or linear/quadratic summation
  if (!isProduct && !containsSymbol(expr, varName)) {
    return simplifySymbolic(combine('*', expr, combine('+', combine('-', highVal, lowVal), oneVal)));
  }
  if (!isProduct && expr.type === 'symbol' && expr.name === varName && one(lowVal)) {
    return simplifySymbolic(combine('/', combine('*', highVal, combine('+', highVal, oneVal)), twoVal));
  }
  // Infinite geometric sum sum(a*r^k, k, 0, infinity)
  if (!isProduct && highVal.type === 'constant' && highVal.name === 'infinity' && numeric(lowVal) && real(lowVal) === 0) {
    if (expr.type === 'operation' && expr.op === '^' && expr.right.type === 'symbol' && expr.right.name === varName && numeric(expr.left)) {
      const r = real(expr.left);
      if (Math.abs(r) < 1) return combine('/', oneVal, combine('-', oneVal, expr.left));
    }
  }
  return { type: 'function', name: isProduct ? 'prodseq' : 'sumseq', args: [expr, symbol(varName), lowVal, highVal] };
}


const MAX_ODE_POLY_DEG = 12;
const MAX_ODE_DEPTH = 12;

function extractPolyCoeffs(node, varName, depth = 0) {
  if (depth > MAX_ODE_DEPTH) return null;
  if (!containsSymbol(node, varName)) return [node];
  if (node.type === 'symbol' && node.name === varName) return [zeroVal, oneVal];
  if (node.type === 'operation') {
    if (node.op === '+' || node.op === '-') {
      const l = extractPolyCoeffs(node.left, varName, depth + 1);
      const r = extractPolyCoeffs(node.right, varName, depth + 1);
      if (!l || !r) return null;
      const len = Math.max(l.length, r.length);
      const out = [];
      for (let i = 0; i < len; i++) {
        const a = l[i] || zeroVal;
        const b = r[i] || zeroVal;
        out.push(simplifySymbolic(combine(node.op, a, b)));
      }
      return out;
    }
    if (node.op === '*') {
      const l = extractPolyCoeffs(node.left, varName, depth + 1);
      const r = extractPolyCoeffs(node.right, varName, depth + 1);
      if (!l || !r || l.length + r.length - 1 > MAX_ODE_POLY_DEG + 1) return null;
      const out = new Array(l.length + r.length - 1).fill(zeroVal);
      for (let i = 0; i < l.length; i++) {
        for (let j = 0; j < r.length; j++) {
          out[i + j] = simplifySymbolic(combine('+', out[i + j], combine('*', l[i], r[j])));
        }
      }
      return out;
    }
    if (node.op === '/' && !containsSymbol(node.right, varName)) {
      const l = extractPolyCoeffs(node.left, varName, depth + 1);
      if (!l) return null;
      return l.map(c => simplifySymbolic(combine('/', c, node.right)));
    }
    if (node.op === '^' && node.left.type === 'symbol' && node.left.name === varName && numeric(node.right)) {
      const exp = real(node.right);
      if (Number.isInteger(exp) && exp >= 0 && exp <= MAX_ODE_POLY_DEG) {
        const out = new Array(exp + 1).fill(zeroVal);
        out[exp] = oneVal;
        return out;
      }
    }
  }
  return null;
}

function isExpAst(node) {
  if (!node) return null;
  if (node.type === 'operation' && node.op === '^' && node.left.type === 'constant' && node.left.name === 'e') {
    return node.right;
  }
  if (node.type === 'function' && node.name === 'exp' && node.args.length === 1) {
    return node.args[0];
  }
  return null;
}

function extractExpFactor(node, varName) {
  if (!node) return null;
  const expArg = isExpAst(node);
  if (expArg) {
    const lin = matchLinear(expArg, varName);
    if (lin && !zero(lin.a)) {
      const k0 = zero(lin.b) ? oneVal : combine('^', constant('e'), lin.b);
      return { r: lin.a, rest: k0 };
    }
  }
  if (node.type === 'operation' && node.op === '*') {
    const l = extractExpFactor(node.left, varName);
    if (l) return { r: l.r, rest: simplifySymbolic(combine('*', l.rest, node.right)) };
    const r = extractExpFactor(node.right, varName);
    if (r) return { r: r.r, rest: simplifySymbolic(combine('*', node.left, r.rest)) };
  }
  if (node.type === 'operation' && node.op === '/' && !containsSymbol(node.right, varName)) {
    const l = extractExpFactor(node.left, varName);
    if (l) return { r: l.r, rest: simplifySymbolic(combine('/', l.rest, node.right)) };
  }
  return null;
}

function matchScaledExp(node, varName) {
  const f = extractExpFactor(node, varName);
  if (f && !containsSymbol(f.rest, varName)) {
    return { k0: f.rest, r: f.r, expNode: combine('^', constant('e'), combine('*', f.r, symbol(varName))) };
  }
  return null;
}

function matchScaledTrig(node, varName) {
  if (!node) return null;
  if (node.type === 'function' && (node.name === 'sin' || node.name === 'cos') && node.args.length === 1) {
    const lin = matchLinear(node.args[0], varName);
    if (lin && !zero(lin.a)) {
      return { kind: node.name, k0: oneVal, w: lin.a, phi: lin.b };
    }
  }
  if (node.type === 'operation' && node.op === '*') {
    if (!containsSymbol(node.left, varName)) {
      const m = matchScaledTrig(node.right, varName);
      if (m) return { ...m, k0: combine('*', node.left, m.k0) };
    }
    if (!containsSymbol(node.right, varName)) {
      const m = matchScaledTrig(node.left, varName);
      if (m) return { ...m, k0: combine('*', node.right, m.k0) };
    }
  }
  if (node.type === 'operation' && node.op === '/' && !containsSymbol(node.right, varName)) {
    const m = matchScaledTrig(node.left, varName);
    if (m) return { ...m, k0: combine('/', m.k0, node.right) };
  }
  return null;
}

function particularSolution2ndOrder(A, B, C, forcing, varName, depth = 0) {
  if (depth > MAX_ODE_DEPTH) return null;
  const x = symbol(varName);
  if (!containsSymbol(forcing, varName)) {
    if (!zero(C)) return combine('/', forcing, C);
    if (!zero(B)) return combine('*', combine('/', forcing, B), x);
    return combine('*', combine('/', forcing, combine('*', twoVal, A)), combine('^', x, twoVal));
  }

  // Superposition for sums and differences
  if (forcing.type === 'operation' && (forcing.op === '+' || forcing.op === '-')) {
    const p1 = particularSolution2ndOrder(A, B, C, forcing.left, varName, depth + 1);
    const p2 = particularSolution2ndOrder(A, B, C, forcing.right, varName, depth + 1);
    if (p1 && p2) return simplifySymbolic(combine(forcing.op, p1, p2));
  }

  // Polynomial forcing
  const poly = extractPolyCoeffs(forcing, varName);
  if (poly) {
    const d = poly.length - 1;
    const m = !zero(C) ? 0 : !zero(B) ? 1 : 2;
    const a = new Array(d + 1).fill(zeroVal);
    for (let j = d; j >= 0; j--) {
      let rhs = poly[j];
      if (m === 0) {
        if (j + 1 <= d) rhs = combine('-', rhs, combine('*', combine('*', B, exact(BigInt(j + 1))), a[j + 1]));
        if (j + 2 <= d) rhs = combine('-', rhs, combine('*', combine('*', A, exact(BigInt((j + 2) * (j + 1)))), a[j + 2]));
        a[j] = simplifySymbolic(combine('/', rhs, C));
      } else if (m === 1) {
        if (j + 1 <= d) rhs = combine('-', rhs, combine('*', combine('*', A, exact(BigInt((j + 2) * (j + 1)))), a[j + 1]));
        a[j] = simplifySymbolic(combine('/', rhs, combine('*', B, exact(BigInt(j + 1)))));
      } else {
        a[j] = simplifySymbolic(combine('/', rhs, combine('*', A, exact(BigInt((j + 2) * (j + 1))))));
      }
    }
    let yp = zeroVal;
    for (let j = 0; j <= d; j++) {
      if (zero(a[j])) continue;
      const pow = j + m;
      const term = pow === 0 ? a[j] : pow === 1 ? combine('*', a[j], x) : combine('*', a[j], combine('^', x, exact(BigInt(pow))));
      yp = combine('+', yp, term);
    }
    return simplifySymbolic(yp);
  }

  // Exponential forcing: k0 * e^(r*x)
  const expMatch = matchScaledExp(forcing, varName);
  if (expMatch) {
    const { k0, r, expNode } = expMatch;
    const charVal = simplifySymbolic(combine('+', combine('*', A, combine('*', r, r)), combine('+', combine('*', B, r), C)));
    if (!zero(charVal)) return simplifySymbolic(combine('*', combine('/', k0, charVal), expNode));
    const charDeriv = simplifySymbolic(combine('+', combine('*', twoVal, combine('*', A, r)), B));
    if (!zero(charDeriv)) return simplifySymbolic(combine('*', combine('/', k0, charDeriv), combine('*', x, expNode)));
    return simplifySymbolic(combine('*', combine('/', k0, combine('*', twoVal, A)), combine('*', combine('^', x, twoVal), expNode)));
  }

  // Exponential-modulated forcing: e^(r*x) * g(x) (polynomial*exp, trig*exp, etc.)
  const expFactor = extractExpFactor(forcing, varName);
  if (expFactor && containsSymbol(expFactor.rest, varName)) {
    const { r, rest } = expFactor;
    const A1 = A;
    const B1 = simplifySymbolic(combine('+', combine('*', twoVal, combine('*', A, r)), B));
    const C1 = simplifySymbolic(combine('+', combine('*', A, combine('*', r, r)), combine('+', combine('*', B, r), C)));
    const up = particularSolution2ndOrder(A1, B1, C1, rest, varName, depth + 1);
    if (up) {
      return simplifySymbolic(combine('*', combine('^', constant('e'), combine('*', r, x)), up));
    }
  }

  // Sinusoidal forcing: k0 * cos(w*x + phi) or k0 * sin(w*x + phi)
  const trigMatch = matchScaledTrig(forcing, varName);
  if (trigMatch) {
    const { kind, k0, w, phi } = trigMatch;
    if (phi && !zero(phi)) {
      const cosPhi = { type: 'function', name: 'cos', args: [phi] };
      const sinPhi = { type: 'function', name: 'sin', args: [phi] };
      const wx = combine('*', w, x);
      const sinWx = { type: 'function', name: 'sin', args: [wx] };
      const cosWx = { type: 'function', name: 'cos', args: [wx] };
      const expanded = kind === 'sin'
        ? combine('+', combine('*', combine('*', k0, cosPhi), sinWx), combine('*', combine('*', k0, sinPhi), cosWx))
        : combine('-', combine('*', combine('*', k0, cosPhi), cosWx), combine('*', combine('*', k0, sinPhi), sinWx));
      return particularSolution2ndOrder(A, B, C, expanded, varName, depth + 1);
    }
    const denom = simplifySymbolic(combine('-', C, combine('*', A, combine('*', w, w))));
    const bw = simplifySymbolic(combine('*', B, w));
    const det = simplifySymbolic(combine('+', combine('*', denom, denom), combine('*', bw, bw)));
    const wx = combine('*', w, x);
    const cosWx = { type: 'function', name: 'cos', args: [wx] };
    const sinWx = { type: 'function', name: 'sin', args: [wx] };
    if (!zero(det)) {
      const M = kind === 'cos'
        ? simplifySymbolic(combine('/', combine('*', k0, denom), det))
        : simplifySymbolic(combine('/', neg(combine('*', k0, bw)), det));
      const N = kind === 'cos'
        ? simplifySymbolic(combine('/', combine('*', k0, bw), det))
        : simplifySymbolic(combine('/', combine('*', k0, denom), det));
      return simplifySymbolic(combine('+', combine('*', M, cosWx), combine('*', N, sinWx)));
    }
    // Resonant case: B == 0 and C == A*w^2
    const twoAw = combine('*', twoVal, combine('*', A, w));
    if (kind === 'cos') {
      return simplifySymbolic(combine('*', combine('/', k0, twoAw), combine('*', x, sinWx)));
    }
    return simplifySymbolic(combine('*', combine('/', neg(k0), twoAw), combine('*', x, cosWx)));
  }

  return null;
}

export function solveOdeSymbolic(odeNode, varName, depVar, evalFn, resolve, solveFn, settings = {}) {
  // Split conjunctions of ODE + initial/boundary conditions
  const clauses = [];
  const collectClauses = node => {
    if (node.type === 'binary' && node.op === 'and') {
      collectClauses(node.left);
      collectClauses(node.right);
    } else clauses.push(node);
  };
  collectClauses(odeNode);

  // Extract prime orders: y' -> __y1, y'' -> __y2
  let order = 0;
  function rewritePrimes(node) {
    if (!node) return node;
    if (node.type === 'postfix' && node.op === 'prime') {
      let count = 1;
      let inner = node.arg;
      while (inner.type === 'postfix' && inner.op === 'prime') { count++; inner = inner.arg; }
      if (inner.type === 'name' && inner.name === depVar) {
        order = Math.max(order, count);
        return { type: 'name', name: '__ode_d' + count, at: node.at };
      }
    }
    if (node.type === 'binary') return { ...node, left: rewritePrimes(node.left), right: rewritePrimes(node.right) };
    if (node.type === 'prefix') return { ...node, arg: rewritePrimes(node.arg) };
    if (node.type === 'call') return { ...node, args: node.args.map(rewritePrimes) };
    return node;
  }

  const odeClause = clauses[0];
  if (!odeClause || odeClause.type !== 'binary' || odeClause.op !== '=') {
    throw new TypeError('deSolve expects an equation.');
  }
  const rewritten = rewritePrimes(odeClause);
  const diffVal = resolve(combine('-', evalFn(rewritten.left, new Set([depVar, varName, '__ode_d1', '__ode_d2'])),
    evalFn(rewritten.right, new Set([depVar, varName, '__ode_d1', '__ode_d2']))));

  const c1 = symbol('c1'), c2 = symbol('c2');
  const x = symbol(varName), y = symbol(depVar);

  // Extract coefficients of __ode_d2, __ode_d1, depVar in diffVal
  const d1Sym = '__ode_d1', d2Sym = '__ode_d2';
  const hasD2 = containsSymbol(diffVal, d2Sym);
  const hasD1 = containsSymbol(diffVal, d1Sym);
  const effOrder = hasD2 ? 2 : hasD1 ? 1 : 0;
  let general = null;
  let nonzeroGuard = null;

  if (effOrder === 0) {
    // Degenerate algebraic equation (e.g. 0*y' + y = 5)
    const linY = matchLinear(diffVal, depVar);
    if (linY && !zero(linY.a)) {
      if (!numeric(linY.a)) nonzeroGuard = linY.a;
      general = operation('=', y, simplifySymbolic(combine('/', neg(linY.b), linY.a)));
    }
  } else if (effOrder === 1) {
    // Try direct y' = f(x) or linear y' + p*y = q
    const linD1 = matchLinear(diffVal, d1Sym);
    if (linD1 && !zero(linD1.a) && !containsSymbol(linD1.a, depVar)) {
      if (!numeric(linD1.a) && !containsSymbol(linD1.a, varName)) {
        nonzeroGuard = linD1.a;
      }
      const rest = combine('/', linD1.b, linD1.a); // y' + rest = 0 => y' = -rest
      const rhs = neg(rest);
      if (!containsSymbol(rhs, depVar)) {
        const anti = antiderivative(rhs, varName, settings);
        if (anti) general = operation('=', y, simplifySymbolic(combine('+', anti, c1)));
      } else {
        const linY = matchLinear(rhs, depVar); // y' = a(x)*y + b(x)
        if (linY) {
          const integral = antiderivative(linY.a, varName, settings);
          if (integral) {
            const eAx = combine('^', constant('e'), integral);
            const eNegAx = combine('^', constant('e'), neg(integral));
            const part = zero(linY.b) ? zeroVal : antiderivative(combine('*', linY.b, eNegAx), varName, settings);
            if (part) {
              general = operation('=', y, simplifySymbolic(combine('*', eAx, combine('+', part, c1))));
            }
          }
        } else if (!containsSymbol(rhs, varName)) {
          // Separable autonomous y' = f(y) -> x = integral(1/f(y), y) + c1
          const antiY = antiderivative(combine('/', oneVal, rhs), depVar, settings);
          if (antiY) general = operation('=', simplifySymbolic(combine('+', antiY, c1)), x);
        }
      }
    }
  } else if (effOrder === 2) {
    // Check constant-coefficient linear 2nd order: A*y'' + B*y' + C*y + D(x) = 0
    const l2 = matchLinear(diffVal, d2Sym);
    if (l2 && !zero(l2.a) && !containsSymbol(l2.a, varName) && !containsSymbol(l2.a, depVar)) {
      const l1 = matchLinear(l2.b, d1Sym);
      if (l1 && !containsSymbol(l1.a, varName) && !containsSymbol(l1.a, depVar)) {
        const l0 = matchLinear(l1.b, depVar);
        if (l0 && !containsSymbol(l0.a, varName)) {
          const A = l2.a, B = l1.a, C = l0.a, D = l0.b; // A y'' + B y' + C y = -D
          const forcing = neg(D);
          if (numeric(A) && numeric(B) && numeric(C)) {
            const a = real(A), b = real(B), c = real(C);
            const disc = b * b - 4 * a * c;
            let yh;
            if (!Number.isFinite(disc)) throw new RangeError('Differential-equation coefficients exceed the numeric range.');
            if (disc === 0) {
              const r = combine('/', neg(B), combine('*', twoVal, A));
              const erx = combine('^', constant('e'), combine('*', r, x));
              yh = combine('*', erx, combine('+', c1, combine('*', c2, x)));
            } else if (disc > 0) {
              const sd = squareRoot(combine('-', combine('*', B, B), combine('*', exact(4n), combine('*', A, C))));
              const r1 = simplifySymbolic(combine('/', combine('+', neg(B), sd), combine('*', twoVal, A)));
              const r2 = simplifySymbolic(combine('/', combine('-', neg(B), sd), combine('*', twoVal, A)));
              yh = combine('+', combine('*', c1, combine('^', constant('e'), combine('*', r1, x))),
                combine('*', c2, combine('^', constant('e'), combine('*', r2, x))));
            } else {
              const alpha = simplifySymbolic(combine('/', neg(B), combine('*', twoVal, A)));
              const beta = simplifySymbolic(combine('/', squareRoot(combine('-', combine('*', exact(4n), combine('*', A, C)), combine('*', B, B))), combine('*', twoVal, A)));
              const osc = combine('+', combine('*', c1, { type: 'function', name: 'cos', args: [combine('*', beta, x)] }),
                combine('*', c2, { type: 'function', name: 'sin', args: [combine('*', beta, x)] }));
              yh = zero(alpha) ? osc : combine('*', combine('^', constant('e'), combine('*', alpha, x)), osc);
            }
            let yp = zeroVal;
            if (!zero(forcing)) {
              yp = particularSolution2ndOrder(A, B, C, forcing, varName);
              if (!yp) throw new TypeError('Variable forcing is not supported for this differential equation.');
            }
            general = operation('=', y, simplifySymbolic(combine('+', yh, yp)));
          }
        }
      }
    }
  }

  if (!general) throw new TypeError('This differential equation is outside the supported symbolic forms.');

  const collectExtraSymbols = (node, out = new Set()) => {
    if (!node || typeof node !== 'object') return out;
    if (node.type === 'symbol') {
      if (node.name !== varName && node.name !== depVar && node.name !== d1Sym && node.name !== d2Sym) {
        out.add(node.name);
      }
      return out;
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(item => collectExtraSymbols(item, out));
      else if (v && typeof v === 'object') collectExtraSymbols(v, out);
    }
    return out;
  };

  const verifyExplicitSolution = (rhsCandidate) => {
    const dy = diffExpr(rhsCandidate, varName, 1, settings);
    const ddy = effOrder === 2 ? diffExpr(dy, varName, 1, settings) : zeroVal;
    let residual = substituteValue(diffVal, depVar, rhsCandidate);
    residual = substituteValue(residual, d1Sym, dy);
    residual = substituteValue(residual, d2Sym, ddy);
    const extraSyms = collectExtraSymbols(residual);
    const samplePoints = [0.37, 1.13, 2.07];
    let finiteChecks = 0;
    for (const pt of samplePoints) {
      let ptExpr = substituteValue(residual, varName, approximate(pt));
      let idx = 0;
      for (const sName of extraSyms) {
        ptExpr = substituteValue(ptExpr, sName, approximate(sName === 'c1' ? 1.23 : sName === 'c2' ? -0.71 : 1.41 + 0.17 * idx++));
      }
      try {
        const val = resolve(ptExpr);
        if (numeric(val)) {
          const num = real(val);
          if (Number.isFinite(num)) {
            finiteChecks++;
            if (Math.abs(num) > 1e-6) {
              throw new RangeError('Differential equation solution failed residual verification.');
            }
          }
        }
      } catch (err) {
        if (err instanceof RangeError && err.message.includes('residual verification')) throw err;
      }
    }
    return finiteChecks;
  };

  if (general.op === '=' && general.left.type === 'symbol' && general.left.name === depVar) {
    verifyExplicitSolution(general.right);
  }

  if (clauses.length >= 2 && general.left.name !== depVar) {
    throw new TypeError('Conditions on an implicit solution are outside the supported symbolic forms.');
  }
  // Apply initial / boundary conditions if provided
  if (clauses.length >= 2 && general.op === '=' && general.left.name === depVar) {
    const rhsExpr = general.right;
    const dRhs = diffExpr(rhsExpr, varName, 1, settings);
    const condEqs = [];
    for (const cond of clauses.slice(1)) {
      if (cond.type !== 'binary' || cond.op !== '=') throw new TypeError('Expected an initial or boundary equation.');
      const lhs = cond.left;
      let isDeriv = false, atPoint;
      if (lhs.type === 'call' && lhs.name === depVar && lhs.args.length === 1) {
        atPoint = evalFn(lhs.args[0]);
      } else if (lhs.type === 'postfix' && lhs.op === 'prime' && lhs.arg.type === 'call' && lhs.arg.name === depVar) {
        isDeriv = true;
        atPoint = evalFn(lhs.arg.args[0]);
      } else if (lhs.type === 'call' && lhs.name === depVar + "'" && lhs.args.length === 1) {
        isDeriv = true;
        atPoint = evalFn(lhs.args[0]);
      }
      if (!atPoint) throw new TypeError('Specify conditions as y(x₀) = value or y′(x₀) = value.');
      const targetVal = evalFn(cond.right);
      const exprAt = resolve(substituteValue(isDeriv ? dRhs : rhsExpr, varName, atPoint));
      condEqs.push(operation('=', exprAt, targetVal));
    }
    if (condEqs.length) {
      const vars = effOrder === 2 ? ['c1', 'c2'] : effOrder === 1 ? ['c1'] : [];
      let sol = null;
      if (vars.length) {
        try {
          sol = solveFn(condEqs, vars);
        } catch {
          sol = null;
        }
        if (!sol) {
          // Fallback: direct symbolic linear solve in c1 / (c1, c2) supporting symbolic constants like sin(1)
          const eqDiff = (eq) => resolve(combine('-', eq.left, eq.right));
          if (vars.length === 1) {
            const d0 = eqDiff(condEqs[0]);
            const b = resolve(substituteValue(d0, 'c1', zeroVal));
            const a = resolve(combine('-', resolve(substituteValue(d0, 'c1', oneVal)), b));
            if (!zero(a)) {
              sol = { c1: simplifySymbolic(combine('/', neg(b), a)) };
            }
          } else if (vars.length === 2 && condEqs.length >= 2) {
            const coeffRow = (eq) => {
              const d = eqDiff(eq);
              const b = resolve(substituteValue(substituteValue(d, 'c1', zeroVal), 'c2', zeroVal));
              const a1 = resolve(combine('-', resolve(substituteValue(substituteValue(d, 'c1', oneVal), 'c2', zeroVal)), b));
              const a2 = resolve(combine('-', resolve(substituteValue(substituteValue(d, 'c1', zeroVal), 'c2', oneVal)), b));
              return { a1, a2, b };
            };
            const r1 = coeffRow(condEqs[0]);
            const r2 = coeffRow(condEqs[1]);
            const det = resolve(combine('-', combine('*', r1.a1, r2.a2), combine('*', r1.a2, r2.a1)));
            if (!zero(det)) {
              const c1Val = simplifySymbolic(combine('/', combine('-', combine('*', neg(r1.b), r2.a2), combine('*', r1.a2, neg(r2.b))), det));
              const c2Val = simplifySymbolic(combine('/', combine('-', combine('*', r1.a1, neg(r2.b)), combine('*', neg(r1.b), r2.a1)), det));
              sol = { c1: c1Val, c2: c2Val };
            }
          }
        }
      } else {
        sol = {};
      }
      if (!sol) {
        throw new RangeError('Initial or boundary conditions are inconsistent or insufficient.');
      }
      // Verify all conditions hold after substitution
      for (const eq of condEqs) {
        let l = eq.left, r = eq.right;
        for (const [k, v] of Object.entries(sol)) {
          l = substituteValue(l, k, v);
          r = substituteValue(r, k, v);
        }
        const approxScalar = (n) => {
          if (!n) return NaN;
          if (n.type === 'exact') return Number(n.n) / Number(n.d);
          if (n.type === 'approximate') return n.value;
          if (n.type === 'constant') return n.name === 'e' ? Math.E : n.name === 'pi' ? Math.PI : NaN;
          if (n.type === 'operation') {
            const a = approxScalar(n.left), b = approxScalar(n.right);
            if (!Number.isFinite(a) || !Number.isFinite(b)) return NaN;
            if (n.op === '+') return a + b;
            if (n.op === '-') return a - b;
            if (n.op === '*') return a * b;
            if (n.op === '/') return b === 0 ? NaN : a / b;
            if (n.op === '^') return Math.pow(a, b);
          }
          if (n.type === 'function' && n.args?.length === 1) {
            const x0 = approxScalar(n.args[0]);
            if (!Number.isFinite(x0)) return NaN;
            if (n.name === 'sin') return Math.sin(x0);
            if (n.name === 'cos') return Math.cos(x0);
            if (n.name === 'tan') return Math.tan(x0);
            if (n.name === 'exp') return Math.exp(x0);
            if (n.name === 'ln') return x0 > 0 ? Math.log(x0) : NaN;
            if (n.name === 'sqrt' || n.name === '√') return x0 >= 0 ? Math.sqrt(x0) : NaN;
          }
          return NaN;
        };
        try {
          const diffCond = resolve(combine('-', l, r));
          const numDiff = numeric(diffCond) ? real(diffCond) : approxScalar(diffCond);
          if (Number.isFinite(numDiff) && Math.abs(numDiff) > 1e-7) {
            throw new RangeError('Initial or boundary conditions are inconsistent.');
          }
        } catch (err) {
          if (err instanceof RangeError) throw err;
        }
      }
      let filled = rhsExpr;
      for (const [k, v] of Object.entries(sol)) filled = substituteValue(filled, k, v);
      const simplified = simplifySymbolic(filled);
      verifyExplicitSolution(simplified);
      const eqOut = operation('=', y, simplified);
      return nonzeroGuard
        ? { type: 'function', name: 'when', args: [operation('≠', nonzeroGuard, zeroVal), eqOut, { type: 'symbol', name: 'undef' }] }
        : eqOut;
    }
  }
  return nonzeroGuard
    ? { type: 'function', name: 'when', args: [operation('≠', nonzeroGuard, zeroVal), general, { type: 'symbol', name: 'undef' }] }
    : general;
}

export function eulerSolve(rhsFns, [x0, xMax], y0s, step, eulerSteps = 1) {
  if (step === 0 || (xMax - x0) * step < 0) throw new RangeError('Invalid step direction for Euler integration.');
  if (eulerSteps < 1 || !Number.isInteger(eulerSteps)) throw new RangeError('eulerStep must be a positive integer.');
  const xRow = [approximate(x0)];
  const yRows = y0s.map(v => [approximate(v)]);
  let x = x0;
  let y = [...y0s];
  const h = step / eulerSteps;
  const maxOut = 500;
  for (let i = 1; i <= maxOut; i++) {
    const nextX = x0 + i * step;
    if ((step > 0 && nextX > xMax + 1e-12 * Math.abs(step)) || (step < 0 && nextX < xMax - 1e-12 * Math.abs(step))) break;
    for (let s = 0; s < eulerSteps; s++) {
      const slopes = rhsFns.map(f => f(x, y));
      y = y.map((yi, k) => yi + h * slopes[k]);
      x += h;
    }
    xRow.push(approximate(nextX));
    y.forEach((yi, k) => yRows[k].push(approximate(yi)));
  }
  return matrix([xRow, ...yRows]);
}

export function rk23Solve(rhsFns, [x0, xMax], y0s, step, tol = 0.001) {
  if (tol <= 0) throw new RangeError('Tolerance must be positive.');
  const dir = xMax >= x0 ? 1 : -1;
  if (step !== 0 && (xMax - x0) * step < 0) throw new RangeError('Invalid step direction for rk23.');
  const xRow = [approximate(x0)];
  const yRows = y0s.map(v => [approximate(v)]);
  let x = x0, y = [...y0s];
  let h = step !== 0 ? Math.min(Math.abs(step), Math.abs(xMax - x0)) * dir : (xMax - x0) / 20;
  const targets = [];
  if (step !== 0) {
    for (let i = 1; i <= 500; i++) {
      const nx = x0 + i * step;
      if ((dir > 0 && nx > xMax + 1e-12 * Math.abs(step)) || (dir < 0 && nx < xMax - 1e-12 * Math.abs(step))) break;
      targets.push(nx);
    }
  }
  let targetIdx = 0;
  const rkStep = (xc, yc, hc) => {
    const k1 = rhsFns.map(f => f(xc, yc));
    const y2 = yc.map((v, i) => v + 0.5 * hc * k1[i]);
    const k2 = rhsFns.map(f => f(xc + 0.5 * hc, y2));
    const y3 = yc.map((v, i) => v + 0.75 * hc * k2[i]);
    const k3 = rhsFns.map(f => f(xc + 0.75 * hc, y3));
    const yNext = yc.map((v, i) => v + hc * (2 * k1[i] + 3 * k2[i] + 4 * k3[i]) / 9);
    const k4 = rhsFns.map(f => f(xc + hc, yNext));
    const zNext = yc.map((v, i) => v + hc * (7 * k1[i] + 6 * k2[i] + 8 * k3[i] + 3 * k4[i]) / 24);
    const err = Math.max(...yNext.map((v, i) => Math.abs(v - zNext[i]) / Math.max(1, Math.abs(v))));
    return { yNext, err };
  };

  for (let iter = 0; iter < 5000; iter++) {
    const end = step === 0 ? xMax : targets[targetIdx];
    if (end === undefined) break;
    if ((dir > 0 && x >= end - 1e-12) || (dir < 0 && x <= end + 1e-12)) {
      if (step === 0) break;
      xRow.push(approximate(end));
      y.forEach((v, i) => yRows[i].push(approximate(v)));
      targetIdx++;
      continue;
    }
    const rem = end - x;
    if (Math.abs(h) > Math.abs(rem)) h = rem;
    const { yNext, err } = rkStep(x, y, h);
    if (err <= tol || Math.abs(h) <= 1e-10 * Math.max(1, Math.abs(xMax - x0))) {
      x += h;
      y = yNext;
      if (step === 0) {
        xRow.push(approximate(x));
        y.forEach((v, i) => yRows[i].push(approximate(v)));
        if (xRow.length >= 500) break;
      }
      if (err > 0) h = dir * Math.min(Math.abs(h) * Math.min(2, 0.9 * (tol / err) ** (1 / 3)), Math.abs(xMax - x0) / 4 || Math.abs(h));
    } else {
      h *= Math.max(0.2, 0.9 * (tol / err) ** (1 / 3));
    }
  }
  return matrix([xRow, ...yRows]);
}
