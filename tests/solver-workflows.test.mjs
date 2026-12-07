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

test('nSolve handles transcendental equations, guesses, both bound signatures and postfix constraints', () => {
  close(value('nSolve(cos(x)=x,x=1,0,2)').value, 0.7390851332151607);
  close(value('nSolve(2^x=9,x,0)').value, Math.log2(9));
  close(value('nSolve(x^2=4,x) | 1<=x<=10').value, 2);
  close(value('nSolve(x^3=2,x,-∞,3)').value, Math.cbrt(2));
  close(value('solve(cos(x)=x,x=1)').right.value, 0.7390851332151607);
  const automatic = calculate({ source: 'solve(cos(x)=x,x)' });
  close(automatic.result.right.value, 0.7390851332151607);
  assert.match(automatic.notice, /one candidate/);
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
