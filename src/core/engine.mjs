import { gradientExpr, hessianExpr, inverseLaplaceTransform, jacobianExpr, laplaceTransform } from '../calculus/transforms.mjs';
import { hasStatCalculation, statCalculation } from '../statistics/stat-calculations.mjs';
import { trigTransform } from '../calculus/trig-transforms.mjs';
import { hasInference, infer } from '../statistics/inference.mjs';
import { parse } from './parser.mjs';
import { executeProgram } from './program-runner.mjs';
import { approximate, approximateFraction, basedExact, exact, factorInteger, gcd, integer, isPrimeInteger, numeric, real } from './numbers.mjs';
import { approximateValue, callableValue, collectExactSum, combine, complexParts, constant, decidesBoolean, doneValue, format as formatValueForString, infinitySign, isInfinity, list, makeComplex, operation, polarValue, squareRoot, symbol, truth, undefValue, voidValue, zero } from './values.mjs';
import { clearSymbolicDivisors, eliminatePolynomialPair, polynomialCommand, rationalForm, rationalLimitAtInfinity, solveRealCondition } from '../algebra/polynomial.mjs';
import { solveHarmonics, waveRootInterval } from '../algebra/harmonic-solver.mjs';
import { numericalRoots, numericalRootsAcrossScales, numericalSolve } from '../algebra/numerical-solver.mjs';
import { numericalSystem } from '../algebra/numerical-system.mjs';
import { linearSystem, splitEquations } from '../algebra/linear-system.mjs';
import { angleScale, trig, trigNames } from '../calculus/numeric-functions.mjs';
import { isolateElementary, reduceTrigZero, removeNonzeroFactors } from '../algebra/elementary-solver.mjs';
import { calculateCollection, collectionElement, collectionCommands, collectionLabels, matrix, transposeMatrix } from './collections.mjs';
import { convertQuantity, convertTemperature, unitEntry } from './units.mjs';
import { calculateFinance, financeCommands, financeLabels } from '../finance/finance.mjs';

import { distribution, distributionCommands } from '../statistics/distributions.mjs';
import { antiderivative, containsSymbol, diffExpr, limitExpr, numericalExtrema, numericalIntegrate, numericalSlope, seqAggregate, scaledReciprocalIntegral, substituteValue, tangentOrNormal, taylorExpr, seriesExpr, dominantTermExpr, impDifExpr, piecewiseIntervals, solveOdeSymbolic } from '../calculus/calculus.mjs';

const polynomial = {
  expand: [1, 2], factor: [1, 2], zeros: [2], czeros: [2], completesquare: [2],
  polycoeffs: [1, 2], polydegree: [1, 2], polyroots: [1, 2], cpolyroots: [1, 2],
  polyquotient: [2, 3], polyremainder: [2, 3], cfactor: [1, 2], polygcd: [2, 3],
};
export const commands = {
  abs: [1], approx: [1], exact: [1, 2], intdiv: [2], isprime: [1], when: [2, 3, 4], iffn: [2, 3, 4],
  comdenom: [1, 2], propfrac: [1, 2], getnum: [1], getdenom: [1], left: [1], right: [1],
  texpand: [1], tcollect: [1], arclen: [4], taylor: [3, 4], series: [3, 4], dominantterm: [2, 3], impdif: [3, 4], desolve: [3], approxrational: [1, 2], remain: [2], ceiling: [1], cos: [1], floor: [1], gcd: [2], lcm: [2],
  ln: [1], root: [1, 2], log: [1, 2], ncr: [2], npr: [2], polyeval: [2],
  domain: [2], exp: [1], fmin: [2, 3, 4], fmax: [2, 3, 4], nfmin: [2, 3, 4], nfmax: [2, 3, 4],
  nint: [4], sumseq: [4], prodseq: [4], round: [1, 2], sqrt: [1], not: [1], nsolve: [2, 3, 4],
  sign: [1], ipart: [1], fpart: [1], int: [1], mod: [2], real: [1], imag: [1], conj: [1], angle: [1],
  countif: [2], sumif: [2, 3], constructmat: [5], randmat: [2], randpoly: [2], randsamp: [2, 3],
  avgrc: [2, 3], centraldiff: [2, 3], 'p►rx': [2], 'p►ry': [2], 'r►pr': [2], 'r►pθ': [2],
  gettype: [1], string: [1], instring: [2, 3], mid: [2, 3], ord: [1], char: [1], tmpcnv: [2], deltatmpcnv: [2],
  ...Object.fromEntries([...trigNames].map(name => [name, [1]])),
  d: [2, 3], derivative: [2, 3], grad: [2], hessian: [2], ilaplace: [3], jacobian: [2], laplace: [3], nderivative: [2, 3], integral: [2, 3, 4], tangentline: [2, 3], normalline: [2, 3], limit: [3, 4], piecewise: null, seq: [4, 5],
  ...distributionCommands, ...financeCommands, ...polynomial, ...collectionCommands,
  euler: [6, 7], rk23: [5, 6, 7], seqgen: [5, 6, 7], solve: null, csolve: null, linsolve: null,
};
const constants = { e: constant('e'), infinity: constant('infinity'), i: constant('i'), pi: constant('pi'), true: truth(true), false: truth(false) };
const reservedVariable = name => Object.hasOwn(constants, name) || name === 'ans' || (name !== 'd' && Object.hasOwn(commands, name));
export function systemVariableError(names, count, command) {
  if (names.length < 1 || names.length > 12 ||
      names.some(name => !/^\p{L}[\p{L}\d_]*$/u.test(name) || reservedVariable(name) ||
        ['and', 'or', 'define', 'constructor', 'prototype', 'tostring', 'valueof', 'hasownproperty'].includes(name))) {
    return 'Enter valid calculator variable names separated by commas.';
  }
  if (new Set(names).size !== names.length) return 'Enter distinct variable names.';
  if (command === 'solve' && names.length !== count) return 'Enter one variable per equation.';
  return '';
}

const commandNames = {
  fmin: 'fMin', fmax: 'fMax', nfmin: 'nfMin', nfmax: 'nfMax', nint: 'nInt', sumseq: '∑', prodseq: '∏',
  randbin: 'randBin', randint: 'randInt', randnorm: 'randNorm', invbinom: 'invBinom', invbinomn: 'invBinomN',
  comdenom: 'comDenom', propfrac: 'propFrac', getnum: 'getNum', getdenom: 'getDenom',
  texpand: 'tExpand', tcollect: 'tCollect', arclen: 'arcLen', dominantterm: 'dominantTerm', ilaplace: 'iLaplace', impdif: 'impDif', desolve: 'deSolve',
  approxrational: 'approxRational', tpdf: 'tPdf', tcdf: 'tCdf', invt: 'invT', chi2pdf: 'chi2Pdf', chi2cdf: 'chi2Cdf', invchi2: 'invChi2',
  fpdf: 'fPdf', fcdf: 'fCdf', invf: 'invF', geompdf: 'geomPdf', geomcdf: 'geomCdf', poisspdf: 'poissPdf', poisscdf: 'poissCdf',
  binompdf: 'binomPdf', binomcdf: 'binomCdf', normpdf: 'normPdf', normcdf: 'normCdf', invnorm: 'invNorm',
  completesquare: 'completeSquare', tangentline: 'tangentLine', normalline: 'normalLine', nderivative: 'nDerivative',
  ncr: 'nCr', npr: 'nPr', csolve: 'cSolve', nsolve: 'nSolve', linsolve: 'linSolve', czeros: 'cZeros',
  polycoeffs: 'polyCoeffs', polydegree: 'polyDegree', polyeval: 'polyEval', polyroots: 'polyRoots', cpolyroots: 'cPolyRoots',
  polyquotient: 'polyQuotient', polyremainder: 'polyRemainder', cfactor: 'cFactor', polygcd: 'polyGcd',
  intdiv: 'intDiv', isprime: 'isPrime', iffn: 'ifFn', countif: 'countIf', sumif: 'sumIf',
  constructmat: 'constructMat', randmat: 'randMat', randpoly: 'randPoly', randsamp: 'randSamp',
  avgrc: 'avgRC', centraldiff: 'centralDiff', 'p►rx': 'P►Rx', 'p►ry': 'P►Ry', 'r►pr': 'R►Pr', 'r►pθ': 'R►Pθ',
  gettype: 'getType', instring: 'inString', tmpcnv: 'tmpCnv', deltatmpcnv: 'ΔtmpCnv', seqgen: 'seqGen', ...financeLabels, ...collectionLabels,
};
export const catalog = Object.keys(commands).filter(name => name !== 'not').sort().map(name => commandNames[name] ?? name);

function numberLiteral(text, mode) {
  if (mode !== 'exact' && /[.e]/.test(text)) return approximate(Number(text));
  const [mantissa, exponent = 0] = text.split('e');
  const [whole, fraction = ''] = mantissa.split('.');
  const places = fraction.length - Number(exponent);
  if (Math.abs(places) > 300) throw new RangeError('Exact literal exceeds the size limit.');
  const n = BigInt(whole + fraction);
  return places > 0 ? exact(n, 10n ** BigInt(places)) : exact(n * 10n ** BigInt(-places));
}

function factorial(n) {
  if (n < 0n || n > 160n) throw new RangeError('Factorial requires an integer from 0 to 160.');
  let result = 1n;
  for (let i = 2n; i <= n; i++) result *= i;
  return exact(result);
}

const ratioLcm = (a, b) => {
  if (!a || !b) return 0n;
  const result = a / gcd(a, b) * b;
  return result < 0n ? -result : result;
};

function piMultiple(value) {
  if (value.type === 'constant' && value.name === 'pi') return exact(1n);
  if (value.type !== 'operation') return null;
  const { left, right, op } = value;
  if (op === '*' && left.type === 'exact') {
    const coefficient = piMultiple(right);
    return coefficient && combine('*', left, coefficient);
  }
  if ((op === '*' || op === '/') && right.type === 'exact') {
    const coefficient = piMultiple(left);
    return coefficient && combine(op, coefficient, right);
  }
  if (op === '+' || op === '-') {
    const a = piMultiple(left), b = piMultiple(right);
    return a && b && combine(op, a, b);
  }
  return null;
}

function exactTrig(name, degrees) {
  if (!Number.isInteger(degrees)) return null;
  const sine = angle => {
    const normalized = ((angle % 360) + 360) % 360;
    const folded = normalized % 180;
    const acute = Math.min(folded, 180 - folded);
    const values = {
      0: exact(0n), 30: exact(1n, 2n), 45: combine('/', squareRoot(exact(2n)), exact(2n)),
      60: combine('/', squareRoot(exact(3n)), exact(2n)), 90: exact(1n),
    };
    return values[acute] && (normalized >= 180 ? combine('*', exact(-1n), values[acute]) : values[acute]);
  };
  if (name === 'sin') return sine(degrees);
  if (name === 'cos') return sine(degrees + 90);
  const normalized = ((degrees % 180) + 180) % 180;
  if (normalized === 90) throw new RangeError('Tangent is undefined at this angle.');
  const entries = { 0: exact(0n), 30: combine('/', squareRoot(exact(3n)), exact(3n)),
    45: exact(1n), 60: squareRoot(exact(3n)) };
  const value = entries[Math.min(normalized, 180 - normalized)];
  return value && (normalized > 90 ? combine('*', exact(-1n), value) : value);
}

function rectangularParts(value) {
  const resolved = complexParts(value);
  if (resolved) return resolved;
  const zeroValue = exact(0n);
  if (value.type === 'symbol' && !value.name.endsWith('_') ||
      value.type === 'constant' && ['pi', 'e'].includes(value.name) ||
      value.type === 'function' && value.name === 'sqrt' && numeric(value.args[0]) && real(value.args[0]) >= 0) {
    return { re: value, im: zeroValue };
  }
  if (value.type !== 'operation' || !['+', '-', '*', '/'].includes(value.op)) return null;
  const left = rectangularParts(value.left), right = rectangularParts(value.right);
  if (!left || !right) return null;
  const mul = (a, b) => combine('*', a, b);
  if (value.op === '+' || value.op === '-') {
    return { re: combine(value.op, left.re, right.re), im: combine(value.op, left.im, right.im) };
  }
  if (value.op === '/') {
    if (!zero(right.im)) return null;
    return { re: combine('/', left.re, right.re), im: combine('/', left.im, right.re) };
  }
  return { re: combine('-', mul(left.re, right.re), mul(left.im, right.im)),
    im: combine('+', mul(left.re, right.im), mul(left.im, right.re)) };
}

function mathFunction(name, args, settings) {
  const [a, b] = args;
  const toApproximate = item => approximateValue(item, (command, values, radians) =>
    mathFunction(command, values, radians ? { ...settings, angle: 'radian' } : settings));
  if (name === 'approx') return toApproximate(a);
  if (name === 'round' && !numeric(a)) {
    const approximated = toApproximate(a);
    if (numeric(approximated)) return mathFunction(name, [approximated, ...args.slice(1)], settings);
  }
  if (name === 'approxrational') {
    if (b && (!numeric(b) || !Number.isFinite(real(b)) || real(b) < 0)) {
      throw new RangeError('Tolerance must be a finite nonnegative number.');
    }
    const convert = value => {
      if (value.type === 'list') return list(value.items.map(convert));
      if (value.type === 'matrix') return matrix(value.rows.map(row => row.map(convert)));
      if (value.type === 'exact') return value;
      const input = toApproximate(value);
      return numeric(input) ? approximateFraction(real(input), b ? real(b) : undefined) : value;
    };
    return convert(a);
  }
  if (name === 'remain' || name === 'mod') {
    const remainder = (left, right) => {
      if (left.type === 'list' && right.type === 'list' && left.items.length === right.items.length) {
        return list(left.items.map((item, i) => remainder(item, right.items[i])));
      }
      if (left.type === 'matrix' && right.type === 'matrix' && left.rows.length === right.rows.length &&
          left.rows[0].length === right.rows[0].length) {
        return matrix(left.rows.map((row, i) => row.map((item, j) => remainder(item, right.rows[i][j]))));
      }
      if (!numeric(left) || !numeric(right)) throw new TypeError('Use numbers or lists or matrices of matching size.');
      if (zero(right)) return left;
      if (left.type === 'exact' && right.type === 'exact') {
        const numerator = BigInt(left.n) * BigInt(right.d), denominator = BigInt(left.d) * BigInt(right.n);
        const truncate = numerator / denominator;
        const quotient = name === 'mod' && numerator % denominator !== 0n && (numerator < 0n) !== (denominator < 0n) ?
          truncate - 1n : truncate;
        return combine('-', left, combine('*', right, exact(quotient)));
      }
      const divisor = real(right), residual = real(left) % divisor;
      return approximate(name === 'mod' && residual !== 0 && Math.sign(residual) !== Math.sign(divisor) ?
        residual + divisor : residual);
    };
    return remainder(a, b);
  }
  if (name === 'not') return a.type === 'boolean' ? truth(!a.value) : exact(BigInt.asIntN(64, ~integer(a)));
  if (['real', 'imag', 'conj', 'angle'].includes(name)) {
    const angleOfNegative = () => settings.angle === 'degree' ? exact(180n)
      : settings.angle === 'gradian' ? exact(200n) : constant('pi');
    const apply = item => {
      if (item.type === 'list') return list(item.items.map(apply));
      if (item.type === 'matrix') return matrix(item.rows.map(row => row.map(apply)));
      const parts = rectangularParts(item);
      if (!parts) return { type: 'function', name, args: [item] };
      if (name === 'real') return parts.re;
      if (name === 'imag') return parts.im;
      if (name === 'conj') return makeComplex(parts.re, combine('*', exact(-1n), parts.im));
      if (!numeric(parts.re) || !numeric(parts.im)) {
        const re = toApproximate(parts.re), im = toApproximate(parts.im);
        return numeric(re) && numeric(im) ? apply(makeComplex(re, im)) : { type: 'function', name, args: [item] };
      }
      if (zero(parts.im)) {
        if (real(parts.re) === 0) throw new RangeError('The angle of zero is undefined.');
        return real(parts.re) < 0 ? angleOfNegative() : exact(0n);
      }
      if (parts.re.type === 'exact' && parts.im.type === 'exact') {
        const re = real(parts.re), im = real(parts.im);
        const degrees = im < 0 ? -90 : 90;
        if (re === 0) {
          if (settings.angle === 'degree') return exact(BigInt(degrees));
          if (settings.angle === 'gradian') return exact(BigInt(degrees) * 10n, 9n);
          return combine('*', exact(BigInt(degrees), 180n), constant('pi'));
        }
        if (Math.abs(re) === Math.abs(im)) {
          const quadrant = re < 0 ? 135 * (im < 0 ? -1 : 1) : 45 * (im < 0 ? -1 : 1);
          if (settings.angle === 'degree') return exact(BigInt(quadrant));
          if (settings.angle === 'gradian') return exact(BigInt(quadrant) * 10n, 9n);
          return combine('*', exact(BigInt(quadrant), 180n), constant('pi'));
        }
      }
      return approximate(Math.atan2(real(parts.im), real(parts.re)) / angleScale(settings.angle));
    };
    return apply(a);
  }
  const scalarFunction = trigNames.has(name) || ['abs', 'sqrt', 'root', 'ln', 'log', 'exp', 'sign', 'ipart', 'fpart', 'int', 'floor', 'ceiling', 'round', 'exact', 'isprime', 'ord', 'char'].includes(name);
  if (['sin', 'cos', 'tan'].includes(name)) {
    const coefficient = settings.angle === 'degree' ? a : settings.angle === 'gradian' ? null : piMultiple(a);
    if (coefficient?.type === 'exact') {
      const angle = settings.angle === 'degree' ? coefficient : combine('*', coefficient, exact(180n));
      const special = exactTrig(name, real(angle));
      if (special) return special;
    }
  }
  if (scalarFunction && a.type === 'list') return list(a.items.map(item => mathFunction(name, [item, ...args.slice(1)], settings)));
  if (scalarFunction && a.type === 'matrix') return matrix(a.rows.map(row => row.map(item => mathFunction(name, [item, ...args.slice(1)], settings))));
  if (settings.complex === 'rectangular' && ['exp', 'ln', 'log', 'sin', 'cos', 'tan'].includes(name)) {
    const parts = rectangularParts(a);
    const radians = { ...settings, angle: 'radian' };
    if (parts && !zero(parts.im) && name === 'exp') {
      const magnitude = mathFunction('exp', [parts.re], radians);
      const component = key => combine('*', magnitude, mathFunction(key, [parts.im], radians));
      return makeComplex(component('cos'), component('sin'));
    }
    if (parts && ['ln', 'log'].includes(name) && (!zero(parts.im) || numeric(parts.re) && real(parts.re) < 0)) {
      const radius = mathFunction('abs', [a], radians);
      const angle = mathFunction('angle', [a], radians);
      const logarithm = makeComplex(mathFunction('ln', [radius], radians), angle);
      if (name === 'ln') return logarithm;
      return combine('/', logarithm, mathFunction('ln', [b ?? exact(10n)], radians));
    }
    if (parts && !zero(parts.im) && ['sin', 'cos', 'tan'].includes(name)) {
      const re = toApproximate(parts.re), im = toApproximate(parts.im);
      if (numeric(re) && numeric(im)) {
        const scale = angleScale(settings.angle), x = real(re) * scale, y = real(im) * scale;
        const sine = () => makeComplex(approximate(Math.sin(x) * Math.cosh(y)), approximate(Math.cos(x) * Math.sinh(y)));
        const cosine = () => makeComplex(approximate(Math.cos(x) * Math.cosh(y)), approximate(-Math.sin(x) * Math.sinh(y)));
        if (name === 'sin') return sine();
        if (name === 'cos') return cosine();
        const decay = Math.exp(-2 * Math.abs(y));
        const denominator = 1 + 2 * decay * Math.cos(2 * x) + decay * decay;
        return makeComplex(approximate(2 * decay * Math.sin(2 * x) / denominator),
          approximate(Math.sign(y) * (1 - decay * decay) / denominator));
      }
    }
  }
  if ((a?.display === 'deg' || a?.display === 'dms' || a?.display === 'rad' || a?.display === 'grad') && ['sin', 'cos', 'tan', 'csc', 'sec', 'cot'].includes(name)) {
    const marked = { ...a };
    delete marked.display;
    return trig(name, marked, a.display === 'rad' ? 'radian' : a.display === 'grad' ? 'gradian' : 'degree');
  }
  if (name === 'exp') return a.type === 'approximate' ? approximate(Math.exp(a.value)) : combine('^', constant('e'), a);
  if (name === 'root') {
    if (!b) return squareRoot(a, settings.complex === 'rectangular');
    if (!numeric(b)) return { type: 'function', name, args };
    const n = integer(b);
    if (n < 1n || n > 64n) throw new RangeError('Root index must be an integer from 1 to 64.');
    if (n === 2n) return squareRoot(a, settings.complex === 'rectangular');
    const negative = numeric(a) && real(a) < 0;
    if (negative && n % 2n === 0n) throw new RangeError('Even roots require a nonnegative radicand.');
    const positive = negative ? combine('*', exact(-1n), a) : a;
    const root = combine('^', positive, exact(1n, n));
    return negative ? combine('*', exact(-1n), root) : root;
  }
  if (name === 'sqrt') return squareRoot(a, settings.complex === 'rectangular');
  if (name === 'ln' && a.type === 'constant' && a.name === 'e') return exact(1n);
  if (['ln', 'log'].includes(name) && a.type === 'operation' && a.op === '^') {
    const base = name === 'ln' ? constant('e') : b ?? exact(10n);
    if (a.left.type === 'constant' && base.type === 'constant' && a.left.name === base.name) return a.right;
  }
  if (name === 'polyeval') {
    if (a.type !== 'list' || !a.items.length) throw new TypeError('Expected a nonempty coefficient list.');
    const evaluate = x => a.items.slice(1).reduce((polynomial, coefficient) =>
      combine('+', combine('*', polynomial, x), coefficient), a.items[0]);
    return b.type === 'list' ? list(b.items.map(evaluate)) : evaluate(b);
  }
  if (name === 'abs') {
    const parts = rectangularParts(a);
    if (parts && !zero(parts.im)) {
      if (zero(parts.re)) return mathFunction('abs', [parts.im], settings);
      if (parts.re.type === 'approximate' || parts.im.type === 'approximate') {
        if (numeric(parts.re) && numeric(parts.im)) return approximate(Math.hypot(real(parts.re), real(parts.im)));
      }
      return squareRoot(combine('+', combine('*', parts.re, parts.re), combine('*', parts.im, parts.im)));
    }
    if (a.type === 'constant' && ['pi', 'e'].includes(a.name) ||
        a.type === 'function' && a.name === 'sqrt' && numeric(a.args[0]) && real(a.args[0]) >= 0) return a;
  }
  if (name === 'exact') {
    if (b && (!numeric(b) || !Number.isFinite(real(b)) || real(b) < 0)) {
      throw new RangeError('Tolerance must be a finite nonnegative number.');
    }
    const convert = value => {
      if (value.type === 'list') return list(value.items.map(convert));
      if (value.type === 'matrix') return matrix(value.rows.map(row => row.map(convert)));
      if (value.type === 'exact') return value;
      const input = toApproximate(value);
      return numeric(input) ? approximateFraction(real(input), b ? real(b) : undefined) : value;
    };
    return convert(a);
  }
  if (name === 'intdiv') {
    const divide = (left, right) => {
      if (left.type === 'list' && right.type === 'list' && left.items.length === right.items.length) {
        return list(left.items.map((item, i) => divide(item, right.items[i])));
      }
      if (left.type === 'matrix' && right.type === 'matrix' && left.rows.length === right.rows.length &&
          left.rows[0].length === right.rows[0].length) {
        return matrix(left.rows.map((row, i) => row.map((item, j) => divide(item, right.rows[i][j]))));
      }
      if (!numeric(left) || !numeric(right)) throw new TypeError('Use numbers or lists or matrices of matching size.');
      if (zero(right)) throw new RangeError('Division by zero.');
      if (left.type === 'exact' && right.type === 'exact') {
        return exact((BigInt(left.n) * BigInt(right.d)) / (BigInt(left.d) * BigInt(right.n)));
      }
      return approximate(Math.trunc(real(left) / real(right)));
    };
    return divide(a, b);
  }
  if (name === 'isprime') {
    const n = integer(a);
    return truth(n >= 2n && isPrimeInteger(n));
  }
  if (name === 'p►rx' || name === 'p►ry') {
    if (!numeric(a)) throw new TypeError('Expected a numeric radius.');
    const trigName = name === 'p►rx' ? 'cos' : 'sin';
    return combine('*', a, mathFunction(trigName, [b], settings));
  }
  if (name === 'r►pr' || name === 'r►pθ') {
    if (!numeric(a) || !numeric(b)) throw new TypeError('Expected numeric coordinates.');
    if (name === 'r►pr') return squareRoot(combine('+', combine('*', a, a), combine('*', b, b)));
    return mathFunction('angle', [makeComplex(a, b)], settings);
  }
  if (name === 'tmpcnv' || name === 'deltatmpcnv') {
    return convertTemperature(a, b, name === 'deltatmpcnv');
  }
  if (name === 'string') {
    return { type: 'string', value: a.type === 'string' ? a.value : formatValueForString(a) };
  }
  if (name === 'ord') {
    if (a.type !== 'string' || !a.value.length) throw new TypeError('Expected a nonempty string.');
    return exact(BigInt(a.value.codePointAt(0)));
  }
  if (name === 'char') {
    const code = Number(integer(a));
    if (code < 0 || code > 0x10FFFF) throw new RangeError('Character code out of range.');
    return { type: 'string', value: String.fromCodePoint(code) };
  }
  if (name === 'instring') {
    if (a.type !== 'string' || b.type !== 'string') throw new TypeError('inString expects string arguments.');
    const start = args[2] ? Number(integer(args[2])) : 1;
    if (start < 1) throw new RangeError('Start position must be at least 1.');
    const idx = a.value.indexOf(b.value, start - 1);
    return exact(BigInt(idx === -1 ? 0 : idx + 1));
  }
  if (name === 'mid') {
    const start = Number(integer(b));
    if (start < 1) throw new RangeError('Start position must be at least 1.');
    const count = args[2] ? Number(integer(args[2])) : undefined;
    if (count !== undefined && count < 0) throw new RangeError('Count must be nonnegative.');
    if (a.type === 'string') {
      const chars = Array.from(a.value);
      return { type: 'string', value: chars.slice(start - 1, count === undefined ? undefined : start - 1 + count).join('') };
    }
    if (a.type === 'list') {
      return list(a.items.slice(start - 1, count === undefined ? undefined : start - 1 + count));
    }
    throw new TypeError('mid expects a string or list.');
  }
  if (!args.every(numeric)) {
    if (!scalarFunction) throw new TypeError('Expected real numeric arguments.');
    return { type: 'function', name, args };
  }
  if (a.type === 'exact' && ['arcsin', 'arccos', 'arctan'].includes(name)) {
    const x = real(a);
    if (name !== 'arctan') {
      const one = exact(1n), sign = BigInt(a.n) < 0n ? -1n : 1n;
      const gap = combine('-', one, combine('*', exact(sign), a));
      if (BigInt(gap.n) < 0n) throw new RangeError('Result is outside the real number domain.');
      if (!zero(gap) && real(gap) < 1e-12) {
        const halfTurn = settings.angle === 'degree' ? exact(180n)
          : settings.angle === 'gradian' ? exact(200n) : constant('pi');
        const correction = combine('*', exact(2n), { type: 'function', name: 'arcsin',
          args: [squareRoot(combine('/', gap, exact(2n)))] });
        if (name === 'arccos') return sign > 0n ? correction : combine('-', halfTurn, correction);
        return combine('*', exact(sign), combine('-', combine('/', halfTurn, exact(2n)), correction));
      }
    }
    const angles = name === 'arcsin' ? { '-1': -90, '-0.5': -30, 0: 0, 0.5: 30, 1: 90 }
      : name === 'arccos' ? { '-1': 180, '-0.5': 120, 0: 90, 0.5: 60, 1: 0 } : { '-1': -45, 0: 0, 1: 45 };
    if (Object.hasOwn(angles, x) && combine('=', a, exact(BigInt(x * 2), 2n)).value) {
      const degrees = BigInt(angles[x]);
      if (settings.angle === 'degree') return exact(degrees);
      if (settings.angle === 'gradian') return exact(10n * degrees, 9n);
      return combine('*', exact(degrees, 180n), constant('pi'));
    }
  }
  if (name === 'abs') return a.type === 'exact' ? exact(BigInt(a.n.startsWith('-') ? a.n.slice(1) : a.n), BigInt(a.d)) : approximate(Math.abs(a.value));
  if (name === 'sign') {
    const value = Math.sign(real(a));
    return a.type === 'exact' ? exact(BigInt(value)) : approximate(value);
  }
  if (['int', 'floor', 'ceiling', 'ipart', 'fpart'].includes(name)) {
    if (a.type === 'exact') {
      const n = BigInt(a.n), d = BigInt(a.d), remainder = n % d;
      if (name === 'fpart') return exact(remainder, d);
      const adjustment = remainder < 0n && (name === 'floor' || name === 'int') ? -1n
        : remainder > 0n && name === 'ceiling' ? 1n : 0n;
      return exact(n / d + adjustment);
    }
    const x = real(a);
    if (name === 'fpart') return approximate(x - Math.trunc(x));
    return approximate(name === 'ceiling' ? Math.ceil(x) : name === 'ipart' ? Math.trunc(x) : Math.floor(x));
  }
  if (name === 'gcd' || name === 'lcm') {
    if (args.some(item => item.type === 'approximate')) {
      const result = name === 'gcd' ? gcd(integer(a), integer(b)) : ratioLcm(integer(a), integer(b));
      return approximate(Number(result));
    }
    const [n, m, d, f] = [a.n, b.n, a.d, b.d].map(BigInt);
    return name === 'gcd' ? exact(gcd(n, m), ratioLcm(d, f)) : exact(ratioLcm(n, m), gcd(d, f));
  }
  if (name === 'ncr' || name === 'npr') {
    const n = integer(a), r = integer(b);
    if (r < 0n || r > n || r > 256n || n > 1000000n) throw new RangeError('Expected 0 ≤ r ≤ n within the calculation limits.');
    let count = 1n;
    for (let i = 1n; i <= r; i++) {
      count *= n - i + 1n;
      if (name === 'ncr') count /= i;
    }
    return exact(count);
  }
  const x = real(a);
  if (name === 'round') {
    const digits = Number(b ? integer(b) : 0n);
    if (digits < 0 || digits > 12) throw new RangeError('Rounding supports 0 through 12 places.');
    return approximate(Number(x.toFixed(digits)));
  }
  if (trigNames.has(name)) return trig(name, a, settings.angle);
  if (name === 'ln' || name === 'log') {
    if (x <= 0) throw new RangeError('Logarithm requires a positive argument.');
    if (name === 'ln') {
      if (a.type !== 'exact') return approximate(Math.log(x));
      return x === 1 ? exact(0n) : { type: 'function', name, args };
    }
  }
  if (name === 'log') {
    const base = b ? real(b) : 10;
    if (base <= 0 || base === 1) throw new RangeError('Invalid logarithm base.');
    if (args.every(arg => arg.type === 'exact')) {
      const radix = b ?? exact(10n);
      const exponent = Math.log(x) / Math.log(base);
      for (let d = 1; d <= 12; d++) {
        const n = Math.round(exponent * d);
        if (!Number.isFinite(n) || Math.abs(n) > 256 || Math.abs(n - exponent * d) > 1e-10) continue;
        try {
          const left = combine('^', a, exact(BigInt(d))), right = combine('^', radix, exact(BigInt(n)));
          if (left.n === right.n && left.d === right.d) return exact(BigInt(n), BigInt(d));
        } catch (error) {
          if (!(error instanceof RangeError)) throw error;
        }
      }
      return { type: 'function', name, args };
    }
    return approximate(Math.log(x) / Math.log(base));
  }
  throw new TypeError('Unsupported command.');
}

function inferVariable(...values) {
  const names = new Set();
  function visit(item) {
    if (item.type === 'symbol') names.add(item.name);
    if (item.type === 'operation') [item.left, item.right].forEach(visit);
  }
  values.forEach(visit);
  if (names.size > 1) throw new TypeError('Supply the polynomial variable explicitly.');
  return symbol(names.values().next().value ?? 'x');
}

function logical(op, left, right) {
  if (left.type === 'boolean' && right.type === 'boolean') {
    const a = left.value, b = right.value;
    const map = {
      and: a && b, or: a || b, xor: a !== b, nand: !(a && b), nor: !(a || b), '⇒': !a || b, '⇔': a === b,
    };
    return truth(map[op]);
  }
  if (numeric(left) && numeric(right) && ['and', 'or', 'xor', 'nand', 'nor'].includes(op)) {
    const a = integer(left), b = integer(right);
    const map = {
      and: a & b, or: a | b, xor: a ^ b, nand: ~(a & b), nor: ~(a | b),
    };
    return exact(BigInt.asIntN(64, map[op]));
  }
  if (numeric(left) || numeric(right) || [left, right].some(value => ['list', 'string', 'matrix'].includes(value.type))) {
    throw new TypeError('Expected two Boolean expressions or two integers.');
  }
  return operation(op, left, right);
}

const plottableCommands = new Set(['sqrt', 'root', 'abs', 'ln', 'log', 'exp', 'floor', 'ceiling', 'round', 'not', 'piecewise',
  'when', 'iffn', 'min', 'max', 'intdiv', 'avgrc', 'centraldiff',
  'polyeval', 'd', 'derivative', 'nderivative', ...Object.keys(distributionCommands).filter(name => !name.startsWith('rand')), ...trigNames]);

export function calculate({ source, variables = {}, ans, settings = {}, forceApproximate = false }, ast = parse(source), plotting = false) {
  const scope = Object.assign(Object.create(null), variables);
  const own = (map, key) => Object.hasOwn(map, key);
  const toApproximate = value => approximateValue(value, (name, values, radians) =>
    mathFunction(name, values, radians ? { ...settings, angle: 'radian' } : settings));
  const approximating = forceApproximate || settings.mode === 'approximate';
  const solverSettings = forceApproximate ? { ...settings, mode: 'approximate' } : settings;
  let steps = 0;
  let sample = null;
  let sampleCount = 0;
  let sampleDepth = 0;
  let transformDepth = 0;
  let symbolicSolve = false;
  let notice = '';
  let parameters = new Map();
  const constraints = new Map();
  const validVariable = node => node?.type === 'name' && !reservedVariable(node.name);
  const variableSpec = (node, withGuess) => {
    const hinted = withGuess && node?.type === 'binary' && node.op === '=';
    const variable = hinted ? node.left : node;
    if (!validVariable(variable)) throw new TypeError('Expected a variable name.');
    return { name: variable.name, guess: hinted ? node.right : undefined };
  };
  const realArgument = (node, ignored) => {
    if (!node) return undefined;
    if (node.type === 'name' && node.name === 'infinity') return Infinity;
    if (node.type === 'prefix' && node.arg.type === 'name' && node.arg.name === 'infinity') return node.op === '-' ? -Infinity : Infinity;
    const value = toApproximate(visit(node, ignored));
    if (!numeric(value)) throw new TypeError('A numerical search argument must be a real number.');
    return real(value);
  };
  function residualNode(equation) {
    if (equation.type === 'binary' && ['<', '>', '≤', '≥', '≠'].includes(equation.op)) {
      throw new TypeError('Numerical solving expects an equation.');
    }
    return equation.type === 'binary' && equation.op === '='
      ? { ...equation, op: '-' } : equation;
  }
  function sampleAt(names, point, residuals, ignored) {
    if (++sampleCount > 30000 || sampleDepth >= 4) {
      throw new RangeError('Numerical search operation limit exceeded.');
    }
    const enclosing = sample;
    sample = new Map(enclosing);
    names.forEach((name, i) => sample.set(name, approximate(point[i])));
    const baseline = steps;
    sampleDepth++;
    try {
      return residuals.map(residual => {
        steps = baseline;
        const value = toApproximate(visit(residual, ignored));
        if (!numeric(value)) throw new TypeError('The equation must evaluate to a real number at each valid sample.');
        return real(value);
      });
    } catch (error) {
      if (error instanceof RangeError && !error.message.includes('operation limit')) return null;
      throw error;
    } finally {
      sampleDepth--;
      sample = enclosing;
      steps = baseline;
    }
  }
  // Only use this reduction with the original denominator restrictions in hand.
  // A factor common to numerator and denominator is nonzero on that domain.
  function cancelGuardedQuotients(value) {
    if (value.type === 'function') {
      const args = value.args.map(cancelGuardedQuotients);
      return args.some((v, i) => v !== value.args[i]) ? resolveFunctions({ ...value, args }) : value;
    }
    if (value.type !== 'operation' || !value.left) return value;
    const left = cancelGuardedQuotients(value.left), right = cancelGuardedQuotients(value.right);
    if (value.op === '/' && !numeric(right)) {
      const divisor = JSON.stringify(right);
      const divide = numerator => {
        if (JSON.stringify(numerator) === divisor) return exact(1n);
        if (numerator.op !== '*') return null;
        const a = divide(numerator.left);
        if (a) return combine('*', a, numerator.right);
        const b = divide(numerator.right);
        return b && combine('*', numerator.left, b);
      };
      const reduced = divide(left);
      if (reduced) return reduced;
    }
    return left === value.left && right === value.right ? value : resolveFunctions(operation(value.op, left, right));
  }

  function periodicSymbol(name) {
    return { ...symbol(name), integerParameter: true };
  }

  // Inverting a real logarithm, radical or tangent establishes that operation's
  // own domain. Other restrictions from the original expression still apply,
  // including factors and summands eliminated during simplification.
  function solveElementaryReal(relation, variable, integerParameter, requirements) {
    const implied = new Set();
    const accept = (op, left) => implied.add(JSON.stringify(combine(op, left, exact(0n))));
    const roots = isolateElementary(reduceTrigZero(relation, variable), variable, settings, integerParameter, term => {
      if (term.name === 'sqrt') accept('≥', term.args[0]);
      else if (term.name === 'ln' || term.name === 'log') accept('>', term.args[0]);
      else if (term.name === 'tan') accept('≠', mathFunction('cos', term.args, settings));
      else if (term.op === '^') {
        const exponent = term.right;
        if (BigInt(exponent.d) % 2n === 0n) accept(BigInt(exponent.n) < 0n ? '>' : '≥', term.left);
        else if (BigInt(exponent.n) < 0n) accept('≠', term.left);
      }
    });
    return roots && restrictSolutions(roots, variable, requirements.filter(req => !implied.has(JSON.stringify(req))));
  }

  function findRoot(equation, { name, guess }, ignored, bounds = []) {
    const residual = residualNode(equation);
    const options = {
      guess: realArgument(guess, ignored),
      lower: realArgument(bounds[0], ignored),
      upper: realArgument(bounds[1], ignored)
    };
    const lower = options.lower ?? -Infinity, upper = options.upper ?? Infinity;
    if (!(lower < upper) || (options.guess !== undefined && (options.guess < lower || options.guess > upper || !Number.isFinite(options.guess)))) {
      throw new RangeError('nSolve requires ordered bounds and a finite guess within the search interval.');
    }
    const variable = symbol(name), free = new Set([...ignored, name]);
    let resolved;
    try {
      const original = visit(equation, free);
      const requirements = sourceDomain(equation, free);
      const reduced = requirements.some(req => req.op === '≠') ? cancelGuardedQuotients(original) : original;
      const relation = removeNonzeroFactors(equation.type === 'binary' && equation.op === '=' ? reduced : combine('=', reduced, exact(0n)));
      resolved = solveRestrictedReal(relation, equation, variable, free, requirements)
        ?? solveElementaryReal(relation, variable, periodicSymbol('n1'), requirements)
        ?? polynomialCommand('solve', relation, variable, [], { mode: 'auto' });
    } catch (error) {
      // Numeric-only functions can still be evaluated once the search variable is bound.
      if (!(error instanceof TypeError)) throw error;
    }
    if (resolved?.type === 'boolean' && !resolved.value) return null;
    const alternatives = value => value?.type === 'list' ? value.items
      : value?.op === 'or' ? [...alternatives(value.left), ...alternatives(value.right)] : [value];
    const branches = alternatives(resolved);
    if (branches.every(value => value?.op === '=' && value.left.name === name)) {
      const candidates = branches.map(value => toApproximate(value.right));
      if (candidates.every(numeric)) {
        const preferred = options.guess ?? Math.max(lower, Math.min(0, upper));
        return candidates.map(real).filter(x => x >= lower && x <= upper)
          .sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred))[0] ?? null;
      }
    }
    return numericalSolve(x => sampleAt([name], [x], [residual], ignored)?.[0] ?? NaN, options);
  }

  function sourceDomain(node, ignored, conditions = []) {
    const zero = exact(0n);
    const add = (op, value, limit = zero) => conditions.push(combine(op, value, limit));
    if (node.type === 'call' && node.name === 'piecewise') return conditions;
    if (node.type === 'call' && node.args.length >= 4 && ['integral', 'nint'].includes(node.name)) {
      // The integrand uses a bound variable. Its pointwise restrictions
      // cannot be imposed on the equation's free variables.
      for (const bound of node.args.slice(2)) sourceDomain(bound, ignored, conditions);
      return conditions;
    }
    if (node.type === 'binary') {
      if (node.op === '/') add('≠', visit(node.right, ignored));
      if (node.op === '^') {
        const exponent = visit(node.right, ignored);
        if (exponent.type === 'exact') {
          const n = BigInt(exponent.n), d = BigInt(exponent.d);
          if (d % 2n === 0n) add(n < 0n ? '>' : '≥', visit(node.left, ignored));
          else if (n <= 0n) add('≠', visit(node.left, ignored));
        } else if (exponent.type === 'approximate') {
          if (!Number.isInteger(exponent.value)) add(exponent.value < 0 ? '>' : '≥', visit(node.left, ignored));
          else if (exponent.value <= 0) add('≠', visit(node.left, ignored));
        }
      }
      sourceDomain(node.left, ignored, conditions);
      sourceDomain(node.right, ignored, conditions);
    }
    if (node.type === 'call') {
      const [argument, base] = node.args;
      const fn = scope[node.name];
      if (fn?.type === 'callable' && fn.kind === 'func') {
        const enclosing = parameters;
        parameters = new Map(fn.params.map((name, i) => [name, visit(node.args[i], ignored)]));
        try { sourceDomain(fn.body, new Set([...ignored].filter(name => !parameters.has(name))), conditions); }
        finally { parameters = enclosing; }
      }
      if (node.name === 'sqrt' && argument) add('≥', visit(argument, ignored));
      if (node.name === 'root' && argument) {
        const index = base ? visit(base, ignored) : exact(2n);
        if (numeric(index) && real(index) % 2 === 0) add('≥', visit(argument, ignored));
      }
      if (['ln', 'log'].includes(node.name) && argument) {
        add('>', visit(argument, ignored));
        if (base) {
          const value = visit(base, ignored);
          add('>', value);
          add('≠', value, exact(1n));
        }
      }
      if (['arcsin', 'arccos'].includes(node.name) && argument) {
        const value = visit(argument, ignored);
        add('≥', value, exact(-1n));
        add('≤', value, exact(1n));
      }
      if (['tan', 'sec', 'cot', 'csc'].includes(node.name) && argument) {
        const command = ['tan', 'sec'].includes(node.name) ? 'cos' : 'sin';
        add('≠', mathFunction(command, [visit(argument, ignored)], settings));
      }
    }
    if (node.arg) sourceDomain(node.arg, ignored, conditions);
    for (const arg of node.args ?? []) sourceDomain(arg, ignored, conditions);
    return conditions;
  }

  function solveRestrictedReal(relation, source, variable, free, requirements = sourceDomain(source, free)) {
    const zero = exact(0n), reverse = { '<': '>', '>': '<', '≤': '≥', '≥': '≤', '=': '=', '≠': '≠' };
    const join = (op, left, right) => {
      if (left.type === 'boolean') return left.value === (op === 'and') ? right : left;
      if (right.type === 'boolean') return right.value === (op === 'and') ? left : right;
      return operation(op, left, right);
    };
    function transform(value) {
      if (value.op === 'and' || value.op === 'or') return join(value.op, transform(value.left), transform(value.right));
      if (!own(reverse, value.op)) return value;
      const isSqrt = term => term.type === 'function' && term.name === 'sqrt';
      const isAbs = term => term.type === 'function' && term.name === 'abs';
      const a = value.left, b = value.right;
      if (JSON.stringify(a) === JSON.stringify(b)) return combine(value.op, zero, zero);
      const square = x => combine('^', x, exact(2n));
      const squaredTerm = term => isSqrt(term) ? term.args[0] : square(term.args[0]);
      if ((isSqrt(a) || isAbs(a)) && (isSqrt(b) || isAbs(b))) return operation(value.op, squaredTerm(a), squaredTerm(b));
      const onLeft = isSqrt(a) || isAbs(a);
      const other = onLeft ? b : a, term = onLeft ? a : b, op = onLeft ? value.op : reverse[value.op];
      if (isSqrt(term) || isAbs(term)) {
        const comparison = operation(op, squaredTerm(term), square(other));
        if (op === '>' || op === '≥' || op === '≠') {
          return join('or', combine(op === '≥' ? '≤' : '<', other, zero), comparison);
        }
        return join('and', combine(op === '<' ? '>' : '≥', other, zero), comparison);
      }
      const fractional = term => term?.op === '^' && term.right.type === 'exact' && term.right.d !== '1' &&
        BigInt(term.right.n) > 0n && BigInt(term.right.n) <= 16n && BigInt(term.right.d) <= 16n;
      const onRight = numeric(a);
      const expression = onRight ? b : a;
      let comparison = onRight ? reverse[value.op] : value.op;
      let target = onRight ? a : b;
      if (!numeric(target)) return value;
      let part = expression;
      if (comparison !== '=' && (expression.op === '+' || expression.op === '-')) {
        if (fractional(expression.left) && numeric(expression.right)) {
          part = expression.left;
          target = combine(expression.op === '+' ? '-' : '+', target, expression.right);
        } else if (fractional(expression.right) && numeric(expression.left)) {
          part = expression.right;
          if (expression.op === '-') comparison = reverse[comparison];
          target = expression.op === '-' ? combine('-', expression.left, target)
            : combine('-', target, expression.left);
        }
      }
      if (!fractional(part)) return value;
      const p = BigInt(part.right.n), q = BigInt(part.right.d);
      if ((p % 2n === 0n || q % 2n === 0n) && real(target) < 0) {
        return truth(['>', '≥', '≠'].includes(comparison));
      }
      return operation(comparison, combine('^', part.left, exact(p)), combine('^', target, exact(q)));
    }
    const domains = requirements.filter(value => value.type !== 'boolean' || !value.value);
    const transformed = transform(relation);
    if (transformed === relation && !domains.length) return null;
    const condition = domains.reduce((result, domain) => join('and', result, domain), transformed);
    try { return solveRealCondition(condition, variable, solverSettings.mode) ?? (relation.type === 'boolean' ? condition : null); }
    catch (error) {
      if (!(error instanceof TypeError) && !(error instanceof RangeError)) throw error;
      return relation.type === 'boolean' ? condition : null;
    }
  }

  function restrictSolutions(solution, variable, requirements) {
    if (!requirements.length || solution.type === 'boolean' && !solution.value) return solution;
    if (solution.op === 'or') {
      const left = restrictSolutions(solution.left, variable, requirements);
      const right = restrictSolutions(solution.right, variable, requirements);
      if (left.type === 'boolean' && !left.value) return right;
      if (right.type === 'boolean' && !right.value) return left;
      return operation('or', left, right);
    }
    let domains = requirements;
    if (solution.op === '=' && solution.left.name === variable.name) {
      domains = requirements.map(condition => {
        try { return resolveFunctions(substituteValue(condition, variable.name, solution.right)); }
        catch (error) {
          if (error instanceof RangeError && !error.message.includes('operation limit')) return truth(false);
          throw error;
        }
      });
    }
    if (domains.some(item => item.type === 'boolean' && !item.value)) return truth(false);
    // A positive integer or odd-denominator rational power of a real
    // expression is zero precisely when its base is zero.
    domains = domains.map(test => {
      if (test.op !== '≠' || !zero(test.right)) return test;
      let base = test.left;
      while (base.op === '^' && base.right.type === 'exact' && BigInt(base.right.n) > 0n &&
          BigInt(base.right.d) % 2n === 1n) base = base.left;
      return base === test.left ? test : combine('≠', base, test.right);
    });
    const unique = new Map(domains.filter(item => item.type !== 'boolean').map(item => [JSON.stringify(item), item]));
    return [...unique.values()].reduce((result, domain) => result.type === 'boolean' ? domain : operation('and', result, domain), solution);
  }

  function solveBySubstitution(equations, names, settings) {
    if (equations.length !== 2 || names.size !== 2) return null;
    for (const [index, equation] of equations.entries()) {
      for (const name of names) {
        const other = [...names].find(variable => variable !== name);
        const assignment = isolateElementary(equation, symbol(name), settings, symbol('n1'));
        if (assignment?.type !== 'operation' || assignment.op !== '=') continue;
        const expression = assignment.right;
        const reduced = resolveFunctions(substituteValue(equations[1 - index], name, expression));
        let solutions;
        try { solutions = polynomialCommand('solve', reduced, symbol(other), [], settings); }
        catch (error) {
          if (!(error instanceof TypeError) && !(error instanceof RangeError)) throw error;
          continue;
        }
        if (solutions.type === 'boolean') {
          if (!solutions.value) return solutions;
          continue;
        }
        const alternatives = solutions.type === 'list' ? solutions.items : [solutions];
        if (alternatives.some(item => item.type !== 'operation' || item.op !== '=' || item.left.name !== other)) continue;
        const results = alternatives.map(({ right }) => {
          const evaluated = resolveFunctions(substituteValue(expression, other, right));
          const values = new Map([[name, evaluated], [other, right]]);
          return [...names].map(variable => operation('=', symbol(variable), values.get(variable)))
            .reduce((left, next) => operation('and', left, next));
        });
        return results.reduce((left, next) => operation('or', left, next));
      }
    }
    return null;
  }

  function solveQuadraticSystem(equations, names) {
    if (equations.length !== 2 || names.size !== 2) return null;
    const unknowns = [...names];
    const flatten = value => value.type === 'list' ? value.items.flatMap(flatten)
      : value.op === 'or' ? [...flatten(value.left), ...flatten(value.right)] : [value];
    const roots = (result, name) => {
      if (result.type === 'boolean') return result.value ? null : [];
      const branches = flatten(result);
      return branches.every(branch => branch.op === '=' && branch.left.name === name)
        ? branches.map(branch => branch.right) : null;
    };
    const failure = error => error instanceof TypeError ||
      error instanceof RangeError && !error.message.includes('operation limit');
    for (const name of unknowns) {
      const other = unknowns.find(item => item !== name);
      try {
        const eliminant = eliminatePolynomialPair(equations, symbol(name));
        if (!eliminant || zero(eliminant)) continue;
        const result = polynomialCommand('solve', operation('=', eliminant, exact(0n)), symbol(other), [], { mode: 'exact' });
        const retained = roots(result, other);
        if (!retained) continue;
        const branches = [];
        let unresolved = false;
        for (const value of retained) {
          const reduced = equations.map(eq => substituteValue(eq, other, value));
          let replacements;
          for (const eq of reduced) {
            try {
              replacements = roots(polynomialCommand('solve', eq, symbol(name), [], { mode: 'exact' }), name);
            } catch (error) { if (!failure(error)) throw error; }
            if (replacements) break;
          }
          if (!replacements) { unresolved = true; break; }
          for (const replacement of replacements) {
            const valid = reduced.every(eq => {
              if (eq.type === 'boolean') return eq.value;
              const leftValue = substituteValue(eq.left, name, replacement);
              const rightValue = substituteValue(eq.right, name, replacement);
              const left = toApproximate(leftValue), right = toApproximate(rightValue);
              if (!numeric(left) || !numeric(right)) { unresolved = true; return false; }
              const magnitude = term => ['+', '-'].includes(term.op)
                ? magnitude(term.left) + magnitude(term.right) : Math.abs(real(toApproximate(term)));
              const scale = Math.max(magnitude(leftValue), magnitude(rightValue));
              return Math.abs(real(left) - real(right)) <= 64 * Number.EPSILON * scale;
            });
            if (valid) branches.push(unknowns.map(key =>
              operation('=', symbol(key), key === name ? replacement : value))
              .reduce((left, right) => operation('and', left, right)));
          }
        }
        if (!unresolved) return branches.reduce((left, right) => left ? operation('or', left, right) : right, null) ?? truth(false);
      } catch (error) { if (!failure(error)) throw error; }
    }
    return null;
  }

  function solveAbsolute(equation, variable, settings) {
    if (equation.type !== 'operation') return null;
    const absolute = value => value.type === 'function' && value.name === 'abs' && value.args.length === 1;
    const containsAbsolute = value => {
      if (absolute(value)) return true;
      if (value.type === 'operation') return containsAbsolute(value.left) || containsAbsolute(value.right);
      if (value.type === 'function') return value.args.some(containsAbsolute);
      return false;
    };
    const countAbsolute = value => absolute(value) ? 1
      : value.type === 'operation' ? countAbsolute(value.left) + countAbsolute(value.right)
        : value.type === 'function' ? value.args.reduce((count, arg) => count + countAbsolute(arg), 0) : 0;
    const integerPower = value => {
      const base = value?.type === 'operation' && value.op === '^' && absolute(value.left) ? value.left : null;
      const exponent = base && value.right;
      if (!base || exponent.type !== 'exact' || exponent.d !== '1') return null;
      const power = BigInt(exponent.n);
      if (power <= 0n || power > 64n) return null;
      return { base, exponent: power };
    };
    const leftPower = integerPower(equation.left), rightPower = integerPower(equation.right);
    if (leftPower || rightPower) {
      if (equation.op !== '=' || (leftPower && rightPower)) return null;
      const power = leftPower ?? rightPower;
      const other = leftPower ? equation.right : equation.left;
      if (containsAbsolute(other)) return null;
      if (power.exponent % 2n !== 0n) {
        const target = combine('^', other, exact(1n, power.exponent));
        if (!numeric(target)) return null;
        if (real(target) < 0) return truth(false);
        return solveAbsolute(operation('=', power.base, resolveFunctions(target)), variable, settings);
      }
      const expression = combine('^', power.base.args[0], exact(power.exponent));
      let roots;
      try {
        roots = polynomialCommand('solve', combine('=', expression, other), variable, [], settings);
      } catch (error) {
        if (error instanceof TypeError || error instanceof RangeError) return null;
        throw error;
      }
      if (roots.type === 'boolean') {
        if (!roots.value) return roots;
        try {
          const condition = polynomialCommand('solve', operation('≥', other, exact(0n)), variable, [], settings);
          return condition.type === 'list'
            ? condition.items.reduce((left, right) => operation('or', left, right)) : condition;
        } catch (error) {
          if (!(error instanceof TypeError) && !(error instanceof RangeError)) throw error;
          return operation('≥', other, exact(0n));
        }
      }
      const branches = value => value.type === 'list' ? value.items
        : value.type === 'operation' && value.op === 'or'
          ? [...branches(value.left), ...branches(value.right)] : [value];
      const valid = [];
      for (const branch of branches(roots)) {
        if (branch.type !== 'operation' || branch.op !== '=' ||
            branch.left.type !== 'symbol' || branch.left.name !== variable.name) return null;
        const value = toApproximate(resolveFunctions(substituteValue(other, variable.name, branch.right)));
        if (numeric(value) && real(value) >= 0) valid.push(branch);
      }
      return valid.length ? valid.reduce((left, right) => operation('or', left, right)) : truth(false);
    }
    const leftAbs = absolute(equation.left), rightAbs = absolute(equation.right);
    if (leftAbs === rightAbs) {
      if (equation.op !== '=' || countAbsolute(equation.left) + countAbsolute(equation.right) !== 1) return null;
      const term = leftAbs ? equation.left : equation.right;
      const other = leftAbs ? equation.right : equation.left;
      if (containsAbsolute(other)) return null;
      const zero = value => numeric(value) && real(value) === 0;
      const linear = value => {
        if (absolute(value)) return { coefficient: exact(1n), constant: exact(0n) };
        if (!containsAbsolute(value)) return { coefficient: exact(0n), constant: value };
        if (value.type === 'operation' && ['+', '-'].includes(value.op)) {
          const left = linear(value.left), right = linear(value.right);
          return { coefficient: combine(value.op, left.coefficient, right.coefficient),
            constant: combine(value.op, left.constant, right.constant) };
        }
        if (value.type === 'operation' && value.op === '*') {
          const left = linear(value.left), right = linear(value.right);
          if (zero(left.coefficient)) return { coefficient: combine('*', left.constant, right.coefficient),
            constant: combine('*', left.constant, right.constant) };
          if (zero(right.coefficient)) return { coefficient: combine('*', right.constant, left.coefficient),
            constant: combine('*', right.constant, left.constant) };
          return null;
        }
        if (value.type === 'operation' && value.op === '/') {
          const left = linear(value.left), right = linear(value.right);
          if (!zero(right.coefficient)) return null;
          return { coefficient: combine('/', left.coefficient, right.constant),
            constant: combine('/', left.constant, right.constant) };
        }
        return null;
      };
      const left = linear(equation.left), right = linear(equation.right);
      if (!left || !right) return null;
      const coefficient = combine('-', left.coefficient, right.coefficient);
      if (!numeric(coefficient) || real(coefficient) === 0) return null;
      const target = combine('/', combine('*', exact(-1n), combine('-', left.constant, right.constant)), coefficient);
      if (!numeric(target)) return null;
      if (real(target) < 0) return truth(false);
      return solveAbsolute(operation('=', term, resolveFunctions(target)), variable, settings);
    }
    const term = leftAbs ? equation.left : equation.right;
    const other = leftAbs ? equation.right : equation.left;
    if (containsAbsolute(term.args[0]) || containsAbsolute(other)) return null;
    if (equation.op === '=') {
      const squared = combine('=', combine('^', term.args[0], exact(2n)), combine('^', other, exact(2n)));
      let roots;
      try {
        roots = polynomialCommand('solve', squared, variable, [], settings);
      } catch (error) {
        if (error instanceof TypeError || error instanceof RangeError) return null;
        throw error;
      }
      if (roots.type === 'boolean') {
        if (!roots.value) return roots;
        try {
          const condition = polynomialCommand('solve', operation('≥', other, exact(0n)), variable, [], settings);
          return condition.type === 'list'
            ? condition.items.reduce((left, right) => operation('or', left, right)) : condition;
        } catch (error) {
          if (!(error instanceof TypeError) && !(error instanceof RangeError)) throw error;
          return operation('≥', other, exact(0n));
        }
      }
      const branches = value => value.type === 'list' ? value.items
        : value.type === 'operation' && value.op === 'or'
          ? [...branches(value.left), ...branches(value.right)] : [value];
      const valid = [];
      for (const branch of branches(roots)) {
        if (branch.type !== 'operation' || branch.op !== '=' ||
            branch.left.type !== 'symbol' || branch.left.name !== variable.name) return null;
        const evaluated = toApproximate(resolveFunctions(substituteValue(other, variable.name, branch.right)));
        if (numeric(evaluated) && real(evaluated) >= 0) valid.push(branch);
      }
      return valid.length ? valid.reduce((left, right) => operation('or', left, right)) : truth(false);
    }
    if (!['<', '≤', '>', '≥'].includes(equation.op) || !numeric(other)) return null;
    const op = leftAbs ? equation.op : { '<': '>', '>': '<', '≤': '≥', '≥': '≤' }[equation.op];
    const bound = real(other);
    if (bound < 0) return op === '<' || op === '≤' ? truth(false) : truth(true);
    if (bound === 0) {
      if (op === '<') return truth(false);
      if (op === '≤') return operation('=', term.args[0], exact(0n));
      if (op === '>') return operation('≠', term.args[0], exact(0n));
      return truth(true);
    }
    const negation = combine('*', exact(-1n), other);
    const bounds = op === '<' ? ['>', '<'] : op === '≤' ? ['≥', '≤'] : op === '>' ? ['<', '>'] : ['≤', '≥'];
    if (op === '<' || op === '≤') {
      return operation('and', combine(bounds[0], term.args[0], negation), combine(bounds[1], term.args[0], other));
    }
    return operation('or', combine(bounds[0], term.args[0], negation), combine(bounds[1], term.args[0], other));
  }

  function solveCall(name, args, ignored) {
    if (args.length < 2) throw new TypeError('Supply an equation and a variable.');
    const rawVariables = args.length === 2 && args[1].type === 'list' ? args[1].items : args.slice(1);
    const specs = rawVariables.map(node => variableSpec(node, name !== 'linsolve'));
    const singleCondition = name === 'solve' && specs.length === 1 && args[0].type === 'binary' && args[0].op === 'and';
    if (singleCondition && !specs[0].guess) {
      const ordered = node => ['<', '≤'].includes(node?.op);
      const conjunction = node => {
        if (node.op === 'and') return [...conjunction(node.left), ...conjunction(node.right)];
        if (ordered(node) && ordered(node.left)) return [node.left, { ...node, left: node.left.right }];
        return [node];
      };
      const parts = conjunction(args[0]);
      const variable = specs[0].name;
      const isUnknown = node => node?.type === 'name' && node.name === variable;
      const lower = parts.find(node => ordered(node) && isUnknown(node.right));
      const upper = parts.find(node => ordered(node) && isUnknown(node.left));
      const equation = parts.find(node => node.op === '=');
      if (parts.length === 3 && lower && upper && lower !== upper && equation) {
        const left = { type: 'call', name, args: [equation, args[1]] };
        return visit({ type: 'binary', op: '|', left, right: { ...upper, left: lower } }, ignored);
      }
    }
    let equations = singleCondition ? [args[0]] : splitEquations(args[0]);
    const names = new Set(specs.map(spec => spec.name));
    if (names.size !== specs.length || !names.size) throw new TypeError('Use distinct solution variables.');
    if (specs.length > 1) {
      // In a system, a short coefficient such as ax means a*x when x is an
      // unknown and ax has no definition of its own.
      function coefficientProducts(node) {
        if (node.type === 'name' && /^[a-z]{2}$/.test(node.name) && names.has(node.name[1]) &&
            !names.has(node.name) && !own(scope, node.name) && !parameters.has(node.name) &&
            !constraints.has(node.name) && !ignored.has(node.name)) {
          const [a, x] = node.name;
          return { type: 'binary', op: '*', left: { ...node, name: a }, right: { ...node, name: x, at: node.at + 1 }, at: node.at };
        }
        if (node.type === 'binary') {
          const left = coefficientProducts(node.left), right = coefficientProducts(node.right);
          if (node.op === '^' && node.left.type === 'name' && left.type === 'binary') {
            return { ...left, right: { ...node, left: left.right, right } };
          }
          return { ...node, left, right };
        }
        if (node.type === 'prefix') return { ...node, arg: coefficientProducts(node.arg) };
        return node;
      }
      equations = equations.map(coefficientProducts);
    }
    if (name === 'solve' && specs.length > 1 && specs.some(spec => spec.guess)) {
      if (specs.length > 8 || equations.length !== specs.length) {
        throw new RangeError('Numerical systems require equally many equations and variables, up to eight.');
      }
      const residuals = equations.map(residualNode);
      const point = specs.map(spec => realArgument(spec.guess, ignored) ?? 0);
      const found = numericalSystem(x => sampleAt([...names], x, residuals, ignored), point);
      if (!found) return { type: 'string', value: 'no solution found' };
      return specs.map((spec, i) => operation('=', symbol(spec.name), approximate(found[i])))
        .reduce((left, right) => logical('and', left, right));
    }
    const free = new Set([...ignored, ...names]);
    const enclosingSolve = symbolicSolve;
    symbolicSolve = name === 'solve' || enclosingSolve;
    let values;
    try { values = equations.map(equation => visit(equation, free)); }
    finally { symbolicSolve = enclosingSolve; }
    if (name === 'linsolve' || values.length > 1 || specs.length > 1 || args[0].type === 'list') {
      if (specs.some(spec => spec.guess)) throw new TypeError('Initial guesses for systems are unsupported.');
      let decimal = false;
      const rationalize = value => {
        if (value.type === 'approximate') { decimal = true; return numberLiteral(String(value.value), 'exact'); }
        if (value.type === 'operation') return operation(value.op, rationalize(value.left), rationalize(value.right));
        return value;
      };
      try {
        const result = linearSystem(values.map(rationalize), [...names], name === 'linsolve');
        return decimal ? toApproximate(result) : result;
      } catch (error) {
        if (name !== 'solve' || !(error instanceof TypeError)) throw error;
        const result = solveBySubstitution(values, names, solverSettings) ?? solveQuadraticSystem(values, names);
        if (!result) throw error;
        return result;
      }
    }
    const variable = symbol(specs[0].name);
    const requirements = name === 'solve' ? sourceDomain(equations[0], free) : [];
    if (name === 'solve' && values[0].op === '=') {
      const unguard = value => {
        while (value.op === '|') {
          requirements.push(value.right);
          value = value.left;
        }
        return value;
      };
      values[0] = operation('=', unguard(values[0].left), unguard(values[0].right));
    }
    const reduced = requirements.some(req => req.op === '≠') ? cancelGuardedQuotients(values[0]) : values[0];
    let relation = name === 'solve' ? removeNonzeroFactors(reduced) : reduced;
    // Apply inverse identities on the real domain recorded from the
    // original expression. In particular a log of a product would lose
    // the requirement that the individual arguments are positive.
    if (name === 'solve') {
      const ln = value => value.type === 'function' && value.name === 'ln' && value.args.length === 1;
      while (relation.op === '=') {
        const { left, right } = relation;
        if (left.type === 'function' && right.type === 'function' && left.name === right.name &&
            ['ln', 'sqrt', 'exp', 'arctan'].includes(left.name) &&
            left.args.length === 1 && right.args.length === 1) {
          relation = operation('=', left.args[0], right.args[0]);
          continue;
        }
        if (left.op === '^' && right.op === '^' && JSON.stringify(left.left) === JSON.stringify(right.left)) {
          const base = left.left;
          if (base.type === 'constant' && ['e', 'pi'].includes(base.name) ||
              numeric(base) && combine('>', base, exact(0n)).value && combine('≠', base, exact(1n)).value) {
            relation = operation('=', left.right, right.right);
            continue;
          }
        }
        const logs = zero(right) ? left : zero(left) ? right : null;
        if (['+', '-'].includes(logs?.op) && ln(logs.left) && ln(logs.right)) {
          const [u, v] = [logs.left.args[0], logs.right.args[0]];
          relation = logs.op === '+' ? operation('=', combine('*', u, v), exact(1n)) : operation('=', u, v);
          continue;
        }
        break;
      }
    }
    let periodicParameter;
    if (name === 'solve') {
      const restricted = solveRestrictedReal(relation, equations[0], variable, free, requirements);
      if (restricted) return restricted;
      let suffix = 1;
      while (own(scope, 'n' + suffix) || containsSymbol(relation, 'n' + suffix) ||
          new RegExp('\\bn' + suffix + '\\b', 'i').test(source)) suffix++;
      periodicParameter = periodicSymbol('n' + suffix);
      const elementary = solveElementaryReal(relation, variable, periodicParameter, requirements);
      if (elementary) return resolveFunctions(elementary);
      if (!specs[0].guess && requirements.every(requirement => requirement.type === 'boolean' && requirement.value)) {
        try {
          const harmonic = solveHarmonics(relation, variable, solverSettings, periodicParameter, piMultiple);
          if (harmonic) return resolveFunctions(harmonic);
        } catch (error) {
          if (!(error instanceof RangeError) || error.message !== 'Cannot express all zeros in the requested mode.') throw error;
          notice = 'Exact forms for these periodic roots are unavailable. Use approximate evaluation.';
          return values[0];
        }
      }
      const absolute = solveAbsolute(values[0], variable, solverSettings);
      if (absolute) return absolute;
    }
    let result;
    try {
      result = polynomialCommand(name, relation, variable, [], solverSettings);
    } catch (error) {
      if (!(error instanceof TypeError)) throw error;
      if (name === 'solve' && relation.op === '=' && (zero(relation.right) || zero(relation.left))) {
        const product = zero(relation.right) ? relation.left : relation.right;
        if (product.op === '*') {
          const factors = item => item.op === '*' ? [...factors(item.left), ...factors(item.right)] : [item];
          const solved = new Map();
          let complete = true;
          for (const factor of factors(product)) {
            const equality = operation('=', factor, exact(0n));
            try {
              let roots;
              try { roots = polynomialCommand('solve', equality, variable, [], solverSettings); }
              catch (failure) {
                if (!(failure instanceof TypeError)) throw failure;
                const elementary = isolateElementary(reduceTrigZero(equality, variable), variable, settings, periodicParameter);
                roots = elementary ? resolveFunctions(elementary) : linearSystem([equality], [variable.name], false);
              }
              for (const root of roots.type === 'list' ? roots.items : [roots]) solved.set(JSON.stringify(root), root);
            } catch (failure) {
              if (!(failure instanceof TypeError)) throw failure;
              complete = false;
            }
          }
          if (complete) {
            const branches = [...solved.values()];
            const union = branches.some(branch => branch.type === 'boolean' && branch.value) ? truth(true)
              : branches.filter(branch => branch.type !== 'boolean').reduce((left, right) =>
                left ? operation('or', left, right) : right, null) ?? truth(false);
            return restrictSolutions(union, variable, requirements);
          }
        }
      }
      if (name === 'solve' && values[0].op === '=') {
        try { return restrictSolutions(linearSystem(values, [variable.name], false), variable, requirements); }
        catch (failure) { if (!(failure instanceof TypeError)) throw failure; }
      }
      if (name === 'solve' && relation.op === '=') {
        try {
          const cleared = clearSymbolicDivisors(relation, variable);
          if (cleared) {
            let solved;
            try { solved = polynomialCommand('solve', cleared.equation, variable, [], solverSettings); }
            catch (failure) {
              if (!(failure instanceof TypeError)) throw failure;
              solved = isolateElementary(cleared.equation, variable, settings, periodicParameter)
                ?? linearSystem([cleared.equation], [variable.name], false);
            }
            const choices = solved.type === 'list' ? solved.items.reduce((left, right) => logical('or', left, right)) : solved;
            return restrictSolutions(choices, variable, [...requirements, ...cleared.conditions]);
          }
        } catch (failure) {
          if (!(failure instanceof TypeError)) throw failure;
        }
      }
      if (!specs[0].guess && solverSettings.mode === 'exact' && values[0].type === 'operation') {
        notice = 'An exact solution could not be resolved. Use approximate evaluation to search numerically.';
        return values[0];
      }
      if (name !== 'solve' || values[0].type !== 'operation' || values[0].op !== '=') throw error;
      if (!specs[0].guess) {
        const interval = waveRootInterval(values[0], variable, term => {
          if (containsSymbol(term, variable.name)) return NaN;
          try {
            const value = toApproximate(term);
            return numeric(value) ? real(value) : NaN;
          } catch (failure) {
            if (!(failure instanceof RangeError) || failure.message.includes('operation limit')) throw failure;
            return NaN;
          }
        });
        const residual = residualNode(equations[0]);
        const evaluate = x => sampleAt([variable.name], [x], [residual], ignored)?.[0] ?? NaN;
        const search = interval ? numericalRoots(evaluate, ...interval) : numericalRootsAcrossScales(evaluate);
        if (search.roots.length) {
          const limit = 48;
          notice = search.roots.length > limit
            ? 'Showing the 48 numerical candidates nearest zero. Supply bounds to narrow the search.'
            : search.zeroRun ? 'Numerical samples contained a run of zeros. A zero interval or loss of precision is possible.'
            : interval ? 'Numerical search within derived bounds. Other solutions may exist.'
            : 'Numerical search across several scales. Other solutions may exist. Supply bounds to target a region.';
          const candidates = search.roots.length > limit
            ? [...search.roots].sort((a, b) => Math.abs(a) - Math.abs(b)).slice(0, limit).sort((a, b) => a - b)
            : search.roots;
          return candidates.map(x => operation('=', variable, approximate(x)))
            .reduce((left, right) => operation('or', left, right));
        }
      }
      let root;
      try {
        root = findRoot(equations[0], specs[0], ignored);
      } catch (failure) {
        if (!(failure instanceof TypeError) || specs[0].guess) throw failure;
        root = null;
      }
      if (root !== null) {
        notice = 'Numerical search found one candidate. Other solutions may exist.';
        return operation('=', variable, approximate(root));
      }
      if (specs[0].guess) return { type: 'string', value: 'no solution found' };
      notice = 'No solution was resolved. The original equation is shown.';
      return values[0];
    }
    const alternatives = result.type === 'list' ? result.items.reduce((left, right) => logical('or', left, right)) : result;
    return restrictSolutions(alternatives, variable, requirements);
  }
  function boundedSolutions(result, variable, range) {
    const [lo, hi, includeLo, includeHi, exactLo, exactHi] = range;
    if (result.type === 'boolean' && !result.value) return result;
    const branches = value => value.type === 'operation' && value.op === 'or'
      ? [...branches(value.left), ...branches(value.right)] : [value];
    const precision = (a, b) => 32 * Number.EPSILON * Math.max(Math.abs(a), Math.abs(b));
    const tolerance = precision(lo, hi);
    const within = (x, value) => {
      const above = exactLo?.type === 'exact' && value.type === 'exact'
        ? combine(includeLo ? '≥' : '>', value, exactLo).value
        : includeLo ? x >= lo - precision(x, lo) : x > lo + precision(x, lo);
      const below = exactHi?.type === 'exact' && value.type === 'exact'
        ? combine(includeHi ? '≤' : '<', value, exactHi).value
        : includeHi ? x <= hi + precision(x, hi) : x < hi - precision(x, hi);
      return above && below;
    };
    const realValue = value => {
      const converted = toApproximate(value);
      return numeric(converted) ? real(converted) : NaN;
    };
    const solutions = [];
    for (const branch of branches(result)) {
      if (branch.type !== 'operation' || branch.op !== '=' || branch.left.type !== 'symbol' || branch.left.name !== variable) return null;
      const candidate = branch.right;
      const direct = realValue(candidate);
      if (Number.isFinite(direct)) {
        const coefficient = piMultiple(candidate);
        if (within(direct, candidate)) solutions.push({ x: direct, value: coefficient ? combine('*', coefficient, constant('pi')) : candidate });
        continue;
      }
      const periodicName = value => {
        if (value.type === 'symbol' && value.integerParameter) return value.name;
        if (value.type === 'operation') return periodicName(value.left) ?? periodicName(value.right);
        if (value.type === 'function') return value.args.map(periodicName).find(Boolean);
      };
      const integerParameter = periodicName(candidate);
      if (!integerParameter) return null;
      // Interpolation from n=0 and n=1 is valid only for an affine family.
      // Nonlinear families may place infinitely many roots in a finite window.
      const affine = term => {
        if (!containsSymbol(term, integerParameter)) return true;
        if (term.type === 'symbol') return true;
        if (term.op === '+' || term.op === '-') return affine(term.left) && affine(term.right);
        if (term.op === '/' && !containsSymbol(term.right, integerParameter)) return affine(term.left);
        if (term.op === '*') return !containsSymbol(term.left, integerParameter) && affine(term.right) ||
          !containsSymbol(term.right, integerParameter) && affine(term.left);
        return false;
      };
      if (!affine(candidate)) return null;
      const sample = n => resolveFunctions(substituteValue(candidate, integerParameter, exact(BigInt(n))));
      const base = realValue(sample(0)), step = realValue(sample(1)) - base;
      if (!Number.isFinite(base) || !Number.isFinite(step) || step === 0) return null;
      const indices = [(lo - base) / step, (hi - base) / step].sort((a, b) => a - b);
      const low = Math.ceil(indices[0] - tolerance / Math.abs(step));
      const high = Math.floor(indices[1] + tolerance / Math.abs(step));
      if (!Number.isSafeInteger(low) || !Number.isSafeInteger(high) || high - low > 64) {
        throw new RangeError('Use a smaller interval for a periodic solution.');
      }
      for (let k = low; k <= high; k++) {
        const value = sample(k), x = realValue(value);
        const coefficient = piMultiple(value);
        if (within(x, value)) solutions.push({ x, value: coefficient ? combine('*', coefficient, constant('pi')) : value });
      }
    }
    solutions.sort((a, b) => a.x - b.x);
    const equations = solutions.filter(({ x }, i) => i === 0 || Math.abs(x - solutions[i - 1].x) > precision(x, solutions[i - 1].x))
      .map(({ value }) => operation('=', symbol(variable), value));
    return equations.reduce((union, equation) => union ? operation('or', union, equation) : equation, null) ?? truth(false);
  }

  function boundedTrig(equation, variable, range, ignored) {
    if (equation.op !== '=') return null;
    const circle = node => node.type === 'call' && ['sin', 'cos', 'tan'].includes(node.name) && node.args.length === 1;
    const call = circle(equation.left) ? equation.left : circle(equation.right) ? equation.right : null;
    if (!call) return null;
    const free = new Set([...ignored, variable.name]);
    const phase = visit(call.args[0], free);
    const target = visit(call === equation.left ? equation.right : equation.left, free);
    if (phase.name === variable.name) return null;
    const angle = symbol('phase');
    const families = isolateElementary(operation('=', { type: 'function', name: call.name, args: [angle] }, target),
      angle, settings, periodicSymbol('n1'));
    if (!families || families.type === 'boolean') return families;
    const bounds = range.slice(0, 2).map(approximate);
    try {
      const derivative = polynomialCommand('d', phase, variable);
      if (zero(derivative)) return null;
      const extrema = polynomialCommand('zeros', derivative, variable, [], { mode: 'auto' }).items;
      const points = [...bounds, ...extrema.filter(point => {
        const x = toApproximate(point);
        return numeric(x) && real(x) > range[0] && real(x) < range[1];
      })];
      const values = points.map(point => toApproximate(substituteValue(phase, variable.name, point)));
      if (!values.every(numeric)) return null;
      const phases = boundedSolutions(families, angle.name, [Math.min(...values.map(real)), Math.max(...values.map(real)), true, true]);
      if (!phases || phases.type === 'boolean') return phases;
      const assignments = solution => solution.op === 'or' ? [...assignments(solution.left), ...assignments(solution.right)] : [solution];
      const candidates = [];
      for (const { right } of assignments(phases)) {
        const isolated = isolateElementary(operation('=', phase, right), variable, settings, symbol('n1'));
        const rootValue = isolated ?? polynomialCommand('solve', operation('=', phase, toApproximate(right)), variable, [], { mode: 'auto' });
        if (rootValue.type === 'boolean' && !rootValue.value) continue;
        const roots = rootValue.type === 'list' ? rootValue.items : assignments(rootValue);
        if (roots.some(root => root.op !== '=' || root.left.name !== variable.name)) return null;
        candidates.push(...roots);
      }
      const union = candidates.reduce((left, right) => left ? operation('or', left, right) : right, null);
      return union ? boundedSolutions(union, variable.name, range) : truth(false);
    } catch (error) {
      if (!(error instanceof TypeError) && !(error instanceof RangeError) || error.message.includes('operation limit')) throw error;
      return null;
    }
  }

  function compareOrCombine(op, left, right) {
    if (!['=', '≠', '<', '≤', '>', '≥'].includes(op) || numeric(left) && numeric(right)) return combine(op, left, right);
    const result = combine(op, left, right);
    if (result.type !== 'operation') return result;
    try {
      const a = toApproximate(left), b = toApproximate(right);
      if (!numeric(a) || !numeric(b)) return result;
      const difference = Math.abs(real(a) - real(b));
      const uncertainty = 16 * Number.EPSILON * Math.max(Math.abs(real(a)), Math.abs(real(b)));
      return difference > uncertainty ? combine(op, a, b) : result;
    } catch (error) {
      if (!(error instanceof TypeError) && (!(error instanceof RangeError) || error.message.includes('operation limit'))) throw error;
      return result;
    }
  }

  function resolveFunctions(value) {
    if (value.type === 'function') {
      if (value.name === 'piecewise') {
        for (let i = 0; i < value.args.length; i += 2) {
          if (!value.args[i + 1]) return resolveFunctions(value.args[i]);
          const condition = resolveFunctions(value.args[i + 1]);
          if (condition.type !== 'boolean') return { ...value, args: value.args.slice(i) };
          if (condition.value) return resolveFunctions(value.args[i]);
        }
        return undefValue();
      }
      if (value.name === 'd') return value;
      const resolved = mathFunction(value.name, value.args.map(resolveFunctions), value.radians ? { ...settings, angle: 'radian' } : settings);
      return value.radians && resolved.type === 'function' ? { ...resolved, radians: true } : resolved;
    }
    if (value.type === 'operation') {
      if (value.op === 'not') {
        const right = resolveFunctions(value.right);
        return right.type === 'boolean' ? truth(!right.value) : operation('not', undefined, right);
      }
      const left = resolveFunctions(value.left);
      if (decidesBoolean(value.op, left)) return left;
      const right = resolveFunctions(value.right);
      if (value.op === 'and' || value.op === 'or') return logical(value.op, left, right);
      if (value.op === '/') {
        const numerator = piMultiple(left), denominator = piMultiple(right);
        if (numerator && denominator && !zero(denominator)) return combine('/', numerator, denominator);
      }
      return compareOrCombine(value.op, left, right);
    }
    return value;
  }

  function domainOf(expression, variable, original, ignored) {
    const unresolved = () => ({ type: 'function', name: 'domain', args: [expression, symbol(variable)] });
    if (original.type === 'call' && original.name === 'piecewise') {
      const invert = condition => {
        if (condition.type === 'boolean') return truth(!condition.value);
        if (condition.op === 'and' || condition.op === 'or') {
          return logical(condition.op === 'and' ? 'or' : 'and', invert(condition.left), invert(condition.right));
        }
        const complement = { '=': '≠', '≠': '=', '<': '≥', '≤': '>', '>': '≤', '≥': '<' }[condition.op];
        return complement ? operation(complement, condition.left, condition.right) : operation('not', undefined, condition);
      };
      const both = (a, b) => a.type === 'boolean' ? (a.value ? b : a)
        : b.type === 'boolean' ? (b.value ? a : b) : operation('and', a, b);
      const either = (a, b) => a.type === 'boolean' ? (a.value ? a : b)
        : b.type === 'boolean' ? (b.value ? b : a) : operation('or', a, b);
      let uncovered = truth(true), result = truth(false);
      for (let i = 0; i < original.args.length; i += 2) {
        if (uncovered.type === 'boolean' && !uncovered.value) break;
        const branch = original.args[i];
        const condition = original.args[i + 1] ? visit(original.args[i + 1], ignored) : truth(true);
        const active = both(uncovered, condition);
        if (active.type !== 'boolean' || active.value) {
          let domain;
          try { domain = domainOf(visit(branch, ignored), variable, branch, ignored); }
          catch (error) {
            if (!(error instanceof RangeError) || error.message.includes('operation limit')) throw error;
            domain = truth(false);
          }
          if (domain.type === 'function' && domain.name === 'domain') return unresolved();
          result = either(result, both(active, domain));
        }
        uncovered = both(uncovered, invert(condition));
      }
      try { return solveRealCondition(result, symbol(variable), solverSettings.mode) ?? result; }
      catch (error) {
        if (!(error instanceof TypeError) && (!(error instanceof RangeError) || error.message.includes('operation limit'))) throw error;
        return result;
      }
    }
    const zero = exact(0n), one = exact(1n), requirements = [];
    const add = (op, left, right) => {
      const condition = combine(op, left, right);
      if (condition.type === 'boolean' || condition.left?.name === variable) { requirements.push(condition); return; }
      try { requirements.push(polynomialCommand('solve', condition, symbol(variable), [], settings)); }
      catch (error) {
        if (!(error instanceof TypeError) && !(error instanceof RangeError)) throw error;
        requirements.push(condition);
      }
    };
    function inspect(value) {
      if (value.type === 'operation') {
        if (!['+', '-', '*', '/', '^'].includes(value.op)) return false;
        if (value.op === '/') add('≠', value.right, zero);
        if (value.op === '^') {
          if (value.right.type !== 'exact') {
            const base = toApproximate(value.left);
            return numeric(base) && real(base) > 0 && inspect(value.right);
          }
          const even = BigInt(value.right.d) % 2n === 0n;
          const negative = BigInt(value.right.n) < 0n;
          if (even) add(negative ? '>' : '≥', value.left, zero);
          else if (negative) add('≠', value.left, zero);
        }
        return inspect(value.left) && inspect(value.right);
      }
      if (value.type === 'function') {
        const [argument, base] = value.args;
        if (value.name === 'sqrt') add('≥', argument, zero);
        else if (['ln', 'log'].includes(value.name)) {
          add('>', argument, zero);
          if (base) { add('>', base, zero); add('≠', base, one); }
        } else if (['arcsin', 'arccos'].includes(value.name)) {
          add('≥', argument, exact(-1n)); add('≤', argument, one);
        } else if (['tan', 'sec', 'cot', 'csc'].includes(value.name)) {
          add('≠', { type: 'function', name: ['tan', 'sec'].includes(value.name) ? 'cos' : 'sin', args: [argument] }, zero);
        } else if (!['abs', 'sin', 'cos', 'arctan', 'floor', 'ceiling'].includes(value.name)) return false;
        return value.args.every(inspect);
      }
      return numeric(value) || value.type === 'symbol' || (value.type === 'constant' && ['pi', 'e'].includes(value.name));
    }
    function denominators(node) {
      if (node.type === 'binary') {
        if (node.op === '/') add('≠', visit(node.right, ignored), zero);
        denominators(node.left);
        denominators(node.right);
      }
      if (node.arg) denominators(node.arg);
      for (const arg of node.args ?? []) denominators(arg);
    }
    denominators(original);
    if (!inspect(expression)) return unresolved();
    if (requirements.some(item => item.type === 'boolean' && !item.value)) return truth(false);
    const unique = new Map(requirements.filter(item => item.type !== 'boolean').map(item => [JSON.stringify(item), item]));
    const restricted = [...unique.values()];
    return restricted.reduce((left, right) => left ? operation('and', left, right) : right, null) ?? truth(true);
  }

  function calculusCall(name, args, ignored) {
    if (name === 'laplace' || name === 'ilaplace') {
      const tSym = args[1], sSym = args[2];
      if (tSym?.type !== 'name' || sSym?.type !== 'name') throw new TypeError('Supply variable names for transform.');
      transformDepth++;
      let e;
      try { e = visit(args[0], new Set([...ignored, tSym.name, sSym.name])); }
      finally { transformDepth--; }
      return name === 'laplace'
        ? laplaceTransform(e, tSym.name, sSym.name, settings)
        : inverseLaplaceTransform(e, tSym.name, sSym.name, settings);
    }
    if (name === 'grad' || name === 'hessian' || name === 'jacobian') {
      if (args[1]?.type !== 'list' || !args[1].items.length || !args[1].items.every(v => v.type === 'name')) {
        throw new TypeError('Supply a list of variable names, e.g. {x, y}.');
      }
      const varNames = args[1].items.map(v => v.name);
      const ig = new Set([...ignored, ...varNames]);
      if (name === 'jacobian') {
        if (args[0]?.type !== 'list' || !args[0].items.length) throw new TypeError('Supply a list of expressions.');
        const exprs = args[0].items.map(item => visit(item, ig));
        return jacobianExpr(exprs, varNames, settings);
      }
      const e = visit(args[0], ig);
      return name === 'grad' ? gradientExpr(e, varNames, settings) : hessianExpr(e, varNames, settings);
    }
    const spec = variableSpec(args[1], ['tangentline', 'normalline', 'nderivative'].includes(name));
    const variable = spec.name;
    const sampling = sample;
    const samplePoint = sampling?.get(variable);
    if (samplePoint) sampling.delete(variable);
    let expr;
    try { expr = visit(args[0], new Set([...ignored, variable])); }
    finally { if (samplePoint) sampling.set(variable, samplePoint); }
    const at = x => sampleAt([variable], [x], [args[0]], new Set([...ignored, variable]))?.[0] ?? NaN;
    if (name === 'arclen') {
      const lower = realArgument(args[2], ignored), upper = realArgument(args[3], ignored);
      if (![lower, upper].every(Number.isFinite)) throw new RangeError('Arc length requires finite bounds.');
      const start = visit(args[2], ignored), end = visit(args[3], ignored);
      const width = mathFunction('abs', [combine('-', end, start)], settings);
      const length = curve => {
        if (lower === upper) return exact(0n);
        const derivative = diffExpr(curve, variable, 1, settings);
        if (numeric(derivative)) {
          return combine('*', width, squareRoot(combine('+', exact(1n), combine('^', derivative, exact(2n)))));
        }
        const integrand = x => {
          const slope = toApproximate(substituteValue(derivative, variable, approximate(x)));
          if (!numeric(slope)) return NaN;
          return Math.hypot(1, real(slope));
        };
        const result = numericalIntegrate(integrand, Math.min(lower, upper), Math.max(lower, upper));
        if (result.warning) throw new RangeError('Arc length did not converge over these bounds.');
        return approximate(result.value);
      };
      return expr.type === 'list' ? list(expr.items.map(length)) : length(expr);
    }
    if (name === 'taylor' || name === 'series' || name === 'dominantterm') {
      const point = args[name === 'dominantterm' ? 2 : 3];
      const center = point ? visit(point, ignored) : exact(0n);
      if (name === 'dominantterm') return dominantTermExpr(expr, variable, center, resolveFunctions, settings);
      const order = visit(args[2], ignored);
      if (integer(order) > 12n || integer(order) < 0n) throw new RangeError('Series order must be between 0 and 12.');
      return (name === 'series' ? seriesExpr : taylorExpr)(expr, variable, order, center, resolveFunctions, settings);
    }
    if (name === 'domain') return domainOf(expr, variable, args[0], new Set([...ignored, variable]));
    if (name === 'sumseq' || name === 'prodseq') {
      return seqAggregate(name === 'prodseq', expr, variable, visit(args[2], ignored), visit(args[3], ignored), resolveFunctions);
    }
    if (['fmin', 'fmax', 'nfmin', 'nfmax'].includes(name)) {
      const lower = realArgument(args[2], ignored) ?? -Infinity;
      const upper = realArgument(args[3], ignored) ?? Infinity;
      const searchMax = name.endsWith('max');
      const unbounded = !Number.isFinite(lower) || !Number.isFinite(upper);
      const unrestricted = unbounded && sourceDomain(args[0], new Set([...ignored, variable])).every(req => req.type === 'boolean' && req.value);
      if (unrestricted) {
        let coefficients;
        try { coefficients = polynomialCommand('polycoeffs', expr, symbol(variable)).items; }
        catch (error) { if (!(error instanceof TypeError) && !(error instanceof RangeError)) throw error; }
        if (coefficients?.length === 3 && (real(coefficients[0]) < 0) === searchMax) {
          const [a, b] = coefficients;
          const vertex = combine('/', b, combine('*', exact(-2n), a));
          const x = real(vertex);
          const point = x < lower ? visit(args[2], ignored) : x > upper ? visit(args[3], ignored) : vertex;
          return name.startsWith('n') ? toApproximate(point) : operation('=', symbol(variable), point);
        }
      }
      const low = Number.isFinite(lower) ? lower : Number.isFinite(upper) ? upper - 200 : -100;
      const high = Number.isFinite(upper) ? upper : Number.isFinite(lower) ? lower + 200 : 100;
      const found = numericalExtrema(name.endsWith('max'), at, low, high);
      if ((!Number.isFinite(lower) && found === low) || (!Number.isFinite(upper) && found === high)) {
        if (name.startsWith('n')) throw new RangeError('No bounded extremum found. Supply a closed interval.');
        const direction = found === low ? -1 : 1;
        const limit = rationalLimitAtInfinity(expr, symbol(variable), direction);
        if (unrestricted && isInfinity(limit) && (infinitySign(limit) > 0) === searchMax) return truth(false);
        throw new RangeError('The search did not establish an extremum. Supply a closed interval.');
      }
      let result = approximate(found);
      if (!name.startsWith('n') && !approximating) {
        const edge = found === lower ? args[2] : found === upper ? args[3] : null;
        if (edge) result = visit(edge, ignored);
        else try {
          const derivative = removeNonzeroFactors(operation('=', diffExpr(expr, variable, 1, settings), exact(0n))).left;
          const critical = polynomialCommand('zeros', derivative, symbol(variable), [], settings);
          const exactPoint = critical.items?.find(item => {
            const value = toApproximate(item);
            return numeric(value) && Math.abs(real(value) - found) <= 1e-7 * Math.max(1, Math.abs(found));
          });
          if (exactPoint) result = exactPoint;
        } catch (error) {
          if (!(error instanceof TypeError) && !(error instanceof RangeError)) throw error;
        }
      }
      return name.startsWith('n') ? result : operation('=', symbol(variable), result);
    }
    if (name === 'limit') {
      const direction = args[3] ? Number(integer(visit(args[3], ignored))) : 0;
      return limitExpr(expr, variable, visit(args[2], ignored), direction, toApproximate, settings);
    }
    if (name === 'tangentline' || name === 'normalline') {
      const point = spec.guess ?? args[2];
      if (!point || (spec.guess && args[2])) throw new TypeError('Supply a point on the curve.');
      return tangentOrNormal(name === 'normalline', expr, variable, visit(point, ignored), resolveFunctions, settings);
    }
    if (name === 'integral' || name === 'nint') {
      let anti = name === 'integral' && antiderivative(expr, variable, settings);
      if (name === 'integral' && !anti) {
        try { anti = polynomialCommand('integral', expr, symbol(variable)); }
        catch (error) {
          if (!(error instanceof TypeError) && !(error instanceof RangeError)) throw error;
        }
      }
      if (args.length < 4) {
        if (!anti) return { type: 'function', name: 'integral', args: [expr, symbol(variable), ...args.slice(2).map(arg => visit(arg, ignored))] };
        const primitive = args[2] ? combine('+', anti, visit(args[2], ignored)) : anti;
        const parameter = parameters.get(variable);
        return parameter ? resolveFunctions(substituteValue(primitive, variable, parameter)) : primitive;
      }
      const lower = visit(args[2], ignored), upper = visit(args[3], ignored);
      const bound = value => {
        const resolved = toApproximate(value);
        return isInfinity(resolved) ? infinitySign(resolved) * Infinity : numeric(resolved) ? real(resolved) : NaN;
      };
      const lo = bound(lower), hi = bound(upper);
      if (name === 'integral') {
        const reciprocal = scaledReciprocalIntegral(expr, variable, lower, upper);
        if (reciprocal) return reciprocal;
      }
      if (Number.isNaN(lo) || Number.isNaN(hi)) {
        if (!anti) return { type: 'function', name, args: [expr, symbol(variable), lower, upper] };
        return combine('-', resolveFunctions(substituteValue(anti, variable, upper)),
          resolveFunctions(substituteValue(anti, variable, lower)));
      }
      if (lo === hi && Number.isFinite(lo)) {
        const enclosing = sample;
        sample = new Map(enclosing);
        sample.set(variable, lower);
        try {
          const free = new Set([...ignored, variable]);
          if (sourceDomain(args[0], free).some(condition => condition.type === 'boolean' && !condition.value)) return undefValue();
        } catch (error) {
          if (!(error instanceof RangeError) || error.message.includes('operation limit')) throw error;
          return undefValue();
        } finally { sample = enclosing; }
      }
      const pieces = piecewiseIntervals(expr, variable, lower, upper, lo, hi);
      if (pieces) {
        let total = exact(0n);
        for (const piece of pieces) {
          if (!piece.expression) throw new RangeError('Integrand is undefined on part of the interval.');
          const integral = numericalIntegrate(at, bound(piece.lower), bound(piece.upper));
          if (integral.warning) throw new RangeError('Integral did not converge over these bounds.');
          let result = approximate(integral.value);
          const primitive = name === 'integral' && antiderivative(piece.expression, variable, settings);
          if (primitive) {
            try {
              const value = combine('-', resolveFunctions(substituteValue(primitive, variable, piece.upper)),
                resolveFunctions(substituteValue(primitive, variable, piece.lower)));
              const checked = toApproximate(value);
              if (numeric(checked) && Math.abs(real(checked) - integral.value) <= 1e-8 * Math.max(1, Math.abs(integral.value))) result = value;
            } catch (error) {
              if (!(error instanceof RangeError) || error.message.includes('operation limit')) throw error;
            }
          }
          total = combine('+', total, result);
        }
        return total;
      }
      let exactIntegral, evaluatedIntegral;
      if (anti && Number.isFinite(lo) && Number.isFinite(hi)) {
        try {
          exactIntegral = combine('-', resolveFunctions(substituteValue(anti, variable, upper)),
            resolveFunctions(substituteValue(anti, variable, lower)));
          evaluatedIntegral = toApproximate(exactIntegral);
        } catch (error) {
          if (!(error instanceof RangeError)) throw error;
        }
        if (evaluatedIntegral && !numeric(evaluatedIntegral)) {
          // Validate each integrable variable-dependent factor, without
          // assigning arbitrary values to the free coefficients.
          function cores(value) {
            if (!containsSymbol(value, variable)) return [];
            if (value.op === '+' || value.op === '-') return [...cores(value.left), ...cores(value.right)];
            if (value.op === '*') {
              if (!containsSymbol(value.left, variable)) return cores(value.right);
              if (!containsSymbol(value.right, variable)) return cores(value.left);
            }
            if (value.op === '/' && !containsSymbol(value.right, variable)) return cores(value.left);
            return [value];
          }
          const separable = cores(expr).every(core => {
            const at = x => {
              try {
                const value = toApproximate(substituteValue(core, variable, approximate(x)));
                return numeric(value) ? real(value) : NaN;
              } catch (error) { if (error instanceof RangeError) return NaN; throw error; }
            };
            return !numericalIntegrate(at, lo, hi).warning;
          });
          if (separable) return exactIntegral;
        }
      }
      const integral = numericalIntegrate(at, lo, hi);
      if (integral.warning) throw new RangeError('Integral did not converge over these bounds.');
      if (numeric(evaluatedIntegral) &&
          Math.abs(real(evaluatedIntegral) - integral.value) <= 1e-7 * Math.max(1, Math.abs(integral.value))) return exactIntegral;
      return approximate(integral.value);
    }
    const order = args[2] ? Number(integer(visit(args[2], ignored))) : 1;
    if (!Number.isInteger(order) || Math.abs(order) > 10 || (name === 'nderivative' && ![1, 2].includes(order))) {
      throw new RangeError('Unsupported derivative order.');
    }
    let result = expr;
    if (order >= 0) result = diffExpr(expr, variable, order, settings, resolveFunctions);
    else for (let i = 0; i > order; i--) {
      result = antiderivative(result, variable, settings);
      if (!result) throw new TypeError('An antiderivative could not be resolved.');
    }
    const point = spec.guess ? visit(spec.guess, ignored) : samplePoint ?? parameters.get(variable) ?? constraints.get(variable) ?? scope[variable];
    if (name === 'nderivative' && (!point || ignored.has(variable))) throw new TypeError('Supply an evaluation point for nDerivative.');
    if (name === 'nderivative') {
      const target = toApproximate(point);
      if (!numeric(target)) throw new TypeError('Supply a finite numerical derivative point.');
      const numerical = numericalSlope(at, real(target));
      if (order === 1) return approximate(numerical);
    }
    if (point && (samplePoint || !ignored.has(variable))) {
      const target = toApproximate(point);
      if (numeric(target)) {
        const enclosing = sample;
        sample = new Map(enclosing);
        sample.set(variable, point);
        try {
          const free = new Set([...ignored, variable]);
          const original = visit(args[0], free);
          if (original.type === 'undef' || isInfinity(original) ||
              sourceDomain(args[0], free).some(condition => condition.type === 'boolean' && !condition.value)) return undefValue();
        } catch (error) {
          if (!(error instanceof RangeError) || error.message.includes('operation limit')) throw error;
          return undefValue();
        } finally { sample = enclosing; }
      }
      try { result = resolveFunctions(substituteValue(result, variable, point)); }
      catch (error) {
        if (!(error instanceof RangeError) || error.message.includes('operation limit')) throw error;
        return undefValue();
      }
    }
    if (name !== 'nderivative') return result;
    const evaluated = toApproximate(result);
    if (!numeric(evaluated)) throw new TypeError('A finite numerical derivative could not be resolved.');
    return evaluated;
  }

  function visit(node, ignored = new Set()) {
    if (++steps > 512) throw new RangeError('Calculation exceeds the operation limit.');
    switch (node.type) {
      case 'comment': return doneValue();
      case 'number': return numberLiteral(node.value, settings.mode);
      case 'based': return basedExact(BigInt((node.base === 2 ? '0b' : '0x') + node.value), node.base);
      case 'unit': return unitEntry(node.name);
      case 'string': return { type: 'string', value: node.value };
      case 'subscript': {
        const target = visit(node.target, ignored);
        const indexValues = node.indices.map(item => visit(item, ignored));
        if (target.type === 'string') {
          if (indexValues.length !== 1) throw new TypeError('Strings take one subscript index.');
          const chars = Array.from(target.value);
          const idx = Number(integer(indexValues[0]));
          if (idx < 1 || idx > chars.length) throw new RangeError('Index is outside the collection bounds.');
          return { type: 'string', value: chars[idx - 1] };
        }
        return collectionElement(target, indexValues);
      }
      case 'name': {
        if (ignored.has(node.name)) return sample?.get(node.name) ?? symbol(node.name);
        if (parameters.has(node.name)) return parameters.get(node.name);
        if (constraints.has(node.name)) return constraints.get(node.name);
        if (sample?.has(node.name)) return sample.get(node.name);
        if (node.name === 'ans' && ans) return ans;
        if (own(constants, node.name)) return constants[node.name];
        return scope[node.name] ?? symbol(node.name);
      }
      case 'list': return list(node.items.map(item => visit(item, ignored)));
      case 'matrix': return matrix(node.rows.map(row => row.map(item => visit(item, ignored))));
      case 'subscript': return collectionElement(visit(node.target, ignored), node.indices.map(index => visit(index, ignored)));
      case 'prefix': {
        const value = visit(node.arg, ignored);
        if (node.op !== '-') return value;
        const negated = combine('*', exact(-1n), value);
        return value.display ? { ...negated, display: value.display } : negated;
      }
      case 'dms': {
        const degrees = visit(node.deg, ignored), minutes = visit(node.min, ignored), seconds = visit(node.sec, ignored);
        if (![degrees, minutes, seconds].every(numeric)) {
          throw new TypeError('DMS notation requires numeric degrees, minutes and seconds.');
        }
        if (real(minutes) < 0 || real(minutes) >= 60 || real(seconds) < 0 || real(seconds) >= 60) {
          throw new RangeError('Minutes and seconds must be at least 0 and less than 60.');
        }
        const total = combine('+', combine('+', degrees,
          combine('/', minutes, exact(60n))), combine('/', seconds, exact(3600n)));
        return { ...total, display: 'dms' };
      }
      case 'convertOp': {
        const value = visit(node.target, ignored);
        if (node.name === '►decimal' && !node.args.length) return toApproximate(value);
        if (['►base2', '►base10', '►base16'].includes(node.name) && !node.args.length) {
          const input = integer(value);
          const bits = BigInt.asIntN(64, input);
          if (input !== bits) throw new RangeError('Base conversion requires a signed 64-bit integer.');
          return basedExact(bits, Number(node.name.slice(5)));
        }
        if (node.name === '►polar' && !node.args.length) {
          if (value.type === 'polar') return value;
          const parts = complexParts(value);
          if (!parts) throw new TypeError('Polar conversion requires a numeric complex value.');
          const radius = mathFunction('abs', [value], settings);
          const theta = zero(radius) ? exact(0n) : mathFunction('angle', [value], settings);
          return polarValue(radius, theta);
        }
        if (node.name === '►rect' && !node.args.length) {
          if (value.type !== 'polar') return value;
          const coordinate = name => combine('*', value.r, mathFunction(name, [value.theta], settings));
          const re = coordinate('cos'), im = coordinate('sin');
          if (!numeric(re) || !numeric(im)) return combine('+', re, combine('*', im, constant('i')));
          return makeComplex(re, im);
        }
        if (node.name === '►approxfraction' && node.args.length <= 1) {
          return mathFunction('approxrational', [value, ...node.args.map(arg => visit(arg, ignored))], settings);
        }
        throw new TypeError('Unsupported conversion or argument count: ' + node.name);
      }
      case 'postfix': {
        if (node.op === 'prime') throw new TypeError('Prime notation is only supported in deSolve; use d(expression, variable).');
        const value = visit(node.arg, ignored);
        if (node.op === 'transpose') return transposeMatrix(value);
        if (node.op === '!') return factorial(integer(value));
        if (node.op === 'percent') {
          if (!numeric(value)) throw new TypeError('Percent requires a numeric value.');
          return combine('*', value, exact(1n, 100n));
        }
        if (node.op === 'deg' || node.op === 'rad' || node.op === 'grad') {
          if (!numeric(value)) throw new TypeError('The angle symbol requires a numeric value.');
          return { ...value, display: node.op };
        }
        throw new TypeError('The ' + node.op + ' unit suffix is not supported.');
      }
      case 'binary': {
        if (node.op === '∠') {
          const radius = visit(node.left, ignored), angle = visit(node.right, ignored);
          if (!numeric(radius) || (!numeric(angle) && piMultiple(angle) === null)) throw new TypeError('Enter a real radius and angle.');
          if (real(radius) < 0) throw new RangeError('Polar radius must be nonnegative.');
          return polarValue(radius, angle);
        }
        if (node.op === '|') {
          const { left, right } = node;
          if (right.type === 'binary' && right.op === '=' && validVariable(right.left)) {
            const variable = right.left.name;
            const value = visit(right.right, ignored);
            const previous = constraints.get(variable);
            constraints.set(variable, value);
            try {
              const free = new Set(ignored);
              free.delete(variable);
              return resolveFunctions(substituteValue(visit(left, free), variable, value));
            } finally {
              if (previous === undefined) constraints.delete(variable);
              else constraints.set(variable, previous);
            }
          }
          if (left.type === 'call' && ['nsolve', 'fmin', 'fmax', 'nfmin', 'nfmax'].includes(left.name) && left.args.length === 2 &&
              right.type === 'binary' && right.op === '≤' && right.left.type === 'binary' && right.left.op === '≤') {
            const variable = variableSpec(left.args[1], left.name === 'nsolve');
            if (right.left.right.type !== 'name' || right.left.right.name !== variable.name) {
              throw new TypeError('The constraint must refer to the solution variable.');
            }
            return visit({ ...left, args: [...left.args, right.left.left, right.right] }, ignored);
          }
          if (left.type === 'call' && left.name === 'solve' && left.args.length === 2 && validVariable(left.args[1])) {
            const variable = left.args[1].name;
            const free = new Set([...ignored, variable]);
            const condition = visit(right, free);
            if (containsSymbol(condition, variable)) {
              const constraint = symbol(variable);
              let range;
              if (right.type === 'binary' && ['<', '≤'].includes(right.op) && right.left.type === 'binary' &&
                  ['<', '≤'].includes(right.left.op) && right.left.right.type === 'name' && right.left.right.name === variable) {
                const lo = realArgument(right.left.left, ignored), hi = realArgument(right.right, ignored);
                if (Number.isFinite(lo) && Number.isFinite(hi)) {
                  const exactLo = visit(right.left.left, ignored), exactHi = visit(right.right, ignored);
                  if (lo > hi || exactLo.type === 'exact' && exactHi.type === 'exact' && combine('>', exactLo, exactHi).value) {
                    throw new RangeError('The lower bound must not exceed the upper bound.');
                  }
                  range = [lo, hi, right.left.op === '≤', right.op === '≤', exactLo, exactHi];
                  const periodic = boundedTrig(left.args[0], constraint, range, ignored);
                  if (periodic) return periodic;
                }
              }
              const solutions = visit(left, ignored);
              if (range && !notice) {
                const restricted = boundedSolutions(solutions, variable, range);
                if (restricted) return restricted;
              }
              if (!notice) {
                try {
                  const restricted = solveRealCondition(operation('and', solutions, condition), constraint, solverSettings.mode);
                  if (restricted) return restricted;
                } catch (error) {
                  if (!(error instanceof TypeError) && (!(error instanceof RangeError) || error.message.includes('operation limit'))) throw error;
                }
              }
              if (!notice) {
                const assignments = result => result.op === 'or'
                  ? assignments(result.left) && assignments(result.right)
                  : result.op === '=' && result.left.name === variable && !containsSymbol(result.right, variable);
                if (assignments(solutions)) {
                  const restricted = restrictSolutions(solutions, constraint, [condition]);
                  if (assignments(restricted) || restricted.type === 'boolean') return restricted;
                }
              }
              if (range && solverSettings.mode !== 'exact' && left.args[0].type === 'binary' && left.args[0].op === '=' && notice) {
                const [lo, hi, includeLo, includeHi] = range;
                const residual = residualNode(left.args[0]);
                const search = numericalRoots(x => sampleAt([variable], [x], [residual], ignored)?.[0] ?? NaN, lo, hi);
                const roots = search.roots.filter(x => (includeLo || x > lo) && (includeHi || x < hi));
                notice = search.zeroRun ? 'Numerical samples contained a run of zeros. A zero interval or loss of precision is possible.'
                  : 'Bounded numerical search. Other solutions may exist.';
                if (!roots.length) return { type: 'string', value: search.zeroRun ? 'no isolated solution verified' : 'no solution found' };
                return roots.map(x => operation('=', constraint, approximate(x)))
                  .reduce((a, b) => operation('or', a, b));
              }
              return operation('|', solutions, condition);
            }
          }
          const condition = visit(right, ignored);
          if (condition.type === 'boolean') return condition.value ? visit(left, ignored) : undefValue();
          return operation('|', visit(left, ignored), condition);
        }
        const relations = ['<', '>', '≤', '≥'];
        if (relations.includes(node.op) && node.left.type === 'binary' && relations.includes(node.left.op)) {
          const first = visit(node.left, ignored);
          const second = compareOrCombine(node.op, visit(node.left.right, ignored), visit(node.right, ignored));
          if (first.type === 'boolean' && second.type === 'boolean') return truth(first.value && second.value);
          return operation('and', first, second);
        }
        let left = visit(node.left, ignored);
        if (decidesBoolean(node.op, left)) return left;
        let right = visit(node.right, ignored);
        if ([left, right].some(value => value.type === 'approximate') &&
            ['=', '≠', '<', '≤', '>', '≥'].includes(node.op)) {
          left = toApproximate(left);
          right = toApproximate(right);
        }
        if (node.op === '►') return convertQuantity(left, right);
        if (node.op === '/') {
          const numerator = piMultiple(left), denominator = piMultiple(right);
          if (numerator && denominator && !zero(denominator)) return combine('/', numerator, denominator);
        }
        return ['and', 'or', 'xor', 'nand', 'nor', '⇒', '⇔'].includes(node.op) ? logical(node.op, left, right) : compareOrCombine(node.op, left, right);
      }
      case 'call': {
        const { name, args } = node;
        if (!own(commands, name)) {
          const fn = scope[name];
          if (!fn && transformDepth > 0 && (name === 'heaviside' || name === 'unitstep' || name === 'dirac') && args.length === 1) {
            return { type: 'function', name, args: [visit(args[0], ignored)] };
          }
          if (fn?.type !== 'callable') throw new TypeError('Unknown command: ' + name + '.');
          if (args.length !== fn.params.length) throw new TypeError('Wrong number of arguments for ' + name + '.');
          const values = args.map(arg => visit(arg, ignored));
          if (Array.isArray(fn.body)) {
            return executeProgram(fn, values, scope, settings).result;
          }
          if (fn.kind !== 'func') throw new TypeError('Unknown command: ' + name + '.');
          const enclosing = parameters;
          parameters = new Map(fn.params.map((param, i) => [param, values[i]]));
          try { return visit(fn.body, new Set([...ignored].filter(name => !parameters.has(name)))); }
          finally { parameters = enclosing; }
        }
        if (plotting && !plottableCommands.has(name)) throw new TypeError('Command is unavailable in a graph expression: ' + name + '.');
        if (name === 'when' || name === 'iffn') {
          const cond = visit(args[0], ignored);
          if (cond.type === 'boolean') {
            return cond.value ? visit(args[1], ignored) : args[2] ? visit(args[2], ignored) : undefValue();
          }
          if (cond.type === 'undef' && args[3]) return visit(args[3], ignored);
          return { type: 'function', name, args: args.map(arg => visit(arg, ignored)) };
        }
        if (name === 'gettype') {
          const arg = args[0];
          if (arg.type === 'name' && !own(constants, arg.name) && !own(scope, arg.name) && !constraints.has(arg.name) && !parameters.has(arg.name) && !(arg.name === 'ans' && ans)) {
            return { type: 'string', value: 'NONE' };
          }
          const val = visit(arg, ignored);
          const typeMap = {
            exact: 'NUM', approximate: 'NUM', list: 'LIST', matrix: 'MAT', string: 'STR',
            boolean: 'EXPR', callable: val.kind === 'prgm' ? 'PRGM' : 'FUNC', quantity: 'UNIT',
            symbol: 'VAR', operation: 'EXPR', function: 'EXPR',
          };
          return { type: 'string', value: typeMap[val.type] ?? 'OTHER' };
        }
        if (name === 'constructmat') {
          const iName = variableSpec(args[1], false).name;
          const jName = variableSpec(args[2], false).name;
          if (iName === jName) throw new TypeError('Use distinct row and column index variables.');
          const rows = Number(integer(visit(args[3], ignored)));
          const cols = Number(integer(visit(args[4], ignored)));
          if (rows < 1 || rows > 64 || cols < 1 || cols > 64 || rows * cols > 512) {
            throw new RangeError('Matrix dimensions exceed the allowed limit.');
          }
          const prevI = constraints.get(iName), prevJ = constraints.get(jName);
          const free = new Set(ignored);
          free.delete(iName);
          free.delete(jName);
          const out = [];
          try {
            for (let r = 1; r <= rows; r++) {
              constraints.set(iName, exact(BigInt(r)));
              const row = [];
              for (let c = 1; c <= cols; c++) {
                constraints.set(jName, exact(BigInt(c)));
                row.push(visit(args[0], free));
              }
              out.push(row);
            }
          } finally {
            if (prevI === undefined) constraints.delete(iName); else constraints.set(iName, prevI);
            if (prevJ === undefined) constraints.delete(jName); else constraints.set(jName, prevJ);
          }
          return matrix(out);
        }
        if (name === 'randmat') {
          const rows = Number(integer(visit(args[0], ignored)));
          const cols = Number(integer(visit(args[1], ignored)));
          if (rows < 1 || rows > 64 || cols < 1 || cols > 64 || rows * cols > 512) {
            throw new RangeError('Matrix dimensions exceed the allowed limit.');
          }
          return matrix(Array.from({ length: rows }, () =>
            Array.from({ length: cols }, () => exact(BigInt(Math.floor(Math.random() * 19) - 9)))));
        }
        if (name === 'randpoly') {
          const variable = variableSpec(args[0], false).name;
          const deg = Number(integer(visit(args[1], ignored)));
          if (deg < 0 || deg > 12) throw new RangeError('Polynomial degree must be between 0 and 12.');
          let poly = exact(0n);
          for (let d = deg; d >= 0; d--) {
            let coeff = Math.floor(Math.random() * 19) - 9;
            if (d === deg && deg > 0 && coeff === 0) coeff = 1;
            if (coeff === 0 && deg > 0) continue;
            const c = exact(BigInt(coeff));
            const term = d === 0 ? c : d === 1 ? combine('*', c, symbol(variable)) : combine('*', c, operation('^', symbol(variable), exact(BigInt(d))));
            poly = zero(poly) ? term : combine('+', poly, term);
          }
          return poly;
        }
        if (name === 'randsamp') {
          const sourceList = visit(args[0], ignored);
          if (sourceList.type !== 'list' || !sourceList.items.length) throw new TypeError('Expected a nonempty list.');
          const count = Number(integer(visit(args[1], ignored)));
          const noRepl = args[2] ? real(toApproximate(visit(args[2], ignored))) !== 0 : false;
          if (count < 1 || count > 128) throw new RangeError('Sample count must be between 1 and 128.');
          if (noRepl && count > sourceList.items.length) throw new RangeError('Sample size exceeds list length without replacement.');
          const pool = [...sourceList.items];
          const picked = [];
          for (let i = 0; i < count; i++) {
            const idx = Math.floor(Math.random() * pool.length);
            picked.push(pool[idx]);
            if (noRepl) pool.splice(idx, 1);
          }
          return list(picked);
        }
        if (name === 'countif' || name === 'sumif') {
          const sourceList = visit(args[0], ignored);
          if (sourceList.type !== 'list') throw new TypeError('Expected a list.');
          const criteria = visit(args[1], ignored);
          const sumList = args[2] ? visit(args[2], ignored) : sourceList;
          if (sumList.type !== 'list' || sumList.items.length !== sourceList.items.length) {
            throw new RangeError('Sum list must match the criteria list length.');
          }
          const match = item => {
            if (criteria.type === 'string') {
              const m = /^(<=|>=|<>|!=|\/=|≤|≥|≠|<|>|=)?\s*(.+)$/.exec(criteria.value.trim());
              if (!m) return false;
              const opMap = { '<=': '≤', '>=': '≥', '<>': '≠', '!=': '≠', '/=': '≠' };
              const op = opMap[m[1]] ?? m[1] ?? '=';
              const rhs = calculate({ source: m[2], variables: scope, settings }).result;
              const cmp = combine(op, item, rhs);
              return cmp.type === 'boolean' && cmp.value;
            }
            const cmp = combine('=', item, criteria);
            return cmp.type === 'boolean' && cmp.value;
          };
          let totalCount = 0n;
          let totalSum = exact(0n);
          for (let i = 0; i < sourceList.items.length; i++) {
            if (match(sourceList.items[i])) {
              totalCount++;
              if (name === 'sumif') totalSum = combine('+', totalSum, sumList.items[i]);
            }
          }
          return name === 'countif' ? exact(totalCount) : totalSum;
        }
        if (name === 'avgrc' || name === 'centraldiff') {
          const variable = variableSpec(args[1], false).name;
          const free = new Set([...ignored, variable]);
          const expr = visit(args[0], free);
          const step = args[2] ? visit(args[2], ignored) : exact(1n, 1000n);
          const atVar = parameters.get(variable) ?? constraints.get(variable) ?? sample?.get(variable) ?? scope[variable] ?? symbol(variable);
          const plus = resolveFunctions(substituteValue(expr, variable, combine('+', atVar, step)));
          if (name === 'avgrc') {
            const base = resolveFunctions(substituteValue(expr, variable, atVar));
            return combine('/', combine('-', plus, base), step);
          }
          const minus = resolveFunctions(substituteValue(expr, variable, combine('-', atVar, step)));
          return combine('/', combine('-', plus, minus), combine('*', exact(2n), step));
        }
        if (name === 'charpoly') {
          const mat = visit(args[0], ignored);
          const variable = variableSpec(args[1], false).name;
          return calculateCollection('charpoly', [mat, symbol(variable)], { approximate: approximating || Boolean(sample) });
        }
        if (name === 'piecewise') {
          if (!args.length) throw new TypeError('Supply at least one expression.');
          for (let i = 0; i < args.length; i += 2) {
            if (!args[i + 1]) return visit(args[i], ignored);
            const condition = visit(args[i + 1], ignored);
            if (condition.type !== 'boolean') return { type: 'function', name, args: args.slice(i).map(arg => visit(arg, ignored)) };
            if (condition.value) return visit(args[i], ignored);
          }
          return undefValue();
        }
        if (commands[name] && !commands[name].includes(args.length)) throw new TypeError('Wrong number of arguments for ' + name + '.');
        if (['solve', 'csolve', 'linsolve'].includes(name)) return solveCall(name, args, ignored);
        if (name === 'nsolve') {
          const root = findRoot(args[0], variableSpec(args[1], true), ignored, args.slice(2));
          return root === null ? { type: 'string', value: 'no solution found' } : approximate(root);
        }
        if (name === 'seq') {
          const { name: index } = variableSpec(args[1], false);
          const [low, high, step = exact(1n)] = args.slice(2).map(item => visit(item, ignored));
          if (![low, high, step].every(numeric) || real(step) === 0) throw new RangeError('Use numeric sequence bounds and a nonzero step.');
          const items = [];
          const previous = constraints.get(index);
          const free = new Set(ignored);
          free.delete(index);
          try {
            const tolerance = 8 * Number.EPSILON * Math.max(Math.abs(real(low)), Math.abs(real(high)));
            for (let i = 0; i <= 512; i++) {
              const current = combine('+', low, combine('*', step, exact(BigInt(i))));
              if (Math.sign(real(step)) * (real(current) - real(high)) > tolerance) break;
              if (i === 512) throw new RangeError('Sequence exceeds 512 items.');
              constraints.set(index, current);
              items.push(visit(args[0], free));
            }
          } finally {
            if (previous === undefined) constraints.delete(index);
            else constraints.set(index, previous);
          }
          return list(items);
        }
        if (name === 'texpand' || name === 'tcollect') return trigTransform(name, visit(args[0], ignored));
        if (['left', 'right'].includes(name)) {
          const value = visit(args[0], ignored);
          if (value.type !== 'operation' || !['=', '≠', '<', '>', '≤', '≥'].includes(value.op)) {
            throw new TypeError('Expected an equation or inequality.');
          }
          return value[name];
        }
        if (['comdenom', 'propfrac', 'getnum', 'getdenom'].includes(name)) {
          const variable = args[1] ? variableSpec(args[1], false).name : null;
          const value = visit(args[0], variable ? new Set([...ignored, variable]) : ignored);
          return rationalForm(name, value, variable ? symbol(variable) : inferVariable(value));
        }
        if (name === 'impdif' || name === 'desolve') {
          const independent = variableSpec(args[1], false).name, dependent = variableSpec(args[2], false).name;
          if (independent === dependent) throw new TypeError('Use distinct independent and dependent variables.');
          if (name === 'impdif') {
            const order = args[3] ? Number(integer(visit(args[3], ignored))) : 1;
            if (order < 1 || order > 6) throw new RangeError('Implicit derivative order must be between 1 and 6.');
            const equation = visit(args[0], new Set([...ignored, independent, dependent]));
            return impDifExpr(equation, independent, dependent, order, settings);
          }
          return solveOdeSymbolic(args[0], independent, dependent,
            (node, free = []) => visit(node, new Set([...ignored, ...free])),
            resolveFunctions, (equations, names) => {
              const values = linearSystem(equations, names, true).items;
              return Object.fromEntries(names.map((key, i) => [key, values[i]]));
            }, settings);
        }
        if (name === 'euler' || name === 'rk23') {
          const tName = variableSpec(args[1], false).name;
          const yName = variableSpec(args[2], false).name;
          if (tName === yName) throw new TypeError('Use distinct independent and dependent variables.');
          const bounds = visit(args[3], ignored);
          if (bounds.type !== 'list' || bounds.items.length !== 2) throw new TypeError('Supply {t0, tMax} bounds.');
          const t0 = real(toApproximate(bounds.items[0])), tMax = real(toApproximate(bounds.items[1]));
          const y0 = real(toApproximate(visit(args[4], ignored)));
          if (![t0, tMax, y0].every(Number.isFinite)) throw new TypeError('Supply finite bounds and initial value.');
          const dir = tMax >= t0 ? 1 : -1;
          const rawStep = args[5] ? real(toApproximate(visit(args[5], ignored))) : (tMax - t0) / 20;
          const step = rawStep === 0 ? (tMax - t0) / 20 : Math.abs(rawStep) * dir;
          if (!Number.isFinite(step) || step === 0) throw new RangeError('Supply a nonzero step size.');
          const tol = args[6] ? Math.max(1e-10, real(toApproximate(visit(args[6], ignored)))) : 1e-4;
          const free = new Set([...ignored, tName, yName]);
          const expr = visit(args[0], free);
          const f = (tVal, yVal) => {
            const val = toApproximate(resolveFunctions(substituteValue(substituteValue(expr, tName, approximate(tVal)), yName, approximate(yVal))));
            if (!numeric(val) || !Number.isFinite(real(val))) throw new RangeError('Differential equation evaluated to a non-finite value.');
            return real(val);
          };
          const ts = [t0], ys = [y0];
          let t = t0, y = y0;
          if (name === 'euler') {
            for (let k = 0; k < 512 && dir * (tMax - t) > 1e-12 * Math.max(1, Math.abs(tMax)); k++) {
              const h = dir * (t + step - tMax) > 0 ? tMax - t : step;
              y = y + h * f(t, y);
              t = t + h;
              ts.push(t); ys.push(y);
              if (k === 511 && dir * (tMax - t) > 1e-12) throw new RangeError('Euler method exceeded 512 steps.');
            }
          } else {
            // Bogacki-Shampine RK23
            let h = step;
            for (let k = 0; k < 512 && dir * (tMax - t) > 1e-12 * Math.max(1, Math.abs(tMax)); k++) {
              if (dir * (t + h - tMax) > 0) h = tMax - t;
              const k1 = f(t, y);
              const k2 = f(t + h / 2, y + (h / 2) * k1);
              const k3 = f(t + 3 * h / 4, y + (3 * h / 4) * k2);
              const y3 = y + h * (2 * k1 + 3 * k2 + 4 * k3) / 9;
              if (args[5] && real(toApproximate(visit(args[5], ignored))) !== 0) {
                t += h; y = y3; ts.push(t); ys.push(y);
              } else {
                const k4 = f(t + h, y3);
                const y2 = y + h * (7 * k1 + 6 * k2 + 8 * k3 + 3 * k4) / 24;
                const err = Math.abs(y3 - y2);
                if (err <= tol || Math.abs(h) <= 1e-10 * Math.abs(tMax - t0)) {
                  t += h; y = y3; ts.push(t); ys.push(y);
                }
                const factor = err === 0 ? 2 : Math.min(2, Math.max(0.25, 0.9 * (tol / err) ** (1 / 3)));
                h = dir * Math.min(Math.abs(tMax - t0) / 4, Math.abs(h * factor));
              }
            }
          }
          return matrix([ts.map(approximate), ys.map(approximate)]);
        }
        if (name === 'seqgen') {
          const nName = variableSpec(args[1], false).name;
          const uName = variableSpec(args[2], false).name;
          if (nName === uName) throw new TypeError('Use distinct index and sequence names.');
          const bounds = visit(args[3], ignored);
          if (bounds.type !== 'list' || bounds.items.length !== 2) throw new TypeError('Supply {n0, nMax} bounds.');
          const n0 = Number(integer(bounds.items[0])), nMax = Number(integer(bounds.items[1]));
          const u0Val = visit(args[4], ignored);
          const init = u0Val.type === 'list' ? u0Val.items : [u0Val];
          if (!init.length) throw new TypeError('Supply at least one initial term.');
          const step = args[5] ? Number(integer(visit(args[5], ignored))) : 1;
          if (step <= 0) throw new RangeError('Sequence step must be positive.');
          if (nMax < n0) return list([]);
          if (Math.floor((nMax - n0) / step) + 1 > 512) throw new RangeError('Sequence exceeds 512 items.');
          const items = [...init];
          const prevScopeU = scope[uName];
          const prevN = constraints.get(nName);
          const free = new Set(ignored);
          free.delete(nName);
          scope[uName] = callableValue('func', [nName], { type: 'number', value: '0' }, '');
          // Evaluate u(k) by intercepting calls to uName during sequence generation
          const evalWithSeq = (node, kVal) => {
            if (node.type === 'call' && node.name === uName && node.args.length === 1) {
              const idx = Number(integer(visit(node.args[0], free))) - n0;
              if (idx < 0 || idx >= items.length) throw new RangeError('Sequence index out of range.');
              return items[idx];
            }
            if (node.type === 'name' && node.name === uName) return items.at(-1);
            if (node.type === 'name' && node.name === nName) return exact(BigInt(kVal));
            if (node.type === 'binary') return combine(node.op, evalWithSeq(node.left, kVal), evalWithSeq(node.right, kVal));
            if (node.type === 'prefix') {
              const v = evalWithSeq(node.arg, kVal);
              return node.op === '-' ? combine('*', exact(-1n), v) : v;
            }
            if (node.type === 'call') {
              const fnArgs = node.args.map(a => evalWithSeq(a, kVal));
              if (own(commands, node.name)) return mathFunction(node.name, fnArgs, settings);
            }
            return visit(node, free);
          };
          try {
            for (let k = n0 + init.length * step; k <= nMax; k += step) {
              constraints.set(nName, exact(BigInt(k)));
              items.push(evalWithSeq(args[0], k));
            }
          } finally {
            if (prevScopeU === undefined) delete scope[uName]; else scope[uName] = prevScopeU;
            if (prevN === undefined) constraints.delete(nName); else constraints.set(nName, prevN);
          }
          return list(items);
        }
        if (own(financeCommands, name)) return calculateFinance(name, args.map(item => visit(item, ignored)));
        if (own(distributionCommands, name)) {
          const argument = value => value.type === 'list' ? list(value.items.map(argument)) :
            numeric(value) ? value : toApproximate(value);
          return distribution(name, args.map(item => argument(visit(item, ignored))));
        }
        if (['d', 'derivative', 'nderivative', 'integral', 'limit', 'tangentline', 'normalline', 'domain', 'sumseq', 'prodseq', 'fmin', 'fmax', 'nfmin', 'nfmax', 'nint', 'arclen', 'taylor', 'series', 'dominantterm', 'grad', 'hessian', 'jacobian', 'laplace', 'ilaplace'].includes(name)) return calculusCall(name, args, ignored);

        if (name === 'factor' && args.length === 1) {
          const value = visit(args[0], ignored);
          if (value.type === 'exact' && value.d === '1') {
            const n = BigInt(value.n);
            if (n < -1_000_000_000_000n || n > 1_000_000_000_000n) throw new RangeError('Integer is too large to factor.');
            const factors = factorInteger(n).map(([p, e]) => e === 1n ? exact(p) : operation('^', exact(p), exact(e)));
            if (n < 0n) factors.unshift(exact(-1n));
            return factors.reduce((a, b) => a ? operation('*', a, b) : b, null) ?? value;
          }
        }
        if (own(polynomial, name)) {
          if (name === 'polyquotient' || name === 'polyremainder' || name === 'polygcd') {
            if (args[2] && !validVariable(args[2])) throw new TypeError('Expected a variable name.');
            const variable = args[2]?.name;
            const free = variable ? new Set([...ignored, variable]) : ignored;
            const [dividend, divisor] = args.slice(0, 2).map(arg => visit(arg, free));
            return polynomialCommand(name, dividend, variable ? symbol(variable) : inferVariable(dividend, divisor), [divisor], solverSettings);
          }
          if (args[1] && !validVariable(args[1])) throw new TypeError('Expected a variable name.');
          const ignore = args[1]?.name;
          const value = visit(args[0], ignore ? new Set([...ignored, ignore]) : ignored);
          if (['polyroots', 'cpolyroots'].includes(name) && !ignore && value.type !== 'list') {
            throw new TypeError('A polynomial expression requires a variable.');
          }
          return polynomialCommand(name, value, ignore ? symbol(ignore) : inferVariable(value), args.slice(2).map(item => visit(item, ignored)), solverSettings);
        }
        const values = args.map(item => visit(item, ignored));
        if (own(collectionCommands, name)) return calculateCollection(name, values, { approximate: approximating || Boolean(sample) });
        if (approximating && !symbolicSolve && values[0]?.type === 'exact' && ['arcsin', 'arccos'].includes(name)) {
          return toApproximate(mathFunction(name, values, settings));
        }
        const resolved = (trigNames.has(name) || ['ln', 'log', 'exp'].includes(name)) && (approximating && !symbolicSolve || sample || values.some(item => item.type === 'approximate'))
          ? values.map(toApproximate) : values;
        return mathFunction(name, resolved, settings);
      }
      case 'void': return voidValue();
      default: throw new TypeError('Storage is only supported at the top level.');
    }
  }
  const coerce = value => approximating ? toApproximate(value) : plotting ? value : collectExactSum(value);
  let result;
  for (const [index, node] of ast.entries()) {
    if (node.type === 'statement' && (hasInference(node.name) || hasStatCalculation(node.name))) {
      const args = node.args.map(arg => arg.type === 'omitted' ? undefValue() : visit(arg));
      const outputs = hasInference(node.name) ? infer(node.name, args.map(toApproximate)) : statCalculation(node.name, args);
      for (const key of Object.keys(scope)) if (key.startsWith('stat.')) delete scope[key];
      Object.assign(scope, outputs);
      result = scope['stat.results'] = outputs['stat.results'] ?? list(Object.values(outputs));
    } else if (node.type === 'statement' && node.name === 'delvar') {
      if (!node.args.length || node.args.some(arg => !validVariable(arg))) throw new TypeError('Supply variable names to delete.');
      for (const arg of node.args) delete scope[arg.name];
      result = doneValue();
    } else if (node.type === 'store' || node.type === 'define' || node.type === 'assign') {
      const target = node.target ?? { kind: 'var', name: node.name };
      const { name } = target;
      if (node.lib || !['var', 'call'].includes(target.kind)) throw new TypeError('Expected a variable or an expression function.');
      if (reservedVariable(name) || target.kind === 'call' && own(commands, name)) throw new TypeError('Reserved variable name.');
      if (Object.keys(scope).length >= 128 && !own(scope, name)) throw new RangeError('Variable limit reached.');
      if (target.kind === 'call') {
        if (new Set(target.params).size !== target.params.length || target.params.some(param => !validVariable({ type: 'name', name: param }))) {
          throw new TypeError('Use distinct, non-reserved parameter names.');
        }
        scope[name] = { ...callableValue('func', target.params, node.value, source), definitionIndex: index };
        result = doneValue();
      } else {
        result = coerce(visit(node.value));
        scope[name] = result;
      }
    } else result = coerce(visit(node));
    if (JSON.stringify(result).length > 32768) throw new RangeError('Result exceeds the stored size limit.');
    const limitDepth = (value, depth) => {
      if (depth > 120) throw new RangeError('Result exceeds the nesting limit.');
      if (value.type === 'operation') {
        limitDepth(value.left, depth + 1);
        limitDepth(value.right, depth + 1);
      }
      for (const item of value.items ?? value.args ?? []) limitDepth(item, depth + 1);
      for (const row of value.rows ?? []) for (const item of row) limitDepth(item, depth + 1);
    };
    limitDepth(result, 0);
  }
  return { ast, result, variables: scope, notice };
}
