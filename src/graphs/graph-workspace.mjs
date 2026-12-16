import { dataModel } from '../spreadsheet/data.mjs';
import { analyzeGraph, evaluateGraph, graphDisplay, graphEntry, graphFunction, graphHoles, graphInput, graphMeasurement, graphNumber, graphParameters, graphRelation, graphScope, graphSnap, graphWindow, analyzeConic, sampleCurve, sampleGraph, sampleParametric, samplePolar, sampleRelation, sampleInequalityRegion, sampleSequence, sampleSlopeField, sampleDiffEqTrajectory, tangentSegment, validSlider, validWindow, zoomWindow } from './graph.mjs';
import { approximate } from '../core/numbers.mjs';
import { contextualTemplate, editMathText, mathClickSelection, paintMathEntry, spatialExpression, structuralDeletion, templateContext } from '../ui/templates.mjs';
import { calculatorSpelling, correctCommandSpelling, spellingReviewMessage } from '../ui/editor.mjs';

const colors = ['#245aa7', '#a33532', '#227065', '#845925', '#755092', '#43547a', '#6b671e', '#89476a'];
const actions = { zero: 'Zero', minimum: 'Minimum', maximum: 'Maximum', intersection: 'Intersection', inflection: 'Inflection',
  slope: 'dy/dx', tangent: 'Tangent', integral: 'Integral', area: 'Bounded Area' };
const graphDefinition = value => calculatorSpelling(value.trim().replace(/^(?:f\d*\s*\(\s*x\s*\)|y)\s*=\s*/i, ''));
const svg = (tag, attrs) => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
};

function ticks(minimum, maximum, density = 8) {
  const scale = (maximum - minimum) / density;
  const power = 10 ** Math.floor(Math.log10(scale));
  const step = [1, 2, 5, 10].find(n => n * power >= scale) * power;
  const start = Math.ceil(minimum / step);
  const end = Math.floor(maximum / step);
  return Array.from({ length: Math.max(0, Math.min(density + 2, end - start + 1)) }, (_, i) => (start + i) * step);
}

export function createGraphWorkspace(host, onChange) {
  const get = id => host.querySelector('#' + id);
  const plot = get('plot'), table = get('graph-table'), expressions = get('graph-expressions');
  const scatter = get('graph-scatter');
  const tool = get('graph-tool'), output = get('graph-output');
  const spellingBar = get('graph-spelling-review');
  const sliders = get('graph-sliders'), sliderDialog = get('slider-dialog');
  const createSliders = get('create-sliders-dialog'), sliderOptions = get('create-sliders-options');
  const createForm = createSliders.querySelector('form');
  let data, variables, settings, active, curves = [], toolMode = '', traceMarker = null, showTable = false;
  const display = value => graphDisplay(value, settings?.graphDecimals);
  const coordinate = ({ x, y }) => '(' + display(x) + ', ' + display(y) + ')';
  const describe = item => {
    if (!item) return '';
    if (item.tangent) return 'Tangent · ' + coordinate(item.marker) + ' · dy/dx = ' + display(item.value);
    return item.title + ' · ' + (item.value === undefined ? coordinate(item.marker) : display(item.value));
  };
  let displayVariables;
  let compiled = [], compileErrors = [];
  const resultsByPage = new WeakMap();
  let results = [], selection = null, snap = null, curveStep = 0, resultId = 0;
  let analysisCurves = [];
  let width = 800, height = 480;
  const prompt = get('plot-prompt');
  let focusedRow = 0, bound = null, hover = null;
  let spellingReview;
  let drag = null, panFrame = 0, hoverFrame = 0, wheelFrame = 0, wheelWindow = null, status = '';
  let boxCorner = null, boxEnd = null;
  const boundedMode = () => toolMode && !['window', 'trace', 'slope', 'tangent', 'box', 'visibility'].includes(toolMode);
  function setPrompt(text) {
    prompt.textContent = text;
    prompt.hidden = !text;
    plot.classList.toggle('choosing-bounds', Boolean(text));
  }
  const selected = () => expressions.querySelectorAll('input')[focusedRow] ?? expressions.querySelector('input');
  const setStatus = text => { status = output.textContent = text; };
  const scale = () => {
    const { xMin, xMax, yMin, yMax } = data.window;
    return {
      x: value => (value - xMin) / (xMax - xMin) * width,
      y: value => (yMax - value) / (yMax - yMin) * height,
    };
  };

  function drawMarker() {
    plot.querySelectorAll('.plot-marker').forEach(item => item.remove());
    const { x, y } = scale();
    if (boxCorner && boxEnd) {
      const left = x(boxCorner.x), right = x(boxEnd.x), top = y(boxCorner.y), bottom = y(boxEnd.y);
      plot.append(svg('rect', { x: Math.min(left, right), y: Math.min(top, bottom),
        width: Math.abs(left - right), height: Math.abs(top - bottom), class: 'plot-marker plot-zoom-box' }));
    }
    for (const item of results) {
      if (item.functions?.some(index => data.hiddenCurves?.includes(index))) continue;
      if (item.tangent) {
        const segment = tangentSegment(item.marker, item.value, data.window);
        if (segment) {
          const [start, end] = segment;
          plot.append(svg('line', { x1: x(start.x), y1: y(start.y), x2: x(end.x), y2: y(end.y),
            class: 'plot-marker plot-tangent', stroke: '#9b4637', 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke' }));
        }
      }
      const shading = item.shading;
      if (!shading) continue;
      const segments = [];
      let segment = [];
      const clampY = value => Math.max(-height * 4, Math.min(height * 5, y(value)));
      for (const point of shading.points) {
        if (!Number.isFinite(point.y) || !Number.isFinite(point.other)) {
          if (segment.length > 1) segments.push(segment);
          segment = [];
        } else segment.push([x(point.x), clampY(point.y), clampY(point.other)]);
      }
      if (segment.length > 1) segments.push(segment);
      const path = segments.map(points => 'M' + points.map(([a, b]) => a + ' ' + b).join('L') +
        'L' + [...points].reverse().map(([a, , b]) => a + ' ' + b).join('L') + 'Z').join('');
      if (path) plot.insertBefore(svg('path', { d: path,
        class: 'plot-marker plot-area' + (selection?.type === 'result' && selection.id === item.id ? ' selected-object' : ''),
        'data-result-id': item.id }), plot.querySelector('.plot-curve'));
    }
    const vertical = (value, type) => plot.append(svg('line', {
      x1: x(value), x2: x(value), y1: 0, y2: height, class: 'plot-marker ' + type,
    }));
    if (bound !== null && hover !== null) {
      plot.append(svg('rect', { x: Math.min(x(bound), x(hover)), y: 0, width: Math.abs(x(hover) - x(bound)),
        height, class: 'plot-marker plot-range-preview' }));
    }
    if (bound !== null) vertical(bound, 'plot-bound');
    if (hover !== null) vertical(hover, 'plot-crosshair');
    if (snap) plot.append(svg('circle', { cx: x(snap.x), cy: y(snap.y), r: 5, class: 'plot-marker plot-snap' }));
    for (const item of traceMarker ? [...results, { marker: traceMarker }] : results) {
      if (item.functions?.some(index => data.hiddenCurves?.includes(index))) continue;
      const marker = item.marker ?? item.labelAnchor;
      if (!marker || !Number.isFinite(marker.y)) continue;
      const px = x(marker.x), py = y(marker.y);
      if (px < 0 || px > width || py < 0 || py > height) continue;
      const selected = selection?.type === 'result' && selection.id === item.id;
      const metadata = item.id ? { 'data-result-id': item.id } : {};
      if (item.marker) plot.append(svg('circle', { cx: px, cy: py, r: selected ? 6 : 5,
        class: 'plot-marker plot-point' + (selected ? ' selected-object' : ''), ...metadata }));
      const direction = px > width - 170 ? -1 : 1;
      const offset = item.labelOffset ?? { x: direction * 10, y: py < 28 ? 21 : -10 };
      const lx = Math.max(12, Math.min(width - 12, px + offset.x));
      const ly = Math.max(17, Math.min(height - 8, py + offset.y));
      if (item.labelOffset) plot.append(svg('line', { x1: px, y1: py, x2: lx, y2: ly - 5, class: 'plot-marker plot-leader' }));
      const text = svg('text', { x: lx, y: ly,
        'text-anchor': lx > width - 170 ? 'end' : 'start',
        class: 'plot-marker plot-coordinate' + (selected ? ' selected-object' : ''), ...metadata });
      text.textContent = item.labelAnchor || item.tangent ? describe(item) : coordinate(marker);
      plot.append(text);
    }
  }

  function drawTable() {
    table.hidden = !showTable;
    if (!showTable) return;
    const grid = document.createElement('table');
    grid.setAttribute('aria-label', 'Table of values');
    const row = grid.createTHead().insertRow();
    for (const label of ['x', ...curves.map(curve => 'f' + (curve.index + 1))]) {
      const cell = document.createElement('th');
      cell.textContent = label;
      cell.scope = 'col';
      row.append(cell);
    }
    const body = grid.createTBody();
    const start = Math.ceil(data.window.xMin);
    const step = Math.max(1, Math.ceil((data.window.xMax - start) / 20));
    const xs = [];
    for (let x = start; x <= data.window.xMax; x += step) xs.push(x);
    for (const x of xs.length ? xs : ticks(data.window.xMin, data.window.xMax)) {
      const row = body.insertRow();
      row.insertCell().textContent = display(x);
      for (const curve of curves) {
        const y = evaluateGraph(curve.fn, x);
        row.insertCell().textContent = Number.isFinite(y) ? display(y) : 'undef';
      }
    }
    table.replaceChildren(grid);
  }

  function compileCurves() {
    const scope = expressionScope(data.expressions);
    compiled = [];
    compileErrors = [];
    for (const [index, source] of data.expressions.entries()) {
      if (!source.trim()) continue;
      try {
        const parsed = graphEntry(source);
        if (['parametric', 'polar', 'slopefield', 'relation', 'sequence'].includes(parsed.kind)) {
          compiled.push({ index, source, ...parsed, scope });
        } else {
          compiled.push({ index, fn: graphFunction(parsed.boundary, scope, settings), source, relation: parsed.relation, kind: parsed.kind });
        }
      }
      catch (error) { compileErrors.push('f' + (index + 1) + ' · ' + error.message); }
    }
  }

  function expressionScope(definitions) {
    return graphScope(definitions, {
      ...variables,
      ...Object.fromEntries((data.sliders ?? []).map(slider => [slider.name, approximate(slider.value)])),
    });
  }

  function scatterPoints() {
    if (!data.scatter?.x || !data.scatter.y) return [];
    return dataModel({ ...data.scatter, type: 'scatter' }, variables).points ?? [];
  }

  function drawScatterControls() {
    const names = Object.keys(variables).filter(name => variables[name].type === 'list').sort();
    scatter.hidden = names.length === 0 && !data.scatter?.x && !data.scatter?.y;
    scatter.replaceChildren();
    if (scatter.hidden) return;
    const selected = data.scatter ?? { x: '', y: '' };
    for (const [key, title] of [['x', 'Scatter X'], ['y', 'Scatter Y']]) {
      const label = document.createElement('label');
      const select = document.createElement('select');
      label.textContent = title + ' ';
      select.setAttribute('aria-label', title);
      select.add(new Option('None', ''));
      for (const name of names) select.add(new Option(name));
      if (selected[key] && !names.includes(selected[key])) select.add(new Option(selected[key] + ' (unavailable)', selected[key]));
      select.value = selected[key];
      select.onchange = () => onChange({ ...data, scatter: { ...selected, [key]: select.value } });
      label.append(select);
      scatter.append(label);
    }
  }

  function drawPlot(preserveStatus = false) {
    const frame = plot.getBoundingClientRect();
    if (frame.width && frame.height) {
      width = frame.width;
      height = frame.height;
    }
    plot.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    const stage = document.createDocumentFragment();
    if (data.mode3d) {
      const g3 = data.graph3d ?? emptyGraph3d();
      const w3 = g3.window, v3 = g3.view;
      const boxCorners = [
        [w3.xMin, w3.yMin, w3.zMin], [w3.xMax, w3.yMin, w3.zMin],
        [w3.xMax, w3.yMax, w3.zMin], [w3.xMin, w3.yMax, w3.zMin],
        [w3.xMin, w3.yMin, w3.zMax], [w3.xMax, w3.yMin, w3.zMax],
        [w3.xMax, w3.yMax, w3.zMax], [w3.xMin, w3.yMax, w3.zMax],
      ].map(([cx, cy, cz]) => projectPoint3d(cx, cy, cz, w3, v3, width, height));
      const edges = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
      if (!data.axesHidden) {
        for (const [a, b] of edges) {
          stage.append(svg('line', {
            x1: boxCorners[a].sx, y1: boxCorners[a].sy,
            x2: boxCorners[b].sx, y2: boxCorners[b].sy,
            stroke: '#b9c4cd', 'stroke-width': 1,
          }));
        }
        const axPts = [
          ['x', projectPoint3d(w3.xMax, 0, 0, w3, v3, width, height), projectPoint3d(w3.xMin, 0, 0, w3, v3, width, height)],
          ['y', projectPoint3d(0, w3.yMax, 0, w3, v3, width, height), projectPoint3d(0, w3.yMin, 0, w3, v3, width, height)],
          ['z', projectPoint3d(0, 0, w3.zMax, w3, v3, width, height), projectPoint3d(0, 0, w3.zMin, w3, v3, width, height)],
        ];
        for (const [name, pMax, pMin] of axPts) {
          stage.append(svg('line', { x1: pMin.sx, y1: pMin.sy, x2: pMax.sx, y2: pMax.sy, stroke: '#546773', 'stroke-width': 1.2 }));
          const lbl = svg('text', { x: pMax.sx + 6, y: pMax.sy + 4, class: 'plot-label plot-axis-name' });
          lbl.textContent = name;
          stage.append(lbl);
        }
      }
      g3.expressions.forEach((expr, idx) => {
        if (!expr?.trim()) return;
        const rows = sampleSurface3d(expr, w3, v3.grid, variables, settings);
        const faces = buildMeshFaces3d(rows, w3, v3, width, height, idx * 90);
        for (const face of faces) {
          stage.append(svg('polygon', {
            points: face.points,
            fill: face.fill,
            stroke: face.stroke ?? '#24344044',
            'stroke-width': v3.wireframe ? 0.9 : 0.6,
          }));
        }
      });
      plot.replaceChildren(stage);
      return;
    }
    const { x, y } = scale();
    const { xMin, xMax, yMin, yMax } = data.window;
    const axisY = Math.min(height, Math.max(0, y(0)));
    const axisX = Math.min(width, Math.max(0, x(0)));
    const line = (x1, y1, x2, y2) => stage.append(svg('line', { x1, y1, x2, y2, class: 'plot-axis' }));
    const label = (x, y, value, anchor = 'start', axisName = false) => {
      const node = svg('text', { x, y, 'text-anchor': anchor, class: axisName ? 'plot-label plot-axis-name' : 'plot-label' });
      node.textContent = value;
      stage.append(node);
    };
    if (data.grid && data.grid !== 'none') {
      const xs = ticks(xMin, xMax), ys = ticks(yMin, yMax);
      if (data.grid === 'lined') {
        for (const tick of xs) stage.append(svg('line', { x1: x(tick), x2: x(tick), y1: 0, y2: height, class: 'plot-grid-line' }));
        for (const tick of ys) stage.append(svg('line', { x1: 0, x2: width, y1: y(tick), y2: y(tick), class: 'plot-grid-line' }));
      } else {
        for (const xt of xs) for (const yt of ys) stage.append(svg('circle', { cx: x(xt), cy: y(yt), r: 1, class: 'plot-grid-dot' }));
      }
    }
    if (!data.axesHidden) {
      line(0, axisY, width - 5, axisY);
      line(axisX, height, axisX, 5);
      stage.append(svg('path', { d: `M${width - 5},${axisY} l-7,-3 v6 Z M${axisX},5 l-3,7 h6 Z`, class: 'plot-axis-tip' }));
      const tickDensity = pixels => Math.min(30, Math.max(8, Math.round(pixels / 25)));
      for (const tick of ticks(xMin, xMax, tickDensity(width))) {
        const px = x(tick);
        if (px > 5 && px < width - 14) line(px, axisY - 2, px, axisY + 2);
      }
      for (const tick of ticks(yMin, yMax, tickDensity(height))) {
        const py = y(tick);
        if (py > 14 && py < height - 5) line(axisX - 2, py, axisX + 2, py);
      }
      for (const tick of ticks(xMin, xMax)) {
        const px = x(tick);
        if (!tick || px < 25 || px > width - 30 || Math.abs(px - axisX) < 16) continue;
        line(px, axisY - 3, px, axisY + 3);
        label(px, axisY + (axisY > height - 22 ? -7 : 16), display(tick), 'middle');
      }
      for (const tick of ticks(yMin, yMax)) {
        const py = y(tick);
        if (!tick || py < 22 || py > height - 10 || Math.abs(py - axisY) < 13) continue;
        line(axisX - 3, py, axisX + 3, py);
        const useLeft = axisX > width - 38;
        label(axisX + (useLeft ? -7 : 7), py + 4, display(tick), useLeft ? 'end' : 'start');
      }
      label(width - 10, axisY + (axisY < 19 ? 16 : -7), 'x', 'end', true);
      label(axisX + (axisX > width - 20 ? -7 : 7), 15, 'y', axisX > width - 20 ? 'end' : 'start', true);
    }
    curves = [];
    const errors = [...compileErrors], outside = [];
    for (const entryItem of compiled) {
      const { index, source, fn, relation, kind } = entryItem;
      const hidden = data.hiddenCurves?.includes(index);
      if (hidden && toolMode !== 'visibility') continue;
      if (kind === 'parametric' || kind === 'polar') {
        try {
          const points = kind === 'parametric'
            ? sampleParametric(entryItem.x, entryItem.y, entryItem.scope, settings)
            : samplePolar(entryItem.r, entryItem.scope, settings);
          let path = '', prevPt = null;
          for (const pt of points) {
            if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) { prevPt = null; continue; }
            const px = x(pt.x), py = y(pt.y);
            const jump = prevPt && (Math.hypot(px - x(prevPt.x), py - y(prevPt.y)) > Math.max(width, height) * 0.9);
            path += (prevPt && !jump ? 'L' : 'M') + px.toFixed(1) + ' ' + py.toFixed(1);
            prevPt = pt;
          }
          if (path) stage.append(svg('path', { d: path, stroke: colors[index], 'data-curve-index': index,
            class: 'plot-curve' + (hidden ? ' plot-curve-hidden' : '') }));
        } catch (error) {
          errors.push('f' + (index + 1) + ' · ' + error.message);
        }
        continue;
      }
      if (kind === 'inequality') {
        try {
          const { cells, segments } = sampleInequalityRegion(entryItem.lhs, entryItem.rhs, entryItem.op, entryItem.scope, settings, data.window);
          for (const c of cells) {
            const x1 = x(c.x), x2 = x(c.x + c.w), y1 = y(c.y + c.h), y2 = y(c.y);
            stage.append(svg('rect', {
              x: Math.min(x1, x2).toFixed(1), y: Math.min(y1, y2).toFixed(1),
              width: Math.abs(x2 - x1).toFixed(1), height: Math.abs(y2 - y1).toFixed(1),
              fill: colors[index], 'fill-opacity': hidden ? 0 : 0.16,
              'data-curve-index': index, class: hidden ? 'plot-curve-hidden' : '',
            }));
          }
          const d = segments.map(([{ x: x1, y: y1 }, { x: x2, y: y2 }]) =>
            'M' + x(x1).toFixed(1) + ' ' + y(y1).toFixed(1) + 'L' + x(x2).toFixed(1) + ' ' + y(y2).toFixed(1)).join('');
          if (d) stage.append(svg('path', {
            d, stroke: colors[index], 'data-curve-index': index,
            ...(entryItem.strict ? { 'stroke-dasharray': '6 4' } : {}),
            class: 'plot-curve' + (hidden ? ' plot-curve-hidden' : ''),
          }));
        } catch (error) {
          errors.push('f' + (index + 1) + ' · ' + error.message);
        }
        continue;
      }
      if (kind === 'relation') {
        try {
          const segments = sampleRelation(entryItem.lhs, entryItem.rhs, entryItem.scope, settings, data.window);
          const d = segments.map(({ x1, y1, x2, y2 }) =>
            'M' + x(x1).toFixed(1) + ' ' + y(y1).toFixed(1) + 'L' + x(x2).toFixed(1) + ' ' + y(y2).toFixed(1)).join('');
          if (d) stage.append(svg('path', { d, stroke: colors[index], 'data-curve-index': index,
            class: 'plot-curve' + (hidden ? ' plot-curve-hidden' : '') }));
        } catch (error) {
          errors.push('f' + (index + 1) + ' · ' + error.message);
        }
        continue;
      }
      if (kind === 'sequence') {
        try {
          const pts = sampleSequence(entryItem.expr, entryItem.scope, settings, data.window);
          for (const pt of pts) {
            stage.append(svg('circle', { cx: x(pt.x).toFixed(1), cy: y(pt.y).toFixed(1), r: 3.2, fill: colors[index],
              'data-curve-index': index, class: hidden ? 'plot-curve-hidden' : '' }));
          }
        } catch (error) {
          errors.push('f' + (index + 1) + ' · ' + error.message);
        }
        continue;
      }
      if (kind === 'slopefield') {
        try {
          const segments = sampleSlopeField(entryItem.expr, entryItem.scope, settings, data.window);
          const d = segments.map(({ x1, y1, x2, y2 }) =>
            'M' + x(x1).toFixed(1) + ' ' + y(y1).toFixed(1) + 'L' + x(x2).toFixed(1) + ' ' + y(y2).toFixed(1)).join('');
          if (d) stage.append(svg('path', { d, stroke: colors[index], 'data-curve-index': index,
            class: 'plot-curve plot-slopefield' + (hidden ? ' plot-curve-hidden' : '') }));
          if (entryItem.initial) {
            const traj = sampleDiffEqTrajectory(entryItem.expr, entryItem.scope, settings, data.window, {
              ...entryItem.initial, step: entryItem.step, method: entryItem.method,
            });
            if (traj.points.length > 1) {
              const td = traj.points.map((pt, i) => (i ? 'L' : 'M') + x(pt.x).toFixed(1) + ' ' + y(pt.y).toFixed(1)).join('');
              stage.append(svg('path', { d: td, stroke: colors[index], 'stroke-width': 2.2, fill: 'none',
                'data-curve-index': index, class: 'plot-curve' + (hidden ? ' plot-curve-hidden' : '') }));
            }
            stage.append(svg('circle', { cx: x(traj.x0).toFixed(1), cy: y(traj.y0).toFixed(1), r: 4,
              fill: colors[index], stroke: '#fff', 'stroke-width': 1.5,
              'data-curve-index': index, class: hidden ? 'plot-curve-hidden' : '' }));
          }
        } catch (error) {
          errors.push('f' + (index + 1) + ' · ' + error.message);
        }
        continue;
      }
      try {
        let path = '', previous;
        const shadeSegments = [];
        let segment;
        const samples = sampleCurve(fn, xMin, xMax, 240, yMax - yMin);
        for (const point of samples) {
          const coordinate = x(point.x).toFixed(1) + ' ' + Math.max(-height, Math.min(height * 2, y(point.y))).toFixed(1);
          if (Number.isFinite(point.y)) {
            let continuous = Number.isFinite(previous?.y);
            if (continuous && Math.abs(y(point.y) - y(previous.y)) > height * 0.8) {
              const middle = evaluateGraph(fn, (point.x + previous.x) / 2);
              const expected = point.y / 2 + previous.y / 2;
              const nonMonotonic = Number.isFinite(middle) && (point.y - middle) * (middle - previous.y) < 0;
              continuous = Number.isFinite(middle) && !nonMonotonic &&
                Math.abs(middle - expected) < Math.abs(point.y - previous.y) * 0.35;
            }
            path += (continuous ? 'L' : 'M') + coordinate;
            if (relation) {
              const px = x(point.x), py = y(point.y);
              if (!continuous || !segment) { segment = []; shadeSegments.push(segment); }
              segment.push([px, Math.max(0, Math.min(height, py))]);
            }
          }
          previous = point;
        }
        if (!path) {
          errors.push('f' + (index + 1) + ' has no defined points in this x window.');
          continue;
        }
        const values = samples.filter(point => Number.isFinite(point.y));
        if (values.every(point => point.y > yMax) || values.every(point => point.y < yMin)) outside.push('f' + (index + 1));
        if (relation && !hidden) {
          const edge = ['>', '≥'].includes(relation) ? 0 : height;
          const region = shadeSegments.filter(points => points.length > 1).map(points =>
            'M' + points.map(pair => pair.join(' ')).join('L') +
            'L' + points.at(-1)[0] + ' ' + edge + 'L' + points[0][0] + ' ' + edge + 'Z').join('');
          if (region) stage.append(svg('path', { d: region, fill: colors[index], class: 'plot-inequality-region' }));
        }
        stage.append(svg('path', { d: path, stroke: colors[index], 'data-curve-index': index,
          class: 'plot-curve' + (hidden ? ' plot-curve-hidden' : '') +
            (['<', '>'].includes(relation) ? ' plot-inequality-open' : '') }));
        for (const hole of graphHoles(fn, data.window)) {
          stage.append(svg('circle', { cx: x(hole.x), cy: y(hole.y), r: 3.5, fill: 'var(--paper)',
            stroke: colors[index], 'stroke-width': 1.5, 'pointer-events': 'none', class: 'plot-hole',
            opacity: hidden ? 0.35 : 1 }));
        }
        const desired = width * (index % 2 === 0 ? 0.68 : 0.36);
        const visible = samples.filter(point => Number.isFinite(point.y) && y(point.y) > 32 && y(point.y) < height - 30 &&
          x(point.x) > 35 && x(point.x) < width - 125);
        const near = visible.reduce((best, point) => !best || Math.abs(x(point.x) - desired) < Math.abs(x(best.x) - desired) ? point : best, null);
        if (near && !hidden) {
          const curveLabel = svg('foreignObject', { x: x(near.x) + 9, y: y(near.y) - 25, width: 180, height: 55,
            class: 'plot-curve-label' });
          const label = document.createElement('div');
          label.style.color = colors[index];
          const text = relation ? source : 'f_' + (index + 1) + '(x)' + (source.length <= 14 ? ' = ' + source : '');
          label.append(spatialExpression(text, -1, -1, displayVariables));
          curveLabel.append(label);
          stage.append(curveLabel);
        }
        if (!relation && !hidden) curves.push({ index, fn, samples });
      } catch (error) {
        errors.push('f' + (index + 1) + ' · ' + error.message);
      }
    }
    for (const point of scatterPoints()) {
      if (point.x < xMin || point.x > xMax || point.y < yMin || point.y > yMax) continue;
      const marker = svg('circle', { cx: x(point.x), cy: y(point.y), r: 4, fill: '#744598', 'data-scatter-point': point.row });
      const label = svg('title', {});
      label.textContent = coordinate(point);
      marker.append(label);
      stage.append(marker);
    }
    if (!preserveStatus) status = '';
    output.textContent = errors.join(' ') || status || (outside.length
      ? outside.join(', ') + ' outside the y window. Use Zoom Fit.' : '');
    highlightCurves();
    const geomData = data.geometry;
    if (geomData?.objects?.length) {
      const gLayer = svg('g', { class: 'plot-geometry' });
      const ptMap = new Map(geomData.objects.filter(o => o.kind === 'point').map(o => [o.id, o]));
      for (const obj of geomData.objects) {
        if (obj.kind === 'segment' || obj.kind === 'line' || obj.kind === 'ray' || obj.kind === 'vector') {
          const a = ptMap.get(obj.a), b = ptMap.get(obj.b);
          if (!a || !b) continue;
          let x1 = a.x, y1 = a.y, x2 = b.x, y2 = b.y;
          const dx = b.x - a.x, dy = b.y - a.y;
          if (obj.kind === 'line' && (dx || dy)) {
            x1 = a.x - dx * 50; y1 = a.y - dy * 50;
            x2 = a.x + dx * 50; y2 = a.y + dy * 50;
          } else if (obj.kind === 'ray' && (dx || dy)) {
            x2 = a.x + dx * 50; y2 = a.y + dy * 50;
          }
          gLayer.append(svg('line', { x1: x(x1), y1: y(y1), x2: x(x2), y2: y(y2),
            stroke: '#16607a', 'stroke-width': 1.7 }));
          if (obj.kind === 'vector' && (dx || dy)) {
            const ang = Math.atan2(y(b.y) - y(a.y), x(b.x) - x(a.x));
            const px = x(b.x), py = y(b.y);
            const h1x = px - 9 * Math.cos(ang - 0.4), h1y = py - 9 * Math.sin(ang - 0.4);
            const h2x = px - 9 * Math.cos(ang + 0.4), h2y = py - 9 * Math.sin(ang + 0.4);
            gLayer.append(svg('polygon', { points: `${px},${py} ${h1x},${h1y} ${h2x},${h2y}`, fill: '#16607a' }));
          }
        } else if (obj.kind === 'circle') {
          const c = ptMap.get(obj.center), e = ptMap.get(obj.edge);
          if (!c || !e) continue;
          const rx = Math.abs(x(c.x + Math.hypot(e.x - c.x, e.y - c.y)) - x(c.x));
          const ry = Math.abs(y(c.y + Math.hypot(e.x - c.x, e.y - c.y)) - y(c.y));
          gLayer.append(svg('ellipse', { cx: x(c.x), cy: y(c.y), rx, ry, fill: 'none', stroke: '#16607a', 'stroke-width': 1.7 }));
        }
      }
      for (const obj of geomData.objects) {
        if (obj.kind !== 'point') continue;
        gLayer.append(svg('circle', { cx: x(obj.x), cy: y(obj.y), r: 4, fill: '#16607a', stroke: '#fff', 'stroke-width': 1.2 }));
        if (obj.label) {
          const lbl = svg('text', { x: x(obj.x) + 6, y: y(obj.y) - 6, class: 'plot-label' });
          lbl.textContent = `${obj.label} (${graphDisplay(obj.x, 2)}, ${graphDisplay(obj.y, 2)})`;
          gLayer.append(lbl);
        }
      }
      stage.append(gLayer);
    }
    if (conicOverlay) {
      const cLayer = svg('g', { class: 'plot-conic' });
      const addConicPt = (pt, label, color) => {
        if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return;
        cLayer.append(svg('circle', { cx: x(pt.x), cy: y(pt.y), r: 4.5, fill: color, stroke: '#fff', 'stroke-width': 1.2 }));
        const t = svg('text', { x: x(pt.x) + 6, y: y(pt.y) - 6, class: 'plot-label' });
        t.textContent = `${label} (${graphDisplay(pt.x, 2)}, ${graphDisplay(pt.y, 2)})`;
        cLayer.append(t);
      };
      addConicPt(conicOverlay.center || conicOverlay.vertex, conicOverlay.vertex ? 'V' : 'C', '#c0392b');
      (conicOverlay.foci || []).forEach((f, idx) => addConicPt(f, 'F' + (idx + 1), '#1b7a4b'));
      stage.append(cLayer);
    }
    plot.replaceChildren(stage);
    drawMarker();
    drawTable();
  }

  new ResizeObserver(() => {
    const frame = plot.getBoundingClientRect();
    if (data && frame.width && frame.height && (frame.width !== width || frame.height !== height)) drawPlot(true);
  }).observe(plot);

  function navigateFunction(direction, advance = false) {
    const target = focusedRow + direction;
    if (target >= data.expressions.length && advance && target < 8) {
      commit([...expressions.querySelectorAll('input')].map(input => input.value).concat(''));
    }
    if (target < 0 || target >= data.expressions.length) return false;
    showFunction(target);
    focus();
    return true;
  }

  function showFunction(index) {
    focusedRow = Math.min(data.expressions.length - 1, Math.max(0, index));
    expressions.querySelectorAll('form').forEach((row, i) => { row.hidden = i !== focusedRow; });
    expressions.querySelector('[data-function-nav="previous"]').disabled = focusedRow === 0;
    expressions.querySelector('[data-function-nav="next"]').disabled = focusedRow === 7;
    paintFunction(selected());
  }

  function paintFunction(input) {
    if (spellingReview && spellingReview.input.value !== spellingReview.corrected) clearSpellingReview();
    const preview = input?.nextElementSibling;
    if (!preview) return;
    preview.hidden = !input.value;
    input.parentElement.classList.toggle('graph-math-active', Boolean(input.value));
    if (input.value && !input.closest('form').hidden) paintMathEntry(preview, input, displayVariables);
  }

  function selectFunctionRange(input, start, end = start) {
    input.setSelectionRange(start, end);
    paintFunction(input);
  }

  function clearSpellingReview() {
    spellingReview = null;
    spellingBar.hidden = true;
    spellingBar.querySelector('output').textContent = '';
  }

  spellingBar.querySelector('button').addEventListener('click', () => {
    if (!spellingReview) return;
    const { input, row, value, start, end } = spellingReview;
    clearSpellingReview();
    input.value = value;
    showFunction(row);
    focus();
    selectFunctionRange(input, start, end);
  });

  function moveFunctionField(input, key, backwards = false) {
    const start = input.selectionStart, end = input.selectionEnd;
    const { owner: template } = templateContext(input.value, start, end);
    if (!template) return false;
    const fields = template.fields.toSorted((a, b) => a[0] - b[0]);
    const index = fields.findIndex(([left, right]) => start >= left && end <= right);
    if (index < 0) return false;
    const [left, right] = fields[index];
    const direction = backwards || ['ArrowLeft', 'ArrowUp'].includes(key) ? -1 : 1;
    if (key === 'ArrowLeft' && start > left || key === 'ArrowRight' && end < right) return false;
    let next = fields[index + direction];
    if (key === 'ArrowUp' || key === 'ArrowDown') {
      const slots = [...input.nextElementSibling.querySelectorAll('[data-math-slot]')];
      const y = ([a, b]) => slots.find(slot => slot.dataset.mathSlot === a + ':' + b)?.getBoundingClientRect().bottom;
      next = fields.filter(field => (y(field) - y(fields[index])) * direction > 3)
        .sort((a, b) => Math.abs(y(a) - y(fields[index])) - Math.abs(y(b) - y(fields[index])))[0];
      if (!next) return false;
    }
    if (!next) {
      const edge = direction < 0 ? template.start : template.end;
      if (start === edge && end === edge) return false;
      selectFunctionRange(input, edge);
    } else if (input.value.slice(...next) === '□') selectFunctionRange(input, ...next);
    else selectFunctionRange(input, direction < 0 ? next[1] : next[0]);
    return true;
  }

  function deleteFunctionTemplate(input, forward) {
    const next = structuralDeletion(input.value, input.selectionStart, input.selectionEnd, forward);
    if (!next) return false;
    input.value = next.input;
    selectFunctionRange(input, next.start, next.end);
    return true;
  }

  function drawExpressions() {
    expressions.replaceChildren();
    if (data.mode3d) {
      const g3 = data.graph3d ?? emptyGraph3d();
      const bar3d = document.createElement('div');
      bar3d.className = 'graph3d-controls';
      const wireBtn = document.createElement('button');
      wireBtn.type = 'button';
      wireBtn.textContent = g3.view.wireframe ? 'Shaded' : 'Wireframe';
      wireBtn.title = 'Toggle 3D surface wireframe';
      wireBtn.addEventListener('click', () => {
        update({ ...data, graph3d: { ...g3, view: { ...g3.view, wireframe: !g3.view.wireframe } } });
      });
      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.textContent = 'Reset 3D View';
      resetBtn.title = 'Reset 3D camera and bounds';
      resetBtn.addEventListener('click', () => {
        const def = emptyGraph3d();
        update({ ...data, graph3d: { ...g3, window: def.window, view: { ...def.view, wireframe: Boolean(g3.view.wireframe) } } });
      });
      bar3d.append(wireBtn, resetBtn);
      expressions.append(bar3d);
      g3.expressions.forEach((source, index) => {
        const row = document.createElement('form');
        const label = document.createElement('label');
        const name = document.createElement('span');
        const input = document.createElement('input');
        name.textContent = 'z' + (index + 1) + '(x,y) = ';
        name.style.color = colors[index];
        input.setAttribute('aria-label', 'z' + (index + 1) + '(x,y)');
        input.value = source;
        input.placeholder = index === 0 ? 'e.g. x^2 - y^2' : '';
        input.addEventListener('change', () => {
          const nextExprs = [...g3.expressions];
          nextExprs[index] = input.value;
          update({ ...data, graph3d: { ...g3, expressions: nextExprs } });
        });
        row.addEventListener('submit', e => {
          e.preventDefault();
          const nextExprs = [...g3.expressions];
          nextExprs[index] = input.value;
          update({ ...data, graph3d: { ...g3, expressions: nextExprs } });
        });
        label.append(name, input);
        row.append(label);
        expressions.append(row);
      });
      return;
    }
    const previous = document.createElement('button');
    const next = document.createElement('button');
    for (const [button, direction, label, glyph] of [[previous, -1, 'Previous function', '‹'], [next, 1, 'Next function', '›']]) {
      button.type = 'button';
      button.textContent = glyph;
      button.title = label;
      button.dataset.functionNav = direction < 0 ? 'previous' : 'next';
      button.setAttribute('aria-label', label);
      button.addEventListener('click', () => navigateFunction(direction, direction > 0));
    }
    expressions.append(previous);
    for (const [index, source] of data.expressions.entries()) {
      const row = document.createElement('form');
      const label = document.createElement('label');
      const name = document.createElement('span');
      const input = document.createElement('input');
      const field = document.createElement('span');
      const preview = document.createElement('span');
      field.className = 'graph-math-field';
      preview.className = 'graph-math-preview';
      preview.setAttribute('aria-hidden', 'true');
      name.append(spatialExpression('f_' + (index + 1) + '(x) =', -1, -1));
      name.style.color = colors[index];
      input.setAttribute('aria-label', 'f' + (index + 1) + '(x)');
      input.autocomplete = 'off';
      input.autocapitalize = 'off';
      input.spellcheck = false;
      input.maxLength = 2048;
      input.value = source;
      for (const event of ['input', 'focus', 'selectionchange', 'select', 'keyup']) {
        input.addEventListener(event, () => paintFunction(input));
      }
      preview.addEventListener('pointerdown', event => {
        if (event.button !== 0) return;
        event.preventDefault();
        const range = mathClickSelection(event, input.value);
        input.focus({ preventScroll: true });
        selectFunctionRange(input, ...range);
      });
      input.addEventListener('beforeinput', event => {
        if (!event.isComposing && event.data === '√' && event.inputType === 'insertText') {
          event.preventDefault();
          insert('sqrt(□)', 5);
          return;
        }
        if (!event.isComposing && event.data === '^' && event.inputType === 'insertText') {
          event.preventDefault();
          insertFunctionTemplate('power');
          return;
        }
        if (!event.isComposing && /^[()[\]{}]$/.test(event.data ?? '') && event.inputType === 'insertText') {
          event.preventDefault();
          insert(event.data);
        }
      });
      input.addEventListener('keydown', event => {
        if (event.key === 'Enter' && event.repeat) event.preventDefault();
        if (event.metaKey || event.ctrlKey) return;
        if (['Delete', 'Backspace'].includes(event.key) && deleteFunctionTemplate(input, event.key === 'Delete')) {
          event.preventDefault();
          return;
        }
        if ((event.key === 'Tab' || !event.shiftKey && !event.altKey && event.key.startsWith('Arrow')) &&
            moveFunctionField(input, event.key, event.shiftKey)) {
          event.preventDefault();
          return;
        }
        if (!['ArrowLeft', 'ArrowRight'].includes(event.key) || event.shiftKey) return;
        const left = event.key === 'ArrowLeft';
        const edge = input.selectionStart === input.selectionEnd && input.selectionStart === (left ? 0 : input.value.length);
        if ((edge || event.altKey) && navigateFunction(left ? -1 : 1, event.altKey)) event.preventDefault();
      });
      field.append(input, preview);
      label.append(name, field);
      row.append(label);
      row.addEventListener('submit', event => {
        event.preventDefault();
        confirmFunction();
      });
      expressions.append(row);
    }
    const add = document.createElement('button');
    add.type = 'button';
    add.textContent = '+ Slider';
    add.addEventListener('click', () => {
      const names = (data.sliders ?? []).map(slider => slider.name);
      if (names.length >= 8) { setStatus('This page already has eight sliders.'); return; }
      const form = sliderDialog.querySelector('form');
      form.reset();
      form.elements.variable.value = [...'abcdefgh'].find(name => !names.includes(name)) ?? 'p';
      form.elements.variable.setCustomValidity('');
      sliderDialog.showModal();
      form.elements.variable.select();
    });
    expressions.append(next, add);
    showFunction(focusedRow);
  }

  function drawSliders() {
    sliders.replaceChildren();
    sliders.hidden = !(data.sliders?.length);
    for (const slider of data.sliders ?? []) {
      const row = document.createElement('div');
      const label = document.createElement('button');
      const range = document.createElement('input');
      const value = document.createElement('input');
      label.type = 'button';
      label.textContent = slider.name;
      label.dataset.sliderName = slider.name;
      label.setAttribute('aria-label', 'Select slider ' + slider.name);
      label.setAttribute('aria-pressed', String(selection?.type === 'slider' && selection.name === slider.name));
      label.addEventListener('click', () => {
        label.focus({ preventScroll: true });
        selectObject({ type: 'slider', name: slider.name });
      });
      range.type = 'range';
      for (const [key, value] of Object.entries({ min: slider.minimum, max: slider.maximum, step: slider.step, value: slider.value })) range[key] = value;
      range.setAttribute('aria-label', 'Slider ' + slider.name);
      range.addEventListener('pointerdown', () => selectObject({ type: 'slider', name: slider.name }));
      value.type = 'number';
      value.min = slider.minimum;
      value.max = slider.maximum;
      value.step = 'any';
      value.required = true;
      value.value = slider.value;
      value.setAttribute('aria-label', 'Value for slider ' + slider.name);
      const update = next => {
        if (next !== data.sliders.find(item => item.name === slider.name)?.value) {
          onChange({ ...data, sliders: data.sliders.map(item => item.name === slider.name ? { ...item, value: next } : item) });
        }
      };
      range.addEventListener('input', () => {
        value.value = range.value;
        update(range.valueAsNumber);
      });
      function commitValue() {
        if (!value.validity.valid) return false;
        const next = value.valueAsNumber;
        range.value = next;
        update(next);
        return true;
      }
      value.addEventListener('change', () => {
        if (!commitValue()) value.value = data.sliders.find(item => item.name === slider.name).value;
      });
      value.addEventListener('keydown', event => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        if (!commitValue()) value.reportValidity();
      });
      row.append(label, range, value);
      sliders.append(row);
    }
  }

  const sliderForm = sliderDialog.querySelector('form');
  sliderForm.elements.variable.addEventListener('input', event => event.target.setCustomValidity(''));
  sliderForm.querySelectorAll('input').forEach(input => input.addEventListener('input', () => sliderForm.elements.variable.setCustomValidity('')));
  sliderForm.addEventListener('submit', event => {
    if (event.submitter?.value === 'cancel') return;
    event.preventDefault();
    const names = data.sliders ?? [];
    const { variable, minimum, maximum, step } = Object.fromEntries(new FormData(sliderForm));
    const slider = { name: variable.trim().toLowerCase(), minimum: Number(minimum), maximum: Number(maximum), step: Number(step),
      value: Math.max(Number(minimum), Math.min(0, Number(maximum))) };
    if (!validSlider(slider) || names.some(item => item.name === slider.name)) {
      sliderForm.elements.variable.setCustomValidity('Use a distinct variable and a positive step between valid bounds.');
      sliderForm.reportValidity();
      return;
    }
    sliderDialog.close();
    onChange({ ...data, sliders: [...names, slider] });
    const label = [...sliders.querySelectorAll('button')].find(button => button.dataset.sliderName === slider.name);
    label?.focus();
    selectObject({ type: 'slider', name: slider.name });
  });

  function updateSliderChoices() {
    const count = sliderOptions.querySelectorAll(':checked').length;
    createForm.querySelector('[value=apply]').disabled = !count || count + (data.sliders?.length ?? 0) > 8;
  }
  createForm.addEventListener('change', updateSliderChoices);
  createForm.addEventListener('submit', event => {
    if (event.submitter?.value === 'cancel') return;
    event.preventDefault();
    const names = new FormData(createForm).getAll('variable');
    const additions = names.map(name => ({ name, minimum: -5, maximum: 5, step: 0.1, value: 1 }));
    createSliders.close('apply');
    finishFunction([...(data.sliders ?? []), ...additions]);
  });
  createSliders.addEventListener('close', () => {
    if (createSliders.returnValue !== 'apply') focus();
  });

  function focus() { (expressions.hidden ? plot : selected())?.focus({ preventScroll: true }); }
  function insert(text, offset = text.length) {
    const input = selected();
    const start = input.selectionStart, end = input.selectionEnd;
    const edit = editMathText(input.value, start, end, text, offset);
    if (edit.skip) selectFunctionRange(input, start + 1);
    else {
      const left = edit.start ?? start;
      if (input.value.length - (end - left) + edit.text.length > input.maxLength) return;
      input.setRangeText(edit.text, left, end, 'end');
      const cursor = left + edit.offset;
      selectFunctionRange(input, cursor, input.value[cursor] === '□' ? cursor + 1 : cursor);
    }
    focus();
  }

  function insertFunctionTemplate(kind) {
    const input = selected();
    const next = contextualTemplate(input.value, input.selectionStart, input.selectionEnd, kind === 'fraction' ? 'fraction' : 'power');
    if (next.input.length > input.maxLength) return;
    input.value = next.input;
    selectFunctionRange(input, next.start, next.end);
    focus();
  }

  const definitions = () => [...expressions.querySelectorAll('input')].map(input => input.value);
  function commit(values = definitions(), sliders = data.sliders) {
    const normalized = values.map(graphDefinition);
    if (spellingReview && values[spellingReview.row] === spellingReview.corrected) {
      normalized[spellingReview.row] = data.expressions[spellingReview.row];
    }
    if (sliders !== data.sliders || normalized.some((value, i) => value !== data.expressions[i]) ||
        normalized.length !== data.expressions.length) {
      const hiddenCurves = data.hiddenCurves?.filter(index => normalized[index]);
      onChange({ ...data, expressions: normalized, ...(hiddenCurves ? { hiddenCurves } : {}),
        ...(sliders ? { sliders } : {}) });
    } else drawPlot();
  }

  function finishFunction(sliders) {
    const advance = selected().value.trim() && data.expressions[focusedRow + 1] === '';
    commit(undefined, sliders);
    if (advance) navigateFunction(1);
    else focus();
  }

  function confirmFunction() {
    const input = selected();
    const draft = definitions().map(graphDefinition);
    const corrected = correctCommandSpelling(input.value, expressionScope(draft), { definitions: false });
    if (corrected) {
      if (spellingReview && spellingReview.input !== input) spellingReview.input.value = spellingReview.value;
      spellingReview = { input, row: focusedRow, corrected, value: input.value, start: input.selectionStart, end: input.selectionEnd };
      input.value = corrected;
      selectFunctionRange(input, corrected.length);
      spellingBar.hidden = false;
      spellingBar.querySelector('output').textContent = spellingReviewMessage;
      focus();
      return;
    }
    const blank = input.value.replace(/∫\[□,□\]/g, '∫     ').indexOf('□');
    if (blank >= 0) {
      setStatus('Fill each template field before plotting.');
      selectFunctionRange(input, blank, blank + 1);
      return;
    }
    if (spellingReview?.input === input) clearSpellingReview();
    let names = [];
    if (draft[focusedRow]) {
      try { names = graphParameters(draft[focusedRow], expressionScope(draft), settings); }
      catch { /* The graph reports invalid expressions through its normal error display. */ }
    }
    if (!names.length) { finishFunction(); return; }
    const available = 8 - (data.sliders?.length ?? 0);
    if (!available) { setStatus('This page already has eight sliders.'); return; }
    sliderOptions.replaceChildren(...names.map((name, index) => {
      const choice = document.createElement('label');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.name = 'variable';
      checkbox.value = name;
      checkbox.checked = index < available;
      choice.append(checkbox, name);
      return choice;
    }));
    updateSliderChoices();
    createSliders.returnValue = '';
    createSliders.showModal();
    sliderOptions.querySelector('input').focus();
  }

  function render(graph, currentVariables, currentSettings, pageId) {
    host.hidden = !graph;
    if (!graph) { active = null; clearSpellingReview(); return; }
    if (data === graph && variables === currentVariables && settings === currentSettings && active === pageId) return;
    const switched = active !== pageId;
    if (switched) {
      drag = null;
      cancelAnimationFrame(panFrame);
      cancelAnimationFrame(hoverFrame);
      plot.classList.remove('panning', 'moving-label');
      focusedRow = 0;
      closeTool();
      showTable = false;
      selection = null;
      results = resultsByPage.get(graph) ?? [];
    }
    const scatterChanged = switched || data?.scatter !== graph.scatter || variables !== currentVariables;
    const rebuild = switched || data?.expressions.length !== graph.expressions.length;
    const changed = data?.expressions !== graph.expressions;
    if (switched || spellingReview && data.expressions[spellingReview.row] !== graph.expressions[spellingReview.row]) clearSpellingReview();
    const structure = data?.sliders?.map(item => item.name).join(',') !== graph.sliders?.map(item => item.name).join(',');
    const precisionChanged = settings?.graphDecimals !== currentSettings.graphDecimals;
    const sameMathSettings = settings && [...new Set([...Object.keys(settings), ...Object.keys(currentSettings)])]
      .every(key => key === 'graphDecimals' || settings[key] === currentSettings[key]);
    const preserve = !switched && !changed && data?.sliders === graph.sliders &&
      variables === currentVariables && sameMathSettings;
    if (!switched && !preserve) {
      results.splice(0, results.length, ...results.filter(item => item.functions.every(i => data.expressions[i] === graph.expressions[i]) &&
        data.sliders === graph.sliders && variables === currentVariables && settings === currentSettings));
      if (selection?.type === 'result' && !results.some(item => item.id === selection.id)) selection = null;
      traceMarker = null;
    }
    resultsByPage.set(graph, results);
    data = graph;
    expressions.hidden = Boolean(graph.entryHidden);
    active = pageId;
    variables = currentVariables;
    if (!preserve) {
      displayVariables = { ...variables, ...Object.fromEntries((graph.sliders ?? []).map(slider => [slider.name, true])) };
      delete displayVariables.x;
    }
    settings = currentSettings;
    if (precisionChanged && preserve) {
      setStatus(selection?.type === 'result' ? describe(results.find(item => item.id === selection.id)) : '');
    }
    if (scatterChanged) drawScatterControls();
    if (rebuild) drawExpressions();
    else if (changed) expressions.querySelectorAll('input').forEach((input, i) => { input.value = data.expressions[i]; });
    if (spellingReview && (rebuild || changed)) {
      spellingReview.input = expressions.querySelectorAll('input')[spellingReview.row];
      spellingReview.input.value = spellingReview.corrected;
    }
    if (!preserve) paintFunction(selected());
    if (switched || structure || precisionChanged) drawSliders();
    if (!preserve) compileCurves();
    drawPlot(preserve);
    if (!preserve && toolMode && !['window', 'box', 'visibility'].includes(toolMode)) {
      const traceX = toolMode === 'trace' ? tool.querySelector('input[name=x]')?.value : undefined;
      openTool(toolMode, traceX);
    }
  }

  const field = (form, name, value, type = 'number') => {
    const label = document.createElement('label');
    label.textContent = name;
    let control;
    if (type === 'number') {
      control = document.createElement('input');
      control.type = 'text';
      control.inputMode = 'decimal';
      control.autocomplete = 'off';
      control.required = true;
      control.value = graphInput(value);
    } else {
      control = document.createElement('select');
      for (const curve of curves) control.add(new Option('f' + (curve.index + 1), curve.index));
      control.value = value;
    }
    control.name = name;
    control.setAttribute('aria-label', name);
    label.append(control);
    form.append(label);
    return control;
  };
  function closeTool() {
    const wasVisibility = toolMode === 'visibility';
    toolMode = '';
    bound = hover = snap = traceMarker = boxCorner = boxEnd = null;
    curveStep = 0;
    analysisCurves = [];
    highlightCurves();
    tool.replaceChildren();
    tool.hidden = true;
    setPrompt('');
    if (wasVisibility) drawPlot(true);
  }

  function highlightCurves() {
    for (const curve of plot.querySelectorAll('[data-curve-index]')) {
      const index = Number(curve.dataset.curveIndex);
      curve.classList.toggle('selected-object', selection?.type === 'curve' && index === selection.index);
      curve.classList.toggle('analysis-selected', analysisCurves.includes(index));
    }
  }

  function showAnalysisCurves(form) {
    const first = form.elements.namedItem('Function');
    const second = form.elements.namedItem('Second function');
    analysisCurves = !first || curveStep === 1 ? [] : [Number(first.value)];
    if (second && curveStep === 0) analysisCurves.push(Number(second.value));
    highlightCurves();
  }

  function selectObject(object) {
    selection = object;
    highlightCurves();
    for (const slider of sliders.querySelectorAll('[data-slider-name]')) {
      slider.setAttribute('aria-pressed', String(object?.type === 'slider' && slider.dataset.sliderName === object.name));
    }
    if (object?.type === 'curve') {
      showFunction(object.index);
      setStatus('f' + (object.index + 1) + '(x) = ' + data.expressions[object.index]);
    } else if (object?.type === 'result') {
      setStatus(describe(results.find(item => item.id === object.id)));
    } else if (object?.type === 'slider') {
      setStatus('Slider ' + object.name);
    }
    const geomData = data.geometry;
    if (geomData?.objects?.length) {
      const gLayer = svg('g', { class: 'plot-geometry' });
      const ptMap = new Map(geomData.objects.filter(o => o.kind === 'point').map(o => [o.id, o]));
      for (const obj of geomData.objects) {
        if (obj.kind === 'segment' || obj.kind === 'line' || obj.kind === 'ray' || obj.kind === 'vector') {
          const a = ptMap.get(obj.a), b = ptMap.get(obj.b);
          if (!a || !b) continue;
          let x1 = a.x, y1 = a.y, x2 = b.x, y2 = b.y;
          const dx = b.x - a.x, dy = b.y - a.y;
          if (obj.kind === 'line' && (dx || dy)) {
            x1 = a.x - dx * 50; y1 = a.y - dy * 50;
            x2 = a.x + dx * 50; y2 = a.y + dy * 50;
          } else if (obj.kind === 'ray' && (dx || dy)) {
            x2 = a.x + dx * 50; y2 = a.y + dy * 50;
          }
          gLayer.append(svg('line', { x1: x(x1), y1: y(y1), x2: x(x2), y2: y(y2),
            stroke: '#16607a', 'stroke-width': 1.7 }));
          if (obj.kind === 'vector' && (dx || dy)) {
            const ang = Math.atan2(y(b.y) - y(a.y), x(b.x) - x(a.x));
            const px = x(b.x), py = y(b.y);
            const h1x = px - 9 * Math.cos(ang - 0.4), h1y = py - 9 * Math.sin(ang - 0.4);
            const h2x = px - 9 * Math.cos(ang + 0.4), h2y = py - 9 * Math.sin(ang + 0.4);
            gLayer.append(svg('polygon', { points: `${px},${py} ${h1x},${h1y} ${h2x},${h2y}`, fill: '#16607a' }));
          }
        } else if (obj.kind === 'circle') {
          const c = ptMap.get(obj.center), e = ptMap.get(obj.edge);
          if (!c || !e) continue;
          const rx = Math.abs(x(c.x + Math.hypot(e.x - c.x, e.y - c.y)) - x(c.x));
          const ry = Math.abs(y(c.y + Math.hypot(e.x - c.x, e.y - c.y)) - y(c.y));
          gLayer.append(svg('ellipse', { cx: x(c.x), cy: y(c.y), rx, ry, fill: 'none', stroke: '#16607a', 'stroke-width': 1.7 }));
        }
      }
      for (const obj of geomData.objects) {
        if (obj.kind !== 'point') continue;
        gLayer.append(svg('circle', { cx: x(obj.x), cy: y(obj.y), r: 4, fill: '#16607a', stroke: '#fff', 'stroke-width': 1.2 }));
        if (obj.label) {
          const lbl = svg('text', { x: x(obj.x) + 6, y: y(obj.y) - 6, class: 'plot-label' });
          lbl.textContent = `${obj.label} (${graphDisplay(obj.x, 2)}, ${graphDisplay(obj.y, 2)})`;
          gLayer.append(lbl);
        }
      }
      plot.append(gLayer);
    }
    if (conicOverlay) {
      const cLayer = svg('g', { class: 'plot-conic' });
      const addConicPt = (pt, label, color) => {
        if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return;
        cLayer.append(svg('circle', { cx: x(pt.x), cy: y(pt.y), r: 4.5, fill: color, stroke: '#fff', 'stroke-width': 1.2 }));
        const t = svg('text', { x: x(pt.x) + 6, y: y(pt.y) - 6, class: 'plot-label' });
        t.textContent = `${label} (${graphDisplay(pt.x, 2)}, ${graphDisplay(pt.y, 2)})`;
        cLayer.append(t);
      };
      addConicPt(conicOverlay.center || conicOverlay.vertex, conicOverlay.vertex ? 'V' : 'C', '#c0392b');
      (conicOverlay.foci || []).forEach((f, idx) => addConicPt(f, 'F' + (idx + 1), '#1b7a4b'));
      plot.append(cLayer);
    }
    drawMarker();
  }

  function deleteSelection() {
    if (!selection) return false;
    const selected = selection;
    selection = null;
    if (selected.type === 'result') {
      const i = results.findIndex(item => item.id === selected.id);
      if (i >= 0) results.splice(i, 1);
    } else if (selected.type === 'curve') {
      commit(data.expressions.map((value, i) => i === selected.index ? '' : value));
    } else {
      onChange({ ...data, sliders: data.sliders.filter(slider => slider.name !== selected.name) });
    }
    setStatus('');
    selectObject(null);
    plot.focus({ preventScroll: true });
    return true;
  }

  function boundPrompt() {
    setPrompt(curveStep === 1 ? 'Select a function' : curveStep === 2 ? 'Select the second function'
      : toolMode === 'tangent' ? 'Point of tangency?' : bound === null ? 'Lower bound?' : 'Upper bound?');
  }

  function addGraphGeomPoint(px, py) {
    const geom = data.geometry ? structuredClone(data.geometry) : { objects: [], axes: true, grid: true, measurements: [] };
    const used = new Set(geom.objects.filter(o => o.kind === 'point').map(o => o.label));
    let label = 'A';
    for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') { if (!used.has(ch)) { label = ch; break; } }
    const id = 'gp' + (geom.objects.length + 1);
    const pt = { id, kind: 'point', x: Math.round(px * 1000) / 1000, y: Math.round(py * 1000) / 1000, label };
    geom.objects.push(pt);
    onChange({ ...data, geometry: geom });
    return pt;
  }

  function findNearGraphGeomPoint(point, geom) {
    const { x: sx, y: sy } = scale();
    let best = null, bestD = 14;
    for (const obj of geom.objects) {
      if (obj.kind !== 'point') continue;
      const d = Math.hypot(sx(obj.x) - sx(point.x), sy(obj.y) - sy(point.y));
      if (d < bestD) { bestD = d; best = obj; }
    }
    return best;
  }

  function openTool(mode, traceX) {
    closeTool();
    const geomData = data.geometry;
    if (geomData?.objects?.length) {
      const gLayer = svg('g', { class: 'plot-geometry' });
      const ptMap = new Map(geomData.objects.filter(o => o.kind === 'point').map(o => [o.id, o]));
      for (const obj of geomData.objects) {
        if (obj.kind === 'segment' || obj.kind === 'line' || obj.kind === 'ray' || obj.kind === 'vector') {
          const a = ptMap.get(obj.a), b = ptMap.get(obj.b);
          if (!a || !b) continue;
          let x1 = a.x, y1 = a.y, x2 = b.x, y2 = b.y;
          const dx = b.x - a.x, dy = b.y - a.y;
          if (obj.kind === 'line' && (dx || dy)) {
            x1 = a.x - dx * 50; y1 = a.y - dy * 50;
            x2 = a.x + dx * 50; y2 = a.y + dy * 50;
          } else if (obj.kind === 'ray' && (dx || dy)) {
            x2 = a.x + dx * 50; y2 = a.y + dy * 50;
          }
          gLayer.append(svg('line', { x1: x(x1), y1: y(y1), x2: x(x2), y2: y(y2),
            stroke: '#16607a', 'stroke-width': 1.7 }));
          if (obj.kind === 'vector' && (dx || dy)) {
            const ang = Math.atan2(y(b.y) - y(a.y), x(b.x) - x(a.x));
            const px = x(b.x), py = y(b.y);
            const h1x = px - 9 * Math.cos(ang - 0.4), h1y = py - 9 * Math.sin(ang - 0.4);
            const h2x = px - 9 * Math.cos(ang + 0.4), h2y = py - 9 * Math.sin(ang + 0.4);
            gLayer.append(svg('polygon', { points: `${px},${py} ${h1x},${h1y} ${h2x},${h2y}`, fill: '#16607a' }));
          }
        } else if (obj.kind === 'circle') {
          const c = ptMap.get(obj.center), e = ptMap.get(obj.edge);
          if (!c || !e) continue;
          const rx = Math.abs(x(c.x + Math.hypot(e.x - c.x, e.y - c.y)) - x(c.x));
          const ry = Math.abs(y(c.y + Math.hypot(e.x - c.x, e.y - c.y)) - y(c.y));
          gLayer.append(svg('ellipse', { cx: x(c.x), cy: y(c.y), rx, ry, fill: 'none', stroke: '#16607a', 'stroke-width': 1.7 }));
        }
      }
      for (const obj of geomData.objects) {
        if (obj.kind !== 'point') continue;
        gLayer.append(svg('circle', { cx: x(obj.x), cy: y(obj.y), r: 4, fill: '#16607a', stroke: '#fff', 'stroke-width': 1.2 }));
        if (obj.label) {
          const lbl = svg('text', { x: x(obj.x) + 6, y: y(obj.y) - 6, class: 'plot-label' });
          lbl.textContent = `${obj.label} (${graphDisplay(obj.x, 2)}, ${graphDisplay(obj.y, 2)})`;
          gLayer.append(lbl);
        }
      }
      plot.append(gLayer);
    }
    if (conicOverlay) {
      const cLayer = svg('g', { class: 'plot-conic' });
      const addConicPt = (pt, label, color) => {
        if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return;
        cLayer.append(svg('circle', { cx: x(pt.x), cy: y(pt.y), r: 4.5, fill: color, stroke: '#fff', 'stroke-width': 1.2 }));
        const t = svg('text', { x: x(pt.x) + 6, y: y(pt.y) - 6, class: 'plot-label' });
        t.textContent = `${label} (${graphDisplay(pt.x, 2)}, ${graphDisplay(pt.y, 2)})`;
        cLayer.append(t);
      };
      addConicPt(conicOverlay.center || conicOverlay.vertex, conicOverlay.vertex ? 'V' : 'C', '#c0392b');
      (conicOverlay.foci || []).forEach((f, idx) => addConicPt(f, 'F' + (idx + 1), '#1b7a4b'));
      plot.append(cLayer);
    }
    drawMarker();
    if (!mode) { plot.focus({ preventScroll: true }); return; }
    if (mode === 'visibility') {
      toolMode = mode;
      setPrompt('Select a graph to hide or show. Press Esc to finish.');
      drawPlot(true);
      plot.focus({ preventScroll: true });
      return;
    }
    if (mode === 'box') {
      toolMode = mode;
      setPrompt('First corner?');
      plot.focus({ preventScroll: true });
      return;
    }
    if (mode === 'conics') {
      const target = compiled.find(c => c.index === (selection?.type === 'curve' ? selection.index : focusedRow))
        ?? compiled.find(c => c.kind === 'relation' || c.kind === 'function');
      if (!target) { setStatus('Graph a conic equation or quadratic first.'); return; }
      try {
        conicOverlay = analyzeConic(target.source, expressionScope(data.expressions), settings);
        setPrompt(conicOverlay.summary);
        setStatus(conicOverlay.summary);
        drawPlot(true);
      } catch (error) {
        conicOverlay = null;
        setStatus(error?.message || 'Unable to analyze conic.');
      }
      return;
    }
    if (mode.startsWith('geom-')) {
      geomPending = [];
      if (mode === 'geom-point-coords') {
        toolMode = mode;
        tool.hidden = false;
        const form = document.createElement('form');
        const title = document.createElement('strong');
        title.textContent = 'Point by Coordinates';
        form.append(title);
        field(form, 'x', 0);
        field(form, 'y', 0);
        const submit = document.createElement('button');
        submit.textContent = 'Place';
        form.append(submit);
        const cancel = document.createElement('button');
        cancel.type = 'button'; cancel.textContent = 'Cancel';
        cancel.onclick = () => openTool('');
        form.append(cancel);
        form.onsubmit = event => {
          event.preventDefault();
          const px = Number(form.elements.namedItem('x').value);
          const py = Number(form.elements.namedItem('y').value);
          if (!Number.isFinite(px) || !Number.isFinite(py)) return;
          addGraphGeomPoint(px, py);
          openTool('');
        };
        tool.replaceChildren(form);
        form.querySelector('input')?.focus();
        return;
      }
      toolMode = mode;
      const prompts = {
        'geom-point': 'Click anywhere on the graph to place a point. Press Esc to finish.',
        'geom-point-on': 'Click near a curve to place a point on it. Press Esc to finish.',
        'geom-intersect': 'Click near an intersection of two curves. Press Esc to finish.',
        'geom-line': 'Click two points to construct a line.',
        'geom-segment': 'Click two points to construct a segment.',
        'geom-ray': 'Click start point, then direction point for ray.',
        'geom-vector': 'Click start point, then end point for vector.',
        'geom-circle': 'Click center point, then a point on the circle.',
      };
      setPrompt(prompts[mode] || 'Click on the graph.');
      plot.focus({ preventScroll: true });
      return;
    }
    const needsSecond = ['intersection', 'area'].includes(mode);
    if (mode !== 'window' && curves.length < (needsSecond ? 2 : 1)) {
      setStatus(needsSecond ? 'Graph two functions first.' : 'Enter a function and press Enter first.');
      focus();
      return;
    }
    toolMode = mode;
    tool.hidden = false;
    const singlePoint = ['trace', 'slope', 'tangent'].includes(mode);
    const form = document.createElement('form');
    const title = document.createElement('strong');
    title.textContent = actions[mode] ?? (mode === 'window' ? 'Window settings' : 'Graph trace');
    form.append(title);
    if (mode === 'window') {
      for (const name of Object.keys(graphWindow)) field(form, name, data.window[name]);
    } else {
      const chosen = selection?.type === 'curve' ? selection.index : focusedRow;
      const firstIndex = (curves.find(curve => curve.index === chosen) ?? curves[0]).index;
      const autoPair = needsSecond && curves.length === 2;
      if (autoPair) {
        for (const [name, index] of [['Function', firstIndex], ['Second function', curves.find(curve => curve.index !== firstIndex).index]]) {
          const input = document.createElement('input');
          input.type = 'hidden';
          input.name = name;
          input.value = index;
          form.append(input);
        }
      } else {
        const first = field(form, 'Function', firstIndex, 'select');
        if (needsSecond) {
          const second = field(form, 'Second function', curves.find(curve => curve.index !== firstIndex).index, 'select');
          second.addEventListener('change', () => { curveStep = 0; showAnalysisCurves(form); boundPrompt(); });
        }
        first.addEventListener('change', () => {
          curveStep = needsSecond ? 2 : 0;
          showAnalysisCurves(form);
          if (boundedMode() || mode === 'tangent') boundPrompt();
        });
      }
      if (singlePoint) {
        field(form, 'x', (data.window.xMin + data.window.xMax) / 2);
        if (mode === 'tangent') curveStep = selection?.type === 'curve' ? 0 : 1;
      }
      else {
        field(form, 'Lower bound', data.window.xMin);
        field(form, 'Upper bound', data.window.xMax);
        curveStep = autoPair ? 0 : needsSecond || curves.length > 1 && selection?.type !== 'curve' ? 1 : 0;
      }
    }
    const submit = document.createElement('button');
    submit.textContent = mode === 'window' ? 'Apply' : mode === 'trace' ? 'Trace' : 'Find';
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'Close';
    close.addEventListener('click', () => openTool(''));
    form.append(submit, close);
    form.addEventListener('submit', event => {
      event.preventDefault();
      bound = hover = snap = null;
      setPrompt('');
      try {
        const values = Object.fromEntries([...new FormData(form)].map(([name, value]) => [
          name, ['Function', 'Second function'].includes(name) ? Number(value) : graphNumber(value, variables, settings),
        ]));
        if (mode === 'window') {
          if (!validWindow(values)) throw new RangeError('Enter increasing x and y bounds.');
          closeTool();
          onChange({ ...data, window: values, userWindow: values });
          focus();
          return;
        }
        const fn = curves.find(curve => curve.index === values.Function)?.fn;
        const other = curves.find(curve => curve.index === values['Second function'])?.fn;
        if (needsSecond && fn === other) throw new TypeError('Select two different functions.');
        if (mode === 'trace') {
          traceMarker = { x: values.x, y: evaluateGraph(fn, values.x) };
          setStatus(title.textContent + ' · ' + coordinate(traceMarker));
          const geomData = data.geometry;
    if (geomData?.objects?.length) {
      const gLayer = svg('g', { class: 'plot-geometry' });
      const ptMap = new Map(geomData.objects.filter(o => o.kind === 'point').map(o => [o.id, o]));
      for (const obj of geomData.objects) {
        if (obj.kind === 'segment' || obj.kind === 'line' || obj.kind === 'ray' || obj.kind === 'vector') {
          const a = ptMap.get(obj.a), b = ptMap.get(obj.b);
          if (!a || !b) continue;
          let x1 = a.x, y1 = a.y, x2 = b.x, y2 = b.y;
          const dx = b.x - a.x, dy = b.y - a.y;
          if (obj.kind === 'line' && (dx || dy)) {
            x1 = a.x - dx * 50; y1 = a.y - dy * 50;
            x2 = a.x + dx * 50; y2 = a.y + dy * 50;
          } else if (obj.kind === 'ray' && (dx || dy)) {
            x2 = a.x + dx * 50; y2 = a.y + dy * 50;
          }
          gLayer.append(svg('line', { x1: x(x1), y1: y(y1), x2: x(x2), y2: y(y2),
            stroke: '#16607a', 'stroke-width': 1.7 }));
          if (obj.kind === 'vector' && (dx || dy)) {
            const ang = Math.atan2(y(b.y) - y(a.y), x(b.x) - x(a.x));
            const px = x(b.x), py = y(b.y);
            const h1x = px - 9 * Math.cos(ang - 0.4), h1y = py - 9 * Math.sin(ang - 0.4);
            const h2x = px - 9 * Math.cos(ang + 0.4), h2y = py - 9 * Math.sin(ang + 0.4);
            gLayer.append(svg('polygon', { points: `${px},${py} ${h1x},${h1y} ${h2x},${h2y}`, fill: '#16607a' }));
          }
        } else if (obj.kind === 'circle') {
          const c = ptMap.get(obj.center), e = ptMap.get(obj.edge);
          if (!c || !e) continue;
          const rx = Math.abs(x(c.x + Math.hypot(e.x - c.x, e.y - c.y)) - x(c.x));
          const ry = Math.abs(y(c.y + Math.hypot(e.x - c.x, e.y - c.y)) - y(c.y));
          gLayer.append(svg('ellipse', { cx: x(c.x), cy: y(c.y), rx, ry, fill: 'none', stroke: '#16607a', 'stroke-width': 1.7 }));
        }
      }
      for (const obj of geomData.objects) {
        if (obj.kind !== 'point') continue;
        gLayer.append(svg('circle', { cx: x(obj.x), cy: y(obj.y), r: 4, fill: '#16607a', stroke: '#fff', 'stroke-width': 1.2 }));
        if (obj.label) {
          const lbl = svg('text', { x: x(obj.x) + 6, y: y(obj.y) - 6, class: 'plot-label' });
          lbl.textContent = `${obj.label} (${graphDisplay(obj.x, 2)}, ${graphDisplay(obj.y, 2)})`;
          gLayer.append(lbl);
        }
      }
      plot.append(gLayer);
    }
    if (conicOverlay) {
      const cLayer = svg('g', { class: 'plot-conic' });
      const addConicPt = (pt, label, color) => {
        if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return;
        cLayer.append(svg('circle', { cx: x(pt.x), cy: y(pt.y), r: 4.5, fill: color, stroke: '#fff', 'stroke-width': 1.2 }));
        const t = svg('text', { x: x(pt.x) + 6, y: y(pt.y) - 6, class: 'plot-label' });
        t.textContent = `${label} (${graphDisplay(pt.x, 2)}, ${graphDisplay(pt.y, 2)})`;
        cLayer.append(t);
      };
      addConicPt(conicOverlay.center || conicOverlay.vertex, conicOverlay.vertex ? 'V' : 'C', '#c0392b');
      (conicOverlay.foci || []).forEach((f, idx) => addConicPt(f, 'F' + (idx + 1), '#1b7a4b'));
      plot.append(cLayer);
    }
    drawMarker();
          return;
        }
        const lower = values['Lower bound'], upper = values['Upper bound'];
        const item = { id: ++resultId, title: title.textContent, functions: [values.Function, ...(needsSecond ? [values['Second function']] : [])] };
        if (['slope', 'tangent', 'integral', 'area'].includes(mode)) {
          const value = graphMeasurement(mode === 'tangent' ? 'slope' : mode, fn, other, values.x ?? lower, upper);
          if (singlePoint) item.marker = { x: values.x, y: evaluateGraph(fn, values.x) };
          else {
            const points = sampleGraph(fn, lower, upper, 220)
              .map(point => ({ ...point, other: needsSecond ? evaluateGraph(other, point.x) : 0 }));
            item.shading = { points };
            const middle = (lower + upper) / 2;
            const available = points.filter(point => Number.isFinite(point.y) && Number.isFinite(point.other));
            const center = available.reduce((best, point) => !best || Math.abs(point.x - middle) < Math.abs(best.x - middle) ? point : best, null);
            if (center) item.labelAnchor = { x: center.x, y: (center.y + center.other) / 2 };
          }
          item.value = value;
          if (mode === 'tangent') item.tangent = true;
        } else {
          item.marker = analyzeGraph(mode, fn, other, lower, upper);
        }
        results.push(item);
        closeTool();
        selectObject({ type: 'result', id: item.id });
        plot.focus({ preventScroll: true });
      } catch (error) {
        setStatus(error.message);
        if (boundedMode() || mode === 'tangent') boundPrompt();
        const geomData = data.geometry;
    if (geomData?.objects?.length) {
      const gLayer = svg('g', { class: 'plot-geometry' });
      const ptMap = new Map(geomData.objects.filter(o => o.kind === 'point').map(o => [o.id, o]));
      for (const obj of geomData.objects) {
        if (obj.kind === 'segment' || obj.kind === 'line' || obj.kind === 'ray' || obj.kind === 'vector') {
          const a = ptMap.get(obj.a), b = ptMap.get(obj.b);
          if (!a || !b) continue;
          let x1 = a.x, y1 = a.y, x2 = b.x, y2 = b.y;
          const dx = b.x - a.x, dy = b.y - a.y;
          if (obj.kind === 'line' && (dx || dy)) {
            x1 = a.x - dx * 50; y1 = a.y - dy * 50;
            x2 = a.x + dx * 50; y2 = a.y + dy * 50;
          } else if (obj.kind === 'ray' && (dx || dy)) {
            x2 = a.x + dx * 50; y2 = a.y + dy * 50;
          }
          gLayer.append(svg('line', { x1: x(x1), y1: y(y1), x2: x(x2), y2: y(y2),
            stroke: '#16607a', 'stroke-width': 1.7 }));
          if (obj.kind === 'vector' && (dx || dy)) {
            const ang = Math.atan2(y(b.y) - y(a.y), x(b.x) - x(a.x));
            const px = x(b.x), py = y(b.y);
            const h1x = px - 9 * Math.cos(ang - 0.4), h1y = py - 9 * Math.sin(ang - 0.4);
            const h2x = px - 9 * Math.cos(ang + 0.4), h2y = py - 9 * Math.sin(ang + 0.4);
            gLayer.append(svg('polygon', { points: `${px},${py} ${h1x},${h1y} ${h2x},${h2y}`, fill: '#16607a' }));
          }
        } else if (obj.kind === 'circle') {
          const c = ptMap.get(obj.center), e = ptMap.get(obj.edge);
          if (!c || !e) continue;
          const rx = Math.abs(x(c.x + Math.hypot(e.x - c.x, e.y - c.y)) - x(c.x));
          const ry = Math.abs(y(c.y + Math.hypot(e.x - c.x, e.y - c.y)) - y(c.y));
          gLayer.append(svg('ellipse', { cx: x(c.x), cy: y(c.y), rx, ry, fill: 'none', stroke: '#16607a', 'stroke-width': 1.7 }));
        }
      }
      for (const obj of geomData.objects) {
        if (obj.kind !== 'point') continue;
        gLayer.append(svg('circle', { cx: x(obj.x), cy: y(obj.y), r: 4, fill: '#16607a', stroke: '#fff', 'stroke-width': 1.2 }));
        if (obj.label) {
          const lbl = svg('text', { x: x(obj.x) + 6, y: y(obj.y) - 6, class: 'plot-label' });
          lbl.textContent = `${obj.label} (${graphDisplay(obj.x, 2)}, ${graphDisplay(obj.y, 2)})`;
          gLayer.append(lbl);
        }
      }
      plot.append(gLayer);
    }
    if (conicOverlay) {
      const cLayer = svg('g', { class: 'plot-conic' });
      const addConicPt = (pt, label, color) => {
        if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return;
        cLayer.append(svg('circle', { cx: x(pt.x), cy: y(pt.y), r: 4.5, fill: color, stroke: '#fff', 'stroke-width': 1.2 }));
        const t = svg('text', { x: x(pt.x) + 6, y: y(pt.y) - 6, class: 'plot-label' });
        t.textContent = `${label} (${graphDisplay(pt.x, 2)}, ${graphDisplay(pt.y, 2)})`;
        cLayer.append(t);
      };
      addConicPt(conicOverlay.center || conicOverlay.vertex, conicOverlay.vertex ? 'V' : 'C', '#c0392b');
      (conicOverlay.foci || []).forEach((f, idx) => addConicPt(f, 'F' + (idx + 1), '#1b7a4b'));
      plot.append(cLayer);
    }
    drawMarker();
      }
    });
    form.addEventListener('keydown', event => {
      if (mode !== 'trace' || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      const input = form.elements.namedItem('x');
      let position;
      try { position = graphNumber(input.value, variables, settings); } catch { form.requestSubmit(); return; }
      input.value = graphInput(position + (data.window.xMax - data.window.xMin) / 100 * (event.key === 'ArrowLeft' ? -1 : 1));
      form.requestSubmit();
    });
    tool.append(form);
    showAnalysisCurves(form);
    form.querySelector('input:not([type=hidden]), select').focus({ preventScroll: true });
    if (mode === 'trace') {
      if (traceX !== undefined) form.elements.namedItem('x').value = traceX;
      form.requestSubmit();
    } else if (boundedMode() || mode === 'tangent') boundPrompt();
  }

  const viewportPosition = event => {
    const rect = plot.getBoundingClientRect();
    const u = (event.clientX - rect.left) / rect.width, v = (event.clientY - rect.top) / rect.height;
    return { u: Number.isFinite(u) ? u : 0.5, v: Number.isFinite(v) ? v : 0.5 };
  };
  function graphPosition(event) {
    const { u, v } = viewportPosition(event);
    const w = data.window;
    return { x: w.xMin + u * (w.xMax - w.xMin), y: w.yMax - v * (w.yMax - w.yMin) };
  }

  function nearestCurve(point, radius = 14, candidates = curves) {
    const box = plot.getBoundingClientRect();
    const range = data.window.yMax - data.window.yMin;
    let closest;
    for (const curve of candidates) {
      const distance = Math.abs(evaluateGraph(curve.fn, point.x) - point.y) * box.height / range;
      if (distance < radius) { radius = distance; closest = curve; }
    }
    return closest;
  }

  function snapPoint(point) {
    const box = plot.getBoundingClientRect(), w = data.window;
    return graphSnap(curves, point, w, (w.xMax - w.xMin) / box.width, (w.yMax - w.yMin) / box.height);
  }

  function chooseBound(x, form) {
    if (['trace', 'slope', 'tangent'].includes(toolMode)) {
      form.elements.namedItem('x').value = graphInput(x);
      form.requestSubmit();
    } else if (bound === null) {
      bound = x;
      form.elements.namedItem('Lower bound').value = graphInput(x);
      boundPrompt();
      const geomData = data.geometry;
    if (geomData?.objects?.length) {
      const gLayer = svg('g', { class: 'plot-geometry' });
      const ptMap = new Map(geomData.objects.filter(o => o.kind === 'point').map(o => [o.id, o]));
      for (const obj of geomData.objects) {
        if (obj.kind === 'segment' || obj.kind === 'line' || obj.kind === 'ray' || obj.kind === 'vector') {
          const a = ptMap.get(obj.a), b = ptMap.get(obj.b);
          if (!a || !b) continue;
          let x1 = a.x, y1 = a.y, x2 = b.x, y2 = b.y;
          const dx = b.x - a.x, dy = b.y - a.y;
          if (obj.kind === 'line' && (dx || dy)) {
            x1 = a.x - dx * 50; y1 = a.y - dy * 50;
            x2 = a.x + dx * 50; y2 = a.y + dy * 50;
          } else if (obj.kind === 'ray' && (dx || dy)) {
            x2 = a.x + dx * 50; y2 = a.y + dy * 50;
          }
          gLayer.append(svg('line', { x1: x(x1), y1: y(y1), x2: x(x2), y2: y(y2),
            stroke: '#16607a', 'stroke-width': 1.7 }));
          if (obj.kind === 'vector' && (dx || dy)) {
            const ang = Math.atan2(y(b.y) - y(a.y), x(b.x) - x(a.x));
            const px = x(b.x), py = y(b.y);
            const h1x = px - 9 * Math.cos(ang - 0.4), h1y = py - 9 * Math.sin(ang - 0.4);
            const h2x = px - 9 * Math.cos(ang + 0.4), h2y = py - 9 * Math.sin(ang + 0.4);
            gLayer.append(svg('polygon', { points: `${px},${py} ${h1x},${h1y} ${h2x},${h2y}`, fill: '#16607a' }));
          }
        } else if (obj.kind === 'circle') {
          const c = ptMap.get(obj.center), e = ptMap.get(obj.edge);
          if (!c || !e) continue;
          const rx = Math.abs(x(c.x + Math.hypot(e.x - c.x, e.y - c.y)) - x(c.x));
          const ry = Math.abs(y(c.y + Math.hypot(e.x - c.x, e.y - c.y)) - y(c.y));
          gLayer.append(svg('ellipse', { cx: x(c.x), cy: y(c.y), rx, ry, fill: 'none', stroke: '#16607a', 'stroke-width': 1.7 }));
        }
      }
      for (const obj of geomData.objects) {
        if (obj.kind !== 'point') continue;
        gLayer.append(svg('circle', { cx: x(obj.x), cy: y(obj.y), r: 4, fill: '#16607a', stroke: '#fff', 'stroke-width': 1.2 }));
        if (obj.label) {
          const lbl = svg('text', { x: x(obj.x) + 6, y: y(obj.y) - 6, class: 'plot-label' });
          lbl.textContent = `${obj.label} (${graphDisplay(obj.x, 2)}, ${graphDisplay(obj.y, 2)})`;
          gLayer.append(lbl);
        }
      }
      plot.append(gLayer);
    }
    if (conicOverlay) {
      const cLayer = svg('g', { class: 'plot-conic' });
      const addConicPt = (pt, label, color) => {
        if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return;
        cLayer.append(svg('circle', { cx: x(pt.x), cy: y(pt.y), r: 4.5, fill: color, stroke: '#fff', 'stroke-width': 1.2 }));
        const t = svg('text', { x: x(pt.x) + 6, y: y(pt.y) - 6, class: 'plot-label' });
        t.textContent = `${label} (${graphDisplay(pt.x, 2)}, ${graphDisplay(pt.y, 2)})`;
        cLayer.append(t);
      };
      addConicPt(conicOverlay.center || conicOverlay.vertex, conicOverlay.vertex ? 'V' : 'C', '#c0392b');
      (conicOverlay.foci || []).forEach((f, idx) => addConicPt(f, 'F' + (idx + 1), '#1b7a4b'));
      plot.append(cLayer);
    }
    drawMarker();
    } else {
      const low = Math.min(bound, x), high = Math.max(bound, x);
      if (low === high) { setStatus('Select two distinct bounds.'); return; }
      form.elements.namedItem('Lower bound').value = graphInput(low);
      form.elements.namedItem('Upper bound').value = graphInput(high);
      form.requestSubmit();
    }
  }

  function setWindow(window) {
    if (validWindow(window)) onChange({ ...data, window });
  }
  function panTo(point) {
    const { xMin, xMax, yMin, yMax } = drag.window;
    const dx = (point.u - drag.u) * (xMax - xMin);
    const dy = (point.v - drag.v) * (yMax - yMin);
    setWindow({ xMin: xMin - dx, xMax: xMax - dx, yMin: yMin + dy, yMax: yMax + dy });
  }
  function dragLabel(point) {
    drag.item.labelOffset = {
      x: drag.offset.x + (point.u - drag.u) * width,
      y: drag.offset.y + (point.v - drag.v) * height,
    };
    const geomData = data.geometry;
    if (geomData?.objects?.length) {
      const gLayer = svg('g', { class: 'plot-geometry' });
      const ptMap = new Map(geomData.objects.filter(o => o.kind === 'point').map(o => [o.id, o]));
      for (const obj of geomData.objects) {
        if (obj.kind === 'segment' || obj.kind === 'line' || obj.kind === 'ray' || obj.kind === 'vector') {
          const a = ptMap.get(obj.a), b = ptMap.get(obj.b);
          if (!a || !b) continue;
          let x1 = a.x, y1 = a.y, x2 = b.x, y2 = b.y;
          const dx = b.x - a.x, dy = b.y - a.y;
          if (obj.kind === 'line' && (dx || dy)) {
            x1 = a.x - dx * 50; y1 = a.y - dy * 50;
            x2 = a.x + dx * 50; y2 = a.y + dy * 50;
          } else if (obj.kind === 'ray' && (dx || dy)) {
            x2 = a.x + dx * 50; y2 = a.y + dy * 50;
          }
          gLayer.append(svg('line', { x1: x(x1), y1: y(y1), x2: x(x2), y2: y(y2),
            stroke: '#16607a', 'stroke-width': 1.7 }));
          if (obj.kind === 'vector' && (dx || dy)) {
            const ang = Math.atan2(y(b.y) - y(a.y), x(b.x) - x(a.x));
            const px = x(b.x), py = y(b.y);
            const h1x = px - 9 * Math.cos(ang - 0.4), h1y = py - 9 * Math.sin(ang - 0.4);
            const h2x = px - 9 * Math.cos(ang + 0.4), h2y = py - 9 * Math.sin(ang + 0.4);
            gLayer.append(svg('polygon', { points: `${px},${py} ${h1x},${h1y} ${h2x},${h2y}`, fill: '#16607a' }));
          }
        } else if (obj.kind === 'circle') {
          const c = ptMap.get(obj.center), e = ptMap.get(obj.edge);
          if (!c || !e) continue;
          const rx = Math.abs(x(c.x + Math.hypot(e.x - c.x, e.y - c.y)) - x(c.x));
          const ry = Math.abs(y(c.y + Math.hypot(e.x - c.x, e.y - c.y)) - y(c.y));
          gLayer.append(svg('ellipse', { cx: x(c.x), cy: y(c.y), rx, ry, fill: 'none', stroke: '#16607a', 'stroke-width': 1.7 }));
        }
      }
      for (const obj of geomData.objects) {
        if (obj.kind !== 'point') continue;
        gLayer.append(svg('circle', { cx: x(obj.x), cy: y(obj.y), r: 4, fill: '#16607a', stroke: '#fff', 'stroke-width': 1.2 }));
        if (obj.label) {
          const lbl = svg('text', { x: x(obj.x) + 6, y: y(obj.y) - 6, class: 'plot-label' });
          lbl.textContent = `${obj.label} (${graphDisplay(obj.x, 2)}, ${graphDisplay(obj.y, 2)})`;
          gLayer.append(lbl);
        }
      }
      plot.append(gLayer);
    }
    if (conicOverlay) {
      const cLayer = svg('g', { class: 'plot-conic' });
      const addConicPt = (pt, label, color) => {
        if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return;
        cLayer.append(svg('circle', { cx: x(pt.x), cy: y(pt.y), r: 4.5, fill: color, stroke: '#fff', 'stroke-width': 1.2 }));
        const t = svg('text', { x: x(pt.x) + 6, y: y(pt.y) - 6, class: 'plot-label' });
        t.textContent = `${label} (${graphDisplay(pt.x, 2)}, ${graphDisplay(pt.y, 2)})`;
        cLayer.append(t);
      };
      addConicPt(conicOverlay.center || conicOverlay.vertex, conicOverlay.vertex ? 'V' : 'C', '#c0392b');
      (conicOverlay.foci || []).forEach((f, idx) => addConicPt(f, 'F' + (idx + 1), '#1b7a4b'));
      plot.append(cLayer);
    }
    drawMarker();
  }
  function hitMeasurement(event) {
    const hit = event.target.closest('[data-result-id]:not(.plot-area)');
    if (hit) return results.find(item => item.id === Number(hit.dataset.resultId));
    const rect = plot.getBoundingClientRect();
    const { x, y } = scale();
    return results.findLast(({ marker }) => marker && Math.hypot(
      x(marker.x) / width * rect.width + rect.left - event.clientX,
      y(marker.y) / height * rect.height + rect.top - event.clientY,
    ) <= 8);
  }
  plot.addEventListener('pointerdown', event => {
    if (event.button !== 0 || drag) return;
    if (['box', 'visibility'].includes(toolMode)) return;
    if (wheelWindow) {
      cancelAnimationFrame(wheelFrame);
      const window = wheelWindow;
      wheelFrame = 0;
      wheelWindow = null;
      setWindow(window);
    }
    const item = !toolMode && hitMeasurement(event);
    const anchor = item?.marker ?? item?.labelAnchor;
    const { x, y } = scale();
    const offset = item?.labelOffset ?? (anchor ? {
      x: x(anchor.x) > width - 170 ? -10 : 10, y: y(anchor.y) < 28 ? 21 : -10,
    } : null);
    drag = { ...viewportPosition(event), id: event.pointerId, window: data.window, item, offset,
      x: event.clientX, y: event.clientY, moved: false };
    plot.setPointerCapture(event.pointerId);
    if (item) {
      plot.focus({ preventScroll: true });
      selectObject({ type: 'result', id: item.id });
    }
  });
  plot.addEventListener('pointermove', event => {
    if (toolMode === 'box') {
      if (boxCorner) { boxEnd = graphPosition(event); drawMarker(); }
      return;
    }
    if (drag?.id === event.pointerId && (drag.moved || Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 5)) {
      drag.moved = true;
      if (data.mode3d) {
        const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
        drag.x = event.clientX; drag.y = event.clientY;
        drag.pendingDx = (drag.pendingDx ?? 0) + dx;
        drag.pendingDy = (drag.pendingDy ?? 0) + dy;
        cancelAnimationFrame(panFrame);
        panFrame = requestAnimationFrame(() => {
          if (!drag) return;
          const g3 = data.graph3d ?? emptyGraph3d();
          const azimuth = (g3.view.azimuth - drag.pendingDx * 0.5 + 360) % 360;
          const elevation = Math.max(-85, Math.min(85, g3.view.elevation + drag.pendingDy * 0.5));
          drag.pendingDx = 0; drag.pendingDy = 0;
          update({ ...data, graph3d: { ...g3, view: { ...g3.view, azimuth, elevation } } });
        });
        return;
      }
      plot.classList.add(drag.item ? 'moving-label' : 'panning');
      cancelAnimationFrame(panFrame);
      const point = viewportPosition(event);
      panFrame = requestAnimationFrame(() => { if (drag) (drag.item ? dragLabel : panTo)(point); });
    } else if (boundedMode() && !curveStep) {
      cancelAnimationFrame(hoverFrame);
      hoverFrame = requestAnimationFrame(() => {
        if (!boundedMode() || curveStep) return;
        const point = graphPosition(event);
        snap = snapPoint(point);
        hover = snap?.x ?? point.x;
        setStatus(snap ? snap.title + ' · ' + coordinate(snap) : 'x = ' + display(hover));
        const geomData = data.geometry;
    if (geomData?.objects?.length) {
      const gLayer = svg('g', { class: 'plot-geometry' });
      const ptMap = new Map(geomData.objects.filter(o => o.kind === 'point').map(o => [o.id, o]));
      for (const obj of geomData.objects) {
        if (obj.kind === 'segment' || obj.kind === 'line' || obj.kind === 'ray' || obj.kind === 'vector') {
          const a = ptMap.get(obj.a), b = ptMap.get(obj.b);
          if (!a || !b) continue;
          let x1 = a.x, y1 = a.y, x2 = b.x, y2 = b.y;
          const dx = b.x - a.x, dy = b.y - a.y;
          if (obj.kind === 'line' && (dx || dy)) {
            x1 = a.x - dx * 50; y1 = a.y - dy * 50;
            x2 = a.x + dx * 50; y2 = a.y + dy * 50;
          } else if (obj.kind === 'ray' && (dx || dy)) {
            x2 = a.x + dx * 50; y2 = a.y + dy * 50;
          }
          gLayer.append(svg('line', { x1: x(x1), y1: y(y1), x2: x(x2), y2: y(y2),
            stroke: '#16607a', 'stroke-width': 1.7 }));
          if (obj.kind === 'vector' && (dx || dy)) {
            const ang = Math.atan2(y(b.y) - y(a.y), x(b.x) - x(a.x));
            const px = x(b.x), py = y(b.y);
            const h1x = px - 9 * Math.cos(ang - 0.4), h1y = py - 9 * Math.sin(ang - 0.4);
            const h2x = px - 9 * Math.cos(ang + 0.4), h2y = py - 9 * Math.sin(ang + 0.4);
            gLayer.append(svg('polygon', { points: `${px},${py} ${h1x},${h1y} ${h2x},${h2y}`, fill: '#16607a' }));
          }
        } else if (obj.kind === 'circle') {
          const c = ptMap.get(obj.center), e = ptMap.get(obj.edge);
          if (!c || !e) continue;
          const rx = Math.abs(x(c.x + Math.hypot(e.x - c.x, e.y - c.y)) - x(c.x));
          const ry = Math.abs(y(c.y + Math.hypot(e.x - c.x, e.y - c.y)) - y(c.y));
          gLayer.append(svg('ellipse', { cx: x(c.x), cy: y(c.y), rx, ry, fill: 'none', stroke: '#16607a', 'stroke-width': 1.7 }));
        }
      }
      for (const obj of geomData.objects) {
        if (obj.kind !== 'point') continue;
        gLayer.append(svg('circle', { cx: x(obj.x), cy: y(obj.y), r: 4, fill: '#16607a', stroke: '#fff', 'stroke-width': 1.2 }));
        if (obj.label) {
          const lbl = svg('text', { x: x(obj.x) + 6, y: y(obj.y) - 6, class: 'plot-label' });
          lbl.textContent = `${obj.label} (${graphDisplay(obj.x, 2)}, ${graphDisplay(obj.y, 2)})`;
          gLayer.append(lbl);
        }
      }
      plot.append(gLayer);
    }
    if (conicOverlay) {
      const cLayer = svg('g', { class: 'plot-conic' });
      const addConicPt = (pt, label, color) => {
        if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return;
        cLayer.append(svg('circle', { cx: x(pt.x), cy: y(pt.y), r: 4.5, fill: color, stroke: '#fff', 'stroke-width': 1.2 }));
        const t = svg('text', { x: x(pt.x) + 6, y: y(pt.y) - 6, class: 'plot-label' });
        t.textContent = `${label} (${graphDisplay(pt.x, 2)}, ${graphDisplay(pt.y, 2)})`;
        cLayer.append(t);
      };
      addConicPt(conicOverlay.center || conicOverlay.vertex, conicOverlay.vertex ? 'V' : 'C', '#c0392b');
      (conicOverlay.foci || []).forEach((f, idx) => addConicPt(f, 'F' + (idx + 1), '#1b7a4b'));
      plot.append(cLayer);
    }
    drawMarker();
      });
    }
  });
  plot.addEventListener('pointerleave', () => {
    cancelAnimationFrame(hoverFrame);
    hover = snap = null;
    const geomData = data.geometry;
    if (geomData?.objects?.length) {
      const gLayer = svg('g', { class: 'plot-geometry' });
      const ptMap = new Map(geomData.objects.filter(o => o.kind === 'point').map(o => [o.id, o]));
      for (const obj of geomData.objects) {
        if (obj.kind === 'segment' || obj.kind === 'line' || obj.kind === 'ray' || obj.kind === 'vector') {
          const a = ptMap.get(obj.a), b = ptMap.get(obj.b);
          if (!a || !b) continue;
          let x1 = a.x, y1 = a.y, x2 = b.x, y2 = b.y;
          const dx = b.x - a.x, dy = b.y - a.y;
          if (obj.kind === 'line' && (dx || dy)) {
            x1 = a.x - dx * 50; y1 = a.y - dy * 50;
            x2 = a.x + dx * 50; y2 = a.y + dy * 50;
          } else if (obj.kind === 'ray' && (dx || dy)) {
            x2 = a.x + dx * 50; y2 = a.y + dy * 50;
          }
          gLayer.append(svg('line', { x1: x(x1), y1: y(y1), x2: x(x2), y2: y(y2),
            stroke: '#16607a', 'stroke-width': 1.7 }));
          if (obj.kind === 'vector' && (dx || dy)) {
            const ang = Math.atan2(y(b.y) - y(a.y), x(b.x) - x(a.x));
            const px = x(b.x), py = y(b.y);
            const h1x = px - 9 * Math.cos(ang - 0.4), h1y = py - 9 * Math.sin(ang - 0.4);
            const h2x = px - 9 * Math.cos(ang + 0.4), h2y = py - 9 * Math.sin(ang + 0.4);
            gLayer.append(svg('polygon', { points: `${px},${py} ${h1x},${h1y} ${h2x},${h2y}`, fill: '#16607a' }));
          }
        } else if (obj.kind === 'circle') {
          const c = ptMap.get(obj.center), e = ptMap.get(obj.edge);
          if (!c || !e) continue;
          const rx = Math.abs(x(c.x + Math.hypot(e.x - c.x, e.y - c.y)) - x(c.x));
          const ry = Math.abs(y(c.y + Math.hypot(e.x - c.x, e.y - c.y)) - y(c.y));
          gLayer.append(svg('ellipse', { cx: x(c.x), cy: y(c.y), rx, ry, fill: 'none', stroke: '#16607a', 'stroke-width': 1.7 }));
        }
      }
      for (const obj of geomData.objects) {
        if (obj.kind !== 'point') continue;
        gLayer.append(svg('circle', { cx: x(obj.x), cy: y(obj.y), r: 4, fill: '#16607a', stroke: '#fff', 'stroke-width': 1.2 }));
        if (obj.label) {
          const lbl = svg('text', { x: x(obj.x) + 6, y: y(obj.y) - 6, class: 'plot-label' });
          lbl.textContent = `${obj.label} (${graphDisplay(obj.x, 2)}, ${graphDisplay(obj.y, 2)})`;
          gLayer.append(lbl);
        }
      }
      plot.append(gLayer);
    }
    if (conicOverlay) {
      const cLayer = svg('g', { class: 'plot-conic' });
      const addConicPt = (pt, label, color) => {
        if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return;
        cLayer.append(svg('circle', { cx: x(pt.x), cy: y(pt.y), r: 4.5, fill: color, stroke: '#fff', 'stroke-width': 1.2 }));
        const t = svg('text', { x: x(pt.x) + 6, y: y(pt.y) - 6, class: 'plot-label' });
        t.textContent = `${label} (${graphDisplay(pt.x, 2)}, ${graphDisplay(pt.y, 2)})`;
        cLayer.append(t);
      };
      addConicPt(conicOverlay.center || conicOverlay.vertex, conicOverlay.vertex ? 'V' : 'C', '#c0392b');
      (conicOverlay.foci || []).forEach((f, idx) => addConicPt(f, 'F' + (idx + 1), '#1b7a4b'));
      plot.append(cLayer);
    }
    drawMarker();
  });
  plot.addEventListener('pointercancel', event => {
    if (drag?.id !== event.pointerId) return;
    drag = null;
    cancelAnimationFrame(panFrame);
    plot.classList.remove('panning', 'moving-label');
  });
  plot.addEventListener('pointerup', event => {
    if (toolMode === 'visibility' && event.button === 0) {
      const hit = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-curve-index]');
      const next = hit ? Number(hit.dataset.curveIndex) : nearestCurve(graphPosition(event), 14, compiled)?.index;
      if (next === undefined) return;
      const indices = new Set(data.hiddenCurves ?? []);
      if (!indices.delete(next)) indices.add(next);
      selection = null;
      onChange({ ...data, hiddenCurves: [...indices] });
      return;
    }
    if (toolMode?.startsWith('geom-') && event.button === 0) {
      const point = graphPosition(event);
      const geom = data.geometry ? structuredClone(data.geometry) : { objects: [], axes: true, grid: true, measurements: [] };
      if (toolMode === 'geom-point') {
        const pt = addGraphGeomPoint(point.x, point.y);
        setStatus(`Placed ${pt.label} (${graphDisplay(pt.x, 2)}, ${graphDisplay(pt.y, 2)})`);
      } else if (toolMode === 'geom-point-on') {
        const curve = nearestCurve(point);
        if (!curve) { setStatus('Click closer to a plotted function.'); return; }
        const yVal = evaluateGraph(curve.fn, point.x);
        if (!Number.isFinite(yVal)) { setStatus('Function is undefined here.'); return; }
        const pt = addGraphGeomPoint(point.x, yVal);
        setStatus(`Point ${pt.label} on f${curve.index + 1} (${graphDisplay(pt.x, 2)}, ${graphDisplay(pt.y, 2)})`);
      } else if (toolMode === 'geom-intersect') {
        const snapped = snapPoint(point);
        if (snapped) {
          const pt = addGraphGeomPoint(snapped.x, snapped.y);
          setStatus(`Intersection ${pt.label} (${graphDisplay(pt.x, 2)}, ${graphDisplay(pt.y, 2)})`);
        } else {
          setStatus('Move closer to a curve intersection or axis intercept.');
        }
      } else {
        let pt = findNearGraphGeomPoint(point, geom);
        if (!pt) {
          const used = new Set(geom.objects.filter(o => o.kind === 'point').map(o => o.label));
          let label = 'A';
          for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') { if (!used.has(ch)) { label = ch; break; } }
          pt = { id: 'gp' + (geom.objects.length + 1), kind: 'point', x: Math.round(point.x * 1000) / 1000, y: Math.round(point.y * 1000) / 1000, label };
          geom.objects.push(pt);
        }
        geomPending.push(pt.id);
        if (geomPending.length === 1) {
          onChange({ ...data, geometry: geom });
          setStatus(`Selected ${pt.label}. Click second point.`);
        } else if (geomPending.length >= 2) {
          const [aId, bId] = geomPending;
          geomPending = [];
          if (aId !== bId) {
            const kindMap = { 'geom-line': 'line', 'geom-segment': 'segment', 'geom-ray': 'ray', 'geom-vector': 'vector', 'geom-circle': 'circle' };
            const kind = kindMap[toolMode];
            if (kind === 'circle') geom.objects.push({ id: 'gc' + (geom.objects.length + 1), kind: 'circle', center: aId, edge: bId });
            else geom.objects.push({ id: 'gl' + (geom.objects.length + 1), kind, a: aId, b: bId });
            onChange({ ...data, geometry: geom });
            setStatus(`Constructed ${kind}.`);
          }
        }
      }
      return;
    }
    if (toolMode === 'box' && event.button === 0) {
      const point = graphPosition(event);
      if (!boxCorner) {
        boxCorner = point;
        setPrompt('Opposite corner?');
      } else {
        const window = { xMin: Math.min(boxCorner.x, point.x), xMax: Math.max(boxCorner.x, point.x),
          yMin: Math.min(boxCorner.y, point.y), yMax: Math.max(boxCorner.y, point.y) };
        if (!validWindow(window)) { setStatus('Choose two distinct corners.'); return; }
        closeTool();
        setWindow(window);
      }
      return;
    }
    if (!drag || drag.id !== event.pointerId) return;
    cancelAnimationFrame(panFrame);
    const { moved, item } = drag;
    if (moved) (item ? dragLabel : panTo)(viewportPosition(event));
    drag = null;
    plot.classList.remove('panning', 'moving-label');
    if (moved || item) return;
    const point = graphPosition(event);
    const form = tool.querySelector('form');
    plot.focus({ preventScroll: true });
    if (!form || toolMode === 'window') {
      const hit = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-result-id]');
      const curve = nearestCurve(point);
      if (hit) selectObject({ type: 'result', id: Number(hit.dataset.resultId) });
      else if (curve) selectObject({ type: 'curve', index: curve.index });
      else selectObject(null);
      return;
    }
    if (curveStep) {
      const curve = nearestCurve(point);
      if (!curve) { setStatus('Click a plotted function or choose it from the list.'); return; }
      const first = form.elements.namedItem('Function');
      const second = form.elements.namedItem('Second function');
      if (curveStep === 2 && Number(first.value) === curve.index) { setStatus('Select a different function.'); return; }
      (curveStep === 1 ? first : second).value = curve.index;
      curveStep = curveStep === 1 && second ? 2 : 0;
      showAnalysisCurves(form);
      boundPrompt();
      setStatus('Selected f' + (curve.index + 1) + '(x).');
      return;
    }
    chooseBound((boundedMode() ? snapPoint(point)?.x : null) ?? point.x, form);
  });

  function scheduleWindow(next) {
    if (!validWindow(next)) return;
    wheelWindow = next;
    if (wheelFrame) return;
    const page = active;
    wheelFrame = requestAnimationFrame(() => {
      const window = wheelWindow;
      wheelWindow = null;
      wheelFrame = 0;
      if (active === page && window) setWindow(window);
    });
  }
  plot.addEventListener('wheel', event => {
    if (!event.deltaY && !event.deltaX) return;
    event.preventDefault();
    if (data.mode3d) {
      const g3 = data.graph3d ?? emptyGraph3d();
      const multiplier = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? plot.clientHeight : 1;
      const delta = Math.max(-0.34, Math.min(0.34, event.deltaY * multiplier * 0.0015));
      update({ ...data, graph3d: { ...g3, window: zoomWindow3d(g3.window, Math.exp(delta)) } });
      return;
    }
    const { u, v } = viewportPosition(event);
    const w = wheelWindow ?? data.window;
    const multiplier = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? plot.clientHeight : 1;
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY) && !event.ctrlKey) {
      const shift = event.deltaX * multiplier * (w.xMax - w.xMin) / plot.clientWidth;
      scheduleWindow({ ...w, xMin: w.xMin + shift, xMax: w.xMax + shift });
      return;
    }
    const sensitivity = event.ctrlKey ? 0.012 : 0.0015;
    const delta = Math.max(-0.34, Math.min(0.34, event.deltaY * multiplier * sensitivity));
    scheduleWindow(zoomWindow(w, u, v, Math.exp(delta), event.ctrlKey));
  }, { passive: false });

  let gestureScale = 1;
  plot.addEventListener('gesturestart', event => { event.preventDefault(); gestureScale = 1; });
  plot.addEventListener('gesturechange', event => {
    event.preventDefault();
    if (!(event.scale > 0)) return;
    const { u, v } = viewportPosition(event);
    scheduleWindow(zoomWindow(wheelWindow ?? data.window, u, v, gestureScale / event.scale, true));
    gestureScale = event.scale;
  });
  plot.addEventListener('gestureend', event => event.preventDefault());

  host.addEventListener('keydown', event => {
    if (['Delete', 'Backspace'].includes(event.key) && (!event.target.matches('input, textarea, select') || event.target.matches('input[type=range]')) && deleteSelection()) {
      event.preventDefault();
      return;
    }
    if (event.target !== plot) return;
    const form = tool.querySelector('form');
    if (boundedMode() && form && !curveStep && ['ArrowLeft', 'ArrowRight', 'Enter'].includes(event.key)) {
      event.preventDefault();
      const w = data.window;
      if (event.key === 'Enter') chooseBound(hover ?? (w.xMin + w.xMax) / 2, form);
      else {
        const x = (hover ?? (w.xMin + w.xMax) / 2) + (w.xMax - w.xMin) / 100 * (event.key === 'ArrowLeft' ? -1 : 1);
        hover = Math.max(w.xMin, Math.min(w.xMax, x));
        setStatus('x = ' + display(hover));
        const geomData = data.geometry;
    if (geomData?.objects?.length) {
      const gLayer = svg('g', { class: 'plot-geometry' });
      const ptMap = new Map(geomData.objects.filter(o => o.kind === 'point').map(o => [o.id, o]));
      for (const obj of geomData.objects) {
        if (obj.kind === 'segment' || obj.kind === 'line' || obj.kind === 'ray' || obj.kind === 'vector') {
          const a = ptMap.get(obj.a), b = ptMap.get(obj.b);
          if (!a || !b) continue;
          let x1 = a.x, y1 = a.y, x2 = b.x, y2 = b.y;
          const dx = b.x - a.x, dy = b.y - a.y;
          if (obj.kind === 'line' && (dx || dy)) {
            x1 = a.x - dx * 50; y1 = a.y - dy * 50;
            x2 = a.x + dx * 50; y2 = a.y + dy * 50;
          } else if (obj.kind === 'ray' && (dx || dy)) {
            x2 = a.x + dx * 50; y2 = a.y + dy * 50;
          }
          gLayer.append(svg('line', { x1: x(x1), y1: y(y1), x2: x(x2), y2: y(y2),
            stroke: '#16607a', 'stroke-width': 1.7 }));
          if (obj.kind === 'vector' && (dx || dy)) {
            const ang = Math.atan2(y(b.y) - y(a.y), x(b.x) - x(a.x));
            const px = x(b.x), py = y(b.y);
            const h1x = px - 9 * Math.cos(ang - 0.4), h1y = py - 9 * Math.sin(ang - 0.4);
            const h2x = px - 9 * Math.cos(ang + 0.4), h2y = py - 9 * Math.sin(ang + 0.4);
            gLayer.append(svg('polygon', { points: `${px},${py} ${h1x},${h1y} ${h2x},${h2y}`, fill: '#16607a' }));
          }
        } else if (obj.kind === 'circle') {
          const c = ptMap.get(obj.center), e = ptMap.get(obj.edge);
          if (!c || !e) continue;
          const rx = Math.abs(x(c.x + Math.hypot(e.x - c.x, e.y - c.y)) - x(c.x));
          const ry = Math.abs(y(c.y + Math.hypot(e.x - c.x, e.y - c.y)) - y(c.y));
          gLayer.append(svg('ellipse', { cx: x(c.x), cy: y(c.y), rx, ry, fill: 'none', stroke: '#16607a', 'stroke-width': 1.7 }));
        }
      }
      for (const obj of geomData.objects) {
        if (obj.kind !== 'point') continue;
        gLayer.append(svg('circle', { cx: x(obj.x), cy: y(obj.y), r: 4, fill: '#16607a', stroke: '#fff', 'stroke-width': 1.2 }));
        if (obj.label) {
          const lbl = svg('text', { x: x(obj.x) + 6, y: y(obj.y) - 6, class: 'plot-label' });
          lbl.textContent = `${obj.label} (${graphDisplay(obj.x, 2)}, ${graphDisplay(obj.y, 2)})`;
          gLayer.append(lbl);
        }
      }
      plot.append(gLayer);
    }
    if (conicOverlay) {
      const cLayer = svg('g', { class: 'plot-conic' });
      const addConicPt = (pt, label, color) => {
        if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return;
        cLayer.append(svg('circle', { cx: x(pt.x), cy: y(pt.y), r: 4.5, fill: color, stroke: '#fff', 'stroke-width': 1.2 }));
        const t = svg('text', { x: x(pt.x) + 6, y: y(pt.y) - 6, class: 'plot-label' });
        t.textContent = `${label} (${graphDisplay(pt.x, 2)}, ${graphDisplay(pt.y, 2)})`;
        cLayer.append(t);
      };
      addConicPt(conicOverlay.center || conicOverlay.vertex, conicOverlay.vertex ? 'V' : 'C', '#c0392b');
      (conicOverlay.foci || []).forEach((f, idx) => addConicPt(f, 'F' + (idx + 1), '#1b7a4b'));
      plot.append(cLayer);
    }
    drawMarker();
      }
    } else if (!toolMode && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault();
      navigateFunction(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });

  function paddedRange(values) {
    const low = Math.min(...values), high = Math.max(...values);
    const pad = Math.max((high - low) * 0.08, Math.max(1, Math.abs(low), Math.abs(high)) * 0.005);
    return [low - pad, high + pad];
  }

  function fitData() {
    closeTool();
    const geomData = data.geometry;
    if (geomData?.objects?.length) {
      const gLayer = svg('g', { class: 'plot-geometry' });
      const ptMap = new Map(geomData.objects.filter(o => o.kind === 'point').map(o => [o.id, o]));
      for (const obj of geomData.objects) {
        if (obj.kind === 'segment' || obj.kind === 'line' || obj.kind === 'ray' || obj.kind === 'vector') {
          const a = ptMap.get(obj.a), b = ptMap.get(obj.b);
          if (!a || !b) continue;
          let x1 = a.x, y1 = a.y, x2 = b.x, y2 = b.y;
          const dx = b.x - a.x, dy = b.y - a.y;
          if (obj.kind === 'line' && (dx || dy)) {
            x1 = a.x - dx * 50; y1 = a.y - dy * 50;
            x2 = a.x + dx * 50; y2 = a.y + dy * 50;
          } else if (obj.kind === 'ray' && (dx || dy)) {
            x2 = a.x + dx * 50; y2 = a.y + dy * 50;
          }
          gLayer.append(svg('line', { x1: x(x1), y1: y(y1), x2: x(x2), y2: y(y2),
            stroke: '#16607a', 'stroke-width': 1.7 }));
          if (obj.kind === 'vector' && (dx || dy)) {
            const ang = Math.atan2(y(b.y) - y(a.y), x(b.x) - x(a.x));
            const px = x(b.x), py = y(b.y);
            const h1x = px - 9 * Math.cos(ang - 0.4), h1y = py - 9 * Math.sin(ang - 0.4);
            const h2x = px - 9 * Math.cos(ang + 0.4), h2y = py - 9 * Math.sin(ang + 0.4);
            gLayer.append(svg('polygon', { points: `${px},${py} ${h1x},${h1y} ${h2x},${h2y}`, fill: '#16607a' }));
          }
        } else if (obj.kind === 'circle') {
          const c = ptMap.get(obj.center), e = ptMap.get(obj.edge);
          if (!c || !e) continue;
          const rx = Math.abs(x(c.x + Math.hypot(e.x - c.x, e.y - c.y)) - x(c.x));
          const ry = Math.abs(y(c.y + Math.hypot(e.x - c.x, e.y - c.y)) - y(c.y));
          gLayer.append(svg('ellipse', { cx: x(c.x), cy: y(c.y), rx, ry, fill: 'none', stroke: '#16607a', 'stroke-width': 1.7 }));
        }
      }
      for (const obj of geomData.objects) {
        if (obj.kind !== 'point') continue;
        gLayer.append(svg('circle', { cx: x(obj.x), cy: y(obj.y), r: 4, fill: '#16607a', stroke: '#fff', 'stroke-width': 1.2 }));
        if (obj.label) {
          const lbl = svg('text', { x: x(obj.x) + 6, y: y(obj.y) - 6, class: 'plot-label' });
          lbl.textContent = `${obj.label} (${graphDisplay(obj.x, 2)}, ${graphDisplay(obj.y, 2)})`;
          gLayer.append(lbl);
        }
      }
      plot.append(gLayer);
    }
    if (conicOverlay) {
      const cLayer = svg('g', { class: 'plot-conic' });
      const addConicPt = (pt, label, color) => {
        if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return;
        cLayer.append(svg('circle', { cx: x(pt.x), cy: y(pt.y), r: 4.5, fill: color, stroke: '#fff', 'stroke-width': 1.2 }));
        const t = svg('text', { x: x(pt.x) + 6, y: y(pt.y) - 6, class: 'plot-label' });
        t.textContent = `${label} (${graphDisplay(pt.x, 2)}, ${graphDisplay(pt.y, 2)})`;
        cLayer.append(t);
      };
      addConicPt(conicOverlay.center || conicOverlay.vertex, conicOverlay.vertex ? 'V' : 'C', '#c0392b');
      (conicOverlay.foci || []).forEach((f, idx) => addConicPt(f, 'F' + (idx + 1), '#1b7a4b'));
      plot.append(cLayer);
    }
    drawMarker();
    const points = scatterPoints();
    if (!points.length) { setStatus('Add two lists to make a scatter plot first.'); return; }
    const [xMin, xMax] = paddedRange(points.map(point => point.x));
    const [yMin, yMax] = paddedRange(points.map(point => point.y));
    setWindow({ xMin, xMax, yMin, yMax });
  }

  function square() {
    closeTool();
    const { xMin, xMax, yMin, yMax } = data.window;
    const center = yMin / 2 + yMax / 2;
    const radius = (xMax - xMin) * height / width / 2;
    setWindow({ xMin, xMax, yMin: center - radius, yMax: center + radius });
  }

  function quadrant() {
    closeTool();
    const ySpan = 11 * height / width;
    setWindow({ xMin: -1, xMax: 10, yMin: -ySpan / 11, yMax: ySpan * 10 / 11 });
  }

  function userZoom() {
    closeTool();
    if (data.userWindow) setWindow(data.userWindow);
    else onChange({ ...data, userWindow: { ...data.window } });
  }

  function fit() {
    const values = curves.flatMap(curve => curve.samples.map(point => point.y).filter(Number.isFinite));
    const points = scatterPoints();
    values.push(...points.map(point => point.y));
    if (!values.length) { setStatus('No defined values to fit.'); return; }
    const window = { ...data.window };
    if (points.length) {
      const min = Math.min(...points.map(point => point.x)), max = Math.max(...points.map(point => point.x));
      const padding = Math.max((max - min) * 0.08, Math.max(1, Math.abs(min), Math.abs(max)) * 0.005);
      window.xMin = curves.length ? Math.min(window.xMin, min - padding) : min - padding;
      window.xMax = curves.length ? Math.max(window.xMax, max + padding) : max + padding;
    }
    const low = Math.min(...values), high = Math.max(...values);
    const pad = Math.max((high - low) * 0.08, Math.max(1, Math.abs(low), Math.abs(high)) * 0.005);
    setWindow({ ...window, yMin: low - pad, yMax: high + pad });
  }

  return {
    focus, insert, render, openTool, fit, fitData, quadrant, square, userZoom, deleteSelection,
    insertTemplate: insertFunctionTemplate,
    confirm() {
      const form = tool.querySelector('form');
      if (form && tool.contains(document.activeElement)) form.requestSubmit();
      else confirmFunction();
    },
    edit(action) {
      if (action === 'delete' && (document.activeElement === plot || document.activeElement.closest('#graph-sliders')) && deleteSelection()) return;
      const form = tool.querySelector('form');
      if (toolMode === 'trace' && form && tool.contains(document.activeElement) && action.startsWith('move:')) {
        form.dispatchEvent(new KeyboardEvent('keydown', { key: action.endsWith('-1') ? 'ArrowLeft' : 'ArrowRight' }));
        return;
      }
      const input = selected();
      const start = input.selectionStart, end = input.selectionEnd;
      if (action === 'delete') {
        if (!deleteFunctionTemplate(input, false)) input.setRangeText('', Math.max(0, start === end ? start - 1 : start), end, 'end');
      }
      else if (action === 'clear-entry') input.value = '';
      else if (action.startsWith('history:')) {
        showFunction((focusedRow + (action.endsWith('-1') ? data.expressions.length - 1 : 1)) % data.expressions.length);
      } else if (action === 'tab') {
        if (moveFunctionField(input, 'Tab')) return;
        const slot = input.value.indexOf('□', end);
        if (slot >= 0) input.setSelectionRange(slot, slot + 1);
        else showFunction((focusedRow + 1) % data.expressions.length);
      } else if (action.startsWith('move:')) {
        const left = action.endsWith('-1');
        if (moveFunctionField(input, left ? 'ArrowLeft' : 'ArrowRight')) return;
        if (start === end && start === (left ? 0 : input.value.length) && navigateFunction(left ? -1 : 1)) return;
        const cursor = Math.min(input.value.length, Math.max(0, (left ? start : end) + (start === end ? (left ? -1 : 1) : 0)));
        input.setSelectionRange(cursor, cursor);
      }
      paintFunction(selected());
      focus();
    },
    entryMode(mode) {
      const templates = {
        function: '',
        relation: 'x^2 + y^2 = 9',
        line: '2*x + 1',
        parabola: '(x - 0)^2 + 0',
        circle: '(x - 0)^2 + (y - 0)^2 = 4',
        ellipse: '(x - 0)^2/9 + (y - 0)^2/4 = 1',
        hyperbola: '(x - 0)^2/4 - (y - 0)^2/9 = 1',
        parametric: 'param(cos(t), sin(t))',
        polar: 'r = 2*cos(2*θ)',
        sequence: 'u(n) = n^2',
        diffeq: "y' = x - y, y(0) = 1",
      };
      const input = selected();
      if (input && mode in templates) {
        if (templates[mode]) {
          input.value = templates[mode];
          paintFunction(input);
        }
        input.focus({ preventScroll: true });
      } else {
        focus();
      }
    },
    table() { showTable = !showTable; drawTable(); },
  };
}
