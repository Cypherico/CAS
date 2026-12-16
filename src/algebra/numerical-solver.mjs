const opposite = (a, b) => (a < 0) !== (b < 0);
const midpoint = (a, b) => a / 2 + b / 2;

function bisect(fn, left, right) {
  const scale = Math.max(Math.abs(left.y), Math.abs(right.y));
  for (let step = 0; step < 180; step++) {
    const x = midpoint(left.x, right.x);
    if (x === left.x || x === right.x) break;
    const y = fn(x);
    if (!Number.isFinite(y)) return null;
    if (y === 0) return x;
    if (opposite(left.y, y)) right = { x, y };
    else left = { x, y };
  }
  const best = Math.abs(left.y) <= Math.abs(right.y) ? left : right;
  // Both sides must converge. A one-sided limit at a jump is not a root.
  return Math.max(Math.abs(left.y), Math.abs(right.y)) <= scale * 1e-8 ? best.x : null;
}

function improve(fn, start, lower, upper) {
  let current = start;
  for (let step = 0; step < 84; step++) {
    if (current.y === 0) return current.x;
    const h = Math.cbrt(Number.EPSILON) * Math.max(Math.abs(current.x), 1e-8);
    const a = Math.max(lower, current.x - h);
    const b = Math.min(upper, current.x + h);
    const fa = fn(a), fb = fn(b);
    if (!Number.isFinite(fa) || !Number.isFinite(fb)) return null;
    const derivative = (fb / 2 - fa / 2) / (b / 2 - a / 2);
    if (!Number.isFinite(derivative) || derivative === 0) return null;
    const x = current.x - current.y / derivative;
    if (!Number.isFinite(x) || x < lower || x > upper) return null;
    const y = fn(x);
    if (!Number.isFinite(y)) return null;
    if (y === 0) return x;
    if (opposite(y, current.y)) {
      const next = { x, y };
      return x < current.x ? bisect(fn, next, current) : bisect(fn, current, next);
    }
    const distance = Math.abs(x - current.x);
    if (distance <= Number.EPSILON * 4 * Math.max(Math.abs(x), Number.MIN_VALUE)) {
      // Require an actual residual reduction even when the iterate stalls.
      return Math.abs(y) <= Math.abs(start.y) * 1e-12 ? x : null;
    }
    if (Math.abs(y) >= Math.abs(current.y)) return null;
    current = { x, y };
  }
  return null;
}

export function numericalSolve(residualAt, { guess, lower = -Infinity, upper = Infinity } = {}) {
  if (!(lower < upper) || (guess !== undefined && (!Number.isFinite(guess) || guess < lower || guess > upper))) {
    throw new RangeError('nSolve requires ordered bounds and a finite guess within the search interval.');
  }
  const start = guess ?? Math.max(lower, Math.min(0, upper));
  const points = new Map();
  const searchPoints = new Map();
  const sample = x => {
    if (!Number.isFinite(x) || x < lower || x > upper) return NaN;
    if (!points.has(x)) points.set(x, residualAt(x));
    return points.get(x);
  };
  const verified = x => {
    if (x === null) return false;
    if (sample(x) !== 0) return true;
    const step = Math.cbrt(Number.EPSILON) * Math.max(1, Math.abs(x));
    const nearby = [Math.max(lower, x - step), Math.min(upper, x + step)].filter(point => point !== x);
    return !nearby.length || !nearby.every(point => sample(point) === 0);
  };
  const initial = sample(start);
  searchPoints.set(start, initial);
  if (Number.isFinite(initial)) {
    const nearGuess = improve(sample, { x: start, y: initial }, lower, upper);
    if (verified(nearGuess)) return nearGuess;
  }
  const scan = x => {
    if (Number.isFinite(x) && x >= lower && x <= upper) searchPoints.set(x, sample(x));
  };
  for (const bound of [lower, upper]) scan(bound);
  if (Number.isFinite(lower) && Number.isFinite(upper)) {
    for (let i = 1; i < 128; i++) {
      const weight = i / 128;
      scan(lower * (1 - weight) + upper * weight);
    }
  } else {
    const base = Math.max(1, Math.abs(start)) / 32;
    for (let step = 0; step < 120; step++) {
      const delta = base * 1.6 ** (step - 24);
      scan(start - delta);
      scan(start + delta);
    }
  }
  // Newton's derivative probes are memoized, but must not replace the
  // wider search brackets that establish convergence at machine precision.
  const ordered = Array.from(searchPoints, ([x, y]) => ({ x, y })).sort((a, b) => a.x - b.x);
  const brackets = [];
  const valleys = [];
  const refinements = [];
  for (const [index, point] of ordered.entries()) {
    const previous = ordered[index - 1], next = ordered[index + 1];
    if (!Number.isFinite(point.y)) continue;
    if (next && Number.isFinite(next.y) && opposite(point.y, next.y)) {
      brackets.push({ distance: Math.abs(midpoint(point.x, next.x) - start), run: () => bisect(sample, point, next) });
    }
    const distance = Math.abs(point.x - start);
    if (previous && next && Number.isFinite(previous.y) && Number.isFinite(next.y) &&
        Math.abs(point.y) < Math.min(Math.abs(previous.y), Math.abs(next.y))) {
      valleys.push({ distance, run: () => minimizeResidual(sample, previous.x, next.x) });
    }
    refinements.push({ distance, run: () => improve(sample, point, lower, upper) });
  }
  // Reserve trials for sign brackets even when the search samples densely around a flat starting point.
  const distance = (a, b) => a.distance - b.distance;
  const attempts = [brackets, valleys, refinements].flatMap(group => group.sort(distance).slice(0, 24)).sort(distance);
  for (const { run } of attempts) {
    const solution = run();
    if (verified(solution)) return solution;
  }
  return null;
}

function minimizeSample(fn, left, right) {
  const ratio = (Math.sqrt(5) - 1) / 2;
  let a = right - ratio * (right - left), b = left + ratio * (right - left);
  let fa = fn(a), fb = fn(b);
  for (let i = 0; i < 96 && left < a && a < b && b < right; i++) {
    if (!Number.isFinite(fa) || !Number.isFinite(fb)) return null;
    if (fa < fb) {
      right = b;
      b = a;
      fb = fa;
      a = right - ratio * (right - left);
      fa = fn(a);
    } else {
      left = a;
      a = b;
      fa = fb;
      b = left + ratio * (right - left);
      fb = fn(b);
    }
  }
  return fa <= fb ? a : b;
}

function minimizeResidual(fn, left, right) {
  const candidate = minimizeSample(x => Math.abs(fn(x)), left, right);
  if (candidate === null) return null;
  if (fn(candidate) === 0) return candidate;
  // A nonzero flat valley could be a near miss. Require the residual to
  // be within a few ULPs of a change measured locally on both sides.
  const h = 2048 * Number.EPSILON * Math.max(Math.abs(candidate), Number.MIN_VALUE);
  const slopeScale = Math.min(Math.abs(fn(candidate - h)), Math.abs(fn(candidate + h)));
  return Math.abs(fn(candidate)) <= slopeScale * 1e-5 ? candidate : null;
}

// Search a finite interval for crossings and valleys of |f|. Sampling is
// bounded, so callers must present these as candidates rather than a proof.
export function numericalRoots(residualAt, lower, upper, divisions = []) {
  if (!Number.isFinite(lower) || !Number.isFinite(upper) || lower > upper) {
    throw new RangeError('Use a finite ordered interval to search for multiple roots.');
  }
  const samples = new Map(), found = [];
  let zeroRun = false;
  const sample = x => {
    if (x < lower || x > upper) return NaN;
    if (!samples.has(x)) samples.set(x, residualAt(x));
    return samples.get(x);
  };
  const record = (x, a, b) => {
    if (x === null || !Number.isFinite(x) || x < lower || x > upper) return;
    const result = sample(x);
    if (!Number.isFinite(result)) return;
    const neighbors = [a, b].filter(t => t !== x);
    const sideValues = neighbors.map(sample).filter(Number.isFinite);
    if (result === 0 && neighbors.some(t => {
      const near = x + (t - x) / 4;
      return near !== x && sample(near) === 0;
    })) {
      zeroRun = true;
      return;
    }
    if (result !== 0 && (!sideValues.length || Math.abs(result) > Math.max(...sideValues.map(Math.abs)) * 1e-8)) return;
    if (sideValues.length && sideValues.every(y => y === 0)) return;
    found.push(x);
  };
  if (lower === upper) return { roots: sample(lower) === 0 ? [lower] : [], zeroRun };
  function subdivide(a, b, depth = 0) {
    const m = midpoint(a, b);
    if (m === a || m === b || samples.size >= 4096) return;
    const fa = sample(a), fm = sample(m), fb = sample(b);
    const finite = [fa, fm, fb].filter(Number.isFinite);
    if (depth >= 6 && !finite.length) return;
    const valley = Math.abs(fm) < Math.min(Math.abs(fa), Math.abs(fb)) * 0.75;
    const crossing = fa !== 0 && fb !== 0 && opposite(fa, fb);
    const mixedDomain = finite.length > 0 && finite.length < 3;
    if (depth < 6 || depth < 12 && (valley || crossing || mixedDomain)) {
      subdivide(a, m, depth + 1);
      subdivide(m, b, depth + 1);
    }
  }
  const boundaries = [lower, ...divisions, upper];
  for (let i = 1; i < boundaries.length; i++) subdivide(boundaries[i - 1], boundaries[i]);
  const points = [...samples].sort(([a], [b]) => a - b);
  for (const [i, point] of points.entries()) {
    const [x, y] = point, previous = points[i - 1], next = points[i + 1];
    if (!Number.isFinite(y)) continue;
    if (y === 0) {
      if (previous?.[1] === 0 || next?.[1] === 0) { zeroRun = true; continue; }
      record(x, previous?.[0] ?? x, next?.[0] ?? x);
      continue;
    }
    if (next && Number.isFinite(next[1]) && next[1] !== 0 && opposite(y, next[1])) {
      record(bisect(sample, { x, y }, { x: next[0], y: next[1] }), x, next[0]);
    }
    if (previous && next && [previous[1], next[1]].every(Number.isFinite) &&
        Math.abs(y) < Math.min(Math.abs(previous[1]), Math.abs(next[1]))) {
      // Two crossings can lie inside the same sampled valley. Minimize a
      // signed residual before taking a single Newton or tangency candidate.
      if (!opposite(previous[1], y) && !opposite(next[1], y)) {
        const turn = minimizeSample(t => Math.sign(y) * sample(t), previous[0], next[0]);
        const atTurn = turn === null ? NaN : sample(turn);
        if (Number.isFinite(atTurn) && atTurn !== 0 && opposite(y, atTurn)) {
          const center = { x: turn, y: atTurn };
          record(bisect(sample, { x: previous[0], y: previous[1] }, center), previous[0], turn);
          record(bisect(sample, center, { x: next[0], y: next[1] }), turn, next[0]);
          continue;
        }
      }
      const root = improve(sample, { x, y }, previous[0], next[0])
        ?? minimizeResidual(sample, previous[0], next[0]);
      record(root, previous[0], next[0]);
    }
  }
  found.sort((a, b) => a - b);
  const roots = found.filter((x, i) => i === 0 ||
    x - found[i - 1] > 64 * Number.EPSILON * Math.max(Math.abs(x), Math.abs(found[i - 1]), Number.MIN_VALUE));
  return { roots, zeroRun };
}

// A single uniform grid across a wide interval loses resolution near zero.
// Search nested scales using the same candidate checks and sampling budget.
export function numericalRootsAcrossScales(residual) {
  const radii = Array.from({ length: 11 }, (_, i) => 8 ** (i - 2));
  const limit = radii.pop();
  const divisions = [...radii.map(x => -x).reverse(), 0, ...radii];
  return numericalRoots(residual, -limit, limit, divisions);
}
