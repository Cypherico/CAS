import { hasInference, infer } from '../statistics/inference.mjs';
import { statCalculation } from '../statistics/stat-calculations.mjs';
import { hasNonlinearRegression, nonlinearRegression } from '../statistics/nonlinear-regression.mjs';
import { sheetStatistics, sheetAnalyses } from './sheet-stats.mjs';
import { calculate, commands } from '../core/engine.mjs';
import { parse } from '../core/parser.mjs';
import { approximate, numeric, real } from '../core/numbers.mjs';
import { distribution } from '../statistics/distributions.mjs';

export const sheetWidth = 16;
export const sheetHeight = 256;
export const columnLetter = index => String.fromCharCode(65 + index);
export const emptySheet = () => ({ names: {}, formulas: {}, cells: {} });
export const plotTypes = {
  auto: 'Automatic', dot: 'Dot Plot', scatter: 'Scatter Plot', line: 'X–Y Line Plot',
  modified: 'Box Plot', box: 'Standard Box Plot', histogram: 'Histogram',
  normal: 'Normal Probability Plot', dotchart: 'Dot Chart', bar: 'Bar Chart', pie: 'Pie Chart',
  residual: 'Residual Plot',
};
export const emptyData = () => ({ x: '', y: '', frequency: '', type: 'auto', bins: 8, scale: 'count', fit: false, density: false });
const listName = /^[a-z][a-z0-9_]{0,23}$/;
const cellName = /^([a-p])([1-9]\d{0,2})$/;
const reserved = new Set(['ans', 'e', 'i', 'pi', 'infinity', 'true', 'false', 'constructor', 'prototype']);
const missing = { type: 'undef' };
const list = items => ({ type: 'list', items });

export function validListName(name) {
  return typeof name === 'string' && listName.test(name) && !cellName.test(name) && !reserved.has(name) && !Object.hasOwn(commands, name);
}

export function validSheet(sheet) {
  const entries = (value, limit, check) => value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length <= limit && Object.entries(value).every(check);
  const source = value => typeof value === 'string' && value.length <= 2048;
  const statsSource = value => value === '' || (typeof value === 'string' &&
    (/^[a-p]\[\]$/.test(value) || validListName(value)));
  const stats = sheet?.statistics;
  const validAnalysis = value => value && (value.kind === 'inference' ?
    typeof value.statement === 'string' && (hasInference(value.statement) || hasNonlinearRegression(value.statement)) &&
      Array.isArray(value.args) && value.args.length > 0 && value.args.length <= 13 && value.args.every(source) :
    sheetAnalyses.has(value.kind) && value.x && [value.x, value.y, value.frequency].every(statsSource) &&
      ((value.kind === 'one' || value.kind === 'fivenum') ? value.y === '' : Boolean(value.y)));
  if (stats !== undefined && !entries(stats, sheetWidth / 2, ([key, value]) =>
    /^[a-o]$/.test(key) && validAnalysis(value) &&
    !Object.hasOwn(stats, String.fromCharCode(key.charCodeAt(0) + 1)))) return false;
  if (sheet?.widths !== undefined && !entries(sheet.widths, sheetWidth, ([key, value]) =>
    /^[a-p]$/.test(key) && Number.isInteger(value) && value >= 64 && value <= 320)) return false;
  if (sheet?.captures !== undefined && !entries(sheet.captures, sheetWidth, ([key, value]) =>
    /^[a-p]$/.test(key) && value && typeof value === 'object' && source(value.expr) &&
    value.expr.length > 0 && ['automatic', 'manual'].includes(value.mode) &&
    (value.last === undefined || typeof value.last === 'string'))) return false;
  if (sheet?.functionTable !== undefined) {
    const ft = sheet.functionTable;
    if (!ft || typeof ft !== 'object' || typeof ft.active !== 'boolean' ||
      typeof ft.fn !== 'string' || !/^f[1-9]\d?$/.test(ft.fn) ||
      typeof ft.x0 !== 'number' || !Number.isFinite(ft.x0) ||
      typeof ft.step !== 'number' || !Number.isFinite(ft.step) || ft.step === 0 ||
      !['auto', 'ask'].includes(ft.independent)) return false;
  }
  return entries(sheet?.names, sheetWidth, ([key, value]) => /^[a-p]$/.test(key) && validListName(value)) &&
    entries(sheet.formulas, sheetWidth, ([key, value]) => /^[a-p]$/.test(key) && source(value)) &&
    entries(sheet.cells, sheetWidth * sheetHeight, ([key, value]) =>
      cellName.test(key) && Number(key.slice(1)) <= sheetHeight && source(value));
}

export function validData(data) {
  if (!data || !Object.hasOwn(plotTypes, data.type) || !['x', 'y', 'frequency'].every(key =>
    typeof data[key] === 'string' && data[key].length <= 2048)) return false;
  if (!Number.isInteger(data.bins) || data.bins < 1 || data.bins > 40) return false;
  if (!['count', 'percent', 'density'].includes(data.scale)) return false;
  if (typeof data.fit !== 'boolean' || typeof data.density !== 'boolean') return false;
  if (data.regression !== undefined && !['none', 'linear', 'quadratic', 'cubic', 'exponential', 'logarithmic', 'power', 'sinusoidal', 'medmed', 'moving'].includes(data.regression)) return false;
  if (data.binWidth !== undefined && data.binWidth !== null &&
    (typeof data.binWidth !== 'number' || !Number.isFinite(data.binWidth) || data.binWidth <= 0)) return false;
  if (data.binAlign !== undefined && data.binAlign !== null &&
    (typeof data.binAlign !== 'number' || !Number.isFinite(data.binAlign))) return false;
  if (data.outliers !== undefined && typeof data.outliers !== 'boolean') return false;
  if (data.groupBy !== undefined && (typeof data.groupBy !== 'string' || data.groupBy.length > 24)) return false;
  if (data.plotFn !== undefined && (typeof data.plotFn !== 'string' || data.plotFn.length > 2048)) return false;
  if (data.movableLine !== undefined) {
    const ml = data.movableLine;
    if (!ml || typeof ml !== 'object' || typeof ml.active !== 'boolean' ||
      typeof ml.m !== 'number' || !Number.isFinite(ml.m) ||
      typeof ml.b !== 'number' || !Number.isFinite(ml.b) ||
      (ml.showResiduals !== undefined && typeof ml.showResiduals !== 'boolean')) return false;
  }
  return true;
}

function references(node, names) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'name') names.add(node.name);
  for (const value of Object.values(node)) references(value, names);
}

export function statsColumn(sheet, column) {
  if (sheet.statistics?.[column]) return [column, 'labels'];
  const previous = String.fromCharCode(column.charCodeAt(0) - 1);
  if (sheet.statistics?.[previous]) return [previous, 'values'];
  return null;
}

export function evaluateSheets(problem, settings) {
  const sheets = problem.pages.map(page => page.sheet);
  const owners = new Map(), cache = new Map(), pending = new Set();
  const errors = new Map(), calculatedStats = new Map();
  for (const [page, sheet] of sheets.entries()) {
    for (const [column, name] of Object.entries(sheet?.names ?? {})) {
      if (!owners.has(name)) owners.set(name, [page, column]);
    }
  }

  function evaluate(page, key) {
    const id = page + ':' + key;
    if (cache.has(id)) return cache.get(id);
    if (pending.has(id)) throw new Error('Circular reference');
    if (pending.size >= 64) throw new Error('Formula dependency limit reached');
    pending.add(id);
    const sheet = sheets[page];
    try {
      let value;
      const stat = statsColumn(sheet, key[0]);
      if (stat) {
        const [first, kind] = stat, id = page + ':' + first;
        if (!calculatedStats.has(id)) calculatedStats.set(id, analyze(page, sheet.statistics[first]));
        const column = calculatedStats.get(id)[kind];
        value = key.length === 1 ? column : column.items[Number(key.slice(1)) - 1] ?? missing;
      } else if (key.length === 1) {
        const formula = sheet.formulas[key];
        if (formula) {
          value = expression(page, formula.replace(/^=/, ''));
          if (value.type !== 'list' || value.items.length > sheetHeight) throw new Error('Column formula must return a list of up to ' + sheetHeight + ' items');
        } else {
          const rows = Object.keys(sheet.cells).filter(cell => cell[0] === key).map(cell => Number(cell.slice(1)));
          value = list(Array.from({ length: Math.max(0, ...rows) }, (_, row) => {
            try { return evaluate(page, key + (row + 1)); }
            catch (error) {
              if (error.message === 'Circular reference') throw error;
              return missing;
            }
          }));
        }
      } else if (sheet.formulas[key[0]]) {
        value = evaluate(page, key[0]).items[Number(key.slice(1)) - 1] ?? missing;
      } else {
        const source = sheet.cells[key];
        value = source === '_' || !source ? missing : expression(page, source.replace(/^=/, ''));
        if (!source?.startsWith('=') && value.type === 'symbol') value = { type: 'string', value: source };
      }
      cache.set(id, value);
      return value;
    } catch (error) {
      errors.set(id, error.message);
      throw error;
    } finally {
      pending.delete(id);
    }
  }

  function expression(page, source, forceApproximate = false) {
    const columns = new Map(), aliases = new Map();
    const used = new Set(source.toLowerCase().match(/[a-z][a-z0-9_]*/g));
    const translated = source.replace(/"(?:[^"\\]|\\.)*"|\b([a-p])\[\]/gi, (match, letter) => {
      if (!letter) return match;
      const column = letter.toLowerCase();
      let name = aliases.get(column);
      if (!name) {
        name = 'sheet_col_' + column;
        while (used.has(name)) name += '_';
        aliases.set(column, name);
        columns.set(name, column);
        used.add(name);
      }
      return name;
    });
    const ast = parse(translated);
    if (ast.length !== 1 || ['statement', 'store', 'define', 'assign'].includes(ast[0].type)) throw new Error('Enter a single expression');
    const names = new Set();
    references(ast, names);
    const variables = { ...problem.variables };
    for (const name of names) {
      const owner = owners.get(name);
      if (columns.has(name)) variables[name] = evaluate(page, columns.get(name));
      else if (owner) variables[name] = evaluate(...owner);
      else if (cellName.test(name)) variables[name] = evaluate(page, name);
    }
    return calculate({ source: translated, variables, settings, forceApproximate }, ast).result;
  }

  function analyze(page, { kind, x, y, frequency, statement, args }) {
    if (kind === 'inference') {
      const parsed = args.map(text => text ? expression(page, text, true) : missing);
      const nonlinear = hasNonlinearRegression(statement);
      const result = nonlinear ? statCalculation(statement.toLowerCase(), parsed) : infer(statement.toLowerCase(), parsed);
      const entries = Object.entries(result).filter(([key]) => key !== 'stat.results' || !nonlinear);
      return {
        labels: list(entries.map(([key]) => ({ type: 'string', value: key.slice(5) }))),
        values: list(entries.map(([, value]) => value)),
      };
    }
    const items = source => {
      const owner = owners.get(source);
      const value = /^[a-p]\[\]$/.test(source) ? evaluate(page, source[0]) :
        owner ? evaluate(...owner) : problem.variables[source];
      if (value?.type !== 'list') throw new TypeError('Expected a named list or a column reference such as a[].');
      return value.items;
    };
    return sheetStatistics(kind, items(x), y ? items(y) : null, frequency ? items(frequency) : null);
  }

  function read(page, key) {
    try { return evaluate(page, key); }
    catch { return missing; }
  }
  const variables = { ...problem.variables };
  for (const [name, [page, column]] of owners) variables[name] = read(page, column);
  return { variables, read, errors, owners, analyze };
}

export const median = values => {
  if (!values || !values.length) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const i = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[i] : sorted[i - 1] / 2 + sorted[i] / 2;
};
const scalar = value => numeric(value) && Number.isFinite(real(value)) ? real(value) :
  value?.type === 'string' ? value.value : null;


export function fitRegressionOverlay(kind, points) {
  if (!kind || kind === 'none' || !points || points.length < 2) return null;
  const xs = list(points.map(p => approximate(p.x)));
  const ys = list(points.map(p => approximate(p.y)));
  const num = v => v ? real(v) : NaN;
  const fmt = v => Number.isFinite(v) ? Number(v.toPrecision(4)) : '?';
  if (kind === 'linear') {
    const out = statCalculation('linregmx', [xs, ys]);
    const m = num(out['stat.m']), b = num(out['stat.b']), r2 = num(out['stat.r2']);
    if (!Number.isFinite(m) || !Number.isFinite(b)) return null;
    return { kind, fn: x => m * x + b, r2, label: `y = ${fmt(m)}x + ${fmt(b)}` };
  }
  if (kind === 'quadratic' && points.length >= 3) {
    const out = statCalculation('quadreg', [xs, ys]);
    const a = num(out['stat.a']), b = num(out['stat.b']), c = num(out['stat.c']), r2 = num(out['stat.r2']);
    if (![a, b, c].every(Number.isFinite)) return null;
    return { kind, fn: x => a * x * x + b * x + c, r2, label: `y = ${fmt(a)}x² + ${fmt(b)}x + ${fmt(c)}` };
  }
  if (kind === 'cubic' && points.length >= 4) {
    const out = statCalculation('cubicreg', [xs, ys]);
    const a = num(out['stat.a']), b = num(out['stat.b']), c = num(out['stat.c']), d = num(out['stat.d']), r2 = num(out['stat.r2']);
    if (![a, b, c, d].every(Number.isFinite)) return null;
    return { kind, fn: x => ((a * x + b) * x + c) * x + d, r2, label: `y = ${fmt(a)}x³ + ${fmt(b)}x² + ${fmt(c)}x + ${fmt(d)}` };
  }
  if (kind === 'exponential') {
    const out = statCalculation('expreg', [xs, ys]);
    const a = num(out['stat.a']), b = num(out['stat.b']), r2 = num(out['stat.r2']);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    return { kind, fn: x => a * (b ** x), r2, label: `y = ${fmt(a)} · ${fmt(b)}^x` };
  }
  if (kind === 'logarithmic') {
    const out = statCalculation('lnreg', [xs, ys]);
    const a = num(out['stat.a']), b = num(out['stat.b']), r2 = num(out['stat.r2']);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    return { kind, fn: x => x > 0 ? a + b * Math.log(x) : NaN, r2, label: `y = ${fmt(a)} + ${fmt(b)}·ln(x)` };
  }
  if (kind === 'power') {
    const out = statCalculation('powerreg', [xs, ys]);
    const a = num(out['stat.a']), b = num(out['stat.b']), r2 = num(out['stat.r2']);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    return { kind, fn: x => x > 0 ? a * (x ** b) : NaN, r2, label: `y = ${fmt(a)}·x^${fmt(b)}` };
  }
  if (kind === 'medmed' && points.length >= 3) {
    const sorted = [...points].sort((a, b) => a.x - b.x);
    const n = sorted.length;
    const q = Math.floor(n / 3), r = n % 3;
    const n1 = q + (r === 2 ? 1 : 0);
    const n2 = q + (r === 1 ? 1 : 0);
    const g1 = sorted.slice(0, n1);
    const g2 = sorted.slice(n1, n1 + n2);
    const g3 = sorted.slice(n1 + n2);
    if (!g1.length || !g2.length || !g3.length) return null;
    const x1 = median(g1.map(p => p.x)), y1 = median(g1.map(p => p.y));
    const x2 = median(g2.map(p => p.x)), y2 = median(g2.map(p => p.y));
    const x3 = median(g3.map(p => p.x)), y3 = median(g3.map(p => p.y));
    if (!Number.isFinite(x1) || !Number.isFinite(x3) || x3 === x1) return null;
    const m = (y3 - y1) / (x3 - x1);
    const b = ((y1 + y2 + y3) - m * (x1 + x2 + x3)) / 3;
    return { kind, fn: x => m * x + b, r2: NaN, label: `Med-Med: y = ${fmt(m)}x + ${fmt(b)}` };
  }
  if (kind === 'moving' && points.length >= 3) {
    const sorted = [...points].sort((a, b) => a.x - b.x);
    // Aggregate duplicate x-values in ascending order before smoothing
    const dedup = [];
    for (const pt of sorted) {
      const prev = dedup[dedup.length - 1];
      if (prev && prev.x === pt.x) {
        prev.sumY += pt.y;
        prev.count += 1;
      } else {
        dedup.push({ x: pt.x, sumY: pt.y, count: 1 });
      }
    }
    const base = dedup.map(d => ({ x: d.x, y: d.sumY / d.count }));
    if (base.length < 2) return null;
    const smoothed = base.map((p, i) => {
      const lo = Math.max(0, i - 1), hi = Math.min(base.length - 1, i + 1);
      let sum = 0;
      for (let k = lo; k <= hi; k++) sum += base[k].y;
      return { x: p.x, y: sum / (hi - lo + 1) };
    });
    const fn = x => {
      if (x < smoothed[0].x || x > smoothed[smoothed.length - 1].x) return NaN;
      if (x === smoothed[0].x) return smoothed[0].y;
      if (x === smoothed[smoothed.length - 1].x) return smoothed[smoothed.length - 1].y;
      for (let i = 0; i < smoothed.length - 1; i++) {
        const a = smoothed[i], b = smoothed[i + 1];
        if (x >= a.x && x <= b.x) {
          return a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y);
        }
      }
      return NaN;
    };
    return { kind, fn, r2: NaN, label: '3-Point Moving Average' };
  }
  if (kind === 'sinusoidal' && points.length >= 4) {
    const out = nonlinearRegression('sinreg', [xs, ys]);
    const a = num(out['stat.a']), b = num(out['stat.b']), c = num(out['stat.c']), d = num(out['stat.d']);
    if (![a, b, c, d].every(Number.isFinite)) return null;
    return { kind, fn: x => a * Math.sin(b * x + c) + d, r2: NaN, label: `y = ${fmt(a)}sin(${fmt(b)}x + ${fmt(c)}) + ${fmt(d)}` };
  }
  return null;
}

export function dataModel(data, variables) {
  const items = key => variables[data[key]]?.type === 'list' ? variables[data[key]].items : [];
  const y = items('y'), frequency = items('frequency'), groupList = data.groupBy ? items('groupBy') : [];
  const vertical = !data.x && y.length > 0 && ['auto', 'dot'].includes(data.type) &&
    y.every(value => typeof scalar(value) !== 'string');
  const x = vertical ? y : items('x');
  const category = x.some(value => typeof scalar(value) === 'string') || (data.type === 'bar' && y.length > 0);
  const type = data.type === 'auto' ? y.length && !vertical ? (category ? 'bar' : 'scatter') : category ? 'dotchart' : 'dot' : data.type;
  const paired = ['scatter', 'line', 'residual'].includes(type);
  // Keep original row indices for paired values, missing cells and point inspection.
  const rows = [];
  for (const [index, value] of x.entries()) {
    const a = scalar(value), b = scalar(y[index]);
    const count = data.frequency ? scalar(frequency[index]) : 1;
    if (data.frequency && (!Number.isInteger(count) || count < 0 || count > 10000)) {
      if (a !== null && count !== null) throw new Error('Frequency values must be integers from 0 to 10000');
      continue;
    }
    if (!count || a === null || (paired && (typeof a !== 'number' || typeof b !== 'number'))) continue;
    const rawGroup = groupList[index] ? scalar(groupList[index]) : null;
    const group = rawGroup !== null ? String(rawGroup) : '';
    rows.push({ x: a, y: b, count, row: index + 1, ...(group ? { group } : {}) });
  }
  if (['bar', 'pie', 'dotchart'].includes(type)) {
    const categories = new Map();
    for (const row of rows) {
      const key = String(row.x);
      const weight = data.y && type !== 'dotchart' ? row.y : row.count;
      if (typeof weight !== 'number' || weight < 0) continue;
      categories.set(key, (categories.get(key) ?? 0) + weight);
    }
    return { type, categories: [...categories] };
  }
  if (rows.some(row => typeof row.x !== 'number')) throw new Error('This plot requires numeric values');
  if (!rows.length) return { type, points: [] };
  if (paired) {
    const points = rows;
    const n = rows.reduce((sum, row) => sum + row.count, 0);
    const xMean = rows.reduce((sum, row) => sum + row.x * (row.count / n), 0);
    const yMean = rows.reduce((sum, row) => sum + row.y * (row.count / n), 0);
    const xx = rows.reduce((sum, row) => sum + row.count * (row.x - xMean) ** 2, 0);
    const xy = rows.reduce((sum, row) => sum + row.count * (row.x - xMean) * (row.y - yMean), 0);
    const slope = xy / xx, intercept = yMean - slope * xMean;
    const fit = Number.isFinite(slope) && Number.isFinite(intercept) ? { slope, intercept } : null;
    if (type === 'residual' && !fit) throw new Error('A residual plot needs at least two distinct x-values');
    const groups = [...new Set(points.map(r => r.group).filter(Boolean))];
    let regression = null;
    if (data.regression && data.regression !== 'none' && type !== 'residual') {
      try { regression = fitRegressionOverlay(data.regression, points); } catch {}
    }
    return { type, fit, groups, regression, points: type === 'residual' ?
      points.map(row => ({ ...row, y: row.y - (slope * row.x + intercept) })) : points };
  }

  rows.sort((a, b) => a.x - b.x);
  const n = rows.reduce((sum, row) => sum + row.count, 0);
  const low = rows[0].x, high = rows.at(-1).x;
  const sum = rows.reduce((total, row) => total + row.x * (row.count / n), 0);
  const sd = n > 1 ? Math.sqrt(rows.reduce((total, row) => total + row.count * (row.x - sum) ** 2, 0) / (n - 1)) : 0;
  if (type === 'histogram') {
    const customWidth = typeof data.binWidth === 'number' && data.binWidth > 0 ? data.binWidth : null;
    const width = customWidth ?? (low === high ? 1 : (high - low) / data.bins);
    const align = typeof data.binAlign === 'number' ? data.binAlign : null;
    const start = align !== null
      ? align + Math.floor((low - align) / width) * width
      : (low === high ? low - 0.5 : low);
    if (!Number.isFinite(width) || width <= 0 || start + width === start) throw new Error('Histogram range is outside numeric precision');
    const binCount = customWidth
      ? Math.min(60, Math.max(1, Math.floor((high - start) / width) + 1))
      : (low === high ? 1 : data.bins);
    const bins = Array.from({ length: binCount }, (_, index) => ({ x: start + index * width, count: 0 }));
    for (const row of rows) {
      const idx = Math.max(0, Math.min(bins.length - 1, Math.floor((row.x - start) / width)));
      bins[idx].count += row.count;
    }
    const height = count => data.scale === 'percent' ? 100 * count / n : data.scale === 'density' ? count / n / width : count;
    return { type, width, bins: bins.map(bin => ({ ...bin, y: height(bin.count) })), mean: sum, sd,
      densityScale: height(n) * width };
  }
  const valueAt = rank => {
    let end = 0;
    return rows.find(row => (end += row.count) > rank).x;
  };
  const middle = (first, count) => median([valueAt(first + Math.floor((count - 1) / 2)), valueAt(first + Math.floor(count / 2))]);
  if (type === 'box' || type === 'modified') {
    const half = Math.floor(n / 2);
    const q1 = half ? middle(0, half) : low, q3 = half ? middle(n - half, half) : high;
    const iqr = q3 - q1;
    const showOutliers = data.outliers !== undefined ? data.outliers : type === 'modified';
    const inside = row => !showOutliers || (row.x >= q1 - 1.5 * iqr && row.x <= q3 + 1.5 * iqr);
    return { type, box: [rows.find(inside).x, q1, middle(0, n), q3, rows.findLast(inside).x],
      points: rows.filter(row => !inside(row)) };
  }
  if (type === 'normal') {
    if (n > 4096) throw new Error('Normal probability plot supports up to 4096 observations');
    let rank = 0;
    const points = rows.flatMap(row => Array.from({ length: row.count }, () =>
      ({ ...row, y: real(distribution('invnorm', [approximate((++rank - 0.375) / (n + 0.25))])) })));
    return { type, points };
  }
  const heights = new Map();
  return { type, vertical, points: rows.map(row => {
    const y = (heights.get(row.x) ?? 0) + row.count;
    heights.set(row.x, y);
    return { ...row, y };
  }) };
}

function columnBusy(sheet, column) {
  return Boolean(sheet.names?.[column] || sheet.formulas?.[column] || statsColumn(sheet, column) ||
    Object.keys(sheet.cells ?? {}).some(key => key[0] === column));
}

export function moveSheetColumn(sheet, fromCol, toCol) {
  if (!/^[a-p]$/.test(fromCol) || !/^[a-p]$/.test(toCol)) throw new Error('Choose columns from A to P.');
  if (fromCol === toCol) return sheet;
  const order = Array.from({ length: sheetWidth }, (_, i) => columnLetter(i).toLowerCase());
  const fromIdx = order.indexOf(fromCol), toIdx = order.indexOf(toCol);
  const moved = [...order];
  const [picked] = moved.splice(fromIdx, 1);
  moved.splice(toIdx, 0, picked);
  const names = {}, formulas = {}, cells = {}, widths = {}, captures = {};
  for (let i = 0; i < sheetWidth; i++) {
    const oldCol = moved[i], newCol = order[i];
    if (sheet.names?.[oldCol]) names[newCol] = sheet.names[oldCol];
    if (sheet.formulas?.[oldCol]) formulas[newCol] = sheet.formulas[oldCol];
    if (sheet.widths?.[oldCol]) widths[newCol] = sheet.widths[oldCol];
    if (sheet.captures?.[oldCol]) captures[newCol] = sheet.captures[oldCol];
  }
  for (const [key, val] of Object.entries(sheet.cells ?? {})) {
    const oldCol = key[0], row = key.slice(1);
    const newCol = order[moved.indexOf(oldCol)];
    if (newCol) cells[newCol + row] = val;
  }
  const next = { ...sheet, names, formulas, cells };
  if (Object.keys(widths).length) next.widths = widths; else delete next.widths;
  if (Object.keys(captures).length) next.captures = captures; else delete next.captures;
  return next;
}

export function insertSheetCell(sheet, col, row) {
  if (!/^[a-p]$/.test(col) || row < 1 || row > sheetHeight) throw new Error('Choose a valid cell.');
  if (sheet.formulas?.[col] || statsColumn(sheet, col)) throw new Error('Cannot insert a cell into a formula or statistics column.');
  const cells = { ...sheet.cells };
  for (let r = sheetHeight; r > row; r--) {
    const prev = cells[col + (r - 1)];
    if (prev !== undefined) cells[col + r] = prev;
    else delete cells[col + r];
  }
  delete cells[col + row];
  return { ...sheet, cells };
}

export function insertSheetRow(sheet, row) {
  if (row < 1 || row > sheetHeight) throw new Error('Choose a valid row.');
  const cells = {};
  for (const [key, val] of Object.entries(sheet.cells ?? {})) {
    const col = key[0], r = Number(key.slice(1));
    if (r >= row) {
      if (r < sheetHeight) cells[col + (r + 1)] = val;
    } else {
      cells[key] = val;
    }
  }
  return { ...sheet, cells };
}

export function insertSheetColumn(sheet, col) {
  if (!/^[a-p]$/.test(col)) throw new Error('Choose a column from A to P.');
  const idx = col.charCodeAt(0) - 97;
  if (columnBusy(sheet, 'p')) throw new Error('Column P must be empty before inserting a column.');
  const order = Array.from({ length: sheetWidth }, (_, i) => columnLetter(i).toLowerCase());
  const names = { ...sheet.names }, formulas = { ...sheet.formulas }, cells = {};
  const widths = sheet.widths ? { ...sheet.widths } : {};
  const captures = sheet.captures ? { ...sheet.captures } : {};
  for (let i = sheetWidth - 1; i > idx; i--) {
    const dst = order[i], srcCol = order[i - 1];
    if (names[srcCol] !== undefined) names[dst] = names[srcCol]; else delete names[dst];
    if (formulas[srcCol] !== undefined) formulas[dst] = formulas[srcCol]; else delete formulas[dst];
    if (widths[srcCol] !== undefined) widths[dst] = widths[srcCol]; else delete widths[dst];
    if (captures[srcCol] !== undefined) captures[dst] = captures[srcCol]; else delete captures[dst];
  }
  delete names[col]; delete formulas[col]; delete widths[col]; delete captures[col];
  for (const [key, val] of Object.entries(sheet.cells ?? {})) {
    const cIdx = key.charCodeAt(0) - 97, r = key.slice(1);
    if (cIdx >= idx && cIdx < sheetWidth - 1) cells[order[cIdx + 1] + r] = val;
    else if (cIdx < idx) cells[key] = val;
  }
  const next = { ...sheet, names, formulas, cells };
  if (Object.keys(widths).length) next.widths = widths; else delete next.widths;
  if (Object.keys(captures).length) next.captures = captures; else delete next.captures;
  return next;
}

export function deleteSheetColumn(sheet, col) {
  if (!/^[a-p]$/.test(col)) throw new Error('Choose a column from A to P.');
  const idx = col.charCodeAt(0) - 97;
  const order = Array.from({ length: sheetWidth }, (_, i) => columnLetter(i).toLowerCase());
  const names = { ...sheet.names }, formulas = { ...sheet.formulas }, cells = {};
  const widths = sheet.widths ? { ...sheet.widths } : {};
  const captures = sheet.captures ? { ...sheet.captures } : {};
  for (let i = idx; i < sheetWidth - 1; i++) {
    const dst = order[i], srcCol = order[i + 1];
    if (names[srcCol] !== undefined) names[dst] = names[srcCol]; else delete names[dst];
    if (formulas[srcCol] !== undefined) formulas[dst] = formulas[srcCol]; else delete formulas[dst];
    if (widths[srcCol] !== undefined) widths[dst] = widths[srcCol]; else delete widths[dst];
    if (captures[srcCol] !== undefined) captures[dst] = captures[srcCol]; else delete captures[dst];
  }
  delete names.p; delete formulas.p; delete widths.p; delete captures.p;
  for (const [key, val] of Object.entries(sheet.cells ?? {})) {
    const cIdx = key.charCodeAt(0) - 97, r = key.slice(1);
    if (cIdx < idx) cells[key] = val;
    else if (cIdx > idx) cells[order[cIdx - 1] + r] = val;
  }
  const next = { ...sheet, names, formulas, cells };
  if (Object.keys(widths).length) next.widths = widths; else delete next.widths;
  if (Object.keys(captures).length) next.captures = captures; else delete next.captures;
  return next;
}

export function generateSequenceValues(formulaText, initialText = '', n0 = 1, nMax = 10, step = 1, variables = {}, settings = {}) {
  if (!formulaText || !formulaText.trim()) throw new Error('Enter a sequence formula u(n).');
  if (!Number.isInteger(n0) || !Number.isInteger(nMax) || !Number.isInteger(step) || step <= 0 || nMax < n0) {
    throw new Error('Enter valid integer bounds with Step > 0 and nMax >= n0.');
  }
  if (Math.floor((nMax - n0) / step) + 1 > sheetHeight) throw new Error('Sequence exceeds 256 rows.');
  const initials = initialText.trim()
    ? initialText.split(',').map(s => calculate({ source: s.trim(), variables, settings }, parse(s.trim())).result)
    : [];
  const memo = new Map();
  const results = [];
  for (let i = 0; i < initials.length; i++) memo.set(n0 + i * step, initials[i]);
  for (let n = n0; n <= nMax; n += step) {
    let val;
    if (memo.has(n)) {
      val = memo.get(n);
    } else {
      const scope = { ...variables, n: approximate(n) };
      const expanded = formulaText.replace(/\bu\(([^()]+)\)/g, (_, idxExpr) => {
        const idxVal = calculate({ source: idxExpr, variables: scope, settings }, parse(idxExpr)).result;
        const idx = Math.round(real(idxVal));
        if (!memo.has(idx)) throw new Error('u(' + idx + ') is not defined yet; provide initial terms.');
        return String(real(memo.get(idx)));
      });
      val = calculate({ source: expanded, variables: scope, settings }, parse(expanded)).result;
      memo.set(n, val);
    }
    results.push(val);
  }
  return results;
}

export function evaluateCaptureValue(expr, variables = {}, settings = {}) {
  const val = calculate({ source: expr, variables, settings }, parse(expr)).result;
  if (val.type === 'undef') throw new Error('Expression evaluated to undef.');
  return val;
}

export function parseCsvToSheetCells(csvText, existingCells = {}) {
  const lines = String(csvText ?? '').replace(/\r\n?/g, '\n').split('\n');
  while (lines.length && !lines.at(-1).trim()) lines.pop();
  const cells = { ...existingCells };
  for (let r = 0; r < Math.min(lines.length, sheetHeight); r++) {
    const row = [];
    let cur = '', inQuotes = false;
    const line = lines[r];
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') inQuotes = !inQuotes;
      else if (ch === ',' && !inQuotes) { row.push(cur.trim()); cur = ''; }
      else cur += ch;
    }
    row.push(cur.trim());
    for (let c = 0; c < Math.min(row.length, sheetWidth); c++) {
      const key = columnLetter(c).toLowerCase() + (r + 1);
      if (row[c]) cells[key] = row[c].slice(0, 2048);
      else delete cells[key];
    }
  }
  return cells;
}

export function exportSheetToCsv(sheet, values = null, page = 0, digits = 6) {
  let maxRow = 0, maxCol = 0;
  for (const key of Object.keys(sheet.cells ?? {})) {
    const c = key.charCodeAt(0) - 97 + 1;
    const r = Number(key.slice(1));
    if (c > maxCol) maxCol = c;
    if (r > maxRow) maxRow = r;
  }
  if (!maxRow || !maxCol) return '';
  const esc = v => /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  const out = [];
  for (let r = 1; r <= maxRow; r++) {
    const line = [];
    for (let c = 0; c < maxCol; c++) {
      const key = columnLetter(c).toLowerCase() + r;
      let val = sheet.cells?.[key] ?? '';
      if (values && !val && sheet.formulas?.[columnLetter(c).toLowerCase()]) {
        const computed = values.read(page, key);
        if (computed && computed.type !== 'undef') val = String(computed.value ?? '');
      }
      line.push(esc(String(val)));
    }
    out.push(line.join(','));
  }
  return out.join('\n');
}

export function columnQuickStats(values, page, columnKey) {
  if (!values || !columnKey || !/^[a-p]$/i.test(columnKey)) return null;
  const col = values.read(page, columnKey.toLowerCase());
  if (!col || col.type !== 'list' || !col.items.length) return null;
  const nums = [];
  let ignored = 0;
  for (const item of col.items) {
    if (!item || item.type === 'void' || item.type === 'undef') {
      ignored++;
      continue;
    }
    if (numeric(item)) {
      const v = real(item);
      if (Number.isFinite(v)) nums.push(v);
      else ignored++;
    } else {
      ignored++;
    }
  }
  if (!nums.length) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const sum = nums.reduce((acc, v) => acc + v, 0);
  const count = nums.length;
  return {
    count,
    ignored,
    sum,
    mean: sum / count,
    median: median(sorted),
    min: sorted[0],
    max: sorted[count - 1],
  };
}
