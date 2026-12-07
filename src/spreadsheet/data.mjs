import { hasInference, infer } from '../statistics/inference.mjs';
import { statCalculation } from '../statistics/stat-calculations.mjs';
import { hasNonlinearRegression } from '../statistics/nonlinear-regression.mjs';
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
  return entries(sheet?.names, sheetWidth, ([key, value]) => /^[a-p]$/.test(key) && validListName(value)) &&
    entries(sheet.formulas, sheetWidth, ([key, value]) => /^[a-p]$/.test(key) && source(value)) &&
    entries(sheet.cells, sheetWidth * sheetHeight, ([key, value]) =>
      cellName.test(key) && Number(key.slice(1)) <= sheetHeight && source(value));
}

export function validData(data) {
  return Boolean(data && Object.hasOwn(plotTypes, data.type) && ['x', 'y', 'frequency'].every(key =>
    typeof data[key] === 'string' && data[key].length <= 2048) &&
    Number.isInteger(data.bins) && data.bins >= 1 && data.bins <= 40 &&
    ['count', 'percent', 'density'].includes(data.scale) &&
    typeof data.fit === 'boolean' && typeof data.density === 'boolean');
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

const median = values => {
  const i = Math.floor(values.length / 2);
  return values.length % 2 ? values[i] : values[i - 1] / 2 + values[i] / 2;
};
const scalar = value => numeric(value) && Number.isFinite(real(value)) ? real(value) :
  value?.type === 'string' ? value.value : null;

export function dataModel(data, variables) {
  const items = key => variables[data[key]]?.type === 'list' ? variables[data[key]].items : [];
  const y = items('y'), frequency = items('frequency');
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
    rows.push({ x: a, y: b, count, row: index + 1 });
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
    return { type, fit, points: type === 'residual' ?
      points.map(row => ({ ...row, y: row.y - (slope * row.x + intercept) })) : points };
  }

  rows.sort((a, b) => a.x - b.x);
  const n = rows.reduce((sum, row) => sum + row.count, 0);
  const low = rows[0].x, high = rows.at(-1).x;
  const sum = rows.reduce((total, row) => total + row.x * (row.count / n), 0);
  const sd = n > 1 ? Math.sqrt(rows.reduce((total, row) => total + row.count * (row.x - sum) ** 2, 0) / (n - 1)) : 0;
  if (type === 'histogram') {
    const start = low === high ? low - 0.5 : low;
    const width = low === high ? 1 : (high - low) / data.bins;
    if (!Number.isFinite(width) || width <= 0 || start + width === start) throw new Error('Histogram range is outside numeric precision');
    const bins = Array.from({ length: low === high ? 1 : data.bins }, (_, index) =>
      ({ x: start + index * width, count: 0 }));
    for (const row of rows) bins[Math.min(bins.length - 1, Math.floor((row.x - start) / width))].count += row.count;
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
    const inside = row => type === 'box' || (row.x >= q1 - 1.5 * iqr && row.x <= q3 + 1.5 * iqr);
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
