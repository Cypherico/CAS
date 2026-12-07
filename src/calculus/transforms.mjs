import { containsSymbol, diffExpr, simplifySymbolic, substituteValue } from './calculus.mjs';
import { exact, numeric, real } from '../core/numbers.mjs';
import { combine, list, operation, symbol } from '../core/values.mjs';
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

function fact(n) {
  let r = 1n;
  for (let i = 2n; i <= n; i++) r *= i;
  return exact(r);
}

export function laplaceTransform(expr, tName, sName, settings = {}) {
  const e = simplifySymbolic(expr);
  const s = symbol(sName);
  const transform = node => {
    if (!hasVar(node, tName)) return div(node, s);
    if (isVar(node, tName)) return div(exact(1n), pow(s, exact(2n)));
    if (node.type === 'operation') {
      if (node.op === '+') return add(transform(node.left), transform(node.right));
      if (node.op === '-') return node.left === undefined ? neg(transform(node.right)) : sub(transform(node.left), transform(node.right));
      if (node.op === '*') {
        if (!hasVar(node.left, tName)) return mul(node.left, transform(node.right));
        if (!hasVar(node.right, tName)) return mul(node.right, transform(node.left));
        const expShift = (expNode, rest) => {
          const arg = expNode.type === 'function' && expNode.name === 'exp' && expNode.args.length === 1
            ? expNode.args[0]
            : (expNode.type === 'operation' && expNode.op === '^' && expNode.left?.type === 'constant' && expNode.left.name === 'e' ? expNode.right : null);
          if (arg) {
            if (isVar(arg, tName)) return substituteValue(transform(rest), sName, sub(s, exact(1n)));
            if (arg.type === 'operation' && arg.op === '*') {
              if (isVar(arg.right, tName) && !hasVar(arg.left, tName)) {
                return substituteValue(transform(rest), sName, sub(s, arg.left));
              }
              if (isVar(arg.left, tName) && !hasVar(arg.right, tName)) {
                return substituteValue(transform(rest), sName, sub(s, arg.right));
              }
            }
          }
          return null;
        };
        const shift1 = expShift(node.left, node.right);
        if (shift1) return shift1;
        const shift2 = expShift(node.right, node.left);
        if (shift2) return shift2;
      }
      if (node.op === '/' && !hasVar(node.right, tName)) return div(transform(node.left), node.right);
      if (node.op === '^' && node.left?.type === 'constant' && node.left.name === 'e') {
        const arg = node.right;
        let a = null;
        if (isVar(arg, tName)) a = exact(1n);
        else if (arg.type === 'operation' && arg.op === '*') {
          if (isVar(arg.right, tName) && !hasVar(arg.left, tName)) a = arg.left;
          else if (isVar(arg.left, tName) && !hasVar(arg.right, tName)) a = arg.right;
        }
        if (a) return div(exact(1n), sub(s, a));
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
      let w = null;
      if (isVar(arg, tName)) w = exact(1n);
      else if (arg.type === 'operation' && arg.op === '*') {
        if (isVar(arg.right, tName) && !hasVar(arg.left, tName)) w = arg.left;
        else if (isVar(arg.left, tName) && !hasVar(arg.right, tName)) w = arg.right;
      }
      if (w) {
        const s2 = pow(s, exact(2n)), w2 = pow(w, exact(2n));
        if (node.name === 'exp') return div(exact(1n), sub(s, w));
        if (node.name === 'sin') return div(w, add(s2, w2));
        if (node.name === 'cos') return div(s, add(s2, w2));
        if (node.name === 'sinh') return div(w, sub(s2, w2));
        if (node.name === 'cosh') return div(s, sub(s2, w2));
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
    if (node.type === 'operation' && node.op === '+') return add(inv(node.left), inv(node.right));
    if (node.type === 'operation' && node.op === '-') {
      return node.left === undefined ? neg(inv(node.right)) : sub(inv(node.left), inv(node.right));
    }
    if (node.type === 'operation' && node.op === '*') {
      if (!hasVar(node.left, sName)) return mul(node.left, inv(node.right));
      if (!hasVar(node.right, sName)) return mul(node.right, inv(node.left));
    }
    if (node.type === 'operation' && node.op === '/') {
      const num = node.left, den = node.right;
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
        if (den.type === 'operation' && den.op === '+' &&
            den.left.type === 'operation' && den.left.op === '^' && isVar(den.left.left, sName) &&
            numeric(den.left.right) && real(den.left.right) === 2 && !hasVar(den.right, sName)) {
          const w = fnCall('sqrt', [den.right]);
          return mul(div(num, w), fnCall('sin', [mul(w, t)]));
        }
      }
      if (isVar(num, sName) && den.type === 'operation' && den.op === '+' &&
          den.left.type === 'operation' && den.left.op === '^' && isVar(den.left.left, sName) &&
          numeric(den.left.right) && real(den.left.right) === 2 && !hasVar(den.right, sName)) {
        const w = fnCall('sqrt', [den.right]);
        return fnCall('cos', [mul(w, t)]);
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
