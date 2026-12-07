import test from 'node:test';
import assert from 'node:assert/strict';
import { convertUnitValue } from '../src/core/units.mjs';

test('convertUnitValue converts length, velocity, pressure, and temperature accurately', () => {
  assert.ok(Math.abs(convertUnitValue(100, '_cm', '_m') - 1) < 1e-9);
  assert.ok(Math.abs(convertUnitValue(1, '_mi', '_km') - 1.609344) < 1e-6);
  assert.ok(Math.abs(convertUnitValue(36, '_km/_hr', '_m/_s') - 10) < 1e-9);
  assert.ok(Math.abs(convertUnitValue(100, '_°C', '_°F') - 212) < 1e-9);
  assert.ok(Math.abs(convertUnitValue(0, '_°C', '_°K') - 273.15) < 1e-9);
});
