// Replay the published fixture entries through a fresh Calculator document.
// Classification is inherited from the fixture. A passing entry can be only
// one intermediate calculation in a question.
import { readdir, writeFile } from 'node:fs/promises';
const { chromium } = await import(process.env.STUDY_CAS_PLAYWRIGHT ?? 'playwright');
const url = process.argv[2] ?? 'http://127.0.0.1:4173/';
const output = process.argv[3] ?? 'exam-matrix.json';
const dir = new URL('../tests/fixtures/', import.meta.url);
const files = (await readdir(dir)).filter(name => /^exam2-.*\.mjs$/.test(name)).sort();
const results = [];
const browser = await chromium.launch({ executablePath: process.env.STUDY_CAS_CHROMIUM });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  page.on('dialog', dialog => dialog.accept());
  await page.goto(url);
  const entry = page.getByRole('textbox', { name: 'Expression', exact: true });
  const modifier = await page.evaluate(() => /Mac|iPhone|iPad/.test(navigator.platform) ? 'Meta' : 'Control');
  for (const file of files) {
    for (const row of (await import(new URL(file, dir))).default) {
      const record = { paper: [row.year, row.edition].filter(Boolean).join(' '), id: row.question, topic: row.topic,
        workflow: row.workflow, classification: row.status ?? 'unclassified', manual: row.notes, checks: [] };
      for (const check of row.checks) {
        await page.locator('#key-file').click();
        await page.keyboard.press('1');
        await page.keyboard.press('1');
        if (check.settings?.angle === 'degree') await page.getByRole('button', { name: 'Switch angle mode' }).click();
        const start = performance.now();
        const attempt = { source: check.source, expected: check.expected, approximate: check.approximate ?? typeof check.expected === 'number' };
        try {
          await entry.fill(check.source);
          await entry.press(attempt.approximate ? modifier + '+Enter' : 'Enter');
          const answer = page.locator('#history button[aria-label^="Recall result "]').last();
          await answer.waitFor();
          attempt.actual = (await answer.getAttribute('aria-label')).slice('Recall result '.length);
          if (typeof check.expected === 'number') {
            const value = Number(attempt.actual.replace('−','-'));
            attempt.pass = Number.isFinite(value) && Math.abs(value-check.expected) <=
              (check.tolerance ?? 1e-8 * Math.max(1, Math.abs(check.expected)));
          } else attempt.pass = attempt.actual === check.expected;
        } catch (error) {
          attempt.pass = false;
          attempt.error = (await page.locator('#message').innerText()) || error.message.split('\n')[0];
        }
        attempt.ms = Math.round(performance.now() - start);
        record.checks.push(attempt);
      }
      results.push(record);
    }
    await writeFile(output, JSON.stringify(results, null, 2) + '\n');
  }
} finally { await browser.close(); }
const checks = results.flatMap(row => row.checks);
const failed = checks.filter(check => !check.pass);
console.log(checks.length - failed.length + '/' + checks.length + ' browser entries matched · ' + output);
process.exitCode = Number(failed.length !== 0);
