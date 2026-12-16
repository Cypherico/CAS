import assert from 'node:assert/strict';

const playwright = await import(process.env.STUDY_CAS_PLAYWRIGHT ?? 'playwright');
const browserType = playwright[process.env.STUDY_CAS_BROWSER ?? 'chromium'];
const browser = await browserType.launch({ executablePath: process.env.STUDY_CAS_CHROMIUM });
const base = new URL(process.env.STUDY_CAS_URL ?? 'http://127.0.0.1:4173/');
const landing = new URL('study/', base);

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
  });
  // WebKit's viewport observers need real rendering frames.
  const useClock = browserType.name() !== 'webkit';
  if (useClock) await page.clock.install();
  const advance = milliseconds => useClock
    ? page.clock.runFor(milliseconds)
    : new Promise(resolve => setTimeout(resolve, milliseconds));
  await page.goto(landing.href);
  const chapter = name => page.getByRole('button', { name, exact: true });
  const pause = page.getByRole('button', { name: 'Pause demonstration' });
  const play = page.getByRole('button', { name: 'Play demonstration' });
  const result = page.locator('.sample-answer');
  const pointLabel = page.locator('.point-label');
  await pause.waitFor();
  // The graph starts when the browser observes the instrument in the viewport.
  await page.locator('.instrument').evaluate(instrument =>
    Promise.allSettled(instrument.getAnimations().map(animation => animation.finished)));
  for (let step = 0; step < 65 && !await pointLabel.isVisible(); step++) await advance(100);
  assert.ok(await pointLabel.isVisible());
  assert.equal(await pointLabel.textContent(), '(3, 5)');
  await pause.click();
  await advance(8000);
  assert.equal(await chapter('Graphs').getAttribute('aria-pressed'), 'true');

  await chapter('Symbolic').focus();
  await page.keyboard.press('Enter');
  const fractions = result.locator('mfrac');
  assert.equal(await fractions.count(), 2);
  assert.deepEqual(await fractions.locator('mrow > mn').allTextContents(), ['5', '13', '5', '13']);
  assert.deepEqual(await fractions.locator(':scope > mn').allTextContents(), ['2', '2']);
  assert.deepEqual(await fractions.locator(':scope > mrow > mo').allTextContents(), ['−', '+']);

  await chapter('Probability').click();
  const binomialTail = Array.from({ length: 13 }, (_, i) => {
    const k = 8 + i;
    let choose = 1;
    for (let j = 1; j <= k; j++) choose *= (21 - j) / j;
    return choose * 0.35 ** k * 0.65 ** (20 - k);
  }).reduce((total, term) => total + term, 0);
  assert.ok(Math.abs(Number(await result.textContent()) - binomialTail) < 5e-8);
  await page.getByRole('button', { name: 'Replay example' }).click();
  await advance(1550);
  assert.ok(await page.locator('.sample-wizard').isVisible());
  assert.equal(await page.locator('.sample-wizard dd').first().textContent(), '20');
  await advance(3000);
  assert.ok(await result.isVisible());
  await advance(4000);
  assert.equal(await chapter('Graphs').getAttribute('aria-pressed'), 'true');

  // Move the animated region outside the viewport while leaving playback enabled.
  await page.evaluate(() => {
    document.body.style.paddingBottom = '150vh';
    window.scrollTo(0, document.body.scrollHeight);
    // Let the browser deliver its viewport change before fast-forwarding timers.
    return new Promise(resolve => {
      const observer = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) return;
        observer.disconnect();
        resolve();
      });
      observer.observe(document.querySelector('.instrument'));
    });
  });
  await advance(250);
  const offset = await page.locator('.curve').last().getAttribute('stroke-dashoffset');
  await advance(9000);
  assert.equal(await chapter('Graphs').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('.curve').last().getAttribute('stroke-dashoffset'), offset);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await play.waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { document.body.style.paddingBottom = ''; window.scrollTo(0, 0); });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth));
  await advance(10000);
  assert.equal(await chapter('Graphs').getAttribute('aria-pressed'), 'true');
  assert.ok(await page.locator('.point-label').isVisible());

  const preview = await page.request.get(new URL('share.png', landing).href);
  assert.ok(preview.ok());
  assert.match(preview.headers()['content-type'], /image\/png/);
  const png = await preview.body();
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);

  await page.getByRole('main').getByRole('link', { name: 'Open calculator' }).first().click();
  assert.equal(page.url(), base.href);
  await page.locator('#keypad .key').first().waitFor();
  await page.locator('#entry').fill('2^8');
  await page.locator('#entry').press('Enter');
  const answer = page.locator('.calculation button').last();
  await answer.waitFor();
  assert.equal(await answer.textContent(), '256');
  assert.deepEqual(errors, []);
  console.log('Landing playback, exact and numerical results, reduced motion, viewport pause, sharing assets and calculator launch passed.');
} finally {
  await browser.close();
}
