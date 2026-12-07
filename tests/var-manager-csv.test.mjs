import test from 'node:test';
import assert from 'node:assert/strict';
import { emptySheet, exportSheetToCsv, parseCsvToSheetCells } from '../src/spreadsheet/data.mjs';

test('parseCsvToSheetCells and exportSheetToCsv round-trip CSV data cleanly', () => {
  const csv = '1,2,3\n4,"5,6",7';
  const cells = parseCsvToSheetCells(csv);
  assert.equal(cells.a1, '1');
  assert.equal(cells.b2, '5,6');
  assert.equal(cells.c2, '7');

  const exported = exportSheetToCsv({ ...emptySheet(), cells });
  assert.equal(exported, '1,2,3\n4,"5,6",7');
});
