import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyData, validData, dataModel } from '../src/spreadsheet/data.mjs';
import { approximate } from '../src/core/numbers.mjs';

const numList = arr => ({ type: 'list', items: arr.map(approximate) });
const strList = arr => ({ type: 'list', items: arr.map(value => ({ type: 'string', value })) });

test('validData accepts binWidth, binAlign, outliers, groupBy, plotFn, and movableLine', () => {
  const data = {
    ...emptyData(),
    x: 'xs',
    y: 'ys',
    type: 'scatter',
    binWidth: 2.5,
    binAlign: 0,
    outliers: false,
    groupBy: 'grp',
    plotFn: '0.5*x+1',
    movableLine: { active: true, m: 1.5, b: -2, showResiduals: true },
  };
  assert.equal(validData(data), true);
  assert.equal(validData({ ...data, binWidth: -1 }), false);
  assert.equal(validData({ ...data, movableLine: { active: true, m: NaN, b: 0 } }), false);
});

test('dataModel supports custom binWidth and binAlign for histograms', () => {
  const vars = { xs: numList([1, 2, 3, 4, 5, 6]) };
  const model = dataModel({ ...emptyData(), x: 'xs', type: 'histogram', binWidth: 2, binAlign: 0 }, vars);
  assert.equal(model.type, 'histogram');
  assert.equal(model.width, 2);
  assert.equal(model.bins[0].x, 0);
  assert.deepEqual(model.bins.map(b => b.count), [1, 2, 2, 1]);
});

test('dataModel supports groupBy categorical coloring on scatter plots', () => {
  const vars = {
    xs: numList([1, 2, 3, 4]),
    ys: numList([2, 4, 6, 8]),
    grp: strList(['A', 'B', 'A', 'B']),
  };
  const model = dataModel({ ...emptyData(), x: 'xs', y: 'ys', type: 'scatter', groupBy: 'grp' }, vars);
  assert.deepEqual(model.groups, ['A', 'B']);
  assert.deepEqual(model.points.map(p => p.group), ['A', 'B', 'A', 'B']);
});

test('dataModel respects outliers toggle on box plots', () => {
  const vars = { xs: numList([1, 2, 2, 3, 3, 4, 20]) };
  const withOutliers = dataModel({ ...emptyData(), x: 'xs', type: 'modified', outliers: true }, vars);
  assert.equal(withOutliers.points.length, 1);
  assert.equal(withOutliers.points[0].x, 20);

  const withoutOutliers = dataModel({ ...emptyData(), x: 'xs', type: 'modified', outliers: false }, vars);
  assert.equal(withoutOutliers.points.length, 0);
  assert.equal(withoutOutliers.box[4], 20);
});
