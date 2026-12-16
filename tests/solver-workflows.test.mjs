import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculate } from '../src/core/engine.mjs';
import { exact } from '../src/core/numbers.mjs';
import { format } from '../src/core/values.mjs';
import { decodeDocument, encodeDocument } from '../src/core/documents.mjs';
import { createSession, pageOf, reduce } from '../src/core/session.mjs';

const value = (source, options = {}) => calculate({ source, ...options }).result;
const text = (source, options) => format(value(source, options));
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-11, actual + ' differs from ' + expected);

test('solve uses the active angle mode for closed trigonometric coefficients and targets', () => {
  const equation = 'solve(sin(40)=1.51*sin(x),x)';
  const bounded = equation + '|0<x<90';
  const settings = { angle: 'degree' };
  const principal = Math.asin(Math.sin(40 * Math.PI / 180) / 1.51) * 180 / Math.PI;
  const result = calculate({ source: bounded, settings });
  assert.equal(result.result.op, '=');
  close(result.result.right.value, principal);
  assert.equal(result.notice, '');
  close(value(equation + '|0<x<pi/2', { settings: { angle: 'radian' } }).right.value,
    Math.asin(Math.sin(40) / 1.51));
  assert.equal(text(bounded, { settings: { ...settings, mode: 'exact' } }), 'x=arcsin(sin(40)/(151/100))');
  assert.equal(text(equation + '|90<x<150', { settings }), 'false');
  const scaled = value('solve(sin(40)*sin(x)=0.3,x)|0<x<90', { settings });
  close(scaled.right.value, Math.asin(0.3 / Math.sin(40 * Math.PI / 180)) * 180 / Math.PI);
});

test('nSolve handles transcendental equations, guesses, both bound signatures and postfix constraints', () => {
  close(value('nSolve(cos(x)=x,x=1,0,2)').value, 0.7390851332151607);
  close(value('nSolve(2^x=9,x,0)').value, Math.log2(9));
  close(value('nSolve(x^2=4,x) | 1<=x<=10').value, 2);
  close(value('nSolve(x^3=2,x,-∞,3)').value, Math.cbrt(2));
  close(value('solve(cos(x)=x,x=1)').right.value, 0.7390851332151607);
  const automatic = calculate({ source: 'solve(cos(x)=x,x)' });
  close(automatic.result.right.value, 0.7390851332151607);
  assert.match(automatic.notice, /derived bounds/);
  assert.equal(text('nSolve(1/x=0,x,-1,1)'), '"no solution found"');
  assert.throws(() => text('nSolve(x^2=4,x,4,1)'), /ordered bounds/);
  assert.throws(() => text('nSolve(x^2=4,x) | 1<=y<=10'), /solution variable/);
  assert.throws(() => text('nSolve(x+y=0,x)'), /real number/);
});

test('exact elementary solving inverts supported exponentials, roots and absolute values', () => {
  assert.equal(text('solve(2^x=8,x)'), 'x=3');
  assert.equal(text('solve(ln(2*x+3)=1,x)'), 'x=(e-3)/2');
  assert.equal(text('solve(sqrt(x+1)=3,x)'), 'x=8');
  assert.equal(text('solve(sqrt(x+1)=-3,x)'), 'false');
  assert.equal(text('solve(abs(x+1)=3,x)'), 'x=-4 or x=2');
  assert.equal(text('solve(sin(x)=0,x)'), 'x=2*pi*n1 or x=pi+2*pi*n1');
  assert.equal(text('solve(sin(x)=1,x)', { settings: { angle: 'degree' } }), 'x=90+360*n1');
  assert.equal(text('solve(cos(x)=1,x)', { variables: { n1: value('2') } }), 'x=2*pi*n2');
  assert.equal(text('solve(cos(x)=x,x)', { settings: { mode: 'exact' } }), 'cos(x)=x');
});

test('absolute-value equations and constant-bound inequalities produce complete solution sets', () => {
  assert.equal(text('solve(abs(x)=x,x)'), 'x≥0');
  assert.equal(text('solve(abs(x)=-x,x)'), 'x≤0');
  assert.equal(text('solve(abs(x)=x^2,x)'), 'x=-1 or x=0 or x=1');
  assert.equal(text('solve(abs(x)=x+1,x)'), 'x=-1/2');
  assert.equal(text('solve(abs(x)=-1,x)'), 'false');
  assert.equal(text('solve(abs(x)=0,x)'), 'x=0');
  assert.equal(text('solve(abs(x)<3,x)'), 'x>-3 and x<3');
  assert.equal(text('solve(abs(x)≤3,x)'), 'x≥-3 and x≤3');
  assert.equal(text('solve(abs(x)>2,x)'), 'x<-2 or x>2');
  assert.equal(text('solve(abs(x)≥2,x)'), 'x≤-2 or x≥2');
  assert.equal(text('solve(3>abs(x),x)'), 'x>-3 and x<3');
  assert.equal(text('solve(abs(x)<0,x)'), 'false');
  assert.equal(text('solve(abs(x)≤0,x)'), 'x=0');
  assert.equal(text('solve(abs(x)≥0,x)'), 'true');
  assert.equal(text('solve(abs(x)+1=3,x)'), 'x=-2 or x=2');
  assert.equal(text('solve(abs(x)^2=4,x)'), 'x=-2 or x=2');
  assert.equal(text('solve(abs(x)^2=x^2,x)'), 'true');
  assert.equal(text('solve(abs(x)^3=8,x)'), 'x=-2 or x=2');
  assert.equal(text('solve(abs(x)^3=-8,x)'), 'false');
});

test('linear systems support equation lists, conjunctions, and the system template syntax', () => {
  assert.equal(text('solve(x+y=3 and x-y=1,x,y)'), 'x=2 and y=1');
  assert.equal(text('linSolve({y+z=7,x+y=5,z=4},{x,y,z})'), '{2, 3, 4}');
  assert.equal(text('linSolve(system(2x+y=5,x-y=1),x,y)'), '{2, 1}');
  assert.equal(text('solve(x+y=3 and 2*x+2*y=6,x,y)'), 'x=3-y');
  assert.equal(text('solve(x+y=3 and x+y=6,x,y)'), 'false');
  assert.equal(text('solve(x+y=3 and x-y=1,x,y)', { forceApproximate: true }), 'x=2 and y=1');
  assert.throws(() => text('linSolve(x+y=3 and x+y=6,x,y)'), /no solution/);
  assert.throws(() => text('linSolve(x+y=3 and x+y=3,x,y)'), /no unique solution/);
  assert.throws(() => text('linSolve(x+y=3 and x+y=6,x,x)'), /distinct/);
});

test('solve and linSolve preserve exact parameters and distinguish singular cases', () => {
  const equations = 'system(ax+by=t,ax-by=s),{x,y}';
  assert.equal(text('linSolve(' + equations + ')'), '{(t+s)/(2*a), (t-s)/(2*b)}|a≠0 and b≠0');
  assert.equal(text('solve(' + equations + ')'),
    '(a≠0 and x=(t+s)/(2*a) or a=0 and t+s=0) and (b≠0 and y=(t-s)/(2*b) or b=0 and t=s)');
  assert.equal(text('0→a:3→b:6→t:-6→s:solve(' + equations + ')'), 'y=2');
  assert.equal(text('0→a:3→b:6→t:6→s:solve(' + equations + ')'), 'false');
  assert.equal(text('0→a:0→b:0→t:0→s:solve(' + equations + ')'), 'true');
  assert.equal(text('2→a:3→b:8→t:2→s:linSolve(' + equations + ')'), '{5/2, 1}');
  assert.equal(text('5→ax:solve(system(ax+by=t,x=1),{x,y})'), 'x=1 and (b≠0 and y=(t-5)/b or b=0 and t=5)');
  assert.equal(text('solve(a*x+b=c,x)'), 'a≠0 and x=(c-b)/a or a=0 and c=b');
  assert.equal(text('solve(system(x+y=a,2x+2y=b),{x,y})'), 'x=a-y and b=2*a');
});

test('general two-by-two symbolic branches match the original equations at full and deficient rank', () => {
  const solution = value('solve(system(a*x+b*y=t,c*x+d*y=s),{x,y})');
  function matches(condition, variables) {
    if (condition.op === 'and') return matches(condition.left, variables) && matches(condition.right, variables);
    if (condition.op === 'or') return matches(condition.left, variables) || matches(condition.right, variables);
    const result = value(format(condition), { variables });
    assert.equal(result.type, 'boolean');
    return result.value;
  }
  for (const [a, b, c, d, t, s] of [
    [2, 1, 1, -1, 3, 0], [1, 2, 2, 4, 3, 6], [1, 2, 2, 4, 3, 7],
    [0, 2, 0, 4, 2, 4], [0, 0, 2, 4, 0, 6], [0, 0, 0, 4, 0, 4],
    [0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 1],
  ]) {
    for (let x = -3; x <= 3; x++) for (let y = -3; y <= 3; y++) {
      const variables = Object.fromEntries(Object.entries({ a, b, c, d, t, s, x, y }).map(([name, n]) => [name, exact(BigInt(n))]));
      assert.equal(matches(solution, variables), a*x+b*y === t && c*x+d*y === s, JSON.stringify({ a, b, c, d, t, s, x, y }));
    }
  }
});

test('nonlinear systems find different branches from different initial guesses', () => {
  const left = value('solve(x^2+y^2=25 and x+y=7,x=2,y=5)');
  const right = value('solve(x^2+y^2=25 and x+y=7,x=4.1,y=2.9)');
  for (const [result, x, y] of [[left, 3, 4], [right, 4, 3]]) {
    assert.equal(result.op, 'and');
    close(result.left.right.value, x);
    close(result.right.right.value, y);
  }
  assert.equal(text('solve(x^2+y^2=-1 and x+y=0,x=1,y=-1)'), '"no solution found"');
});

test('polynomial utilities expose descending coefficients, real/complex roots and long division', () => {
  assert.equal(text('polyDegree(x^5-x^2+1)'), '5');
  assert.equal(text('polyCoeffs(2*(x-1)^2,x)'), '{2, -4, 2}');
  assert.equal(text('polyEval({1,2,3},{0,1,2})'), '{3, 6, 11}');
  assert.equal(text('polyQuotient(x^3-1,x-1,x)'), 'x^2+x+1');
  assert.equal(text('polyRemainder(x^3+2,x+1)'), '1');
  assert.equal(text('polyRoots({1,-6,11,-6})'), '{1, 2, 3}');
  assert.equal(text('cPolyRoots({1,0,1})'), '{-i, i}');
  assert.equal(text('cZeros(x^2+1,x)'), '{-i, i}');
  assert.throws(() => text('polyRoots(1/x,x)'), /polynomial/);
  assert.throws(() => text('polyQuotient(x^2,0,x)'), /zero polynomial/);
});

test('solution disjunctions, matrices, and strings survive the document boundary', () => {
  const expressions = ['solve(x^3-6x^2+11x-6=0,x)', '[1,2;3,4]', 'nSolve(x^2+1=0,x,-1,1)'];
  let state = createSession();
  for (const [id, source] of expressions.entries()) {
    state = reduce(state, { type: 'start', pending: { id, source, forceApproximate: false } });
    state = reduce(state, { type: 'resolve', response: { id, ...calculate({ source }) } });
  }
  const reopened = createSession(decodeDocument(encodeDocument(state.document)));
  assert.deepEqual(pageOf(reopened).history.map(({ result }) => format(result)), [
    'x=1 or x=2 or x=3', '[1, 2; 3, 4]', '"no solution found"'
  ]);
});

test('inverse circular and hyperbolic calls respect their separate angle conventions', () => {
  const degree = { settings: { angle: 'degree' } };
  close(value('arcsin(1.)', degree).value, 90);
  close(value('sinh(1.)', degree).value, Math.sinh(1));
  close(value('arctanh(0.5)').value, Math.atanh(0.5));
  assert.throws(() => text('arccosh(0.5)'), /real domain/);
});

test('integer powers of a single term isolate both signs', () => {
  assert.equal(text('solve(x^2=4,x)'), 'x=-2 or x=2');
  assert.equal(text('solve(x^2=-4,x)'), 'false');
  assert.equal(text('solve(x^3=-8,x)'), 'x=-2');
  assert.equal(text('solve(x^4=16,x)'), 'x=-2 or x=2');
  assert.equal(text('solve((x+1)^2=9,x)'), 'x=-4 or x=2');
  const squared = text('solve(sin(x)^2=1/4,x)');
  for (const branch of ['x=(-1/6)*pi+2*pi*n1', 'x=(1/6)*pi+2*pi*n1', 'x=(5/6)*pi+2*pi*n1', 'x=(7/6)*pi+2*pi*n1']) {
    assert.ok(squared.includes(branch), squared);
  }
  assert.ok(!squared.includes('(x='), squared);
});

test('solve enumerates roots in derived bounds for an affine trend plus trigonometric terms', () => {
  const solve = source => {
    const result = calculate({ source });
    assert.match(result.notice, /derived bounds/);
    const roots = branch => branch.op === 'or'
      ? [...roots(branch.left), ...roots(branch.right)] : [branch.right.value];
    return roots(result.result);
  };
  const expected = [-3.790988534067962, 0, 3.790988534067962];
  for (const source of ['solve(4sin(x/2)-x=0,x)', 'solve(x=4sin(x/2),x)', 'solve(4sin((x-9)/2)=x-9,x)']) {
    const shift = source.includes('x-9') ? 9 : 0;
    const roots = solve(source);
    assert.equal(roots.length, 3);
    roots.forEach((root, i) => close(root, expected[i] + shift));
  }
  close(value('nSolve(4sin(x/2)-x=0,x)').value, 0);
});

test('solve searches beyond one candidate across nonpolynomial equation families', () => {
  const roots = solution => solution.op === 'or'
    ? [...roots(solution.left), ...roots(solution.right)] : [solution.right.value];
  // exp(x)=4x² has one negative crossing and two positive crossings,
  // as follows by studying the derivative of x-2*ln(abs(x))-ln(4).
  const expected = [-0.407776709404, 0.714805912363, 4.30658472822];
  for (const [source, scale] of [
    ['solve(exp(x)=4*x^2,x)', 1],
    ['solve((exp(x)-4*x^2)^2=0,x)', 1],
    ['solve(exp(x/1000)=4*(x/1000)^2,x)', 1000],
  ]) {
    const found = roots(value(source)).map(x => x / scale);
    assert.equal(found.length, expected.length);
    found.forEach((x, i) => close(x, expected[i]));
  }
  const logarithmic = roots(value('solve(ln(x)=x-2,x)'));
  assert.equal(logarithmic.length, 2);
  assert.ok(logarithmic[0] > 0 && logarithmic[0] < 1 && logarithmic[1] > 1);
  logarithmic.forEach(x => close(Math.log(x), x - 2));
  // x=1 solves the reduced equality but both logarithms are undefined there.
  assert.equal(text('solve(ln(x^2-1)=ln(3*x-3),x)'), 'x=2');
  const rational = roots(value('solve(1/(x-.333)=exp(x),x)'));
  assert.equal(rational.length, 1);
  assert.ok(rational[0] > .333);
  close(1 / (rational[0] - .333), Math.exp(rational[0]));
});

test('solve resolves clustered crossings without reporting a nearby strict minimum as a root', () => {
  const source = level => 'solve(exp(-(x-.333)^2)=' + level + '+1e-6*(x-.333)^2,x)';
  const solution = value(source('.999999999'));
  assert.equal(solution.op, 'or');
  const found = [solution.left.right.value, solution.right.right.value];
  assert.ok(found[0] < .333 && found[1] > .333);
  for (const x of found) {
    const distanceSquared = (x - .333) ** 2;
    assert.ok(Math.abs(Math.expm1(-distanceSquared) - 1e-6 * distanceSquared + 1e-9) < 1e-15);
  }
  const absent = calculate({ source: source('1.000000001') });
  assert.match(absent.notice, /No solution was resolved/);
  assert.equal(absent.result.op, '=');
});

test('exact mode can explicitly request numerical candidates', () => {
  const request = { source: 'solve(exp(x)=4*x^2,x)', settings: { mode: 'exact' } };
  assert.match(calculate(request).notice, /exact solution could not be resolved/);
  const approximate = calculate({ ...request, forceApproximate: true });
  assert.match(approximate.notice, /several scales/);
  assert.equal(approximate.result.op, 'or');
});

test('exact polynomial solving and factoring accept variable-independent logarithmic coefficients', () => {
  const radical = 'sqrt(12/(1+ln(2)))';
  const expected = 'p=-' + radical + ' or p=' + radical;
  assert.equal(text('factor(p^2+p^2*ln(2),p)'), 'p^2*(1+ln(2))');
  for (const equation of ['p^2+p^2*ln(2)=12', '(1+ln(2))*p^2=12',
    'p^2+integral(p^2/x,x,p,2p)=12']) {
    const { result, notice } = calculate({ source: 'solve(' + equation + ',p)' });
    assert.equal(format(result), expected);
    assert.equal(notice, '');
    assert.equal(text('solve(' + equation + ',p)|p>0'), 'p=' + radical);
  }
  assert.equal(text('solve((ln(1/2)-1)*x^2=3,x)'), 'false');
  assert.equal(text('solve(ln(x)*x^2=2,x)').includes('sqrt(2/ln(x))'), false);
  const approximate = text('solve(p^2+p^2*ln(2)=12,p)', { forceApproximate: true });
  assert.equal(approximate, 'p=-2.66221586461 or p=2.66221586461');
  assert.equal(text('solve(ln(a)*x^2=2,x)|a=1'), 'false');
});

test('real solve uses injectivity and preserves the individual logarithm domains', () => {
  assert.equal(text('solve(exp(x)=exp(x^2),x)'), 'x=0 or x=1');
  assert.equal(text('solve((1/2)^x=(1/2)^(x^2),x)'), 'x=0 or x=1');
  assert.equal(text('solve(ln(x+1)+ln(x+2)=0,x)'), 'x=(sqrt(5)-3)/2');
  assert.equal(text('solve(ln(x+1)+ln(x+2)=0,x)|-3<x<-2'), 'false');
  assert.equal(text('solve(ln(x+1)-ln(2*x-1)=0,x)'), 'x=2');
});

test('matching trigonometric waves with phase shifts yield exact interval solutions', () => {
  const equation = 'solve(sin(x+pi/4)=sin(2*x),x)';
  assert.match(text(equation), /n1/);
  assert.equal(text(equation + '|0<=x<2*pi'), 'x=(1/4)*pi or x=(11/12)*pi or x=(19/12)*pi');
  assert.equal(text('solve(sin(x+45)=sin(2*x),x)|0<=x<360', { settings: { angle: 'degree' } }),
    'x=45 or x=165 or x=285');
  assert.equal(text('solve(cos(x+pi)=cos(x),x)|0<=x<2*pi'), 'x=(1/2)*pi or x=(3/2)*pi');
});
