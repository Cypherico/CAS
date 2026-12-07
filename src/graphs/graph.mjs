import { numericalIntegrate, numericalSlope } from '../calculus/calculus.mjs';
import { calculate, commands } from '../core/engine.mjs';
import { numericalSolve } from '../algebra/numerical-solver.mjs';
import { approximate, numeric, real } from '../core/numbers.mjs';
import { parse } from '../core/parser.mjs';

export const graphWindow = { xMin: -10, xMax: 10, yMin: -6, yMax: 6 };
export const emptyGraph = () => ({ expressions: ['', ''], window: { ...graphWindow } });
export const defaultGraphDecimals = 3;
const graphFormats = new Map();

export function graphDisplay(number, decimals = defaultGraphDecimals) {
  if (!Number.isFinite(number)) return 'undef';
  if (!graphFormats.has(decimals)) {
    graphFormats.set(decimals, new Intl.NumberFormat('en-US', {
      useGrouping: false, maximumFractionDigits: decimals,
    }));
  }
  const text = graphFormats.get(decimals).format(number);
  return text === '-0' ? '0' : text;
}

// Bounds are evaluated from text. Preserve all digits even when labels round them.
export function graphInput(number) {
  const source = String(number);
  if (!source.includes('e')) return source;
  const [mantissa, exponent] = source.split('e');
  const sign = mantissa.startsWith('-') ? '-' : '';
  const [whole, fraction = ''] = mantissa.slice(sign.length).split('.');
  const digits = whole + fraction, decimal = whole.length + Number(exponent);
  if (decimal <= 0) return sign + '0.' + '0'.repeat(-decimal) + digits;
  if (decimal >= digits.length) return sign + digits + '0'.repeat(decimal - digits.length);
  return sign + digits.slice(0, decimal) + '.' + digits.slice(decimal);
}

export function validWindow(window) {
  return Object.keys(graphWindow).every(key => Number.isFinite(window?.[key]) && Math.abs(window[key]) <= 1e12) &&
    window.xMax - window.xMin >= 1e-9 && window.yMax - window.yMin >= 1e-9;
}

export function graphRelation(source) {
  const match = /^y\s*(<=|>=|≤|≥|<|>)\s*(.*)$/i.exec(source.trim());
  if (!match) return { boundary: source, relation: '' };
  return { boundary: match[2], relation: ({ '<=': '≤', '>=': '≥' })[match[1]] ?? match[1] };
}

export function graphScope(expressions, variables) {
  const scope = { ...variables };
  for (const [i, source] of expressions.entries()) {
    if (!source.trim() || graphRelation(source).relation) continue;
    try {
      const body = graphExpression(source, variables);
      scope['f' + (i + 1)] = { type: 'callable', kind: 'func', params: ['x'], body };
    } catch { /* The plotting pass reports the invalid entry on its own row. */ }
  }
  return scope;
}

function graphExpression(source, variables) {
  const expanded = variables === undefined ? source : source.replace(
    /"(?:[^"\\]|\\.)*(?:"|$)|[\p{L}_][\p{L}\p{M}\d_.]*/gu,
    (word, offset) => {
      const name = word.toLowerCase();
      const grouping = /^\s*\(/.test(source.slice(offset + word.length));
      if (!grouping && /^[a-wyz]x$/.test(name) && !Object.hasOwn(variables, name)) return word[0] + '*' + word[1];
      if (grouping && /^[a-z]$/.test(name) && !Object.hasOwn(commands, name) &&
          variables[name]?.type !== 'callable') return word + '*';
      return word;
    },
  );
  const [expression, ...extra] = parse(expanded);
  if (!expression || extra.length || ['define', 'store', 'assign', 'defineCallable', 'statement'].includes(expression.type)) {
    throw new TypeError('Enter one mathematical expression.');
  }
  return expression;
}

export function graphParameters(source, variables, settings) {
  const scope = { ...variables };
  delete scope.x;
  const expression = graphExpression(graphRelation(source).boundary, scope);
  const names = new Set();
  const visited = new Set();
  function collect(value, local) {
    if (!value || typeof value !== 'object') return;
    const { type, name } = value;
    if (['symbol', 'name'].includes(type) && validSliderName(name) &&
        !Object.hasOwn(scope, name) && !local.has(name)) names.add(name);
    if (type === 'call' && scope[name]?.type === 'callable' && !visited.has(name)) {
      visited.add(name);
      collect(scope[name].body, new Set(scope[name].params));
    }
    for (const child of Object.values(value)) collect(child, local);
  }
  try {
    const { result } = calculate({ source, variables: scope, settings }, [expression], true);
    collect(result, new Set());
  } catch (error) {
    // Functions such as floor and normPdf only evaluate with numeric arguments.
    if (!(error instanceof TypeError) || !/numeric.*argument/i.test(error.message)) throw error;
    collect(expression, new Set());
  }
  return [...names];
}

export function graphNumber(source, variables, settings) {
  const { result } = calculate({ source, variables, settings, forceApproximate: true }, [graphExpression(source)], true);
  if (!numeric(result) || !Number.isFinite(real(result))) throw new TypeError('Enter a finite real number for the graph.');
  return real(result);
}

const validSliderName = name => typeof name === 'string' && /^[a-z][a-z0-9_]{0,23}$/.test(name) &&
  !/^(x|e|i|pi|infinity|true|false|ans|f[1-8]|constructor|prototype|tostring|valueof|hasownproperty)$/.test(name);

export function validSlider(slider) {
  return slider && validSliderName(slider.name) &&
    ['minimum', 'maximum', 'step', 'value'].every(key => Number.isFinite(slider[key])) &&
    slider.minimum < slider.maximum && slider.step > 0 && slider.step <= slider.maximum - slider.minimum &&
    slider.value >= slider.minimum && slider.value <= slider.maximum;
}

export function zoomWindow(window, u, v, factor, horizontal = false) {
  const anchorX = window.xMin + u * (window.xMax - window.xMin);
  const anchorY = window.yMax - v * (window.yMax - window.yMin);
  const yScale = horizontal ? 1 : factor;
  return {
    xMin: anchorX + (window.xMin - anchorX) * factor,
    xMax: anchorX + (window.xMax - anchorX) * factor,
    yMin: anchorY + (window.yMin - anchorY) * yScale,
    yMax: anchorY + (window.yMax - anchorY) * yScale,
  };
}

const graphBoundaries = new WeakMap();

function findBoundaries(expression, args) {
  const unresolved = { exclusions: [], switches: [] };
  const visited = new Set();
  const axis = { type: 'name', name: 'x', at: 0 };
  const relational = node => node?.type === 'binary' && ['<', '≤', '>', '≥', '=', '≠'].includes(node.op);
  function inspectCondition(node) {
    if (node?.type !== 'binary') return;
    if (['and', 'or'].includes(node.op)) {
      inspectCondition(node.left);
      inspectCondition(node.right);
    } else if (relational(node)) {
      const chained = relational(node.left);
      if (chained) inspectCondition(node.left);
      unresolved.switches.push({ type: 'binary', op: '-', left: chained ? node.left.right : node.left, right: node.right, at: node.at });
    }
  }
  function inspect(node, conditional = false) {
    if (!node) return;
    if (node.type === 'binary') {
      if (node.op === '/' && !conditional) unresolved.exclusions.push(node.right);
      const substitutes = node.op === '|' && node.right.op === '=';
      inspect(node.left, conditional || substitutes);
      if (node.op === '|') inspectCondition(node.right);
      else inspect(node.right, conditional);
    } else if (node.type === 'prefix' || node.type === 'postfix') inspect(node.arg, conditional);
    else if (node.type === 'call' && node.name === 'piecewise') {
      node.args.forEach((arg, i) => i % 2 ? inspectCondition(arg) : inspect(arg, true));
    } else if (node.type === 'call' && !['d', 'derivative', 'nderivative'].includes(node.name)) {
      node.args.forEach(arg => inspect(arg, conditional));
      const callable = args.variables[node.name];
      const [argument] = node.args;
      const key = (conditional ? 'conditional:' : '') + node.name;
      if (callable?.type === 'callable' && callable.kind === 'func' && callable.params.length === 1 &&
          callable.params[0] === 'x' && node.args.length === 1 && argument.type === 'name' && argument.name === 'x' &&
          !visited.has(key) && visited.size < 12) {
        visited.add(key);
        inspect(callable.body, conditional);
      }
    }
  }
  inspect(expression);
  function resolve(expressions) {
    const points = new Set();
    for (const expr of expressions.slice(0, 12)) {
      try {
        const { result } = calculate(args, [{ type: 'call', name: 'zeros', args: [expr, axis], at: 0 }]);
        if (result.type === 'list') {
          for (const zero of result.items) if (numeric(zero) && Number.isFinite(real(zero))) points.add(real(zero));
        }
      } catch { /* Unsupported boundary expressions still use adaptive samples. */ }
    }
    return [...points];
  }
  return { exclusions: resolve(unresolved.exclusions), switches: resolve(unresolved.switches) };
}

export function graphFunction(source, variables, settings) {
  const expression = graphExpression(source, variables);
  const args = { source, forceApproximate: true, settings, variables: { ...variables } };
  const boundaries = findBoundaries(expression, args);
  const fn = x => {
    // A rounded irrational pole may evaluate to a small, nonzero denominator.
    if (boundaries.exclusions.some(point => Math.abs(x - point) <= 4 * Number.EPSILON * Math.abs(point))) return NaN;
    args.variables.x = approximate(x);
    const { result } = calculate(args, [expression], true);
    if (!numeric(result) && result.type !== 'undef') throw new TypeError('The graph must evaluate to a real number in x.');
    return numeric(result) ? real(result) : NaN;
  };
  graphBoundaries.set(fn, boundaries);
  return fn;
}

export function sampleGraph(fn, minimum, maximum, count) {
  return Array.from({ length: count + 1 }, (_, i) => {
    const fraction = i / count;
    const x = minimum * (1 - fraction) + maximum * fraction;
    return { x, y: evaluateGraph(fn, x) };
  });
}

export function sampleCurve(fn, minimum, maximum, count, verticalSpan) {
  const grid = new Set(Array.from({ length: count + 1 }, (_, i) =>
    minimum * (1 - i / count) + maximum * (i / count)));
  const boundaries = graphBoundaries.get(fn);
  for (const point of [...(boundaries?.exclusions ?? []), ...(boundaries?.switches ?? [])]) {
    if (minimum < point && point < maximum) grid.add(point);
  }
  const jumps = new Set();
  for (const x of boundaries?.switches ?? []) {
    if (x <= minimum || x >= maximum) continue;
    const step = Math.max((maximum - minimum) / 524288, 32 * Number.EPSILON * Math.abs(x));
    const [a, b, c, d] = [-2, -1, 1, 2].map(scale => evaluateGraph(fn, x + scale * step));
    const roundoff = 32 * Number.EPSILON * Math.max(Math.abs(a), Math.abs(b), Math.abs(c), Math.abs(d));
    if (Math.abs(b - c) > 8 * (Math.abs(a - b) + Math.abs(c - d)) + roundoff) jumps.add(x);
  }
  const sample = x => ({ x, y: jumps.has(x) ? NaN : evaluateGraph(fn, x) });
  const knots = [...grid].sort((a, b) => a - b).map(sample);
  const points = [knots[0]];
  const tolerance = verticalSpan / 1000;
  let extra = count * 3;
  function refine(left, right, depth, previousError = Infinity) {
    const x = left.x / 2 + right.x / 2;
    if (x <= left.x || x >= right.x) { points.push(right); return; }
    const middle = sample(x);
    const finite = Number(Number.isFinite(left.y)) + Number(Number.isFinite(middle.y)) + Number(Number.isFinite(right.y));
    const error = finite === 3 ? Math.abs(middle.y - (left.y / 2 + right.y / 2)) : Infinity;
    const needsRefinement = finite > 0 && (finite < 3 || error > tolerance);
    if (needsRefinement && depth < 9 && extra >= 2) {
      extra -= 2;
      refine(left, middle, depth + 1, error);
      refine(middle, right, depth + 1, error);
    } else {
      if (needsRefinement && finite === 3 && error >= previousError * 0.7) {
        // A persistent jump or pole cannot be safely connected by a segment.
        points.push({ x, y: NaN });
      } else points.push(middle);
      points.push(right);
    }
  }
  for (let i = 1; i < knots.length; i++) refine(knots[i - 1], knots[i], 0);
  return points;
}

export function graphHoles(fn, window) {
  const { xMin, xMax, yMin, yMax } = window;
  const holes = [];
  for (const x of graphBoundaries.get(fn)?.exclusions ?? []) {
    if (x < xMin || x > xMax) continue;
    const step = Math.max((xMax - xMin) / 2048, 1024 * Number.EPSILON * Math.abs(x));
    const oneSided = sign => {
      const [far, near, closest] = [1, 1 / 4, 1 / 16].map(scale => evaluateGraph(fn, x + sign * step * scale));
      return [near + (near - far) / 3, closest + (closest - near) / 3];
    };
    const estimates = [...oneSided(-1), ...oneSided(1)];
    if (!estimates.every(Number.isFinite)) continue;
    const y = estimates[1] / 2 + estimates[3] / 2;
    const tolerance = Math.max((yMax - yMin) / 2000, 32 * Number.EPSILON * Math.abs(y));
    if (y >= yMin && y <= yMax && Math.max(...estimates) - Math.min(...estimates) <= tolerance) holes.push({ x, y });
  }
  return holes;
}

export function evaluateGraph(fn, x) {
  try { return fn(x); }
  catch (error) {
    if (error instanceof RangeError && !error.message.includes('operation limit')) return NaN;
    throw error;
  }
}

export function graphMeasurement(kind, fn, other, lower, upper = lower) {
  if (!['slope', 'integral', 'area'].includes(kind)) throw new TypeError('Unsupported graph measurement.');
  if (kind === 'area' && !other) throw new TypeError('Select two functions.');
  if (!Number.isFinite(lower) || !Number.isFinite(upper) || upper < lower) throw new RangeError('Use finite, increasing graph bounds.');
  if (kind === 'slope') return numericalSlope(x => evaluateGraph(fn, x), lower);
  const integrand = x => {
    const y = evaluateGraph(fn, x);
    return kind === 'area' ? Math.abs(y - evaluateGraph(other, x)) : y;
  };
  const switches = new Set([
    ...(graphBoundaries.get(fn)?.switches ?? []),
    ...(graphBoundaries.get(other)?.switches ?? []),
  ]);
  const cuts = [...switches].filter(x => lower < x && x < upper).sort((a, b) => a - b);
  const bounds = [lower, ...cuts, upper];
  let total = 0;
  for (let i = 1; i < bounds.length; i++) {
    const left = bounds[i - 1], right = bounds[i];
    const offset = x => Math.min((right - left) / 4, 16 * Number.EPSILON * Math.max(Math.abs(x), right - left));
    // Measure each branch with its own one-sided endpoint values.
    const interior = x => x === left && switches.has(left) ? integrand(left + offset(left))
      : x === right && switches.has(right) ? integrand(right - offset(right)) : integrand(x);
    const result = numericalIntegrate(interior, left, right, 1e-8 / (bounds.length - 1), kind === 'area' ? 24 : 16);
    if (result.warning) throw new RangeError('Integral did not converge over these bounds.');
    total += result.value;
  }
  return total;
}

export function tangentSegment({ x, y }, slope, { xMin, xMax, yMin, yMax }) {
  if (slope === 0) return y >= yMin && y <= yMax ? [{ x: xMin, y }, { x: xMax, y }] : null;
  const edges = slope > 0 ? [yMin, yMax] : [yMax, yMin];
  const [left, right] = edges.map(edge => ({ x: x + (edge - y) / slope, y: edge }));
  if (left.x > xMax || right.x < xMin) return null;
  const at = position => ({
    x: position, y: Math.max(yMin, Math.min(yMax, y + slope * (position - x))),
  });
  return [left.x < xMin ? at(xMin) : left, right.x > xMax ? at(xMax) : right];
}

function graphRoot(residual, lower, upper) {
  const midpoint = lower / 2 + upper / 2;
  const tolerance = 8 * Number.EPSILON * Math.max(Math.abs(lower), Math.abs(upper), upper - lower);
  const origin = lower <= 0 && 0 <= upper ? residual(0) : null;
  const solve = (a, b) => numericalSolve(residual, { lower: a, upper: b, guess: a / 2 + b / 2 });
  const holeNear = x => {
    if (x === null) return null;
    const nearby = Math.abs(x) <= tolerance && origin !== null ? 0 : Number(x.toPrecision(15));
    if (nearby < lower || nearby > upper || Number.isFinite(residual(nearby))) return null;
    // A rounded plateau next to a hole can compare equal at several adjacent inputs.
    const step = 16 * Number.EPSILON * Math.abs(x);
    return residual(x) !== 0 || residual(x - step) === 0 && residual(x + step) === 0 ? nearby : null;
  };
  let x = solve(lower, upper);
  if (origin === 0 && (x === null || Math.abs(x) <= tolerance && residual(x) !== 0)) return 0;
  const hole = holeNear(x);
  if (hole !== null) {
    // Remove the undefined point and its numerical uncertainty from the search.
    const intervals = [[lower, hole - tolerance], [hole + tolerance, upper]];
    const roots = intervals.filter(([a, b]) => a < b).map(([a, b]) => solve(a, b))
      .filter(root => root !== null && holeNear(root) === null);
    x = roots.sort((a, b) => Math.abs(a - midpoint) - Math.abs(b - midpoint))[0] ?? null;
  }
  if (x === null) {
    // A repeated root can touch zero too flatly for sign bracketing or Newton updates.
    const tangent = graphExtremum(t => Math.abs(residual(t)), lower, upper);
    if (tangent !== null && residual(tangent) === 0 && holeNear(tangent) === null) return tangent;
  }
  return x;
}

function graphExtremum(objective, lower, upper) {
  const samples = sampleGraph(objective, lower, upper, 256);
  const candidates = [];
  for (const [i, sample] of samples.entries()) {
    const previous = samples[i - 1], next = samples[i + 1];
    const neighbors = [previous, next].filter(Boolean);
    if (Number.isFinite(sample.y) && neighbors.every(point => Number.isFinite(point.y) && sample.y <= point.y)
        && neighbors.some(point => sample.y < point.y)) {
      candidates.push({ left: previous?.x ?? lower, right: next?.x ?? upper, sample });
    }
  }
  candidates.sort((a, b) => a.sample.y - b.sample.y);
  const probe = (upper - lower) / 4096;
  const precision = 8 * Number.EPSILON * (upper - lower);
  for (const { left, right, sample } of candidates.slice(0, 24)) {
    let a = left, b = right;
    for (let i = 0; i < 80; i++) {
      const c = a + (b - a) / 3, d = b - (b - a) / 3;
      if (c === a || d === b || c >= d) break;
      const first = objective(c), second = objective(d);
      if (!Number.isFinite(first) || !Number.isFinite(second)) break;
      if (first <= second) b = d;
      if (second <= first) a = c;
    }
    let x = a / 2 + b / 2;
    if (left <= 0 && 0 <= right && Math.abs(x) <= probe / 10000 && objective(0) <= objective(x) &&
        objective(-probe) === objective(probe)) x = 0;
    else if (sample.x >= a && sample.x <= b && sample.y <= objective(x)) x = sample.x;
    for (const digits of [8, 12, 15]) {
      const rounded = Number(x.toPrecision(digits));
      if (lower < rounded && rounded < upper && Math.abs(rounded - x) <= precision &&
          objective(rounded) < objective(x)) x = rounded;
    }
    const step = Math.min(probe, (x - lower) / 2, (upper - x) / 2);
    if (!(step > 0)) continue;
    const center = objective(x);
    const sides = [x - step, x + step].map(objective);
    const outside = [x - 2 * step, x + 2 * step].map(objective);
    const near = [x - step / 256, x + step / 256].map(objective);
    if (sides.every((y, i) => Number.isFinite(y) && Number.isFinite(outside[i]) &&
        y >= center && outside[i] >= y && outside[i] > center &&
        Math.abs(near[i] - center) <= Math.max((outside[i] - center) / 2,
          16 * Number.EPSILON * Math.abs(center)))) return x;
  }
  return null;
}

function graphInflection(fn, lower, upper) {
  const span = upper - lower;
  const step = Math.min(span / 128, Math.max(span / 4096, Math.sqrt(Number.EPSILON) * Math.max(Math.abs(lower), Math.abs(upper))));
  const bend = x => {
    const [a, b, c] = [x - step, x, x + step].map(fn);
    if (![a, b, c].every(Number.isFinite)) return NaN;
    const change = (a - b) + (c - b);
    const roundoff = 16 * Number.EPSILON * Math.max(Math.abs(a), Math.abs(b), Math.abs(c));
    return Math.abs(change) <= roundoff ? 0 : change;
  };
  const brackets = [];
  let previous;
  for (const point of sampleGraph(bend, lower, upper, 160)) {
    if (!Number.isFinite(point.y)) { previous = undefined; continue; }
    if (!point.y) continue;
    if (previous && Math.sign(previous.y) !== Math.sign(point.y)) brackets.push([previous.x, point.x]);
    previous = point;
  }
  const center = lower / 2 + upper / 2;
  const distance = ([a, b]) => Math.abs(a / 2 + b / 2 - center);
  for (const [a, b] of brackets.sort((left, right) => distance(left) - distance(right))) {
    let x = graphRoot(bend, a, b);
    if (x === null || !(x > lower && x < upper)) continue;
    if (a <= 0 && b >= 0 && Math.abs(x) <= 128 * Number.EPSILON * span && bend(0) === 0) x = 0;
    const y = fn(x);
    const spread = radius => Math.max(Math.abs(fn(x - radius) - y), Math.abs(fn(x + radius) - y));
    const close = spread(step / 2), wide = spread(2 * step);
    // Across a jump or a pole the nearby values fail to close in on a single point.
    if (Number.isFinite(wide) && close < wide * 0.8) return x;
  }
  return null;
}

export function analyzeGraph(kind, fn, other, lower, upper) {
  if (!['zero', 'intersection', 'minimum', 'maximum', 'inflection'].includes(kind) ||
      !Number.isFinite(lower) || !Number.isFinite(upper - lower) || lower >= upper) {
    throw new RangeError('Use finite, increasing graph bounds and a supported analysis.');
  }
  if (kind === 'intersection' && !other) throw new TypeError('Select two functions.');
  const safe = f => x => evaluateGraph(f, x);
  const main = safe(fn);
  const comparison = other && safe(other);
  let x;
  if (kind === 'zero' || kind === 'intersection') {
    const residual = kind === 'zero' ? main : t => main(t) - comparison(t);
    const midpoint = lower / 2 + upper / 2;
    const values = [lower, midpoint, upper].map(residual);
    if (values.every(y => y === 0 || !Number.isFinite(y))) {
      const finite = sampleGraph(residual, lower, upper, 17).filter(point => Number.isFinite(point.y));
      if (finite.length > 1 && finite.every(point => point.y === 0)) {
        throw new RangeError('The functions coincide throughout the selected interval.');
      }
    }
    x = graphRoot(residual, lower, upper);
    if (x !== null && residual(x) === 0) {
      const h = (upper - lower) / 4096;
      const overlaps = [-1, 1].some(sign => [1, 2, 4].every(scale => {
        const neighbor = x + sign * scale * h;
        return neighbor !== x && neighbor >= lower && neighbor <= upper && residual(neighbor) === 0;
      }));
      if (overlaps) {
        throw new RangeError(kind === 'zero' ? 'No isolated zero near this point. Narrow the bounds.'
          : 'The functions coincide near this point. Narrow the bounds to an isolated intersection.');
      }
    }
  } else if (kind === 'inflection') {
    x = graphInflection(main, lower, upper);
  } else {
    const sign = kind === 'maximum' ? -1 : 1;
    x = graphExtremum(t => sign * main(t), lower, upper);
  }
  if (Object.is(x, -0)) x = 0;
  const y = x === null ? NaN : main(x);
  const otherY = kind === 'intersection' && x !== null ? comparison(x) : y;
  if (!Number.isFinite(y) || !Number.isFinite(otherY)) {
    throw new RangeError('No ' + kind + ' found within these bounds.');
  }
  if (kind === 'zero' || y === 0 || otherY === 0) return { x, y: 0 };
  return { x, y: kind === 'intersection' && y !== otherY ? y / 2 + otherY / 2 : y };
}

export function graphSnap(curves, point, w, xPerPixel, yPerPixel) {
  const left = Math.max(w.xMin, point.x - xPerPixel * 13), right = Math.min(w.xMax, point.x + xPerPixel * 13);
  if (left >= right) return null;
  const targets = [];
  const signsDiffer = (a, b) => Number.isFinite(a) && Number.isFinite(b) && (a === 0 || b === 0 || Math.sign(a) !== Math.sign(b));
  const nearRoot = (a, b, c) => signsDiffer(a, c) || Math.abs(b) < Math.min(Math.abs(a), Math.abs(c));
  const contact = (curve, x) => evaluateGraph(curve.fn, x);
  const nearby = curves.filter(curve => [left, point.x, right].some(x => Math.abs(contact(curve, x) - point.y) < yPerPixel * 24));
  function find(kind, title, curve, other = null) {
    try { targets.push({ ...analyzeGraph(kind, curve.fn, other?.fn, left, right), title }); }
    catch { /* A sampling candidate can straddle a pole or fall just outside the viewport. */ }
  }
  for (const [index, curve] of nearby.entries()) {
    const a = contact(curve, left), b = contact(curve, point.x), c = contact(curve, right);
    if (nearRoot(a, b, c)) find('zero', 'Zero', curve);
    if (Number.isFinite(b) && b <= a && b <= c) find('minimum', 'Minimum', curve);
    if (Number.isFinite(b) && b >= a && b >= c) find('maximum', 'Maximum', curve);
    for (const other of nearby.slice(index + 1)) {
      if (nearRoot(a - contact(other, left), b - contact(other, point.x), c - contact(other, right))) {
        find('intersection', 'Intersection', curve, other);
      }
    }
    for (let i = 1; i < curve.samples.length; i++) {
      const p = curve.samples[i - 1], q = curve.samples[i];
      if (q.x < left) continue;
      if (p.x > right) break;
      if (Number.isFinite(p.y) === Number.isFinite(q.y)) continue;
      let inside = Number.isFinite(p.y) ? p.x : q.x;
      let outside = Number.isFinite(p.y) ? q.x : p.x;
      for (let step = 0; step < 20; step++) {
        const middle = (inside + outside) / 2;
        if (Number.isFinite(contact(curve, middle))) inside = middle;
        else outside = middle;
      }
      targets.push({ x: inside, y: contact(curve, inside), title: 'Endpoint' });
    }
  }
  const distance = target => Math.hypot((target.x - point.x) / xPerPixel, (target.y - point.y) / yPerPixel);
  return targets.filter(target => distance(target) <= 13)
    .sort((a, b) => {
      const gap = distance(a) - distance(b);
      if (Math.abs(gap) > 1) return gap;
      return Number(b.title === 'Intersection') - Number(a.title === 'Intersection') || gap;
    })[0] ?? null;
}

export function graphEntry(source) {
  const trimmed = source.trim();
  const polarMatch = /^r(?:\d*\s*\(\s*(?:θ|theta)\s*\))?\s*=\s*(.+)$/i.exec(trimmed);
  if (polarMatch) return { kind: 'polar', r: polarMatch[1] };
  const seqMatch = /^u\d*\s*\(\s*n\s*\)\s*=\s*(.+)$/i.exec(trimmed);
  if (seqMatch) return { kind: 'sequence', expr: seqMatch[1].trim() };
  const paramMatch = /^(?:x\d*\s*\(\s*t\s*\)\s*=\s*|x\s*=\s*)([^;]+);\s*(?:y\d*\s*\(\s*t\s*\)\s*=\s*|y\s*=\s*)(.+)$/i.exec(trimmed);
  if (paramMatch) return { kind: 'parametric', x: paramMatch[1].trim(), y: paramMatch[2].trim() };
  const paramFn = /^param\s*\(\s*([^,]+),\s*(.+)\)$/i.exec(trimmed);
  if (paramFn) return { kind: 'parametric', x: paramFn[1].trim(), y: paramFn[2].trim() };
  const odeMatch = /^(?:y\d*'|dy\s*\/\s*dx)\s*=\s*(.+)$/i.exec(trimmed);
  if (odeMatch) {
    let raw = odeMatch[1].trim();
    let initial = null, step = 0.05, method = 'rk4';
    const icMatch = /[,;|]\s*y\d*\(\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*\)\s*=\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))(.*)$/i.exec(raw);
    if (icMatch) {
      raw = raw.slice(0, icMatch.index).trim();
      initial = { x0: Number(icMatch[1]), y0: Number(icMatch[2]) };
      const extra = icMatch[3] ?? '';
      const hMatch = /h\s*=\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))/i.exec(extra);
      if (hMatch && Number(hMatch[1]) > 0) step = Math.max(0.005, Math.min(1, Number(hMatch[1])));
      if (/\beuler\b/i.test(extra)) method = 'euler';
    }
    return { kind: 'slopefield', expr: raw, ...(initial ? { initial, step, method } : {}) };
  }
  const ineqMatch = /^(.+?)(<=|>=|≤|≥|<|>)(.+)$/.exec(trimmed);
  if (ineqMatch) {
    const rawOp = ineqMatch[2];
    const op = rawOp === '≤' ? '<=' : rawOp === '≥' ? '>=' : rawOp;
    return {
      kind: 'inequality',
      lhs: ineqMatch[1].trim(),
      rhs: ineqMatch[3].trim(),
      op,
      strict: op === '<' || op === '>',
    };
  }
  if (/=/.test(trimmed) && !/[<>≤≥≠]/.test(trimmed)) {
    const eqIdx = trimmed.indexOf('=');
    const lhs = trimmed.slice(0, eqIdx).trim();
    const rhs = trimmed.slice(eqIdx + 1).trim();
    const isSimpleY = /^(?:y\d*|f\d*\s*\(\s*x\s*\))$/i.test(lhs) && !/\by\b/i.test(rhs);
    if (lhs && rhs && !isSimpleY) {
      return { kind: 'relation', lhs, rhs, raw: trimmed };
    }
    if (isSimpleY) {
      const rel = graphRelation(rhs);
      return { kind: 'function', ...rel };
    }
  }
  const rel = graphRelation(trimmed);
  return { kind: rel.relation ? 'inequality' : 'function', ...rel };
}

export function sampleParametric(xSource, ySource, variables, settings, tMin = 0, tMax = 2 * Math.PI, count = 360) {
  const xExpr = graphExpression(xSource, variables);
  const yExpr = graphExpression(ySource, variables);
  const argsX = { source: xSource, forceApproximate: true, settings, variables: { ...variables } };
  const argsY = { source: ySource, forceApproximate: true, settings, variables: { ...variables } };
  return Array.from({ length: count + 1 }, (_, i) => {
    const t = tMin + (tMax - tMin) * (i / count);
    argsX.variables.t = approximate(t);
    argsY.variables.t = approximate(t);
    try {
      const rx = calculate(argsX, [xExpr], true).result;
      const ry = calculate(argsY, [yExpr], true).result;
      return { t, x: numeric(rx) ? real(rx) : NaN, y: numeric(ry) ? real(ry) : NaN };
    } catch {
      return { t, x: NaN, y: NaN };
    }
  });
}

export function samplePolar(rSource, variables, settings, thetaMin = 0, thetaMax = 2 * Math.PI, count = 360) {
  const rExpr = graphExpression(rSource, variables);
  const args = { source: rSource, forceApproximate: true, settings: { ...settings, angle: 'radian' }, variables: { ...variables } };
  return Array.from({ length: count + 1 }, (_, i) => {
    const theta = thetaMin + (thetaMax - thetaMin) * (i / count);
    args.variables.theta = approximate(theta);
    args.variables['θ'] = approximate(theta);
    try {
      const res = calculate(args, [rExpr], true).result;
      const r = numeric(res) ? real(res) : NaN;
      return { theta, r, x: r * Math.cos(theta), y: r * Math.sin(theta) };
    } catch {
      return { theta, r: NaN, x: NaN, y: NaN };
    }
  });
}

export function sampleSlopeField(odeSource, variables, settings, window, cols = 15, rows = 11) {
  const expr = graphExpression(odeSource, variables);
  const args = { source: odeSource, forceApproximate: true, settings, variables: { ...variables } };
  const dx = (window.xMax - window.xMin) / (cols + 1);
  const dy = (window.yMax - window.yMin) / (rows + 1);
  const lenX = dx * 0.35;
  const lenY = dy * 0.35;
  const segments = [];
  for (let i = 1; i <= cols; i++) {
    const x = window.xMin + i * dx;
    for (let j = 1; j <= rows; j++) {
      const y = window.yMin + j * dy;
      args.variables.x = approximate(x);
      args.variables.y = approximate(y);
      try {
        const res = calculate(args, [expr], true).result;
        if (!numeric(res)) continue;
        const slope = real(res);
        if (!Number.isFinite(slope)) continue;
        const angle = Math.atan(slope * (dx / dy));
        const halfX = Math.cos(angle) * lenX;
        const halfY = Math.sin(angle) * lenY;
        segments.push({ x1: x - halfX, y1: y - halfY, x2: x + halfX, y2: y + halfY });
      } catch { /* skip undefined points */ }
    }
  }
  return segments;
}


export function sampleDiffEqTrajectory(odeSource, variables, settings, window, options = {}) {
  const { x0 = 0, y0 = 1, step = 0.05, method = 'rk4' } = options;
  const expr = graphExpression(odeSource, variables);
  const args = { source: odeSource, forceApproximate: true, settings, variables: { ...variables } };
  const f = (xv, yv) => {
    args.variables.x = approximate(xv);
    args.variables.y = approximate(yv);
    const res = calculate(args, [expr], true).result;
    if (!numeric(res)) return NaN;
    return real(res);
  };
  const integrate = dir => {
    const pts = [];
    let x = x0, y = y0;
    const h = dir * Math.abs(step);
    const limit = 800;
    const yBound = (window.yMax - window.yMin) * 4 + Math.max(Math.abs(window.yMin), Math.abs(window.yMax));
    for (let i = 0; i < limit; i++) {
      if ((dir > 0 && x >= window.xMax) || (dir < 0 && x <= window.xMin)) break;
      const nextX = dir > 0 ? Math.min(window.xMax, x + h) : Math.max(window.xMin, x + h);
      const dt = nextX - x;
      let nextY;
      if (method === 'euler') {
        const k1 = f(x, y);
        if (!Number.isFinite(k1)) break;
        nextY = y + dt * k1;
      } else {
        const k1 = f(x, y);
        const k2 = f(x + dt / 2, y + (dt / 2) * k1);
        const k3 = f(x + dt / 2, y + (dt / 2) * k2);
        const k4 = f(x + dt, y + dt * k3);
        if (![k1, k2, k3, k4].every(Number.isFinite)) break;
        nextY = y + (dt / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
      }
      if (!Number.isFinite(nextY) || Math.abs(nextY) > yBound) break;
      x = nextX; y = nextY;
      pts.push({ x, y });
    }
    return pts;
  };
  const backward = integrate(-1).reverse();
  const forward = integrate(1);
  return { x0, y0, points: [...backward, { x: x0, y: y0 }, ...forward] };
}

export function sampleRelation(lhs, rhs, variables, settings, window, cols = 64, rows = 44) {
  const diffSource = `(${lhs})-(${rhs})`;
  const expr = graphExpression(diffSource, variables);
  const args = { source: diffSource, forceApproximate: true, settings, variables: { ...variables } };
  const dx = (window.xMax - window.xMin) / cols;
  const dy = (window.yMax - window.yMin) / rows;
  const grid = Array.from({ length: rows + 1 }, (_, j) => {
    const y = window.yMin + j * dy;
    args.variables.y = approximate(y);
    return Array.from({ length: cols + 1 }, (__, i) => {
      const x = window.xMin + i * dx;
      args.variables.x = approximate(x);
      try {
        const res = calculate(args, [expr], true).result;
        return numeric(res) ? real(res) : NaN;
      } catch {
        return NaN;
      }
    });
  });

  const segments = [];
  const interp = (a, b, va, vb) => {
    const d = vb - va;
    if (!Number.isFinite(d) || Math.abs(d) < 1e-15) return (a + b) / 2;
    return a + (-va / d) * (b - a);
  };

  for (let j = 0; j < rows; j++) {
    const y0 = window.yMin + j * dy;
    const y1 = y0 + dy;
    for (let i = 0; i < cols; i++) {
      const x0 = window.xMin + i * dx;
      const x1 = x0 + dx;
      const v00 = grid[j][i], v10 = grid[j][i + 1], v11 = grid[j + 1][i + 1], v01 = grid[j + 1][i];
      if (![v00, v10, v11, v01].every(Number.isFinite)) continue;
      const pts = [];
      if ((v00 <= 0) !== (v10 <= 0)) pts.push({ x: interp(x0, x1, v00, v10), y: y0 });
      if ((v10 <= 0) !== (v11 <= 0)) pts.push({ x: x1, y: interp(y0, y1, v10, v11) });
      if ((v11 <= 0) !== (v01 <= 0)) pts.push({ x: interp(x1, x0, v11, v01), y: y1 });
      if ((v01 <= 0) !== (v00 <= 0)) pts.push({ x: x0, y: interp(y1, y0, v01, v00) });
      if (pts.length === 2) {
        segments.push({ x1: pts[0].x, y1: pts[0].y, x2: pts[1].x, y2: pts[1].y });
      } else if (pts.length === 4) {
        segments.push({ x1: pts[0].x, y1: pts[0].y, x2: pts[1].x, y2: pts[1].y });
        segments.push({ x1: pts[2].x, y1: pts[2].y, x2: pts[3].x, y2: pts[3].y });
      }
    }
  }
  return segments;
}

export function sampleSequence(exprSource, variables, settings, window) {
  const expr = graphExpression(exprSource, variables);
  const args = { source: exprSource, forceApproximate: true, settings, variables: { ...variables } };
  const nStart = Math.max(1, Math.ceil(window.xMin));
  const nEnd = Math.min(nStart + 100, Math.floor(window.xMax));
  const points = [];
  for (let n = nStart; n <= nEnd; n++) {
    args.variables.n = approximate(n);
    try {
      const res = calculate(args, [expr], true).result;
      if (numeric(res)) {
        const y = real(res);
        if (Number.isFinite(y)) points.push({ x: n, y });
      }
    } catch {}
  }
  return points;
}

export function analyzeConic(source, variables = {}, settings = {}) {
  const entry = graphEntry(source);
  let diffSource;
  if (entry.kind === 'relation') diffSource = `(${entry.lhs})-(${entry.rhs})`;
  else if (entry.kind === 'function') diffSource = `(${entry.boundary})-(y)`;
  else throw new TypeError('Select a conic equation or quadratic function.');

  const expr = graphExpression(diffSource, variables);
  const evalAt = (x, y) => {
    const res = calculate({
      source: diffSource,
      forceApproximate: true,
      settings,
      variables: { ...variables, x: approximate(x), y: approximate(y) },
    }, [expr], true).result;
    if (!numeric(res)) throw new TypeError('Equation is not numeric.');
    return real(res);
  };

  const F0 = evalAt(0, 0);
  const f10 = evalAt(1, 0), fm10 = evalAt(-1, 0);
  const f01 = evalAt(0, 1), f0m1 = evalAt(0, -1);
  const f11 = evalAt(1, 1);
  const A = (f10 + fm10) / 2 - F0;
  const D = (f10 - fm10) / 2;
  const C = (f01 + f0m1) / 2 - F0;
  const E = (f01 - f0m1) / 2;
  const B = f11 - (A + C + D + E + F0);

  const check21 = evalAt(2, 1);
  const pred21 = 4 * A + 2 * B + C + 2 * D + E + F0;
  if (Math.abs(check21 - pred21) > 1e-6 * (1 + Math.abs(pred21))) {
    throw new TypeError('Expression is not a degree-2 conic section.');
  }
  if (Math.abs(B) > 1e-7) {
    throw new TypeError('Rotated conics (xy term) are not supported.');
  }

  const eps = 1e-9;
  const fmt = n => graphDisplay(Math.abs(n) < 1e-10 ? 0 : n, settings.graphDecimals ?? 3);

  // Parabola: A == 0 or C == 0
  if (Math.abs(A) < eps && Math.abs(C) > eps) {
    // Cy^2 + Dx + Ey + F0 = 0 => x = (-C/D)(y + E/(2C))^2 + ...
    if (Math.abs(D) < eps) throw new TypeError('Degenerate conic.');
    const k = -E / (2 * C);
    const h = (E * E / (4 * C) - F0) / D;
    const p = -D / (4 * C);
    const focus = { x: h + p, y: k };
    const directrix = `x = ${fmt(h - p)}`;
    return {
      kind: 'Parabola',
      vertex: { x: h, y: k },
      foci: [focus],
      directrix,
      summary: `Parabola · Vertex (${fmt(h)}, ${fmt(k)}), Focus (${fmt(focus.x)}, ${fmt(focus.y)}), Directrix ${directrix}`,
    };
  }
  if (Math.abs(C) < eps && Math.abs(A) > eps) {
    // Ax^2 + Dx + Ey + F0 = 0 => y = (-A/E)(x + D/(2A))^2 + ...
    if (Math.abs(E) < eps) throw new TypeError('Degenerate conic.');
    const h = -D / (2 * A);
    const k = (D * D / (4 * A) - F0) / E;
    const p = -E / (4 * A);
    const focus = { x: h, y: k + p };
    const directrix = `y = ${fmt(k - p)}`;
    return {
      kind: 'Parabola',
      vertex: { x: h, y: k },
      foci: [focus],
      directrix,
      summary: `Parabola · Vertex (${fmt(h)}, ${fmt(k)}), Focus (${fmt(focus.x)}, ${fmt(focus.y)}), Directrix ${directrix}`,
    };
  }
  if (Math.abs(A) < eps && Math.abs(C) < eps) {
    throw new TypeError('Line is not a conic section.');
  }

  // Central conic: A(x - h)^2 + C(y - k)^2 = rhsVal
  const h = -D / (2 * A);
  const k = -E / (2 * C);
  const rhsVal = A * h * h + C * k * k - F0;
  if (Math.abs(rhsVal) < eps) throw new TypeError('Degenerate conic.');
  const invA = rhsVal / A;
  const invC = rhsVal / C;

  if (invA > 0 && invC > 0) {
    if (Math.abs(invA - invC) < 1e-7 * Math.max(invA, invC)) {
      const r = Math.sqrt((invA + invC) / 2);
      return {
        kind: 'Circle',
        center: { x: h, y: k },
        radius: r,
        foci: [{ x: h, y: k }],
        vertices: [{ x: h + r, y: k }, { x: h - r, y: k }, { x: h, y: k + r }, { x: h, y: k - r }],
        eccentricity: 0,
        summary: `Circle · Center (${fmt(h)}, ${fmt(k)}), Radius ${fmt(r)}`,
      };
    }
    const rx = Math.sqrt(invA), ry = Math.sqrt(invC);
    const a = Math.max(rx, ry), b = Math.min(rx, ry);
    const c = Math.sqrt(a * a - b * b);
    const e = c / a;
    const horiz = rx >= ry;
    const foci = horiz ? [{ x: h - c, y: k }, { x: h + c, y: k }] : [{ x: h, y: k - c }, { x: h, y: k + c }];
    const vertices = horiz ? [{ x: h - a, y: k }, { x: h + a, y: k }] : [{ x: h, y: k - a }, { x: h, y: k + a }];
    return {
      kind: 'Ellipse',
      center: { x: h, y: k },
      foci,
      vertices,
      eccentricity: e,
      summary: `Ellipse · Center (${fmt(h)}, ${fmt(k)}), Foci (${fmt(foci[0].x)}, ${fmt(foci[0].y)}) & (${fmt(foci[1].x)}, ${fmt(foci[1].y)}), e = ${fmt(e)}`,
    };
  }

  if (invA * invC < 0) {
    const horiz = invA > 0;
    const a = Math.sqrt(Math.abs(horiz ? invA : invC));
    const b = Math.sqrt(Math.abs(horiz ? invC : invA));
    const c = Math.sqrt(a * a + b * b);
    const e = c / a;
    const foci = horiz ? [{ x: h - c, y: k }, { x: h + c, y: k }] : [{ x: h, y: k - c }, { x: h, y: k + c }];
    const vertices = horiz ? [{ x: h - a, y: k }, { x: h + a, y: k }] : [{ x: h, y: k - a }, { x: h, y: k + a }];
    const slope = horiz ? b / a : a / b;
    const asymptotes = `y = ${fmt(k)} ± ${fmt(slope)}(x - ${fmt(h)})`;
    return {
      kind: 'Hyperbola',
      center: { x: h, y: k },
      foci,
      vertices,
      eccentricity: e,
      asymptotes,
      summary: `Hyperbola · Center (${fmt(h)}, ${fmt(k)}), e = ${fmt(e)}, Asymptotes ${asymptotes}`,
    };
  }

  throw new TypeError('Conic has no real points.');
}

export function sampleInequalityRegion(lhs, rhs, op, variables, settings, window, cols = 44, rows = 32) {
  const diffSource = `(${lhs})-(${rhs})`;
  const expr = graphExpression(diffSource, variables);
  const args = { source: diffSource, forceApproximate: true, settings, variables: { ...variables } };
  const dx = (window.xMax - window.xMin) / cols;
  const dy = (window.yMax - window.yMin) / rows;
  const grid = Array.from({ length: rows + 1 }, (_, j) => {
    const y = window.yMin + j * dy;
    return Array.from({ length: cols + 1 }, (_, i) => {
      args.variables.x = approximate(window.xMin + i * dx);
      args.variables.y = approximate(y);
      try {
        const res = calculate(args, [expr], true).result;
        return numeric(res) ? real(res) : NaN;
      } catch { return NaN; }
    });
  });
  const cells = [];
  const segments = [];
  const check = v => op === '<' ? v < 0 : op === '<=' ? v <= 0 : op === '>' ? v > 0 : v >= 0;
  const interp = (p1, p2, v1, v2) => Math.abs(v2 - v1) < 1e-14 ? (p1 + p2) / 2 : p1 + (p2 - p1) * (-v1 / (v2 - v1));
  for (let j = 0; j < rows; j++) {
    const y0 = window.yMin + j * dy, y1 = y0 + dy;
    for (let i = 0; i < cols; i++) {
      const x0 = window.xMin + i * dx, x1 = x0 + dx;
      const v00 = grid[j][i], v10 = grid[j][i + 1], v11 = grid[j + 1][i + 1], v01 = grid[j + 1][i];
      if (![v00, v10, v11, v01].every(Number.isFinite)) continue;
      const avg = (v00 + v10 + v11 + v01) / 4;
      if (check(avg)) cells.push({ x: x0, y: y0, w: dx, h: dy });
      const hits = [];
      if ((v00 < 0) !== (v10 < 0)) hits.push({ x: interp(x0, x1, v00, v10), y: y0 });
      if ((v10 < 0) !== (v11 < 0)) hits.push({ x: x1, y: interp(y0, y1, v10, v11) });
      if ((v11 < 0) !== (v01 < 0)) hits.push({ x: interp(x1, x0, v11, v01), y: y1 });
      if ((v01 < 0) !== (v00 < 0)) hits.push({ x: x0, y: interp(y1, y0, v01, v00) });
      if (hits.length >= 2) segments.push([hits[0], hits[1]]);
    }
  }
  return { cells, segments };
}
