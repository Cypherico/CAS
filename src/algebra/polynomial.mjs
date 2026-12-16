import { approximate, exact, gcd, integer, numeric } from '../core/numbers.mjs';
import { approximateComplexRoots } from './complex-polynomial.mjs';
import { clearDenominators, isolateRealRoots, polynomialGcd, polynomialQuotient, rationalRoot } from './integer-polynomial.mjs';
import { approximateValue, combine, complexParts, constant, list, operation, squareRoot, symbol, truth, zero } from '../core/values.mjs';

const z = exact(0n), unit = exact(1n), minus = value => combine('*', exact(-1n), value);
const trim = coefficients => {
  while (coefficients.length > 1 && zero(coefficients.at(-1))) coefficients.pop();
  return coefficients;
};
function multiply(left, right) {
  if (left.every(zero) || right.every(zero)) return [z];
  if (left.length + right.length > 66) throw new RangeError('Polynomial degree exceeds 64.');
  const result = Array(left.length + right.length - 1).fill(z);
  for (const [i, a] of left.entries()) {
    for (const [j, b] of right.entries()) result[i+j] = combine('+', result[i+j], combine('*', a, b));
  }
  return trim(result);
}

function coefficients(value, variable, complex = false, symbolic = false) {
  if (value.type === 'exact' || complex && complexParts(value)) return [value];
  if (value.type === 'symbol' && value.name === variable.name) return [z, unit];
  if (symbolic) {
    if (value.type === 'symbol' || value.type === 'constant' && ['pi', 'e'].includes(value.name)) return [value];
    if (value.type === 'function' && ['sqrt', 'ln', 'log', 'exp', 'sin', 'cos', 'arctan', 'abs'].includes(value.name) &&
        value.args.every(arg => coefficients(arg, variable, complex, symbolic).length === 1)) return [value];
  }
  if (value.type !== 'operation') throw new TypeError('Expected a polynomial with exact rational coefficients.');
  const { op } = value;
  const a = coefficients(value.left, variable, complex, symbolic);
  const b = coefficients(value.right, variable, complex, symbolic);
  if (op === '+' || op === '-') return add(op, a, b);
  if (op === '*') return multiply(a, b);
  if (op === '/' && b.length === 1) return a.map(c => combine('/', c, b[0]));
  if (op === '^' && b.length === 1) return power(a, integer(b[0]));
  throw new TypeError('Expected a polynomial with exact rational coefficients.');
}

function add(op, left, right) {
  return trim(Array.from({ length: Math.max(left.length, right.length) },
    (_, i) => combine(op, left[i] ?? z, right[i] ?? z)));
}

function power(base, exponent) {
  if (exponent < 0n || exponent > 64n) throw new RangeError('Polynomial exponent must be between 0 and 64.');
  let result = [unit];
  for (let e = exponent; e > 0n; e /= 2n) {
    if (e % 2n) result = multiply(result, base);
    if (e > 1n) base = multiply(base, base);
  }
  return result;
}

// A simplified rational expression still has its original domain. Carry the
// zero sets of divisors separately, including divisors inverted by division.
function rationalCoefficients(value, variable, complex = false, symbolic = false) {
  if (value.type === 'exact' || value.type === 'symbol' || complex && complexParts(value) ||
      symbolic && value.type === 'constant' && ['pi', 'e'].includes(value.name)) {
    return { n: coefficients(value, variable, complex, symbolic), d: [unit], excluded: [] };
  }
  if (value.type !== 'operation' || !['+', '-', '*', '/', '^'].includes(value.op)) {
    throw new TypeError('Expected a rational polynomial expression.');
  }
  const a = rationalCoefficients(value.left, variable, complex, symbolic);
  const b = rationalCoefficients(value.right, variable, complex, symbolic);
  const excluded = [...a.excluded, ...b.excluded];
  switch (value.op) {
    case '+': case '-': return {
      n: add(value.op, multiply(a.n, b.d), multiply(b.n, a.d)), d: multiply(a.d, b.d), excluded,
    };
    case '*': return { n: multiply(a.n, b.n), d: multiply(a.d, b.d), excluded };
    case '/':
      if (b.n.every(zero)) throw new RangeError('Division by zero.');
      if (b.n.length > 1 || symbolic && !numeric(b.n[0])) excluded.push(b.n);
      return { n: multiply(a.n, b.d), d: multiply(a.d, b.n), excluded };
    case '^': {
      if (b.n.length !== 1 || b.d.length !== 1) throw new TypeError('Expected a constant integer exponent.');
      const exponent = integer(combine('/', b.n[0], b.d[0]));
      if (exponent < 0n) {
        if (a.n.every(zero)) throw new RangeError('Division by zero.');
        if (a.n.length > 1 || symbolic && !numeric(a.n[0])) excluded.push(a.n);
        return { n: power(a.d, -exponent), d: power(a.n, -exponent), excluded };
      }
      if (exponent === 0n && (a.n.length > 1 || symbolic && !numeric(a.n[0]))) excluded.push(a.n);
      return { n: power(a.n, exponent), d: power(a.d, exponent), excluded };
    }
  }
}

function divideCoefficients(dividend, divisor) {
  if (divisor.every(zero)) throw new RangeError('Division by zero polynomial.');
  const remainder = [...dividend];
  const quotient = Array(Math.max(1, dividend.length - divisor.length + 1)).fill(z);
  for (let i = dividend.length - divisor.length; i >= 0; i--) {
    const factor = combine('/', remainder[i + divisor.length - 1], divisor.at(-1));
    quotient[i] = factor;
    for (const [j, coefficient] of divisor.entries()) {
      remainder[i + j] = combine('-', remainder[i + j], combine('*', factor, coefficient));
    }
  }
  return { quotient: trim(quotient), remainder: trim(remainder) };
}

// The first nonzero Taylor coefficient fixes the sign on each side.
export function rationalSideSign(value, variable, point, side) {
  try {
    const { n, d } = rationalCoefficients(value, variable);
    function signOf(terms) {
      let orientation = 1;
      while (terms.length) {
        let at = terms.at(-1);
        const quotient = [];
        for (let i = terms.length - 2; i >= 0; i--) {
          quotient[i] = at;
          at = combine('+', terms[i], combine('*', at, point));
        }
        if (!zero(at)) return orientation * (BigInt(at.n) < 0n ? -1 : 1);
        terms = quotient;
        orientation *= side;
      }
      return 0;
    }
    if (point.type !== 'exact') return null;
    return signOf(n) * signOf(d);
  } catch (error) {
    if (error instanceof TypeError || error instanceof RangeError) return null;
    throw error;
  }
}

// A finite set of excluded polynomial zeros cannot affect a limit at infinity.
export function rationalLimitAtInfinity(value, variable, direction) {
  try {
    return exactCoefficients(value, rational => {
      const { n, d } = rationalCoefficients(rational, variable);
      const degree = n.length - d.length;
      if (degree < 0 || n.every(zero)) return z;
      const ratio = combine('/', n.at(-1), d.at(-1));
      if (degree === 0) return ratio;
      const negative = (BigInt(ratio.n) < 0n) !== (direction < 0 && degree % 2 === 1);
      return negative ? minus(constant('infinity')) : constant('infinity');
    });
  } catch (error) {
    if (error instanceof TypeError || error instanceof RangeError) return null;
    throw error;
  }
}

export function rationalForm(name, value, variable) {
  let { n, d } = rationalCoefficients(value, variable);
  if (n.every(zero)) return name === 'getdenom' ? unit : z;
  const common = polynomialGcd(clearDenominators(n), clearDenominators(d));
  if (common.length > 1) {
    const divisor = common.map(value => exact(value));
    n = divideCoefficients(n, divisor).quotient;
    d = divideCoefficients(d, divisor).quotient;
  }
  // Produce a primitive integer pair and keep the denominator leading coefficient positive.
  const scale = [...n, ...d].reduce((total, item) => {
    const denominator = BigInt(item.d);
    return total / gcd(total, denominator) * denominator;
  }, 1n);
  const whole = item => BigInt(item.n) * (scale / BigInt(item.d));
  const divisor = [...n, ...d].reduce((total, item) => gcd(total, whole(item)), 0n);
  const normal = item => exact(whole(item) / (d.at(-1).n.startsWith('-') ? -divisor : divisor));
  n = n.map(normal);
  d = d.map(normal);
  const denominator = fromCoefficients(d, variable);
  if (name === 'getdenom') return denominator;
  if (name === 'getnum') return fromCoefficients(n, variable);
  if (name === 'propfrac') {
    const { quotient, remainder } = divideCoefficients(n, d);
    return combine('+', fromCoefficients(quotient, variable),
      combine('/', fromCoefficients(remainder, variable), denominator));
  }
  return combine('/', fromCoefficients(n, variable), denominator);
}

function fromCoefficients(p, variable) {
  let result = z;
  for (let i = p.length - 1; i >= 0; i--) {
    if (zero(p[i])) continue;
    const base = i === 0 ? unit : i === 1 ? variable : combine('^', variable, exact(BigInt(i)));
    const negative = p[i].type === 'exact' && p[i].n.startsWith('-');
    const term = i === 0 ? (negative ? minus(p[i]) : p[i]) : combine('*', negative ? minus(p[i]) : p[i], base);
    result = zero(result) && negative ? minus(term) : combine(negative ? '-' : '+', result, term);
  }
  return result;
}

function smallDegreeRoots(p, complex) {
  if (p.length === 2) return [combine('/', minus(p[0]), p[1])];
  const [c, b, a] = p;
  const discriminant = combine('-', combine('*', b, b), combine('*', exact(4n), combine('*', a, c)));
  if (!complex && discriminant.n.startsWith('-')) return [];
  const denominator = combine('*', exact(2n), a);
  if (zero(discriminant)) return [combine('/', minus(b), denominator)];
  const root = squareRoot(discriminant, complex);
  const signs = a.n.startsWith('-') ? ['+', '-'] : ['-', '+'];
  return signs.map(op => combine('/', combine(op, minus(b), root), denominator));
}

// Prove signs for exact constants without turning roundoff near zero into
// a proof about the leading coefficient or discriminant.
function knownSign(value) {
  if (value.type === 'exact') return compareRational(value, z);
  if (value.type === 'constant' && ['e', 'pi'].includes(value.name)) return 1;
  if (value.type === 'function') {
    const [argument, base] = value.args;
    if (['ln', 'log'].includes(value.name) && argument.type === 'exact' && compareRational(argument, z) > 0) {
      const sign = compareRational(argument, unit);
      if (!base) return sign;
      if (base.type === 'exact' && compareRational(base, z) > 0 && compareRational(base, unit)) {
        return sign * compareRational(base, unit);
      }
    }
    if (value.name === 'exp') return 1;
    if (value.name === 'sqrt') {
      const sign = knownSign(argument);
      return sign !== null && sign >= 0 ? sign : null;
    }
  }
  if (!['+', '-', '*', '/', '^'].includes(value.op)) return null;
  const left = knownSign(value.left), right = knownSign(value.right);
  if (left === null || right === null) return null;
  if (value.op === '*') return left * right;
  if (value.op === '/') return right ? left * right : null;
  if (value.op === '^') {
    if (left > 0) return 1;
    if (!left && right > 0) return 0;
    if (left < 0 && value.right.type === 'exact' && value.right.d === '1') return BigInt(value.right.n) % 2n ? -1 : 1;
    return null;
  }
  const adjusted = value.op === '-' ? -right : right;
  return !left || !adjusted || left === adjusted ? left || adjusted : null;
}

function symbolicQuadratic(value, variable) {
  if (value.op !== '=') return null;
  const p = coefficients(combine('-', value.left, value.right), variable, false, true);
  if (p.length !== 3 || zero(p[2])) return null;
  const [c, b, a] = p;
  const center = combine('/', minus(b), combine('*', exact(2n), a));
  const radicand = zero(center) ? combine('/', minus(c), a)
    : c.type === 'exact' && BigInt(c.n) < 0n
      ? combine('+', combine('^', center, exact(2n)), combine('/', minus(c), a))
      : combine('-', combine('^', center, exact(2n)), combine('/', c, a));
  const sign = knownSign(radicand);
  const nonnegative = sign === null ? combine('≥', radicand, z) : truth(sign >= 0);
  const join = (op, left, right) => {
    if (left.type === 'boolean') return left.value === (op === 'and') ? right : left;
    if (right.type === 'boolean') return right.value === (op === 'and') ? left : right;
    return operation(op, left, right);
  };
  let quadratic = truth(false);
  if (nonnegative.type !== 'boolean' || nonnegative.value) {
    const root = squareRoot(radicand);
    const branches = zero(root) ? operation('=', variable, center) : operation('or',
      operation('=', variable, combine('-', center, root)),
      operation('=', variable, combine('+', center, root)));
    quadratic = join('and', nonnegative, branches);
  }
  const leadingSign = knownSign(a);
  if (leadingSign) return quadratic;
  let linear = truth(false);
  if (!zero(b)) linear = join('and', combine('≠', b, z), operation('=', variable, combine('/', minus(c), b)));
  const identity = join('and', combine('=', b, z), combine('=', c, z));
  return join('or', join('and', combine('≠', a, z), quadratic),
    join('and', combine('=', a, z), join('or', linear, identity)));
}

export function clearSymbolicDivisors(equation, variable) {
  if (equation.op !== '=') return null;
  const { n, excluded } = rationalCoefficients(combine('-', equation.left, equation.right), variable, false, true);
  if (!excluded.length) return null;
  // A higher-degree binomial can still be inverted as a single power.
  if (n.length > 3 && n.slice(1, -1).some(coefficient => !zero(coefficient))) return null;
  return {
    equation: operation('=', fromCoefficients(n, variable), z),
    conditions: excluded.map(factor => combine('≠', fromCoefficients(factor, variable), z)),
  };
}

export function eliminatePolynomialPair(equations, variable) {
  if (equations.some(eq => eq.op !== '=')) return null;
  const polys = equations.map(eq => coefficients(combine('-', eq.left, eq.right), variable, false, true));
  if (polys.some(p => p.length > 3)) return null;
  const [p, q] = polys.sort((a, b) => b.length - a.length);
  if (q.length === 1) return q[0];
  const [c, b, a] = p, [f, e, d] = q;
  const product = (u, v) => combine('*', u, v);
  const difference = (u, v) => combine('-', u, v);
  const square = u => combine('^', u, exact(2n));
  if (!a) return difference(product(b, f), product(c, e));
  if (!d) return combine('+', difference(product(a, square(f)), product(b, product(e, f))), product(c, square(e)));
  const constantDifference = difference(product(a, f), product(c, d));
  const linearDifference = difference(product(a, e), product(b, d));
  const remainingDifference = difference(product(b, f), product(c, e));
  if (zero(linearDifference) || zero(remainingDifference)) return constantDifference;
  return difference(square(constantDifference), product(linearDifference, remainingDifference));
}

function getRationalRoots(input) {
  const roots = [];
  let remainder = input;
  while (remainder.length > 1) {
    const root = rationalRoot(remainder);
    if (!root) break;
    const last = roots.find(item => item.root.n === root.n && item.root.d === root.d);
    if (last) last.multiplicity++;
    else roots.push({ root, multiplicity: 1 });
    remainder = polynomialQuotient(remainder, [-BigInt(root.n), BigInt(root.d)]);
  }
  return { roots, remainder };
}

function compareRational(a, b) {
  const difference = BigInt(a.n) * BigInt(b.d) - BigInt(b.n) * BigInt(a.d);
  return difference < 0n ? -1 : Number(difference > 0n);
}

function evaluateReal(value) {
  const approximateResult = approximateValue(value, (name, [arg]) => squareRoot(arg));
  return approximateResult.type === 'approximate' ? approximateResult.value : NaN;
}

function binomialRealRoots(p) {
  const degree = p.length - 1;
  if (p.slice(1, -1).some(Boolean)) return null;
  const ratio = exact(-p[0], p.at(-1));
  const negative = ratio.n.startsWith('-');
  const magnitude = negative ? minus(ratio) : ratio;
  const positiveRoot = combine('^', magnitude, exact(1n, BigInt(degree)));
  if (degree % 2) return [negative ? minus(positiveRoot) : positiveRoot];
  return negative ? [] : [minus(positiveRoot), positiveRoot];
}

function rootsOf(input, complex, mode) {
  if (input.length <= 1) return { roots: [], unresolved: null };
  if (input.length <= 3) return { roots: smallDegreeRoots(input.map(n => exact(n)), complex), unresolved: null };
  const { roots: rational, remainder } = getRationalRoots(input);
  const roots = rational.map(({ root }) => root);
  if (remainder.length <= 1) return { roots, unresolved: null };
  if (remainder.length <= 3) {
    roots.push(...smallDegreeRoots(remainder.map(n => exact(n)), complex));
    return { roots, unresolved: null };
  }
  if (!complex) {
    const binomial = binomialRealRoots(remainder);
    if (binomial) return { roots: [...roots, ...binomial], unresolved: null };
    const realRoots = isolateRealRoots(remainder);
    if (mode === 'exact' && realRoots.length) return { roots, unresolved: remainder };
    roots.push(...realRoots.map(approximate));
    return { roots, unresolved: null };
  }
  if (mode !== 'exact') {
    const complexRoots = approximateComplexRoots(remainder);
    if (complexRoots) {
      complexRoots.sort(([ar, ai], [br, bi]) => ar - br || ai - bi);
      for (const [re, im] of complexRoots) {
        const realPart = approximate(re);
        if (im === 0) roots.push(realPart);
        else {
          const imaginaryPart = combine('*', approximate(Math.abs(im)), constant('i'));
          roots.push(combine(im < 0 ? '-' : '+', realPart, imaginaryPart));
        }
      }
      return { roots, unresolved: null };
    }
  }
  return { roots, unresolved: remainder };
}

function factorPolynomial(p, variable) {
  if (p.length <= 2) return fromCoefficients(p, variable);
  const { roots, remainder } = getRationalRoots(clearDenominators(p));
  if (!roots.length) return fromCoefficients(p, variable);
  roots.sort((a, b) => compareRational(a.root, b.root));
  let result = p.at(-1);
  for (const { root, multiplicity } of roots) {
    const factor = combine(root.n.startsWith('-') ? '+' : '-', variable, root.n.startsWith('-') ? minus(root) : root);
    const powered = multiplicity === 1 ? factor : operation('^', factor, exact(BigInt(multiplicity)));
    result = combine('*', result, powered);
  }
  if (remainder.length > 1) {
    const monic = remainder.map(n => exact(n, remainder.at(-1)));
    result = combine('*', result, fromCoefficients(monic, variable));
  }
  return result;
}

function factorWithParameter(value, variable) {
  const polynomial = coefficients(value, variable, false, true);
  const parameters = new Set();
  function visit(item) {
    if (item.type === 'operation') { visit(item.left); visit(item.right); }
    if (item.type === 'symbol' && item.name !== variable.name) parameters.add(item.name);
  }
  visit(value);
  if (parameters.size !== 1) {
    const multiplicity = polynomial.findIndex(term => !zero(term));
    if (multiplicity < 1) return value;
    return combine('*', combine('^', variable, exact(BigInt(multiplicity))),
      fromCoefficients(polynomial.slice(multiplicity), variable));
  }
  const parameter = symbol([...parameters][0]);
  const normalize = item => fromCoefficients(coefficients(item, parameter), parameter);
  let terms = trim(polynomial.map(normalize));
  const degree = terms.length - 1;
  if (degree < 2 || degree > 16) return fromCoefficients(terms, variable);
  const evaluate = (p, point) => p.reduceRight((next, item) =>
    combine('+', item, combine('*', next, point)), z);
  const specialized = [0n, 1n].map(at => trim(terms.map(item => evaluate(coefficients(item, parameter), exact(at)))))
    .find(items => items.some(item => !zero(item)));
  if (!specialized || specialized.length < 2) return fromCoefficients(terms, variable);
  // A constant rational root survives specialization. Accept it only when
  // exact synthetic division also gives zero with the parameter still free.
  const candidates = getRationalRoots(clearDenominators(specialized)).roots;
  let result = unit;
  for (const { root } of candidates.sort((a, b) => compareRational(a.root, b.root))) {
    while (terms.length > 1) {
      const quotient = terms.slice(1);
      for (let i = quotient.length - 2; i >= 0; i--) {
        quotient[i] = normalize(combine('+', quotient[i], combine('*', root, quotient[i + 1])));
      }
      if (!zero(normalize(combine('+', terms[0], combine('*', root, quotient[0]))))) break;
      result = combine('*', result, combine('-', variable, root));
      terms = quotient;
    }
  }
  const leading = terms.at(-1);
  if (leading.type === 'exact' && !zero(leading)) return combine('*', combine('*', leading, result),
    fromCoefficients(terms.map(item => normalize(combine('/', item, leading))), variable));
  return combine('*', result, fromCoefficients(terms, variable));
}

function linearFactor(variable, root) {
  const parts = complexParts(root);
  if (parts) {
    let expr = combine('-', variable, parts.re);
    if (!zero(parts.im)) {
      const negIm = parts.im.type === 'exact' ? BigInt(parts.im.n) < 0n : parts.im.value < 0;
      const absIm = negIm ? minus(parts.im) : parts.im;
      const imagTerm = absIm.type === 'exact' && absIm.n === '1' && absIm.d === '1'
        ? constant('i') : combine('*', absIm, constant('i'));
      expr = combine(negIm ? '+' : '-', expr, imagTerm);
    }
    return expr;
  }
  return combine('-', variable, root);
}

function cFactorPolynomial(p, variable, mode) {
  if (p.length <= 2) return fromCoefficients(p, variable);
  const { roots, unresolved } = rootsOf(clearDenominators(p), true, mode);
  if (!roots.length) return fromCoefficients(p, variable);
  const grouped = [];
  for (const root of roots) {
    const key = JSON.stringify(root);
    const prev = grouped.find(item => item.key === key);
    if (prev) prev.multiplicity++;
    else grouped.push({ key, root, multiplicity: 1 });
  }
  let result = p.at(-1);
  for (const { root, multiplicity } of grouped) {
    const factor = linearFactor(variable, root);
    const powered = multiplicity === 1 ? factor : operation('^', factor, exact(BigInt(multiplicity)));
    result = combine('*', result, powered);
  }
  if (unresolved && unresolved.length > 1) {
    const monic = unresolved.map(n => exact(n, unresolved.at(-1)));
    result = combine('*', result, fromCoefficients(monic, variable));
  }
  return result;
}

function satisfies(op, sign) {
  switch (op) {
    case '<': return sign < 0n;
    case '>': return sign > 0n;
    case '≤': return sign <= 0n;
    case '≥': return sign >= 0n;
    case '≠': return sign !== 0n;
    case '=': return sign === 0n;
  }
}

function criticalPoints(polynomial, mode) {
  const { roots, remainder } = getRationalRoots(polynomial);
  const points = roots.map(({ root, multiplicity }) => ({
    value: root, key: root.n + '/' + root.d, estimate: evaluateReal(root), multiplicity,
  }));
  if (remainder.length <= 1) return points;
  if (remainder.length !== 3) {
    const estimates = isolateRealRoots(remainder);
    if (!estimates.length) return points;
    const derivative = remainder.slice(1).map((coefficient, i) => coefficient * BigInt(i + 1));
    if (mode === 'exact' || polynomialGcd(remainder, derivative).length !== 1) return null;
    const divisor = remainder.reduce(gcd, 0n) * (remainder.at(-1) < 0n ? -1n : 1n);
    const normalized = remainder.map(coefficient => coefficient / divisor).join(',');
    return points.concat(estimates.map((estimate, i) => ({
      value: approximate(estimate), key: normalized + ':' + i, estimate, multiplicity: 1,
    })));
  }
  const exactRoots = smallDegreeRoots(remainder.map(n => exact(n)), false);
  if (!exactRoots.length) return points;
  const estimates = isolateRealRoots(remainder);
  const divisor = remainder.reduce(gcd, 0n) * (remainder.at(-1) < 0n ? -1n : 1n);
  const normalized = remainder.map(n => n / divisor).join(',');
  if (estimates.length !== exactRoots.length) return null;
  return points.concat(exactRoots.map((value, i) => ({
    value, key: normalized + ':' + i, estimate: estimates[i], multiplicity: 1,
  })));
}

function conditionChart(condition, variable, mode) {
  const critical = new Map(), polynomials = new Map();
  function register(polynomial) {
    const key = polynomial.join(',');
    if (polynomials.has(key)) return key;
    const roots = polynomial.length <= 1 ? [] : criticalPoints(polynomial, mode);
    if (!roots) return null;
    for (const root of roots) critical.set(root.key, root);
    polynomials.set(key, { polynomial, roots: new Map(roots.map(root => [root.key, root.multiplicity])) });
    return key;
  }
  function compile(condition) {
    if (condition.type === 'boolean') return () => condition.value;
    const { op, left, right } = condition;
    if (op === 'and' || op === 'or') {
      const a = compile(left), b = compile(right);
      if (!a || !b) return null;
      return op === 'and' ? cell => a(cell) && b(cell) : cell => a(cell) || b(cell);
    }
    if (!['=', '<', '>', '≤', '≥', '≠'].includes(op)) return null;
    const { n, d, excluded } = rationalCoefficients(operation('-', left, right), variable);
    const [numerator, denominator, ...holes] = [n, d, ...excluded].map(poly => register(clearDenominators(poly)));
    if ([numerator, denominator, ...holes].includes(null)) return null;
    const sign = (key, cell) => polynomials.get(key).signs[cell];
    return cell => !holes.some(key => sign(key, cell) === 0n) && sign(denominator, cell) !== 0n &&
      satisfies(op, sign(numerator, cell) * sign(denominator, cell));
  }
  const included = compile(condition);
  if (!included) return null;
  const ordered = [...critical.values()].sort((a, b) => a.value.type === 'exact' && b.value.type === 'exact'
    ? compareRational(a.value, b.value) : a.estimate - b.estimate);
  for (let i = 1; i < ordered.length; i++) {
    const [a, b] = [ordered[i - 1], ordered[i]];
    if (a.value.type === 'exact' && b.value.type === 'exact') continue;
    if (b.estimate - a.estimate <= 16 * Number.EPSILON * Math.max(Math.abs(a.estimate), Math.abs(b.estimate))) return null;
  }
  // Leading terms give the sign at positive infinity. Only odd multiplicities flip it.
  const cellCount = ordered.length * 2 + 1;
  for (const entry of polynomials.values()) {
    let sign = entry.polynomial.at(-1) ?? 0n;
    entry.signs = [sign];
    for (let i = ordered.length - 1; i >= 0; i--) {
      const multiplicity = entry.roots.get(ordered[i].key) ?? 0;
      entry.signs.push(multiplicity ? 0n : sign);
      if (multiplicity % 2) sign = -sign;
      entry.signs.push(sign);
    }
    entry.signs.reverse();
  }
  const cells = Array.from({ length: cellCount }, (_, cell) => included(cell));
  const points = ordered.map(point => point.value);
  const omitted = cells.indexOf(false);
  if (omitted % 2 === 1 && omitted === cells.lastIndexOf(false)) return operation('≠', variable, points[(omitted - 1) / 2]);
  const intervals = [];
  for (let start = 0; start < cells.length; start++) {
    if (!cells[start]) continue;
    let end = start;
    while (cells[end + 1]) end++;
    const left = points[Math.floor((start - 1) / 2)];
    const right = points[Math.floor(end / 2)];
    if (!left && !right) return truth(true);
    if (left === right) intervals.push(operation('=', variable, left));
    else {
      const lower = left && operation(start % 2 ? '≥' : '>', variable, left);
      const upper = right && operation(end % 2 ? '≤' : '<', variable, right);
      intervals.push(lower && upper ? operation('and', lower, upper) : lower ?? upper);
    }
    start = end;
  }
  if (!intervals.length) return truth(false);
  return intervals.reduce((left, right) => operation('or', left, right));
}

function solveRational(name, value, variable, mode) {
  const complex = name === 'csolve' || name === 'czeros';
  const zeros = name === 'zeros' || name === 'czeros';
  const relation = value.type === 'operation' && ['=', '<', '>', '≤', '≥', '≠'].includes(value.op);
  const op = relation ? value.op : '=';
  const candidate = relation ? combine('-', value.left, value.right) : value;
  const { n, d, excluded } = rationalCoefficients(candidate, variable, complex);
  if (complex && (n.some(item => !numeric(item)) || excluded.some(poly => poly.some(item => !numeric(item))))) {
    if (op !== '=' || n.length > 3 || excluded.length) {
      throw new TypeError('Complex coefficients currently require a linear or quadratic polynomial equation.');
    }
    const roots = [];
    if (n.length === 2) roots.push(combine('/', minus(n[0]), n[1]));
    if (n.length === 3) {
      const [c, b, a] = n;
      const discriminant = combine('-', combine('*', b, b), combine('*', exact(4n), combine('*', a, c)));
      const denominator = combine('*', exact(2n), a);
      if (zero(discriminant)) roots.push(combine('/', minus(b), denominator));
      else {
        const radical = squareRoot(discriminant, true);
        for (const sign of ['-', '+']) roots.push(combine('/', combine(sign, minus(b), radical), denominator));
      }
    }
    if (zeros) return list(roots);
    if (!roots.length) return truth(false);
    const equations = roots.map(root => operation('=', variable, root));
    return equations.length === 1 ? equations[0] : list(equations);
  }
  let numerator = clearDenominators(n);
  if (op !== '=') {
    if (complex) return value;
    const denominator = clearDenominators(d);
    if (denominator.length === 1 && !excluded.length) {
      if (numerator.length === 0) return combine(op, z, z);
      if (numerator.length === 1) return truth(satisfies(op, numerator[0] * denominator[0]));
      if (numerator.length === 2) {
        const sides = { '<': '>', '>': '<', '≤': '≥', '≥': '≤', '≠': '≠' };
        const direction = numerator[1] * denominator[0] < 0n ? sides[op] : op;
        return operation(direction, variable, exact(-numerator[0], numerator[1]));
      }
    }
    return conditionChart(value, variable, mode) ?? value;
  }
  if (!numerator.length) {
    if (zeros) throw new RangeError('Every value in the domain is a zero.');
    let domain = truth(true);
    const used = new Set();
    for (const factor of excluded) {
      const { roots, unresolved } = rootsOf(clearDenominators(factor), complex, 'exact');
      if (unresolved) return value;
      for (const root of roots) {
        const key = JSON.stringify(root);
        if (used.has(key)) continue;
        used.add(key);
        const condition = operation('≠', variable, root);
        domain = domain.type === 'boolean' ? condition : operation('and', domain, condition);
      }
    }
    return domain;
  }
  for (const factor of excluded) {
    const denominator = clearDenominators(factor);
    let common = polynomialGcd(numerator, denominator);
    while (common.length > 1) {
      numerator = polynomialQuotient(numerator, common);
      common = polynomialGcd(numerator, common);
    }
  }
  const { roots, unresolved } = rootsOf(numerator, complex, mode);
  roots.sort((a, b) => {
    if (a.type === 'exact' && b.type === 'exact') return compareRational(a, b);
    const x = evaluateReal(a), y = evaluateReal(b);
    return Number.isNaN(x) ? Number(!Number.isNaN(y)) : Number.isNaN(y) ? -1 : x - y;
  });
  if (zeros) {
    if (unresolved) throw new RangeError('Cannot express all zeros in the requested mode.');
    return list(roots);
  }
  const equations = roots.map(root => operation('=', variable, root));
  if (unresolved) equations.push(operation('=', fromCoefficients(unresolved.map(n => exact(n)), variable), z));
  if (!equations.length) return truth(false);
  return equations.length === 1 ? equations[0] : list(equations);
}

function exactDecimal(value) {
  const [mantissa, exponent = '0'] = String(value).split('e');
  const [whole, fractional = ''] = mantissa.split('.');
  const places = fractional.length - Number(exponent);
  const numerator = BigInt(whole + fractional);
  return places > 0 ? exact(numerator, 10n ** BigInt(places)) : exact(numerator * 10n ** BigInt(-places));
}

function exactCoefficients(value, solve) {
  let decimal = false;
  function rationalize(node) {
    if (node.type === 'operation') return operation(node.op, rationalize(node.left), rationalize(node.right));
    if (node.type !== 'approximate') return node;
    decimal = true;
    return exactDecimal(node.value);
  }
  const solution = solve(rationalize(value), decimal);
  return decimal && solution ? approximateValue(solution, (name, args) => name === 'sqrt' ? squareRoot(args[0]) : { type: 'function', name, args }) : solution;
}

export function solveRealCondition(condition, variable, mode) {
  return exactCoefficients(condition, value => conditionChart(value, variable, mode));
}

export function polynomialCommand(name, value, variable, bounds = [], { mode } = {}) {
  if (variable.type !== 'symbol') throw new TypeError('Expected a variable name.');
  if (['polyroots', 'cpolyroots'].includes(name)) {
    let polynomial = value;
    if (value.type === 'list') {
      if (!value.items.length || value.items.some(item => !numeric(item) && !(name === 'cpolyroots' && complexParts(item)))) {
        throw new TypeError('Expected a nonempty list of numeric coefficients.');
      }
      polynomial = value.items.reduce((result, coefficient) => combine('+', combine('*', result, variable), coefficient), z);
    } else {
      coefficients(value, variable, name === 'cpolyroots');
    }
    return polynomialCommand(name === 'polyroots' ? 'zeros' : 'czeros', polynomial, variable, [], { mode });
  }
  if (['solve', 'csolve', 'zeros', 'czeros'].includes(name)) {
    if (value.type === 'boolean') {
      if (!['zeros', 'czeros'].includes(name)) return value;
      if (value.value) throw new RangeError('Every value in the domain is a zero.');
      return list([]);
    }
    return exactCoefficients(value, (rational, decimal) => {
      if (name === 'solve' && ['and', 'or'].includes(rational.op)) return conditionChart(rational, variable, mode) ?? rational;
      try { return solveRational(name, rational, variable, decimal ? 'approximate' : mode); }
      catch (error) {
        if (name !== 'solve' || !(error instanceof TypeError)) throw error;
        const quadratic = symbolicQuadratic(rational, variable);
        if (!quadratic) throw error;
        return quadratic;
      }
    });
  }
  if (name === 'completesquare') {
    const equation = value.type === 'operation' && value.op === '=';
    const p = coefficients(equation ? value.left : value, variable);
    if (p.length !== 3) throw new TypeError('Expected a quadratic in the specified variable.');
    const [c, b, a] = p;
    const half = combine('/', b, combine('*', exact(2n), a));
    const square = combine('*', a, combine('^', combine('+', variable, half), exact(2n)));
    const offset = combine('-', c, combine('*', a, combine('^', half, exact(2n))));
    return equation ? operation('=', square, combine('-', value.right, offset)) : combine('+', square, offset);
  }
  if (name === 'factor' || name === 'expand') {
    return exactCoefficients(value, rational => {
      try {
        const p = coefficients(rational, variable);
        return name === 'factor' ? factorPolynomial(p, variable) : fromCoefficients(p, variable);
      } catch (error) {
        if (!(error instanceof TypeError)) throw error;
        return name === 'factor' ? factorWithParameter(rational, variable)
          : fromCoefficients(coefficients(rational, variable, false, true), variable);
      }
    });
  }
  const p = coefficients(value, variable);
  if (name === 'polycoeffs') return list([...p].reverse());
  if (name === 'polydegree') return exact(BigInt(p.length - 1));
  if (name === 'polyquotient' || name === 'polyremainder') {
    const { quotient, remainder } = divideCoefficients(p, coefficients(bounds[0], variable));
    return fromCoefficients(name === 'polyquotient' ? quotient : remainder, variable);
  }
  if (name === 'd') {
    const order = bounds.length ? integer(bounds[0]) : 1n;
    if (order < 1n || order > 64n) throw new RangeError('Derivative order must be between 1 and 64.');
    let result = p;
    for (let step = 0n; step < order && result.length > 0; step++) {
      result = result.slice(1).map((c, i) => combine('*', c, exact(BigInt(i + 1))));
    }
    return fromCoefficients(result, variable);
  }
  if (name === 'integral') {
    const integrated = [z, ...p.map((c, i) => combine('/', c, exact(BigInt(i + 1))))];
    if (!bounds.length) return fromCoefficients(integrated, variable);
    const evaluateAt = x => integrated.reduceRight((acc, c) => combine('+', combine('*', acc, x), c), z);
    return combine('-', evaluateAt(bounds[1]), evaluateAt(bounds[0]));
  }
  if (name === 'cfactor') return cFactorPolynomial(p, variable, mode);
  if (name === 'polygcd') {
    const q = coefficients(bounds[0], variable);
    const g = polynomialGcd(clearDenominators(p), clearDenominators(q));
    return fromCoefficients(g.map(c => exact(c, g.at(-1))), variable);
  }
  throw new TypeError('Unknown polynomial command.');
}
