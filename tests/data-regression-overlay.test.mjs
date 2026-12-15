import test from 'node:test';
import assert from 'node:assert/strict';
import { dataModel, emptyData, fitRegressionOverlay, validData } from '../src/spreadsheet/data.mjs';
import { approximate } from '../src/core/numbers.mjs';

const numList = arr => ({ type: 'list', items: arr.map(approximate) });

test('fitRegressionOverlay fits quadratic and exponential models accurately', () => {
  const quadPts = [{ x: -1, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 4 }];
  const q = fitRegressionOverlay('quadratic', quadPts);
  assert.ok(q);
  assert.ok(Math.abs(q.fn(3) - 9) < 1e-6);

  const expPts = [{ x: 0, y: 2 }, { x: 1, y: 6 }, { x: 2, y: 18 }, { x: 3, y: 54 }];
  const e = fitRegressionOverlay('exponential', expPts);
  assert.ok(e);
  assert.ok(Math.abs(e.fn(2) - 18) < 1e-4);

  const model = dataModel({ ...emptyData(), x: 'xs', y: 'ys', type: 'scatter', regression: 'quadratic' }, {
    xs: numList([-1, 0, 1, 2]),
    ys: numList([1, 0, 1, 4]),
  });
  assert.ok(model.regression);
  assert.equal(validData({ ...emptyData(), regression: 'cubic' }), true);
});

test('fitRegressionOverlay supports Median-Median Line and 3-Point Moving Average', () => {
  const pts = [
    { x: 1, y: 3 }, { x: 2, y: 5 }, { x: 3, y: 7 },
    { x: 4, y: 9 }, { x: 5, y: 11 }, { x: 6, y: 13 },
  ];
  const mm = fitRegressionOverlay('medmed', pts);
  assert.ok(mm);
  assert.ok(Math.abs(mm.fn(4) - 9) < 1e-9);
  assert.match(mm.label, /^Med-Med:/);

  const ma = fitRegressionOverlay('moving', [
    { x: 0, y: 2 }, { x: 1, y: 4 }, { x: 2, y: 6 }, { x: 3, y: 8 },
  ]);
  assert.ok(ma);
  assert.ok(Math.abs(ma.fn(1) - 4) < 1e-9);
  assert.equal(ma.label, '3-Point Moving Average');
});
