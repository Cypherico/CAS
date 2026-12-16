// Headless Chromium. Distinct contexts give cold HTTP and application caches.
// Durations include the automation round trip for input and graph wheel events.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
const { chromium } = await import(process.env.STUDY_CAS_PLAYWRIGHT ?? 'playwright');
const [url, screenshotDir] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.STUDY_CAS_CHROMIUM });
const samples = { load: [], edit: [], wheel: [] };
try {
  for (let i = 0; i < 15; i++) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.goto(url);
    const entry = page.locator('#entry');
    await entry.waitFor();
    samples.load.push(await page.evaluate(() => performance.getEntriesByType('navigation')[0].loadEventEnd));
    for (const c of 'solve(x^2-1,x)') {
      const start = performance.now();
      await entry.pressSequentially(c);
      samples.edit.push(performance.now() - start);
    }
    await entry.fill('invBinom(0.5,13,0.5)');
    await entry.press('Enter');
    await page.locator('#history button[aria-label^="Recall result "]').last().waitFor();
    if (screenshotDir && i === 0) {
      await mkdir(screenshotDir, { recursive: true });
      await page.screenshot({ path: join(screenshotDir, 'quantile.png') });
    }
    await page.getByRole('button', { name: 'Insert page', exact: true }).click();
    await page.getByRole('button', { name: 'B Graphs', exact: true }).click();
    const f1 = page.getByRole('textbox', { name: 'f1(x)', exact: true });
    await f1.fill('sin(x)+x/3');
    await f1.press('Enter');
    const plot = page.locator('#plot');
    await plot.locator('.plot-curve').first().waitFor();
    await plot.hover();
    for (let j = 0; j < 8; j++) {
      const start = performance.now();
      await page.mouse.wheel(0, j % 2 ? 48 : -48);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      samples.wheel.push(performance.now() - start);
    }
    await page.close();
  }
  for (const [name, values] of Object.entries(samples)) {
    values.sort((a, b) => a - b);
    const percentiles = [.5, .95, .99].map(p => values[Math.ceil(p*values.length)-1].toFixed(2));
    console.log(name, values.length, ...percentiles);
  }
} finally { await browser.close(); }
