import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate } from '../src/core/engine.mjs';
import { parse } from '../src/core/parser.mjs';
import { format } from '../src/core/values.mjs';
import { real } from '../src/core/numbers.mjs';
import { deriveSteps } from '../src/core/steps.mjs';

const evalCas = (source, approx = false) =>
  calculate({ source, variables: {}, settings: { digits: 6, angle: 'radian' }, forceApproximate: approx }, parse(source)).result;

test('grad, jacobian, and hessian compute symbolic vector calculus', () => {
  assert.equal(format(evalCas('grad(x^2+y^3,{x,y})'), 6), '{2*x, 3*y^2}');
  assert.equal(format(evalCas('jacobian({x*y,x+y},{x,y})'), 6), '[y, x; 1, 1]');
  assert.equal(format(evalCas('hessian(x^2+y^2,{x,y})'), 6), '[2, 0; 0, 2]');
});

test('laplace and ilaplace transform common engineering functions', () => {
  assert.equal(format(evalCas('laplace(exp(2*t),t,s)'), 6), '1/(s-2)');
  assert.equal(format(evalCas('laplace(sin(3*t),t,s)'), 6), '3/(s^2+9)');
  assert.equal(format(evalCas('laplace(t*cos(2*t),t,s)|s=5'), 6), format(evalCas('(5^2-4)/(5^2+4)^2'), 6));
  assert.equal(format(evalCas('laplace(t^2*exp(3*t),t,s)'), 6), '2/(s-3)^3');
  assert.equal(format(evalCas('laplace(heaviside(t-2),t,s)'), 6), 'exp(-2*s)/s');
  assert.equal(format(evalCas('laplace(dirac(t-3),t,s)'), 6), 'exp(-3*s)');
  assert.equal(format(evalCas('ilaplace(1/(s-4),s,t)'), 6), 'exp(4*t)');
  assert.equal(format(evalCas('ilaplace(1/(s-2)^3,s,t)'), 6), '(1/2)*t^2*exp(2*t)');
  assert.equal(format(evalCas('ilaplace(2/((s-1)^2+4),s,t)'), 6), 'exp(t)*sin(2*t)');
  assert.equal(format(evalCas('ilaplace((s-1)/((s-1)^2+9),s,t)'), 6), 'exp(t)*cos(3*t)');
  assert.equal(format(evalCas('ilaplace(s/(s^2-9),s,t)'), 6), 'cosh(3*t)');
});

test('svd decomposes matrix into U, S, V with singular values', () => {
  const res = evalCas('svd([3,0;0,4])', true);
  assert.equal(res.type, 'list');
  assert.equal(res.items.length, 3);
  const S = res.items[1].rows.map(r => r.map(real));
  assert.ok(Math.abs(S[0][0] - 4) < 1e-9);
  assert.ok(Math.abs(S[1][1] - 3) < 1e-9);
});

test('deriveSteps produces deterministic steps for solve and derivative', () => {
  const res = evalCas('derivative(x^3,x)');
  const steps = deriveSteps('derivative(x^3,x)', res, 6);
  assert.equal(steps.length, 3);
  assert.match(steps[2], /3\*x\^2/);
});

test('deSolve solves 2nd-order non-homogeneous ODEs via undetermined coefficients', () => {
  assert.equal(format(evalCas("deSolve(y''+y=x,x,y)"), 6), 'y=c1*cos(x)+c2*sin(x)+x');
  assert.equal(format(evalCas("deSolve(y''-2*y'+y=e^x,x,y)"), 6), 'y=e^x*(c1+c2*x)+(1/2)*x^2*e^x');
  assert.equal(format(evalCas("deSolve(y''+y=sin(2*x),x,y)"), 6), 'y=c1*cos(x)+c2*sin(x)+(-1/3)*sin(2*x)');
  assert.equal(format(evalCas("deSolve(y''+y=cos(x),x,y)"), 6), 'y=c1*cos(x)+c2*sin(x)+(1/2)*x*sin(x)');
  assert.equal(format(evalCas("deSolve(y''+y=x and y(0)=0 and y'(0)=2,x,y)"), 6), 'y=sin(x)+x');
});

test('deriveSteps covers limit, expand, completeSquare, det, trace, laplace, and deSolve', () => {
  for (const expr of [
    'limit(sin(x)/x,x,0)',
    'expand((x+1)^2)',
    'completeSquare(x^2+4*x+1,x)',
    'det([1,2;3,4])',
    'trace([1,2;3,4])',
    'laplace(exp(2*t),t,s)',
    "deSolve(y''+y=0,x,y)",
    'integral(x^2,x,0,1)',
  ]) {
    const res = evalCas(expr);
    const steps = deriveSteps(expr, res, 6);
    assert.ok(steps.length >= 3, 'Expected at least 3 steps for ' + expr);
  }
});

test('laplace unilateral step/delta shifts, scaling, dirac products, and user-function shadowing', () => {
  // Negative shift: heaviside(t+2) == 1 on t >= 0
  assert.equal(format(evalCas('laplace(heaviside(t+2), t, s)'), 6), '1/s');
  assert.equal(format(evalCas('laplace(dirac(t+2), t, s)'), 6), '0');
  assert.equal(format(evalCas('laplace(dirac(t), t, s)'), 6), '1');
  assert.equal(format(evalCas('laplace(dirac(t-3), t, s)'), 6), 'exp(-3*s)');
  // Scaled shift: dirac(2*t - 4) = (1/2)*dirac(t-2)
  assert.equal(format(evalCas('laplace(dirac(2*t-4), t, s)'), 6), 'exp(-2*s)/2');
  // Product with dirac: t^2 * dirac(t-3) -> 9*exp(-3*s)
  assert.equal(format(evalCas('laplace(t^2*dirac(t-3), t, s)'), 6), '9*exp(-3*s)');
  // Reject dirac * dirac
  assert.throws(() => evalCas('laplace(dirac(t)*dirac(t-1), t, s)'), /Dirac delta/i);
  // Complexity bound on frequency differentiation
  assert.throws(() => evalCas('laplace(t^20*sin(t), t, s)'), /exceeds limit/i);

  // Inverse Laplace: quadratic with zero/negative constant & time-delay exp(-a*s)
  assert.equal(format(evalCas('iLaplace(1/(s-1)^2, s, t)'), 6), 't*exp(t)');
  assert.equal(format(evalCas('iLaplace(1/(s^2+(-4)), s, t)'), 6), '(1/2)*sinh(2*t)');
  // Forward / inverse round trips & exponential shift
  assert.equal(format(evalCas('laplace(iLaplace(1/(s^2+9), s, t), t, s) | s=2'), 6), '1/13');
  assert.equal(format(evalCas('iLaplace(laplace(exp(-2*t)*cos(3*t), t, s), s, t)'), 6), 'exp(-2*t)*cos(3*t)');
  assert.equal(format(evalCas('laplace(sinh(2*t), t, s)'), 6), '2/(s^2-4)');
  assert.equal(format(evalCas('iLaplace(exp(-2*s)/s^2, s, t)'), 6), 'heaviside(t-2)*(t-2)');
  assert.throws(() => evalCas('iLaplace(exp(2*s)/s, s, t)'), /non-causal/i);

  // User-defined heaviside is not shadowed
  const userFn = calculate({ source: 'Define heaviside(x)=x+10', variables: {}, settings: { mode: 'exact' } });
  const r = calculate({ source: 'heaviside(5)', variables: userFn.variables, settings: { mode: 'exact' } });
  assert.equal(format(r.result, 6), '15');
});

test('deSolve handles non-unit leading coeffs, phase shifts, mixed forcing, degenerate ODEs, symbolic guards, and inconsistent ICs', () => {
  // Non-unit leading coefficients + repeated roots
  assert.equal(format(evalCas("deSolve(2*y''+4*y'+2*y=0,x,y)"), 6), 'y=e^(-x)*(c1+c2*x)');
  // Non-unit leading coeff with polynomial forcing + ICs
  const polySol = format(evalCas("deSolve(3*y''+12*y=6*x and y(0)=1 and y'(0)=0,x,y)"), 6);
  assert.equal(polySol, 'y=cos(2*x)+(-1/4)*sin(2*x)+(1/2)*x');

  // Phase-shifted sinusoid forcing
  const phaseSol = evalCas("deSolve(y''+y=sin(2*x+1) and y(0)=0 and y'(0)=0,x,y)");
  // Verify numerically at x=0.5 that y'' + y - sin(2*x+1) == 0 via symbolic residual in deSolve (already verified), check y(0) == 0
  const yRhs = phaseSol.right;
  assert.ok(Math.abs(calculate({ source: `${format(yRhs, 12)} | x=0`, variables: {}, settings: { mode: 'approximate' } }).result.value) < 1e-10);

  // Mixed forcing: x*exp(x) with resonant characteristic root r=1
  assert.equal(format(evalCas("deSolve(y''-2*y'+y=x*exp(x),x,y)"), 6), 'y=e^x*(c1+c2*x)+e^x*(1/6)*x^3');

  // Mixed forcing: exp(-x)*cos(x)
  const expTrig = format(evalCas("deSolve(y''+2*y'+2*y=exp(-x)*cos(x),x,y)"), 6);
  assert.ok(expTrig.includes('x') && expTrig.includes('sin(x)'));

  // Degenerate 2nd-order ODE where y'' cancels out -> falls back to 1st-order
  assert.equal(format(evalCas("deSolve(0*y''+2*y'+2*y=0,x,y)"), 6), 'y=e^(-x)*c1');

  // Symbolic leading coefficient is NOT silently assumed nonzero
  const symOut = format(evalCas("deSolve(a*y'+y=0,x,y)"), 6);
  assert.ok(symOut.startsWith('when(a≠0,'), `Expected conditional when(a≠0,...), got: ${symOut}`);

  // Inconsistent initial conditions throw
  assert.throws(() => evalCas("deSolve(y''+y=0 and y(0)=1 and y(0)=2,x,y)"), /inconsistent/i);
  assert.throws(() => evalCas("deSolve(y'=y and y(0)=1 and y(1)=5,x,y)"), /inconsistent/i);

  // Bounded polynomial degree
  assert.throws(() => evalCas("deSolve(y''+y=x^20,x,y)"), /forcing|supported/i);
});

test('deriveSteps produces genuine AST-based intermediate steps without false method claims', () => {
  // Definite integral shows actual antiderivative F(x) = x^3/3 and FTC
  const intRes = evalCas('integral(x^2, x, 0, 3)');
  const intSteps = deriveSteps('integral(x^2, x, 0, 3)', intRes, 6);
  assert.ok(intSteps.some(s => s.includes('x^3/3')), `Expected antiderivative x^3/3 in steps: ${intSteps}`);
  assert.ok(!intSteps.some(s => /by parts/i.test(s)), 'Should not claim integration by parts');

  // Direct limit does not falsely claim L'Hopital's rule
  const limRes = evalCas('limit(x^2 + 1, x, 3)');
  const limSteps = deriveSteps('limit(x^2 + 1, x, 3)', limRes, 6);
  assert.ok(limSteps.some(s => s.includes('10')), `Expected direct substitution 10: ${limSteps}`);
  assert.ok(!limSteps.some(s => /Hôpital|Hopital/i.test(s)), 'Should not falsely claim L Hopital');

  // Higher-order derivative shows intermediate order-1 derivative
  const d2Res = evalCas('d(x^4, x, 2)');
  const d2Steps = deriveSteps('d(x^4, x, 2)', d2Res, 6);
  assert.ok(d2Steps.some(s => s.includes('4*x^3')), `Expected intermediate 4*x^3: ${d2Steps}`);

  // Chain rule shows inner derivative u' = 2*x
  const chainRes = evalCas('derivative(sin(x^2), x)');
  const chainSteps = deriveSteps('derivative(sin(x^2), x)', chainRes, 6);
  assert.ok(chainSteps.some(s => s.includes('2*x')), `Expected inner derivative 2*x: ${chainSteps}`);

  // Quadratic solve shows discriminant Delta = 1
  const qRes = evalCas('solve(x^2 - 5*x + 6 = 0, x)');
  const qSteps = deriveSteps('solve(x^2 - 5*x + 6 = 0, x)', qRes, 6);
  assert.ok(qSteps.some(s => s.includes('Δ = 1')), `Expected discriminant 1: ${qSteps}`);

  // RREF shows actual row elimination operation
  const rrefRes = evalCas('rref([1, 2, 5; 3, 4, 11])');
  const rrefSteps = deriveSteps('rref([1, 2, 5; 3, 4, 11])', rrefRes, 6);
  assert.ok(rrefSteps.some(s => /Eliminate: R2/i.test(s)), `Expected row elimination step: ${rrefSteps}`);

  // Trace shows actual diagonal sum
  const trRes = evalCas('trace([2, 9; 4, 5])');
  const trSteps = deriveSteps('trace([2, 9; 4, 5])', trRes, 6);
  assert.ok(trSteps.some(s => s.includes('2 + 5 = 7')), `Expected diagonal sum 2 + 5 = 7: ${trSteps}`);
});
