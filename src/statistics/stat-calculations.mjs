import { approximate, integer, numeric, real } from '../core/numbers.mjs';
import { list, undefValue } from '../core/values.mjs';
import { sheetStatistics, sheetAnalysisTitles } from '../spreadsheet/sheet-stats.mjs';
import { hasNonlinearRegression, nonlinearRegression, nonlinearRegressionFields } from './nonlinear-regression.mjs';

export const statCalculationNames = {
  OneVar: 'one', FiveNumSummary: 'fivenum', TwoVar: 'two', LinRegMx: 'linear-mx', LinRegBx: 'linear-ab',
  MedMed: 'medmed', QuadReg: 'quadratic', CubicReg: 'cubic', QuartReg: 'quartic',
  PowerReg: 'power', ExpReg: 'exponential', LnReg: 'logarithmic',
};
const names = new Map(Object.entries(statCalculationNames).map(([name, kind]) => [name.toLowerCase(), kind]));
export const hasStatCalculation = name => names.has(name.toLowerCase()) || hasNonlinearRegression(name);
export const statCalculationFields = Object.fromEntries([...Object.entries(statCalculationNames).map(([name, kind]) => [
  name, {
    title: sheetAnalysisTitles[kind],
    fields: [['X List'], ...(kind === 'one' || kind === 'fivenum' ? [] : [['Y List']]), ['Frequency List', '']],
  },
]), ...Object.entries(nonlinearRegressionFields).map(([name, { title, fields }]) => [name, {
  title, fields: [['X List'], ['Y List'], ...fields, ['Category List', ''], ['Include Categories', '']],
}])]);

const statKeys = new Map([
  ['x̄', 'x'], ['ȳ', 'y'], ['Σx', 'sumx'], ['Σy', 'sumy'], ['Σx²', 'sumx2'], ['Σy²', 'sumy2'],
  ['σx', 'sigmax'], ['σy', 'sigmay'], ['Σxy', 'sumxy'], ['Q₁x', 'q1x'], ['Q₃x', 'q3x'], ['Q₁y', 'q1y'], ['Q₃y', 'q3y'],
  ['Median x', 'medx'], ['Median y', 'medy'], ['r²', 'r2'], ['R²', 'r2'],
]);

function regressionResiduals(kind, xItems, yItems, output) {
  const get = key => {
    const val = output['stat.' + key];
    return numeric(val) ? real(val) : NaN;
  };
  let predict;
  if (kind === 'linear-mx' || kind === 'medmed') {
    const m = get('m'), b = get('b');
    predict = x => m * x + b;
  } else if (kind === 'linear-ab') {
    const a = get('a'), b = get('b');
    predict = x => a + b * x;
  } else if (kind === 'quadratic') {
    const a = get('a'), b = get('b'), c = get('c');
    predict = x => (a * x + b) * x + c;
  } else if (kind === 'cubic') {
    const a = get('a'), b = get('b'), c = get('c'), d = get('d');
    predict = x => ((a * x + b) * x + c) * x + d;
  } else if (kind === 'quartic') {
    const a = get('a'), b = get('b'), c = get('c'), d = get('d'), e = get('e');
    predict = x => (((a * x + b) * x + c) * x + d) * x + e;
  } else if (kind === 'power') {
    const a = get('a'), b = get('b');
    predict = x => a * x ** b;
  } else if (kind === 'exponential') {
    const a = get('a'), b = get('b');
    predict = x => a * b ** x;
  } else if (kind === 'logarithmic') {
    const a = get('a'), b = get('b');
    predict = x => a + b * Math.log(x);
  }
  if (!predict) return null;
  return list(xItems.map((xi, i) => {
    const yi = yItems[i];
    if (!numeric(xi) || !numeric(yi)) return undefValue();
    const res = real(yi) - predict(real(xi));
    return Number.isFinite(res) ? approximate(res) : undefValue();
  }));
}

export function statCalculation(name, input) {
  if (hasNonlinearRegression(name)) {
    const result = nonlinearRegression(name, input);
    return { ...result, 'stat.results': list(Object.values(result)) };
  }
  const kind = names.get(name);
  let args = input;
  if (kind === 'one' && args[0]?.type === 'exact') {
    if (integer(args[0]) !== 1n) throw new TypeError('OneVar currently accepts one data list.');
    args = args.slice(1);
  }
  const singleVar = kind === 'one' || kind === 'fivenum';
  let [x, y, frequency] = singleVar ? [args[0], null, args[1]] : args;
  let categories = singleVar ? args[2] : args[3];
  let include = singleVar ? args[3] : args[4];
  if (frequency?.type === 'undef') frequency = null;
  if (categories?.type === 'undef') categories = null;
  if (include?.type === 'undef') include = null;
  if (args.length > (singleVar ? 4 : 5) || x?.type !== 'list' || (!singleVar && y?.type !== 'list')) {
    throw new TypeError('Use the data list or lists followed by an optional frequency list.');
  }
  if (frequency && frequency.type !== 'list') throw new TypeError('The frequency argument must be a list.');
  if (categories) {
    if (categories.type !== 'list' || categories.items.length !== x.items.length) {
      throw new RangeError('Category list must match the data list length.');
    }
    const allowed = include ? new Set((include.type === 'list' ? include.items : [include]).map(v =>
      v.type === 'string' ? v.value : numeric(v) ? String(real(v)) : '')) : null;
    const indices = x.items.map((_, i) => i).filter(i => {
      const cat = categories.items[i];
      if (cat.type === 'undef') return false;
      if (!allowed) return true;
      const key = cat.type === 'string' ? cat.value : numeric(cat) ? String(real(cat)) : '';
      return allowed.has(key);
    });
    x = list(indices.map(i => x.items[i]));
    if (y) y = list(indices.map(i => y.items[i]));
    if (frequency) frequency = list(indices.map(i => frequency.items[i]));
  }
  const model = sheetStatistics(kind, x.items, y?.items, frequency?.items);
  const output = Object.fromEntries(model.labels.items.map(({ value }, i) =>
    ['stat.' + (statKeys.get(value) ?? value.toLowerCase()), model.values.items[i]]));
  if (kind === 'one' || kind === 'fivenum') {
    output['stat.q1'] = output['stat.q1x'];
    output['stat.q3'] = output['stat.q3x'];
    output['stat.med'] = output['stat.medx'];
  }
  if (y) {
    const resid = regressionResiduals(kind, x.items, y.items, output);
    if (resid) output['stat.resid'] = resid;
  }
  return { ...output, 'stat.results': list(model.values.items) };
}
