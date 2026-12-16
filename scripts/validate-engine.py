#!/usr/bin/env python3
"""Compare the workbench engine with SymPy and high-precision reference arithmetic."""
import json
import math
from pathlib import Path
import random
import statistics
import subprocess
import sys

import mpmath as mp
import sympy as sp


def cases():
    rng = random.Random(4173)
    x = sp.Symbol("x")
    mp.mp.dps = 70
    for i in range(100):
        coefficients = [rng.randrange(-15, 16) for _ in range(rng.randrange(2, 6))]
        polynomial = sp.Poly.from_list(coefficients, x).as_expr()
        lower, upper = sorted(rng.sample(range(-5, 7), 2))
        source = sp.sstr(polynomial).replace("**", "^")
        yield f"d({source},x)|x={lower}", "exact", str(polynomial.diff(x).subs(x, lower))
        yield f"integral({source},x,{lower},{upper})", "exact", str(sp.integrate(polynomial, (x, lower, upper)))
        factors = rng.sample(range(-10, 11), 4)
        factored = "*".join(f"(x-({root}))" for root in factors)
        reference = sp.Poly.from_list([1], x)
        for root in factors:
            reference *= sp.Poly(x - root, x)
        real_zeros = sp.real_roots(reference.as_expr(), multiple=False)
        yield f"zeros(expand({factored},x),x)", "list", [float(root) for root, _ in real_zeros]

        n, p = rng.randrange(6, 100), sp.Rational(rng.randrange(1, 10), 10)
        lo, hi = sorted(rng.sample(range(n + 1), 2))
        mass = sum(sp.binomial(n, k) * p**k * (1-p)**(n-k) for k in range(lo, hi+1))
        yield f"binomCdf({n},{p},{lo},{hi})", "float", float(mass)

        a = sp.Rational(rng.randrange(-70, 70), 10)
        b = a + sp.Rational(rng.randrange(1, 200), 100)
        reference_a, reference_b = mp.mpf(int(a.p)) / int(a.q), mp.mpf(int(b.p)) / int(b.q)
        mass = (mp.erfc(reference_a / mp.sqrt(2)) - mp.erfc(reference_b / mp.sqrt(2))) / 2
        yield f"normCdf({a},{b})", "float", float(mass)
        p = sp.Rational(rng.randrange(1, 1000), 1000)
        z = mp.sqrt(2) * mp.erfinv(2 * mp.mpf(int(p.p)) / int(p.q) - 1)
        yield f"invNorm({p})", "float", float(z)

        shift = sp.Rational(rng.randrange(-6, 7), 30)
        z = sp.nsolve(sp.cos(x) - x + shift, x, 0.75, prec=55)
        yield f"nSolve(cos(x)-x+({shift})=0,x,0,2)", "float", float(z)

        cut = sp.Rational(rng.randrange(-25, 26), 29)
        piecewise = sp.Piecewise((x**2 + 1, x < cut), (2*x - 3, True))
        yield f"integral(piecewise(x^2+1,x<{cut},2*x-3),x,-1,1)", "exact", str(sp.integrate(piecewise, (x, -1, 1)))


    # Keep the original corpus reproducible. Reversing infinity and changing
    # degree and scale stress the old fixed-distance limit heuristic.
    rng = random.Random(68171)
    for _ in range(100):
        degree = rng.randrange(1, 6)
        a, b = rng.sample([i for i in range(-11, 12) if i], 2)
        c = 10 ** rng.randrange(8, 31)
        numerator = a*x**degree + c
        for delta in (-1, 0, 1):
            denominator = b*x**(degree + delta) - c
            expr = numerator / denominator
            for point in [sp.oo, -sp.oo]:
                expected = sp.limit(expr, x, point)
                endpoint = "∞" if point == sp.oo else "-∞"
                source = sp.sstr(expr).replace("**", "^")
                yield f"limit({source},x,{endpoint})", "exact", str(expected).replace("oo", "∞")


NODE = """
import fs from 'node:fs';
import { calculate } from './src/core/engine.mjs';
import { real } from './src/core/numbers.mjs';
import { format } from './src/core/values.mjs';
const cases = JSON.parse(fs.readFileSync(0, 'utf8'));
const results = cases.map(([source, kind]) => {
  const before = performance.now();
  try {
    const { result } = calculate({ source, forceApproximate: kind === 'float' });
    const value = kind === 'float' ? real(result) : kind === 'list' ? result.items.map(real) : format(result);
    return { value, ms: performance.now() - before };
  } catch (error) {
    return { error: error.message, ms: performance.now() - before };
  }
});
process.stdout.write(JSON.stringify(results));
"""


def main():
    inputs = list(cases())
    repo = Path(__file__).resolve().parent.parent
    cwd = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else repo
    proc = subprocess.run(
        ["node", "--input-type=module", "--eval", NODE], cwd=cwd, input=json.dumps(inputs),
        text=True, capture_output=True, check=True,
    )
    results = json.loads(proc.stdout)
    failures = []
    for (source, kind, expected), result in zip(inputs, results, strict=True):
        actual = result.get("value")
        if kind == "float":
            passed = isinstance(actual, (float, int)) and math.isclose(
                actual, expected, rel_tol=2e-11, abs_tol=1e-14 if expected == 0 else 0
            )
        else:
            passed = actual == expected
        if not passed:
            failures.append((source, expected, result.get("error", actual)))
    for source, expected, actual in failures[:15]:
        print(f"{source}: expected {expected}, got {actual}")
    times = sorted(result["ms"] for result in results)
    print(f"{len(results)-len(failures)}/{len(results)} passed against SymPy {sp.__version__} and mpmath {mp.__version__}")
    print(f"Node engine time per case: median {statistics.median(times):.3f} ms, p95 {times[math.ceil(.95*len(times))-1]:.3f} ms, p99 {times[math.ceil(.99*len(times))-1]:.3f} ms")
    return bool(failures)


if __name__ == "__main__":
    sys.exit(main())
