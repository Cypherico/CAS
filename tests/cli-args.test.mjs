import test from 'node:test';
import assert from 'node:assert/strict';
import { CLI_VERSION, HELP_TEXT, parseCliArgs } from '../src/cli/args.mjs';

test('parseCliArgs handles defaults and flags', () => {
  const def = parseCliArgs([]);
  assert.equal(def.exact, true);
  assert.equal(def.angle, 'rad');
  assert.equal(def.digits, 6);
  assert.equal(def.complex, 'real');

  const parsed = parseCliArgs([
    '--approx', '--angle', 'deg', '--digits=10', '--complex', 'polar',
    '--steps', '--latex', '--pretty', '--json', '--time', '-q', '--no-color',
    '-e', 'sin(30)', '-e', '2+2', '-f', 'script.cas', '-d', 'work.studycas',
    'expand((x+1)^2)',
  ]);
  assert.equal(parsed.exact, false);
  assert.equal(parsed.angle, 'deg');
  assert.equal(parsed.digits, 10);
  assert.equal(parsed.complex, 'polar');
  assert.equal(parsed.steps, true);
  assert.equal(parsed.latex, true);
  assert.equal(parsed.pretty, true);
  assert.equal(parsed.json, true);
  assert.equal(parsed.time, true);
  assert.equal(parsed.quiet, true);
  assert.equal(parsed.color, false);
  assert.deepEqual(parsed.evals, ['sin(30)', '2+2']);
  assert.equal(parsed.file, 'script.cas');
  assert.equal(parsed.doc, 'work.studycas');
  assert.deepEqual(parsed.positionals, ['expand((x+1)^2)']);
});

test('parseCliArgs rejects invalid values and unknown options', () => {
  assert.throws(() => parseCliArgs(['--angle', 'turns']), /Invalid angle/);
  assert.throws(() => parseCliArgs(['--digits', '0']), /Digits must be 1\.\.15/);
  assert.throws(() => parseCliArgs(['--complex', 'quat']), /Invalid complex/);
  assert.throws(() => parseCliArgs(['--unknown-flag']), /Unknown option/);
  assert.throws(() => parseCliArgs(['-e']), /Missing value/);
  assert.ok(HELP_TEXT.includes('study-cas'));
  assert.ok(CLI_VERSION.length > 0);
});
