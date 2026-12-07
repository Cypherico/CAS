import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate } from '../src/core/engine.mjs';
import { format } from '../src/core/values.mjs';
import { real } from '../src/core/numbers.mjs';
import { graphEntry, sampleParametric, samplePolar, sampleSlopeField } from '../src/graphs/graph.mjs';

const run = (source, variables = {}) => calculate({ source, variables });
const near = (actual, expected, tol = 1e-7) => {
  assert.ok(Math.abs(actual - expected) <= tol * Math.max(1, Math.abs(expected)), `${actual} vs ${expected}`);
};

test('OneVar, FiveNumSummary, and category filtering populate all stat.* outputs', () => {
  const one = run('OneVar {2, 4, 6, 8, 10}, {1, 2, 1, 2, 1}');
  near(real(one.variables['stat.x']), 42 / 7);
  near(real(one.variables['stat.n']), 7);
  near(real(one.variables['stat.q1']), 4);
  near(real(one.variables['stat.med']), 6);
  near(real(one.variables['stat.q3']), 8);
  near(real(one.variables['stat.minx']), 2);
  near(real(one.variables['stat.maxx']), 10);

  const five = run('FiveNumSummary {10, 20, 30, 40, 50}');
  assert.equal(format(five.result, 12), '{10, 15, 30, 45, 50}');
  near(real(five.variables['stat.medx']), 30);

  const cat = run('OneVar {10, 20, 30, 40}, {1, 1, 1, 1}, {"A", "B", "A", "B"}, "A"');
  near(real(cat.variables['stat.x']), 20);
  near(real(cat.variables['stat.n']), 2);
});

test('LinRegMx, LinRegBx, and polynomial regressions populate coefficients and stat.resid', () => {
  const mx = run('LinRegMx {1, 2, 3, 4}, {3, 5, 7, 10}');
  near(real(mx.variables['stat.m']), 2.3);
  near(real(mx.variables['stat.b']), 0.5);
  assert.ok(mx.variables['stat.r2']);
  assert.ok(mx.variables['stat.r']);
  const resid = mx.variables['stat.resid'].items.map(real);
  near(resid[0], 3 - 2.8);
  near(resid[3], 10 - 9.7);

  const bx = run('LinRegBx {1, 2, 3, 4}, {3, 5, 7, 10}');
  near(real(bx.variables['stat.a']), 0.5);
  near(real(bx.variables['stat.b']), 2.3);
  near(real(bx.variables['stat.resid'].items[0]), 0.2);
});

test('General Maths finance: TVM, cash flows, interest conversions, and amortization', () => {
  // 5-year $10,000 loan at 6% p.a. compounding monthly, monthly payments
  const pmt = real(run('tvmPmt(60, 6, 10000, 0, 12, 12)').result);
  near(pmt, -193.328015295, 1e-9);
  const pv = real(run(`tvmPV(60, 6, ${pmt}, 0, 12, 12)`).result);
  near(pv, 10000, 1e-6);
  const fv = real(run(`tvmFV(60, 6, 10000, ${pmt}, 12, 12)`).result);
  near(fv, 0, 1e-6);
  const n = real(run(`tvmN(6, 10000, ${pmt}, 0, 12, 12)`).result);
  near(n, 60, 1e-6);

  near(real(run('eff(12, 12)').result), 12.6825030132, 1e-9);
  near(real(run('nom(12.6825030132, 12)').result), 12, 1e-9);
  near(real(run('npv(10, -1000, {400, 400, 400})').result), -5.25920360631, 1e-7);
  near(real(run('irr(-1000, {400, 400, 400})').result), 9.70102574, 1e-6);
  near(real(run('bal(12, 60, 6, 10000, -193.328015295, 0, 12, 12)').result), 8231.96832754, 1e-7);
  near(real(run('ΣInt(1, 12, 60, 6, 10000, -193.328015295, 0, 12, 12)').result), -551.90451108, 1e-6);
  near(real(run('ΣPrn(1, 12, 60, 6, 10000, -193.328015295, 0, 12, 12)').result), -1768.03167246, 1e-6);
});

test('Specialist Maths: eigenvalues, eigenvectors, Euler, RK23, and sequence generation', () => {
  assert.equal(format(run('eigVl([0, -1; 1, 0])').result, 12), '{i, -i}');
  const eigs3 = run('eigVl([2, 0, 0; 0, 3, 1; 0, 1, 3])').result.items.map(real);
  near(eigs3[0], 4, 1e-9);
  near(eigs3[1], 2, 1e-9);
  near(eigs3[2], 2, 1e-9);

  const vecs = run('eigVc([2, 1; 1, 2])').result;
  assert.equal(vecs.type, 'matrix');
  assert.equal(vecs.rows.length, 2);
  near(Math.abs(real(vecs.rows[0][0])), Math.SQRT1_2, 1e-9);

  const eul = run('euler(y, t, y, {0, 1}, 1, 0.25)').result;
  near(real(eul.rows[1].at(-1)), 1.25 ** 4, 1e-9);

  const rk = run('rk23(y, t, y, {0, 1}, 1)').result;
  near(real(rk.rows[1].at(-1)), Math.E, 1e-3);

  assert.equal(format(run('seqGen(u(n-1)+u(n-2), n, u, {1, 6}, {1, 1})').result, 12), '{1, 1, 2, 3, 5, 8}');
});

test('Graph views support parametric, polar, and slope field sampling accurately', () => {
  const p = graphEntry('x(t)=cos(t); y(t)=sin(t)');
  assert.equal(p.kind, 'parametric');
  const pPts = sampleParametric(p.x, p.y, {}, {}, 0, Math.PI, 4);
  near(pPts[0].x, 1, 1e-12);
  near(pPts[2].y, 1, 1e-12);
  near(pPts[4].x, -1, 1e-12);

  const pol = graphEntry('r=2*cos(θ)');
  assert.equal(pol.kind, 'polar');
  const polPts = samplePolar(pol.r, {}, {}, 0, Math.PI, 4);
  near(polPts[0].x, 2, 1e-12);
  near(polPts[2].x, 0, 1e-12);

  const sf = graphEntry("y'=x-y");
  assert.equal(sf.kind, 'slopefield');
  const segs = sampleSlopeField(sf.expr, {}, {}, { xMin: -2, xMax: 2, yMin: -2, yMax: 2 }, 3, 3);
  assert.equal(segs.length, 9);
});
