import { calculateFinance } from '../finance/finance.mjs';
import { calculate } from '../core/engine.mjs';
import { format } from '../core/values.mjs';
import { numeric, real } from '../core/numbers.mjs';
const isZeroVal = v => numeric(v) && Math.abs(real(v)) <= 1e-12;
import { approximate } from '../core/numbers.mjs';
import { createStorageAdapter } from '../core/file-library.mjs';

const WIDGET_STORAGE_KEY = 'study-cas-widgets-v1';

export const WIDGET_DEFAULTS = {
  quadratic: { a: 1, b: -2, c: -3 },
  'unit-circle': { angle: 45 },
  normal: { mean: 0, sd: 1, low: -1, high: 1 },
  tvm: { n: 60, i: 6, pv: 20000, pmt: -386.66, fv: 0, ppy: 12, cpy: 12, pmtAt: 0 },
  matrix: { size: 2, a: [[2, 1, 0], [1, 3, 0], [0, 0, 1]], b: [5, 10, 0] },
};

function erf(x) {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-ax * ax);
  return sign * y;
}

function normCdf(x, mean, sd) {
  if (!(sd > 0)) return NaN;
  return 0.5 * (1 + erf((x - mean) / (sd * Math.SQRT2)));
}

function fmt(n, digits = 4) {
  if (!Number.isFinite(n)) return 'Undefined';
  const rounded = Math.abs(n) < 1e-12 ? 0 : Number(n.toPrecision(digits + 2));
  return String(Number(rounded.toFixed(digits)));
}

function loadSavedWidgets() {
  try {
    const adapter = createStorageAdapter();
    if (adapter.kind === 'localStorage') {
      const raw = globalThis.localStorage?.getItem(WIDGET_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch {}
  return [];
}

async function readSavedWidgetsAsync() {
  try {
    const adapter = createStorageAdapter();
    const raw = await adapter.get(WIDGET_STORAGE_KEY);
    const parsed = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeSavedWidgetsAsync(list) {
  const adapter = createStorageAdapter();
  await adapter.set(WIDGET_STORAGE_KEY, JSON.stringify(list));
}

export function createWidgetWorkspace(root, { update, insertPage, getCurrentProblem, sendToGraph }) {
  const kindButtons = [...root.querySelectorAll('[data-widget-kind]')];
  const bodyEl = root.querySelector('.widget-body');
  const savedListEl = root.querySelector('.widget-saved-list');
  const saveNameInput = root.querySelector('.widget-save-name');
  const saveBtn = root.querySelector('[data-widget-action="save-custom"]');
  const statusEl = root.querySelector('[role="status"]');

  let current = { kind: 'quadratic', params: { ...WIDGET_DEFAULTS.quadratic } };
  let savedWidgets = loadSavedWidgets();
  let visible = false;

  function setStatus(msg) {
    if (statusEl) statusEl.textContent = msg;
  }

  function updateParams(patch) {
    current = { ...current, params: { ...current.params, ...patch } };
    update(current);
  }

  function selectKind(kind) {
    const defaults = WIDGET_DEFAULTS[kind] ?? WIDGET_DEFAULTS.quadratic;
    current = { kind, params: { ...defaults } };
    update(current);
  }

  function renderQuadratic(params) {
    const a = Number(params.a ?? 1);
    const b = Number(params.b ?? -2);
    const c = Number(params.c ?? -3);
    const isQuad = Math.abs(a) > 1e-12;
    const h = isQuad ? -b / (2 * a) : 0;
    const k = isQuad ? a * h * h + b * h + c : c;
    const disc = b * b - 4 * a * c;
    let rootsText = '';
    const rootPoints = [];
    if (!isQuad) {
      if (Math.abs(b) > 1e-12) {
        const r = -c / b;
        rootsText = `x = ${fmt(r)}`;
        rootPoints.push(r);
      } else {
        rootsText = c === 0 ? 'All real x' : 'No roots';
      }
    } else if (disc > 1e-12) {
      const r1 = (-b - Math.sqrt(disc)) / (2 * a);
      const r2 = (-b + Math.sqrt(disc)) / (2 * a);
      rootsText = `x = ${fmt(r1)}, ${fmt(r2)}`;
      rootPoints.push(r1, r2);
    } else if (Math.abs(disc) <= 1e-12) {
      const r = -b / (2 * a);
      rootsText = `x = ${fmt(r)} (double)`;
      rootPoints.push(r);
    } else {
      const re = -b / (2 * a);
      const im = Math.sqrt(-disc) / (2 * Math.abs(a));
      rootsText = `${fmt(re)} ± ${fmt(im)}i`;
    }

    const xCenter = isQuad ? h : 0;
    const span = 6;
    const xMin = xCenter - span;
    const xMax = xCenter + span;
    const ySamples = [];
    for (let i = 0; i <= 60; i++) {
      const x = xMin + (i / 60) * (xMax - xMin);
      ySamples.push({ x, y: a * x * x + b * x + c });
    }
    const ys = ySamples.map(p => p.y);
    let yMin = Math.min(...ys, 0, k);
    let yMax = Math.max(...ys, 0, k);
    if (yMax - yMin < 4) { yMin -= 2; yMax += 2; }
    const pad = (yMax - yMin) * 0.1;
    yMin -= pad; yMax += pad;
    const mapX = x => ((x - xMin) / (xMax - xMin)) * 280 + 10;
    const mapY = y => 170 - ((y - yMin) / (yMax - yMin)) * 160;
    const pathD = ySamples.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${mapX(p.x).toFixed(1)},${mapY(p.y).toFixed(1)}`).join(' ');
    const xAxisY = mapY(0);
    const yAxisX = mapX(0);

    bodyEl.innerHTML = `
      <div class="widget-grid">
        <div class="widget-controls">
          <h3>Quadratic Explorer: f(x) = ax² + bx + c</h3>
          <label>a <input type="number" step="0.5" data-param="a" value="${a}"></label>
          <label>b <input type="number" step="0.5" data-param="b" value="${b}"></label>
          <label>c <input type="number" step="0.5" data-param="c" value="${c}"></label>
          <div class="widget-stats">
            <div><strong>Vertex:</strong> (${fmt(h)}, ${fmt(k)})</div>
            <div><strong>Axis of Symmetry:</strong> x = ${fmt(h)}</div>
            <div><strong>Discriminant (Δ):</strong> ${fmt(disc)}</div>
            <div><strong>Roots:</strong> ${rootsText}</div>
            <div><strong>y-intercept:</strong> (0, ${fmt(c)})</div>
          </div>
          <button type="button" class="widget-primary-btn" data-widget-action="plot-quad">Plot in Graphs</button>
        </div>
        <div class="widget-visual">
          <svg viewBox="0 0 300 180" class="widget-svg" aria-label="Quadratic plot">
            ${xAxisY >= 5 && xAxisY <= 175 ? `<line x1="10" y1="${xAxisY}" x2="290" y2="${xAxisY}" stroke="#b8c4ca" stroke-width="1"/>` : ''}
            ${yAxisX >= 10 && yAxisX <= 290 ? `<line x1="${yAxisX}" y1="10" x2="${yAxisX}" y2="170" stroke="#b8c4ca" stroke-width="1"/>` : ''}
            <path d="${pathD}" fill="none" stroke="#1d6fa5" stroke-width="2.2"/>
            ${isQuad ? `<circle cx="${mapX(h)}" cy="${mapY(k)}" r="4" fill="#c0392b"/>` : ''}
            ${rootPoints.map(r => `<circle cx="${mapX(r)}" cy="${mapY(0)}" r="3.5" fill="#1b7a4b"/>`).join('')}
          </svg>
        </div>
      </div>`;

    for (const input of bodyEl.querySelectorAll('input[data-param]')) {
      input.addEventListener('change', () => {
        const val = Number(input.value);
        if (Number.isFinite(val)) updateParams({ [input.dataset.param]: val });
      });
    }
    bodyEl.querySelector('[data-widget-action="plot-quad"]')?.addEventListener('click', () => {
      sendToGraph?.(`${a}*x^2+(${b})*x+(${c})`);
      setStatus('Sent quadratic expression to Graphs.');
    });
  }

  function renderUnitCircle(params) {
    const angle = Number(params.angle ?? 45);
    const rad = (angle * Math.PI) / 180;
    const cosV = Math.cos(rad);
    const sinV = Math.sin(rad);
    const tanV = Math.abs(cosV) < 1e-10 ? NaN : Math.tan(rad);
    const normDeg = ((angle % 360) + 360) % 360;
    const quad = normDeg === 0 || normDeg === 90 || normDeg === 180 || normDeg === 270
      ? 'Axis'
      : normDeg < 90 ? 'I' : normDeg < 180 ? 'II' : normDeg < 270 ? 'III' : 'IV';
    const cx = 110, cy = 90, r = 68;
    const px = cx + r * cosV;
    const py = cy - r * sinV;

    bodyEl.innerHTML = `
      <div class="widget-grid">
        <div class="widget-controls">
          <h3>Unit Circle Explorer</h3>
          <label>Angle θ (deg)
            <input type="number" step="5" data-param="angle" value="${angle}">
          </label>
          <input type="range" min="-360" max="360" step="1" data-param="angle-range" value="${Math.max(-360, Math.min(360, angle))}">
          <div class="widget-stats">
            <div><strong>Radians:</strong> ${fmt(rad)} rad (${fmt(angle / 180)}π)</div>
            <div><strong>cos(θ):</strong> ${fmt(cosV)}</div>
            <div><strong>sin(θ):</strong> ${fmt(sinV)}</div>
            <div><strong>tan(θ):</strong> ${Number.isFinite(tanV) ? fmt(tanV) : 'Undefined'}</div>
            <div><strong>Quadrant:</strong> ${quad}</div>
          </div>
        </div>
        <div class="widget-visual">
          <svg viewBox="0 0 220 180" class="widget-svg" aria-label="Unit circle">
            <line x1="20" y1="${cy}" x2="200" y2="${cy}" stroke="#b8c4ca" stroke-width="1"/>
            <line x1="${cx}" y1="10" x2="${cx}" y2="170" stroke="#b8c4ca" stroke-width="1"/>
            <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#6d7c86" stroke-width="1.5"/>
            <line x1="${cx}" y1="${cy}" x2="${px.toFixed(1)}" y2="${cy}" stroke="#1b7a4b" stroke-width="2"/>
            <line x1="${px.toFixed(1)}" y1="${cy}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}" stroke="#c0392b" stroke-width="2"/>
            <line x1="${cx}" y1="${cy}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}" stroke="#1d6fa5" stroke-width="2.2"/>
            <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="4" fill="#1d6fa5"/>
          </svg>
        </div>
      </div>`;

    const numInput = bodyEl.querySelector('input[data-param="angle"]');
    const rangeInput = bodyEl.querySelector('input[data-param="angle-range"]');
    numInput?.addEventListener('change', () => {
      const val = Number(numInput.value);
      if (Number.isFinite(val)) updateParams({ angle: val });
    });
    rangeInput?.addEventListener('input', () => {
      updateParams({ angle: Number(rangeInput.value) });
    });
  }

  function renderNormal(params) {
    const mean = Number(params.mean ?? 0);
    const sd = Math.max(0.01, Number(params.sd ?? 1));
    const low = Number(params.low ?? -1);
    const high = Number(params.high ?? 1);
    const prob = high >= low ? normCdf(high, mean, sd) - normCdf(low, mean, sd) : 0;
    const zLow = (low - mean) / sd;
    const zHigh = (high - mean) / sd;

    const xMin = mean - 4 * sd;
    const xMax = mean + 4 * sd;
    const mapX = x => 10 + ((x - xMin) / (xMax - xMin)) * 280;
    const pdf = x => Math.exp(-0.5 * ((x - mean) / sd) ** 2);
    const mapY = p => 155 - p * 125;

    const curvePts = [];
    const shadePts = [];
    const clampedLow = Math.max(xMin, Math.min(xMax, low));
    const clampedHigh = Math.max(xMin, Math.min(xMax, high));
    for (let i = 0; i <= 80; i++) {
      const x = xMin + (i / 80) * (xMax - xMin);
      const y = mapY(pdf(x));
      curvePts.push(`${i === 0 ? 'M' : 'L'}${mapX(x).toFixed(1)},${y.toFixed(1)}`);
    }
    if (clampedHigh > clampedLow) {
      shadePts.push(`M${mapX(clampedLow).toFixed(1)},155`);
      for (let i = 0; i <= 40; i++) {
        const x = clampedLow + (i / 40) * (clampedHigh - clampedLow);
        shadePts.push(`L${mapX(x).toFixed(1)},${mapY(pdf(x)).toFixed(1)}`);
      }
      shadePts.push(`L${mapX(clampedHigh).toFixed(1)},155 Z`);
    }

    bodyEl.innerHTML = `
      <div class="widget-grid">
        <div class="widget-controls">
          <h3>Normal Distribution Calculator</h3>
          <label>Mean (μ) <input type="number" step="0.5" data-param="mean" value="${mean}"></label>
          <label>Std Dev (σ) <input type="number" step="0.1" min="0.01" data-param="sd" value="${sd}"></label>
          <label>Lower Bound <input type="number" step="0.5" data-param="low" value="${low}"></label>
          <label>Upper Bound <input type="number" step="0.5" data-param="high" value="${high}"></label>
          <div class="widget-stats">
            <div><strong>P(a ≤ X ≤ b):</strong> ${fmt(prob, 5)} (${fmt(prob * 100, 2)}%)</div>
            <div><strong>z-scores:</strong> [${fmt(zLow, 3)}, ${fmt(zHigh, 3)}]</div>
          </div>
        </div>
        <div class="widget-visual">
          <svg viewBox="0 0 300 175" class="widget-svg" aria-label="Normal distribution curve">
            <line x1="10" y1="155" x2="290" y2="155" stroke="#9aa8b0" stroke-width="1"/>
            ${shadePts.length ? `<path d="${shadePts.join(' ')}" fill="rgba(29, 111, 165, 0.28)" stroke="none"/>` : ''}
            <path d="${curvePts.join(' ')}" fill="none" stroke="#1d6fa5" stroke-width="2"/>
          </svg>
        </div>
      </div>`;

    for (const input of bodyEl.querySelectorAll('input[data-param]')) {
      input.addEventListener('change', () => {
        const val = Number(input.value);
        if (Number.isFinite(val)) {
          if (input.dataset.param === 'sd' && val <= 0) return;
          updateParams({ [input.dataset.param]: val });
        }
      });
    }
  }

  function renderTvm(params) {
    const p = { ...WIDGET_DEFAULTS.tvm, ...params };
    const fields = [
      ['n', 'N (Periods)', 'tvmn'],
      ['i', 'I% (Annual Rate)', 'tvmi'],
      ['pv', 'PV (Present Value)', 'tvmpv'],
      ['pmt', 'PMT (Payment)', 'tvmpmt'],
      ['fv', 'FV (Future Value)', 'tvmfv'],
      ['ppy', 'P/Y (Payments/Yr)', null],
      ['cpy', 'C/Y (Compounding/Yr)', null],
    ];
    bodyEl.innerHTML = `
      <div class="widget-tvm">
        <h3>TVM Finance Solver</h3>
        <div class="widget-tvm-grid">
          ${fields.map(([key, label, cmd]) => `
            <div class="widget-tvm-row">
              <label>${label}</label>
              <input type="number" step="any" data-param="${key}" value="${p[key]}">
              ${cmd ? `<button type="button" data-tvm-solve="${key}" data-tvm-cmd="${cmd}">Solve</button>` : '<span></span>'}
            </div>
          `).join('')}
        </div>
      </div>`;

    for (const input of bodyEl.querySelectorAll('input[data-param]')) {
      input.addEventListener('change', () => {
        const val = Number(input.value);
        if (Number.isFinite(val)) updateParams({ [input.dataset.param]: val });
      });
    }
    for (const btn of bodyEl.querySelectorAll('[data-tvm-solve]')) {
      btn.addEventListener('click', () => {
        const target = btn.dataset.tvmSolve;
        const cmd = btn.dataset.tvmCmd;
        const order = ['n', 'i', 'pv', 'pmt', 'fv'].filter(k => k !== target);
        const args = [...order, 'ppy', 'cpy'].map(k => approximate(Number(p[k])));
        try {
          const result = calculateFinance(cmd, args);
          const value = Number(result.value.toFixed(4));
          updateParams({ [target]: value });
          setStatus(`Solved ${target.toUpperCase()} = ${value}`);
        } catch (error) {
          setStatus(error?.message || 'Unable to solve TVM.');
        }
      });
    }
  }


  function renderMatrix(params) {
    const p = { ...WIDGET_DEFAULTS.matrix, ...params };
    const n = p.size === 3 ? 3 : 2;
    const A = Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => Number(p.a?.[r]?.[c] ?? (r === c ? 1 : 0))));
    const b = Array.from({ length: n }, (_, r) => Number(p.b?.[r] ?? 0));
    const analysis = solveMatrixWidget(A, b);
    const esc = v => String(v ?? '—').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const detVal = esc(analysis.det);
    const traceVal = esc(analysis.trace);
    const solVal = esc(analysis.solutionLabel);

    const rowsHtml = Array.from({ length: n }, (_, r) => {
      const cells = Array.from({ length: n }, (_, c) =>
        `<input type="number" step="any" data-mat-a="${r},${c}" value="${A[r][c]}" aria-label="A[${r+1},${c+1}]">`
      ).join('');
      return `<div class="widget-matrix-row">${cells}<span class="widget-matrix-eq">|</span><input type="number" step="any" data-mat-b="${r}" value="${b[r]}" aria-label="b[${r+1}]"></div>`;
    }).join('');

    bodyEl.innerHTML = `
      <div class="widget-tvm">
        <div class="widget-controls">
          <label>Size
            <select data-mat-size aria-label="Matrix size">
              <option value="2"${n === 2 ? ' selected' : ''}>2 × 2</option>
              <option value="3"${n === 3 ? ' selected' : ''}>3 × 3</option>
            </select>
          </label>
        </div>
        <div class="widget-matrix-grid">${rowsHtml}</div>
        <div class="widget-stats">
          <span>det(A) = ${detVal}</span>
          <span>trace(A) = ${traceVal}</span>
          <span>x = ${solVal}</span>
        </div>
      </div>`;

    const commitMat = (nextSize, nextA, nextB) => {
      const baseA = WIDGET_DEFAULTS.matrix.a.map((row, r) => row.map((v, c) => nextA?.[r]?.[c] ?? p.a?.[r]?.[c] ?? v));
      const baseB = WIDGET_DEFAULTS.matrix.b.map((v, r) => nextB?.[r] ?? p.b?.[r] ?? v);
      updateParams({ size: nextSize, a: baseA, b: baseB });
    };
    bodyEl.querySelector('[data-mat-size]')?.addEventListener('change', e => {
      commitMat(Number(e.target.value), A, b);
    });
    for (const inp of bodyEl.querySelectorAll('[data-mat-a]')) {
      inp.addEventListener('change', () => {
        const [r, c] = inp.dataset.matA.split(',').map(Number);
        const nextA = A.map(row => [...row]);
        nextA[r][c] = Number(inp.value) || 0;
        commitMat(n, nextA, b);
      });
    }
    for (const inp of bodyEl.querySelectorAll('[data-mat-b]')) {
      inp.addEventListener('change', () => {
        const r = Number(inp.dataset.matB);
        const nextB = [...b];
        nextB[r] = Number(inp.value) || 0;
        commitMat(n, A, nextB);
      });
    }
    setStatus(`det(A) = ${detVal} · trace(A) = ${traceVal} · x = ${solVal}`);
  }

  function renderSavedList() {
    if (!savedListEl) return;
    if (!savedWidgets.length) {
      savedListEl.innerHTML = '<li class="widget-saved-empty">No saved custom widgets yet.</li>';
      return;
    }
    savedListEl.innerHTML = savedWidgets.map((item, idx) => `
      <li class="widget-saved-item">
        <span>${item.name} <small>(${item.label || 'Page'})</small></span>
        <span>
          <button type="button" data-saved-insert="${idx}">Insert</button>
          <button type="button" data-saved-delete="${idx}">Delete</button>
        </span>
      </li>
    `).join('');

    for (const btn of savedListEl.querySelectorAll('[data-saved-insert]')) {
      btn.addEventListener('click', () => {
        const item = savedWidgets[Number(btn.dataset.savedInsert)];
        if (item?.page) {
          insertPage?.(structuredClone(item.page));
          setStatus(`Inserted widget "${item.name}".`);
        }
      });
    }
    for (const btn of savedListEl.querySelectorAll('[data-saved-delete]')) {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.dataset.savedDelete);
        savedWidgets = savedWidgets.filter((_, i) => i !== idx);
        await writeSavedWidgetsAsync(savedWidgets);
        renderSavedList();
        setStatus('Deleted custom widget.');
      });
    }
  }

  async function saveCurrentAsWidget() {
    const rawName = saveNameInput?.value?.trim() || '';
    if (!rawName) { setStatus('Enter a name for the custom widget.'); saveNameInput?.focus(); return; }
    const problem = getCurrentProblem?.();
    const candidate = problem?.pages?.find(p => !p.widget) ?? { widget: current, history: [], ans: null };
    const pageCopy = structuredClone(candidate);
    const label = pageCopy.graph ? 'Graphs' : pageCopy.geometry ? 'Geometry' : pageCopy.sheet ? 'Spreadsheet'
      : pageCopy.data ? 'Data & Stats' : pageCopy.notes ? 'Notes' : pageCopy.python ? 'Python'
      : pageCopy.widget ? 'Widget' : 'Calculator';
    savedWidgets = [{ name: rawName.slice(0, 60), label, page: pageCopy }, ...savedWidgets.filter(w => w.name !== rawName)].slice(0, 24);
    await writeSavedWidgetsAsync(savedWidgets);
    if (saveNameInput) saveNameInput.value = '';
    renderSavedList();
    setStatus(`Saved "${rawName}" to local widgets.`);
  }

  for (const btn of kindButtons) {
    btn.addEventListener('click', () => selectKind(btn.dataset.widgetKind));
  }
  saveBtn?.addEventListener('click', () => { void saveCurrentAsWidget(); });

  return {
    render(data) {
      visible = Boolean(data);
      root.hidden = !visible;
      if (!visible) return;
      current = {
        kind: data.kind || 'quadratic',
        params: { ...(WIDGET_DEFAULTS[data.kind] ?? WIDGET_DEFAULTS.quadratic), ...(data.params ?? {}) },
      };
      for (const btn of kindButtons) {
        btn.setAttribute('aria-pressed', String(btn.dataset.widgetKind === current.kind));
      }
      if (current.kind === 'quadratic') renderQuadratic(current.params);
      else if (current.kind === 'unit-circle') renderUnitCircle(current.params);
      else if (current.kind === 'normal') renderNormal(current.params);
      else if (current.kind === 'tvm') renderTvm(current.params);
      else if (current.kind === 'matrix') renderMatrix(current.params);
      renderSavedList();
    },
    action(name) {
      if (name === 'reset') {
        selectKind(current.kind);
        setStatus('Widget reset to defaults.');
      } else if (name === 'refresh') {
        void readSavedWidgetsAsync().then(list => {
          savedWidgets = list;
          renderSavedList();
          setStatus('Refreshed saved widgets.');
        });
      } else if (name === 'save-custom') {
        void saveCurrentAsWidget();
      } else if (name.startsWith('kind:')) {
        selectKind(name.slice(5));
      }
    },
    focus() {
      root.querySelector('input, button')?.focus();
    },
  };
}

export function solveMatrixWidget(A, b, digits = 6) {
  const n = A.length;
  const matLit = '[' + A.map(r => r.map(v => Number.isFinite(v) ? String(v) : '0').join(',')).join(';') + ']';
  const bLit = '[' + b.map(v => Number.isFinite(v) ? String(v) : '0').join(';') + ']';
  const calcExact = (source) => {
    try {
      return calculate({ source, variables: {}, settings: { mode: 'exact' } }).result;
    } catch {
      return null;
    }
  };
  const detRes = calcExact(`det(${matLit})`);
  const traceRes = calcExact(`trace(${matLit})`);
  const rrefRes = calcExact(`rref(augment(${matLit}, ${bLit}))`);

  let status = 'error';
  let solutionLabel = 'Unable to solve';
  if (rrefRes?.type === 'matrix') {
    const isInconsistent = rrefRes.rows.some(row => {
      const coeffAllZero = row.slice(0, n).every(cell => isZeroVal(cell));
      return coeffAllZero && !isZeroVal(row[n]);
    });
    if (isInconsistent) {
      status = 'inconsistent';
      solutionLabel = 'No solution (inconsistent)';
    } else if (detRes && !isZeroVal(detRes)) {
      const simRes = calcExact(`simult(${matLit}, ${bLit})`);
      if (simRes) {
        status = 'unique';
        solutionLabel = format(simRes, digits);
      }
    } else {
      status = 'underdetermined';
      solutionLabel = `Infinitely many solutions (RREF: ${format(rrefRes, digits)})`;
    }
  }
  return {
    det: detRes ? format(detRes, digits) : '—',
    trace: traceRes ? format(traceRes, digits) : '—',
    status,
    solutionLabel,
  };
}
