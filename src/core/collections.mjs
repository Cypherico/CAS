import { approximate, exact, integer, numeric, real } from './numbers.mjs';
import { combine, constant, list, makeComplex, operation, squareRoot, truth, undefValue, zero } from './values.mjs';

export const collectionCommands = {
  augment: [2], charpoly: [2], colaugment: [2], coldim: [1], colnorm: [1], count: [1], crossp: [2], cumulativesum: [1],
  corrmat: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20], deltalist: [1], delvoid: [1], det: [1, 2], diag: [1], dim: [1], dotp: [2], eigvc: [1], eigvl: [1], frequency: [2], identity: [1], isvoid: [1], listtomat: [1, 2], lu: [1], mattolist: [1], norm: [1], qr: [1], rank: [1], trace: [1],
  max: [1, 2], mean: [1, 2], median: [1, 2], min: [1, 2], mrow: [3], mrowadd: [4], newlist: [1], newmat: [2],
  product: [1, 2, 3], ref: [1, 2], rotate: [1, 2], rowadd: [3], rowdim: [1], rownorm: [1], rowswap: [3], rref: [1, 2], svd: [1],
  shift: [1, 2], simult: [2, 3], stdevpop: [1, 2], stdevsamp: [1, 2],
  submat: [1, 2, 3, 4, 5], sum: [1, 2, 3], unitv: [1], varpop: [1, 2], varsamp: [1, 2],
};
export const collectionLabels = {
  charpoly: 'charPoly', colaugment: 'colAugment', coldim: 'colDim', colnorm: 'colNorm', crossp: 'crossP', cumulativesum: 'cumulativeSum',
  corrmat: 'corrMat', deltalist: 'ΔList', delvoid: 'delVoid', dotp: 'dotP', eigvc: 'eigVc', eigvl: 'eigVl', isvoid: 'isVoid', listtomat: 'list►mat', mattolist: 'mat►list', mrow: 'mRow', mrowadd: 'mRowAdd', newlist: 'newList', newmat: 'newMat',
  rowadd: 'rowAdd', rowdim: 'rowDim', rownorm: 'rowNorm', rowswap: 'rowSwap', stdevpop: 'stDevPop', stdevsamp: 'stDevSamp',
  submat: 'subMat', unitv: 'unitV', varpop: 'varPop', varsamp: 'varSamp',
};

const zeroValue = exact(0n), oneValue = exact(1n);
const dimensionLimit = 64, cellLimit = 512, listLimit = 128;
const dimensionError = () => { throw new RangeError('Matrix dimensions do not match.'); };
const isMatrix = value => value?.type === 'matrix';
const isList = value => value?.type === 'list';
const isScalar = value => value && !['list', 'matrix', 'string'].includes(value.type);

export function matrix(rows) {
  const width = rows[0]?.length;
  if (!width || rows.some(row => row.length !== width)) throw new RangeError('A matrix must have equally sized nonempty rows.');
  if (rows.length > dimensionLimit || width > dimensionLimit || rows.length * width > cellLimit) {
    throw new RangeError('Matrix exceeds the size limit.');
  }
  if (rows.some(row => row.some(value => !isScalar(value)))) throw new TypeError('Matrix entries must be scalar expressions.');
  return { type: 'matrix', rows };
}

export function collectionElement(value, indices) {
  function indexOf(index, length) {
    const position = integer(index);
    if (position < 1n || position > BigInt(length)) throw new RangeError('Index is outside the collection bounds.');
    return Number(position - 1n);
  }
  if (value.type === 'list' && indices.length === 1) return value.items[indexOf(indices[0], value.items.length)];
  if (value.type === 'matrix' && (indices.length === 1 || indices.length === 2)) {
    const row = value.rows[indexOf(indices[0], value.rows.length)];
    return indices.length === 1 ? matrix([row]) : row[indexOf(indices[1], row.length)];
  }
  throw new TypeError('Use list[index], matrix[row], or matrix[row,column].');
}

function rowsOf(value) {
  if (!isMatrix(value)) throw new TypeError('Expected a matrix.');
  return value.rows;
}

function squareRows(value) {
  const rows = rowsOf(value);
  if (rows.length !== rows[0].length) throw new RangeError('Expected a square matrix.');
  return rows;
}

const quantity = value => exact(BigInt(value));
const add = (a, b) => combine('+', a, b);
const sub = (a, b) => combine('-', a, b);
const mul = (a, b) => combine('*', a, b);
const div = (a, b) => combine('/', a, b);
const neg = value => mul(exact(-1n), value);
const abs = value => numeric(value) && real(value) < 0 ? neg(value) : value;
const columns = rows => rows[0].map((_, col) => rows.map(row => row[col]));
const identityRows = size => Array.from({ length: size }, (_, row) =>
  Array.from({ length: size }, (_, col) => row === col ? oneValue : zeroValue));

function within(value, limit, label) {
  const size = integer(value);
  if (size < 1n || size > BigInt(limit)) throw new RangeError(label + ' must be between 1 and ' + limit + '.');
  return Number(size);
}

function conjugate(value) {
  if (value.type === 'constant' && value.name === 'i') return neg(constant('i'));
  if (value.type === 'operation' && ['+', '-', '*', '/', '^'].includes(value.op)) {
    if (value.op === '^' && (value.right.type !== 'exact' || value.right.d !== '1')) {
      throw new TypeError('Conjugation of fractional or symbolic powers is unsupported.');
    }
    return combine(value.op, conjugate(value.left), conjugate(value.right));
  }
  if (numeric(value) || ['symbol', 'constant'].includes(value.type)) return value;
  if (value.type === 'function' && value.args.every(arg => numeric(arg) || arg.type === 'symbol')) {
    // Known real-domain functions preserve their value when their inputs are real.
    return value;
  }
  throw new TypeError('Conjugation of this matrix entry is unsupported.');
}

export function transposeMatrix(value) {
  return matrix(columns(rowsOf(value)).map(row => row.map(conjugate)));
}

function matrixProduct(a, b) {
  if (a[0].length !== b.length) dimensionError();
  if (a.length * b[0].length > cellLimit) throw new RangeError('Matrix exceeds the size limit.');
  if (a.some(row => row.some(value => !numeric(value))) || b.some(row => row.some(value => !numeric(value)))) {
    let remaining = 4096;
    function count(value, repetitions) {
      remaining -= repetitions;
      if (remaining < 0) throw new RangeError('Symbolic matrix product exceeds the expression size limit.');
      if (value.type === 'operation') {
        count(value.left, repetitions);
        count(value.right, repetitions);
      }
      for (const argument of value.args ?? []) count(argument, repetitions);
    }
    for (const row of a) for (const value of row) count(value, b[0].length);
    for (const row of b) for (const value of row) count(value, a.length);
  }
  const transposed = columns(b);
  return a.map(row => transposed.map(col => row.reduce((sum, v, i) => add(sum, mul(v, col[i])), zeroValue)));
}

export function matrixArithmetic(op, left, right) {
  const a = isMatrix(left) ? left.rows : null;
  const b = isMatrix(right) ? right.rows : null;
  const relation = ['=', '≠', '<', '≤', '>', '≥'].includes(op);
  const dotted = ['.+', '.-', '.*', './', '.^'].includes(op);
  if (a && b) {
    if (op === '*') return matrix(matrixProduct(a, b));
    if (op !== '+' && op !== '-' && !dotted && !relation) throw new TypeError('Unsupported matrix operator.');
    if (a.length !== b.length || a[0].length !== b[0].length) dimensionError();
    return matrix(a.map((row, i) => row.map((value, j) => combine(dotted ? op[1] : op, value, b[i][j]))));
  }
  const scalar = a ? right : left;
  if (!isScalar(scalar)) throw new TypeError('Expected a matrix or scalar expression.');
  if (op === '^' && a) {
    const rows = squareRows(left);
    let exponent = integer(right);
    if (exponent > 256n || exponent < -256n) throw new RangeError('Matrix exponent exceeds the size limit.');
    let power = exponent < 0n ? invert(rows) : rows;
    if (exponent < 0n) exponent = -exponent;
    let product = identityRows(rows.length);
    while (exponent > 0n) {
      if (exponent % 2n) product = matrixProduct(product, power);
      exponent /= 2n;
      if (exponent) power = matrixProduct(power, power);
    }
    return matrix(product);
  }
  if (op === '+' || op === '-') {
    const rows = squareRows(a ? left : right);
    return matrix(rows.map((row, i) => row.map((value, j) => {
      const adjustment = i === j ? scalar : zeroValue;
      return a ? combine(op, value, adjustment) : combine(op, adjustment, value);
    })));
  }
  if (op !== '*' && !(op === '/' && a) && !dotted) throw new TypeError('Unsupported matrix and scalar operator.');
  return matrix((a ?? b).map(row => row.map(value =>
    combine(dotted ? op[1] : op, a ? value : scalar, a ? scalar : value))));
}

function norm(rows) {
  return rows.map(row => row.map(abs).reduce(add, zeroValue)).reduce((a, b) => combine('>', b, a).value ? b : a, zeroValue);
}

function frobenius(items, forceApproximate) {
  if (!items.every(numeric)) throw new TypeError('Expected real numeric matrix entries.');
  if (forceApproximate || items.some(value => value.type === 'approximate')) {
    return approximate(Math.hypot(...items.map(real)));
  }
  return squareRoot(items.reduce((sum, value) => add(sum, mul(value, value)), zeroValue));
}

function numericalRows(rows, tolerance, forceApproximate) {
  if (rows.some(row => row.some(value => !numeric(value)))) throw new TypeError('Expected real numeric matrix entries.');
  const floating = forceApproximate || rows.some(row => row.some(value => value.type === 'approximate'));
  if (!floating) return { copy: rows.map(row => [...row]), isSmall: zero, z: zeroValue, u: oneValue };
  if (tolerance && (!numeric(tolerance) || real(tolerance) < 0)) throw new RangeError('Expected a nonnegative matrix tolerance.');
  const scale = 5e-14 * Math.max(rows.length, rows[0].length);
  const cutoff = tolerance ? real(tolerance)
    : Math.max(...rows.map(row => row.reduce((sum, value) => sum + scale * Math.abs(real(value)), 0)));
  const isSmall = value => zero(value) || Math.abs(real(value)) < cutoff;
  const z = approximate(0), u = approximate(1);
  return { copy: rows.map(row => row.map(value => isSmall(value) ? z : approximate(real(value)))), isSmall, z, u };
}

function eliminate(rows, { reduced = false, determinant = false, tolerance, forceApproximate = false, rhs }) {
  const floating = forceApproximate || Boolean(rhs?.some(row => row.some(value => value.type === 'approximate')));
  const { copy, isSmall, z, u } = numericalRows(rows, tolerance, floating);
  const width = rows[0].length;
  if (rhs) rhs.forEach((row, index) => copy[index].push(...row.map(value => {
    if (!numeric(value)) throw new TypeError('Expected real numeric matrix entries.');
    if (tolerance && isSmall(value)) return z;
    return z.type === 'approximate' ? approximate(real(value)) : value;
  })));
  const resultWidth = copy[0].length;
  let pivot = 0;
  let product = u;
  for (let col = 0; col < width && pivot < copy.length; col++) {
    let next = -1;
    for (let i = pivot; i < copy.length; i++) {
      if (!isSmall(copy[i][col]) && (next < 0 ||
        (z.type === 'approximate' && Math.abs(real(copy[i][col])) > Math.abs(real(copy[next][col]))))) next = i;
    }
    if (next < 0) {
      for (let i = pivot; i < copy.length; i++) copy[i][col] = z;
      continue;
    }
    if (next !== pivot) {
      [copy[pivot], copy[next]] = [copy[next], copy[pivot]];
      if (determinant) product = neg(product);
    }
    const divisor = copy[pivot][col];
    if (determinant) product = mul(product, divisor);
    for (let j = col + 1; j < resultWidth; j++) copy[pivot][j] = div(copy[pivot][j], divisor);
    copy[pivot][col] = u;
    for (let i = reduced ? 0 : pivot + 1; i < copy.length; i++) {
      if (i === pivot) continue;
      const factor = copy[i][col];
      if (!(i < pivot ? zero(factor) : isSmall(factor))) {
        for (let j = col + 1; j < resultWidth; j++) {
          copy[i][j] = sub(copy[i][j], mul(factor, copy[pivot][j]));
        }
      }
      copy[i][col] = z;
    }
    pivot++;
  }
  return { copy, pivots: pivot, product, z };
}

function invert(rows) {
  const { copy, pivots } = eliminate(rows, { reduced: true, rhs: identityRows(rows.length) });
  if (pivots < rows.length) throw new RangeError('Matrix is singular.');
  return copy.map(row => row.slice(rows.length));
}

function vectorItems(value) {
  if (isList(value)) return { items: value.items, orientation: 'list' };
  const rows = rowsOf(value);
  if (rows.length === 1) return { items: rows[0], orientation: 'row' };
  if (rows[0].length === 1) return { items: rows.flat(), orientation: 'column' };
  throw new TypeError('Expected a row or column vector.');
}

function vectorProduct(name, a, b) {
  const left = vectorItems(a), right = vectorItems(b);
  const p = left.items, q = right.items;
  if (p.length !== q.length) dimensionError();
  if (left.orientation !== right.orientation) throw new TypeError('Expected two lists or two vectors of the same orientation.');
  if (name === 'dotp') return p.reduce((sum, value, i) => add(sum, mul(value, q[i])), zeroValue);
  if (![2, 3].includes(p.length)) throw new RangeError('Cross product requires two matched 2D or 3D vectors.');
  const [x, y, z = zeroValue] = p;
  const [u, v, w = zeroValue] = q;
  const output = [sub(mul(y, w), mul(z, v)), sub(mul(z, u), mul(x, w)), sub(mul(x, v), mul(y, u))];
  return left.orientation === 'list' ? list(output) : matrix(left.orientation === 'row' ? [output] : output.map(value => [value]));
}

function range(length, start, end) {
  const first = start === undefined ? 0 : within(start, length, 'Start index') - 1;
  const last = end === undefined ? length : within(end, length, 'End index');
  if (first >= last && length !== 0) throw new RangeError('End index precedes start index.');
  return [first, last];
}

function aggregate(name, value, start, end) {
  const op = name === 'sum' ? add : mul;
  const initial = name === 'sum' ? zeroValue : oneValue;
  const fold = items => items.reduce(op, initial);
  if (isList(value)) return fold(value.items.slice(...range(value.items.length, start, end)));
  const rows = rowsOf(value);
  const selected = rows.slice(...range(rows.length, start, end));
  return matrix([columns(selected).map(fold)]);
}

function descriptive(name, value, frequencies, forceApproximate) {
  const summarize = (items, weights) => {
    if (weights && weights.length !== items.length) throw new RangeError('Frequencies must match the size of the data.');
    if (items.some(item => !numeric(item))) throw new TypeError('Expected real numeric data.');
    const weightedPairs = items.map((item, i) => {
      const count = weights ? integer(weights[i]) : 1n;
      if (count < 0n) throw new RangeError('Frequencies must be nonnegative integers.');
      return { item, count };
    }).filter(({ count }) => count !== 0n);
    const total = weightedPairs.reduce((sum, { count }) => sum + count, 0n);
    const dispersion = name !== 'mean' && name !== 'median';
    if (!total || (dispersion && (items.length < 2 || total < 2n))) throw new RangeError('Insufficient observations.');

    if (name === 'median') {
      weightedPairs.sort((left, right) => combine('<', left.item, right.item).value ? -1
        : combine('>', left.item, right.item).value ? 1 : 0);
      const leftRank = (total + 1n) / 2n;
      const rightRank = 1n + total / 2n;
      let cumulative = 0n;
      let left;
      for (const { item, count } of weightedPairs) {
        cumulative += count;
        if (cumulative >= leftRank) left ??= item;
        if (cumulative >= rightRank) {
          if (left === item) return item;
          if (left.type === 'approximate' || item.type === 'approximate') {
            return approximate(real(left) / 2 + real(item) / 2);
          }
          return div(add(left, item), exact(2n));
        }
      }
    }

    const stdev = name.startsWith('stdev');
    const sample = name.endsWith('samp');
    const denom = sample ? total - 1n : total;
    if (forceApproximate || weightedPairs.some(({ item }) => item.type === 'approximate')) {
      const scale = Math.max(...weightedPairs.map(({ item }) => Math.abs(real(item))));
      if (scale === 0) return approximate(0);
      // Subtract a common origin when possible to preserve the spread of close data.
      const origin = real(weightedPairs[0].item);
      const data = weightedPairs.map(({ item, count }) => {
        const x = real(item);
        const difference = x - origin;
        const offset = Number.isFinite(difference) ? difference / scale : x / scale - origin / scale;
        return { offset, weight: Number(count) / Number(total) };
      });
      const center = data.reduce((sum, { offset, weight }) => sum + weight * offset, 0);
      if (!dispersion) {
        const mean = data.reduce((sum, { weight }, i) => sum + weight * (real(weightedPairs[i].item) / scale), 0);
        return approximate(Math.max(-1, Math.min(1, mean)) * scale);
      }
      const variance = data.reduce((sum, { offset, weight }) => sum + weight * (offset - center) ** 2, 0)
        * (Number(total) / Number(denom));
      const standardDeviation = Math.sqrt(variance) * scale;
      return approximate(stdev ? standardDeviation : standardDeviation ** 2);
    }
    const mean = div(weightedPairs.reduce((sum, { item, count }) => add(sum, mul(item, quantity(count))), zeroValue), quantity(total));
    if (!dispersion) return mean;
    const squaredDeviations = weightedPairs.reduce((sum, { item, count }) => {
      const deviation = sub(item, mean);
      return add(sum, mul(quantity(count), mul(deviation, deviation)));
    }, zeroValue);
    const variance = div(squaredDeviations, quantity(denom));
    return stdev ? squareRoot(variance) : variance;
  };
  if (isList(value)) {
    if (frequencies && !isList(frequencies)) throw new TypeError('Expected a frequency list.');
    return summarize(value.items, frequencies?.items);
  }
  if (name === 'varpop') throw new TypeError('varPop requires a list.');
  const rows = rowsOf(value);
  const frequencyRows = frequencies ? rowsOf(frequencies) : null;
  if (frequencyRows && (frequencyRows.length !== rows.length || frequencyRows[0].length !== rows[0].length)) dimensionError();
  const frequencyColumns = frequencyRows ? columns(frequencyRows) : null;
  return matrix([columns(rows).map((col, i) => summarize(col, frequencyColumns?.[i]))]);
}


function realEigenvaluesQR(rows) {
  const n = rows.length;
  const H = rows.map(row => row.map(real));
  // Reduce to upper Hessenberg via Householder reflections
  for (let k = 0; k < n - 2; k++) {
    let norm = 0;
    for (let i = k + 1; i < n; i++) norm += H[i][k] ** 2;
    norm = Math.sqrt(norm);
    if (norm === 0) continue;
    const alpha = H[k + 1][k] >= 0 ? -norm : norm;
    const v = Array(n).fill(0);
    v[k + 1] = H[k + 1][k] - alpha;
    for (let i = k + 2; i < n; i++) v[i] = H[i][k];
    const vNormSq = v.reduce((s, x) => s + x * x, 0);
    if (vNormSq === 0) continue;
    for (let j = k; j < n; j++) {
      let dot = 0;
      for (let i = k + 1; i < n; i++) dot += v[i] * H[i][j];
      const scale = 2 * dot / vNormSq;
      for (let i = k + 1; i < n; i++) H[i][j] -= scale * v[i];
    }
    for (let i = 0; i < n; i++) {
      let dot = 0;
      for (let j = k + 1; j < n; j++) dot += H[i][j] * v[j];
      const scale = 2 * dot / vNormSq;
      for (let j = k + 1; j < n; j++) H[i][j] -= scale * v[j];
    }
  }
  const eigs = [];
  let m = n;
  let iter = 0;
  while (m > 0 && iter < 400) {
    iter++;
    if (m === 1) {
      eigs.push([H[0][0], 0]);
      break;
    }
    const tol = 1e-12 * (Math.abs(H[m - 2][m - 2]) + Math.abs(H[m - 1][m - 1]) + 1);
    if (Math.abs(H[m - 1][m - 2]) <= tol) {
      eigs.push([H[m - 1][m - 1], 0]);
      m--;
      iter = 0;
      continue;
    }
    if (m === 2 || Math.abs(H[m - 2][m - 3]) <= 1e-12 * (Math.abs(H[m - 3][m - 3]) + Math.abs(H[m - 2][m - 2]) + 1)) {
      const a = H[m - 2][m - 2], b = H[m - 2][m - 1], c = H[m - 1][m - 2], d = H[m - 1][m - 1];
      const tr = a + d, det = a * d - b * c;
      const disc = tr * tr - 4 * det;
      if (disc >= 0) {
        const s = Math.sqrt(disc);
        eigs.push([(tr + s) / 2, 0], [(tr - s) / 2, 0]);
      } else {
        const s = Math.sqrt(-disc);
        eigs.push([tr / 2, s / 2], [tr / 2, -s / 2]);
      }
      m -= 2;
      iter = 0;
      continue;
    }
    // Wilkinson shift on bottom 2x2
    const a = H[m - 2][m - 2], b = H[m - 2][m - 1], c = H[m - 1][m - 2], d = H[m - 1][m - 1];
    const tr = a + d, det = a * d - b * c;
    const disc = tr * tr - 4 * det;
    let shift = d;
    if (disc >= 0) {
      const s = Math.sqrt(disc);
      const l1 = (tr + s) / 2, l2 = (tr - s) / 2;
      shift = Math.abs(l1 - d) < Math.abs(l2 - d) ? l1 : l2;
    }
    for (let i = 0; i < m; i++) H[i][i] -= shift;
    const cs = [], sn = [];
    for (let i = 0; i < m - 1; i++) {
      const r = Math.hypot(H[i][i], H[i + 1][i]);
      if (r === 0) { cs.push(1); sn.push(0); continue; }
      const cVal = H[i][i] / r, sVal = H[i + 1][i] / r;
      cs.push(cVal); sn.push(sVal);
      for (let j = i; j < m; j++) {
        const t1 = cVal * H[i][j] + sVal * H[i + 1][j];
        const t2 = -sVal * H[i][j] + cVal * H[i + 1][j];
        H[i][j] = t1; H[i + 1][j] = t2;
      }
    }
    for (let i = 0; i < m - 1; i++) {
      const cVal = cs[i], sVal = sn[i];
      for (let j = 0; j <= Math.min(m - 1, i + 2); j++) {
        const t1 = cVal * H[j][i] + sVal * H[j][i + 1];
        const t2 = -sVal * H[j][i] + cVal * H[j][i + 1];
        H[j][i] = t1; H[j][i + 1] = t2;
      }
    }
    for (let i = 0; i < m; i++) H[i][i] += shift;
  }
  return eigs;
}

function eigenvaluesOf(rows, forceApproximate) {
  if (rows.some(row => row.some(v => !numeric(v)))) throw new TypeError('Expected real numeric matrix entries.');
  const n = rows.length;
  if (n === 1) return [forceApproximate ? approximate(real(rows[0][0])) : rows[0][0]];
  if (n === 2 && !forceApproximate && rows.every(r => r.every(v => v.type === 'exact'))) {
    const tr = add(rows[0][0], rows[1][1]);
    const det = sub(mul(rows[0][0], rows[1][1]), mul(rows[0][1], rows[1][0]));
    const disc = sub(mul(tr, tr), mul(exact(4n), det));
    const two = exact(2n);
    if (real(disc) >= 0) {
      const s = squareRoot(disc);
      if (s.type === 'exact') return [div(add(tr, s), two), div(sub(tr, s), two)].sort((a, b) => real(b) - real(a));
    } else {
      const s = squareRoot(neg(disc));
      const rePart = div(tr, two), imPart = div(s, two);
      return [makeComplex(rePart, imPart), makeComplex(rePart, neg(imPart))];
    }
  }
  const eigs = realEigenvaluesQR(rows).map(([re, im]) => [Math.abs(re) < 1e-12 ? 0 : re, Math.abs(im) < 1e-12 ? 0 : im]);
  eigs.sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  return eigs.map(([re, im]) => im === 0 ? approximate(re) : makeComplex(approximate(re), approximate(im)));
}

function nullVector(A) {
  const n = A.length;
  const M = A.map(row => [...row]);
  let pivotRow = 0;
  const pivotCols = [];
  const scale = Math.max(1, ...M.flat().map(Math.abs));
  for (let col = 0; col < n && pivotRow < n; col++) {
    let best = pivotRow;
    for (let r = pivotRow + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[best][col])) best = r;
    }
    if (Math.abs(M[best][col]) <= 1e-10 * scale) continue;
    [M[pivotRow], M[best]] = [M[best], M[pivotRow]];
    const divVal = M[pivotRow][col];
    for (let j = col; j < n; j++) M[pivotRow][j] /= divVal;
    for (let r = 0; r < n; r++) {
      if (r === pivotRow) continue;
      const f = M[r][col];
      for (let j = col; j < n; j++) M[r][j] -= f * M[pivotRow][j];
    }
    pivotCols.push(col);
    pivotRow++;
  }
  const freeCol = Array.from({ length: n }, (_, i) => i).find(c => !pivotCols.includes(c)) ?? n - 1;
  const vec = Array(n).fill(0);
  vec[freeCol] = 1;
  pivotCols.forEach((col, r) => { vec[col] = -M[r][freeCol]; });
  const len = Math.hypot(...vec);
  return vec.map(v => Math.abs(v / len) < 1e-12 ? 0 : v / len);
}

export function calculateCollection(name, args, { approximate: forceApproximate = false } = {}) {
  const [a, b, c, d, e] = args;
  switch (name) {
    case 'augment': {
      if (isList(a) && isList(b)) {
        if (a.items.length + b.items.length > listLimit) throw new RangeError('List exceeds the size limit.');
        return list([...a.items, ...b.items]);
      }
      const left = rowsOf(a), right = rowsOf(b);
      if (left.length !== right.length) dimensionError();
      return matrix(left.map((row, i) => [...row, ...right[i]]));
    }
    case 'colaugment': {
      const top = rowsOf(a), bottom = rowsOf(b);
      if (top[0].length !== bottom[0].length) dimensionError();
      return matrix([...top, ...bottom]);
    }
    case 'dim':
      if (isList(a)) return quantity(a.items.length);
      if (a.type === 'string') return quantity(Array.from(a.value).length);
      return list([quantity(rowsOf(a).length), quantity(a.rows[0].length)]);
    case 'rowdim': return quantity(rowsOf(a).length);
    case 'coldim': return quantity(rowsOf(a)[0].length);
    case 'diag': {
      if (isMatrix(a) && a.rows.length > 1 && a.rows[0].length > 1) {
        return matrix([squareRows(a).map((row, i) => row[i])]);
      }
      const { items } = vectorItems(a);
      return matrix(items.map((value, i) => items.map((_, j) => i === j ? value : zeroValue)));
    }
    case 'dotp':
    case 'crossp': return vectorProduct(name, a, b);
    case 'identity': return matrix(identityRows(within(a, dimensionLimit, 'Identity dimension')));
    case 'listtomat': {
      if (!isList(a) || a.items.length === 0) throw new TypeError('Expected a nonempty list.');
      const width = b ? within(b, dimensionLimit, 'Elements per row') : a.items.length;
      const height = Math.ceil(a.items.length / width);
      return matrix(Array.from({ length: height }, (_, i) =>
        Array.from({ length: width }, (_, j) => a.items[i * width + j] ?? zeroValue)));
    }
    case 'mattolist': {
      const rows = rowsOf(a);
      if (rows.length * rows[0].length > listLimit) throw new RangeError('List exceeds the size limit.');
      return list(rows.flat());
    }
    case 'newlist': return list(Array(within(a, listLimit, 'List dimension')).fill(zeroValue));
    case 'newmat': {
      const height = within(a, dimensionLimit, 'Number of rows');
      const width = within(b, dimensionLimit, 'Number of columns');
      return matrix(Array.from({ length: height }, () => Array(width).fill(zeroValue)));
    }
    case 'norm': return frobenius(rowsOf(a).flat(), forceApproximate);
    case 'unitv': {
      const rows = rowsOf(a);
      const { items } = vectorItems(a);
      if (items.every(numeric) && (forceApproximate || items.some(value => value.type === 'approximate'))) {
        const scale = Math.max(...items.map(value => Math.abs(real(value))));
        if (!scale) throw new RangeError('A zero vector has no unit direction.');
        const denominator = Math.hypot(...items.map(value => real(value) / scale));
        return matrix(rows.map(row => row.map(value => approximate((real(value) / scale) / denominator))));
      }
      const normValue = frobenius(items, forceApproximate);
      if (zero(normValue)) throw new RangeError('A zero vector has no unit direction.');
      return matrix(rows.map(row => row.map(value => zero(value) ? value : div(value, normValue))));
    }
    case 'det': {
      const rows = squareRows(a);
      if (rows.length <= 2 && rows.some(row => row.some(value => !numeric(value)))) {
        return rows.length === 1 ? rows[0][0] : sub(mul(rows[0][0], rows[1][1]), mul(rows[0][1], rows[1][0]));
      }
      const { pivots, product, z } = eliminate(rows, { determinant: true, tolerance: b, forceApproximate });
      return pivots === rows.length ? product : z;
    }
    case 'ref':
    case 'rref': return matrix(eliminate(rowsOf(a), { reduced: name === 'rref', tolerance: b, forceApproximate }).copy);
    case 'simult': {
      const rows = squareRows(a), rhs = rowsOf(b);
      if (rows.length !== rhs.length) dimensionError();
      const { copy, pivots } = eliminate(rows, { reduced: true, tolerance: c, forceApproximate, rhs });
      if (pivots < rows.length) throw new RangeError('Matrix is singular.');
      return matrix(copy.map(row => row.slice(rows.length)));
    }
    case 'rownorm':
    case 'colnorm': {
      const rows = rowsOf(a);
      if (rows.some(row => row.some(value => !numeric(value)))) throw new TypeError('Expected real numeric matrix entries.');
      return norm(name === 'rownorm' ? rows : columns(rows));
    }
    case 'rowadd':
    case 'rowswap': {
      const rows = [...rowsOf(a)];
      const first = within(b, rows.length, 'Row index') - 1;
      const second = within(c, rows.length, 'Row index') - 1;
      if (name === 'rowswap') [rows[first], rows[second]] = [rows[second], rows[first]];
      else rows[second] = rows[first].map((value, col) => add(value, rows[second][col]));
      return matrix(rows);
    }
    case 'mrow':
    case 'mrowadd': {
      if (!isScalar(a)) throw new TypeError('Expected a scalar row multiplier.');
      const rows = [...rowsOf(b)];
      const source = within(c, rows.length, 'Row index') - 1;
      const output = d ? within(d, rows.length, 'Row index') - 1 : source;
      rows[output] = rows[source].map((value, j) => d ? add(mul(a, value), rows[output][j]) : mul(a, value));
      return matrix(rows);
    }
    case 'submat': {
      const rows = rowsOf(a);
      const rowRange = range(rows.length, b, d), columnRange = range(rows[0].length, c, e);
      return matrix(rows.slice(...rowRange).map(row => row.slice(...columnRange)));
    }
    case 'sum':
    case 'product': return aggregate(name, a, b, c);
    case 'mean':
    case 'median':
    case 'stdevpop':
    case 'stdevsamp':
    case 'varpop':
    case 'varsamp': return descriptive(name, a, b, forceApproximate);
    case 'cumulativesum': {
      const cumulative = items => {
        let sum = zeroValue;
        return items.map(value => (sum = add(sum, value)));
      };
      return isList(a) ? list(cumulative(a.items)) : matrix(columns(columns(rowsOf(a)).map(cumulative)));
    }
    case 'deltalist': {
      if (!isList(a)) throw new TypeError('Expected a list.');
      return list(a.items.slice(1).map((item, i) => sub(item, a.items[i])));
    }
    case 'shift':
    case 'rotate': {
      if (!isList(a)) throw new TypeError('Expected a list.');
      const len = a.items.length;
      const n = b ? Number(integer(b)) : -1;
      if (!len) return list([]);
      if (name === 'rotate') {
        const k = ((n % len) + len) % len;
        return list([...a.items.slice(len - k), ...a.items.slice(0, len - k)]);
      }
      if (Math.abs(n) >= len) return list(Array(len).fill(undefValue()));
      if (n >= 0) return list([...Array(n).fill(undefValue()), ...a.items.slice(0, len - n)]);
      return list([...a.items.slice(-n), ...Array(-n).fill(undefValue())]);
    }
    case 'count': {
      const items = isList(a) ? a.items : rowsOf(a).flat();
      return quantity(items.filter(item => item.type !== 'void' && item.type !== 'undef').length);
    }
    case 'frequency': {
      if (!isList(a) || !isList(b)) throw new TypeError('frequency expects two lists.');
      if (a.items.some(item => !numeric(item)) || b.items.some(item => !numeric(item))) {
        throw new TypeError('frequency expects real numeric lists.');
      }
      const bins = b.items.map(real);
      for (let i = 1; i < bins.length; i++) {
        if (bins[i] < bins[i - 1]) throw new RangeError('Bin boundaries must be nondecreasing.');
      }
      const counts = Array(bins.length + 1).fill(0n);
      for (const item of a.items) {
        const x = real(item);
        const idx = bins.findIndex(bound => x <= bound);
        counts[idx === -1 ? bins.length : idx]++;
      }
      return list(counts.map(c => exact(c)));
    }
    case 'min':
    case 'max': {
      const pick = (x, y) => {
        if (!numeric(x) || !numeric(y)) throw new TypeError('Expected real numeric values.');
        const takeSecond = name === 'min' ? combine('<', y, x).value : combine('>', y, x).value;
        return takeSecond ? y : x;
      };
      if (!b) {
        if (isList(a)) {
          if (!a.items.length) throw new RangeError('Expected a nonempty list.');
          return a.items.reduce(pick);
        }
        return matrix([columns(rowsOf(a)).map(col => col.reduce(pick))]);
      }
      if (isList(a) && isList(b)) {
        if (a.items.length !== b.items.length) dimensionError();
        return list(a.items.map((item, i) => pick(item, b.items[i])));
      }
      if (isMatrix(a) && isMatrix(b)) {
        const ra = rowsOf(a), rb = rowsOf(b);
        if (ra.length !== rb.length || ra[0].length !== rb[0].length) dimensionError();
        return matrix(ra.map((row, i) => row.map((item, j) => pick(item, rb[i][j]))));
      }
      if (isList(a)) return list(a.items.map(item => pick(item, b)));
      if (isList(b)) return list(b.items.map(item => pick(a, item)));
      if (isMatrix(a)) return matrix(rowsOf(a).map(row => row.map(item => pick(item, b))));
      if (isMatrix(b)) return matrix(rowsOf(b).map(row => row.map(item => pick(a, item))));
      return pick(a, b);
    }
    case 'eigvl': {
      const rows = squareRows(a);
      return list(eigenvaluesOf(rows, forceApproximate));
    }
    case 'eigvc': {
      const rows = squareRows(a);
      if (rows.some(row => row.some(v => !numeric(v)))) throw new TypeError('Expected real numeric matrix entries.');
      const eigs = realEigenvaluesQR(rows).map(([re, im]) => [Math.abs(re) < 1e-12 ? 0 : re, Math.abs(im) < 1e-12 ? 0 : im]);
      if (eigs.some(([, im]) => im !== 0)) throw new RangeError('eigVc requires real eigenvalues.');
      eigs.sort((x, y) => y[0] - x[0]);
      const numRows = rows.map(row => row.map(real));
      const vecs = eigs.map(([lambda]) => {
        const shifted = numRows.map((row, i) => row.map((v, j) => i === j ? v - lambda : v));
        return nullVector(shifted).map(approximate);
      });
      return matrix(columns(vecs));
    }
    case 'charpoly': {
      const rows = squareRows(a);
      if (b?.type !== 'symbol') throw new TypeError('Expected a variable name.');
      const n = rows.length;
      const coeffs = Array(n + 1).fill(zeroValue);
      coeffs[n] = oneValue;
      let m = Array.from({ length: n }, () => Array(n).fill(zeroValue));
      const id = identityRows(n);
      for (let k = 1; k <= n; k++) {
        const am = matrixProduct(rows, m);
        const ck = coeffs[n - k + 1];
        m = am.map((row, i) => row.map((val, j) => add(val, mul(ck, id[i][j]))));
        const prod = matrixProduct(rows, m);
        const trace = prod.reduce((sum, row, i) => add(sum, row[i]), zeroValue);
        coeffs[n - k] = div(neg(trace), quantity(k));
      }
      let poly = zeroValue;
      for (let i = n; i >= 0; i--) {
        if (zero(coeffs[i])) continue;
        const negative = numeric(coeffs[i]) && real(coeffs[i]) < 0;
        const mag = negative && !zero(poly) ? neg(coeffs[i]) : coeffs[i];
        const term = i === 0 ? mag : i === 1 ? mul(mag, b) : mul(mag, operation('^', b, quantity(i)));
        poly = zero(poly) ? term : negative ? sub(poly, term) : add(poly, term);
      }
      return poly;
    }
    case 'rank': {
      const rows = rowsOf(a);
      const { copy } = eliminate(rows, { reduced: true, forceApproximate });
      const r = copy.filter(row => row.some(v => !zero(v))).length;
      return quantity(r);
    }
    case 'lu': {
      const rows = squareRows(a).map(row => row.map(real));
      const n = rows.length;
      const L = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => i === j ? 1 : 0));
      const U = rows.map(r => [...r]);
      const P = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => i === j ? 1 : 0));
      for (let k = 0; k < n; k++) {
        let piv = k, maxVal = Math.abs(U[k][k]);
        for (let i = k + 1; i < n; i++) {
          if (Math.abs(U[i][k]) > maxVal) { maxVal = Math.abs(U[i][k]); piv = i; }
        }
        if (piv !== k) {
          [U[k], U[piv]] = [U[piv], U[k]];
          [P[k], P[piv]] = [P[piv], P[k]];
          for (let j = 0; j < k; j++) [L[k][j], L[piv][j]] = [L[piv][j], L[k][j]];
        }
        if (Math.abs(U[k][k]) < 1e-12) continue;
        for (let i = k + 1; i < n; i++) {
          const factor = U[i][k] / U[k][k];
          L[i][k] = factor;
          for (let j = k; j < n; j++) U[i][j] -= factor * U[k][j];
        }
      }
      const toMat = m => matrix(m.map(r => r.map(approximate)));
      return list([toMat(L), toMat(U), toMat(P)]);
    }
    case 'qr': {
      const rows = rowsOf(a).map(row => row.map(real));
      const m = rows.length, n = rows[0].length;
      const Q = Array.from({ length: m }, () => Array(n).fill(0));
      const R = Array.from({ length: n }, () => Array(n).fill(0));
      const cols = Array.from({ length: n }, (_, j) => rows.map(r => r[j]));
      for (let j = 0; j < n; j++) {
        const v = [...cols[j]];
        for (let i = 0; i < j; i++) {
          let dot = 0;
          for (let k = 0; k < m; k++) dot += Q[k][i] * v[k];
          R[i][j] = dot;
          for (let k = 0; k < m; k++) v[k] -= dot * Q[k][i];
        }
        const nrm = Math.hypot(...v);
        R[j][j] = nrm;
        if (nrm > 1e-12) {
          for (let k = 0; k < m; k++) Q[k][j] = v[k] / nrm;
        }
      }
      const toMat = mat => matrix(mat.map(r => r.map(approximate)));
      return list([toMat(Q), toMat(R)]);
    }
    case 'svd': {
      const A = rowsOf(a).map(r => r.map(real));
      const m = A.length, n = A[0].length;
      // Compute A^T * A (n x n symmetric)
      const AtA = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => A.reduce((sum, row) => sum + row[i] * row[j], 0)));
      // Jacobi eigenvalue decomposition on symmetric AtA
      const V = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => i === j ? 1 : 0));
      const D = AtA.map(r => [...r]);
      for (let iter = 0; iter < 60 * n; iter++) {
        let p = 0, q = 1, maxOff = 0;
        for (let i = 0; i < n; i++) {
          for (let j = i + 1; j < n; j++) {
            if (Math.abs(D[i][j]) > maxOff) { maxOff = Math.abs(D[i][j]); p = i; q = j; }
          }
        }
        if (maxOff < 1e-12) break;
        const app = D[p][p], aqq = D[q][q], apq = D[p][q];
        const phi = 0.5 * Math.atan2(2 * apq, aqq - app);
        const c = Math.cos(phi), s = Math.sin(phi);
        for (let i = 0; i < n; i++) {
          if (i !== p && i !== q) {
            const dip = D[i][p], diq = D[i][q];
            D[i][p] = D[p][i] = c * dip - s * diq;
            D[i][q] = D[q][i] = s * dip + c * diq;
          }
        }
        D[p][p] = c * c * app - 2 * s * c * apq + s * s * aqq;
        D[q][q] = s * s * app + 2 * s * c * apq + c * c * aqq;
        D[p][q] = D[q][p] = 0;
        for (let i = 0; i < n; i++) {
          const vip = V[i][p], viq = V[i][q];
          V[i][p] = c * vip - s * viq;
          V[i][q] = s * vip + c * viq;
        }
      }
      const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => D[j][j] - D[i][i]);
      const sigmas = order.map(i => Math.sqrt(Math.max(0, D[i][i])));
      const Vord = Array.from({ length: n }, (_, r) => order.map(c => V[r][c]));
      const S = Array.from({ length: m }, (_, i) => Array.from({ length: n }, (_, j) => i === j ? sigmas[i] : 0));
      const U = Array.from({ length: m }, () => Array(m).fill(0));
      for (let j = 0; j < Math.min(m, n); j++) {
        if (sigmas[j] > 1e-12) {
          for (let i = 0; i < m; i++) {
            U[i][j] = A[i].reduce((sum, aij, k) => sum + aij * Vord[k][j], 0) / sigmas[j];
          }
        } else {
          U[j][j] = 1;
        }
      }
      const toMat = mat => matrix(mat.map(r => r.map(approximate)));
      return list([toMat(U), toMat(S), toMat(Vord)]);
    }
    case 'trace': {
      const rows = squareRows(a);
      return rows.reduce((acc, row, i) => add(acc, row[i]), zeroValue);
    }
    case 'delvoid': {
      if (!isList(a)) throw new TypeError('delVoid requires a list.');
      return list(a.items.filter(item => item?.type !== 'void'));
    }
    case 'isvoid': {
      return truth(a?.type === 'void');
    }
    case 'corrmat': {
      let rawCols;
      if (args.length === 1 && isMatrix(a)) {
        const rows = rowsOf(a);
        if (rows.length < 2 || rows[0].length < 1) throw new RangeError('corrMat requires at least 2 observations.');
        rawCols = columns(rows);
      } else {
        if (args.length < 2 || args.length > 20 || args.some(item => !isList(item))) {
          throw new TypeError('corrMat requires a matrix or 2 to 20 lists.');
        }
        const len = args[0].items.length;
        if (len < 2 || args.some(l => l.items.length !== len)) {
          throw new RangeError('corrMat lists must have equal length of at least 2.');
        }
        rawCols = args.map(l => l.items);
      }
      const rowCount = rawCols[0].length;
      const keepIdx = [];
      for (let r = 0; r < rowCount; r++) {
        let hasVoid = false;
        for (let c = 0; c < rawCols.length; c++) {
          const item = rawCols[c][r];
          if (item?.type === 'void') { hasVoid = true; continue; }
          if (!numeric(item)) throw new TypeError('corrMat requires real numeric data.');
          const v = real(item);
          if (!Number.isFinite(v)) throw new RangeError('corrMat entries must be finite.');
        }
        if (!hasVoid) keepIdx.push(r);
      }
      if (keepIdx.length < 2) throw new RangeError('corrMat requires at least 2 complete observations.');
      const n = keepIdx.length;
      const cols = rawCols.map(col => keepIdx.map(r => real(col[r])));
      const scaled = cols.map(col => {
        const mean = col.reduce((sum, v) => sum + v, 0) / n;
        let maxAbs = 0;
        const centered = col.map(v => {
          const d = v - mean;
          const a = Math.abs(d);
          if (a > maxAbs) maxAbs = a;
          return d;
        });
        if (maxAbs === 0) return { constant: true, unit: centered, norm: 0 };
        const unit = centered.map(d => d / maxAbs);
        const norm = Math.sqrt(unit.reduce((sum, u) => sum + u * u, 0));
        return { constant: !Number.isFinite(norm) || norm === 0, unit, norm };
      });
      const mat = scaled.map((ci, i) => scaled.map((cj, j) => {
        if (ci.constant || cj.constant) return undefValue();
        if (i === j) return oneValue;
        let dot = 0;
        for (let k = 0; k < n; k++) dot += ci.unit[k] * cj.unit[k];
        const r = Math.max(-1, Math.min(1, dot / (ci.norm * cj.norm)));
        return approximate(r);
      }));
      return matrix(mat);
    }
    default: throw new TypeError('Unknown collection command: ' + name + '.');
  }
}
