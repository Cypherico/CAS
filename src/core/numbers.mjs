export function gcd(a, b) {
  while (b) [a, b] = [b, a % b];
  return a < 0n ? -a : a;
}

export function exact(numerator, denominator = 1n) {
  if (!denominator) throw new RangeError('Division by zero.');
  const divisor = gcd(numerator, denominator) * (denominator < 0n ? -1n : 1n);
  const n = String(numerator / divisor), d = String(denominator / divisor);
  if (n.length > 300 || d.length > 300) throw new RangeError('Exact result exceeds the size limit.');
  return { type: 'exact', n, d };
}

export function basedExact(numerator, base) {
  const signed = BigInt.asIntN(64, BigInt(numerator));
  return { type: 'exact', n: String(signed), d: '1', base };
}

export function approximate(value) {
  if (!Number.isFinite(value)) throw new RangeError('Result is outside the finite real number range.');
  return { type: 'approximate', value };
}

export const numeric = value => ['exact', 'approximate'].includes(value?.type);
export const real = value => value.type === 'exact' ? Number(value.n) / Number(value.d) : value.value;
export const integer = value => {
  if (value?.type === 'exact' && value.d === '1') return BigInt(value.n);
  if (value?.type === 'approximate' && Number.isSafeInteger(value.value)) return BigInt(value.value);
  throw new TypeError('Expected an integer.');
};

export function arithmetic(op, left, right) {
  if (left.type === 'approximate' || right.type === 'approximate') {
    const a = real(left), b = real(right);
    if ((op === '/' && b === 0) || (op === '^' && a === 0 && b === 0)) throw new RangeError('Undefined operation.');
    if (op === '^' && a < 0 && right.type === 'exact' && BigInt(right.d) % 2n !== 0n) {
      const magnitude = (-a) ** b;
      return approximate(BigInt(right.n) % 2n === 0n ? magnitude : -magnitude);
    }
    return approximate(({ '+': () => a + b, '-': () => a - b, '*': () => a * b, '/': () => a / b, '^': () => a ** b })[op]());
  }
  const a = BigInt(left.n), b = BigInt(left.d), c = BigInt(right.n), d = BigInt(right.d);
  switch (op) {
    case '+': return exact(a * d + c * b, b * d);
    case '-': return exact(a * d - c * b, b * d);
    case '*': return exact(a * c, b * d);
    case '/': return exact(a * d, b * c);
    case '^':
      if (d !== 1n) {
        if (c === 0n) return exact(1n);
        // Check exact rational root when base is rational and exponent is p/q.
        if (d > 0n && d <= 64n && c >= -256n && c <= 256n) {
          if (a >= 0n) {
            const rn = exactNthRoot(a, d), rd = exactNthRoot(b, d);
            if (rn !== null && rd !== null) {
              if (!rn && c < 0n) throw new RangeError('Division by zero.');
              return c < 0n ? exact(rd ** -c, rn ** -c) : exact(rn ** c, rd ** c);
            }
          } else if (d % 2n === 1n) {
            // A negative base has a real root only for an odd denominator.
            const rn = exactNthRoot(-a, d), rd = exactNthRoot(b, d);
            if (rn !== null && rd !== null) {
              const magnitude = c < 0n ? exact(rd ** -c, rn ** -c) : exact(rn ** c, rd ** c);
              return c % 2n === 0n ? magnitude : exact(-BigInt(magnitude.n), BigInt(magnitude.d));
            }
          }
        }
        return null;
      }
      if (!a && !c) throw new RangeError('Undefined operation.');
      if (c > 256n || c < -256n) throw new RangeError('Exact exponent exceeds the size limit.');
      return c < 0n ? exact(b ** -c, a ** -c) : exact(a ** c, b ** c);
  }
  throw new TypeError('Unsupported operation.');
}

export function integerSquareRoot(n) {
  if (n < 2n) return n;
  let estimate = 1n << BigInt(Math.ceil(n.toString(2).length / 2));
  for (;;) {
    const next = (estimate + n / estimate) / 2n;
    if (next >= estimate) return estimate;
    estimate = next;
  }
}

export function exactNthRoot(n, k) {
  if (n < 0n || k < 1n) return null;
  if (n === 0n || n === 1n || k === 1n) return n;
  if (k === 2n) {
    const r = integerSquareRoot(n);
    return r * r === n ? r : null;
  }
  let lo = 1n, hi = 1n << BigInt(Math.ceil(n.toString(2).length / Number(k)) + 1);
  while (lo <= hi) {
    const mid = (lo + hi) >> 1n;
    const p = mid ** k;
    if (p === n) return mid;
    if (p < n) lo = mid + 1n;
    else hi = mid - 1n;
  }
  return null;
}

export function approximateFraction(value, tol = 5e-14) {
  if (!Number.isFinite(value)) throw new RangeError('Expected a finite number.');
  if (tol < 0) throw new RangeError('Tolerance must be nonnegative.');
  if (value === 0) return exact(0n);
  const sign = value < 0 ? -1n : 1n;
  const x = Math.abs(value);
  if (Number.isInteger(x) && x <= Number.MAX_SAFE_INTEGER) return exact(sign * BigInt(x));
  const limit = Math.max(tol, 1e-15);
  let h1 = 1n, h0 = 0n, k1 = 0n, k0 = 1n;
  let b = x;
  for (let i = 0; i < 64; i++) {
    const a = BigInt(Math.floor(b));
    const h2 = a * h1 + h0;
    const k2 = a * k1 + k0;
    if (k2 > 10_000_000_000_000n) break;
    h0 = h1; h1 = h2;
    k0 = k1; k1 = k2;
    const approxVal = Number(h1) / Number(k1);
    if (Math.abs(x - approxVal) <= limit * Math.max(1, x)) break;
    const rem = b - Number(a);
    if (rem <= 1e-15) break;
    b = 1 / rem;
  }
  return exact(sign * h1, k1);
}

function modPow(base, exp, mod) {
  let result = 1n;
  base %= mod;
  while (exp > 0n) {
    if (exp & 1n) result = (result * base) % mod;
    base = (base * base) % mod;
    exp >>= 1n;
  }
  return result;
}

export function isPrimeInteger(n) {
  if (n < 2n) return false;
  for (const p of [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n]) {
    if (n === p) return true;
    if (n % p === 0n) return false;
  }
  let d = n - 1n, s = 0n;
  while ((d & 1n) === 0n) {
    d >>= 1n;
    s++;
  }
  const witnesses = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n];
  for (const a of witnesses) {
    if (a >= n) break;
    let x = modPow(a, d, n);
    if (x === 1n || x === n - 1n) continue;
    let composite = true;
    for (let r = 1n; r < s; r++) {
      x = (x * x) % n;
      if (x === n - 1n) { composite = false; break; }
    }
    if (composite) return false;
  }
  return true;
}

export function factorInteger(n) {
  if (n === 0n) return [[0n, 1n]];
  const factors = new Map();
  const add = p => factors.set(p, (factors.get(p) ?? 0n) + 1n);
  let rest = n < 0n ? -n : n;
  for (const p of [2n, 3n, 5n]) {
    while (rest % p === 0n) { add(p); rest /= p; }
  }
  let d = 7n;
  const steps = [4n, 2n, 4n, 2n, 4n, 6n, 2n, 6n];
  let idx = 0;
  let iter = 0;
  while (d * d <= rest && iter < 200_000) {
    if (rest % d === 0n) {
      add(d);
      rest /= d;
    } else {
      d += steps[idx];
      idx = (idx + 1) & 7;
    }
    iter++;
  }
  if (rest > 1n) {
    if (d * d <= rest && !isPrimeInteger(rest)) {
      // Bounded Pollard rho for medium composite leftovers.
      const rho = val => {
        if (val % 2n === 0n) return 2n;
        for (let c = 1n; c < 10n; c++) {
          let x = 2n, y = 2n, g = 1n;
          const f = v => (v * v + c) % val;
          for (let step = 0; step < 50_000 && g === 1n; step++) {
            x = f(x);
            y = f(f(y));
            g = gcd(x > y ? x - y : y - x, val);
          }
          if (g > 1n && g < val) return g;
        }
        return null;
      };
      const stack = [rest];
      while (stack.length) {
        const cur = stack.pop();
        if (cur === 1n) continue;
        if (isPrimeInteger(cur)) { add(cur); continue; }
        const split = rho(cur);
        if (!split) { add(cur); continue; }
        stack.push(split, cur / split);
      }
    } else {
      add(rest);
    }
  }
  return [...factors.entries()].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
}
