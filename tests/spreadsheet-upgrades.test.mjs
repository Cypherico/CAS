import test from 'node:test';
import assert from 'node:assert/strict';
import {
  emptySheet,
  validSheet,
  moveSheetColumn,
  insertSheetCell,
  insertSheetRow,
  insertSheetColumn,
  deleteSheetColumn,
  generateSequenceValues,
  evaluateCaptureValue,
} from '../src/spreadsheet/data.mjs';
import { approximate, real } from '../src/core/numbers.mjs';
import { sheetMenu } from '../src/ui/menus.mjs';

test('sheetMenu has no unavailable items in Actions, Insert, Data, or Table', () => {
  const check = item => {
    assert.notEqual(item.unavailable, true, `Expected ${item.label} to be available`);
    if (item.items) item.items.forEach(check);
  };
  sheetMenu.forEach(check);
});

test('moveSheetColumn shifts columns and preserves names, formulas, cells, widths, and captures', () => {
  const sheet = {
    ...emptySheet(),
    names: { a: 'xvals', b: 'yvals' },
    formulas: { b: '=a[]*2' },
    cells: { a1: '10', a2: '20', c1: '99' },
    widths: { a: 140 },
    captures: { a: { expr: 't', mode: 'manual' } },
  };
  const moved = moveSheetColumn(sheet, 'a', 'c');
  assert.equal(moved.names.c, 'xvals');
  assert.equal(moved.names.a, 'yvals');
  assert.equal(moved.formulas.a, '=a[]*2');
  assert.equal(moved.cells.c1, '10');
  assert.equal(moved.cells.c2, '20');
  assert.equal(moved.cells.b1, '99');
  assert.equal(moved.widths.c, 140);
  assert.equal(moved.captures.c.expr, 't');
  assert.equal(validSheet(moved), true);
});

test('insertSheetCell and insertSheetRow shift cells down cleanly', () => {
  const base = { ...emptySheet(), cells: { a1: '1', a2: '2', b1: '10' } };
  const cellIns = insertSheetCell(base, 'a', 1);
  assert.equal(cellIns.cells.a1, undefined);
  assert.equal(cellIns.cells.a2, '1');
  assert.equal(cellIns.cells.a3, '2');
  assert.equal(cellIns.cells.b1, '10');

  const rowIns = insertSheetRow(base, 1);
  assert.equal(rowIns.cells.a1, undefined);
  assert.equal(rowIns.cells.a2, '1');
  assert.equal(rowIns.cells.b2, '10');
});

test('insertSheetColumn and deleteSheetColumn shift columns right and left', () => {
  const base = { ...emptySheet(), names: { a: 'xs', b: 'ys' }, cells: { a1: '5', b1: '6' } };
  const ins = insertSheetColumn(base, 'a');
  assert.equal(ins.names.a, undefined);
  assert.equal(ins.names.b, 'xs');
  assert.equal(ins.names.c, 'ys');
  assert.equal(ins.cells.b1, '5');
  assert.equal(ins.cells.c1, '6');

  const del = deleteSheetColumn(ins, 'a');
  assert.equal(del.names.a, 'xs');
  assert.equal(del.names.b, 'ys');
  assert.equal(del.cells.a1, '5');
  assert.equal(del.cells.b1, '6');
});

test('generateSequenceValues supports direct formulas and recursive u(n-1) sequences', () => {
  const arithmetic = generateSequenceValues('2*n + 1', '', 1, 5, 1, {}, { digits: 6 });
  assert.deepEqual(arithmetic.map(real), [3, 5, 7, 9, 11]);

  const fib = generateSequenceValues('u(n-1) + u(n-2)', '1, 1', 1, 7, 1, {}, { digits: 6 });
  assert.deepEqual(fib.map(real), [1, 1, 2, 3, 5, 8, 13]);
});

test('evaluateCaptureValue and validSheet validate widths, captures, and functionTable', () => {
  const val = evaluateCaptureValue('x^2 + 1', { x: approximate(4) }, { digits: 6 });
  assert.equal(real(val), 17);

  const valid = {
    ...emptySheet(),
    widths: { a: 150 },
    captures: { a: { expr: 'x', mode: 'automatic', last: '4' } },
    functionTable: { active: true, fn: 'f1', x0: -2, step: 0.5, independent: 'auto' },
  };
  assert.equal(validSheet(valid), true);
  assert.equal(validSheet({ ...valid, widths: { a: 10 } }), false);
});

import { columnQuickStats, evaluateSheets } from '../src/spreadsheet/data.mjs';

test('columnQuickStats computes count, sum, mean, median, min, and max for numeric columns', () => {
  const sheet = emptySheet();
  sheet.cells = { a1: '2', a2: '4', a3: '6', a4: '8', a5: 'text' };
  const problem = { pages: [{ sheet }], variables: {} };
  const values = evaluateSheets(problem, { digits: 6, angle: 'radian' });
  const st = columnQuickStats(values, 0, 'a');
  assert.deepEqual(st, { count: 4, sum: 20, mean: 5, median: 5, min: 2, max: 8, ignored: 1 });
  assert.equal(columnQuickStats(values, 0, 'b'), null);
});
