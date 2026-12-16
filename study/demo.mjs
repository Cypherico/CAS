import { controls } from '../src/core/controls.mjs';
import { calculate } from '../src/core/engine.mjs';
import { analyzeGraph, graphDisplay, graphFunction, sampleCurve } from '../src/graphs/graph.mjs';
import { mathDisplay } from '../src/ui/math-display.mjs';
import { distributionFields } from '../src/ui/menus.mjs';
import { spatialExpression } from '../src/ui/templates.mjs';

const scenes = [
  { page: '1.2', title: 'Graphs', source: 'x+2', duration: 7100,
    description: 'Intersection of y = x² − 4 and y = x + 2. The selected intersection is (3, 5).' },
  { page: '1.1', title: 'Calculator', source: 'solve(x^2-5x+3=0,x)', duration: 7000,
    description: 'Solve a quadratic exactly. The roots are (5 minus √13) over 2 and (5 plus √13) over 2.' },
  { page: '1.1', title: 'Calculator', source: 'binomCdf(20,0.35,8,20)', duration: 8000,
    description: 'For 20 trials with a 35% chance of success, the chance of at least 8 successes is about 39.9%.' },
];

const demo = document.querySelector('.demo');
const find = selector => demo.querySelector(selector);
const chapters = [...demo.querySelectorAll('[data-scene]')];
const toggle = find('[data-playback=toggle]');
const replay = find('[data-playback=replay]');
const graph = find('.sample-graph');
const calculator = find('.sample-calculator');
const plot = find('.plot');
const plotPrompt = find('.plot-prompt');
const history = find('.sample-history');
const entry = find('.typed');
const plotEntry = find('.plot-typed');
const analyze = find('.analyze');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const wizard = find('.sample-wizard');
const probabilityArgs = scenes[2].source.slice('binomCdf('.length, -1).split(',');
const fields = distributionFields.binomCdf.map(([label]) => {
  const term = document.createElement('dt');
  const value = document.createElement('dd');
  term.textContent = label;
  wizard.querySelector('dl').append(term, value);
  return value;
});

const keys = new Map();
const keyLabels = { templates: '□⁄□', catalog: '▤' };
for (const [zone, row] of controls) {
  const group = document.createElement('div');
  group.className = 'key-zone';
  group.dataset.zone = zone;
  const pad = document.createElement('div');
  if (zone === 'navigation') {
    pad.className = 'pad';
    group.append(pad);
  }
  for (const [id, label, action, secondary] of row) {
    const key = document.createElement('span');
    key.className = /^\d$/.test(id) || ['point', 'negative'].includes(id) ? 'key digit' : 'key';
    key.dataset.key = id;
    if (secondary) {
      const note = document.createElement('small');
      note.textContent = secondary;
      key.append(note);
    }
    key.append(keyLabels[id] ?? label);
    keys.set(action, key);
    (['up', 'left', 'center', 'right', 'down'].includes(id) ? pad : group).append(key);
  }
  find('.keypad').append(group);
}

const settings = { angle: 'radian' };
const baseExpression = 'x^2-4';
const base = graphFunction(baseExpression, {}, settings);
const comparison = graphFunction(scenes[0].source, {}, settings);
const intersection = analyzeGraph('intersection', base, comparison, 1.5, 4.5);
const xMin = -5, xMax = 5, yMin = -5, yMax = 9;
const curves = [base, comparison].map(fn => sampleCurve(fn, xMin, xMax, 64, yMax - yMin));

function svg(tag, attributes, content) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  if (content) element.textContent = content;
  return element;
}

let plotTraces, bounds, marker;
let lastAnalysis;
let sceneIndex = 0;
let elapsed = 0;
let previousStep = -1;
let previousField = -2;
let playing = !motion.matches;
let visible = false;
let frame = 0;
let lastTime = null;
let pressedKey;

function drawPlot(width, height) {
  const region = { left: 19, right: width - 17, top: 10, bottom: height - 14 };
  const px = x => region.left + (x - xMin) / (xMax - xMin) * (region.right - region.left);
  const py = y => region.bottom - (y - yMin) / (yMax - yMin) * (region.bottom - region.top);
  const path = (d, className, extra = {}) => svg('path', { d, class: className, ...extra });
  plot.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
  const grid = [];
  for (let x = xMin; x <= xMax; x++) grid.push('M' + px(x) + ' ' + region.top + 'V' + region.bottom);
  for (let y = yMin; y <= yMax; y++) grid.push('M' + region.left + ' ' + py(y) + 'H' + region.right);

  const clip = svg('clipPath', { id: 'demo-plot-clip' });
  clip.append(svg('rect', { x: region.left, y: region.top,
    width: region.right - region.left, height: region.bottom - region.top }));
  const traces = svg('g', { 'clip-path': 'url(#demo-plot-clip)' });
  const [parabola, line] = curves.map((points, index) => path(
    points.map(({ x, y }, i) => (i ? 'L' : 'M') + px(x) + ' ' + py(y)).join(' '),
    'curve', { stroke: index ? '#aa4936' : '#26658c', pathLength: 1 }));
  bounds = [1.5, 4.5].map(x => path('M' + px(x) + ' ' + region.top + 'V' + region.bottom, 'bounds'));
  traces.append(parabola, line, ...bounds);
  marker = svg('g', {});
  const cx = px(intersection.x), cy = py(intersection.y);
  marker.append(
    svg('circle', { cx, cy, r: 4.8, fill: '#20576b', stroke: '#fff', 'stroke-width': 1.6 }),
    svg('text', { x: cx - 9, y: cy - 9, class: 'point-label', 'text-anchor': 'end' },
      '(' + graphDisplay(intersection.x) + ', ' + graphDisplay(intersection.y) + ')'),
  );
  const axisLabels = [-4, -2, 2, 4].map(x => svg('text',
    { x: px(x), y: py(0) + 14, class: 'ticks', 'text-anchor': 'middle' }, String(x)));
  for (const y of [-4, 2, 4, 6, 8]) axisLabels.push(svg('text',
    { x: px(0) - 5, y: py(y) + 4, class: 'ticks', 'text-anchor': 'end' }, String(y)));
  const parabolaLabel = svg('text', { x: px(-3.15) + 5, y: py(6.5), class: 'curve-label', fill: '#26658c' }, 'f₁');
  const lineLabel = svg('text', { x: px(4.35), y: py(6.35) - 7, class: 'curve-label', fill: '#aa4936' }, 'f₂');
  plotTraces = [
    { curve: parabola, label: parabolaLabel, start: 160, duration: 1020 },
    { curve: line, label: lineLabel, start: 2050, duration: 850 },
  ];
  for (const { curve } of plotTraces) curve.setAttribute('stroke-dasharray', '1');
  plot.replaceChildren(
    clip, path(grid.join(' '), 'plot-grid'),
    path('M' + px(0) + ' ' + region.top + 'V' + region.bottom +
      'M' + region.left + ' ' + py(0) + 'H' + region.right, 'plot-axis'),
    ...axisLabels, traces, marker,
    svg('text', { x: region.right + 4, y: py(0) + 4, class: 'plot-label' }, 'x'),
    svg('text', { x: px(0) + 5, y: region.top + 2, class: 'plot-label' }, 'y'),
    parabolaLabel, lineLabel,
  );
  lastAnalysis = undefined;
  renderPlot();
}

function renderPlot() {
  if (!plotTraces) return;
  for (const trace of plotTraces) {
    const progress = Math.min(1, Math.max(0, (elapsed - trace.start) / trace.duration));
    if (progress === trace.progress) continue;
    trace.curve.setAttribute('stroke-dashoffset', 1 - progress);
    trace.curve.style.visibility = progress ? 'visible' : 'hidden';
    trace.label.style.visibility = progress === 1 ? 'visible' : 'hidden';
    trace.progress = progress;
  }
  const analysis = elapsed < 3500 ? 'idle' : elapsed < 4000 ? 'lower' : elapsed < 4750 ? 'upper' : 'done';
  if (analysis === lastAnalysis) return;
  lastAnalysis = analysis;
  const choosing = analysis === 'lower' || analysis === 'upper';
  bounds[0].style.visibility = choosing ? 'visible' : 'hidden';
  bounds[1].style.visibility = analysis === 'upper' ? 'visible' : 'hidden';
  analyze.classList.toggle('is-pressed', choosing);
  plotPrompt.hidden = !choosing;
  plotPrompt.textContent = analysis === 'lower' ? 'Lower bound?' : 'Upper bound?';
  marker.style.visibility = analysis === 'done' ? 'visible' : 'hidden';
}

function renderWizard(show) {
  wizard.hidden = !show;
  if (!show) return;
  const active = Math.min(fields.length, Math.max(0, Math.floor((elapsed - 650) / 480)));
  if (active === previousField) return;
  previousField = active;
  fields.forEach((field, index) => {
    field.textContent = index < active ? probabilityArgs[index] : '';
    field.classList.toggle('is-active', index === active);
  });
  wizard.querySelector('.wizard-ok').classList.toggle('is-active', active === fields.length);
}

function showExpression(target, source, editing = false) {
  target.replaceChildren();
  if (source) target.append(spatialExpression(source, editing ? source.length : -1, -1));
  if (editing) {
    const caret = document.createElement('span');
    caret.className = 'caret';
    target.append(caret);
  }
}

function highlight(action) {
  pressedKey?.classList.remove('is-pressed');
  pressedKey = keys.get(action);
  pressedKey?.classList.add('is-pressed');
}

function render() {
  const scene = scenes[sceneIndex];
  const isGraph = sceneIndex === 0;
  const isProbability = sceneIndex === 2;
  const resultAt = isGraph ? 2050 : isProbability ? 3730 : 770 + scene.source.length * 83;
  const step = elapsed >= resultAt ? scene.source.length + 1
    : isProbability ? elapsed < 3050 ? 0 : scene.source.length
      : Math.max(0, Math.min(scene.source.length, Math.floor((elapsed - (isGraph ? 590 : 450)) / (isGraph ? 180 : 83)) + 1));
  if (step !== previousStep) {
    previousStep = step;
    const finished = step > scene.source.length;
    if (isGraph) {
      showExpression(plotEntry, 'f2(x)=' + scene.source.slice(0, step), !finished);
    } else if (finished) {
      const row = document.createElement('div');
      row.className = 'sample-row';
      const answer = mathDisplay(scene.result ??= calculate({ source: scene.source, settings }).result, 8, settings);
      answer.classList.add('sample-answer');
      row.append(spatialExpression(scene.source, -1, -1), answer);
      history.replaceChildren(row);
      showExpression(entry, '');
    } else {
      showExpression(entry, scene.source.slice(0, step), true);
    }
    const character = scene.source[step - 1];
    highlight(finished ? 'enter' : character === '^' ? 'template:power' : character);
  }
  if (pressedKey && elapsed > resultAt + 300) highlight(null);
  if (isGraph) renderPlot();
  renderWizard(isProbability && elapsed >= 450 && elapsed < 3050);
}

function select(index, end = false) {
  sceneIndex = index;
  elapsed = end ? scenes[index].duration : 0;
  previousStep = -1;
  previousField = -2;
  const { page, title, description } = scenes[index];
  find('.page-tab').textContent = page + ' ' + title;
  find('.page-number').textContent = page;
  find('.sample-header strong').textContent = title;
  find('.demo-caption').textContent = description;
  chapters.forEach((chapter, i) => chapter.setAttribute('aria-pressed', String(index === i)));
  graph.hidden = index !== 0;
  calculator.hidden = index === 0;
  history.replaceChildren();
  render();
}

function tick(now) {
  frame = 0;
  if (!playing || !visible || document.hidden) return;
  elapsed += lastTime === null ? 0 : now - lastTime;
  lastTime = now;
  if (elapsed >= scenes[sceneIndex].duration) select((sceneIndex + 1) % scenes.length);
  else render();
  frame = requestAnimationFrame(tick);
}

function sync() {
  const active = playing && visible && !document.hidden;
  if (!active && frame) {
    cancelAnimationFrame(frame);
    frame = 0;
    lastTime = null;
  }
  if (active && !frame) frame = requestAnimationFrame(tick);
  const label = playing ? 'Pause demonstration' : 'Play demonstration';
  toggle.setAttribute('aria-label', label);
  toggle.title = label;
  toggle.firstElementChild.textContent = playing ? 'Ⅱ' : '▶';
}

toggle.addEventListener('click', () => {
  playing = !playing;
  if (playing && elapsed >= scenes[sceneIndex].duration) select(sceneIndex);
  sync();
});
replay.addEventListener('click', () => {
  playing = true;
  select(sceneIndex);
  sync();
});
chapters.forEach((chapter, index) => chapter.addEventListener('click', () => {
  select(index, !playing || motion.matches);
}));
motion.addEventListener('change', () => {
  playing = !motion.matches;
  select(sceneIndex, !playing);
  sync();
});
new IntersectionObserver(([observation]) => {
  visible = observation.isIntersecting;
  sync();
}, { threshold: .2 }).observe(find('.instrument'));
new ResizeObserver(([observation]) => {
  const { width, height } = observation.contentRect;
  if (width > 0 && height > 0) drawPlot(width, height);
}).observe(plot);
document.addEventListener('visibilitychange', sync);
showExpression(find('.plot-base'), 'f1(x)=' + baseExpression);
select(0, !playing);
find('.chapters').hidden = false;
find('.playback').hidden = false;
demo.dataset.ready = '';
sync();
