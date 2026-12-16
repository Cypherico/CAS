import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate } from '../src/core/engine.mjs';
import { decodeDocument, encodeDocument, newDocument } from '../src/core/documents.mjs';
import { calculatorDisplay, calculatorSpelling, correctCommandSpelling, editText, expressionTokens } from '../src/ui/editor.mjs';
import { contextualTemplate, editMathText, structuralDeletion, templateContext, templateRegions } from '../src/ui/templates.mjs';
import { analyzeGraph, evaluateGraph, graphDisplay, graphFunction, graphInput, graphMeasurement, graphNumber, graphParameters, graphScope, graphSnap, sampleGraph, validSlider, validWindow, zoomWindow } from '../src/graphs/graph.mjs';
import { createSession, pageOf, problemOf, reduce } from '../src/core/session.mjs';
import { format } from '../src/core/values.mjs';
import { real } from '../src/core/numbers.mjs';

const result = (source, options = {}) => calculate({ source, ...options }).result;
const show = (source, options) => format(result(source, options));
function near(actual, expected, epsilon = 1e-10) {
  assert.ok(Math.abs(actual - expected) <= epsilon, `Expected ${actual} to be within ${epsilon} of ${expected}`);
}

test('Methods probability signatures include inclusive integer bounds, lists and accurate normal tails', () => {
  assert.equal(show('10!'), '3628800');
  assert.equal(show('nCr(10,3)'), '120');
  assert.equal(show('nPr(10,3)'), '720');
  near(real(result('binomPdf(5,1/3,3)')), 40 / 243);
  near(real(result('binomCdf(5,1/3,2,5)')), 131 / 243);
  near(real(result('binomCdf(10,0.5,3)')), 0.171875);
  assert.equal(show('binomPdf(3,1)'), '{0, 0, 0, 1}');
  assert.equal(show('binomCdf(3,0)'), '{1, 1, 1, 1}');
  assert.equal(show('invBinom(0.77,30,1/6)'), '6');
  assert.equal(show('invBinomN(0.01,0.7,49)'), '86');
  assert.equal(show('invBinomN(0.01,0.7,49,1)'), '[85, 0.0104507566907; 86, 0.00709005432826]');
  assert.equal(show('invBinom(0.77,30,1/6,1)'), '[5, 0.61644701469; 6, 0.7765371239]');
  assert.equal(show('randBin(4,1,3)'), '{4, 4, 4}');
  assert.equal(show('randInt(6,6,3)'), '{6, 6, 6}');
  assert.ok(result('rand(3)').items.every(value => real(value) >= 0 && real(value) < 1));
  assert.equal(result('randNorm(10,2,3)').items.length, 3);
  assert.equal(show('binomPdf(1,0.2,{0,1})'), '{0.8, 0.2}');
  assert.equal(show('binomCdf(10,0.5,2.4,3.9)'), '0.1171875');
  near(real(result('normPdf(40,40,2)')), 0.19947114020071635);
  near(real(result('normCdf(-∞,1.96)')), 0.9750021048517795);
  near(real(result('normCdf(8,9)')) / 6.21983198586583e-16, 1, 1e-12);
  near(real(result('invNorm(0.975,50,12)')), 73.51956781448065);
  assert.equal(show('normCdf({-∞,0},{0,∞})'), '{0.5, 0.5}');
  assert.throws(() => result('binomCdf(7,1.2,4)'), /probability/);
  assert.throws(() => result('invNorm(1)'), /exclusive/);
  assert.throws(() => result('normPdf(x)'), /numeric/);
  assert.throws(() => result('normCdf(0,1,0,-1)'), /deviation/);
});

test('Methods calculus uses symbolic and numeric paths and supports constraints', () => {
  assert.equal(show('d(x^3,x)'), '3*x^2');
  assert.equal(show('d(ln(abs(x)),x)'), '1/x');
  assert.equal(show('d(x^3,x)|x=2'), '12');
  assert.equal(show('d(x^3,x,2)'), '6*x');
  near(real(result('nDerivative(sin(x),x=pi/3)')), 0.5);
  assert.throws(() => result('nDerivative(x^2,x)'), /evaluation point/);
  assert.equal(show('derivative(sin(x),x)'), 'cos(x)');
  assert.equal(show('∫(x^2,x,0,2)'), '8/3');
  assert.equal(show('d[x](x^3)'), '3*x^2');
  assert.equal(show('d[x,2](x^3)'), '6*x');
  assert.equal(show('root[3](27)'), '3');
  assert.equal(show('log[2](8)'), '3');
  assert.equal(show('∫[0,2](x^2,x)'), '8/3');
  assert.equal(show('∫[□,□](x^2,x)'), 'x^3/3');
  assert.equal(show('∫(x^2,x,c)'), 'x^3/3+c');
  assert.throws(() => result('∫[0,□](x^2,x)'), /both integral bounds/);
  assert.equal(show('∫(x^2,x)|x=3'), '9');
  assert.equal(show('∫(sin(x),x,0,pi)'), '2');
  near(real(result('∫(e^(-x^2),x,0,1)')), 0.7468241328124271);
  assert.throws(() => result('∫(1/x,x,-2,1)'), /Integral|singular/);
  assert.equal(show('tangentLine(x^2,x=2)|x=3'), '8');
  assert.equal(show('limit((x^2-1)/(x-1),x,1)'), '2');
});

test('exponential-trigonometric antiderivatives preserve exact forms and respect angle modes', () => {
  assert.equal(show('integral(20*e^(-t)*sin(4*t),t)'),
    '(20/17)*e^(-t)*(-sin(4*t)-4*cos(4*t))');
  assert.equal(show('integral(20*e^(-t)*sin(4*t),t,0,pi/4)'),
    '(20/17)*e^((-1/4)*pi)*4+80/17');

  for (const [angle, scale] of [['radian', 1], ['degree', Math.PI / 180], ['gradian', Math.PI / 200]]) {
    for (const trig of ['sin', 'cos']) {
      for (const base of ['e', '3']) {
        const source = 'integral(2*' + trig + '(3*t-1)*' + base + '^(2*t+1),t,-1/4,3/4)';
        const settings = { angle };
        assert.equal(result(source, { settings }).type, 'operation');
        const samples = 2048;
        let weighted = 0;
        for (let i = 0; i <= samples; i++) {
          const t = -.25 + i / samples;
          const weight = i === 0 || i === samples ? 1 : i % 2 === 0 ? 2 : 4;
          const multiplier = base === 'e' ? Math.exp(2*t + 1) : 3**(2*t + 1);
          weighted += weight * 2 * Math[trig]((3*t - 1) * scale) * multiplier;
        }
        near(real(result(source, { settings, forceApproximate: true })), weighted / (3 * samples), 1e-9);
      }
    }
  }
});

test('affine square-root substitutions integrate trigonometric densities exactly', () => {
  const mean = 'integral(v*sin(sqrt((v-30)/3))/(6*pi),v,30,3*pi^2+30)';
  const exactMean = result(mean);
  assert.equal(exactMean.type, 'operation');
  assert.doesNotMatch(JSON.stringify(exactMean), /"type":"approximate"|"name":"integral"/);
  near(real(result(mean, { forceApproximate: true })), 3 * Math.PI**2 + 12, 1e-9);

  const degrees = Math.PI / 180;
  const cases = [
    ['integral(cos(sqrt(3-x)),x,3-pi^2,3)', 'radian', -4],
    ['integral((x+1)*sin(sqrt(x-3)),x,3,3+pi^2)', 'radian', 2*Math.PI**3 - 4*Math.PI],
    ['integral(sqrt(2)*cos(sqrt(x+2)),x,-2,34)', 'degree',
      2*Math.sqrt(2)*(6*Math.sin(6*degrees)/degrees + (Math.cos(6*degrees)-1)/degrees**2)],
  ];
  for (const [source, angle, expected] of cases) {
    const settings = { angle };
    assert.equal(result(source, { settings }).type, 'operation');
    near(real(result(source, { settings, forceApproximate: true })), expected, 1e-9);
  }
  assert.throws(() => result('integral(sin(sqrt(x-3)),x,2,4)'), /undefined|singular/);
});

test('completed squares, piecewise expressions, and exact angle workflows', () => {
  assert.equal(show('expand(completeSquare(x^2+6x+1,x),x)'), 'x^2+6*x+1');
  assert.equal(show('solve(completeSquare(x^2-4x+3=0,x),x)'), 'x=1 or x=3');
  assert.equal(show('root(-27,3)'), '-3');
  assert.equal(show('log(8,2)'), '3');
  assert.equal(show('log(1/8,4)'), '-3/2');
  assert.equal(show('ln(e^3)'), '3');
  assert.equal(show('solve(y=2x+1,x)'), 'x=(y-1)/2');
  assert.equal(show('piecewise(sqrt(x),0≤x≤2,-x)|x=-1'), '1');
  assert.equal(show('mean({2,4,6})'), '4');
  assert.equal(show('seq(k^2,k,1,4)'), '{1, 4, 9, 16}');
  assert.equal(show('7→k:seq(k,k,3,1,-1):k'), '7');
  near(real(result('zInterval_1Prop 83,100:stat.clower')), 0.7563773241725462);
  near(real(result('zInterval_1Prop 83,100:stat.cupper')), 0.9036226758274537);
  assert.equal(show('sin(pi/6)', { settings: { angle: 'radian' } }), '1/2');
  assert.equal(show('sin(30)', { settings: { angle: 'degree' } }), '1/2');
  const radians = { settings: { angle: 'radian' }, forceApproximate: true };
  near(real(result('sin(30)', radians)), -0.9880316240928618);
});

test('system templates handle distinct unknowns, decimal coefficients and simple nonlinear substitution', () => {
  assert.equal(show('solve(system(u+v+w=6,u-v=0,w=2),{u,v,w})'), 'u=2 and v=2 and w=2');
  assert.equal(show('linSolve(system(0.5x+y=3,x-y=0),{x,y})'), '{2, 2}');
  assert.equal(show('solve(system(y=x^2,y=x+2),{x,y})'), 'x=-1 and y=1 or x=2 and y=4');
  assert.throws(() => result('linSolve(system(x+y=3,x+y=3),{x,y})'), /no unique/);
});

test('left and right deletion use the active caret and preserve surrounding brackets', () => {
  const state = reduce(createSession(), { type: 'input', input: '[(x)]', start: 3, end: 3 });
  assert.equal(reduce(state, { type: 'delete', forward: true }).input, '[(x]');
  assert.equal(reduce(state, { type: 'delete' }).input, '[()]');
  const atEnd = reduce(state, { type: 'selection', start: 5, end: 5 });
  assert.equal(reduce(atEnd, { type: 'delete' }).input, '[(x)');
  assert.deepEqual(structuralDeletion('1+(2+(3))+4', 2, 2, true), { input: '1++4', start: 2, end: 2 });
  assert.deepEqual(structuralDeletion('[(x)]', 2, 2, false), { input: '[]', start: 1, end: 1 });
  assert.deepEqual(structuralDeletion('[(x)]', 1, 2, false), { input: '[]', start: 1, end: 1 });
  assert.deepEqual(structuralDeletion('[(x)]', 4, 4, false), { input: '[(x]', start: 3, end: 3 });
  assert.deepEqual(structuralDeletion('[(x)]', 3, 3, true), { input: '[(x]', start: 3, end: 3 });
  assert.equal(structuralDeletion('"a(b)"', 2, 2, true), null);
});

test('Methods command audit adds domains, numerical calculus and sequence notation', () => {
  assert.equal(show('domain(sqrt(x-2),x)'), 'x≥2');
  assert.equal(show('domain(1/(x+2),x)'), 'x≠-2');
  assert.equal(show('domain(2x+1,x)'), 'true');
  assert.equal(show('domain(0/x,x)'), 'x≠0');
  assert.equal(show('fMin(x^2,x)|1≤x≤2'), 'x=1');
  near(real(result('nInt(x^2,x,0,2)')), 8 / 3);
  near(real(result('nInt(piecewise(x,0≤x≤1,2-x,1<x≤2,0),x,0,2)')), 1);
  assert.equal(show('sum({0,1,2}*{1/4,1/2,1/4})'), '1');
  assert.equal(show('sum(({0,1,2}-1)^2*{1/4,1/2,1/4})'), '1/2');
  assert.equal(show('fMin((x-3)^2,x,-5,5)'), 'x=3');
  assert.equal(show('fMax(x^2,x,-1,2)'), 'x=2');
  assert.equal(show('fMax(x^2,x)'), 'false');
  near(real(result('nfMin((x-3)^2,x,-5,5)')), 3, 1e-7);
  near(real(result('nfMax(-(x-3)^2,x,-5,5)')), 3, 1e-7);
  assert.equal(show('∑[k,1,4](k^2)'), '30');
  assert.equal(show('∏[k,1,4](k)'), '24');
  near(real(result('exp(2.)')), Math.exp(2));
  assert.equal(show('normalLine(x^2,x=0)'), 'x=0');
  assert.equal(show('2⁻³+3⁴'), '649/8');
  assert.equal(show('2¹⁰'), '1024');
});

test('bounded trigonometric solves enumerate exact roots and respect open endpoints', () => {
  assert.equal(show('solve(sin(x)=1/2,x)|0≤x≤2pi'), 'x=(1/6)*pi or x=(5/6)*pi');
  assert.equal(show('solve(sin(x)=0,x)|0<x<2pi'), 'x=pi');
  assert.equal(show('solve(cos(2x)=1,x)|-180≤x≤180', { settings: { angle: 'degree' } }), 'x=-180 or x=0 or x=180');
  assert.equal(show('solve(x^2-1=0,x)|0<x<2'), 'x=1');
});

test('Methods function definitions evaluate with local parameters and survive document reload', () => {
  let session = createSession();
  const source = '3→a:Define f(x)=a*x^2:g(t):=f(t)+1';
  const pending = { id: 1, source, forceApproximate: false };
  const computed = calculate({ source });
  session = reduce(session, { type: 'start', pending });
  session = reduce(session, { type: 'resolve', response: { id: 1, ...computed } });
  session = createSession(decodeDocument(encodeDocument(session.document)));
  const { variables } = problemOf(session);
  assert.equal(show('g(2)', { variables }), '13');
  assert.equal(show('d(g(x),x)', { variables }), '6*x');
  const without = calculate({ source: 'DelVar a,f', variables }).variables;
  assert.equal(Object.hasOwn(without, 'a'), false);
  assert.throws(() => result('f(2)', { variables: without }), /Unknown command/);
  assert.throws(() => result('Define loopf(x)=loopf(x):loopf(1)'), /operation limit/);
});

test('graph analysis finds roots, crossings, extrema and rejects poles', () => {
  const build = source => graphFunction(source, {}, { angle: 'radian' });
  const f = build('x^2-4'), g = build('x-2');
  near(analyzeGraph('zero', f, null, 1, 3).x, 2);
  near(analyzeGraph('intersection', f, g, 1, 3).x, 2);
  const parabola = build('x^2'), line = build('-3x');
  assert.deepEqual(analyzeGraph('intersection', parabola, line, -0.79, 0.56), { x: 0, y: 0 });
  assert.deepEqual(analyzeGraph('intersection', line, parabola, -0.71, 0.42), { x: 0, y: 0 });
  assert.deepEqual(analyzeGraph('intersection', parabola, line, -4, -2), { x: -3, y: 9 });
  assert.deepEqual(analyzeGraph('zero', parabola, null, -0.79, 0.56), { x: 0, y: 0 });
  assert.deepEqual(analyzeGraph('intersection', build('x^4'), () => 0, -1.2, 0.8), { x: 0, y: 0 });
  assert.throws(() => analyzeGraph('intersection', parabola, () => -1e-20, -0.79, 0.56), /No intersection/);
  const small = analyzeGraph('intersection', build('x'), build('1e-20'), -0.79, 0.56);
  near(small.x, 1e-20, 1e-32);
  near(small.y, 1e-20, 1e-32);
  near(analyzeGraph('minimum', f, null, -1, 1).x, 0, 1e-7);
  near(analyzeGraph('maximum', build('-(x-2)^2+3'), null, 0, 4).y, 3);
  assert.deepEqual(analyzeGraph('maximum', build('4-x^2'), null, -1.99, 2.01), { x: 0, y: 4 });
  near(analyzeGraph('zero', build('(x-0.3)^2'), null, -1, 1).x, 0.3, 1e-6);
  assert.throws(() => analyzeGraph('intersection', f, f, 0, 1), /coincide/);
  assert.throws(() => analyzeGraph('zero', build('1/(x-0.2)'), null, 0, 1), /No zero/);
  assert.throws(() => analyzeGraph('zero', x => x < 0 ? x : 1, null, -0.7, 0.4), /No zero/);
  assert.throws(() => analyzeGraph('intersection', x => x < 0 ? x : 1, () => 0, -0.7, 0.4), /No intersection/);
  assert.throws(() => analyzeGraph('maximum', build('x'), null, 0, 1), /No maximum/);
  near(analyzeGraph('maximum', x => -((x - 0.999) ** 2), null, 0, 1).x, 0.999);
  near(analyzeGraph('minimum', x => (x - 0.001) ** 2, null, 0, 1).x, 0.001);
  assert.ok(Number.isNaN(evaluateGraph(build('sqrt(x)'), -1)));
  assert.ok(Number.isNaN(evaluateGraph(build('x^2|0≤x≤2'), 3)));
  near(evaluateGraph(build('x^2|0≤x≤2'), 1.5), 2.25);
  near(graphMeasurement('slope', f, null, 2), 4, 1e-8);
  assert.equal(graphMeasurement('slope', () => 1e308, null, 0), 0);
  near(graphMeasurement('integral', () => 1e308, null, 0, 0.1) / 1e307, 1);
  assert.throws(() => graphMeasurement('slope', Math.abs, null, 0), /No finite derivative/);
  assert.throws(() => graphMeasurement('area', f, null, 0, 1), /Select two functions/);
  near(graphNumber('pi/2', {}, {}), Math.PI / 2);
  assert.throws(() => graphNumber('x^2', {}, {}), /finite real/);
  near(graphMeasurement('integral', build('x^2'), null, 0, 2), 8 / 3);
  near(graphMeasurement('area', build('x'), build('x^2'), 0, 1), 1 / 6);
  assert.throws(() => graphMeasurement('slope', build('abs(x)'), null, 0), /No finite derivative/);
  const linked = graphScope(['x^2', 'f1(x)+1'], {});
  near(graphFunction('f2(x)', linked, {})(3), 10);
});

test('graph labels stay decimal while input coordinates keep their full precision', () => {
  assert.equal(graphDisplay(-3e-57), '0');
  assert.equal(graphDisplay(1.23456, 3), '1.235');
  assert.equal(graphDisplay(1.6, 0), '2');
  assert.equal(graphDisplay(1.08e-9, 13), '0.00000000108');
  assert.equal(graphDisplay(1e24), '1000000000000000000000000');
  assert.equal(graphDisplay(NaN), 'undef');
  for (const value of [-1e-30, 1e30, Number.MIN_VALUE, 0.12345678901234568]) {
    const input = graphInput(value);
    assert.doesNotMatch(input, /e/i);
    assert.equal(Number(input), value);
  }
  const doc = newDocument();
  assert.equal(doc.settings.graphDecimals, 3);
  doc.settings.graphDecimals = 0;
  assert.equal(decodeDocument(encodeDocument(doc)).settings.graphDecimals, 0);
  doc.settings.graphDecimals = 16;
  assert.throws(() => decodeDocument(encodeDocument(doc)), /Invalid/);
});

test('graph intersections preserve exact axes, nearby roots and undefined points', () => {
  const build = source => graphFunction(source, {}, {});
  const line = build('3x-6x'), parabola = build('x^2');
  for (const [a, b] of [[-0.8, 0.4], [-0.11, 0.73], [-1.7, 1.2], [0, 0.4]]) {
    assert.deepEqual(analyzeGraph('intersection', line, parabola, a, b), { x: 0, y: 0 });
    assert.deepEqual(analyzeGraph('intersection', parabola, line, a, b), { x: 0, y: 0 });
  }
  assert.deepEqual(analyzeGraph('intersection', line, parabola, -3.6, -2.5), { x: -3, y: 9 });
  assert.deepEqual(analyzeGraph('intersection', parabola, build('-x^2'), -0.8, 0.4), { x: 0, y: 0 });
  for (const center of [-0.3, 0.7, 19, 100000]) {
    assert.deepEqual(analyzeGraph('zero', x => (x - center) ** 4, null, center - 1e-8, center + 9e-6),
      { x: center, y: 0 });
  }
  assert.deepEqual(analyzeGraph('intersection', build('x+1e-80'), build('1e-80'), -0.8, 0.4), { x: 0, y: 1e-80 });
  assert.deepEqual(analyzeGraph('zero', build('x-1e-80'), null, -0.83, 0.5), { x: 1e-80, y: 0 });
  assert.throws(() => analyzeGraph('zero', build('x^2+1e-20'), null, -0.83, 0.5), /No zero/);
  for (const expression of ['1/x', 'x^2/x', '(x-0.3)^2/(x-0.3)']) {
    assert.throws(() => analyzeGraph('zero', build(expression), null, -0.83, 0.5), /No zero/, expression);
  }
  assert.throws(() => analyzeGraph('intersection', build('1+x^2/x'), build('1'), -0.8, 0.4), /No intersection/);
  assert.throws(() => analyzeGraph('intersection', build('1/x'), build('1/x'), -1, 1), /coincide/);
  assert.deepEqual(analyzeGraph('zero', build('x*(x-1)/x'), null, -0.6, 1.1), { x: 1, y: 0 });
});

test('graph measurements handle turning points near bounds and area across crossings', () => {
  const build = source => graphFunction(source, {}, {});
  assert.deepEqual(analyzeGraph('minimum', build('(x-0.0002)^2'), null, 0, 2), { x: 0.0002, y: 0 });
  assert.deepEqual(analyzeGraph('minimum', build('(x-1e-8)^2'), null, -0.83, 0.5), { x: 1e-8, y: 0 });
  assert.deepEqual(analyzeGraph('minimum', build('x^2+1e-20'), null, -0.83, 0.5), { x: 0, y: 1e-20 });
  assert.throws(() => analyzeGraph('maximum', build('x^2'), null, 0, 2), /No maximum/);
  assert.throws(() => analyzeGraph('maximum', build('piecewise(1,x<0,2)'), null, -2, 2), /No maximum/);
  assert.equal(graphMeasurement('slope', build('x^3'), null, 0), 0);
  const primitive = x => x ** 3 / 3 - x ** 2 / 2;
  const area = primitive(2.2) - primitive(-1.1) + 1 / 3;
  near(graphMeasurement('area', build('x^2'), build('x'), -1.1, 2.2), area);
  near(graphMeasurement('area', build('x'), build('x^2'), -1.1, 2.2), area);
  assert.throws(() => graphMeasurement('area', build('1/x'), build('0'), -0.83, 0.5), /converge|singular/);
});

test('graph zoom keeps the pointer anchored, and pinch changes only the x scale', () => {
  const original = { xMin: -10, xMax: 10, yMin: -6, yMax: 6 };
  const zoomed = zoomWindow(original, 0.25, 0.25, 0.5);
  assert.deepEqual(zoomed, { xMin: -7.5, xMax: 2.5, yMin: -1.5, yMax: 4.5 });
  const pinched = zoomWindow(original, 0.25, 0.25, 0.5, true);
  assert.deepEqual(pinched, { ...original, xMin: -7.5, xMax: 2.5 });
  assert.equal(validSlider({ name: 'a', minimum: -5, maximum: 5, step: 1, value: 0 }), true);
  assert.equal(validSlider({ name: 'x', minimum: -5, maximum: 5, step: 1, value: 0 }), false);
});

test('graph parameters resolve short coefficient notation and respect existing definitions', () => {
  const options = { settings: {} };
  const a = result('2', options), ax = result('4', options);
  assert.deepEqual(graphParameters('ax+bx+c', {}, {}), ['a', 'b', 'c']);
  assert.deepEqual(graphParameters('ax+bx+c', { a }, {}), ['b', 'c']);
  assert.deepEqual(graphParameters('ax', { ax }, {}), []);
  assert.deepEqual(graphParameters('piecewise(x,x<a,0)', {}, {}), ['a']);
  assert.deepEqual(graphParameters('a(x-h)^2+b', {}, {}), ['a', 'h', 'b']);
  assert.deepEqual(graphParameters('floor(ax)', {}, {}), ['a']);
  assert.deepEqual(graphParameters('normPdf(x,a,b)', {}, {}), ['a', 'b']);
  assert.throws(() => graphParameters('∑[k,1,3](k)+x', {}, {}), /unavailable/);
  assert.deepEqual(graphParameters('e*x+π', {}, {}), []);
  assert.equal(graphFunction('ax^2', { a }, {})(3), 18);
  assert.equal(graphFunction('ax', { ax }, {})(3), 4);
  assert.equal(graphFunction('a(x-1)^2', { a }, {})(3), 8);
  const defined = calculate({ source: 'Define h(x)=x^2' }).variables;
  assert.equal(graphFunction('h(x)', defined, {})(3), 9);
  const scope = graphScope(['ax^2', 'f1(x)+b'], { a });
  assert.deepEqual(graphParameters('f1(x)+b', scope, {}), ['b']);
  assert.equal(graphFunction('f2(x)', { ...scope, b: ax }, {})(3), 22);
});

test('calculator notation supports multiplication dots and typed radicals', () => {
  assert.equal(calculatorDisplay('x*4+2×x+"a*b×c"'), 'x·4+2·x+"a*b×c"');
  assert.equal(show('2·(3×4)'), '24');
  assert.equal(show('2.·{3,4}'), '{6, 8}');
  assert.equal(show('√9+√(16)'), '7');
  assert.equal(show('2√9'), '6');
  assert.equal(show('root[3](-27)'), '-3');
  assert.equal(show('√(root[3](64))'), '2');
  assert.equal(templateRegions('√(4)')[0].kind, 'sqrt');
  assert.equal(graphFunction('√(x)*2', {}, {})(9), 6);
});

test('plot snapping identifies intersections and restricted-domain endpoints at screen scale', () => {
  const window = { xMin: -10, xMax: 10, yMin: -6, yMax: 6 };
  const makeCurve = source => {
    const fn = graphFunction(source, {}, {});
    return { fn, samples: sampleGraph(fn, -10, 10, 480) };
  };
  const intersection = graphSnap([makeCurve('x^2-4'), makeCurve('x-2')], { x: 2.02, y: 0.1 }, window, 0.02, 0.025);
  assert.equal(intersection.title, 'Intersection');
  near(intersection.x, 2, 1e-7);
  assert.deepEqual(graphSnap([makeCurve('x^2'), makeCurve('-x^2')], { x: 0.025, y: 0 }, window, 0.02, 0.025),
    { title: 'Intersection', x: 0, y: 0 });
  const endpoint = graphSnap([makeCurve('x|0≤x≤2')], { x: 2.03, y: 2.01 }, window, 0.02, 0.025);
  assert.equal(endpoint.title, 'Endpoint');
  near(endpoint.x, 2, 1e-6);
});

test('graph definitions and bounded windows round-trip in the original document version', () => {
  let session = reduce(createSession(), { type: 'addPage', graph: true });
  const graph = { expressions: ['x^2', 'x+1'], window: { xMin: -2, xMax: 2, yMin: -3, yMax: 5 } };
  session = reduce(session, { type: 'graph', graph });
  assert.deepEqual(pageOf(session).graph, graph);
  assert.deepEqual(decodeDocument(encodeDocument(session.document)).problems[0].pages[1].graph, graph);
  assert.equal(validWindow({ ...graph.window, xMin: 3 }), false);
});

test('editor pairs each bracket, skips existing closers and recognises only whole commands', () => {
  for (const [open, close] of [['(', ')'], ['[', ']'], ['{', '}']]) {
    assert.deepEqual(editText('', 0, 0, open), { text: open + close, offset: 1 });
    assert.deepEqual(editText(open + close, 1, 1, close), { skip: true });
  }
  assert.deepEqual(editText('x+2', 0, 3, '('), { text: '(x+2)', offset: 4 });
  assert.deepEqual(editText('x+2', 3, 3, ')'), { text: '(x+2)', offset: 5, start: 0 });
  assert.deepEqual(editText('2*(1+x', 6, 6, ')'), { text: ')', offset: 1 });
  assert.deepEqual(editText('2*(1+x),a+b', 11, 11, ')'), { text: '(a+b)', offset: 5, start: 8 });
  assert.deepEqual(editText('"hello"', 6, 6, ')'), { text: ')', offset: 1 });
  const source = 'solve(x^2-5x+6=0,x)+nSolve(a=0,a)+binomCdf(10,0.5,1)+y1+solve2+"solve"';
  const tokens = expressionTokens(source, 6);
  assert.deepEqual(tokens.filter(token => token.command).map(token => token.text), ['solve', 'nSolve', 'binomCdf']);
  assert.deepEqual(tokens.filter(token => token.matched).map(token => token.text), ['(', ')']);
  assert.equal(tokens.find(token => token.active).text, 'solve');
});

test('calculator spelling corrects complete command tokens in the editor and submitted source', () => {
  const source = 'solve(x=1,x)+ncr(10,3)+BINOMCDF(10,0.5,3)+ncrCount+"ncr"';
  assert.equal(calculatorSpelling(source), 'solve(x=1,x)+nCr(10,3)+binomCdf(10,0.5,3)+ncrCount+"ncr"');
  assert.deepEqual(expressionTokens(source, 0).filter(part => part.command).map(part => part.display), ['solve', 'nCr', 'binomCdf']);
  assert.equal(calculatorDisplay('Define f(x)=x'), 'define f(x)=x');
});

test('d works as a variable without overriding derivative calls', () => {
  assert.equal(show('4→d:d+1'), '5');
  assert.equal(show('4→d:d[d](d^2)'), '8');
  assert.equal(show('4→d:d(x^2,x)+d'), '2*x+4');
  assert.equal(show('4→d:solve(2d+1=9,d)'), 'd=4');
  assert.equal(show('define f(d)=d^2:f(3)'), '9');
  assert.equal(show('4→d:DelVar d:d'), 'd');
  assert.equal(show('solve(system(d+x=5,d-x=1),{d,x})'), 'd=3 and x=2');
  assert.deepEqual(expressionTokens('d + d(x^2,x)', -1, { d: true }).filter(token => token.text === 'd')
    .map(({ command, bound }) => [command, bound]), [[false, true], [true, false]]);
});

test('command spelling offers unique corrections and preserves mathematical names', () => {
  assert.equal(correctCommandSpelling('sovle(x=2,x)+nrc(10,3)+normdcf(0,1)'), 'solve(x=2,x)+nCr(10,3)+normCdf(0,1)');
  assert.equal(correctCommandSpelling('defnie sovle(x)=sqtr(x):sovle(2)'), 'define sovle(x)=sqrt(x):sovle(2)');
  assert.equal(correctCommandSpelling('sovle(x):=x:sovle(2)'), null);
  assert.equal(correctCommandSpelling('sovle(2)', { sovle: { type: 'function' } }), null);
  assert.equal(correctCommandSpelling('"sovle(x)" + sovle + a(x) + ncr(10,3)'), null);
  assert.equal(correctCommandSpelling('nsolve(x=2,x)+bnmdxyz(2)'), null);
  assert.equal(correctCommandSpelling('nm(1)+nrr(10,3)'), null);
  assert.equal(correctCommandSpelling('solve((-2<=x and x<3) and (-1<x and x<=5),x)'), null);
});

test('integral deletion preserves the template and exposes the empty differential slot', () => {
  for (const [source, edge, expected, placeholder] of [
    ['∫(x,x)', 6, '∫(x,□)', 4],
    ['∫[0,1](x,x)', 11, '∫[0,1](x,□)', 9],
    ['solve(∫[0,m](g(x),x)=1,m)', 20, 'solve(∫[0,m](g(x),□)=1,m)', 18],
  ]) {
    const expectedEdit = { input: expected, start: placeholder, end: placeholder + 1 };
    assert.deepEqual(structuralDeletion(source, edge, edge, false), expectedEdit);
    assert.deepEqual(structuralDeletion(source, edge - 1, edge - 1, false), expectedEdit);
    assert.deepEqual(structuralDeletion(source, placeholder, placeholder, true), expectedEdit);
    assert.ok(templateRegions(expected).some(region => ['integral', 'definite'].includes(region.kind)));
  }
});

test('fractions and powers wrap the local expression and support structural deletion', () => {
  assert.deepEqual(contextualTemplate('', 0, 0, 'fraction'), { input: '(□)/(□)', start: 1, end: 2 });
  assert.deepEqual(contextualTemplate('x+2', 3, 3, 'fraction'), { input: '(x+2)/(□)', start: 7, end: 8 });
  assert.deepEqual(structuralDeletion('(x+2)/(□)', 7, 8, true), { input: 'x+2', start: 3, end: 3 });
  assert.deepEqual(structuralDeletion('(□)/(□)', 1, 2, false), { input: '', start: 0, end: 0 });
  assert.deepEqual(contextualTemplate('x+2', 3, 3, 'power'), { input: 'x+2^(□)', start: 5, end: 6 });
  assert.deepEqual(contextualTemplate('(x+2)', 5, 5, 'power'), { input: '(x+2)^(□)', start: 7, end: 8 });
  assert.deepEqual(contextualTemplate('2+(x*(x+1))', 11, 11, 'power'), { input: '2+(x*(x+1))^(□)', start: 13, end: 14 });
  assert.deepEqual(contextualTemplate('(x)+(y)', 0, 7, 'power'), { input: '((x)+(y))^(□)', start: 11, end: 12 });
  const source = 'log[2](1+x)';
  assert.equal(contextualTemplate(source, 10, 10, 'fraction').input, 'log[2]((1+x)/(□))');
  assert.equal(templateRegions('"log[2](8) and (1)/(2)"').length, 0);
  const power = templateRegions('2x^2')[0];
  assert.deepEqual(power.fields, [[1, 2], [3, 4]]);
  assert.deepEqual(templateRegions('2e3^2')[0].fields, [[0, 3], [4, 5]]);
  assert.equal(templateRegions('2sqrt(x)')[0].kind, 'sqrt');
  assert.equal(templateRegions('αsqrt(x)').length, 0);
  assert.equal(templateRegions('sin(x)/(2)').length, 0);
  assert.equal(templateRegions('sin((x)/(2))')[0].kind, 'fraction');
  assert.equal(templateRegions('x_2abc').length, 0);
  assert.equal(show('solve((x^(2)-9)/(x-3)=0,x)'), 'x=-3');
  assert.equal(show('d[x,2]((x^(4))/(2))'), '6*x^2');
});

test('piecewise slots survive incomplete input and own the caret after a nested power', () => {
  const input = 'define f(x)=piecewise(2^(x),x<0,x+1,□)';
  const endOfPower = input.indexOf(',x<0');
  const endOfRule = input.indexOf(',□');
  assert.equal(templateContext(input, endOfPower).owner.kind, 'piecewise');
  assert.equal(templateContext(input, endOfPower - 1).owner.kind, 'power');
  assert.deepEqual(editMathText(input, endOfRule, endOfRule, ')'), {
    text: '(x+1)', offset: 5, start: input.indexOf('x+1'),
  });
  const incomplete = input.slice(0, -1);
  const [piecewise] = templateRegions(incomplete);
  assert.equal(piecewise.kind, 'piecewise');
  assert.deepEqual(piecewise.fields.map(([start, end]) => incomplete.slice(start, end)), ['2^(x)', 'x<0', 'x+1', '□']);
});

test('deletes a visible bracket beside a power without entering the template', () => {
  const integral = '∫[p,2p](p^2/x,x)';
  const source = integral + '/()p^(2)+' + integral;
  const afterPair = source.indexOf('()') + 2;
  const afterOpen = afterPair - 1;
  assert.deepEqual(structuralDeletion(source, afterPair, afterPair, false), {
    input: integral + '/(p^(2)+' + integral,
    start: afterOpen, end: afterOpen,
  });
  assert.deepEqual(structuralDeletion(source, afterOpen, afterOpen, false), {
    input: integral + '/p^(2)+' + integral,
    start: afterOpen - 1, end: afterOpen - 1,
  });
});
