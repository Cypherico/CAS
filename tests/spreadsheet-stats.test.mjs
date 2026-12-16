import test from 'node:test';
import assert from 'node:assert/strict';
import { columnQuickStats, fitRegressionOverlay, median } from '../src/spreadsheet/data.mjs';
import { exact, approximate } from '../src/core/numbers.mjs';
import { list, voidValue, undefValue } from '../src/core/values.mjs';

test('median and columnQuickStats handle empty, void, undef, nonnumeric, and numeric data', () => {
  assert.ok(Number.isNaN(median([])));
  assert.equal(median([10, 2, 6]), 6);
  assert.equal(median([10, 2, 6, 4]), 5);

  const fakeValues = {
    read(_, key) {
      if (key === 'a') return list([exact(10n), voidValue(), undefValue(), { type: 'string', value: 'abc' }, exact(20n), exact(30n), approximate(40)]);
      if (key === 'b') return list([voidValue(), { type: 'string', value: 'only text' }]);
      return undefValue();
    },
  };

  const statsA = columnQuickStats(fakeValues, 0, 'a');
  assert.equal(statsA.count, 4);
  assert.equal(statsA.ignored, 3);
  assert.equal(statsA.sum, 100);
  assert.equal(statsA.mean, 25);
  assert.equal(statsA.median, 25);
  assert.equal(statsA.min, 10);
  assert.equal(statsA.max, 40);

  assert.equal(columnQuickStats(fakeValues, 0, 'b'), null);
  assert.equal(columnQuickStats(fakeValues, 0, 'c'), null);
});

test('medmed regression handles n%3 === 0, 1, and 2 remainders accurately', () => {
  // Exact line y = 2x + 1 with 4 points (n%3 === 1 -> groups 1, 2, 1)
  const pts4 = [{ x: 1, y: 3 }, { x: 2, y: 5 }, { x: 3, y: 7 }, { x: 4, y: 9 }];
  const mm4 = fitRegressionOverlay('medmed', pts4);
  assert.ok(mm4 && Math.abs(mm4.fn(5) - 11) < 1e-9);

  // Exact line y = -x + 10 with 5 points (n%3 === 2 -> groups 2, 1, 2)
  const pts5 = [{ x: 0, y: 10 }, { x: 1, y: 9 }, { x: 2, y: 8 }, { x: 3, y: 7 }, { x: 4, y: 6 }];
  const mm5 = fitRegressionOverlay('medmed', pts5);
  assert.ok(mm5 && Math.abs(mm5.fn(4) - 6) < 1e-9);
});

test('moving average aggregates duplicate x, respects order, and does not silently extrapolate', () => {
  const pts = [
    { x: 3, y: 30 },
    { x: 1, y: 10 },
    { x: 1, y: 20 }, // duplicate x=1 -> avg 15
    { x: 2, y: 21 },
  ];
  const mv = fitRegressionOverlay('moving', pts);
  assert.ok(mv);
  // Base points after dedup: (1, 15), (2, 21), (3, 30)
  // Smoothed: x=1 -> (15+21)/2 = 18; x=2 -> (15+21+30)/3 = 22; x=3 -> (21+30)/2 = 25.5
  assert.ok(Math.abs(mv.fn(1) - 18) < 1e-9);
  assert.ok(Math.abs(mv.fn(2) - 22) < 1e-9);
  assert.ok(Math.abs(mv.fn(3) - 25.5) < 1e-9);
  // No silent extrapolation outside [1, 3]
  assert.ok(Number.isNaN(mv.fn(0.5)));
  assert.ok(Number.isNaN(mv.fn(3.5)));
});
