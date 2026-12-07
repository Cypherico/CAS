import { strict as assert } from 'node:assert';
import { readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { calculate } from '../src/core/engine.mjs';
import { numeric, real } from '../src/core/numbers.mjs';
import { format } from '../src/core/values.mjs';
import inventory from './fixtures/exam2-inventory.json' with { type: 'json' };

const fixtureDir = new URL('./fixtures/', import.meta.url);
const modules = (await readdir(fixtureDir)).filter(name => /^exam2-.*\.mjs$/.test(name)).sort();
const rows = (await Promise.all(modules.map(name => import(new URL(name, fixtureDir)))))
  .flatMap(module => module.default);
const paperLabel = ({ year, edition }) => edition ? year + ' ' + edition : String(year);
const locator = (paper, question) => paperLabel(paper) + ' ' + question;
const labels = new Set(inventory.flatMap(paper => paper.questions.map(question => locator(paper, question))));
const statuses = new Set(['full', 'alternative', 'partial', 'unsupported', 'independent']);

test('VCAA Exam 2 fixtures account for every source locator', () => {
  const covered = new Set();
  for (const row of rows) {
    const { year, question, topic, checks, notes, status, workflow } = row;
    const label = locator(row, question);
    assert.ok(labels.has(label), 'Unknown question: ' + label);
    if (year >= 2026) {
      assert.ok(!covered.has(label), 'Duplicate classification: ' + label);
      assert.ok(statuses.has(status) && workflow, 'Missing workflow classification: ' + label);
      if (status === 'full' || status === 'alternative') assert.ok(checks.length, 'Missing workflow check: ' + label);
      if (status !== 'full') assert.ok(notes, 'Missing manual steps or limitations: ' + label);
      if (status === 'independent' || status === 'unsupported') assert.equal(checks.length, 0, 'Unexpected calculator check: ' + label);
    }
    covered.add(label);
    assert.ok(topic && (checks.length || notes), 'Missing calculation or audit note: ' + label);
    for (const check of checks) {
      assert.ok(check.source && ['number', 'string'].includes(typeof check.expected), 'Incomplete check: ' + label);
    }
  }
  assert.deepEqual(covered, labels);
});

for (const row of rows) {
  const { question, topic, checks } = row;
  if (!checks.length) continue;
  test('VCAA ' + paperLabel(row) + ' Exam 2 ' + question + ' · ' + topic, () => {
    for (const { source, expected, settings, approximate, tolerance } of checks) {
      const numerical = typeof expected === 'number';
      const { result } = calculate({ source, settings, forceApproximate: approximate ?? numerical });
      if (!numerical) {
        assert.equal(format(result), expected, source);
      } else {
        assert.ok(numeric(result), source + ' returned ' + format(result));
        const limit = tolerance ?? 1e-8 * Math.max(1, Math.abs(expected));
        assert.ok(Math.abs(real(result) - expected) <= limit, source + ' returned ' + real(result) + ', expected ' + expected);
      }
    }
  });
}
