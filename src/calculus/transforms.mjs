import { containsSymbol, diffExpr, simplifySymbolic, substituteValue } from './calculus.mjs';
import { exact, numeric, real } from '../core/numbers.mjs';
import { combine, list, symbol, zero } from '../core/values.mjs';
import { matrix } from '../core/collections.mjs';

const add = (a, b) => combine('+', a, b);
const sub = (a, b) => combine('-', a, b);
const mul = (a, b) => combine('*', a, b);
const div = (a, b) => combine('/', a, b);
const pow = (a, b) => combine('^', a, b);
const neg = a => combine('*', exact(-1n), a);
const fnCall = (name, args) => ({ type: 'function', name, args });
const isVar = (node, name) => node?.type === 'symbol' && node.name === name;
const hasVar = containsSymbol;

const MAX_FACTORIAL_N = 50;
const MAX_DIFF_ORDER = 10;

function fact(n) {
  if (n < 0n || n > BigInt(MAX_FACTORIAL_N)) {
    throw new RangeError(`Laplace transform factorial order exceeds limit (${MAX_FACTORIAL_N}).`);
  }
  let r = 1n;
  for (let i = 2n; i <= n; i++) r *= i;
  return exact(r);
}

// Extract a and c from linear expression (c * var - a), returning { c, shift } where expr == c * (var - shift)
function extractAffine(node, varName) {
  if (isVar(node, varName)) return { c: exact(1n), shift: exact(0n) };
  if (node?.type === 'operation' && !hasVar(node.right, varName)) {
    if (node.op === '-') {
      const inner = extractAffine(node.left, varName);
      if (inner && numeric(inner.c) && real(inner.c) !== 0) {
        return { c: inner.c, shift: simplifySymbolic(add(inner.shift, div(node.right, inner.c))) };
      }
      if (inner) {
        return { c: inner.c, shift: simplifySymbolic(add(inner.shift, div(node.right, inner.c))) };
      }
    }
    if (node.op === '+') {
      const inner = extractAffine(node.left, varName);
      if (inner) {
        return { c: inner.c, shift: simplifySymbolic(sub(inner.shift, div(node.right, inner.c))) };
      }
    }
  }
  if (node?.type === 'operation' && node.op === '+' && !hasVar(node.left, varName)) {
    const inner = extractAffine(node.right, varName);
    if (inner) {
      return { c: inner.c, shift: simplifySymbolic(sub(inner.shift, div(node.left, inner.c))) };
    }
  }
  if (node?.type === 'operation' && node.op === '-' && node.left !== undefined && !hasVar(node.left, varName)) {
    const inner = extractAffine(node.right, varName);
    if (inner) {
      return { c: neg(inner.c), shift: simplifySymbolic(add(inner.shift, div(node.left, inner.c))) };
    }
  }
  if (node?.type === 'operation' && node.op === '-' && node.left === undefined) {
    const inner = extractAffine(node.right, varName);
    if (inner) return { c: neg(inner.c), shift: inner.shift };
  }
  if (node?.type === 'operation' && node.op === '*') {
    if (!hasVar(node.left, varName)) {
      const inner = extractAffine(node.right, varName);
      if (inner) return { c: simplifySymbolic(mul(node.left, inner.c)), shift: inner.shift };
    }
    if (!hasVar(node.right, varName)) {
      const inner = extractAffine(node.left, varName);
      if (inner) return { c: simplifySymbolic(mul(node.right, inner.c)), shift: inner.shift };
    }
  }
  return null;
}

function extractLinearShift(node, varName) {
  const aff = extractAffine(node, varName);
  if (!aff) return null;
  if (numeric(aff.c) && real(aff.c) === 1) return simplifySymbolic(aff.shift);
  return null;
}

const formatSimple = node => JSON.stringify(simplifySymbolic(node));

function exactSqrtNode(node) {
  const s = simplifySymbolic(node);
  if (numeric(s)) {
    const val = real(s);
    if (val > 0) {
      const r = Math.round(Math.sqrt(val));
      if (r * r === val) return exact(BigInt(r));
    }
  }
  return fnCall('sqrt', [s]);
}

function extractTimePower(node, tName) {
  if (isVar(node, tName)) return 1;
  if (node?.type === 'operation' && node.op === '^' && isVar(node.left, tName) && numeric(node.right)) {
    const n = real(node.right);
    if (Number.isInteger(n) && n >= 1) return n;
  }
  return 0;
}

function extractExpArg(node) {
  if (node?.type === 'function' && node.name === 'exp' && node.args.length === 1) return node.args[0];
  if (node?.type === 'operation' && node.op === '^' && node.left?.type === 'constant' && node.left.name === 'e') return node.right;
  return null;
}

function hasGeneralizedFn(node) {
  if (!node || typeof node !== 'object') return false;
  if (node.type === 'function') {
    if (['dirac', 'heaviside', 'unitstep'].includes(node.name)) return true;
    return node.args.some(hasGeneralizedFn);
  }
  if (node.type === 'operation') return hasGeneralizedFn(node.left) || hasGeneralizedFn(node.right);
  return false;
}

export function laplaceTransform(expr, tName, sName, settings = {}) {
  const e = simplifySymbolic(expr);
  const s = symbol(sName);
  const radSettings = { ...settings, angle: 'radian' };

  const transform = node => {
    if (!hasVar(node, tName)) return div(node, s);
    if (isVar(node, tName)) return div(exact(1n), pow(s, exact(2n)));

    if (node.type === 'operation') {
      if (node.op === '+') return add(transform(node.left), transform(node.right));
      if (node.op === '-') return node.left === undefined ? neg(transform(node.right)) : sub(transform(node.left), transform(node.right));
      if (node.op === '*') {
        if (!hasVar(node.left, tName)) return mul(node.left, transform(node.right));
        if (!hasVar(node.right, tName)) return mul(node.right, transform(node.left));

        // Product with Dirac delta: f(t) * dirac(c*t - b)
        const diracProduct = (dNode, rest) => {
          if (dNode?.type === 'function' && dNode.name === 'dirac' && dNode.args.length === 1) {
            if (hasGeneralizedFn(rest)) {
              throw new TypeError('Products of Dirac delta with generalized functions are not supported.');
            }
            const aff = extractAffine(dNode.args[0], tName);
            if (!aff || !numeric(aff.c) || !numeric(aff.shift)) {
              throw new TypeError('Dirac delta shift must be numeric for unilateral Laplace transform.');
            }
            const cVal = real(aff.c);
            if (cVal === 0) throw new RangeError('Dirac delta scale cannot be zero.');
            const aVal = real(aff.shift);
            if (aVal < 0) return exact(0n);
            const scale = exact(1n); // 1 / |c|
            const absC = cVal < 0 ? neg(aff.c) : aff.c;
            const fa = simplifySymbolic(substituteValue(rest, tName, aff.shift));
            const expFactor = aVal === 0 ? exact(1n) : fnCall('exp', [neg(mul(aff.shift, s))]);
            return div(mul(fa, expFactor), absC);
          }
          return null;
        };
        const dp1 = diracProduct(node.left, node.right);
        if (dp1) return dp1;
        const dp2 = diracProduct(node.right, node.left);
        if (dp2) return dp2;

        // Product with Heaviside / UnitStep: f(t) * heaviside(c*t - b)
        const stepShift = (stepNode, rest) => {
          if (stepNode?.type === 'function' && (stepNode.name === 'heaviside' || stepNode.name === 'unitstep') && stepNode.args.length === 1) {
            const aff = extractAffine(stepNode.args[0], tName);
            if (!aff || !numeric(aff.c) || !numeric(aff.shift)) {
              throw new TypeError('Heaviside shift must be numeric for unilateral Laplace transform.');
            }
            const cVal = real(aff.c);
            const aVal = real(aff.shift);
            if (cVal === 0) return aVal < 0 ? transform(rest) : exact(0n);
            if (cVal > 0) {
              if (aVal <= 0) return transform(rest);
              const shifted = simplifySymbolic(substituteValue(rest, tName, add(symbol(tName), aff.shift)));
              return mul(fnCall('exp', [neg(mul(aff.shift, s))]), transform(shifted));
            }
            // c < 0: heaviside(c*(t - a)) = 1 - heaviside(t - a) on t >= 0 (except at t=a)
            if (aVal <= 0) return exact(0n);
            const shifted = simplifySymbolic(substituteValue(rest, tName, add(symbol(tName), aff.shift)));
            return sub(transform(rest), mul(fnCall('exp', [neg(mul(aff.shift, s))]), transform(shifted)));
          }
          return null;
        };
        const h1 = stepShift(node.left, node.right);
        if (h1) return h1;
        const h2 = stepShift(node.right, node.left);
        if (h2) return h2;

        // Exponential shift: exp(a*t) * f(t)
        const expShift = (expNode, rest) => {
          const arg = extractExpArg(expNode);
          if (!arg) return null;
          const aff = extractAffine(arg, tName);
          if (!aff) return null;
          const shifted = substituteValue(transform(rest), sName, sub(s, aff.c));
          if (numeric(aff.shift) && real(aff.shift) === 0) return shifted;
          return mul(fnCall('exp', [neg(mul(aff.c, aff.shift))]), shifted);
        };
        const shift1 = expShift(node.left, node.right);
        if (shift1) return shift1;
        const shift2 = expShift(node.right, node.left);
        if (shift2) return shift2;

        // Frequency differentiation: t^n * f(t)
        const tPowLeft = extractTimePower(node.left, tName);
        if (tPowLeft > 0) {
          if (tPowLeft > MAX_DIFF_ORDER) {
            throw new RangeError(`Laplace frequency differentiation order exceeds limit (${MAX_DIFF_ORDER}).`);
          }
          let res = transform(node.right);
          for (let k = 0; k < tPowLeft; k++) res = neg(diffExpr(res, sName, 1, radSettings));
          return res;
        }
        const tPowRight = extractTimePower(node.right, tName);
        if (tPowRight > 0) {
          if (tPowRight > MAX_DIFF_ORDER) {
            throw new RangeError(`Laplace frequency differentiation order exceeds limit (${MAX_DIFF_ORDER}).`);
          }
          let res = transform(node.left);
          for (let k = 0; k < tPowRight; k++) res = neg(diffExpr(res, sName, 1, radSettings));
          return res;
        }
      }
      if (node.op === '/' && !hasVar(node.right, tName)) return div(transform(node.left), node.right);
      if (node.op === '^' && node.left?.type === 'constant' && node.left.name === 'e') {
        const aff = extractAffine(node.right, tName);
        if (aff) {
          const base = div(exact(1n), sub(s, aff.c));
          return numeric(aff.shift) && real(aff.shift) === 0
            ? base
            : mul(fnCall('exp', [neg(mul(aff.c, aff.shift))]), base);
        }
      }
      if (node.op === '^' && isVar(node.left, tName) && numeric(node.right)) {
        const n = real(node.right);
        if (Number.isInteger(n) && n >= 0) {
          const nb = BigInt(n);
          return div(fact(nb), pow(s, exact(nb + 1n)));
        }
      }
    }

    if (node.type === 'function' && node.args.length === 1) {
      const arg = node.args[0];
      if (node.name === 'heaviside' || node.name === 'unitstep') {
        const aff = extractAffine(arg, tName);
        if (!aff || !numeric(aff.c) || !numeric(aff.shift)) {
          throw new TypeError('Heaviside shift must be numeric for unilateral Laplace transform.');
        }
        const cVal = real(aff.c);
        const aVal = real(aff.shift);
        if (cVal === 0) return aVal < 0 ? div(exact(1n), s) : exact(0n);
        if (cVal > 0) {
          if (aVal <= 0) return div(exact(1n), s);
          return div(fnCall('exp', [neg(mul(aff.shift, s))]), s);
        }
        if (aVal <= 0) return exact(0n);
        return div(sub(exact(1n), fnCall('exp', [neg(mul(aff.shift, s))])), s);
      }
      if (node.name === 'dirac') {
        const aff = extractAffine(arg, tName);
        if (!aff || !numeric(aff.c) || !numeric(aff.shift)) {
          throw new TypeError('Dirac delta shift must be numeric for unilateral Laplace transform.');
        }
        const cVal = real(aff.c);
        if (cVal === 0) throw new RangeError('Dirac delta scale cannot be zero.');
        const aVal = real(aff.shift);
        if (aVal < 0) return exact(0n);
        const absC = cVal < 0 ? neg(aff.c) : aff.c;
        const base = aVal === 0 ? exact(1n) : fnCall('exp', [neg(mul(aff.shift, s))]);
        return div(base, absC);
      }

      const aff = extractAffine(arg, tName);
      if (aff) {
        const w = aff.c;
        const b = simplifySymbolic(neg(mul(aff.c, aff.shift))); // arg == w*t + b
        const isZeroShift = numeric(b) && real(b) === 0;
        if (node.name === 'exp') {
          const base = div(exact(1n), sub(s, w));
          return isZeroShift ? base : mul(fnCall('exp', [b]), base);
        }
        const s2 = pow(s, exact(2n)), w2 = pow(w, exact(2n));
        if (node.name === 'sin') {
          if (isZeroShift) return div(w, add(s2, w2));
          return div(add(mul(w, fnCall('cos', [b])), mul(s, fnCall('sin', [b]))), add(s2, w2));
        }
        if (node.name === 'cos') {
          if (isZeroShift) return div(s, add(s2, w2));
          return div(sub(mul(s, fnCall('cos', [b])), mul(w, fnCall('sin', [b]))), add(s2, w2));
        }
        if (node.name === 'sinh') {
          if (isZeroShift) return div(w, sub(s2, w2));
          return div(add(mul(w, fnCall('cosh', [b])), mul(s, fnCall('sinh', [b]))), sub(s2, w2));
        }
        if (node.name === 'cosh') {
          if (isZeroShift) return div(s, sub(s2, w2));
          return div(add(mul(s, fnCall('cosh', [b])), mul(w, fnCall('sinh', [b]))), sub(s2, w2));
        }
      }
    }
    throw new TypeError('Unsupported expression for Laplace transform.');
  };
  return simplifySymbolic(transform(e));
}

export function inverseLaplaceTransform(expr, sName, tName, settings = {}) {
  const e = simplifySymbolic(expr);
  const t = symbol(tName);

  const inv = node => {
    if (!hasVar(node, sName)) {
      if (numeric(node) && real(node) === 0) return exact(0n);
      return mul(node, fnCall('dirac', [t]));
    }
    if (node.type === 'operation' && node.op === '+') return add(inv(node.left), inv(node.right));
    if (node.type === 'operation' && node.op === '-') {
      return node.left === undefined ? neg(inv(node.right)) : sub(inv(node.left), inv(node.right));
    }

    // Extract time-delay exponential factor: exp(-a*s) * F(s) or exp(-a*s) / D(s)
    const applyDelay = (delayExpNode, restNode) => {
      const arg = extractExpArg(delayExpNode);
      if (!arg) return null;
      const aff = extractAffine(arg, sName);
      if (!aff || !numeric(aff.c) || (numeric(aff.shift) && real(aff.shift) !== 0)) return null;
      const cVal = real(aff.c); // arg = c * s -> delay a = -c
      const aVal = -cVal;
      if (aVal < 0) throw new RangeError('Inverse Laplace time-delay exp(a*s) with a > 0 is non-causal.');
      const aNode = neg(aff.c);
      const baseFn = inv(restNode);
      if (aVal === 0) return baseFn;
      const shiftedFn = simplifySymbolic(substituteValue(baseFn, tName, sub(t, aNode)));
      return mul(fnCall('heaviside', [sub(t, aNode)]), shiftedFn);
    };

    if (node.type === 'operation' && node.op === '*') {
      if (!hasVar(node.left, sName)) return mul(node.left, inv(node.right));
      if (!hasVar(node.right, sName)) return mul(node.right, inv(node.left));
      const d1 = applyDelay(node.left, node.right);
      if (d1) return d1;
      const d2 = applyDelay(node.right, node.left);
      if (d2) return d2;
    }

    if (node.type === 'operation' && node.op === '/') {
      const num = node.left, den = node.right;
      // Check numerator for exp(-a*s) or k * exp(-a*s)
      if (extractExpArg(num)) {
        const delayed = applyDelay(num, div(exact(1n), den));
        if (delayed) return delayed;
      }
      if (num.type === 'operation' && num.op === '*') {
        if (!hasVar(num.left, sName) && extractExpArg(num.right)) {
          const delayed = applyDelay(num.right, div(num.left, den));
          if (delayed) return delayed;
        }
        if (!hasVar(num.right, sName) && extractExpArg(num.left)) {
          const delayed = applyDelay(num.left, div(num.right, den));
          if (delayed) return delayed;
        }
      }

      if (!hasVar(num, sName)) {
        if (isVar(den, sName)) return num;
        if (den.type === 'operation' && den.op === '^' && isVar(den.left, sName) && numeric(den.right)) {
          const n = real(den.right);
          if (Number.isInteger(n) && n >= 1) {
            const k = BigInt(n - 1);
            return mul(div(num, fact(k)), k === 0n ? exact(1n) : k === 1n ? t : pow(t, exact(k)));
          }
        }
        if (den.type === 'operation' && (den.op === '-' || den.op === '+') && isVar(den.left, sName) && !hasVar(den.right, sName)) {
          const a = den.op === '-' ? den.right : neg(den.right);
          return mul(num, fnCall('exp', [mul(a, t)]));
        }
        if (den.type === 'operation' && den.op === '^' && numeric(den.right)) {
          const n = real(den.right);
          const a = extractLinearShift(den.left, sName);
          if (a && Number.isInteger(n) && n >= 1) {
            const k = BigInt(n - 1);
            const tPow = k === 0n ? exact(1n) : k === 1n ? t : pow(t, exact(k));
            return mul(div(num, fact(k)), mul(tPow, fnCall('exp', [mul(a, t)])));
          }
        }
        // Quadratic denominator: (s - a)^2 +/- c
        if (den.type === 'operation' && (den.op === '+' || den.op === '-') &&
            den.left.type === 'operation' && den.left.op === '^' &&
            numeric(den.left.right) && real(den.left.right) === 2 && !hasVar(den.right, sName)) {
          const a = extractLinearShift(den.left.left, sName);
          if (a) {
            const cSigned = den.op === '+' ? den.right : neg(den.right);
            if (numeric(cSigned)) {
              const cv = real(cSigned);
              if (cv === 0) {
                const expPart = isVar(den.left.left, sName) ? exact(1n) : fnCall('exp', [mul(a, t)]);
                return mul(num, mul(t, expPart));
              }
              const isPos = cv > 0;
              const w = exactSqrtNode(isPos ? cSigned : neg(cSigned));
              const trig = isPos ? fnCall('sin', [mul(w, t)]) : fnCall('sinh', [mul(w, t)]);
              const base = mul(div(num, w), trig);
              return isVar(den.left.left, sName) ? base : mul(fnCall('exp', [mul(a, t)]), base);
            }
            const w = exactSqrtNode(den.right);
            const trig = den.op === '+' ? fnCall('sin', [mul(w, t)]) : fnCall('sinh', [mul(w, t)]);
            const base = mul(div(num, w), trig);
            return isVar(den.left.left, sName) ? base : mul(fnCall('exp', [mul(a, t)]), base);
          }
        }
      }

      // Numerator (s - a) over (s - a)^2 +/- c
      if (den.type === 'operation' && (den.op === '+' || den.op === '-') &&
          den.left.type === 'operation' && den.left.op === '^' &&
          numeric(den.left.right) && real(den.left.right) === 2 && !hasVar(den.right, sName)) {
        const aDen = extractLinearShift(den.left.left, sName);
        const aNum = extractLinearShift(num, sName);
        if (aDen && aNum && formatSimple(aDen) === formatSimple(aNum)) {
          const cSigned = den.op === '+' ? den.right : neg(den.right);
          if (numeric(cSigned)) {
            const cv = real(cSigned);
            if (cv === 0) {
              return isVar(den.left.left, sName) ? exact(1n) : fnCall('exp', [mul(aDen, t)]);
            }
            const isPos = cv > 0;
            const w = exactSqrtNode(isPos ? cSigned : neg(cSigned));
            const trig = isPos ? fnCall('cos', [mul(w, t)]) : fnCall('cosh', [mul(w, t)]);
            return isVar(den.left.left, sName) ? trig : mul(fnCall('exp', [mul(aDen, t)]), trig);
          }
          const w = exactSqrtNode(den.right);
          const trig = den.op === '+' ? fnCall('cos', [mul(w, t)]) : fnCall('cosh', [mul(w, t)]);
          return isVar(den.left.left, sName) ? trig : mul(fnCall('exp', [mul(aDen, t)]), trig);
        }
      }
    }
    throw new TypeError('Unsupported expression for inverse Laplace transform.');
  };
  return simplifySymbolic(inv(e));
}

export function gradientExpr(expr, varNames, settings = {}) {
  return list(varNames.map(v => diffExpr(expr, v, 1, settings)));
}

export function jacobianExpr(exprs, varNames, settings = {}) {
  return matrix(exprs.map(e => varNames.map(v => diffExpr(e, v, 1, settings))));
}

export function hessianExpr(expr, varNames, settings = {}) {
  const firsts = varNames.map(v => diffExpr(expr, v, 1, settings));
  return matrix(firsts.map(f => varNames.map(v => diffExpr(f, v, 1, settings))));
}
