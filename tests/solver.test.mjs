import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculate } from '../src/core/engine.mjs';
import { numericalSolve } from '../src/algebra/numerical-solver.mjs';
import { complexParts, format } from '../src/core/values.mjs';
import { real } from '../src/core/numbers.mjs';

const result = (source, settings) => calculate({ source, settings }).result;
const text = (source, settings) => format(result(source, settings));

test('higher-degree rational roots and multiplicities stay exact', () => {
  assert.equal(text('solve((x-1)*(x+2)*(x-4)=0,x)'), 'x=-2 or x=1 or x=4');
  assert.equal(text('zeros((2*x-1)^2*(3*x+1)*(x-5),x)'), '{-1/3, 1/2, 5}');
  assert.equal(text('factor(x^4-5*x^2+4)'), '(x+2)*(x+1)*(x-1)*(x-2)');
  const factored = text('factor((x-2)^3*(x+1)^2)');
  assert.equal(factored, '(x+1)^2*(x-2)^3');
  assert.equal(text('solve(x^5=-32,x)'), 'x=-2');
  assert.equal(text('solve(x^5=2,x)', { mode: 'exact' }), 'x=2^(1/5)');
});

test('decimal polynomial coefficients produce approximate roots in Auto mode', () => {
  const approximate = result('solve(0.1*x^3=0.8,x)');
  assert.deepEqual(approximate.right, { type: 'approximate', value: 2 });
  const exact = result('solve(0.1*x^3=0.8,x)', { mode: 'exact' });
  assert.equal(exact.right.type, 'exact');
  assert.equal(exact.right.n, '2');
});

test('real root isolation reaches irrational repeated roots without false roots', () => {
  const root = result('solve((x^3-x-1)^2=0,x)').right.value;
  assert.ok(Math.abs(root ** 3 - root - 1) < 1e-13);
  const roots = result('zeros(x^4-5*x^2+5,x)').items.map(item => item.value);
  assert.equal(roots.length, 4);
  for (const x of roots) assert.ok(Math.abs(x ** 4 - 5 * x ** 2 + 5) < 1e-13);
  assert.deepEqual(roots, [...roots].sort((a, b) => a - b));
  assert.equal(text('solve(x^4+x^2+1=0,x)'), 'false');
  assert.equal(text('solve(x^3-x-1=0,x)', { mode: 'exact' }), 'x^3-x-1=0');
});

test('complex root calculation returns all four roots of x⁴+1', () => {
  function split(value) {
    return value.op === 'or' ? [...split(value.left), ...split(value.right)] : [value.right];
  }
  const roots = split(result('cSolve(x^4+1=0,x)'));
  assert.equal(roots.length, 4);
  const signs = new Set();
  for (const root of roots) {
    const re = root.left.value;
    const im = (root.op === '-' ? -1 : 1) * root.right.left.value;
    const squareReal = re ** 2 - im ** 2;
    const squareImaginary = 2 * re * im;
    assert.ok(Math.abs(squareReal ** 2 - squareImaginary ** 2 + 1) < 1e-12);
    assert.ok(Math.abs(2 * squareReal * squareImaginary) < 1e-12);
    signs.add(Math.sign(re) + ',' + Math.sign(im));
  }
  assert.equal(signs.size, 4);
});

test('rational equations reject canceled roots and preserve nested exclusions', () => {
  assert.equal(text('solve(1/x=2,x)'), 'x=1/2');
  assert.equal(text('solve((x^2-1)/(x-1)=2,x)'), 'false');
  assert.equal(text('solve((x^2-4)/(x-2)=0,x)'), 'x=-2');
  assert.equal(text('solve(x^2/x=x,x)'), 'x≠0');
  assert.equal(text('solve((1/x)/(1/x)=1,x)'), 'x≠0');
});

test('rational sign charts preserve open boundaries and denominator exclusions', () => {
  assert.equal(text('solve(3-2x>0,x)'), 'x<3/2');
  assert.equal(text('solve(x^2<4,x)'), 'x>-2 and x<2');
  assert.equal(text('solve(x^2<=0,x)'), 'x=0');
  assert.equal(text('solve(x^2>=0,x)'), 'true');
  assert.equal(text('solve(1/(1-x)>2,x)'), 'x>1/2 and x<1');
  assert.equal(text('solve((x^2-1)/(x-1)>=2,x)'), 'x>1');
  assert.equal(text('solve(1/(x^2+1)>0,x)'), 'true');
});

test('bounded numeric searches honor guesses, repeated roots, domains and poles', () => {
  const fixedPoint = numericalSolve(x => Math.cos(x) - x);
  assert.ok(Math.abs(Math.cos(fixedPoint) - fixedPoint) < 1e-14);
  assert.ok(Math.abs(numericalSolve(x => (x - 2) ** 2) - 2) < 1e-12);
  assert.ok(Math.abs(numericalSolve(Math.sin, { guess: 3 }) - Math.PI) < 1e-13);
  assert.equal(numericalSolve(x => Math.sqrt(x) - 2, { guess: -1 }), 4);
  assert.equal(numericalSolve(x => 1 / (x - 2), { lower: 1, upper: 4 }), null);
  assert.equal(numericalSolve(x => x < 0 ? -1e-100 : 1e100, { lower: -1, upper: 1 }), null);
  assert.equal(numericalSolve(x => x ** 2 - 1, { lower: 2, upper: 8 }), null);
  assert.throws(() => numericalSolve(Math.sin, { lower: 1, upper: 2, guess: 3 }), /bounds/);
});

test('real solving keeps holes and branch domains through simplification', () => {
  for (const [source, expected] of [
    ['solve(ln(x)=ln(x),x)', 'x>0'],
    ['solve(sqrt(x)=sqrt(x),x)', 'x≥0'],
    ['solve(0*ln(x)=0,x)', 'x>0'],
    ['solve((1/x)^0=1,x)', 'x≠0'],
    ['solve(1/(x-1)-1/(x-1)+x=1,x)', 'false'],
    ['solve(sqrt(x)-sqrt(x)+x=-1,x)', 'false'],
    ['solve(sqrt(x+2)=x+2,x)', 'x=-2 or x=-1'],
    ['solve(sqrt(x+2)=abs(x),x)', 'x=-1 or x=2'],
    ['solve(sqrt(x+3)<=x+1,x)', 'x≥1'],
    ['solve(sqrt(x)<-1,x)', 'false'],
    ['solve(sqrt(x)>-1,x)', 'x≥0'],
    ['solve(abs(2x-1)=abs(x+3),x)', 'x=-2/3 or x=4'],
    ['solve(x^(2/3)=4,x)', 'x=-8 or x=8'],
    ['define f(x)=x^2:solve(f(x-1)=0,x)', 'x=1'],
    ['define f(t)=sqrt(t):solve(f(x-1)=f(x-1),x)', 'x≥1'],
  ]) assert.equal(text(source), expected, source);
});

test('sign charts combine inequalities with exact surd endpoints and excluded poles', () => {
  assert.equal(text('solve(x^2<2,x)'), 'x>-sqrt(2) and x<sqrt(2)');
  assert.equal(text('solve(0<x^2<4,x)'), 'x>-2 and x<0 or x>0 and x<2');
  assert.equal(text('solve((x+1)/(x-2)≤0 and x>0,x)'), 'x>0 and x<2');
  assert.equal(text('solve((2x^2-4)/(x^2-2)>0,x)'), 'x<-sqrt(2) or x>-sqrt(2) and x<sqrt(2) or x>sqrt(2)');
  for (const [expression, expected] of [
    ['(x^2-2)*(x-3)>0', x => (x*x - 2)*(x - 3) > 0],
    ['(x^2-2)/(x^2-3)≤0 and x>0', x => (x*x - 2)/(x*x - 3) <= 0 && x > 0],
    ['(x^2-2)/(x-2)≥0', x => x !== 2 && (x*x - 2)/(x - 2) >= 0],
  ]) {
    const solved = text('solve(' + expression + ',x)').replace(/sqrt\((\d+)\)/g, 'sqrt($1.0)');
    for (let i = -80; i <= 80; i++) {
      const x = i / 16;
      assert.equal(result(solved.replaceAll('x', '(' + x + ')')).value, expected(x), expression + ' at ' + x);
    }
  }
});

test('numerical solving uses known branches before sampling and bounded trig enumerates preimages', () => {
  assert.equal(text('nSolve((x-2)^10=0,x=0)'), '2');
  assert.equal(text('nSolve(sqrt(x-1)=0,x)'), '1');
  assert.equal(text('nSolve(exp(x)=0,x=-1000)'), '"no solution found"');
  assert.equal(text('nSolve(x^2=4,x=3,3,5)'), '"no solution found"');
  assert.equal(text('solve(tan(x)=1,x)', { angle: 'gradian' }), 'x=50+200*n1');
  assert.equal(text('solve(cos(x^2)=0,x)|0≤x≤3'), 'x=sqrt((1/2)*pi) or x=sqrt((3/2)*pi) or x=sqrt((5/2)*pi)');
  assert.equal(text('solve(sin(x^2)=0,x)|-2≤x≤2'), 'x=-sqrt(pi) or x=0 or x=sqrt(pi)');
});

test('complex calculation handles Gaussian coefficients, principal values and extreme magnitudes', () => {
  const settings = { complex: 'rectangular' };
  assert.equal(text('cSolve((1+i)*z=3,z)'), 'z=3/2-(3/2)*i');
  assert.equal(text('cZeros(z^2-2i*z-1,z)'), '{i}');
  assert.equal(text('cPolyRoots({1,-i})'), '{i}');
  assert.equal(text('cSolve((z+i)*(z-i)=0,z)'), 'z=-i or z=i');
  assert.equal(text('sqrt(3+4i)', settings), '2+i');
  assert.equal(text('sqrt(-2)^2', settings), '-2');
  assert.equal(text('imag(sqrt(-2))', settings), 'sqrt(2)');
  assert.equal(text('abs(sqrt(-2))', settings), 'sqrt(2)');
  assert.equal(text('real(x+i)', settings), 'x');
  assert.equal(text('imag(pi*i)', settings), 'pi');
  assert.equal(text('imag(z_)', settings), 'imag(z_)');
  assert.equal(text('exp(i*pi)', settings), '-1');
  assert.equal(text('ln(-1)', settings), 'pi*i');
  assert.equal(text('(-8.0)^(2/3)'), '4');
  assert.equal(text('(1e200+1e200*i)/(1e200+1e200*i)', settings), '1');
  const scaled = complexParts(result('1/(1e-200+1e-200*i)', settings));
  assert.ok(Math.abs(real(scaled.re) / 5e199 - 1) < 1e-14);
  assert.ok(Math.abs(real(scaled.im) / -5e199 - 1) < 1e-14);
  const root = complexParts(result('sqrt(1e300+i)', settings));
  assert.ok(Math.abs(real(root.im) / 5e-151 - 1) < 1e-14);
  assert.ok(Math.abs(real(result('abs(1e200+1e200*i)', settings)) / 1e200 - Math.SQRT2) < 1e-14);
});


test('mixed harmonics report every stationary-point family of a defined function', () => {
  const definition = 'define f(x)=sin(x)+cos(x/3):';
  const source = definition + 'solve(d(f(x),x)=0,x)';
  // Independent reference values from cos(x)-sin(x/3)/3 and its six sign changes.
  const bases = [1.41841240384, 5.04999045723, 7.66876408009, 10.8431903646, 14.474768418, 17.0935420409];
  const branches = value => value.op === 'or' ? [...branches(value.left), ...branches(value.right)] : [value];
  for (const angle of ['radian', 'degree']) {
    const scale = angle === 'degree' ? Math.PI / 180 : 1;
    const settings = { angle };
    const solved = calculate({ source, settings });
    assert.equal(solved.notice, '');
    const families = branches(solved.result);
    assert.equal(families.length, bases.length);
    for (const [i, family] of families.entries()) {
      assert.equal(family.left.name, 'x');
      assert.ok(Math.abs(real(family.right.left) * scale - bases[i]) < 1e-9);
      const recurrence = family.right.right;
      assert.equal(recurrence.right.name, 'n1');
      const value = recurrence.left;
      const period = value.type === 'exact' ? real(value) * scale : real(value.left) * Math.PI;
      assert.ok(Math.abs(period - 6 * Math.PI) < 1e-12);
      for (const n of [-3, 0, 4]) {
        const x = real(family.right.left) * scale + n * period;
        assert.ok(Math.abs(Math.cos(x) - Math.sin(x / 3) / 3) < 1e-12);
      }
    }
  }
  const bounded = branches(result(source + '|0≤x<6*pi'));
  assert.equal(bounded.length, bases.length);
  bounded.forEach(({ right }, i) => assert.ok(Math.abs(real(right) - bases[i]) < 1e-9));
  assert.match(calculate({ source, settings: { mode: 'exact' } }).notice, /Use approximate evaluation/);
  assert.equal(branches(calculate({ source, settings: { mode: 'exact' }, forceApproximate: true }).result).length, 6);
  assert.match(text('5→n1:' + source), /6\*pi\*n2/);
});

test('harmonic root isolation handles tangencies, omitted half-turns and open bounds', () => {
  assert.equal(text('solve(cos(2*x)-4*cos(x)+3=0,x)|-pi≤x≤pi'), 'x=0');
  assert.equal(text('solve(cos(2*x)-4*cos(x)+3=0,x)|0<x<pi'), 'false');
  assert.equal(text('solve(cos(2*x)+4*cos(x)+3=0 and 0≤x<2*pi,x)'), 'x=pi');
  assert.equal(text('solve(cos(2*x)+4*cos(x)+3=0 and 0≤x and x<2*pi,x)'), 'x=pi');
  assert.equal(text('solve(cos(2*x)-4*cos(x)+3000000000001/1000000000000=0,x)'), 'false');
  assert.equal(text('solve(sin(x)+sin(-x)=0,x)'), 'true');
  // sin(kx)+sin(x)=2sin((k+1)x/2)cos((k-1)x/2).
  // Compare all roots of several exact polynomials against independently generated families.
  for (let k = 2; k <= 8; k++) {
    const candidates = [
      ...Array.from({ length: k + 1 }, (_, i) => 2 * Math.PI * i / (k + 1)),
      ...Array.from({ length: k - 1 }, (_, i) => Math.PI * (2 * i + 1) / (k - 1)),
    ].sort((a, b) => a - b).filter((x, i, all) => !i || x - all[i - 1] > 1e-12);
    const equation = 'solve(sin(x)+sin(' + k + '*x)=0,x)|0≤x<2*pi';
    const output = result(equation);
    const coordinates = node => node.op === 'or' ? [...coordinates(node.left), ...coordinates(node.right)] : [node.right];
    const actual = coordinates(output).map(node => real(calculate({ source: format(node), forceApproximate: true }).result));
    assert.equal(actual.length, candidates.length, equation);
    actual.forEach((x, i) => assert.ok(Math.abs(x - candidates[i]) < 1e-10, equation + ' root ' + i));
  }
});

test('symbolic inverse and rational crossing respect excluded parameters and poles', () => {
  assert.equal(text('solve(sqrt(2*x-6)=y,x)'), 'y≥0 and x=(y^2+6)/2');
  assert.equal(text('solve(sqrt(2*x-6)=y,x)|y=-3'), 'false');
  assert.equal(text('solve(2^(x+1)-2=y,x)'), 'y+2>0 and x=log(y+2, 2)-1');
  assert.equal(text('solve(2^(x+1)-2=y,x)|y=-2'), 'false');
  assert.equal(text('solve((2*x+1)/(x+2)=y,x)|y=2'), 'false');
  assert.equal(text('solve((k*x+1)/(x+k)=-x,x)|k=1'), 'false');
  assert.equal(text('solve((x-a)^2/(x-a)=0,x)'), 'false');
});


test('indexed solver outputs can be reused in calculator expressions', () => {
  assert.equal(text('linSolve(system(x+y=3,x-y=1),{x,y})→fit:fit[1]+10*fit[2]'), '12');
  assert.equal(text('[1,2;3,4]→mat:{mat[2,1],mat[1,2]}'), '{3, 2}');
  assert.equal(text('[1,2;3,4]→mat:mat[2][1,2]'), '4');
  assert.equal(text('seq(j^2,j,1,3)→vals:vals[1+1]'), '4');
  for (const source of ['{1,2}[0]', '{1,2}[3]', '[1,2;3,4][2,3]']) {
    assert.throws(() => result(source), /outside the collection bounds/);
  }
  assert.throws(() => result('{1,2}[1.5]'), /Expected an integer/);
  assert.throws(() => result('{1,2}[1,2]'), /Use list/);
});

test('stationary solving cancels total trig terms and keeps roots of mixed products', () => {
  const { result, notice } = calculate({
    source: 'define u(p)=sin(p)+1-p*cos(p):solve(d(u(p),p)=0,p)|0<p<5*pi/2',
  });
  assert.equal(format(result), 'p=pi or p=2*pi');
  assert.equal(notice, '');
});


test('rational powers isolate both real branches through shifts and domain restrictions', () => {
  assert.equal(text('solve(x^(2/3)-2=0,x)', { mode: 'exact' }), 'x=-2*sqrt(2) or x=2*sqrt(2)');
  assert.equal(text('solve((x+1)^(2/3)-2=0,x)'), 'x=-2*sqrt(2)-1 or x=2*sqrt(2)-1');
  assert.equal(text('solve(x^(2/3)-2=0,x)|0<x<3'), 'x=2*sqrt(2)');
  assert.equal(text('solve(x^(2/3)=0,x)'), 'x=0');
  assert.equal(text('solve(x^(2/3)+2=0,x)'), 'false');
  assert.equal(text('solve(x^(3/2)+2=0,x)'), 'false');
  assert.equal(text('solve(x^(3/2)-8=0,x)'), 'x=4');
  assert.equal(text('solve(x^(3/5)+8=0,x)'), 'x=-32');
  assert.equal(text('solve(x^(-2/3)-1/4=0,x)'), 'x=-8 or x=8');
  assert.equal(text('solve(x^(-1/3)=0,x)'), 'false');
  assert.equal(text('solve(x^(2/3)-a=0,x)|a=-1'), 'false');
  assert.equal(text('solve(x^(2/3)-a=0,x)|a=4'), 'x=-8 or x=8');
  assert.equal(text('solve(x^(2/3)-2<=0,x)'), 'x≥-2*sqrt(2) and x≤2*sqrt(2)');
  assert.equal(text('solve(2-x^(2/3)<0,x)'), 'x<-2*sqrt(2) or x>2*sqrt(2)');
  assert.equal(text('solve(x^(3/2)>-2,x)'), 'x≥0');
  assert.equal(text('solve(x^(3/5)<-8,x)'), 'x<-32');
  for (let k = 2; k <= 8; k++) {
    const target = k*k;
    const cube = k*k*k;
    assert.equal(text('solve((x+1)^(2/3)-'+target+'=0,x)'), 'x='+(-cube-1)+' or x='+(cube-1));
  }
});

test('Newton updates simplify exact powers and retain the singularity at zero', () => {
  const definitions = 'define f(x)=x^(2/3)-2:define df(x)=d(f(x),x):define n(x)=x-f(x)/df(x):';
  const first = calculate({ source: definitions + 'n(2)' });
  assert.equal(format(first.result), '3*2^(1/3)-1');
  const second = calculate({ source: 'n(ans)', variables: first.variables, ans: first.result }).result;
  const nested = result(definitions + 'n(n(2))');
  const expected = 3*Math.cbrt(3*Math.cbrt(2)-1)-(3/2)*Math.cbrt(2)+1/2;
  for (const value of [second, nested]) {
    assert.equal(format(value), '(-3/2)*2^(1/3)+3*(3*2^(1/3)-1)^(1/3)+1/2');
    const converted = calculate({ source: 'ans', ans: value, forceApproximate: true }).result;
    assert.ok(Math.abs(real(converted)-expected) < 1e-13);
  }
  assert.equal(text(definitions + 'n(0)'), 'undef');
  assert.equal(text('x^(2/3)/x^(-1/3)'), 'x^(2/3)/x^(-1/3)');
  assert.equal(text('(-2)^(2/3)/(-2)^(-1/3)'), '-2');
});

test('inverse trig returns the same exact boundaries for reciprocal and rationalized radicals', () => {
  const exactBounds = 'x=(-3/4)*pi or x=(-1/4)*pi or x=(5/4)*pi';
  assert.equal(text('solve(sin(x)=-1/sqrt(2),x)|-pi<=x<5'), exactBounds);
  assert.equal(text('solve(sin(x)=-sqrt(2)/2,x)|-pi<=x<5'), exactBounds);
  assert.equal(text('solve(tan(x)=1/sqrt(3),x)|0<=x<pi'), 'x=(1/6)*pi');
  assert.equal(text('solve(cos(x)=1/sqrt(2),x)|0<=x<2*pi'), 'x=(1/4)*pi or x=(7/4)*pi');
});
