import test from 'node:test';
import assert from 'node:assert/strict';
import { createCliSession } from '../src/cli/session.mjs';
import { renderAsciiPlot, renderValueTable } from '../src/cli/plot.mjs';

test('renderAsciiPlot plots f(x) with axes and bounds', () => {
  const s = createCliSession();
  const plot = renderAsciiPlot('x^2 - 4', s, { xmin: -4, xmax: 4, width: 30, height: 10 });
  assert.ok(plot.includes('y = x^2 - 4'));
  assert.ok(plot.includes('*'));
  assert.ok(plot.includes('─') || plot.includes('│'));
});

test('renderValueTable generates formatted x/y table', () => {
  const s = createCliSession();
  const tbl = renderValueTable('2*x + 1', s, { start: 0, step: 1, count: 4 });
  assert.ok(tbl.includes('2*x + 1'));
  assert.ok(tbl.includes(' 3 | 7'));
});
