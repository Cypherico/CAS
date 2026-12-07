import { real, numeric, approximate } from '../core/numbers.mjs';

import { sheetRegression } from './sheet-regression.mjs';

export const sheetAnalysisTitles = {
  one: 'One-Variable Statistics', fivenum: 'Five-Number Summary', two: 'Two-Variable Statistics',
  'linear-mx': 'Linear Regression (mx+b)', 'linear-ab': 'Linear Regression (a+bx)',
  medmed: 'Median-Median Line', quadratic: 'Quadratic Regression', cubic: 'Cubic Regression',
  quartic: 'Quartic Regression', power: 'Power Regression', exponential: 'Exponential Regression',
  logarithmic: 'Logarithmic Regression',
};
export const sheetAnalyses = new Set(Object.keys(sheetAnalysisTitles));
const numericRows = (x, y, frequency) => {
  if (y && x.length !== y.length || frequency && x.length !== frequency.length) {
    throw new RangeError('Input lists must have the same length.');
  }
  const rows = [];
  for (let i = 0; i < x.length; i++) {
    if ([x[i], ...(y ? [y[i]] : []), ...(frequency ? [frequency[i]] : [])].some(item => item?.type === 'undef')) continue;
    const weight = frequency ? realNumber(frequency[i]) : 1;
    if (!Number.isInteger(weight) || weight < 0 || weight > 10000) throw new RangeError('Expected integer frequencies between 0 and 10000.');
    if (weight > 0) rows.push({ x: realNumber(x[i]), y: y ? realNumber(y[i]) : 0, weight });
  }
  if (!rows.length) throw new RangeError('No numeric observations.');
  return rows;
};
function realNumber(value) {
  if (!numeric(value) || !Number.isFinite(real(value))) throw new TypeError('Expected numeric observations.');
  return real(value);
}

export function sheetStatistics(kind, x, y, freq) {
  const rows = numericRows(x, y, freq);
  const n = rows.reduce((total, row) => total + row.weight, 0);
  const mean = axis => rows.reduce((total, row) => total + row[axis] * (row.weight / n), 0);
  const means = { x: mean('x'), y: mean('y') };
  const squares = axis => rows.reduce((total, row) => total + row.weight * (row[axis] - means[axis]) ** 2, 0);
  const xx = squares('x'), yy = squares('y');
  const xy = rows.reduce((total, row) => total + row.weight * (row.x - means.x) * (row.y - means.y), 0);
  const corr = xx > 0 && yy > 0 ? Math.max(-1, Math.min(1, xy / Math.sqrt(xx) / Math.sqrt(yy))) : NaN;
  const result = [];
  if (kind === 'linear-mx' || kind === 'linear-ab') {
    if (!(xx > 0) || !Number.isFinite(xx) || !Number.isFinite(xy)) throw new RangeError('Regression requires at least two distinct, finite x-values.');
    const slope = xy / xx, intercept = means.y - slope * means.x;
    result.push(...(kind === 'linear-mx' ? [['m', slope], ['b', intercept]] : [['a', intercept], ['b', slope]]),
      ['r²', corr ** 2], ['r', corr]);
  } else if (kind !== 'one' && kind !== 'two' && kind !== 'fivenum') {
    result.push(...sheetRegression(kind, rows));
  } else if (kind === 'fivenum') {
    const sorted = rows.slice().sort((a, b) => a.x - b.x);
    const at = rank => {
      let end = 0;
      return sorted.find(row => (end += row.weight) > rank).x;
    };
    const middle = (start, length) => at(start + Math.floor((length - 1) / 2)) / 2 + at(start + Math.floor(length / 2)) / 2;
    const half = Math.floor(n / 2);
    result.push(['minX', at(0)], ['Q₁x', half ? middle(0, half) : at(0)],
      ['Median x', middle(0, n)], ['Q₃x', half ? middle(n - half, half) : at(0)], ['maxX', at(n - 1)]);
  } else {
    for (const axis of y ? ['x', 'y'] : ['x']) {
      const sorted = rows.slice().sort((a, b) => a[axis] - b[axis]);
      const at = rank => {
        let end = 0;
        return sorted.find(row => (end += row.weight) > rank)[axis];
      };
      const middle = (start, length) => at(start + Math.floor((length - 1) / 2)) / 2 + at(start + Math.floor(length / 2)) / 2;
      const half = Math.floor(n / 2), ss = axis === 'x' ? xx : yy;
      const total = reducer => rows.reduce((sum, row) => sum + row.weight * reducer(row[axis]), 0);
      result.push([axis + '̄', means[axis]], ['Σ' + axis, total(v => v)], ['Σ' + axis + '²', total(v => v ** 2)],
        ['s' + axis, n > 1 ? Math.sqrt(ss / (n - 1)) : NaN], ['σ' + axis, Math.sqrt(ss / n)],
        ['min' + axis, at(0)], ['Q₁' + axis, half ? middle(0, half) : at(0)],
        ['Median ' + axis, middle(0, n)], ['Q₃' + axis, half ? middle(n - half, half) : at(0)],
        ['max' + axis, at(n - 1)], ['SS' + axis, ss]);
    }
    result.push(['n', n]);
    if (y) result.push(['Σxy', rows.reduce((sum, row) => sum + row.weight * row.x * row.y, 0)], ['r', corr]);
  }
  return {
    labels: { type: 'list', items: result.map(([value]) => ({ type: 'string', value })) },
    values: { type: 'list', items: result.map(([, value]) => Number.isFinite(value) ? approximate(value) : { type: 'undef' }) },
  };
}
