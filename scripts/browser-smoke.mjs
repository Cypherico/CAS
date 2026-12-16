import { readFile, realpath } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { storageKey } from '../src/core/documents.mjs';
import { calculatorCases, graphCases } from '../tests/fixtures/command-cases.mjs';

const { chromium } = await import(process.env.STUDY_CAS_PLAYWRIGHT ?? 'playwright');
const browser = await chromium.launch({
  executablePath: process.env.STUDY_CAS_CHROMIUM,
  args: process.env.STUDY_CAS_SINGLE_PROCESS ? ['--single-process'] : [],
});
try {
  const live = process.env.STUDY_CAS_URL;
  const url = live ?? 'http://study-cas.test/CAS/';
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: live ? 'allow' : 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  const root = await realpath('dist');
  if (!live) await context.route('http://study-cas.test/**', async route => {
    const pathname = new URL(route.request().url()).pathname;
    assert.ok(pathname.startsWith('/CAS/'), 'Request left the project-site path: ' + pathname);
    const path = pathname.slice('/CAS'.length);
    if (path === '/offline.js') {
      await route.fulfill({ status: 404 });
      return;
    }
    const file = path === '/' ? '/index.html' : path;
    assert.match(file, /^\/(index\.html|workbench\.css|icon\.svg|manifest\.webmanifest|src\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.mjs)$/);
    const contentType = { html: 'text/html', mjs: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', webmanifest: 'application/manifest+json' }[file.split('.').pop()];
    await route.fulfill({ body: await readFile(root + file), contentType });
  });
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => dialog.accept());
  const startupWorker = page.waitForEvent('worker', {
    predicate: worker => worker.url().endsWith('/src/core/worker.mjs'),
  });
  await page.goto(url);
  await startupWorker;
  const auditCases = {
    calculator: Object.entries(calculatorCases).map(([name, [source]]) => [name, source]),
    graphs: Object.entries(graphCases),
  };
  const renderingFailures = await page.evaluate(async ({ calculator, graphs }) => {
    const [{ calculate }, { graphFunction }, { spatialExpression }, { mathDisplay }] = await Promise.all([
      import(new URL('src/core/engine.mjs', document.baseURI)),
      import(new URL('src/graphs/graph.mjs', document.baseURI)),
      import(new URL('src/ui/templates.mjs', document.baseURI)),
      import(new URL('src/ui/math-display.mjs', document.baseURI)),
    ]);
    const surface = document.createElement('div');
    surface.style.cssText = 'position:fixed; left:-2000px; width:1000px; font-size:20px';
    document.body.append(surface);
    const measurable = math => {
      surface.replaceChildren(math);
      const { width, height } = math.getBoundingClientRect();
      return width > 0 && height > 0;
    };
    const failures = [];
    for (const [name, source] of calculator) {
      try {
        if (!measurable(spatialExpression(source, -1, -1))) failures.push(name + ' input');
        if (!measurable(mathDisplay(calculate({ source }).result, 12))) failures.push(name + ' result');
      } catch (error) { failures.push(name + ' · ' + error.message); }
    }
    for (const [name, [source, x, expected]] of graphs) {
      try {
        const value = graphFunction(source, {}, {})(x);
        if (!measurable(spatialExpression(source, -1, -1)) || !Number.isFinite(value) ||
            Math.abs(value - expected) > 1e-7 * Math.max(1, Math.abs(expected))) failures.push('Graph ' + name);
      } catch (error) { failures.push('Graph ' + name + ' · ' + error.message); }
    }
    surface.remove();
    return failures;
  }, auditCases);
  assert.deepEqual(renderingFailures, []);
  assert.equal(await page.locator('.app-mark, .window-title, .toolbox-header').count(), 0);
  assert.ok((await page.locator('.document-tabs').boundingBox()).y < (await page.locator('.paper').boundingBox()).y);
  async function checkKeycaps() {
    const issues = await page.locator('#keypad .key').evaluateAll(keys => keys.flatMap(key => {
      const box = key.getBoundingClientRect();
      const content = [...key.querySelectorAll('.primary, .secondary:not(:empty), svg')].map(element => {
        if (element instanceof SVGElement) return element.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(element);
        return range.getBoundingClientRect();
      });
      const tolerance = 1; // Font metrics and fractional CSS pixels.
      return box.height > box.width + tolerance || content.some(label => label.left < box.left - tolerance ||
        label.right > box.right + tolerance || label.top < box.top - tolerance || label.bottom > box.bottom + tolerance)
        ? [key.id] : [];
    }));
    assert.deepEqual(issues, []);
  }
  await checkKeycaps();
  const entry = page.locator('#entry');
  const keypad = id => page.locator('#key-' + id).click();
  const result = (label, selector = '#history') => page.locator(selector).getByRole('button', { name: 'Recall result ' + label, exact: true }).last();
  const menu = page.locator('#menu-panel');
  const select = label => menu.getByRole('button', { name: label, exact: true }).click();
  const options = async (name, option) => {
    if (name === 'Document') {
      await keypad('file');
      if (option === 'Document Settings…') {
        await select('7 Settings & Status');
        await select('2 ' + option);
        return;
      }
      await select('1 File');
      await select((option === 'New Document' ? '1 ' : '4 ') + option);
      return;
    }
    else if (name === 'Display') await page.getByRole('button', { name: 'Display options' }).click();
    else if (name === 'Home') await keypad('home');
    else {
      await keypad('menu');
      await select('1 Actions');
    }
    await select(option);
  };

  await entry.fill('normCdf(-∞,0,0,1)');
  await entry.evaluate(input => {
    input.value = '';
    input.dispatchEvent(new Event('selectionchange'));
    input.dispatchEvent(new InputEvent('input', { inputType: 'deleteContentBackward', bubbles: true }));
  });
  assert.equal(await entry.inputValue(), '', 'An early selection event restored the previous expression');

  await entry.fill('x+2');
  await keypad('right-paren');
  assert.equal(await entry.inputValue(), '(x+2)');
  await entry.press('^');
  assert.equal(await entry.inputValue(), '(x+2)^(□)');
  await entry.press('3');
  assert.equal(await entry.inputValue(), '(x+2)^(3)');
  await entry.fill('(x+2)');
  await entry.press('Backspace');
  assert.equal(await entry.inputValue(), '(x+2');
  await entry.press(')');
  assert.equal(await entry.inputValue(), '(x+2)');
  await entry.evaluate(input => input.setSelectionRange(0, 0));
  await entry.press('Delete');
  assert.equal(await entry.inputValue(), '');

  const alphabet = 'abcdefghijklmnopqrstuvwxyz';
  await entry.fill('');
  for (const letter of alphabet) await keypad(letter);
  assert.equal(await entry.inputValue(), alphabet);
  await entry.fill('');
  for (const letter of alphabet) {
    await keypad('shift');
    await keypad(letter);
  }
  assert.equal(await entry.inputValue(), alphabet.toUpperCase());
  await entry.fill('');
  const digits = '0123456789';
  for (const digit of digits) await keypad(digit);
  assert.equal(await entry.inputValue(), digits);
  await entry.fill('');

  await entry.fill('1');
  await keypad('divide');
  await keypad('3');
  await keypad('enter');
  await result('1/3').waitFor();
  await entry.press('ArrowUp');
  await entry.press('Enter');
  assert.equal(await entry.inputValue(), '1/3');
  await keypad('ctrl');
  await keypad('enter');
  await result('0.333333333333').waitFor();

  await keypad('ctrl');
  await keypad('divide');
  assert.equal(await entry.inputValue(), '(□)/(□)');
  await entry.press('2');
  await entry.press('Tab');
  await keypad('5');
  await keypad('enter');
  await result('2/5').waitFor();

  await keypad('catalog');
  await page.locator('#filter').fill('factor');
  await page.locator('#filter').press('Enter');
  assert.equal(await entry.inputValue(), 'factor()');
  await entry.press('x');
  await entry.press('^');
  await entry.press('2');
  await entry.press('ArrowRight');
  await entry.press('-');
  await entry.press('1');
  await entry.press('Enter');
  await result('(x+1)*(x-1)').waitFor();

  await entry.fill('5→a');
  await entry.press('Enter');
  await result('5').waitFor();
  await keypad('file');
  await select('4 Insert');
  await select('3 Calculator');
  await entry.fill('a+2');
  await entry.press('Enter');
  await result('7').waitFor();
  await keypad('file');
  await select('4 Insert');
  await select('1 Problem');
  await entry.fill('a+2');
  await entry.press('Enter');
  await result('a+2').waitFor();
  await keypad('scratch');
  await entry.fill('8→a');
  await entry.press('Enter');
  await result('8').waitFor();
  await keypad('scratch');
  await result('a+2').waitFor();

  assert.equal(await page.locator('#device-display').count(), 0);
  const chord = await page.evaluate(() => /Mac|iPhone|iPad/.test(navigator.platform) ? 'Meta+m' : 'Control+m');
  const cursor = () => entry.evaluate(input => [input.selectionStart, input.selectionEnd]);
  const modifier = chord.split('+')[0];
  await entry.fill('');
  await keypad('exp');
  assert.equal(await entry.inputValue(), 'e^(□)');
  assert.equal(await page.locator('#template-preview msup .euler-constant').textContent(), 'e');
  assert.equal(await page.locator('#key-exp sup').textContent(), 'x');
  await entry.fill('');
  await keypad('ctrl');
  await keypad('exp');
  assert.equal(await entry.inputValue(), 'ln()');
  await entry.fill('');
  await keypad('pi');
  assert.equal(await menu.getAttribute('aria-label'), 'Pi Symbols');
  await select('π');
  assert.equal(await entry.inputValue(), 'π');
  await keypad('ctrl');
  await keypad('pi');
  assert.equal(await menu.getAttribute('aria-label'), 'Symbols');
  await page.keyboard.press('Escape');
  await page.locator('#key-pi').click({ modifiers: [modifier] });
  assert.equal(await menu.getAttribute('aria-label'), 'Symbols');
  await select('e');
  assert.equal(await entry.inputValue(), 'πe');
  await entry.dispatchEvent('keydown', {
    key: 'π', bubbles: true, cancelable: true, metaKey: modifier === 'Meta',
    altKey: modifier === 'Meta', ctrlKey: modifier === 'Control',
  });
  assert.equal(await menu.getAttribute('aria-label'), 'Symbols');
  await page.keyboard.press('Escape');
  await entry.fill('');
  await page.keyboard.down(modifier);
  assert.equal(await page.locator('#key-ctrl').evaluate(key => key.classList.contains('keyboard-pressed')), true);
  assert.equal(await page.locator('#key-ctrl').getAttribute('aria-pressed'), 'true');
  await page.keyboard.press('/');
  await page.keyboard.up(modifier);
  assert.equal(await entry.inputValue(), '(□)/(□)');
  const mathCaret = page.locator('.math-edit-caret');
  await mathCaret.waitFor();
  await entry.press('2');
  await entry.press('ArrowDown');
  assert.deepEqual(await cursor(), [5, 6]);
  assert.ok((await mathCaret.boundingBox()).height >= 8);
  await entry.press('5');
  await entry.press('Enter');
  await result('2/5').waitFor();
  const existingRow = page.locator('#history .calculation').last();
  await existingRow.evaluate(row => { row.dataset.smokeReuse = 'true'; });
  await entry.fill('');
  await page.locator('#key-power').click({ modifiers: [modifier] });
  assert.equal(await entry.inputValue(), 'root[□](□)');
  await entry.fill('');
  await entry.press(modifier + '+Shift+Digit6');
  assert.equal(await entry.inputValue(), 'root[□](□)');
  await entry.fill('2');
  await keypad('multiply');
  await entry.press('4');
  assert.equal(await page.locator('#entry-mirror').textContent(), '2·4');
  await entry.press('Enter');
  await result('8').waitFor();
  assert.equal(await page.locator('#history .calculation[data-smoke-reuse="true"]').count(), 1);
  await entry.fill('');
  await keypad('ctrl');
  await keypad('square');
  assert.equal(await entry.inputValue(), 'sqrt(□)');
  const radicalBox = page.locator('#template-preview .math-radicand mspace.math-empty');
  await radicalBox.waitFor();
  assert.equal(await radicalBox.evaluate(box => getComputedStyle(box).outlineStyle), 'dashed');
  assert.ok((await radicalBox.boundingBox()).width > 8);
  assert.ok(await radicalBox.evaluate(box => {
    const radical = box.closest('.math-radical').getBoundingClientRect();
    const field = box.getBoundingClientRect();
    return radical.bottom - field.bottom < 2 && field.top - radical.top < 4;
  }));
  await page.waitForFunction(() => document.querySelector('.math-edit-caret')?.getAnimations().some(
    animation => animation.animationName === 'math-caret-blink' && animation.playState === 'running'));
  await entry.press('8');
  await entry.press('1');
  await entry.press('Enter');
  await result('9').waitFor();
  await keypad('catalog');
  await page.locator('#filter').fill('sqrt');
  await page.locator('#filter').press('Enter');
  assert.equal(await entry.inputValue(), 'sqrt(□)');
  await entry.fill('');
  await page.keyboard.insertText('√');
  assert.equal(await entry.inputValue(), 'sqrt(□)');
  await entry.fill('4→x');
  await entry.press('Enter');
  await page.getByRole('button', { name: 'Recall expression 4→x', exact: true }).waitFor();
  await entry.fill('x+e');
  assert.deepEqual(await page.locator('#entry-mirror .bound-symbol').allTextContents(), ['x', 'e']);
  const emphasisWidth = await page.locator('#entry-mirror').evaluate(mirror => {
    const range = document.createRange();
    range.selectNodeContents(mirror);
    const styledWidth = range.getBoundingClientRect().width;
    const plain = mirror.cloneNode(false);
    plain.textContent = mirror.textContent;
    plain.style.visibility = 'hidden';
    mirror.after(plain);
    range.selectNodeContents(plain);
    const width = range.getBoundingClientRect().width;
    plain.remove();
    return styledWidth - width;
  });
  assert.ok(Math.abs(emphasisWidth) < .1, 'Symbol emphasis must preserve the input caret position');
  await entry.fill('DelVar x');
  await entry.press('Enter');
  await page.getByRole('button', { name: 'Recall expression DelVar x', exact: true }).waitFor();
  await entry.fill('solve(sin(x)=0,x)');
  await entry.press('Enter');
  await page.locator('#history .calculation').last().locator('msub').first().waitFor();

  await entry.fill('define stationary(x)=sin(x)+cos(x/3)');
  await entry.press('Enter');
  await page.getByRole('button', { name: 'Recall expression define stationary(x)=sin(x)+cos(x/3)', exact: true }).waitFor();
  await entry.fill('solve(d(stationary(x),x)=0,x)');
  await entry.press('Enter');
  const mixedTrig = page.locator('#history .calculation').last().getByRole('button', {
    name: /^Recall result x=1\.41841240384.*17\.0935420409/,
  });
  await mixedTrig.waitFor();
  assert.equal((await mixedTrig.getAttribute('aria-label')).split(' or ').length, 6);

  await entry.fill('linSolve(system(x+y=3,x-y=1),{x,y})→examcoeff:examcoeff[1]+10*examcoeff[2]');
  await entry.press('Enter');
  await page.locator('#history .calculation').last().getByRole('button', { name: 'Recall result 12', exact: true }).waitFor();


  await entry.fill('');
  const fraction = () => entry.press(modifier + '+/');
  await fraction();
  await entry.press('Backspace');
  assert.equal(await entry.inputValue(), '');
  await entry.fill('1+x');
  await fraction();
  assert.equal(await entry.inputValue(), '(1+x)/(□)');
  assert.deepEqual(await cursor(), [7, 8]);
  await entry.press('Delete');
  assert.equal(await entry.inputValue(), '1+x');
  await entry.press(modifier + '+z');
  assert.equal(await entry.inputValue(), '(1+x)/(□)');
  await entry.press('3');
  await entry.press('^');
  await entry.press('2');
  await page.locator('#template-preview mfrac msup').waitFor();
  await mathCaret.waitFor();
  assert.equal(await entry.inputValue(), '(1+x)/(3^(2))');
  await entry.press('Enter');
  await result('(1+x)/9').waitFor();
  await entry.fill('');
  await page.keyboard.down('7');
  assert.equal(await page.locator('#key-7').evaluate(key => key.classList.contains('keyboard-pressed')), true);
  await page.keyboard.up('7');
  await page.waitForFunction(() => !document.querySelector('#key-7').classList.contains('keyboard-pressed'));
  await entry.fill('');
  await keypad('templates');
  await select('Logarithm with Base');
  await page.locator('#template-preview msub').waitFor();
  await mathCaret.waitFor();
  assert.equal(await page.locator('.entry-mirror').isVisible(), false);
  assert.equal(await entry.inputValue(), 'log[□](□)');
  await entry.press('2');
  await entry.press('ArrowRight');
  assert.deepEqual(await cursor(), [7, 8]);
  await entry.press('8');
  await entry.press('Backspace');
  assert.equal(await entry.inputValue(), 'log[2](□)');
  await entry.press(modifier + '+z');
  assert.equal(await entry.inputValue(), 'log[2](8)');
  await entry.press(modifier + '+Shift+z');
  assert.equal(await entry.inputValue(), 'log[2](□)');
  await entry.press('8');
  await entry.press('Enter');
  await result('3').waitFor();
  await entry.fill('');
  await keypad('templates');
  await select('Power');
  await entry.press('2');
  await entry.press('ArrowUp');
  await entry.press('3');
  assert.equal(await entry.inputValue(), '2^(3)');
  await entry.press('Enter');
  await result('8').waitFor();
  await entry.fill('');

  await page.keyboard.press(chord);
  await page.keyboard.press('3');
  await page.keyboard.press('1');
  assert.equal(await entry.inputValue(), 'solve()');
  assert.deepEqual(await cursor(), [6, 6]);
  await page.keyboard.type('x^2');
  await page.locator('#template-preview msup').waitFor();
  await mathCaret.waitFor();
  await entry.press('ArrowRight');
  await page.keyboard.type('-5x+6=0,x');
  assert.equal(await entry.inputValue(), 'solve(x^(2)-5x+6=0,x)');
  assert.equal(await page.locator('#template-preview .recognized-command').textContent(), 'solve');
  assert.equal(await page.locator('#template-preview .matching-bracket').count(), 2);
  await entry.press('Enter');
  await result('x=2 or x=3').waitFor();

  for (const [open, close] of [['(', ')'], ['[', ']'], ['{', '}']]) {
    await entry.fill('');
    await page.keyboard.type(open);
    assert.equal(await entry.inputValue(), open + close);
    assert.deepEqual(await cursor(), [1, 1]);
    await page.keyboard.type(close);
    assert.equal(await entry.inputValue(), open + close);
    assert.deepEqual(await cursor(), [2, 2]);
  }
  await entry.fill('[(x)]');
  await entry.press('End');
  await keypad('del');
  assert.equal(await entry.inputValue(), '[(x)');
  await entry.fill('[(x)]');
  await entry.evaluate(input => input.setSelectionRange(3, 3));
  await entry.press('Delete');
  assert.equal(await entry.inputValue(), '[(x]');
  await entry.fill('[(x)]');
  await entry.evaluate(input => input.setSelectionRange(4, 4));
  await keypad('del');
  assert.equal(await entry.inputValue(), '[(x]');
  await entry.fill('');

  async function systemWizard(path, title) {
    await page.keyboard.press(chord);
    for (const key of ['3', '7', path]) await page.keyboard.press(key);
    const dialog = page.getByRole('dialog', { name: title });
    await dialog.waitFor();
    return dialog;
  }
  const general = await systemWizard('1', 'Solve a System of Equations');
  await general.getByLabel('Number of equations').fill('3');
  await general.getByLabel('Variables').fill('u,u,w');
  await general.getByRole('button', { name: 'OK' }).click();
  assert.equal(await general.isVisible(), true);
  await general.getByLabel('Variables').fill('u,v,w');
  await general.getByRole('button', { name: 'OK' }).click();
  assert.equal(await entry.inputValue(), 'solve(system(□,□,□),{u,v,w})');
  assert.deepEqual(await cursor(), [13, 14]);
  for (const [i, equation] of ['u+v+w=6', 'u-v=0', 'w=2'].entries()) {
    await page.keyboard.type(equation);
    if (i < 2) await entry.press('ArrowDown');
  }
  await entry.press('Enter');
  await result('u=2 and v=2 and w=2').waitFor();

  const linear = await systemWizard('2', 'Solve a System of Linear Equations');
  await linear.getByRole('button', { name: 'Cancel' }).click();
  assert.equal(await entry.inputValue(), '');
  const reopened = await systemWizard('2', 'Solve a System of Linear Equations');
  await reopened.getByRole('button', { name: 'OK' }).click();
  assert.equal(await entry.inputValue(), 'linSolve(system(□,□),{x,y})');
  await page.keyboard.type('0.5x+y=3');
  await entry.press('Tab');
  await page.keyboard.type('x-y=0');
  await entry.press('Enter');
  await result('{2, 2}').waitFor();

  const symbolic = await systemWizard('2', 'Solve a System of Linear Equations');
  await symbolic.getByRole('button', { name: 'OK' }).click();
  await page.keyboard.type('ax+by=t');
  await entry.press('Tab');
  await page.keyboard.type('ax-by=s');
  await entry.press('Enter');
  await result('{(t+s)/(2*a), (t-s)/(2*b)}|a≠0 and b≠0').waitFor();

  await keypad('templates');
  async function paletteGeometry() {
    return page.locator('.template-palette .menu-items button').evaluateAll(buttons => buttons.map(button => {
      const tile = button.getBoundingClientRect();
      const all = [...button.querySelectorAll('math, math *')].map(glyph => glyph.getBoundingClientRect());
      const inside = all.every(box => !box.width || (box.left >= tile.left + 1 && box.right <= tile.right - 1 &&
        box.top >= tile.top + 1 && box.bottom <= tile.bottom - 1));
      return { name: button.getAttribute('aria-label'), inside };
    }));
  }
  const tiles = await paletteGeometry();
  assert.equal(tiles.length, 19);
  assert.deepEqual(tiles.filter(tile => !tile.inside), []);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.deepEqual((await paletteGeometry()).filter(tile => !tile.inside), []);
  await page.setViewportSize({ width: 1280, height: 900 });
  await select('Nth Root');
  assert.equal(await entry.inputValue(), 'root[□](□)');
  const rootTemplate = page.locator('#template-preview .math-nth-root');
  await rootTemplate.waitFor();
  assert.ok(await rootTemplate.evaluate(node => {
    const bounds = node.getBoundingClientRect();
    const parent = node.closest('#template-preview').getBoundingClientRect();
    return bounds.height > 12 && bounds.top >= parent.top && bounds.bottom <= parent.bottom;
  }));
  await entry.press('3');
  await entry.press('Tab');
  await page.keyboard.type('27');
  await entry.press('Enter');
  await page.getByRole('button', { name: 'Recall expression root[3](27)', exact: true }).waitFor();
  await entry.fill('root[□](□)');
  await rootTemplate.waitFor();
  const measureRootHeight = () => rootTemplate.evaluate(root => root.getBoundingClientRect().height);
  const rootHeight = await measureRootHeight();
  for (const [start, end] of [[5, 6], [8, 9]]) {
    await entry.evaluate((field, range) => field.setSelectionRange(...range), [start, end]);
    await page.waitForFunction(range => Boolean(document.querySelector(
      `#template-preview [data-math-slot="${range.join(':')}"] .math-caret-anchor`)), [start, end]);
    assert.ok(Math.abs((await measureRootHeight()) - rootHeight) < 1);
  }
  await entry.fill('sqrt((1)/(2)+root[3](8))');
  assert.ok(await page.locator('#template-preview .math-radical').first().evaluate(root => {
    const outline = root.getBoundingClientRect();
    return [...root.querySelectorAll('mfrac, .math-nth-root')].every(part => {
      const bounds = part.getBoundingClientRect();
      return bounds.top >= outline.top - 1 && bounds.bottom <= outline.bottom + 1;
    });
  }));
  for (const [source, letter] of [['sqrt(S)+S', 'S'], ['root[3](g)+g', 'g'], ['sqrt(8)+8', '8']]) {
    await entry.fill(source);
    const geometry = await page.locator('#template-preview math').evaluate((math, letter) => {
      const root = math.querySelector('.math-radical');
      const inner = root.querySelector('mtext');
      const outer = [...math.querySelectorAll('mtext')].find(node => node.textContent === '+' + letter);
      return { fontSizeDifference: Math.abs(parseFloat(getComputedStyle(inner).fontSize) - parseFloat(getComputedStyle(outer).fontSize)),
        baselineDifference: Math.abs(inner.getBoundingClientRect().bottom - outer.getBoundingClientRect().bottom),
        hookDepth: root.getBoundingClientRect().bottom - inner.getBoundingClientRect().bottom };
    }, letter);
    assert.ok(geometry.fontSizeDifference < 0.1, JSON.stringify({ source, ...geometry }));
    assert.ok(geometry.baselineDifference < 3, JSON.stringify({ source, ...geometry }));
    assert.ok(geometry.hookDepth < 4.5, JSON.stringify({ source, ...geometry }));
  }
  const radicalSource = 'sqrt(5x^2+2x)';
  await entry.fill(radicalSource);
  await entry.press('Enter');
  const radicalRow = page.getByRole('button', { name: 'Recall expression ' + radicalSource, exact: true }).locator('..');
  await radicalRow.locator('.math-radical').last().waitFor();
  assert.equal(await radicalRow.locator('.math-radical').count(), 2);
  for (const hook of await radicalRow.locator('.math-radical').all()) {
    assert.ok(await hook.evaluate(root => root.getBoundingClientRect().bottom -
      root.querySelector('.math-radicand').getBoundingClientRect().bottom < 2));
  }
  await entry.fill('define');
  await entry.press('Space');
  assert.equal(await entry.inputValue(), 'define ');
  await page.keyboard.insertText('piececheck(x)=');
  await keypad('templates');
  await select('Piecewise');
  await entry.press('2');
  await entry.press('^');
  await entry.press('x');
  await entry.press('ArrowRight');
  await entry.press('ArrowRight');
  assert.equal(await entry.evaluate(input => input.value.slice(input.selectionStart, input.selectionEnd)), '□');
  await page.keyboard.insertText('x<0');
  await entry.press('ArrowRight');
  await page.keyboard.insertText('x+1');
  await keypad('right-paren');
  assert.equal(await entry.inputValue(), 'define piececheck(x)=piecewise(2^(x),x<0,(x+1),□)');
  await entry.press('ArrowRight');
  await page.keyboard.insertText('x≥0');
  const piecewisePreview = page.locator('#template-preview .math-cases');
  assert.equal(await piecewisePreview.locator('mtr').count(), 2);
  assert.match(await page.locator('#template-preview math').textContent(), /^define\u00a0piececheck/);
  await entry.press('Enter');
  await page.getByRole('button', { name: /^Recall expression define piececheck/ }).waitFor();
  await entry.fill('piececheck(x)');
  await entry.press('Enter');
  const piecewiseResult = page.getByRole('button', { name: 'Recall expression piececheck(x)', exact: true }).locator('..')
    .locator('button').last().locator('.math-cases');
  await piecewiseResult.waitFor();
  assert.equal(await piecewiseResult.locator('mtr').count(), 2);
  await entry.fill('∫[□,□](□,□)');
  assert.ok(await page.locator('#template-preview msubsup').evaluate(bounds => {
    const [sign, lower, upper] = [...bounds.children].map(node => node.getBoundingClientRect());
    const midpoint = sign.top + sign.height / 2;
    return sign.height > 1.8 * lower.height && upper.bottom < midpoint && lower.top > midpoint;
  }));
  for (const symbol of ['∑', '∏']) {
    await entry.fill(symbol + '[□,□,□](□)');
    assert.ok(await page.locator('#template-preview munderover').evaluate(stack => {
      const [sign, lower, upper] = [...stack.children].map(node => node.getBoundingClientRect());
      const centered = part => Math.abs((part.left + part.right - sign.left - sign.right) / 2) < 2;
      return upper.bottom <= sign.top && lower.top >= sign.bottom && centered(upper) && centered(lower);
    }), symbol);
  }
  await entry.fill('');
  await keypad('ctrl');
  await keypad('power');
  assert.equal(await entry.inputValue(), 'root[□](□)');
  await entry.fill('');
  await keypad('templates');
  await select('Second Derivative');
  await page.locator('#template-preview mfrac').waitFor();
  await entry.press('x');
  await entry.press('Tab');
  await page.keyboard.type('x^3');
  await entry.press('Enter');
  await result('6*x').waitFor();
  await page.getByRole('button', { name: 'Recall expression d[x,2](x^(3))', exact: true }).locator('math mfrac').waitFor();

  const templateCases = [
    ['Fraction', ['7', '9'], '7/9'],
    ['Power', ['3', '4'], '81'],
    ['Square Root', ['144'], '12'],
    ['Nth Root', ['3', '-125'], '-5'],
    ['Exponential', ['0'], '1'],
    ['Logarithm with Base', ['3', '81'], '4'],
    ['Piecewise', ['19', '1=1', '31', '1=0'], '19'],
    ['Absolute Value', ['-56'], '56'],
    ['2 × 2 Matrix', ['5', '6', '7', '8'], '[5, 6; 7, 8]'],
    ['List', ['2,3,5'], '{2, 3, 5}'],
    ['First Derivative', ['x', 'x*x'], '2*x'],
    ['Sum', ['k', '1', '5', 'k'], '15'],
    ['Product', ['k', '1', '5', 'k'], '120'],
    ['Second Derivative', ['x', 'x*x'], '2'],
    ['Nth Derivative', ['x', '3', 'x*x*x'], '6'],
    ['Definite Integral', ['0', '3', 'x', 'x'], '9/2'],
    ['Indefinite Integral', ['x', 'x'], 'x^2/2'],
    ['Limit', ['x', '2', '', 'x+3'], '5'],
  ];
  assert.deepEqual([...templateCases.map(([name]) => name), 'System of Equations'].sort(),
    tiles.map(tile => tile.name).sort());
  for (const [name, fields, expected] of templateCases) {
    await entry.fill('');
    await keypad('templates');
    await select(name);
    const before = await page.locator('#history .calculation').count();
    for (const [i, value] of fields.entries()) {
      if (i) await entry.press('Tab');
      assert.equal(await entry.evaluate(input => input.value.slice(input.selectionStart, input.selectionEnd)), '□', name);
      if (value) await page.keyboard.type(value);
    }
    await entry.press('Enter');
    await page.locator('#history .calculation').nth(before)
      .getByRole('button', { name: 'Recall result ' + expected, exact: true }).waitFor();
  }
  for (const [sign, expected] of [['-', '-∞'], ['+', '∞'], ['', 'undef']]) {
    await entry.fill('');
    await page.keyboard.press(chord);
    for (const key of ['4', '4']) await page.keyboard.press(key);
    const limit = page.getByRole('dialog', { name: 'Limit', exact: true });
    await limit.getByLabel('Expression').fill('1/x');
    await limit.getByLabel('Approach point').fill('0');
    await limit.getByLabel('Direction').selectOption(sign);
    await limit.getByRole('button', { name: 'OK' }).click();
    assert.equal(await page.locator('#template-preview munder msup').count(), Number(Boolean(sign)));
    const before = await page.locator('#history .calculation').count();
    await entry.press('Enter');
    await page.locator('#history .calculation').nth(before)
      .getByRole('button', { name: 'Recall result ' + expected, exact: true }).waitFor();
  }
  await entry.fill('');
  await keypad('templates');
  await select('Limit');
  await page.keyboard.type('x');
  await entry.press('Tab');
  await page.keyboard.type('0');
  await entry.press('Tab');
  assert.equal(await page.locator('#template-preview munder msup .math-empty').count(), 1);
  await page.keyboard.type('+');
  await entry.press('Tab');
  await page.keyboard.type('1/x');
  const beforeLimit = await page.locator('#history .calculation').count();
  await entry.press('Enter');
  await page.locator('#history .calculation').nth(beforeLimit)
    .getByRole('button', { name: 'Recall result ∞', exact: true }).waitFor();
  const integralBesideBracket = '∫[p,2p](p^2/x,x)';
  await entry.fill(integralBesideBracket + '/()p^(2)+' + integralBesideBracket);
  await entry.evaluate((input, at) => input.setSelectionRange(at, at), integralBesideBracket.length + 3);
  await entry.press('Backspace');
  assert.equal(await entry.inputValue(), integralBesideBracket + '/(p^(2)+' + integralBesideBracket);

  for (const [expression, answer] of [
    [integralBesideBracket + '/(p^2+' + integralBesideBracket + ')', 'ln(2)/(1+ln(2))|p≠0'],
    ['ans|p=0', 'undef'],
    ['solve(p^2+p^2*ln(2)=12,p)|p>0', 'p=sqrt(12/(1+ln(2)))'],
  ]) {
    await entry.fill(expression);
    await entry.press('Enter');
    await page.locator('#history .calculation').last()
      .getByRole('button', { name: 'Recall result ' + answer, exact: true }).waitFor();
  }

  await entry.fill('∫[0,2](x,x)');
  await entry.press('Backspace');
  assert.equal(await entry.inputValue(), '∫[0,2](x,□)');
  assert.equal(await page.locator('#template-preview msubsup .integral-bounded').count(), 1);
  assert.equal(await page.locator('#template-preview .math-empty').count(), 1);
  await page.keyboard.type('x');
  const beforeIntegral = await page.locator('#history .calculation').count();
  await entry.press('Enter');
  await page.locator('#history .calculation').nth(beforeIntegral)
    .getByRole('button', { name: 'Recall result 2', exact: true }).waitFor();
  await entry.fill('');
  await page.keyboard.press(chord);
  for (const key of ['4', '2']) await page.keyboard.press(key);
  const pointFields = page.locator('#template-preview .math-empty');
  assert.equal(await pointFields.count(), 4);
  assert.deepEqual(await pointFields.evaluateAll(nodes => nodes.map(node => getComputedStyle(node).outlineStyle)),
    ['dashed', 'dashed', 'dashed', 'dashed']);
  for (const [i, value] of ['x*x', 'x', 'x', '7'].entries()) {
    if (i) await entry.press('Tab');
    await page.keyboard.type(value);
  }
  await entry.press('Enter');
  await result('14').waitFor();

  await entry.fill('');
  await page.keyboard.press(chord);
  await page.keyboard.press('3');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  assert.equal(await menu.isVisible(), false);
  assert.equal(await entry.evaluate(input => input === document.activeElement), true);

  const distribution = page.locator('#distribution-dialog');
  await page.keyboard.press(chord);
  for (const key of ['6', '5', '2']) await page.keyboard.press(key);
  const normalLower = distribution.getByLabel('Lower bound');
  const normalUpper = distribution.getByLabel('Upper bound');
  const normalMean = distribution.getByLabel('μ');
  const normalSigma = distribution.getByLabel('σ');
  await normalLower.press('ArrowDown');
  assert.equal(await normalUpper.evaluate(input => document.activeElement === input), true);
  await normalUpper.fill('0');
  await normalUpper.press('ArrowDown');
  assert.equal(await normalMean.evaluate(input => document.activeElement === input), true);
  await normalMean.press('ArrowDown');
  assert.equal(await normalSigma.evaluate(input => document.activeElement === input), true);
  await normalSigma.press('ArrowUp');
  assert.equal(await normalMean.evaluate(input => document.activeElement === input), true);
  await normalMean.press('ArrowLeft');
  assert.equal(await normalMean.evaluate(input => document.activeElement === input), true);
  await normalMean.press('ArrowLeft');
  assert.equal(await normalUpper.evaluate(input => document.activeElement === input), true);
  await distribution.getByRole('button', { name: 'OK' }).click();
  assert.equal(await entry.inputValue(), 'normCdf(-∞,0,0,1)');
  await entry.fill('');
  await page.keyboard.press(chord);
  for (const key of ['5', '5', 'b']) await page.keyboard.press(key);
  await distribution.getByRole('heading', { name: 'binomCdf' }).waitFor();
  await distribution.getByLabel('Number of trials').fill('10');
  await distribution.getByLabel('Probability of success').fill('0.5');
  await distribution.getByLabel('Upper bound').fill('3');
  await distribution.getByRole('button', { name: 'OK' }).click();
  assert.equal(await entry.inputValue(), 'binomCdf(10,0.5,3)');
  await entry.press('Enter');
  await result('0.171875').waitFor();
  await page.keyboard.press(chord);
  for (const key of ['6', '5', 'd']) await page.keyboard.press(key);
  await distribution.getByRole('heading', { name: 'Num Trials' }).waitFor();
  for (const [i, value] of ['0.01', '0.7', '49'].entries()) await distribution.locator(`input[name=arg${i}]`).fill(value);
  await distribution.getByRole('button', { name: 'OK' }).click();
  assert.equal(await entry.inputValue(), 'invBinomN(0.01,0.7,49)');
  await entry.press('Enter');
  await result('86').waitFor();
  for (const [source, name] of [
    ['tangentline(f(x),x,-1)', 'tangentLine'],
    ['TANGENTLINE(f(x),x,-1)', 'tangentLine'],
    ['ncr(10,2)', 'nCr'],
    ['binomcdf(10,.5,2)', 'binomCdf'],
    ['invnorm(.975)', 'invNorm'],
    ['tangentline(f(x^2),x,-1)', 'tangentLine'],
  ]) {
    await entry.fill(source);
    await entry.evaluate((input, position) => {
      input.setSelectionRange(position, position);
      input.dispatchEvent(new Event('select'));
    }, name.length + 1);
    assert.equal(await entry.inputValue(), name + source.slice(name.length));
    assert.deepEqual(await cursor(), [name.length + 1, name.length + 1]);
    const visible = page.locator('#template-preview:visible, #entry-mirror:visible');
    const geometry = await visible.evaluate(node => {
      const range = document.createRange();
      range.selectNodeContents(node.querySelector('.recognized-command'));
      const commandEnd = range.getBoundingClientRect().right;
      range.selectNodeContents(node.querySelector('.matching-bracket'));
      return range.getBoundingClientRect().left - commandEnd;
    });
    assert.ok(geometry >= -.1 && geometry <= 2, source + ' command/bracket gap: ' + geometry);
  }
  await entry.fill('');
  await page.keyboard.type('ncr');
  assert.equal(await page.locator('.recognized-command').textContent(), 'nCr');
  await page.keyboard.type('(10,3)');
  await entry.press('Enter');
  await page.getByRole('button', { name: 'Recall expression nCr(10,3)', exact: true }).waitFor();
  await result('120').waitFor();
  await page.keyboard.press(chord);
  await page.keyboard.press('1');
  await page.keyboard.press('1');
  assert.equal(await entry.inputValue(), 'define ');
  assert.equal(await page.locator('#entry-mirror .recognized-command').textContent(), 'define');
  await entry.fill('');
  await keypad('catalog');
  await page.locator('#filter').fill('define');
  await page.locator('#filter').press('Enter');
  assert.equal(await entry.inputValue(), 'define ');
  const typo = 'defnie spellcheckfn(t)=sqtr(t)';
  const corrected = 'define spellcheckfn(t)=sqrt(t)';
  const correctionHistory = page.getByRole('button', { name: 'Recall expression ' + corrected, exact: true });
  await entry.fill(typo);
  await entry.evaluate(input => input.setSelectionRange(3, 6));
  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  assert.equal(await entry.inputValue(), corrected);
  assert.equal(await correctionHistory.count(), 0);
  assert.match(await page.locator('#message').textContent(), /Review and press Enter/);
  await page.locator('#undo-spelling').click();
  assert.equal(await entry.inputValue(), typo);
  assert.deepEqual(await entry.evaluate(input => [input.selectionStart, input.selectionEnd]), [3, 6]);
  await entry.press('Enter');
  await entry.press('Enter');
  await correctionHistory.waitFor();
  await entry.fill('spellcheckfn(49)');
  await entry.press('Enter');
  await page.getByRole('button', { name: 'Recall expression spellcheckfn(49)', exact: true }).waitFor();
  assert.match(await page.getByRole('button', { name: 'Recall expression spellcheckfn(49)', exact: true })
    .locator('..').textContent(), /7$/);
  for (const [source, answer] of [['normCdf(-∞,0)', '0.5'], ['invNorm(0.975)', '1.95996398454']]) {
    await entry.fill(source);
    await entry.press('Enter');
    await result(answer).waitFor();
  }

  await page.keyboard.press(chord);
  await page.keyboard.press('4');
  await page.keyboard.press('3');
  assert.equal(await entry.inputValue(), '∫[□,□](□,□)');
  await entry.press('0');
  await entry.press('ArrowUp');
  await entry.press('2');
  await entry.press('Tab');
  await entry.press('x');
  await keypad('power');
  await entry.press('2');
  await entry.press('Tab');
  await entry.press('Tab');
  await entry.press('x');
  await entry.press('Enter');
  await result('8/3').waitFor();

  await options('Document', 'Document Settings…');
  await page.locator('select[name=angle]').selectOption('degree');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await page.getByRole('button', { name: '1.1 Calculator', exact: true }).click();
  await entry.fill('cos(180.)');
  await entry.press('Enter');
  await result('-1').waitFor();
  await keypad('menu');
  await keypad('3');
  await page.keyboard.press('1');
  assert.equal(await entry.inputValue(), 'solve()');
  await entry.fill('solve(x^3-6x^2+11x-6=0,x)');
  await entry.press('Enter');
  await result('x=1 or x=2 or x=3').waitFor();
  await entry.fill('nSolve(cos(x)=x,x=1,0,2)');
  await options('Document', 'Document Settings…');
  await page.locator('select[name=angle]').selectOption('radian');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await entry.press('Enter');
  await result('0.739085133215').waitFor();

  await keypad('ctrl');
  await keypad('left-paren');
  assert.equal(await entry.inputValue(), '[□,□;□,□]');
  for (const digit of ['1', '2', '3', '4']) {
    await entry.press(digit);
    if (digit !== '4') await entry.press('Tab');
  }
  await keypad('enter');
  const renderedMatrix = result('[1, 2; 3, 4]').locator('math mtable');
  await renderedMatrix.waitFor();
  assert.equal(await renderedMatrix.locator('mtd').count(), 4);

  await entry.fill('DelVar a');
  await entry.press('Enter');
  await page.getByRole('button', { name: 'Recall expression DelVar a', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Insert page' }).click();
  await select('2 Graphs');
  const f1 = page.getByRole('textbox', { name: 'f1(x)', exact: true });
  const f2 = page.getByRole('textbox', { name: 'f2(x)', exact: true });
  const prev = page.getByRole('button', { name: 'Previous function' });
  const next = page.getByRole('button', { name: 'Next function' });
  async function showFunction(index) {
    const desired = index === 1 ? f1 : f2;
    while (!await desired.isVisible()) {
      const name = await page.locator('#graph-expressions form:visible input').getAttribute('aria-label');
      await (Number(name.match(/^f(\d+)/)[1]) > index ? prev : next).click();
    }
    return desired;
  }
  await f1.fill('sni(x)');
  await f1.press('Enter');
  assert.equal(await f1.inputValue(), 'sin(x)');
  assert.equal(await page.locator('.plot-curve').count(), 0);
  await page.locator('#graph-spelling-review button').click();
  assert.equal(await f1.inputValue(), 'sni(x)');
  await f1.press('Enter');
  assert.equal(await page.locator('.plot-curve').count(), 0);
  await f1.press('Enter');
  await page.locator('.plot-curve').waitFor();
  await (await showFunction(1)).fill('');
  await f1.press('Enter');
  await f1.fill('x+2');
  await f1.press(')');
  await f1.press('^');
  assert.equal(await f1.inputValue(), '(x+2)^(□)');
  await f1.fill('(x+2)');
  await f1.evaluate(input => input.setSelectionRange(input.value.length, input.value.length));
  await f1.press('Backspace');
  assert.equal(await f1.inputValue(), '(x+2');
  await f1.press(')');
  await f1.evaluate(input => input.setSelectionRange(1, 1));
  await keypad('del');
  assert.equal(await f1.inputValue(), '');
  await f1.fill('');
  await f1.focus();
  await keypad('ctrl');
  await keypad('square');
  await page.locator('#graph-expressions form:visible .math-radicand .math-empty').waitFor();
  await f1.press('Enter');
  assert.match(await page.locator('#graph-output').textContent(), /Fill each template field/);
  await f1.press('x');
  await f1.press('Enter');
  await page.locator('.plot-curve').waitFor();
  await (await showFunction(1)).fill('');
  await keypad('ctrl');
  await keypad('power');
  await page.locator('#graph-expressions form:visible .math-nth-root .math-empty').first().waitFor();
  await f1.press('3');
  await f1.press('Tab');
  await f1.press('x');
  assert.equal(await f1.inputValue(), 'root[3](x)');
  await f1.press('Enter');
  await page.locator('.plot-curve').waitFor();
  await (await showFunction(1)).fill('');
  await f1.press('Enter');
  await f1.fill('ax');
  await f1.press('Enter');
  const sliderPrompt = page.getByRole('dialog', { name: 'Create Sliders' });
  assert.equal(await sliderPrompt.getByRole('checkbox', { name: 'a', exact: true }).isChecked(), true);
  await sliderPrompt.getByRole('button', { name: 'Cancel', exact: true }).click();
  assert.equal(await f1.inputValue(), 'ax');
  assert.equal(await page.locator('.plot-curve').count(), 0);
  await f1.fill('ax+b');
  await f1.press('Enter');
  assert.deepEqual(await sliderPrompt.getByRole('checkbox').count(), 2);
  await sliderPrompt.getByRole('checkbox', { name: 'a', exact: true }).uncheck();
  await sliderPrompt.getByRole('checkbox', { name: 'b', exact: true }).uncheck();
  assert.equal(await sliderPrompt.getByRole('button', { name: 'OK', exact: true }).isEnabled(), false);
  await sliderPrompt.getByRole('checkbox', { name: 'a', exact: true }).check();
  await sliderPrompt.getByRole('checkbox', { name: 'b', exact: true }).check();
  await sliderPrompt.getByRole('button', { name: 'OK', exact: true }).click();
  await page.locator('.plot-curve').first().waitFor();
  for (const name of ['a', 'b']) {
    await page.getByRole('button', { name: 'Select slider ' + name, exact: true }).click();
    await page.keyboard.press('Delete');
  }
  await showFunction(1);
  await f1.fill('3*x');
  assert.match(await page.locator('.graph-math-preview:visible').textContent(), /3·x/);
  await f1.fill('3x-6x');
  await f1.press('Enter');
  await f2.fill('x^2');
  await f2.press('Enter');
  await page.keyboard.press(chord);
  for (const key of ['6', '4']) await page.keyboard.press(key);
  const crossing = page.locator('#graph-tool');
  assert.equal(await page.locator('#plot-prompt').textContent(), 'Lower bound?');
  await crossing.getByLabel('Lower bound', { exact: true }).fill('-0.8');
  await crossing.getByLabel('Upper bound', { exact: true }).fill('0.4');
  await crossing.getByRole('button', { name: 'Find', exact: true }).click();
  assert.equal(await page.locator('#graph-output').textContent(), 'Intersection · (0, 0)');
  assert.equal(await page.locator('#plot .plot-coordinate').last().textContent(), '(0, 0)');
  await (await showFunction(2)).fill('');
  await f2.press('Enter');
  await showFunction(1);
  await f1.fill('');
  await f1.press('x');
  await f1.press('End');
  await f1.press('^');
  await f1.press('2');
  await page.locator('#graph-expressions form:visible .graph-math-preview msup').waitFor();
  await page.waitForFunction(() => {
    const caret = document.querySelector('#graph-expressions form:not([hidden]) .math-edit-caret');
    return caret && getComputedStyle(caret).opacity === '1';
  });
  await f1.press('ArrowRight');
  await f1.press('-');
  await f1.press('4');
  assert.equal(await f1.inputValue(), 'x^(2)-4');
  await f1.fill('log[2](x)');
  await page.locator('#graph-expressions form:visible .graph-math-preview msub').waitFor();
  await f1.fill('a_1^2');
  await page.locator('#graph-expressions form:visible .graph-math-preview msup msub').waitFor();
  await f1.fill('x^2-4');
  await f1.press('Enter');
  await f2.waitFor();
  await f2.fill('f2(x)=x-2');
  await f2.press('Enter');
  assert.equal(await f1.isVisible(), false);
  await f2.evaluate(input => input.setSelectionRange(0, 0));
  await f2.press('ArrowLeft');
  await f1.waitFor();
  await f1.evaluate(input => input.setSelectionRange(input.value.length, input.value.length));
  await f1.press('ArrowRight');
  await f2.waitFor();
  assert.equal(await page.locator('#plot .plot-curve').count(), 2);
  async function graphSearch(key, lower, upper, name, point) {
    await (await showFunction(1)).focus();
    await page.keyboard.press(chord);
    for (const part of ['6', key]) await page.keyboard.press(part);
    await page.locator('#graph-tool').getByLabel('Lower bound', { exact: true }).fill(lower);
    await page.locator('#graph-tool').getByLabel('Upper bound', { exact: true }).fill(upper);
    await page.getByRole('button', { name: 'Find', exact: true }).click();
    const output = await page.locator('#graph-output').textContent();
    assert.ok(output.startsWith(name + ' · ('), output);
    const coordinates = output.match(/\((.*), (.*)\)/).slice(1).map(Number);
    assert.ok(coordinates.every((value, i) => Math.abs(value - point[i]) < 1e-6), output);
    assert.equal(await page.locator('#graph-tool').isVisible(), false);
    assert.equal(await page.locator('.plot-bound').count(), 0);
  }
  await graphSearch('1', '1', '3', 'Zero', [2, 0]);
  await graphSearch('4', '1', '3', 'Intersection', [2, 0]);
  await graphSearch('2', '-1', '1', 'Minimum', [0, -4]);
  assert.equal(await page.locator('.plot-coordinate').last().textContent(), '(0, -4)');
  await (await showFunction(1)).fill('x^3+x');
  await f1.press('Enter');
  await graphSearch('5', '-0.4', '1.4', 'Inflection', [0, 0]);
  await f1.fill('x^2-4');
  await f1.press('Enter');
  await (await showFunction(1)).focus();
  await page.keyboard.press(chord);
  for (const part of ['8', '1', '8']) await page.keyboard.press(part);
  await page.locator('#graph-tool').getByLabel('x', { exact: true }).fill('2');
  await page.locator('#graph-tool').getByRole('button', { name: 'Find', exact: true }).click();
  await page.locator('#plot .plot-tangent').waitFor();
  assert.equal(await page.locator('#graph-output').textContent(), 'Tangent · (2, 0) · dy/dx = 4');
  await page.waitForFunction(() => {
    const surface = document.querySelector('#plot');
    const line = surface.querySelector('.plot-tangent');
    return line?.y2.baseVal.value === 0 &&
      Math.abs(line.y1.baseVal.value - surface.getBoundingClientRect().height) < 0.01;
  });
  await page.locator('#plot').press('Delete');
  assert.equal(await page.locator('#plot .plot-tangent').count(), 0);
  const plot = page.locator('#plot');
  async function checkPlotScale() {
    await page.waitForFunction(() => {
      const plot = document.querySelector('#plot');
      const matrix = plot.querySelector('.plot-label')?.getScreenCTM();
      const box = plot.viewBox.baseVal;
      const rect = plot.getBoundingClientRect();
      return matrix && Math.abs(matrix.a - 1) < 0.001 && Math.abs(matrix.d - 1) < 0.001 &&
        Math.abs(box.width - rect.width) < 0.01 && Math.abs(box.height - rect.height) < 0.01;
    });
  }
  await checkPlotScale();
  await page.setViewportSize({ width: 1040, height: 760 });
  await checkPlotScale();
  await page.setViewportSize({ width: 1280, height: 900 });
  await checkPlotScale();
  const pointAt = async (x, y, bounds = [-10, 10, -6, 6]) => {
    const box = await plot.boundingBox();
    return [box.x + (x - bounds[0]) / (bounds[1] - bounds[0]) * box.width,
      box.y + (bounds[3] - y) / (bounds[3] - bounds[2]) * box.height];
  };
  const plotClick = async (x, y) => page.mouse.click(...await pointAt(x, y));
  await page.keyboard.press(chord);
  await page.keyboard.press('6');
  await page.keyboard.press('4');
  assert.equal(await page.locator('#plot-prompt').textContent(), 'Lower bound?');
  assert.equal(await page.locator('#graph-tool select').count(), 0);
  assert.equal(await page.locator('.plot-curve.analysis-selected').count(), 2);
  await page.mouse.move(...await pointAt(2, 0));
  await page.locator('.plot-snap').waitFor();
  assert.match(await page.locator('#graph-output').textContent(), /^Intersection/);
  await plotClick(1, 1);
  await plotClick(3, 2);
  assert.equal(await page.locator('#graph-tool').isVisible(), false);
  assert.equal(await page.locator('.plot-bound').count(), 0);
  assert.equal(await page.locator('.plot-curve.analysis-selected').count(), 0);
  assert.match(await page.locator('#graph-output').textContent(), /Intersection · \(2, 0\)/);
  await checkPlotScale();
  if (process.env.STUDY_CAS_GRAPH_SCREENSHOT) await page.screenshot({ path: process.env.STUDY_CAS_GRAPH_SCREENSHOT });
  const labelId = await plot.locator('.plot-coordinate').filter({ hasText: '(2, 0)' }).last().getAttribute('data-result-id');
  const label = plot.locator(`.plot-coordinate[data-result-id="${labelId}"]`);
  const anchor = plot.locator(`.plot-point[data-result-id="${labelId}"]`);
  const anchoredAt = await anchor.getAttribute('cx');
  const plottedLine = await plot.locator('.plot-curve').first().getAttribute('d');
  const labelBounds = () => label.evaluate(node => node.getBoundingClientRect().toJSON());
  const box = await labelBounds();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 64, box.y + box.height / 2 + 30, { steps: 5 });
  await page.mouse.up();
  assert.ok((await labelBounds()).x > box.x + 40);
  assert.equal(await anchor.getAttribute('cx'), anchoredAt);
  assert.equal(await plot.locator('.plot-curve').first().getAttribute('d'), plottedLine);
  await plot.press('Delete');
  assert.equal(await anchor.count(), 0);

  await showFunction(2);
  await next.click();
  const f3 = page.getByRole('textbox', { name: 'f3(x)', exact: true });
  await f3.fill('1');
  await f3.press('Enter');
  await page.keyboard.press(chord);
  for (const key of ['6', '4']) await page.keyboard.press(key);
  assert.equal(await page.locator('#plot-prompt').textContent(), 'Select a function');
  await plotClick(0, -4);
  assert.equal(await page.locator('#plot-prompt').textContent(), 'Select the second function');
  await plotClick(0, -2);
  assert.equal(await page.locator('#plot-prompt').textContent(), 'Lower bound?');
  assert.equal(await plot.locator('.plot-curve.analysis-selected').count(), 2);
  await page.keyboard.press('Escape');
  await f3.fill('');
  await f3.press('Enter');
  await prev.click();

  await page.keyboard.press(chord);
  for (const key of ['6', '8']) await page.keyboard.press(key);
  await page.getByLabel('Lower bound', { exact: true }).fill('1');
  await page.getByLabel('Upper bound', { exact: true }).fill('3');
  await page.getByRole('button', { name: 'Find', exact: true }).click();
  const areaLabel = plot.locator('.plot-coordinate').filter({ hasText: 'Bounded Area' });
  await areaLabel.waitFor();
  await areaLabel.click();
  await plot.press('Backspace');
  assert.equal(await areaLabel.count(), 0);
  assert.equal(await plot.locator('.plot-area').count(), 0);
  await (await showFunction(2)).fill('-x^2+4');
  await f2.press('Enter');
  await page.keyboard.press(chord);
  await page.keyboard.press('6');
  await page.keyboard.press('3');
  assert.equal(await page.locator('#plot-prompt').textContent(), 'Select a function');
  await plotClick(0, 4);
  assert.equal(await page.locator('#plot-prompt').textContent(), 'Lower bound?');
  await plotClick(2, 4);
  assert.equal(await page.locator('#plot-prompt').textContent(), 'Upper bound?');
  await page.mouse.move(...await pointAt(1.4, 3));
  await page.locator('.plot-range-preview').waitFor();
  await plotClick(-2, 4);
  assert.equal(await page.locator('.plot-coordinate').last().textContent(), '(0, 4)');
  assert.equal(await page.locator('#graph-tool').isVisible(), false);
  await plotClick(-5, 2);
  assert.equal(await page.locator('#plot-prompt').isVisible(), false);
  assert.equal(await page.locator('.plot-coordinate').last().textContent(), '(0, 4)');
  await plotClick(0, 4);
  await plot.press('Delete');
  assert.equal(await page.locator('.plot-coordinate').getByText('(0, 4)', { exact: true }).count(), 0);

  await (await showFunction(1)).fill('x^2');
  await f1.press('Enter');
  await (await showFunction(1)).focus();
  await page.keyboard.press(chord);
  await page.keyboard.press('6');
  await page.keyboard.press('7');
  await page.locator('#graph-tool').getByLabel('Function', { exact: true }).dispatchEvent('change');
  await page.mouse.move(...await pointAt(0, 0));
  await page.locator('.plot-snap').waitFor();
  assert.match(await page.locator('#graph-output').textContent(), /Zero|Minimum/);
  await plotClick(0, 0);
  await page.mouse.move(...await pointAt(1, 3));
  await page.locator('.plot-range-preview').waitFor();
  const lower = Number(await page.locator('#graph-tool').getByLabel('Lower bound', { exact: true }).inputValue());
  const expectedUpper = 2;
  await page.locator('#graph-tool').getByLabel('Upper bound', { exact: true }).fill(String(expectedUpper));
  await page.locator('#graph-tool').getByRole('button', { name: 'Find', exact: true }).click();
  await page.locator('.plot-area').waitFor();
  assert.equal(await page.locator('.plot-bound').count(), 0);
  assert.ok(Math.abs(Number((await page.locator('#graph-output').textContent()).split(' · ')[1]) -
    (expectedUpper ** 3 - lower ** 3) / 3) <= 0.0005001);
  const before = await page.locator('.plot-curve').first().getAttribute('d');
  await page.mouse.move(...await pointAt(0, 0));
  await page.mouse.wheel(0, -160);
  await page.waitForFunction(path => document.querySelector('.plot-curve').getAttribute('d') !== path, before);
  const zoomed = await page.locator('.plot-curve').first().getAttribute('d');
  const bounds = await plot.boundingBox();
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width * 0.55, bounds.y + bounds.height * 0.45, { steps: 4 });
  await page.mouse.up();
  assert.notEqual(await page.locator('.plot-curve').first().getAttribute('d'), zoomed);
  assert.equal(await page.locator('.plot-area').count(), 1);
  await page.getByRole('button', { name: 'Window', exact: true }).click();
  const beforePinch = await Promise.all(['xMin','xMax','yMin','yMax'].map(name => page.getByLabel(name, { exact: true }).inputValue()));
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await plot.evaluate(svg => svg.dispatchEvent(new WheelEvent('wheel', {
    ctrlKey: true, deltaY: -25, cancelable: true, clientX: svg.getBoundingClientRect().x + svg.clientWidth / 2,
    clientY: svg.getBoundingClientRect().y + svg.clientHeight / 2,
  })));
  await page.getByRole('button', { name: 'Window', exact: true }).click();
  const afterPinch = await Promise.all(['xMin','xMax','yMin','yMax'].map(name => page.getByLabel(name, { exact: true }).inputValue()));
  assert.deepEqual(afterPinch.slice(2), beforePinch.slice(2));
  assert.ok(Number(afterPinch[1]) - Number(afterPinch[0]) < Number(beforePinch[1]) - Number(beforePinch[0]));
  const min = afterPinch[0];
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.keyboard.press(chord);
  await page.keyboard.press('4');
  await page.keyboard.press('a');
  await page.getByRole('button', { name: 'Window', exact: true }).click();
  assert.equal(await page.getByLabel('xMin', { exact: true }).inputValue(), min);
  assert.ok(Number(await page.getByLabel('yMax', { exact: true }).inputValue()) > 6);
  await page.getByRole('button', { name: 'Close', exact: true }).click();

  await page.getByRole('button', { name: '+ Slider', exact: true }).click();
  await page.getByRole('dialog', { name: 'Add slider' }).getByRole('button', { name: 'OK' }).click();
  await page.getByRole('slider', { name: 'Slider a', exact: true }).waitFor();
  await (await showFunction(2)).fill('a*x+2');
  await f2.press('Enter');
  const beforeSlide = await page.locator('[data-curve-index="1"]').getAttribute('d');
  await page.getByRole('slider', { name: 'Slider a', exact: true }).press('ArrowRight');
  assert.notEqual(await page.locator('[data-curve-index="1"]').getAttribute('d'), beforeSlide);
  const sliderValue = page.getByRole('spinbutton', { name: 'Value for slider a', exact: true });
  await sliderValue.fill('2.375');
  await sliderValue.press('Enter');
  assert.equal(await sliderValue.inputValue(), '2.375');
  const typedCurve = await page.locator('[data-curve-index="1"]').getAttribute('d');
  assert.notEqual(typedCurve, beforeSlide);
  await sliderValue.fill('100');
  await sliderValue.press('Enter');
  assert.equal(await page.locator('[data-curve-index="1"]').getAttribute('d'), typedCurve);
  await page.getByRole('button', { name: 'Select slider a', exact: true }).click();
  await page.keyboard.press('Delete');
  assert.equal(await page.getByRole('slider').count(), 0);

  await (await showFunction(1)).fill('x^2-4');
  await f1.press('Enter');
  await (await showFunction(2)).fill('x-2');
  await f2.press('Enter');
  await (await showFunction(1)).focus();
  await page.keyboard.press(chord);
  await page.keyboard.press('4');
  await page.keyboard.press('5');
  await page.getByRole('button', { name: 'Trace', exact: true }).first().click();
  assert.match(await page.locator('#graph-output').textContent(), /Graph trace · \(0, -4\)/);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByLabel('Graph decimal places').fill('5');
  await page.locator('#settings-form').getByRole('button', { name: 'Apply', exact: true }).click();
  await page.locator('#graph-tool').getByLabel('x', { exact: true }).fill('0.0000123456');
  await page.locator('#graph-tool').getByRole('button', { name: 'Trace', exact: true }).click();
  assert.equal(await page.locator('#graph-output').textContent(), 'Graph trace · (0.00001, -4)');
  await page.getByRole('button', { name: 'Table', exact: true }).click();
  await page.getByRole('table', { name: 'Table of values' }).waitFor();
  await page.getByRole('button', { name: 'Window', exact: true }).click();
  await page.getByLabel('xMin', { exact: true }).fill('-5');
  await page.getByLabel('xMax', { exact: true }).fill('10/2');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await page.getByRole('button', { name: 'Table', exact: true }).click();
  await page.mouse.click(...await pointAt(0, -2, [-5, 5, -6, 6]));
  await page.locator('[data-curve-index="1"].selected-object').waitFor();
  await plot.press('Delete');
  assert.equal(await page.locator('.plot-curve').count(), 1);
  await f2.fill('y=x-2');
  await f2.press('Enter');
  assert.equal(await page.locator('.plot-curve').count(), 2);

  const download = page.waitForEvent('download');
  await options('Document', 'Save Document…');
  const file = await download;
  const payload = await readFile(await file.path());
  assert.equal(JSON.parse(payload).problems.length, 2);
  assert.deepEqual(JSON.parse(payload).problems[0].pages[2].graph.expressions, ['x^2-4', 'x-2', '']);
  assert.equal(JSON.parse(payload).problems[0].pages[2].graph.window.xMin, -5);
  await options('Document', 'New Document');
  assert.equal(await page.locator('#history button').count(), 0);
  await page.locator('#open-file').setInputFiles({ name: file.suggestedFilename(), mimeType: 'application/json', buffer: payload });
  await result('-1').waitFor();
  const legacy = JSON.stringify(JSON.parse(payload));
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [storageKey, legacy]);
  await page.reload();
  await result('-1').waitFor();
  assert.equal(await page.evaluate(key => localStorage.getItem(key), storageKey), legacy);
  await result('[1, 2; 3, 4]').locator('math mtable').waitFor();

  await options('Calculator', 'Clear History');
  assert.equal(await page.locator('#history button').count(), 0);
  await options('Calculator', 'Undo Clear History');
  await result('-1').waitFor();
  await page.getByRole('button', { name: '1.3 Graphs', exact: true }).click();
  assert.equal(await f1.inputValue(), 'x^2-4');
  await page.reload();
  await f1.waitFor();
  assert.equal(await page.locator('#page-indicator').textContent(), '1.3');
  assert.equal(await f1.inputValue(), 'x^2-4');
  assert.equal(await page.locator('.plot-curve').count(), 2);
  await page.getByRole('button', { name: '1.1 Calculator', exact: true }).click();
  await page.getByRole('button', { name: 'Switch angle mode' }).click();
  assert.equal(await page.locator('#angle-mode').textContent(), 'DEG');
  await entry.fill('sin(30)');
  await entry.press('Enter');
  await result('1/2').waitFor();
  await page.getByRole('button', { name: 'Switch angle mode' }).click();
  assert.equal(await page.locator('#angle-mode').textContent(), 'RAD');
  await entry.fill('sin(pi/6)');
  await entry.press('Enter');
  await page.locator('#history').getByRole('button', { name: 'Recall result 1/2', exact: true }).nth(1).waitFor();
  assert.equal(await entry.inputValue(), '');
  if (process.env.STUDY_CAS_SCREENSHOT) await page.screenshot({ path: process.env.STUDY_CAS_SCREENSHOT });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await checkKeycaps();
  await page.setViewportSize({ width: 320, height: 700 });
  await checkKeycaps();
  await page.getByRole('button', { name: 'Switch angle mode' }).click();
  await entry.fill('sqrt(12)+');
  await entry.press('ArrowLeft');
  const caret = await entry.evaluate(input => input.selectionStart);
  if (live) {
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await context.setOffline(true);
  }
  await page.reload();
  await result('-1').waitFor();
  assert.equal(await page.locator('#angle-mode').textContent(), 'DEG');
  assert.equal(await entry.inputValue(), 'sqrt(12)+');
  assert.equal(await entry.evaluate(input => input.selectionStart), caret);
  await entry.fill('314+159');
  await entry.press('Enter');
  await page.locator('#history .calculation').last().getByRole('button', { name: 'Recall result 473', exact: true }).waitFor();
  if (live) await context.setOffline(false);
  await page.waitForFunction(key => JSON.parse(sessionStorage.getItem(key))?.document.problems[0].pages[0].ans.n === '473', storageKey);
  const recoveryTab = await context.newPage();
  await recoveryTab.goto(url);
  const recoveryTabEntry = recoveryTab.getByRole('textbox', { name: 'Expression', exact: true });
  await recoveryTabEntry.waitFor();
  assert.equal(await recoveryTabEntry.inputValue(), '');
  assert.equal(await recoveryTab.locator('#history .calculation').count(), 0);
  assert.equal(await recoveryTab.locator('#pages [data-page]').count(), 1);
  await recoveryTabEntry.fill('123+456');
  await recoveryTab.close();
  await entry.fill('22+33');
  await page.waitForFunction(key => JSON.parse(sessionStorage.getItem(key))?.input === '22+33', storageKey);
  await entry.fill('');
  await page.waitForFunction(key => JSON.parse(sessionStorage.getItem(key))?.input === '', storageKey);

  const alternatePlatform = await context.newPage();
  const otherOs = chord === 'Meta+m' ? 'Linux x86_64' : 'MacIntel';
  await alternatePlatform.addInitScript(os => { Object.defineProperty(navigator, 'platform', { get: () => os }); }, otherOs);
  await alternatePlatform.goto(url);
  await alternatePlatform.keyboard.press(otherOs === 'MacIntel' ? 'Meta+m' : 'Control+m');
  await alternatePlatform.keyboard.press('3');
  await alternatePlatform.keyboard.press('1');
  assert.equal(await alternatePlatform.locator('#entry').inputValue(), 'solve()');
  await alternatePlatform.close();
  const closePages = await context.newPage();
  await closePages.addInitScript(key => sessionStorage.removeItem(key), storageKey);
  await closePages.goto(url);
  const closeEntry = closePages.getByRole('textbox', { name: 'Expression', exact: true });
  await closeEntry.fill('4→d');
  await closeEntry.press('Enter');
  await closePages.getByRole('button', { name: 'Recall result 4', exact: true }).waitFor();
  async function addClosablePage(label) {
    await closePages.getByRole('button', { name: 'Insert page' }).click();
    await closePages.locator('#menu-panel').getByRole('button', { name: label, exact: true }).click();
  }
  async function closeTab(label) {
    const close = closePages.getByRole('button', { name: 'Close page ' + label, exact: true });
    assert.equal(await close.evaluate(button => getComputedStyle(button).opacity), '1');
    await close.click();
  }
  await addClosablePage('A Python');
  await addClosablePage('2 Graphs');
  const closeGraph = closePages.getByRole('textbox', { name: 'f1(x)', exact: true });
  await closeGraph.fill('d*x+1');
  await closeTab('1.2 Python');
  assert.equal(await closeGraph.inputValue(), 'd*x+1');
  await closeTab('1.2 Graphs');
  await closeTab('1.1 Calculator');
  assert.equal(await closePages.locator('#pages [data-page]').count(), 1);
  assert.equal(await closePages.locator('#history button').count(), 0);
  await closeEntry.fill('d[d](d^2)');
  await closeEntry.press('Enter');
  await closePages.getByRole('button', { name: 'Recall result 8', exact: true }).waitFor();
  const docKey = closePages.locator('#key-file');
  await docKey.click();
  await closePages.keyboard.press('4');
  await closePages.keyboard.press('4');
  await closePages.getByRole('button', { name: '1.2 Graphs', exact: true }).waitFor();
  await docKey.click();
  await closePages.locator('#key-4').click();
  await closePages.locator('#key-3').click();
  await closePages.getByRole('button', { name: '1.3 Calculator', exact: true }).waitFor();
  await docKey.click();
  for (const key of ['4', '2', '4']) await closePages.keyboard.press(key);
  await closePages.getByRole('button', { name: '1.4 Lists & Spreadsheet', exact: true }).waitFor();
  await closePages.keyboard.press(modifier + '+i');
  await closePages.keyboard.press('5');
  await closePages.getByRole('button', { name: '1.5 Data & Statistics', exact: true }).waitFor();
  await docKey.click();
  for (const key of ['5', '6']) await closePages.keyboard.press(key);
  assert.equal(await closePages.locator('#pages [data-page]').count(), 4);
  await docKey.click();
  for (const key of ['4', '1']) await closePages.keyboard.press(key);
  await closePages.getByRole('button', { name: '2.1 Calculator', exact: true }).waitFor();
  await closePages.locator('#key-ctrl').click();
  await docKey.click();
  await closePages.keyboard.press('a');
  await closePages.getByRole('button', { name: '2.2 Python', exact: true }).waitFor();
  const pageIndicator = closePages.locator('#page-indicator');
  await closePages.getByRole('button', { name: 'Previous page', exact: true }).click();
  assert.equal(await pageIndicator.textContent(), '2.1');
  await closePages.keyboard.press(modifier + '+ArrowLeft');
  assert.equal(await pageIndicator.textContent(), '1.4');
  await docKey.click();
  await closePages.keyboard.press('3');
  await closePages.locator('#menu-panel').getByRole('button', { name: '2 Next Page', exact: true }).click();
  assert.equal(await pageIndicator.textContent(), '2.1');
  await closePages.locator('#key-ctrl').click();
  await closePages.locator('#key-right').click();
  assert.equal(await pageIndicator.textContent(), '2.2');
  assert.ok(await closePages.locator('.page-step[data-action="next-page"]').isDisabled());
  await closePages.close();
  const dataPage = await context.newPage();
  await dataPage.addInitScript(key => sessionStorage.removeItem(key), storageKey);
  dataPage.setDefaultTimeout(5000);
  dataPage.on('pageerror', error => errors.push(error.message));
  await dataPage.goto(url);
  async function addDataPage(label) {
    await dataPage.getByRole('button', { name: 'Insert page' }).click();
    await dataPage.locator('#menu-panel').getByRole('button', { name: label, exact: true }).click();
  }
  async function setCell(label, text) {
    const input = dataPage.getByRole('textbox', { name: label, exact: true });
    await input.fill(text);
    await input.press('Enter');
  }
  await addDataPage('4 Lists & Spreadsheet');
  assert.equal(await dataPage.locator('#sheet-page').getByRole('button', { name: /Quick Graph|More Rows/ }).count(), 0);
  const rowsBeforeScroll = await dataPage.locator('.sheet-scroll tbody tr').count();
  await dataPage.locator('.sheet-scroll').evaluate(node => { node.scrollTop = node.scrollHeight; });
  await dataPage.getByRole('textbox', { name: 'A' + (rowsBeforeScroll + 1), exact: true }).waitFor();
  await dataPage.locator('.sheet-scroll').evaluate(node => { node.scrollTop = 0; });
  await setCell('Column A name', 'distance');
  await setCell('Column B name', 'time');
  await setCell('A1', '1');
  await setCell('A2', '3');
  await setCell('A3', '=a2+2');
  await setCell('Column B formula', '=2*distance');
  assert.equal(await dataPage.getByRole('textbox', { name: 'B3', exact: true }).inputValue(), '10');
  await dataPage.locator('#key-menu').click();
  const sheetMenu = dataPage.locator('#menu-panel .menu-active');
  await sheetMenu.getByRole('button', { name: '4 Statistics', exact: true }).click();
  await sheetMenu.getByRole('button', { name: '1 Stat Calculations', exact: true }).click();
  await sheetMenu.getByRole('button', { name: '1 One-Variable Statistics', exact: true }).click();
  await dataPage.getByLabel('X1 List').fill('a[]');
  await dataPage.getByLabel('1st Result').fill('c[]');
  await dataPage.locator('#sheet-page dialog').getByRole('button', { name: 'OK', exact: true }).click();
  assert.equal(await dataPage.getByRole('textbox', { name: 'D1', exact: true }).inputValue(), '3');
  await dataPage.locator('#key-menu').click();
  await sheetMenu.getByRole('button', { name: '4 Statistics', exact: true }).click();
  await sheetMenu.getByRole('button', { name: '1 Stat Calculations', exact: true }).click();
  await sheetMenu.getByRole('button', { name: 'Quadratic Regression', exact: true }).click();
  const regression = dataPage.getByRole('heading', { name: 'Quadratic Regression', exact: true }).locator('..');
  await regression.getByLabel('X List', { exact: true }).fill('a[]');
  await regression.getByLabel('Y List', { exact: true }).fill('b[]');
  await regression.getByLabel('1st Result', { exact: true }).fill('e[]');
  await regression.getByRole('button', { name: 'OK', exact: true }).click();
  const coefficient = Number(await dataPage.getByRole('textbox', { name: 'F2', exact: true }).inputValue());
  assert.ok(Math.abs(coefficient - 2) < 1e-10);
  await dataPage.locator('#key-menu').click();
  await sheetMenu.getByRole('button', { name: '4 Statistics', exact: true }).click();
  await sheetMenu.getByRole('button', { name: '3 Confidence Intervals', exact: true }).click();
  await sheetMenu.getByRole('button', { name: 'z Interval', exact: true }).click();
  const sheetInference = dataPage.locator('#distribution-dialog');
  await sheetInference.getByLabel('Sample mean', { exact: true }).fill('a1+9');
  await sheetInference.getByLabel('Population standard deviation', { exact: true }).fill('2');
  await sheetInference.getByLabel('Sample size', { exact: true }).fill('100');
  await sheetInference.getByLabel('1st Result', { exact: true }).fill('g[]');
  await sheetInference.getByRole('button', { name: 'OK', exact: true }).click();
  const sheetLower = Number(await dataPage.getByRole('textbox', { name: 'H1', exact: true }).inputValue());
  assert.ok(Math.abs(sheetLower - 9.60800720309) < 1e-10);
  await dataPage.locator('#key-menu').click();
  await sheetMenu.getByRole('button', { name: '4 Statistics', exact: true }).click();
  await sheetMenu.getByRole('button', { name: '1 Stat Calculations', exact: true }).click();
  await sheetMenu.getByRole('button', { name: 'Multiple Linear Regression', exact: true }).click();
  const multiple = dataPage.locator('#distribution-dialog');
  await multiple.getByLabel('Number of predictors', { exact: true }).fill('1');
  await multiple.getByLabel('Number of predictors', { exact: true }).press('Tab');
  await multiple.getByLabel('Y List', { exact: true }).fill('b[]');
  await multiple.getByLabel('X1 List', { exact: true }).fill('a[]');
  assert.equal(await multiple.getByLabel('X2 List', { exact: true }).count(), 0);
  await multiple.getByLabel('1st Result', { exact: true }).fill('i[]');
  await multiple.getByRole('button', { name: 'OK', exact: true }).click();
  assert.equal(await dataPage.getByRole('textbox', { name: 'I7', exact: true }).inputValue(), 'b1');
  assert.equal(await dataPage.getByRole('textbox', { name: 'J7', exact: true }).inputValue(), '2');

  await dataPage.locator('#key-menu').click();
  await sheetMenu.getByRole('button', { name: '4 Statistics', exact: true }).click();
  await sheetMenu.getByRole('button', { name: '1 Stat Calculations', exact: true }).click();
  await sheetMenu.getByRole('button', { name: 'Logistic Regression (d=0)', exact: true }).click();
  const logistic = dataPage.locator('#distribution-dialog');
  const sample = [-3, -2, -1, 0, 1, 2, 3];
  await logistic.getByLabel('X List', { exact: true }).fill('{' + sample.join(',') + '}');
  await logistic.getByLabel('Y List', { exact: true }).fill('{' + sample.map(t => 6 / (1 + 2 * Math.exp(-t))).join(',') + '}');
  await logistic.getByLabel('1st Result', { exact: true }).fill('k[]');
  await logistic.getByRole('button', { name: 'OK', exact: true }).click();
  const logisticRate = Number(await dataPage.getByRole('textbox', { name: 'L2', exact: true }).inputValue());
  assert.ok(Math.abs(logisticRate - 1) < 1e-6);

  const columnA = dataPage.getByRole('button', { name: 'Select column A', exact: true });
  await columnA.click();
  await columnA.press('Shift+ArrowRight');
  assert.equal(await dataPage.getByRole('button', { name: 'Select column B', exact: true }).getAttribute('aria-pressed'), 'true');
  await dataPage.locator('#key-menu').click();
  await dataPage.locator('#menu-panel').getByRole('button', { name: '3 Data', exact: true }).click();
  await dataPage.locator('#menu-panel').getByRole('button', { name: '9 Quick Graph', exact: true }).click();
  await dataPage.locator('#data-page svg circle').first().waitFor();
  assert.equal(await dataPage.locator('#data-page svg circle').count(), 3);
  assert.equal(await dataPage.locator('#data-page select:visible').count(), 2);
  await dataPage.locator('#key-menu').click();
  await dataPage.locator('#menu-panel .menu-active').getByRole('button', { name: '4 Analyze', exact: true }).click();
  await dataPage.locator('#menu-panel .menu-active').getByRole('button', { name: 'Regression', exact: true }).click();
  await dataPage.locator('#menu-panel .menu-active').getByRole('button', { name: 'Linear (mx+b)', exact: true }).click();
  await dataPage.getByText(/y = 2x \+ 0/).waitFor();
  await dataPage.locator('#key-menu').click();
  await dataPage.locator('#menu-panel').getByRole('button', { name: '2 Plot Properties', exact: true }).click();
  await dataPage.locator('#menu-panel').getByRole('button', { name: 'Remove X Variable', exact: true }).click();
  assert.equal(await dataPage.getByLabel('X variable', { exact: true }).inputValue(), '');
  assert.equal(await dataPage.locator('#data-page svg circle').count(), 3);
  await dataPage.getByLabel('X variable', { exact: true }).selectOption('distance');
  await dataPage.locator('#key-menu').click();
  await dataPage.locator('#menu-panel').getByRole('button', { name: '1 Plot Type', exact: true }).click();
  await dataPage.locator('#menu-panel').getByRole('button', { name: 'Histogram', exact: true }).click();
  assert.equal(await dataPage.locator('#data-page svg rect').count(), 8);
  await dataPage.locator('#key-menu').click();
  const histogramMenu = dataPage.locator('#menu-panel .menu-active');
  await histogramMenu.getByRole('button', { name: '2 Plot Properties', exact: true }).click();
  await histogramMenu.getByRole('button', { name: 'Histogram Properties', exact: true }).click();
  await histogramMenu.getByRole('button', { name: 'Bin Settings', exact: true }).click();
  await dataPage.getByLabel('Number of bins', { exact: true }).fill('4');
  await dataPage.getByRole('dialog', { name: 'Bin Settings' }).getByRole('button', { name: 'OK' }).click();
  assert.equal(await dataPage.locator('#data-page svg rect').count(), 4);
  await addDataPage('2 Graphs');
  await dataPage.getByLabel('Scatter X').selectOption('time');
  await dataPage.getByLabel('Scatter Y').selectOption('distance');
  assert.equal(await dataPage.locator('[data-scatter-point]').count(), 3);
  async function graphZoom(label) {
    await dataPage.locator('#key-menu').click();
    const menu = dataPage.locator('#menu-panel .menu-active');
    await menu.getByRole('button', { name: '4 Window / Zoom', exact: true }).click();
    await menu.getByRole('button', { name: label, exact: true }).click();
  }
  await graphZoom('9 Zoom - Data');
  assert.equal(await dataPage.locator('[data-scatter-point]').count(), 3);
  await graphZoom('2 Zoom - Box');
  await dataPage.getByText('First corner?', { exact: true }).waitFor();
  const dataPlot = dataPage.locator('#plot'), frame = await dataPlot.boundingBox();
  await dataPlot.click({ position: { x: frame.width / 4, y: frame.height / 4 } });
  await dataPage.getByText('Opposite corner?', { exact: true }).waitFor();
  await dataPlot.click({ position: { x: frame.width * 3 / 4, y: frame.height * 3 / 4 } });
  await dataPage.getByText('Opposite corner?', { exact: true }).waitFor({ state: 'hidden' });
  assert.equal(await dataPage.locator('[data-scatter-point]').count(), 1);
  await graphZoom('6 Zoom - Quadrant 1');
  await dataPage.getByRole('button', { name: 'Window', exact: true }).click();
  assert.equal(await dataPage.getByLabel('xMin', { exact: true }).inputValue(), '-1');
  await dataPage.keyboard.press('Escape');
  const graphInput = dataPage.locator('#graph-expressions form:visible input').first();
  await graphInput.fill('y<x');
  await graphInput.press('Enter');
  await dataPage.locator('#plot .plot-inequality-region').waitFor();
  assert.equal(await dataPage.locator('#plot .plot-inequality-open').count(), 1);
  await dataPage.locator('#key-menu').click();
  const views = dataPage.locator('#menu-panel .menu-active');
  await views.getByRole('button', { name: '2 View', exact: true }).click();
  await views.getByRole('button', { name: '1 Hide Axes', exact: true }).click();
  assert.equal(await dataPage.locator('#plot .plot-axis').count(), 0);
  async function toggleGraphVisibilityMode() {
    await dataPage.locator('#key-menu').click();
    const actions = dataPage.locator('#menu-panel .menu-active');
    await actions.getByRole('button', { name: '1 Actions', exact: true }).click();
    await actions.getByRole('button', { name: 'Hide/Show', exact: true }).click();
  }
  await toggleGraphVisibilityMode();
  const curve = dataPage.locator('#plot [data-curve-index="0"]');
  const position = await curve.evaluate(path => {
    const point = path.getPointAtLength(path.getTotalLength() * 0.3).matrixTransform(path.getScreenCTM());
    return { x: point.x, y: point.y };
  });
  await dataPage.mouse.click(position.x, position.y);
  await dataPage.locator('#plot .plot-curve-hidden').waitFor();
  await dataPage.keyboard.press('Escape');
  assert.equal(await curve.count(), 0);
  await toggleGraphVisibilityMode();
  await dataPage.mouse.click(position.x, position.y);
  await dataPage.keyboard.press('Escape');
  await curve.waitFor();


  await dataPage.getByRole('button', { name: '1.1 Calculator', exact: true }).click();
  await dataPage.locator('#entry').fill('sum(distance)');
  await dataPage.locator('#entry').press('Enter');
  await dataPage.getByRole('button', { name: 'Recall result 9', exact: true }).waitFor();
  await dataPage.locator('#key-menu').click();
  const calcMenu = dataPage.locator('#menu-panel .menu-active');
  await calcMenu.getByRole('button', { name: '5 Probability', exact: true }).click();
  await calcMenu.getByRole('button', { name: '5 Distributions', exact: true }).click();
  await calcMenu.getByRole('button', { name: '5 t Cdf…', exact: true }).click();
  const tDialog = dataPage.locator('#distribution-dialog');
  await tDialog.getByLabel('Lower bound', { exact: true }).fill('-1');
  await tDialog.getByLabel('Upper bound', { exact: true }).fill('1');
  await tDialog.getByLabel('Degrees of freedom', { exact: true }).fill('1');
  await tDialog.locator('button[type="submit"]').click();
  await dataPage.locator('#entry').press('Enter');
  await dataPage.getByRole('button', { name: 'Recall result 0.5', exact: true }).waitFor();
  await addDataPage('A Python');
  const pythonEditor = dataPage.getByRole('textbox', { name: 'Python program' });
  await pythonEditor.fill('for i in range(3):');
  await pythonEditor.press('Enter');
  await pythonEditor.pressSequentially('print(i**2)');
  await pythonEditor.press('Control+b');
  await dataPage.getByText('Syntax checked. Program saved in the document.', { exact: true }).waitFor();
  await pythonEditor.press('Control+r');
  const pythonOutput = dataPage.locator('#python-page pre');
  assert.equal(await pythonOutput.textContent(), '0\n1\n4\n');
  const shell = dataPage.getByRole('textbox', { name: 'Python command' });
  await shell.fill('i + 10');
  await shell.press('Enter');
  assert.match(await pythonOutput.textContent(), />>> i \+ 10\n12\n$/);
  await dataPage.getByRole('button', { name: 'Python Editor', exact: true }).click();
  await pythonEditor.fill('while True:\n    pass');
  await dataPage.locator('#key-menu').click();
  await dataPage.locator('#menu-panel .menu-active').getByRole('button', { name: 'Run', exact: true }).click();
  await dataPage.locator('#menu-panel .menu-active').getByRole('button', { name: 'Run', exact: true }).click();
  assert.match(await pythonOutput.textContent(), /execution limit/);
  await dataPage.getByRole('button', { name: '1.1 Calculator', exact: true }).click();
  const newtonEntry = dataPage.locator('#entry');
  for (const [expression, answer, forceApproximate] of [
    ['solve(x^(2/3)-2=0,x)', 'x=-2*sqrt(2) or x=2*sqrt(2)'],
    ['define f(x)=x^(2/3)-2:define df(x)=d(f(x),x):define n(x)=x-f(x)/df(x):n(2)', '3*2^(1/3)-1'],
    ['n(ans)', '2.8282862289', true],
  ]) {
    await newtonEntry.fill(expression);
    await newtonEntry.press(forceApproximate ? modifier + '+Enter' : 'Enter');
    await dataPage.getByRole('button', { name: 'Recall result ' + answer, exact: true }).waitFor();
  }
  await dataPage.close();
  assert.deepEqual(errors, []);
  console.log('Browser workflow checks passed.');
} finally {
  await browser.close();
}
