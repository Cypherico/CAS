import { arithmetic, exact, factorInteger, integer, integerSquareRoot, numeric, real, approximate } from './numbers.mjs';
import { matrix, matrixArithmetic } from './collections.mjs';
import { combineQuantities, formatUnits } from './units.mjs';

export const symbol = name => ({ type: 'symbol', name });
export const constant = name => ({ type: 'constant', name });
export const list = items => ({ type: 'list', items });
// A decided Boolean guard protects the domain of the remaining branch.
// Integer AND/OR still evaluate both operands for their bitwise result.
export const decidesBoolean = (op, value) => value?.type === 'boolean' &&
  (op === 'and' && !value.value || op === 'or' && value.value);
export const truth = value => ({ type: 'boolean', value });
export const operation = (op, left, right) => ({ type: 'operation', op, left, right });
export const voidValue = () => ({ type: 'void' });
export const undefValue = () => ({ type: 'undef' });
export const doneValue = () => ({ type: 'done' });
export const angleValue = value => ({ type: 'angle', value });
export const polarValue = (r, theta) => ({ type: 'polar', r, theta });
export const callableValue = (kind, params, body, source, lib = null) => ({ type: 'callable', kind, params, body, source, lib });

export const zero = value => value?.type === 'exact' ? value.n === '0' : value?.type === 'approximate' && value.value === 0;
export const one = value => value?.type === 'exact' && value.n === '1' && value.d === '1';

const minusOne = exact(-1n);
const zeroVal = exact(0n);

export function isInfinity(value) {
  if (!value) return false;
  if (value.type === 'constant' && value.name === 'infinity') return true;
  return value.type === 'operation' && value.op === '*' && numeric(value.left) && !zero(value.left) && isInfinity(value.right);
}

export function infinitySign(value) {
  if (value.type === 'constant' && value.name === 'infinity') return 1;
  return (real(value.left) < 0 ? -1 : 1) * infinitySign(value.right);
}

export function makeComplex(re, im) {
  if (zero(im)) return re;
  const neg = im.type === 'exact' ? BigInt(im.n) < 0n : im.value < 0;
  const absIm = neg ? arithmetic('*', minusOne, im) : im;
  const imagBase = one(absIm) ? constant('i') : operation('*', absIm, constant('i'));
  if (zero(re)) {
    if (!neg) return imagBase;
    return one(absIm) ? operation('*', minusOne, constant('i')) : operation('*', im, constant('i'));
  }
  return operation(neg ? '-' : '+', re, imagBase);
}

export function complexParts(value) {
  if (!value) return null;
  if (numeric(value)) return { re: value, im: zeroVal };
  if (value.type === 'constant' && value.name === 'i') return { re: zeroVal, im: exact(1n) };
  if (value.type !== 'operation') return null;
  const left = complexParts(value.left);
  const right = complexParts(value.right);
  if (!left || !right) return null;
  const add = (a, b) => arithmetic('+', a, b);
  const sub = (a, b) => arithmetic('-', a, b);
  const mul = (a, b) => arithmetic('*', a, b);
  const div = (a, b) => arithmetic('/', a, b);
  switch (value.op) {
    case '+': return { re: add(left.re, right.re), im: add(left.im, right.im) };
    case '-': return { re: sub(left.re, right.re), im: sub(left.im, right.im) };
    case '*': return {
      re: sub(mul(left.re, right.re), mul(left.im, right.im)),
      im: add(mul(left.re, right.im), mul(left.im, right.re)),
    };
    case '/': {
      if ([left.re, left.im, right.re, right.im].some(part => part.type === 'approximate')) {
        const a = real(left.re), b = real(left.im), c = real(right.re), d = real(right.im);
        const numerator = Math.max(Math.abs(a), Math.abs(b));
        const denominator = Math.max(Math.abs(c), Math.abs(d));
        if (!denominator) throw new RangeError('Division by zero.');
        if (!numerator) return { re: approximate(0), im: approximate(0) };
        const x = c / denominator, y = d / denominator, norm = x * x + y * y;
        const scale = component => {
          const ratio = numerator / denominator;
          return approximate(Number.isFinite(ratio) && ratio !== 0 ? component * ratio : component * numerator / denominator);
        };
        return { re: scale((a / numerator * x + b / numerator * y) / norm),
          im: scale((b / numerator * x - a / numerator * y) / norm) };
      }
      const denom = add(mul(right.re, right.re), mul(right.im, right.im));
      if (zero(denom)) throw new RangeError('Division by zero.');
      return {
        re: div(add(mul(left.re, right.re), mul(left.im, right.im)), denom),
        im: div(sub(mul(left.im, right.re), mul(left.re, right.im)), denom),
      };
    }
    case '^': {
      if (!zero(right.im)) return null;
      let exp;
      try { exp = integer(right.re); } catch { return null; }
      if (zero(left.re) && Math.abs(real(left.im)) === 1) exp %= 4n;
      if (exp > 256n || exp < -256n) throw new RangeError('Exact exponent exceeds the size limit.');
      if (exp === 0n) {
        if (zero(left.re) && zero(left.im)) throw new RangeError('Undefined operation.');
        return { re: exact(1n), im: zeroVal };
      }
      let base = left;
      if (exp < 0n) {
        const denom = add(mul(left.re, left.re), mul(left.im, left.im));
        if (zero(denom)) throw new RangeError('Division by zero.');
        base = { re: div(left.re, denom), im: div(mul(minusOne, left.im), denom) };
        exp = -exp;
      }
      let res = { re: exact(1n), im: zeroVal };
      while (exp > 0n) {
        if (exp & 1n) {
          res = {
            re: sub(mul(res.re, base.re), mul(res.im, base.im)),
            im: add(mul(res.re, base.im), mul(res.im, base.re)),
          };
        }
        exp >>= 1n;
        if (exp > 0n) {
          base = {
            re: sub(mul(base.re, base.re), mul(base.im, base.im)),
            im: add(mul(base.re, base.im), mul(base.im, base.re)),
          };
        }
      }
      return res;
    }
    default: return null;
  }
}

// Collect scalar monomial factors without changing the order of distinct
// symbolic factors or cancelling factors that restrict the domain.
function collectProduct(left, right) {
  const factors = [];
  let coefficient = exact(1n), coefficients = 0, repeated = false;
  function collect(value) {
    if (value.op === '*') return collect(value.left) && collect(value.right);
    if (numeric(value) && !value.display) {
      coefficient = arithmetic('*', coefficient, value);
      coefficients++;
      return true;
    }
    const powered = value.op === '^' && value.left.type === 'symbol' && value.right.type === 'exact' &&
      value.right.d === '1' && BigInt(value.right.n) > 0n;
    const base = powered ? value.left : value;
    if (base.type !== 'symbol') return false;
    const exponent = powered ? BigInt(value.right.n) : 1n;
    const previous = factors.at(-1);
    if (previous?.base.name === base.name) {
      previous.exponent += exponent;
      repeated = true;
    } else factors.push({ base, exponent });
    return true;
  }
  if (!collect(left) || !collect(right) || coefficients < 2 && !repeated) return null;
  const monomial = factors.map(({ base, exponent }) => exponent === 1n ? base : operation('^', base, exact(exponent)));
  if (!one(coefficient) || !monomial.length) monomial.unshift(coefficient);
  return monomial.reduce((a, b) => operation('*', a, b));
}

// Remove matching radical squares from a denominator when their real-domain
// restriction is still enforced by a factor in the numerator.
function simplifyRadicalDenominator(numerator, denominator) {
  const radicals = new Set();
  function find(value) {
    if (value.op === '*') { find(value.left); find(value.right); }
    else if (value.type === 'function' && value.name === 'sqrt') radicals.add(JSON.stringify(value));
  }
  find(numerator);
  if (!radicals.size || denominator.type !== 'operation') return denominator;
  function reduce(value) {
    if (value.op === '^' && value.right.type === 'exact' && value.right.n === '2' && value.right.d === '1') {
      const base = value.left;
      const scaled = base.op === '*' && base.left.type === 'exact' && !base.left.display;
      const radical = scaled ? base.right : base;
      if (radical.type === 'function' && radical.name === 'sqrt' && radicals.has(JSON.stringify(radical))) {
        return scaled ? combine('*', arithmetic('^', base.left, value.right), radical.args[0]) : radical.args[0];
      }
    }
    if (!['+', '-', '*'].includes(value.op)) return value;
    const left = reduce(value.left), right = reduce(value.right);
    return left === value.left && right === value.right ? value : combine(value.op, left, right);
  }
  const reduced = reduce(denominator);
  return reduced === denominator ? denominator : collectExactSum(reduced);
}

// Use only exact lower bounds when deciding whether a power's base is
// strictly positive. That keeps cancellations from hiding poles at zero.
function exactLowerBound(value) {
  if (value.type === 'exact' && !value.display) return value;
  if (value.op === '-' && value.right.type === 'exact' && !value.right.display) {
    const left = exactLowerBound(value.left);
    return left && arithmetic('-', left, value.right);
  }
  if (value.op === '+') {
    const left = exactLowerBound(value.left), right = exactLowerBound(value.right);
    return left && right && arithmetic('+', left, right);
  }
  if (value.op === '*' && value.left.type === 'exact' && !value.left.display && BigInt(value.left.n) > 0n) {
    const right = exactLowerBound(value.right);
    return right && arithmetic('*', value.left, right);
  }
  if (value.op === '^' && value.right.type === 'exact' && BigInt(value.right.n) > 0n) {
    const base = exactLowerBound(value.left);
    if (base && BigInt(base.n) >= BigInt(base.d)) return exact(1n);
  }
  return null;
}

function simplifyPowerQuotient(numerator, denominator) {
  const scaled = denominator.op === '*' && denominator.left.type === 'exact' && !denominator.left.display;
  const scale = scaled ? denominator.left : exact(1n);
  const power = scaled ? denominator.right : denominator;
  if (power.op !== '^' || power.right.type !== 'exact' || power.right.d === '1' || zero(scale)) return null;
  const normalizedBase = collectExactSum(power.left);
  const bound = exactLowerBound(normalizedBase);
  const negativeBase = power.left.type === 'exact' && !power.left.display && BigInt(power.left.n) < 0n;
  if (negativeBase ? BigInt(power.right.d) % 2n === 0n : !bound || BigInt(bound.n) <= 0n) return null;
  const base = JSON.stringify(power.left);

  function divide(term) {
    if (term.op === '+' || term.op === '-') {
      const left = divide(term.left), right = divide(term.right);
      return left && right && combine(term.op, left, right);
    }
    const factored = term.op === '*' && term.left.type === 'exact' && !term.left.display;
    const factor = factored ? term.left : exact(1n);
    const value = factored ? term.right : term;
    let exponent;
    let coefficient = arithmetic('/', factor, scale);
    if (value.op === '^' && value.right.type === 'exact' && JSON.stringify(value.left) === base) {
      exponent = value.right;
    } else if (JSON.stringify(value) === base) {
      exponent = exact(1n);
    } else if (value.type === 'exact' && !value.display) {
      coefficient = arithmetic('*', coefficient, value);
      exponent = zeroVal;
    } else return null;
    if (negativeBase && BigInt(exponent.d) % 2n === 0n) return null;
    const difference = arithmetic('-', exponent, power.right);
    const whole = BigInt(difference.n) / BigInt(difference.d);
    if (power.left.type === 'exact' && difference.d !== '1' && whole !== 0n && whole >= -64n && whole <= 64n) {
      coefficient = arithmetic('*', coefficient, arithmetic('^', power.left, exact(whole)));
      return combine('*', coefficient, combine('^', normalizedBase, arithmetic('-', difference, exact(whole))));
    }
    return combine('*', coefficient, combine('^', normalizedBase, difference));
  }

  return divide(numerator);
}

export function combine(op, left, right) {
  if (op === '|') {
    if (right.type === 'boolean') return right.value ? left : undefValue();
    return operation('|', left, right);
  }
  if (left.type === 'matrix' || right.type === 'matrix') return matrixArithmetic(op, left, right);
  if (left.type === 'list' || right.type === 'list') {
    if (left.type === 'list' && right.type === 'list' && left.items.length !== right.items.length) throw new RangeError('List dimensions differ.');
    const effectiveOp = op.startsWith('.') ? op.slice(1) : op;
    const items = left.items ?? right.items;
    return list(items.map((_, i) => combine(effectiveOp, left.items?.[i] ?? left, right.items?.[i] ?? right)));
  }
  const actualOp = op.startsWith('.') ? op.slice(1) : op;
  if (left.type === 'void' || right.type === 'void') return voidValue();
  if (left.type === 'undef' || right.type === 'undef') return undefValue();
  // Arithmetic with a conditional result is defined on the intersection
  // of the original domains, even if the arithmetic simplifies to zero.
  if (['+', '-', '*', '/', '^'].includes(actualOp) && (left.op === '|' || right.op === '|')) {
    const condition = left.op !== '|' ? right.right
      : right.op !== '|' || JSON.stringify(left.right) === JSON.stringify(right.right) ? left.right
        : operation('and', left.right, right.right);
    return combine('|', combine(actualOp, left.op === '|' ? left.left : left,
      right.op === '|' ? right.left : right), condition);
  }
  if (actualOp === '&') {
    if (left.type !== 'string' || right.type !== 'string') throw new TypeError('String concatenation (&) requires two strings.');
    return { type: 'string', value: left.value + right.value };
  }
  if (left.type === 'string' || right.type === 'string') {
    if (left.type === 'string' && right.type === 'string' && ['=', '≠', '<', '≤', '>', '≥'].includes(actualOp)) {
      const cmp = left.value < right.value ? -1 : left.value > right.value ? 1 : 0;
      return truth(({ '=': cmp === 0, '≠': cmp !== 0, '<': cmp < 0, '≤': cmp <= 0, '>': cmp > 0, '≥': cmp >= 0 })[actualOp]);
    }
    throw new TypeError('Expected matching string operands.');
  }
  if (left.type === 'boolean' || right.type === 'boolean') {
    if (left.type === 'boolean' && right.type === 'boolean' && (actualOp === '=' || actualOp === '≠')) {
      return truth(actualOp === '=' ? left.value === right.value : left.value !== right.value);
    }
    throw new TypeError('Expected a numeric or symbolic expression.');
  }
  if (left.type === 'quantity' || right.type === 'quantity') {
    const combined = combineQuantities(actualOp, left, right, arithmetic);
    if (combined) return combined;
  }
  if (isInfinity(left) || isInfinity(right)) {
    const ls = isInfinity(left) ? infinitySign(left) : 0;
    const rs = isInfinity(right) ? infinitySign(right) : 0;
    const infOf = sign => sign > 0 ? constant('infinity') : operation('*', minusOne, constant('infinity'));
    if (['=', '≠', '<', '≤', '>', '≥'].includes(actualOp)) {
      if (ls && rs) {
        const diff = ls - rs;
        return truth(({ '=': diff === 0, '≠': diff !== 0, '<': diff < 0, '≤': diff <= 0, '>': diff > 0, '≥': diff >= 0 })[actualOp]);
      }
      if (ls && numeric(right)) {
        return truth(({ '=': false, '≠': true, '<': ls < 0, '≤': ls < 0, '>': ls > 0, '≥': ls > 0 })[actualOp]);
      }
      if (rs && numeric(left)) {
        return truth(({ '=': false, '≠': true, '<': rs > 0, '≤': rs > 0, '>': rs < 0, '≥': rs < 0 })[actualOp]);
      }
      return operation(actualOp, left, right);
    }
    if (actualOp === '+' || actualOp === '-') {
      const effRs = actualOp === '-' ? -rs : rs;
      if (ls && effRs) return ls === effRs ? infOf(ls) : undefValue();
      if (ls && numeric(right)) return infOf(ls);
      if (effRs && numeric(left)) return infOf(effRs);
    }
    if (actualOp === '*') {
      if ((ls && zero(right)) || (rs && zero(left))) return undefValue();
      if (ls && rs) return infOf(ls * rs);
      if (ls && numeric(right)) return infOf(ls * (real(right) < 0 ? -1 : 1));
      if (rs && numeric(left)) return infOf(rs * (real(left) < 0 ? -1 : 1));
    }
    if (actualOp === '/') {
      if (ls && rs) return undefValue();
      if (rs && numeric(left)) return zeroVal;
      if (ls && numeric(right)) {
        if (zero(right)) throw new RangeError('Division by zero.');
        return infOf(ls * (real(right) < 0 ? -1 : 1));
      }
    }
    if (actualOp === '^') {
      if (ls && numeric(right)) {
        const p = real(right);
        if (p === 0) return exact(1n);
        if (p < 0) return zeroVal;
        return ls > 0 || Number.isInteger(p) ? infOf(ls < 0 && Math.abs(p) % 2 === 1 ? -1 : 1) : undefValue();
      }
      if (numeric(left) && rs) {
        const b = real(left);
        if (b === 1) return exact(1n);
        if (Math.abs(b) > 1) return rs > 0 ? constant('infinity') : zeroVal;
        if (Math.abs(b) < 1 && b >= 0) return rs > 0 ? zeroVal : constant('infinity');
      }
    }
  }
  if (['=', '<', '>', '≤', '≥', '≠'].includes(actualOp)) {
    if (['=', '≠'].includes(actualOp)) {
      const lc = complexParts(left), rc = complexParts(right);
      if (lc && rc && (!zero(lc.im) || !zero(rc.im))) {
        const eq = combine('=', lc.re, rc.re).value && combine('=', lc.im, rc.im).value;
        return truth(actualOp === '=' ? eq : !eq);
      }
    }
    if (!numeric(left) || !numeric(right)) return operation(actualOp, left, right);
    const sign = left.type === 'exact' && right.type === 'exact'
      ? BigInt(left.n) * BigInt(right.d) - BigInt(right.n) * BigInt(left.d)
      : real(left) - real(right);
    const equal = sign === 0 || sign === 0n;
    return truth(({ '=': () => equal, '<': () => sign < 0, '>': () => sign > 0,
      '≤': () => sign <= 0, '≥': () => sign >= 0, '≠': () => !equal })[actualOp]());
  }
  if (actualOp === '/' && right.type === 'operation') {
    const denominator = simplifyRadicalDenominator(left, right);
    if (denominator !== right) return combine('/', left, denominator);
    try {
      const reducedPower = simplifyPowerQuotient(left, right);
      if (reducedPower) return reducedPower;
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
    }
  }
  if (actualOp === '/' && zero(right)) throw new RangeError('Division by zero.');
  if (numeric(left) && numeric(right)) return arithmetic(actualOp, left, right) ?? operation(actualOp, left, right);

  // Complex scalar arithmetic (exact & approximate) when both sides are complex numbers.
  if (['+', '-', '*', '/', '^'].includes(actualOp)) {
    const lc = complexParts(left), rc = complexParts(right);
    if (lc && rc) {
      const resolved = complexParts(operation(actualOp, left, right));
      if (resolved) return makeComplex(resolved.re, resolved.im);
    }
  }

  // Collect like terms so p-p/6 becomes 5*p/6 and 2*x+3*x becomes 5*x.
  if (['+', '-'].includes(actualOp)) {
    const leftIsProduct = left.type === 'operation' && left.op === '*' && numeric(left.left);
    const leftIsQuotient = !leftIsProduct && left.type === 'operation' && left.op === '/' &&
      numeric(left.right) && !zero(left.right);
    const leftBase = leftIsProduct ? left.right : leftIsQuotient ? left.left : left;
    const leftCoefficient = leftIsProduct ? left.left
      : leftIsQuotient ? combine('/', exact(1n), left.right) : exact(1n);
    let rightBase = null, rightCoefficient = null;
    if (right.type === 'operation' && right.op === '*' && numeric(right.left)) {
      rightBase = right.right;
      rightCoefficient = right.left;
    } else if (right.type === 'operation' && right.op === '/' && numeric(right.right) && !zero(right.right)) {
      rightBase = right.left;
      rightCoefficient = combine('/', exact(1n), right.right);
    }
    if (rightBase && JSON.stringify(leftBase) === JSON.stringify(rightBase)) {
      return combine('*', combine(actualOp, leftCoefficient, rightCoefficient), leftBase);
    }
    if ((leftIsProduct || leftIsQuotient) && JSON.stringify(leftBase) === JSON.stringify(right)) {
      return combine('*', combine(actualOp, leftCoefficient, exact(1n)), leftBase);
    }
    if (JSON.stringify(left) === JSON.stringify(right)) {
      return actualOp === '+' ? combine('*', exact(2n), left) : zeroVal;
    }
  }
  // Multiply a numeric factor into a fraction so 3*(x^3/3) becomes x^3.
  if (actualOp === '*' && numeric(left) && right.type === 'operation' && right.op === '/' &&
      numeric(right.right) && !zero(right.right)) {
    return combine('*', combine('/', left, right.right), right.left);
  }
  // Normalize signed operands so results print as x-2 and -2*x, never x+-2 or 2/-1.
  const negativeNumber = value => value.type === 'exact' ? BigInt(value.n) < 0n
    : value.type === 'approximate' && value.value < 0;
  const absoluteNumber = value => value.type === 'exact'
    ? exact(BigInt(value.n) < 0n ? -BigInt(value.n) : BigInt(value.n), BigInt(value.d))
    : approximate(Math.abs(value.value));
  if (actualOp === '+' && negativeNumber(right)) return combine('-', left, absoluteNumber(right));
  if (actualOp === '-' && negativeNumber(right)) return combine('+', left, absoluteNumber(right));
  if (actualOp === '+' && negativeNumber(left)) return combine('-', right, absoluteNumber(left));
  if (actualOp === '/' && negativeNumber(right)) {
    return combine('*', minusOne, combine('/', left, absoluteNumber(right)));
  }
  if (actualOp === '-' && zero(left)) return combine('*', minusOne, right);
  if (actualOp === '+' && zero(left)) return right;
  if (['+', '-'].includes(actualOp) && zero(right)) return left;
  if (actualOp === '*' && (zero(left) || zero(right))) return zeroVal;
  if (actualOp === '/' && zero(left)) return zeroVal;
  if (['*', '/'].includes(actualOp) && one(right)) return left;
  if (actualOp === '*' && one(left)) return right;
  if (actualOp === '*' && numeric(left) && right.type === 'operation' && right.op === '*' && numeric(right.left)) {
    return combine('*', combine('*', left, right.left), right.right);
  }
  if (actualOp === '*') {
    const product = collectProduct(left, right);
    if (product) return product;
  }
  if (actualOp === '^' && zero(right)) return exact(1n);
  if (actualOp === '^' && one(right)) return left;
  if (actualOp === '^' && right.type === 'exact' && right.n === '2' && right.d === '1') {
    if (left.type === 'function' && left.name === 'sqrt' && numeric(left.args[0])) return left.args[0];
    const radical = left.op === '/' ? left.left : left.right;
    const coefficient = left.op === '/' ? left.right : left.left;
    if (['*', '/'].includes(left.op) && coefficient.type === 'exact' &&
        radical.type === 'function' && radical.name === 'sqrt' && radical.args[0].type === 'exact') {
      const square = combine('^', coefficient, right);
      return left.op === '/' ? combine('/', radical.args[0], square) : combine('*', square, radical.args[0]);
    }
    if (left.op === '*' && left.right.type === 'constant' && left.right.name === 'i' &&
        left.left.type === 'function' && left.left.name === 'sqrt' && numeric(left.left.args[0])) {
      return combine('*', minusOne, left.left.args[0]);
    }
  }
  if (actualOp === '/' && left.type === 'operation' && left.op === '*' && numeric(left.left) && numeric(right)) {
    return combine('*', combine('/', left.left, right), left.right);
  }
  return operation(actualOp, left, right);
}

// Collect the exact constants in a scalar result while leaving a factored
// expression alone when distributing would only make it longer.
// Extract a guaranteed common power through products and sums. Opaque
// functions and divisions keep their original domains and are left intact.
function extractPower(value, variable) {
  const sameVariable = node => node.type === 'symbol' && node.name === variable.name;
  if (sameVariable(value)) return { exponent: 1n, rest: exact(1n) };
  if (value.op === '^' && sameVariable(value.left) && value.right.type === 'exact' &&
      value.right.d === '1' && BigInt(value.right.n) > 0n) {
    return { exponent: BigInt(value.right.n), rest: exact(1n) };
  }
  if (!['+', '-', '*'].includes(value.op)) return { exponent: 0n, rest: value };
  const a = extractPower(value.left, variable), b = extractPower(value.right, variable);
  if (!a.exponent && !b.exponent) return { exponent: 0n, rest: value };
  if (value.op === '*') return { exponent: a.exponent + b.exponent, rest: combine('*', a.rest, b.rest) };
  const exponent = a.exponent < b.exponent ? a.exponent : b.exponent;
  const remaining = ({ exponent: power, rest }) => power === exponent
    ? rest : combine('*', combine('^', variable, exact(power - exponent)), rest);
  return { exponent, rest: combine(value.op, remaining(a), remaining(b)) };
}

function cancelGuardedPowers(value, condition) {
  if (value.op !== '/') return value;
  const variables = new Map();
  function read(test) {
    if (test.op === 'and') { read(test.left); read(test.right); }
    if (test.op !== '≠') return;
    const variable = zero(test.right) ? test.left : zero(test.left) ? test.right : null;
    if (variable?.type === 'symbol') variables.set(variable.name, variable);
  }
  read(condition);
  let { left: numerator, right: denominator } = value;
  let changed = false;
  for (const variable of variables.values()) {
    const from = extractPower(numerator, variable), to = extractPower(denominator, variable);
    if (!from.exponent || !to.exponent) continue;
    const difference = from.exponent - to.exponent;
    numerator = difference > 0n ? combine('*', combine('^', variable, exact(difference)), from.rest) : from.rest;
    denominator = difference < 0n ? combine('*', combine('^', variable, exact(-difference)), to.rest) : to.rest;
    changed = true;
  }
  return changed ? combine('/', collectExactSum(numerator), collectExactSum(denominator)) : value;
}

export function collectExactSum(value) {
  if (value.op === '|') return combine('|', collectExactSum(cancelGuardedPowers(value.left, value.right)), value.right);
  if (!['+', '-', '*'].includes(value.op)) return value;
  const sums = new Map();
  let total = zeroVal, constants = 0, combined = false;

  function closed(node) {
    if (node.type === 'exact') return !node.display;
    if (node.type === 'constant') return ['pi', 'e'].includes(node.name);
    if (node.type === 'function') return ['ln', 'log', 'sqrt', 'sin', 'cos', 'tan'].includes(node.name) && node.args.every(closed);
    return node.type === 'operation' && ['+', '-', '*', '/', '^'].includes(node.op) && closed(node.left) && closed(node.right);
  }

  function collect(term, scale) {
    const { op, left, right } = term;
    if (op === '+' || op === '-') {
      collect(left, scale);
      collect(right, op === '-' ? arithmetic('*', minusOne, scale) : scale);
    } else if (op === '*' && left.type === 'exact') {
      collect(right, arithmetic('*', scale, left));
    } else if (op === '*' && right.type === 'exact') {
      collect(left, arithmetic('*', scale, right));
    } else if (term.type === 'exact') {
      total = arithmetic('+', total, arithmetic('*', scale, term));
      constants++;
    } else {
      const key = JSON.stringify(term);
      const existing = sums.get(key);
      if (existing) {
        existing.scale = arithmetic('+', existing.scale, scale);
        combined = true;
      } else sums.set(key, { term, scale });
    }
  }

  function totalReal(node) {
    if (node.type === 'exact') return !node.display;
    if (node.type === 'symbol') return true;
    if (node.type === 'function' && ['sin', 'cos'].includes(node.name)) return node.args.every(totalReal);
    if (['+', '-', '*'].includes(node.op)) return totalReal(node.left) && totalReal(node.right);
    if (node.op === '^') return totalReal(node.left) && node.right.type === 'exact' &&
      node.right.d === '1' && BigInt(node.right.n) > 0n;
    return node.op === '/' && totalReal(node.left) && node.right.type === 'exact' && !zero(node.right);
  }

  if (value.op === '+') {
    for (const [factor, product] of [[value.left, value.right], [value.right, value.left]]) {
      if (product.op !== '*' || !totalReal(factor) || numeric(factor)) continue;
      for (const [term, coefficient] of [[product.left, product.right], [product.right, product.left]]) {
        if (closed(coefficient) && JSON.stringify(term) === JSON.stringify(factor)) {
          return combine('*', factor, combine('+', exact(1n), coefficient));
        }
      }
    }
  }
  if (!closed(value) && !totalReal(value)) return value;
  try {
    collect(value, exact(1n));
    if (constants < 2 && !combined) return value;
    let result;
    for (const { term, scale } of [...sums.values(), { term: exact(1n), scale: total }]) {
      if (zero(scale)) continue;
      const negative = BigInt(scale.n) < 0n;
      const magnitude = negative ? arithmetic('*', minusOne, scale) : scale;
      const contribution = combine('*', magnitude, term);
      result = result ? combine(negative ? '-' : '+', result, contribution)
        : negative ? combine('*', minusOne, contribution) : contribution;
    }
    return result ?? zeroVal;
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return value;
  }
}

export function squareRoot(value, complex = false) {
  const c = !numeric(value) ? complexParts(value) : null;
  if (c && !zero(c.im)) {
    if (!complex) throw new RangeError('Result is outside the real number domain.');
    const a = real(c.re), b = real(c.im);
    if (c.re.type === 'exact' && c.im.type === 'exact') {
      try {
        const modulus = squareRoot(combine('+', combine('*', c.re, c.re), combine('*', c.im, c.im)));
        if (modulus.type === 'exact') {
          const re = squareRoot(combine('/', combine('+', modulus, c.re), exact(2n)));
          const im = squareRoot(combine('/', combine('-', modulus, c.re), exact(2n)));
          if (re.type === 'exact' && im.type === 'exact') return makeComplex(re, b < 0 ? combine('*', minusOne, im) : im);
        }
      } catch (error) { if (!(error instanceof RangeError)) throw error; }
    }
    const scale = Math.max(Math.abs(a), Math.abs(b));
    const dominant = Math.sqrt(scale) * Math.sqrt((Math.hypot(a / scale, b / scale) + Math.abs(a) / scale) / 2);
    const minor = (Math.abs(b) / dominant) / 2;
    const re = a >= 0 ? dominant : minor;
    const im = Math.sign(b) * (a >= 0 ? minor : dominant);
    return makeComplex(approximate(re), approximate(im));
  }
  if (!numeric(value)) return { type: 'function', name: 'sqrt', args: [value] };
  if (value.type === 'approximate' && value.value >= 0) return approximate(Math.sqrt(value.value));
  if ((value.type === 'exact' && BigInt(value.n) < 0n) || (value.type === 'approximate' && value.value < 0)) {
    if (!complex) throw new RangeError('Result is outside the real number domain.');
    return combine('*', squareRoot(combine('*', minusOne, value)), constant('i'));
  }
  const n = integerSquareRoot(BigInt(value.n)), d = integerSquareRoot(BigInt(value.d));
  if (n * n === BigInt(value.n) && d * d === BigInt(value.d)) return exact(n, d);
  if (value.n.length <= 12 && value.d.length <= 12) {
    const splitSquares = x => factorInteger(BigInt(x)).reduce(([outside, inside], [prime, power]) =>
      [outside * prime ** (power / 2n), inside * prime ** (power % 2n)], [1n, 1n]);
    const [on, inn] = splitSquares(value.n), [od, ind] = splitSquares(value.d);
    if (on !== 1n || od !== 1n) {
      return operation('*', exact(on, od), { type: 'function', name: 'sqrt', args: [exact(inn, ind)] });
    }
  }
  return { type: 'function', name: 'sqrt', args: [value] };
}

export function approximateValue(value, evaluateFunction) {
  if (numeric(value)) {
    const converted = approximate(real(value));
    return value.display ? { ...converted, display: value.display } : converted;
  }
  if (value.type === 'constant') {
    if (value.name === 'pi') return approximate(Math.PI);
    if (value.name === 'e') return approximate(Math.E);
  }
  const convert = child => approximateValue(child, evaluateFunction);
  if (value.type === 'quantity') return { type: 'quantity', value: convert(value.value), units: value.units };
  if (value.type === 'polar') return polarValue(convert(value.r), convert(value.theta));
  if (value.type === 'angle') return angleValue(convert(value.value));
  if (value.type === 'operation') {
    const left = convert(value.left), right = convert(value.right);
    if (['and', 'or', 'xor', 'nand', 'nor', '⇒', '⇔', '|'].includes(value.op)) return operation(value.op, left, right);
    return combine(value.op, left, right);
  }
  if (value.type === 'list') return list(value.items.map(convert));
  if (value.type === 'matrix') return matrix(value.rows.map(row => row.map(convert)));
  if (value.type === 'function') {
    const result = evaluateFunction(value.name, value.args.map(convert), value.radians);
    return value.radians && result.type === 'function' ? { ...result, radians: true } : result;
  }
  return value;
}

function formatFloat(num, digits, settings) {
  const disp = settings?.displayDigits;
  if (typeof disp === 'string') {
    if (disp.startsWith('fix')) {
      const places = Number(disp.slice(3));
      const str = num.toFixed(places);
      return str === '-0.' + '0'.repeat(places) || str === '-0' ? str.slice(1) : str;
    }
    if (disp.startsWith('float') && disp.length > 5) digits = Number(disp.slice(5));
  }
  const expMode = settings?.expFormat;
  if (expMode === 'scientific' && num !== 0) {
    return num.toExponential(Math.max(0, digits - 1)).replace(/e([+-])/, 'e$1');
  }
  if (expMode === 'engineering' && num !== 0) {
    const abs = Math.abs(num);
    const exp3 = Math.floor(Math.log10(abs) / 3) * 3;
    const mantissa = num / 10 ** exp3;
    const text = Number(mantissa.toPrecision(digits)).toString();
    return exp3 === 0 ? text : text + 'e' + (exp3 > 0 ? '+' : '') + exp3;
  }
  return Number(num.toPrecision(digits)).toString();
}

function formatDms(degValue, digits) {
  const sign = degValue < 0 ? '-' : '';
  const abs = Math.abs(degValue);
  let d = Math.floor(abs + 1e-12);
  const remMin = Math.max(0, (abs - d) * 60);
  let m = Math.floor(remMin + 1e-10);
  let s = Math.max(0, (remMin - m) * 60);
  if (Math.abs(s - 60) < 1e-7) { s = 0; m += 1; }
  let secStr = Number(s.toFixed(Math.min(6, Math.max(0, digits - 4)))).toString();
  if (Number(secStr) >= 60) { secStr = '0'; m += 1; }
  if (m >= 60) { m -= 60; d += 1; }
  return `${sign}${d}°${m}′${secStr}″`;
}

const precedence = { '→': 1, '|': 1, '⇔': 2, '⇒': 2, xor: 3, nor: 3, nand: 3, or: 3, and: 4, '=': 5, '<': 5, '>': 5, '≤': 5, '≥': 5, '≠': 5, '+': 10, '-': 10, '.+': 10, '.-': 10, '*': 20, '/': 20, '.*': 20, './': 20, '&': 25, '^': 40, '.^': 40 };

export function format(value, digits = 12, min = 0, preserveType = false, settings = null) {
  const child = (item, binding = 0) => format(item, digits, binding, preserveType, settings);
  switch (value.type) {
    case 'void': return '_';
    case 'undef': return 'undef';
    case 'done': return 'Done';
    case 'callable': return value.kind === 'prgm' ? 'Prgm' : 'Func';
    case 'angle': return '∠' + child(value.value, 50);
    case 'polar': return '(' + child(value.r, 0) + '∠' + child(value.theta, 0) + ')';
    case 'quantity': {
      const vText = child(value.value, 20);
      const uText = formatUnits(value.units);
      return vText + '*' + uText;
    }
    case 'exact': {
      const base = value.base ?? (value.d === '1' && settings?.base === 'binary' ? 2 : value.d === '1' && settings?.base === 'hex' ? 16 : 10);
      if (value.d === '1' && base === 2) {
        return '0b' + BigInt.asUintN(64, BigInt(value.n)).toString(2);
      }
      if (value.d === '1' && base === 16) {
        return '0h' + BigInt.asUintN(64, BigInt(value.n)).toString(16).toUpperCase();
      }
      if (value.display === 'dms') return formatDms(real(value), digits);
      const text = value.d === '1' ? value.n : value.n + '/' + value.d;
      if (value.display === 'deg') return text + '°';
      return (value.d !== '1' && min >= 20) || (value.n.startsWith('-') && min >= 30) ? '(' + text + ')' : text;
    }
    case 'approximate': {
      if (value.display === 'dms') return formatDms(value.value, digits);
      let text = formatFloat(value.value, digits, settings);
      if (preserveType && !/[.e]/.test(text)) text += '.';
      if (value.display === 'deg') return text + '°';
      return value.value < 0 && min >= 30 ? '(' + text + ')' : text;
    }
    case 'symbol': return value.name;
    case 'constant': return value.name === 'infinity' ? '∞' : value.name;
    case 'boolean': return String(value.value);
    case 'string': return JSON.stringify(value.value);
    case 'list': return '{' + value.items.map(item => child(item)).join(', ') + '}';
    case 'matrix': return '[' + value.rows.map(row => row.map(item => child(item)).join(', ')).join('; ') + ']';
    case 'function': return value.name + '(' + value.args.map(arg => child(arg)).join(', ') + ')';
    case 'operation': {
      const { op, left, right } = value;
      if (op === '*' && left.type === 'exact' && left.n === '-1' && left.d === '1') {
        const negated = '-' + child(right, 30);
        return min > 30 ? '(' + negated + ')' : negated;
      }
      if (op === 'not') {
        const inner = 'not ' + child(right, 5);
        return 4 < min ? '(' + inner + ')' : inner;
      }
      const level = precedence[op] ?? 10;
      const wordOps = ['and', 'or', 'xor', 'nand', 'nor'];
      const separator = wordOps.includes(op) ? ' ' + op + ' ' : op;
      const text = child(left, level + Number(op === '^' || op === '.^')) + separator +
        child(right, level + Number(!['^', '.^', '+', '*'].includes(op) || (op === '*' && right.op === '/')));
      return level < min ? '(' + text + ')' : text;
    }
    default: throw new TypeError('Unknown result type.');
  }
}
