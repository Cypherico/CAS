import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { calculate } from '../src/core/engine.mjs';
import { real } from '../src/core/numbers.mjs';
import { format } from '../src/core/values.mjs';

const run = (source, options = {}) => calculate({ source, ...options });
const text = source => format(run(source).result);
const near = (source, expected, relative = 1e-9) => {
  const actual = real(run(source, { forceApproximate: true }).result);
  assert.ok(Math.abs(actual - expected) <= relative * Math.max(Math.abs(expected), Number.MIN_VALUE),
    source + ' returned ' + actual + ', expected ' + expected);
};

test('derivative substitution cancels redundant radical squares and keeps the real domain', () => {
  const define = 'define ja(x)=ln(a^2-x^2):define dja(x)=d(ja(x),x):';
  const negative = define + 'dja(-sqrt(a^2-1))';
  assert.equal(text(negative), '2*sqrt(a^2-1)');
  assert.equal(text(define + 'dja(sqrt(a^2-1))'), '-2*sqrt(a^2-1)');
  assert.equal(text(negative + '|a=1'), '0');
  near(negative + '|a=2', 2*Math.sqrt(3));
  assert.throws(() => run(negative + '|a=0'), /real number domain/);
  assert.equal(text('sqrt(a^2-1)^2'), 'sqrt(a^2-1)^2');
  assert.equal(text('a^2-(a^2-1)'), '1');
  assert.throws(() => run('sqrt(a)/(a-sqrt(a)^2)'), /division by zero/i);
});

test('exact integral results collect constants across nested subtraction and retain logarithms', () => {
  const source = 'define f(x)=ln(x+3):2*integral(f(x),x,0,2)';
  assert.equal(text(source), '10*ln(5)-6*ln(3)-4');
  near(source, 10*Math.log(5) - 6*Math.log(3) - 4);
  assert.equal(text('2*(ln(7)+1-(ln(5)+1))'), '2*ln(7)-2*ln(5)');
  assert.equal(text('(3*ln(5)-2)-(ln(5)+1)'), '2*ln(5)-3');
  assert.equal(text('3*(ln(2)+4)'), '3*(ln(2)+4)');
});

test('function substitution combines scattered exact coefficients and repeated variables', () => {
  assert.equal(text('define f(x)=(-1/3)*x*(-3)*a:f(2a)'), '2*a^2');
  assert.equal(text('(-2/3)*a*(-3)*a'), '2*a^2');
  assert.equal(text('(2*a^2)*(3*a^3)'), '6*a^5');
  assert.equal(text('(2/3)*a*(-3/4)*a'), '(-1/2)*a^2');
  assert.equal(text('define f(x)=-x/3-3*a:f(2a)'), '(-11/3)*a');
  assert.equal(text('domain(a^(-1)*a,a)'), 'a≠0');
  assert.throws(() => run('a^(-1)*a|a=0'), /zero/i);
});

test('nSolve accepts a touching zero and rejects a near miss and a sign-changing pole', () => {
  const settings = { angle: 'radian' };
  const root = run('nSolve((sin(x)-0.3)^2=0,x,0,1)', { settings }).result;
  const x = real(root);
  assert.ok(Math.abs(x - 0.3046926540153975) < 1e-12);
  assert.ok(Math.abs(Math.sin(x) - 0.3) < 1e-14);
  for (const source of [
    'nSolve((sin(x)-0.3)^2+1e-12=0,x,0,1)',
    'nSolve(1/(x-0.3046926540)=0,x,0,1)',
  ]) assert.equal(format(run(source, { settings }).result), '"no solution found"');
});

test('piecewise derivatives respect continuous joins, kinks, isolated values and holes', () => {
  const source = 'd(piecewise(12+30*t,t<=1/3,22),t)';
  assert.equal(text(source + '|t=1/6'), '30');
  assert.equal(text(source + '|t=1/3'), 'undef');
  assert.equal(text(source + '|t=2/3'), '0');
  assert.equal(text('d(piecewise(x^2,x<0,2*x^2),x)|x=0'), '0');
  assert.equal(text('d(piecewise(x^2,x<0,2*x^2),x,2)|x=0'), 'undef');
  assert.equal(text('d(piecewise(sin(x),x<0,x),x)|x=0'), '1');
  assert.equal(text('d(piecewise(x,x<0,abs(x)),x)|x=0'), '1');
  assert.equal(text('d(piecewise(x,0<x<2,1/x),x)|x=1'), '1');
  assert.equal(text('d(piecewise(x,x<0,3,x=0,x),x)|x=0'), 'undef');
  assert.equal(text('d(abs(x),x)|x=0'), 'undef');
  assert.equal(text('d(abs(x)*1e-30,x)|x=0'), 'undef');
  assert.equal(text('d(abs(x^2),x)|x=0'), '0');
  assert.equal(text('d(ln(x),x)|x=-1'), 'undef');
  assert.equal(text('d(x/x,x)|x=0'), 'undef');
  assert.equal(text('d(tan(x),x)|x=pi/2'), 'undef');
  near('d(log(x,2*x),x)|x=3', Math.log(2) / (3 * Math.log(6) ** 2));
  near('nDerivative(sin(10000000*x),x=0)', 1e7, 1e-7);
});

test('limit templates accept one-sided signs after the full approach point', () => {
  assert.equal(text('limit[x,0-](1/x)'), '-∞');
  assert.equal(text('limit[x,0+](1/x)'), '∞');
  assert.equal(text('limit[x,0](1/x)'), 'undef');
  assert.equal(text('limit[x,1-1/2-](1/(x-1/2))'), '-∞');
  assert.equal(text('limit[x,-1+](1/(x+1))'), '∞');
  assert.equal(text('limit[x,0,-1](1/x)'), '-∞');
  assert.equal(text('limit[x,0,-](1/x)'), '-∞');
  assert.equal(text('limit[x,0,+](1/x)'), '∞');
  assert.equal(text('limit[x,0,□](1/x)'), 'undef');
  assert.equal(text('limit[x,0,](1/x)'), 'undef');
  assert.throws(() => text('limit[x,□,□](1/x)'), /expression|template/i);
  assert.equal(text('limit(1/x,x,0,1)'), '∞');
});

test('piecewise limits and integrals use the active interval, ignoring isolated values', () => {
  const jump = 'piecewise(1,x<0,3)';
  assert.equal(text('limit(' + jump + ',x,0)'), 'undef');
  assert.equal(text('limit(' + jump + ',x,0,-1)'), '1');
  assert.equal(text('limit(' + jump + ',x,0,1)'), '3');
  assert.equal(text('limit(piecewise(1,x<0,3,x=0,1),x,0)'), '1');
  assert.equal(text('limit(piecewise(a+x,x<0,a+x),x,0)'), 'a');
  assert.equal(text('limit(2*piecewise(0,x=0,1),x,0)'), '2');
  assert.equal(text('limit(1/piecewise(1,x=0,0),x,0)'), 'undef');
  assert.equal(text('limit(1/x^2,x,0)'), '∞');
  assert.equal(text('limit(1/x,x,0)'), 'undef');
  assert.equal(text('limit(sin(3*x)-1/(x-pi/6)^2,x,pi/6,-1)'), '-∞');
  assert.equal(text('limit(1/(x*(x-1e-10)),x,0,1)'), '-∞');
  assert.equal(text('integral(piecewise(1,x<1/7,2),x,0,1)'), '13/7');
  assert.equal(text('integral(piecewise(1,x<1/7,2),x,1,0)'), '-13/7');
  assert.throws(() => run('integral(piecewise(x,x<0,x+1,x>1),x,-1,2)'), /undefined/);
  assert.equal(text('piecewise(ln(x+4),x<-2,sin(pi*x)+1,x<=2,ln(4-x))|x=pi'), 'ln(4-pi)');
  assert.equal(text('define a(t)=integral(14*e^(-t),t):a(3)'), '-14*e^(-3)');
});

const alternatives = value => value.op === 'or' ? [...alternatives(value.left), ...alternatives(value.right)] : [value];
test('bounded solve discovers crossings and repeated roots and reports numerical completeness limits', () => {
  const roots = run('solve(sin(x)=x/2,x)|-4<=x<=4');
  const values = alternatives(roots.result).map(branch => real(branch.right));
  assert.equal(values.length, 3);
  assert.equal(values[1], 0);
  assert.ok(Math.abs(values[0] + 1.895494267033981) < 1e-12);
  assert.ok(Math.abs(values[2] - 1.895494267033981) < 1e-12);
  assert.match(roots.notice, /Other solutions may exist/);
  near('nSolve(cos(x)=x,x,0,1)', 0.7390851332151607);
  const repeated = run('solve((cos(x)-x)^2=0,x)|0<=x<=1');
  assert.ok(Math.abs(real(repeated.result.right) - 0.7390851332151607) < 1e-12);
  assert.match(repeated.notice, /Other solutions may exist/);
  assert.equal(text('solve((cos(x)-x)^2+1e-14=0,x)|0<=x<=1'), 'false');
  assert.equal(text('nSolve(piecewise(-1,x<.001,0.000000001),x,-1,1)'), '"no solution found"');
  assert.equal(text('solve(x^2=1,x)|x>0'), 'x=1');
  assert.equal(text('solve(4/k<1,k)|k>0'), 'k>4');
  assert.equal(text('solve(x=1-1/10^20,x)|1<=x<=2'), 'false');
  assert.equal(text('solve(x=1+1/10^20,x)|1<x<=2'), 'x=100000000000000000001/100000000000000000000');
  assert.equal(text('solve(sin(x)=1+1/10^20,x)|0<=x<=pi'), 'false');
  assert.equal(alternatives(run('solve(sin(x)=1-1/10^20,x)|0<=x<=pi').result).length, 2);
  assert.throws(() => run('arcsin(1+1/10^20)', { forceApproximate: true }), /real number domain/);
  assert.equal(text('nSolve(exp(-x^2)+exp(-2*x^2)=0,x,0,100)'), '"no solution found"');
  const zeroRun = run('solve(exp(-x^2)+exp(-2*x^2)=0,x)|0<=x<=100');
  assert.equal(format(zeroRun.result), '"no isolated solution verified"');
  assert.match(zeroRun.notice, /loss of precision/);
});

test('solve inverts a defined logarithmic function and retains its real range', () => {
  const source = 'define f(x)=ln(9-x^2):solve(x=f(y),y)';
  assert.equal(text(source), 'x≤ln(9) and (y=-sqrt(9-e^x) or y=sqrt(9-e^x))');
  assert.equal(text(source + '|x=ln(5)'), 'y=-2 or y=2');
  assert.equal(text(source + '|x=ln(9)'), 'y=0');
  assert.equal(text(source + '|x=3'), 'false');
  assert.equal(text('solve(ln(y+3)=x,y)'), 'y=e^x-3');
  assert.equal(text('solve(log(9-y^2,1/2)=x,y)'), 'x≥log(9, 1/2) and (y=-sqrt(9-(1/2)^x) or y=sqrt(9-(1/2)^x))');
  assert.equal(text('solve(y^3=a,y)|a=-8'), 'y=-2');
});

test('symbolic parameter solving retains degree drops and all real branches', () => {
  const symbolic = text('solve(a*x^2+b*x+c=0,x)');
  assert.match(symbolic, /a≠0/);
  assert.match(symbolic, /a=0 and \(b≠0 and x=-c\/b or b=0 and c=0\)/);
  assert.equal(text('solve(a*x^2+b*x+c=0,x)|a=0|b=0|c=0'), 'true');
  assert.equal(text('solve(a*x^2+b*x+c=0,x)|a=0|b=0|c=1'), 'false');
  assert.equal(text('solve(a*x^2+b*x+c=0,x)|a=0|b=2|c=4'), 'x=-2');
  assert.equal(text('solve(sin(k*t)=0,t)'), 'k≠0 and t=pi*n1/k or k=0');
  assert.equal(text('solve(sin(k*t)=0,t)|k=0'), 'true');
  assert.equal(alternatives(run('solve(x^2+y^2=5 and x^2-y^2=3,{x,y})').result).length, 4);
  assert.equal(alternatives(run('solve(x^2+y^2=1 and x^2-y^2=0,{x,y})').result).length, 4);
  assert.equal(text('solve(x^2+y^2=1 and x^2-y^2=2,{x,y})'), 'false');
});

test('piecewise domain retains branch ordering and the real domain of each expression', () => {
  assert.equal(text('domain(piecewise(sqrt(-x),x<=-1,ln(x),x<2,sqrt(x-4)),x)'), 'x≤-1 or x>0 and x<2 or x≥4');
  assert.equal(text('domain(piecewise(sqrt(x),x<1,ln(x-2)),x)'), 'x≥0 and x<1 or x>2');
  assert.equal(text('domain(e^(1/x),x)'), 'x≠0');
});

test('normal calculations avoid overflow in intermediate scaling', () => {
  near('normCdf(1e308,1.1e308,-1e308,1e308)', 0.004885711385362665);
  near('invNorm(.9,0,1e308)', 1.2815515655446005e308);
  near('normPdf(0,0,4e-309)', 9.973557010035817e307);
});

test('generated factored polynomials preserve root multiplicity and binomial masses sum to one', () => {
  let state = 0x4a17;
  const next = n => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) >>> 12) % n;
  const choose = (n, k) => {
    let value = 1n;
    for (let i = 0n; i < BigInt(k); i++) value = value * (BigInt(n) - i) / (i + 1n);
    return value;
  };
  for (let count = 0; count < 160; count++) {
    const roots = Array.from({ length: 2 + next(4) }, () => next(25) - 12);
    const polynomial = roots.map(root => '(x-(' + root + '))').join('*');
    const expected = [...new Set(roots)].sort((a, b) => a - b);
    assert.deepEqual(run('zeros(expand(' + polynomial + ',x),x)').result.items.map(real), expected);
    const n = 1 + next(30), a = 1 + next(9), lo = next(n + 1), hi = lo + next(n + 1 - lo);
    const exactMasses = Array.from({ length: n + 1 }, (_, k) =>
      choose(n, k) * BigInt(a) ** BigInt(k) * BigInt(10 - a) ** BigInt(n - k));
    const numerator = exactMasses.slice(lo, hi + 1).reduce((sum, mass) => sum + mass, 0n);
    near('binomCdf(' + n + ',' + a + '/10,' + lo + ',' + hi + ')', Number(numerator) / Number(10n ** BigInt(n)), 1e-12);
    near('binomCdf(' + n + ',' + a + '/10,0,' + n + ')', 1);
  }
});

test('definite reciprocal integrals simplify scaled bounds and retain the pole exclusion', () => {
  const source = 'p^2+integral(p^2/x,x,p,2p)';
  const { result } = run(source);
  assert.equal(format(result), 'p^2*(1+ln(2))|p≠0');
  assert.equal(text(source + '|p=0'), 'undef');
  assert.equal(format(run('ans|p=0', { ans: result }).result), 'undef');
  for (const p of [-3, 2]) {
    const expected = p*p*(1 + Math.log(2));
    near(source + '|p=' + p, expected);
    const recalled = run('ans|p=' + p, { ans: result, forceApproximate: true });
    assert.ok(Math.abs(real(recalled.result) - expected) < 1e-12);
  }
  assert.equal(text('integral(1/(x+1),x,p-1,2*p-1)'), 'ln(2)|p≠0');
  assert.equal(text('integral(1/x,x,2*p,p)'), '-ln(2)|p≠0');
  assert.throws(() => run('integral(1/x,x,p,-2*p)'), /crosses a pole/);
  assert.throws(() => run('integral(1/x,x,-3,2)'), /crosses a pole/);
});

test('common integral factors cancel across a quotient while keeping the original domain', () => {
  const integral = 'integral(p^2/x,x,p,2p)';
  const source = integral + '/(p^2+' + integral + ')';
  const { result } = run(source);
  assert.equal(format(result), 'ln(2)/(1+ln(2))|p≠0');
  assert.equal(format(run('ans|p=0', { ans: result }).result), 'undef');
  const expected = Math.log(2) / (1 + Math.log(2));
  for (const p of [-5, -1, 1, 3]) {
    near(source + '|p=' + p, expected);
    const recalled = run('ans|p=' + p, { ans: result, forceApproximate: true });
    assert.ok(Math.abs(real(recalled.result) - expected) < 1e-12);
  }
  assert.equal(text('(p^2+' + integral + ')/(' + integral + ')'), '(1+ln(2))/ln(2)|p≠0');
  assert.equal(text('(p^3*' + integral + ')/(p^2+' + integral + ')'), 'p^3*ln(2)/(1+ln(2))|p≠0');
  assert.equal(text('(' + integral + '+1)/(p^2+' + integral + ')'), '(p^2*ln(2)+1)/(p^2+p^2*ln(2))|p≠0');
  assert.equal(text('((x^2*y^3)/(x*y^4))|(x≠0 and y≠0)'), 'x/y|x≠0 and y≠0');
  assert.equal(text('((x^2*y^3)/(x*y^4))|(x≠0 or y≠0)'), 'x^2*y^3/(x*y^4)|x≠0 or y≠0');
  const residualPower = run('p^2/(p^3*(1+p))|p≠0').result;
  assert.equal(format(residualPower), '1/(p*(1+p))|p≠0');
  assert.equal(format(run('ans|p=0', { ans: residualPower }).result), 'undef');
  const singular = run('x^2/(x*(y-1)) | x≠0').result;
  assert.equal(format(singular), 'x/(y-1)|x≠0');
  assert.throws(() => run('ans|y=1', { ans: singular }), /Division by zero/);
});
