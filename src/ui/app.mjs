import { hasStatCalculation, statCalculationFields } from '../statistics/stat-calculations.mjs';
import { hasNonlinearRegression } from '../statistics/nonlinear-regression.mjs';
import { hasInference, inferenceFields, inferenceDataFields, multipleRegressionFields } from '../statistics/inference.mjs';
import { createPythonWorkspace } from '../python/python-workspace.mjs';
import { createNotesWorkspace } from './notes-workspace.mjs';
import { createGeometryWorkspace } from './geometry-workspace.mjs';
import { createWidgetWorkspace } from './widget-workspace.mjs';
import { createProgramWorkspace } from './program-workspace.mjs';
import { createTutorSidebar } from './tutor-sidebar.mjs';
import { calculate, catalog, systemVariableError } from '../core/engine.mjs';
import { solveTvmField } from '../finance/finance.mjs';
import { convertUnitValue, unitCategories } from '../core/units.mjs';
import { controls } from '../core/controls.mjs';
import { activePaneOf, createSession, documentForFile, pageOf, pagePanes, problemOf, reduce } from '../core/session.mjs';
import { decodeDocument, decodeRecovery, encodeDocument, encodeRecovery, newDocument, pageEntry, storageKey } from '../core/documents.mjs';
import { deleteSavedFile, listSavedFiles, loadSavedFile, renameSavedFile, saveSavedFile } from '../core/file-library.mjs';
import { format } from '../core/values.mjs';
import { deriveSteps } from '../core/steps.mjs';
import { exportCalculatorLatex, exportCalculatorMarkdown, exportNotesLatex, exportNotesMarkdown, exportSvgAsPng, serializeSvgElement } from '../core/export-views.mjs';
import { mathDisplay } from './math-display.mjs';
import { calculatorMenu, documentMenu, insertMenu, pageApplications, trigMenu, inequalityMenu, templateMenu, symbolMenu, piMenu, graphMenu, graphAnalysis, distributionFields, sheetMenu, notesMenu, geometryMenu, widgetMenu, programMenu } from './menus.mjs';

import { calculatorDisplay, calculatorSpelling, correctCommandSpelling, expressionTokens, spellingReviewMessage, statementCommands } from './editor.mjs';
import { evaluateSheets, plotTypes } from '../spreadsheet/data.mjs';
import { createSheet, createDataWorkspace } from '../spreadsheet/data-workspace.mjs';
import { createGraphWorkspace } from '../graphs/graph-workspace.mjs';
import { activeTemplate, contextualTemplate, editMathText, mathClickSelection, paintMathEntry, spatialExpression, structuralDeletion, templateContext, templateIcon, templateRegions } from './templates.mjs';
import { graphWindow, validWindow } from '../graphs/graph.mjs';
import { emptyGraph3d } from '../graphs/graph3d.mjs';

const $ = id => document.getElementById(id);
const entry = $('entry'), history = $('history'), mirror = $('entry-mirror');
const distributionDialog = $('distribution-dialog');
const systemDialog = $('system-dialog');
const limitDialog = $('limit-dialog'), limitForm = $('limit-form');
const filesDialog = $('files-dialog'), filesSaveForm = $('files-save-form'), filesNameInput = $('files-name-input'), savedFilesList = $('saved-files-list'), filesStatus = $('files-status');
const sheet = createSheet($('sheet-page'), value => dispatch({ type: 'sheet', sheet: value }),
  axes => replaceContext('addPage', { data: axes }), {
    getFunctions: () => {
      const problem = state.document.problems[state.problem];
      const graphPg = problem?.pages.find(p => p.graph);
      return graphPg?.graph?.expressions ?? [];
    },
    setFunction: (index, expr) => {
      const problem = state.document.problems[state.problem];
      const gIdx = problem?.pages.findIndex(p => p.graph);
      if (gIdx < 0) return;
      const gPage = problem.pages[gIdx];
      const nextExprs = [...(gPage.graph.expressions ?? [])];
      while (nextExprs.length <= index) nextExprs.push('');
      nextExprs[index] = expr;
      const pages = problem.pages.map((p, i) => i === gIdx ? { ...p, graph: { ...p.graph, expressions: nextExprs } } : p);
      const problems = state.document.problems.map((pr, i) => i === state.problem ? { ...pr, pages } : pr);
      dispatch({ type: 'loadDocument', document: { ...state.document, problems }, problem: state.problem, page: state.page });
    },
  });
const dataPage = createDataWorkspace($('data-page'), data => dispatch({ type: 'data', data }));
const onSheet = () => Boolean(activePaneOf(pageOf(state)).sheet);
const python = createPythonWorkspace($('python-page'), source => dispatch({ type: 'python', source }), () => {
  const problem = problemOf(state);
  const vars = linkedData().variables;
  const modules = {};
  for (const [idx, pg] of problem.pages.entries()) {
    if (pg.python && idx !== state.page) {
      try { modules['page' + (idx + 1)] = compilePython(pg.python); } catch {}
    }
  }
  return {
    casVariables: vars,
    modules,
    onStoreList: (name, arr) => {
      const listVal = { type: 'list', items: arr.map(v => ({ type: 'approximate', value: v })) };
      const problems = state.document.problems.map((pr, i) =>
        i === state.problem ? { ...pr, variables: { ...pr.variables, [name]: listVal } } : pr);
      dispatch({ type: 'loadDocument', document: { ...state.document, problems }, problem: state.problem, page: state.page });
    },
  };
});
const onPython = () => Boolean(activePaneOf(pageOf(state)).python);
const notesPage = createNotesWorkspace($('notes-page'), {
  update: (notes, variables) => dispatch({ type: 'notes', notes, variables }),
  evaluateExpression: (source, overrideVars) => {
    try {
      const vars = overrideVars ?? problemOf(state).variables;
      const res = calculate({ source, variables: vars, prefs: state.document.settings });
      return { result: res.result, output: format(res.result, state.document.settings.digits), variables: res.variables };
    } catch (error) {
      return { error: error.message || 'Could not evaluate expression.' };
    }
  },
  renderMath: result => mathDisplay(result, state.document.settings.digits),
});
const onNotes = () => Boolean(activePaneOf(pageOf(state)).notes);
const geometryPage = createGeometryWorkspace($('geometry-page'), { update: geometry => dispatch({ type: 'geometry', geometry }) });
const onGeometry = () => Boolean(activePaneOf(pageOf(state)).geometry);
const widgetPage = createWidgetWorkspace($('widget-page'), {
  update: widget => dispatch({ type: 'widget', widget }),
  insertPage: customPage => replaceContext('addPage', { customPage }),
  getCurrentProblem: () => problemOf(state),
  sendToGraph: expr => {
    replaceContext('addPage', { graph: true });
    const g = pageOf(state).graph;
    if (g) dispatch({ type: 'graph', graph: { ...g, expressions: [expr, ...g.expressions.slice(1)] } });
  },
});
const onWidget = () => Boolean(activePaneOf(pageOf(state)).widget);
const programPage = createProgramWorkspace($('program-page'), {
  update: program => dispatch({ type: 'program', program }),
  storeVariable: (name, value) => dispatch({ type: 'storeVariable', name, value }),
  getVariables: () => problemOf(state).variables,
  getSettings: () => state.document.settings,
});
const onProgram = () => Boolean(activePaneOf(pageOf(state)).program);
const tutorSidebar = createTutorSidebar($('tutor-sidebar'), () => {
  const pane = activePaneOf(pageOf(state));
  return {
    appName: pageTitle(pane),
    angle: state.document.settings.angle,
    mode: state.document.settings.mode,
  };
}, cmd => {
  if (onPython()) { python.insert(cmd); return; }
  if (onSheet()) { sheet.insert(cmd, cmd.length); return; }
  dispatch({ type: 'insert', text: cmd, offset: cmd.length });
  focusEntry();
});
const onData = () => Boolean(activePaneOf(pageOf(state)).data);
const pageTitle = page => page.graph ? 'Graphs' : page.sheet ? 'Lists & Spreadsheet' : page.data ? 'Data & Statistics' : page.python ? 'Python' : page.notes ? 'Notes' : page.geometry ? 'Geometry' : page.widget ? 'Widget' : page.program ? 'Program Editor' : 'Calculator';
let lastVariables, lastSheets = [], lastPrefs, derived;
function linkedData() {
  const problem = problemOf(state), prefs = state.document.settings;
  const sheets = problem.pages.map((page, index) => page.sheet && [index, page.sheet]).filter(Boolean);
  if (lastVariables !== problem.variables || lastPrefs !== prefs || sheets.length !== lastSheets.length ||
      sheets.some(([index, sheet], i) => index !== lastSheets[i][0] || sheet !== lastSheets[i][1])) {
    derived = evaluateSheets(problem, prefs);
    lastVariables = problem.variables;
    lastSheets = sheets;
    lastPrefs = prefs;
  }
  return derived;
}
const onGraph = () => Boolean(activePaneOf(pageOf(state)).graph);
const graph = createGraphWorkspace($('graph-page'), data => dispatch({ type: 'graph', graph: data }));
const palette = $('catalog-dialog');
const menuPanel = $('menu-panel');
const pythonMenu = () => python.shell ? [{
  label: 'Tools', items: [
    { label: 'Rerun Last Program', action: 'python:run' },
    { label: 'Go to Python Editor', action: 'python:editor' },
    { label: 'Clear History', action: 'python:clear' },
    { label: 'Reinitialize Shell', action: 'python:reset' },
  ],
}] : [{
  label: 'Run', items: [
    { label: 'Run', action: 'python:run' },
    { label: 'Check Syntax & Save', action: 'python:check' },
    { label: 'Go to Shell', action: 'python:shell' },
  ],
}, {
  label: 'Builtins', items: [
    ...['print(', 'input(', 'range(', 'len(', 'min(', 'max(', 'sum(', 'sorted('].map(call => ({ label: call + '…)', action: 'python-emit:' + call })),
  ],
}, {
  label: 'Modules', items: [
    { label: 'import math', action: 'python-emit:import math\n' },
    { label: 'import random', action: 'python-emit:import random\n' },
    { label: 'import cmath', action: 'python-emit:import cmath\n' },
    { label: 'import ti_plotlib as plt', action: 'python-emit:import ti_plotlib as plt\n' },
    { label: 'import ti_draw', action: 'python-emit:import ti_draw\n' },
    { label: 'import ti_system', action: 'python-emit:import ti_system\n' },
    { label: 'import turtle', action: 'python-emit:import turtle\n' },
  ],
}];

const dataMenu = () => {
  const plot = activePaneOf(pageOf(state)).data ?? {};
  const listNames = Object.entries(linkedData().variables).filter(([, value]) => value.type === 'list').map(([name]) => name);
  const isBox = ['box', 'modified'].includes(dataPage.plotType);
  const showOutliers = plot.outliers !== undefined ? plot.outliers : dataPage.plotType === 'modified';
  return [
    { label: 'Plot Type', key: '1', items: Object.entries(plotTypes).map(([type, label]) => ({ label, action: 'plot-type:' + type })) },
    { label: 'Plot Properties', key: '2', items: [
      { label: 'Add X Variable', action: 'plot-axis:x' },
      { label: 'Add Y Variable', action: 'plot-axis:y' },
      { label: 'Remove X Variable', action: 'plot-remove:x' },
      { label: 'Remove Y Variable', action: 'plot-remove:y' },
      { label: 'Group / Color By', items: [
        { label: 'None', action: 'plot-group:' },
        ...listNames.map(name => ({ label: name, action: 'plot-group:' + name })),
      ] },
      { label: 'Frequency List', items: [
        { label: 'None', action: 'plot-frequency:' },
        ...listNames.map(name => ({ label: name, action: 'plot-frequency:' + name })),
      ] },
      ...(isBox ? [{ label: showOutliers ? 'Hide Outliers' : 'Show Outliers', action: 'plot-outliers' }] : []),
      ...(dataPage.plotType === 'histogram' ? [{ label: 'Histogram Properties', items: [
        { label: 'Histogram Scale', items: [['Frequency', 'count'], ['Percent', 'percent'], ['Density', 'density']]
          .map(([label, scale]) => ({ label, action: 'plot-scale:' + scale })) },
        { label: 'Bin Settings', action: 'plot-bins' },
      ] }] : []),
    ] },
    ...(['histogram', 'scatter', 'line'].includes(dataPage.plotType) ? [{
      label: 'Analyze', key: '4',
      items: dataPage.plotType === 'histogram' ? [
        { label: plot.density ? 'Hide Normal PDF' : 'Show Normal PDF', action: 'plot-toggle:density' },
        { label: 'Plot Function…', action: 'plot-fn' },
      ] : [
        { label: plot.movableLine?.active ? 'Remove Movable Line' : 'Add Movable Line', action: 'plot-movable' },
        { label: plot.movableLine?.showResiduals ? 'Hide Residual Squares' : 'Show Residual Squares', action: 'plot-residuals' },
        { label: 'Plot Function…', action: 'plot-fn' },
        { label: 'Regression', items: [
          { label: 'None', action: 'plot-regression:none' },
          { label: 'Linear (mx+b)', action: 'plot-regression:linear' },
          { label: 'Quadratic (ax²+bx+c)', action: 'plot-regression:quadratic' },
          { label: 'Cubic (ax³+bx²+cx+d)', action: 'plot-regression:cubic' },
          { label: 'Exponential (a·b^x)', action: 'plot-regression:exponential' },
          { label: 'Logarithmic (a+b·ln x)', action: 'plot-regression:logarithmic' },
          { label: 'Power (a·x^b)', action: 'plot-regression:power' },
          { label: 'Sinusoidal (a·sin(bx+c)+d)', action: 'plot-regression:sinusoidal' },
          { label: 'Median-Median Line', action: 'plot-regression:medmed' },
          { label: '3-Point Moving Average', action: 'plot-regression:moving' },
        ] },
      ],
    }] : []),
  ];
};

const native = globalThis.studyCASNative;
let nativeReady = false;
const post = (action, data = {}) => globalThis.webkit.messageHandlers.studyCAS.postMessage({ action, ...data });
const serializableMenu = items => items.map(item => {
  const children = item.items?.length ? serializableMenu(item.items) : undefined;
  const disabled = Boolean(item.unavailable) || Boolean(item.items && item.items.length === 0);
  const action = item.unavailable ? undefined : item.action ?? (item.command ? 'command:' + item.command : undefined);
  return { title: item.label, action, key: item.key, children, ...(disabled ? { disabled: true } : {}) };
});
if (native) {
  native.perform = action => named(action);
  native.updateMenus = context => {
    if (!nativeReady) return;
    const roots = context.graph ? graphMenu(context.graph) : context.sheet ? sheetMenu : context.data ? dataMenu() : context.python ? pythonMenu() : calculatorMenu;
    native.setMenus({ menus: serializableMenu(documentMenu), page: serializableMenu(roots), title: context.graph ? 'Graphs' : context.sheet ? 'Lists & Spreadsheet' : context.data ? 'Data & Statistics' : context.python ? 'Python' : context.notes ? 'Notes' : context.geometry ? 'Geometry' : context.widget ? 'Widget' : context.program ? 'Program Editor' : 'Calculator' });
  };
  nativeReady = true;
  native.updateMenus({});
}
let recoveryRevision = null, recoveryMessage = '', recoveryTimer, pendingRecovery;
const recovered = native ? {} : loadRecovery();
let state = { ...createSession(recovered.document), ...recovered };
state.input = calculatorSpelling(state.input);
let worker, timer, progressTimer, showCalculationProgress = false, sequence = 0;
let visibleHistory, visibleDigits, visibleBindings, shownTabs;
let workspacePageId = 0;
let paletteMode = 'catalog';
let menuName = '';
let activeSavedFile = '';
let menuStack = [];
let reviewingSpelling = false;
const editUndo = [], editRedo = [];

function loadRecovery() {
  try {
    // A new navigation starts a fresh document, even if the opener copied session storage.
    if (performance.getEntriesByType('navigation')[0]?.type === 'navigate') {
      sessionStorage.removeItem(storageKey);
      return {};
    }
    recoveryRevision = sessionStorage.getItem(storageKey);
    return recoveryRevision === null ? {} : decodeRecovery(recoveryRevision);
  } catch {
    recoveryMessage = 'Could not recover the browser document. Open a saved file to restore it.';
    return {};
  }
}

function flushRecovery() {
  clearTimeout(recoveryTimer);
  if (!pendingRecovery) return;
  const snapshot = pendingRecovery;
  pendingRecovery = null;
  try {
    const saved = encodeRecovery(snapshot);
    if (saved !== recoveryRevision) sessionStorage.setItem(storageKey, saved);
    recoveryRevision = saved;
    recoveryMessage = '';
  } catch {
    recoveryMessage = 'Could not save in this browser. Save a document file to keep your work.';
  }
  renderMessage();
}

function scheduleRecovery(previous) {
  if (native || (previous.document === state.document &&
      (state.inScratch || ['problem', 'page', 'input', 'start', 'end'].every(key => previous[key] === state[key])))) return;
  pendingRecovery = state.inScratch ? { ...state, ...pageEntry(state.document.problems[state.problem].pages[state.page]) } : state;
  clearTimeout(recoveryTimer);
  recoveryTimer = setTimeout(flushRecovery, 350);
}

const docUndoStack = [], docRedoStack = [];
function triggerDownload(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function dispatch(action) {
  const previous = state;
  state = reduce(state, action);
  if (previous.document !== state.document && !action.skipUndo) {
    docUndoStack.push({ document: previous.document, problem: previous.problem, page: previous.page });
    if (docUndoStack.length > 40) docUndoStack.shift();
    docRedoStack.length = 0;
  }
  if (!action.composing && previous.input !== state.input) {
    // The native input supplies caret and selection geometry for the mirror.
    // Canonical command names use the same source offsets in both layers.
    const input = calculatorSpelling(state.input);
    if (input !== state.input) state = { ...state, input };
  }
  const switchedPage = ['document', 'addPage', 'addProblem', 'scratch', 'page'].includes(action.type) ||
    action.type === 'closePage' && pageOf(previous) !== pageOf(state);
  if (switchedPage && (action.type === 'document' || pageOf(previous) !== pageOf(state))) workspacePageId++;
  if (action.type === 'start' || previous.input !== state.input) reviewingSpelling = Boolean(action.spellingReview);
  if (switchedPage || (action.type === 'resolve' && previous.input !== state.input)) {
    reviewingSpelling = false;
    editUndo.length = editRedo.length = 0;
  } else if (!action.fromUndo && previous.input !== state.input &&
      ['insert', 'input', 'delete'].includes(action.type)) {
    editUndo.push({ input: previous.input, start: previous.start, end: previous.end });
    if (editUndo.length > 100) editUndo.shift();
    editRedo.length = 0;
  }
  scheduleRecovery(previous);
  render(action.nativeSelection);
  const ap = activePaneOf(pageOf(state)); if (native) native.updateMenus({ graph: ap.graph, sheet: ap.sheet, data: ap.data, python: ap.python, notes: ap.notes, geometry: ap.geometry, widget: ap.widget, program: ap.program });
}

function undoEntry(redo) {
  const from = redo ? editRedo : editUndo;
  const to = redo ? editUndo : editRedo;
  const snapshot = from.pop();
  if (!snapshot) return;
  to.push({ input: state.input, start: state.start, end: state.end });
  dispatch({ type: 'input', ...snapshot, fromUndo: true });
  focusEntry();
}

function focusEntry() {
  if (onSheet()) { sheet.focus(); return; }
  if (onPython()) { python.focus(); return; }
  if (onNotes()) { notesPage.focus(); return; }
  if (onGeometry()) { geometryPage.focus(); return; }
  if (onWidget()) { widgetPage.focus(); return; }
  if (onProgram()) { programPage.focus(); return; }
  if (onData()) { dataPage.focus(); return; }
  if (onGraph()) { graph.focus(); return; }
  entry.focus({ preventScroll: true });
  entry.setSelectionRange(state.start, state.end);
  mirror.scrollLeft = entry.scrollLeft;
}

function drawHistory(rows, digits, variables, settings = state.document?.settings ?? {}) {
  const bindings = Object.keys(variables).sort().join('\0');
  const reusable = visibleHistory && visibleDigits === digits && visibleBindings === bindings;
  const appended = reusable && rows.length === visibleHistory.length + 1 &&
    visibleHistory.every((row, index) => row === rows[index]);
  const shifted = reusable && rows.length === visibleHistory.length && rows.length === 200 &&
    rows.slice(0, -1).every((row, index) => row === visibleHistory[index + 1]);
  if (shifted) {
    history.firstElementChild.remove();
    [...history.querySelectorAll('[data-pick]')].forEach((button, index) => { button.dataset.pick = index; });
  } else if (!appended) history.replaceChildren();
  const start = appended || shifted ? rows.length - 1 : 0;
  const fragment = document.createDocumentFragment();
  for (let index = start; index < rows.length; index++) {
    const row = rows[index];
    const line = document.createElement('div');
    line.className = 'calculation';
    for (const [side, value] of [row.source, format(row.result, digits)].entries()) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.pick = index * 2 + side;
      button.title = side ? format(row.result, 17) : row.source;
      button.setAttribute('aria-label', (side ? 'Recall result ' : 'Recall expression ') + value);
      if (side && value.length <= 180) {
        button.append(mathDisplay(row.result, digits, null, variables));
        const stepsList = deriveSteps(row.source, row.result, digits, variables, settings);
        if (stepsList.length) {
          const sBtn = document.createElement('span');
          sBtn.role = 'button';
          sBtn.tabIndex = 0;
          sBtn.className = 'steps-toggle';
          sBtn.textContent = 'Steps';
          const box = document.createElement('div');
          box.className = 'steps-box';
          box.hidden = true;
          for (const line of stepsList) {
            const p = document.createElement('div');
            p.textContent = line;
            box.append(p);
          }
          sBtn.onclick = e => { e.stopPropagation(); box.hidden = !box.hidden; sBtn.textContent = box.hidden ? 'Steps' : 'Hide'; };
          button.append(sBtn, box);
        }
      }
      else {
        const source = row.source.trim();
        if (!side && source.length <= 180 && templateRegions(source).length) {
          button.append(spatialExpression(source, -1, -1, variables));
        } else if (!side && source.length <= 180) {
          for (const token of expressionTokens(row.source, -1, variables)) {
            if (!token.bound) { button.append(token.display); continue; }
            const symbol = document.createElement('strong');
            symbol.textContent = token.display;
            button.append(symbol);
          }
        } else button.textContent = calculatorDisplay(value);
      }
      line.append(button);
    }
    fragment.append(line);
  }
  history.append(fragment);
  visibleBindings = bindings;
  history.scrollTop = history.scrollHeight;
}

let paintedInput, paintedCursor, paintedEnd, paintedGraph, paintedVariables;
const templatePreview = $('template-preview');
const mathRange = (element, attribute = 'data-math-slot') => element.getAttribute(attribute).split(':').map(Number);
const rootOfEntry = entry.closest('.entry-line');
const mac = /Mac|iPhone|iPad/.test(navigator.platform);
const calculatorModifier = event => event.ctrlKey || (mac && event.metaKey);

function selectMath(start, end = start) {
  dispatch({ type: 'selection', start, end });
  focusEntry();
}

templatePreview.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  event.preventDefault();
  selectMath(...mathClickSelection(event, state.input));
});

function drawTemplatePreview(variables) {
  const structured = !onGraph() && templateRegions(state.input).length > 0;
  rootOfEntry.classList.toggle('structured-entry', structured);
  templatePreview.hidden = !structured;
  if (structured) paintMathEntry(templatePreview, entry, variables);
  else if (templatePreview.firstChild) templatePreview.replaceChildren();
}

function moveSpatial(key) {
  if (templatePreview.hidden) return false;
  const { active, owner } = templateContext(state.input, state.start, state.end);
  const slots = [...templatePreview.querySelectorAll('[data-math-slot]')];
  const current = slots.findLast(slot => {
    const [start, end] = mathRange(slot);
    return state.start >= start && state.end <= end;
  });
  const direction = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1;
  const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
  if (horizontal) {
    if (!current) {
      if (!active || (direction < 0 ? state.start !== active.end : state.end !== active.start)) return false;
      const ordered = active.fields.toSorted((a, b) => a[0] - b[0]);
      const [start, end] = direction < 0 ? ordered.at(-1) : ordered[0];
      if (state.input.slice(start, end) === '□') selectMath(start, end);
      else selectMath(direction < 0 ? end : start);
      return true;
    }
    if (!owner) return false;
    const [start, end] = mathRange(current);
    if (state.start !== state.end && state.input.slice(state.start, state.end) !== '□') {
      selectMath(direction < 0 ? state.start : state.end);
      return true;
    }
    if (direction < 0 ? state.start > start : state.end < end) return false;
    const ordered = owner.fields.toSorted((a, b) => a[0] - b[0]);
    const i = ordered.findIndex(([left, right]) => left === start && right === end);
    if (i < 0) return false;
    const next = ordered[i + direction];
    if (!next) selectMath(direction < 0 ? owner.start : owner.end);
    else if (state.input.slice(...next) === '□') selectMath(...next);
    else selectMath(direction < 0 ? next[1] : next[0]);
    return true;
  }
  if (!current) return false;
  const center = rect => ({ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });
  const sourceRect = current.getBoundingClientRect();
  const origin = center(sourceRect);
  let closest, nearest = Infinity;
  for (const slot of slots) {
    if (slot === current || slot.contains(current)) continue;
    const rect = slot.getBoundingClientRect();
    const point = center(rect);
    if ((point.y - origin.y) * direction < 3) continue;
    const aligned = sourceRect.left <= rect.right && rect.left <= sourceRect.right;
    const distance = Math.hypot((point.x - origin.x) * (aligned ? 0.6 : 1.3), point.y - origin.y) + (aligned ? 0 : 14);
    if (distance < nearest) { closest = slot; nearest = distance; }
  }
  if (closest) {
    const [start, end] = mathRange(closest);
    if (state.input.slice(start, end) === '□') selectMath(start, end);
    else selectMath(end);
  }
  return true;
}

function drawExpression(variables) {
  if (paintedInput === state.input && paintedCursor === state.start && paintedEnd === state.end && paintedGraph === onGraph() && paintedVariables === variables) return;
  paintedVariables = variables;
  paintedGraph = onGraph();
  paintedInput = state.input;
  paintedCursor = state.start;
  paintedEnd = state.end;
  const fragment = document.createDocumentFragment();
  for (const { text, display, command, matched, active, bound } of expressionTokens(state.input, state.start, variables)) {
    if (!command && !matched && !bound && display === text) { fragment.append(text); continue; }
    const span = document.createElement('span');
    if (display !== text) {
      span.classList.add('input-glyph');
      span.dataset.source = text;
      const glyph = document.createElement('span');
      glyph.textContent = display;
      span.append(glyph);
    } else span.textContent = display;
    if (bound) span.classList.add('bound-symbol');
    if (command) span.classList.add('recognized-command');
    if (matched) span.classList.add('matching-bracket');
    if (active) span.classList.add('active-command');
    fragment.append(span);
  }
  mirror.replaceChildren(fragment);
  drawTemplatePreview(variables);
  mirror.scrollLeft = entry.scrollLeft;
}

function drawTabs() {
  const tabs = $('pages');
  tabs.replaceChildren();
  for (const [problem, item] of state.document.problems.entries()) {
    for (const [page, content] of item.pages.entries()) {
      const tab = document.createElement('div');
      tab.className = 'page-tab';
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.page = problem + ',' + page;
      button.textContent = (problem + 1) + '.' + (page + 1) + ' ' + pageTitle(content);
      const selected = !state.inScratch && problem === state.problem && page === state.page;
      button.setAttribute('aria-pressed', String(selected));
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'close-page';
      close.dataset.closePage = button.dataset.page;
      close.textContent = '×';
      close.setAttribute('aria-label', 'Close page ' + button.textContent);
      close.title = item.pages.length === 1 ? 'Close page and open a blank Calculator' : 'Close page';
      tab.append(button, close);
      tabs.append(tab);
    }
  }
  if (state.inScratch) {
    const button = document.createElement('button');
    button.dataset.action = 'scratch';
    button.setAttribute('aria-pressed', 'true');
    button.textContent = 'Scratchpad';
    tabs.append(button);
  }
  for (const [action, direction] of [['previous-page', -1], ['next-page', 1]]) {
    document.querySelector('.page-step[data-action="' + action + '"]').disabled = !adjacentPage(direction);
  }
}

function adjacentPage(direction) {
  if (state.inScratch) return null;
  const problems = state.document.problems;
  const page = state.page + direction;
  if (page >= 0 && page < problems[state.problem].pages.length) return { problem: state.problem, page };
  const problem = state.problem + direction;
  if (!problems[problem]) return null;
  return { problem, page: direction < 0 ? problems[problem].pages.length - 1 : 0 };
}

function renderMessage() {
  $('message').textContent = reviewingSpelling ? spellingReviewMessage
    : state.error || (state.pending ? (showCalculationProgress ? 'Calculating… Esc cancels.' : '') : recoveryMessage || state.notice);
}

const paneAppKey = p => p.graph ? 'graph' : p.sheet ? 'sheet' : p.data ? 'data' : p.python ? 'python' : p.notes ? 'notes' : p.geometry ? 'geometry' : p.widget ? 'widget' : p.program ? 'program' : 'calculator';
const paperEl = document.querySelector('.paper');
const paneElements = {
  calculator: $('calculator-page'), graph: $('graph-page'), sheet: $('sheet-page'), data: $('data-page'),
  python: $('python-page'), notes: $('notes-page'), geometry: $('geometry-page'), widget: $('widget-page'), program: $('program-page'),
};

function render(nativeSelection = false) {
  const page = pageOf(state), settings = state.document.settings;
  const panes = state.inScratch ? [page] : pagePanes(page);
  const activeIdx = state.inScratch ? 0 : (page.activePane ?? 0);
  const activePane = panes[activeIdx] ?? panes[0];
  const layout = state.inScratch ? 'single' : (page.layout ?? 'single');
  const isSplit = layout !== 'single' && panes.length > 1;
  paperEl.classList.toggle('paper-split', isSplit);
  for (const cls of ['paper-layout-split-h', 'paper-layout-split-v', 'paper-layout-grid-2x2']) {
    paperEl.classList.toggle(cls, isSplit && cls === 'paper-layout-' + layout);
  }
  const calcPane = panes.find(p => paneAppKey(p) === 'calculator');
  const calculator = Boolean(calcPane);
  const angle = { radian: 'RAD', degree: 'DEG', gradian: 'GRAD' }[settings.angle];
  $('page-title').textContent = state.inScratch ? 'Scratchpad · Calculate' : (isSplit ? panes.map(pageTitle).join(' | ') : pageTitle(activePane));
  $('page-indicator').textContent = state.inScratch ? 'Scratchpad' : (state.problem + 1) + '.' + (state.page + 1) + (isSplit ? ' [Pane ' + (activeIdx + 1) + '/' + panes.length + ']' : '');
  $('calc-mode').textContent = { auto: 'Auto', exact: 'Exact', approximate: 'Approx' }[settings.mode];
  $('angle-mode').textContent = angle;
  $('settings-status').textContent = state.inScratch ? 'Scratchpad' : 'Problem ' + (state.problem + 1) + ' · Page ' + (state.page + 1);
  renderMessage();
  $('undo-spelling').hidden = !reviewingSpelling;
  $('calculator-page').hidden = !calculator;
  $('entry-form').hidden = history.hidden = !calculator;
  if (entry.value !== state.input) entry.value = state.input;
  if (!nativeSelection && (entry.selectionStart !== state.start || entry.selectionEnd !== state.end)) {
    entry.setSelectionRange(state.start, state.end);
  }
  entry.setAttribute('aria-invalid', String(Boolean(state.error)));
  const linked = linkedData(), { variables } = linked;
  if (calculator) drawExpression(variables);
  if (calculator) {
    if (visibleHistory !== calcPane.history || visibleDigits !== settings.digits) {
      drawHistory(calcPane.history, settings.digits, variables, settings);
      visibleHistory = calcPane.history;
      visibleDigits = settings.digits;
    }
    const selected = history.querySelector('[aria-pressed="true"]');
    const next = history.querySelector('[data-pick="' + state.picked + '"]');
    if (selected !== next) {
      selected?.setAttribute('aria-pressed', 'false');
      next?.setAttribute('aria-pressed', 'true');
      if (next) next.scrollIntoView({ block: 'nearest', container: 'nearest' });
    }
  }
  const findPane = key => panes.find(p => paneAppKey(p) === key);
  graph.render(findPane('graph')?.graph, variables, settings, workspacePageId);
  sheet.render(findPane('sheet')?.sheet, linked, settings, state.page);
  dataPage.render(findPane('data')?.data, variables, settings);
  python.render(findPane('python')?.python, workspacePageId);
  notesPage.render(findPane('notes')?.notes);
  geometryPage.render(findPane('geometry')?.geometry);
  widgetPage.render(findPane('widget')?.widget);
  programPage.render(findPane('program')?.program);
  for (const el of Object.values(paneElements)) {
    if (!el) continue;
    el.classList.remove('pane-active');
    el.style.order = '';
    delete el.dataset.paneIndex;
  }
  if (isSplit) {
    panes.forEach((p, idx) => {
      const el = paneElements[paneAppKey(p)];
      if (!el) return;
      el.style.order = String(idx);
      el.dataset.paneIndex = String(idx);
      if (idx === activeIdx) el.classList.add('pane-active');
    });
  }
  const tabs = state.document.problems.map(item => item.pages.map(pageTitle).join('|')).join(',') +
    ';' + state.problem + '.' + state.page + ';' + state.inScratch;
  if (tabs !== shownTabs) {
    drawTabs();
    shownTabs = tabs;
  }
  for (const key of ['ctrl', 'shift']) $('key-' + key).setAttribute('aria-pressed', String(state.latch === key || $('key-' + key).classList.contains('keyboard-pressed')));
}

function clearCalculationTimers() {
  clearTimeout(timer);
  clearTimeout(progressTimer);
  showCalculationProgress = false;
}

function stopWorker() {
  if (native && state.pending) post('cancel');
  worker?.terminate();
  worker = null;
  clearCalculationTimers();
}

function prepareWorker() {
  if (worker) return worker;
  const prepared = new Worker(new URL('./src/core/worker.mjs', document.baseURI), { type: 'module' });
  worker = prepared;
  prepared.onmessage = ({ data }) => receiveResult(data);
  prepared.onerror = () => {
    if (worker !== prepared) return;
    const calculating = Boolean(state.pending);
    stopWorker();
    if (calculating) dispatch({ type: 'cancel', message: 'Calculation worker failed.' });
  };
  return prepared;
}

function receiveResult(data) {
  if (state.pending?.id !== data.id) return;
  clearCalculationTimers();
  dispatch({ type: 'resolve', response: data });
}

function evaluate(forceApproximate = false) {
  if (state.picked >= 0) {
    const row = pageOf(state).history[Math.floor(state.picked / 2)];
    insert(state.picked % 2 ? format(row.result, 17, 0, true) : row.source);
    return;
  }
  if (!state.input.trim() || state.pending) return;
  const linked = linkedData();
  const corrected = correctCommandSpelling(state.input, linked.variables);
  if (corrected) {
    dispatch({ type: 'input', input: corrected, start: corrected.length, spellingReview: true });
    focusEntry();
    return;
  }
  const ignoredSlots = new Set();
  function findOptionalSlots(start, end) {
    for (const { kind, fields } of templateRegions(state.input, start, end)) {
      if (kind === 'limit' && fields.length === 4 && state.input.slice(...fields[3]).trim() === '□') {
        ignoredSlots.add(state.input.indexOf('□', fields[3][0]));
      }
      for (const [left, right] of fields) if (left < right) findOptionalSlots(left, right);
    }
  }
  if (state.input.includes('□')) findOptionalSlots(0, state.input.length);
  const required = state.input.replace(/∫\[□,□\]/g, '∫     ');
  let slot = required.indexOf('□');
  while (ignoredSlots.has(slot)) slot = required.indexOf('□', slot + 1);
  if (slot >= 0) {
    dispatch({ type: 'cancel', message: 'Fill each template field before calculating.' });
    dispatch({ type: 'selection', start: slot, end: slot + 1 });
    focusEntry();
    return;
  }
  const source = calculatorSpelling(state.input);
  if (source !== state.input) dispatch({ type: 'input', input: source, start: state.start, end: state.end, fromUndo: true });
  const pending = { id: ++sequence, source, forceApproximate, linkedLists: [...linked.owners.keys()] };
  try {
    dispatch({ type: 'start', pending });
    const request = { ...pending, ans: pageOf(state).ans, variables: linked.variables, settings: state.document.settings };
    if (native) post('calculate', { payload: JSON.stringify(request) });
    else prepareWorker().postMessage(request);
    progressTimer = setTimeout(() => {
      if (state.pending?.id !== pending.id) return;
      showCalculationProgress = true;
      renderMessage();
    }, 120);
    timer = setTimeout(() => {
      stopWorker();
      dispatch({ type: 'cancel', message: 'Calculation timed out.' });
    }, 3000);
  } catch (error) {
    stopWorker();
    dispatch({ type: 'cancel', message: 'Could not start calculation. ' + error.message });
  }
}

function insert(text, offset = text.length) {
  if (onPython()) {
    const spelling = { '×': '*', '÷': '/', '−': '-', '²': '**2', '≤': '<=', '≥': '>=', '≠': '!=' }[text];
    python.insert(spelling ?? text, spelling === undefined ? offset : spelling.length);
    return;
  }
  if (onSheet()) { sheet.insert(text, offset ?? text.length); return; }
  if (onData() || onPython() || onNotes() || onGeometry()) return;
  if (onGraph()) { graph.insert(text, offset); return; }
  const edit = editMathText(state.input, state.start, state.end, text, offset);
  if (edit.skip) dispatch({ type: 'move', direction: 1 });
  else dispatch({ type: 'insert', ...edit });
  focusEntry();
}

function insertContextualTemplate(kind) {
  if (onPython()) {
    if (kind === 'power' || kind === 'power-base') python.insert('**');
    else if (kind === 'fraction') python.insert('/');
    return;
  }
  if (onData()) return;
  if (onSheet()) {
    const text = { fraction: '()/()', power: '^()', 'power-base': '^()' }[kind];
    if (text) sheet.insert(text, kind === 'fraction' ? 1 : 2);
    return;
  }
  if (onGraph()) { graph.insertTemplate(kind); return; }
  const next = contextualTemplate(state.input, state.start, state.end, kind === 'fraction' ? 'fraction' : 'power');
  if (next.input.length > 2048) { dispatch({ type: 'cancel', message: 'Entry exceeds 2048 characters.' }); return; }
  dispatch({ type: 'input', ...next });
  focusEntry();
}

function browseHistory(direction) {
  const end = pageOf(state).history.length * 2 - 1;
  const index = state.picked < 0 ? (direction < 0 ? end : -1) : Math.max(0, state.picked + direction);
  dispatch({ type: 'pick', index: index > end ? -1 : index });
}

function catalogEntries() {
  const query = $('filter').value.toLowerCase();
  const commands = paletteMode === 'variables' ? Object.keys(linkedData().variables).sort()
    : [...catalog, ...statementCommands].sort((a, b) => a.localeCompare(b));
  $('commands').replaceChildren();
  const rank = name => { const lower = name.toLowerCase(); return lower === query ? 0 : lower.startsWith(query) ? 1 : 2; };
  const filtered = query ? commands.filter(name => name.toLowerCase().includes(query)).sort((a, b) => rank(a) - rank(b)) : commands;
  for (const name of filtered) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.command = name;
    button.textContent = name + (paletteMode === 'catalog' && !statementCommands.includes(name) ? '( )' : '');
    $('commands').append(button);
  }
  if (!$('commands').firstElementChild) $('commands').textContent = 'No matching entries';
}

function showPalette(mode) {
  paletteMode = mode;
  palette.querySelector('h2').textContent = mode === 'variables' ? 'Variables' : 'Catalog';
  $('filter').value = '';
  catalogEntries();
  palette.showModal();
  $('filter').focus();
}

function replaceContext(type, fields = {}) {
  if (state.pending) stopWorker();
  dispatch({ type, ...fields });
  focusEntry();
}

function closeDocumentPage(problem, page) {
  if (state.pending && !state.inScratch && problem === state.problem && page === state.page) stopWorker();
  closeMenu();
  dispatch({ type: 'closePage', problem, page });
  focusEntry();
}

function closeMenu() {
  menuPanel.hidden = true;
  menuName = '';
  menuStack = [];
}

function fitPalette() {
  if (menuName !== 'template-menu') return;
  const icons = [...menuPanel.querySelectorAll('button > math')];
  for (const icon of icons) icon.style.transform = '';
  const frames = icons.map(icon => {
    const tile = icon.parentElement.getBoundingClientRect();
    const shape = icon.getBoundingClientRect();
    const boxes = [shape, ...[...icon.querySelectorAll('*')].map(part => part.getBoundingClientRect()).filter(rect => rect.width)];
    const left = Math.min(...boxes.map(rect => rect.left));
    const right = Math.max(...boxes.map(rect => rect.right));
    const top = Math.min(...boxes.map(rect => rect.top));
    const bottom = Math.max(...boxes.map(rect => rect.bottom));
    const scale = Math.min(1, (tile.width - 13) / Math.max(1, right - left), (tile.height - 13) / Math.max(1, bottom - top));
    const dx = tile.left + tile.width / 2 - (shape.x + shape.width / 2) - ((left + right) / 2 - shape.x - shape.width / 2) * scale;
    const dy = tile.top + tile.height / 2 - (shape.y + shape.height / 2) - ((top + bottom) / 2 - shape.y - shape.height / 2) * scale;
    return 'translate(' + dx + 'px,' + dy + 'px) scale(' + scale + ')';
  });
  icons.forEach((icon, index) => { icon.style.transform = frames[index]; });
}
new ResizeObserver(fitPalette).observe(menuPanel);

function drawMenu(previousBranch) {
  let previousButton;
  menuPanel.replaceChildren();
  menuPanel.dataset.depth = menuStack.length;
  menuPanel.classList.toggle('template-palette', menuName === 'template-menu');
  menuPanel.classList.toggle('pi-palette', menuName === 'pi-menu');
  menuPanel.classList.toggle('document-menu', menuName === 'file-menu');
  menuPanel.setAttribute('aria-label', menuStack.at(-1).label);
  for (const [depth, { label, items }] of menuStack.entries()) {
    const active = depth === menuStack.length - 1;
    const column = document.createElement('div');
    column.className = 'menu-column';
    if (active) column.classList.add('menu-active');
    const header = document.createElement('header');
    header.textContent = label;
    column.append(header);
    const list = document.createElement('div');
    list.className = 'menu-items';
    if (active && depth > 0) {
      const back = document.createElement('button');
      back.type = 'button';
      back.textContent = '‹  ' + menuStack[depth - 1].label;
      back.dataset.action = 'menu-back';
      list.append(back);
    }
    for (const item of items) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = (item.key ? item.key + ' ' : '') + item.label;
      button.setAttribute('aria-label', button.textContent);
      if (item.icon) {
        button.title = item.label;
        button.replaceChildren(templateIcon(item.icon));
      }
      if (active && item === previousBranch) previousButton = button;
      if (item.items) button.classList.add('submenu');
      button.disabled = item.unavailable || (item.action === 'undo' && !state.undo);
      if (item.action === 'previous-page' || item.action === 'next-page') {
        button.disabled = !adjacentPage(item.action === 'previous-page' ? -1 : 1);
      }
      if (item === menuStack[depth + 1]) button.classList.add('selected-menu-branch');
      if (!active) button.tabIndex = -1;
      button.addEventListener('click', event => {
        event.stopPropagation();
        if (item.items) {
          menuStack.splice(depth + 1, menuStack.length, item);
          drawMenu();
        } else {
          closeMenu();
          if (item.command) insertCommand(item.command);
          else named(item.action);
        }
      });
      if (item.key) button.dataset.shortcut = item.key;
      list.append(button);
    }
    column.append(list);
    menuPanel.append(column);
  }
  const focus = previousButton ?? menuPanel.querySelector('.menu-active button:not([disabled]):not([data-action="menu-back"])') ??
    menuPanel.querySelector('.menu-active button');
  fitPalette();
  focus?.focus({ preventScroll: true });
}

function openMenu(name, label, items) {
  if (menuName === name) { closeMenu(); focusEntry(); return; }
  syncEntrySelection();
  menuName = name;
  menuStack = [{ label, items }];
  $('large-menu-host').append(menuPanel);
  menuPanel.hidden = false;
  drawMenu();
}

function useMenuKey(key) {
  if (!menuName) return false;
  if (key === 'Escape') { closeMenu(); focusEntry(); return true; }
  if (['template-menu', 'pi-menu'].includes(menuName) && /^Arrow/.test(key)) {
    const list = menuPanel.querySelector('.menu-items');
    const buttons = [...list.querySelectorAll('button')];
    const columns = getComputedStyle(list).gridTemplateColumns.split(' ').length;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[key];
    buttons[(buttons.indexOf(document.activeElement) + step + buttons.length) % buttons.length]?.focus();
    return true;
  }
  if (key === 'ArrowLeft' || key === 'Backspace') { named('menu-back'); return true; }
  if (/^[0-9a-z]$/i.test(key)) {
    menuPanel.querySelector(`.menu-active [data-shortcut="${key.toUpperCase()}"]:not([disabled])`)?.click();

    return true;
  }
  if (key === 'Enter' || key === 'ArrowRight') {
    if (menuPanel.contains(document.activeElement)) document.activeElement.click();
    return true;
  }
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    const buttons = [...menuPanel.querySelectorAll('.menu-active button:not([disabled])')].filter(button => button.getClientRects().length);
    const current = buttons.indexOf(document.activeElement);
    const next = current === -1 ? (key === 'ArrowDown' ? 0 : buttons.length - 1)
      : (current + (key === 'ArrowDown' ? 1 : buttons.length - 1)) % buttons.length;
    buttons[next]?.focus();
    return true;
  }
  if (key === 'Tab') return useMenuKey('ArrowDown');
  return false;
}

function templateField(backward) {
  if (!backward && state.start === state.end && state.input[state.end] === ')') {
    const parts = expressionTokens(state.input, state.end);
    const open = parts.find(part => part.matched && part.text === '(');
    if (open && state.input[open.at - 1] === '^') {
      dispatch({ type: 'move', direction: 1 });
      focusEntry();
      return true;
    }
  }
  const { owner: template } = templateContext(state.input, state.start, state.end);
  if (template) {
    const fields = template.fields.toSorted((a, b) => a[0] - b[0]);
    const index = fields.findIndex(([start, end]) => state.start >= start && state.end <= end);
    const next = index < 0 ? null : fields[index + (backward ? -1 : 1)];
    if (next) { selectMath(...next); return true; }
  }
  const slot = backward ? (state.start > 0 ? state.input.lastIndexOf('□', state.start - 1) : -1)
    : state.input.indexOf('□', state.end);
  if (slot < 0) return false;
  dispatch({ type: 'selection', start: slot, end: slot + 1 });
  focusEntry();
  return true;
}

function moveSystemRow(direction) {
  const template = activeTemplate(state.input, state.start);
  if (template?.kind !== 'system') return false;
  const row = template.fields.findIndex(([start, end]) => state.start >= start && state.start <= end);
  if (row < 0) return false;
  const next = template.fields[row + direction];
  if (next) {
    const [start, end] = next;
    dispatch({ type: 'selection', start, end });
    focusEntry();
  }
  return true;
}

function deleteEntry(forward = false) {
  if (state.picked < 0) {
    const removed = structuralDeletion(state.input, state.start, state.end, forward);
    if (removed) { dispatch({ type: 'input', ...removed }); focusEntry(); return; }
  }
  if (state.picked < 0 && !templatePreview.hidden) {
    const template = activeTemplate(state.input, state.start);
    const field = template?.fields.find(([start, end]) => state.start >= start && state.end <= end);
    const horizontal = forward ? 'ArrowRight' : 'ArrowLeft';
    if (field) {
      const [start, end] = field;
      const collapsed = state.start === state.end;
      if (!collapsed && state.input.slice(state.start, state.end) === '□') {
        moveSpatial(horizontal);
        return;
      }
      if (collapsed && (forward ? state.end === end : state.start === start) && moveSpatial(horizontal)) return;
      const deletionStart = collapsed && !forward ? state.start - 1 : state.start;
      const deletionEnd = collapsed && forward ? state.end + 1 : state.end;
      if (deletionStart === start && deletionEnd === end && state.input.slice(start, end) !== '□') {
        const input = state.input.slice(0, start) + '□' + state.input.slice(end);
        dispatch({ type: 'input', input, start, end: start + 1 });
        focusEntry();
        return;
      }
    } else if (moveSpatial(horizontal)) return;
  }
  dispatch({ type: 'delete', forward });
  focusEntry();
}

function escape() {
  if (menuName) { closeMenu(); focusEntry(); return; }
  if (state.pending) {
    stopWorker();
    dispatch({ type: 'cancel', message: 'Calculation cancelled.' });
  } else dispatch({ type: 'cancel' });
  focusEntry();
}

function insertCommand(name) {
  if (['sqrt', 'root'].includes(name.toLowerCase())) {
    named('template:' + name.toLowerCase());
    return;
  }
  const selected = state.input.slice(state.start, state.end);
  const content = selected === '□' || onGraph() ? '' : selected;
  insert(name + '(' + content + ')', name.length + content.length + 1);
}

function distributionWizard(name) {
  if (onGraph() || (onSheet() && !hasInference(name) && !hasNonlinearRegression(name))) { insertCommand(name); return; }
  distributionDialog.querySelector('h2').textContent = { invBinom: 'Num Successes', invBinomN: 'Num Trials' }[name] ?? statCalculationFields[name]?.title ?? name;
  distributionDialog.dataset.command = name;
  const fields = $('distribution-fields');
  fields.replaceChildren();
  const argumentsPane = document.createElement('div');
  argumentsPane.className = 'distribution-arguments';
  const renderArguments = specification => {
    argumentsPane.replaceChildren();
    for (const [i, [label, initial, hidden]] of specification.entries()) {
      const row = document.createElement('label');
      const input = document.createElement('input');
      input.name = 'arg' + i;
      if (hidden) input.type = 'hidden';
      input.required = initial === undefined;
      input.maxLength = 2048;
      input.value = initial ?? '';
      input.autocomplete = 'off';
      input.spellcheck = false;
      if (hidden) argumentsPane.append(input);
      else { row.append(label, input); argumentsPane.append(row); }
    }
  };
  if (Object.hasOwn(inferenceDataFields, name)) {
    const label = document.createElement('label'), mode = document.createElement('select');
    const regression = name === 'LinRegtIntervals';
    mode.add(new Option(regression ? 'Slope' : 'Stats', 'stats'));
    mode.add(new Option(regression ? 'Response' : 'Data', 'data'));
    mode.addEventListener('change', () => renderArguments(mode.value === 'data' ? inferenceDataFields[name] : distributionFields[name]));
    label.append('Input', mode);
    fields.append(label);
  }
  if (name.startsWith('MultReg')) {
    const label = document.createElement('label'), count = document.createElement('input');
    count.type = 'number';
    count.min = '1';
    count.max = '10';
    count.value = '2';
    count.required = true;
    count.addEventListener('change', () => {
      if (count.checkValidity()) renderArguments(multipleRegressionFields(name, count.valueAsNumber));
    });
    label.append('Number of predictors', count);
    fields.append(label);
  }
  renderArguments(distributionFields[name]);
  fields.append(argumentsPane);
  if (onSheet()) {
    const label = document.createElement('label'), destination = document.createElement('input');
    destination.name = 'destination';
    destination.required = true;
    destination.value = sheet.firstFreePair();
    destination.addEventListener('input', () => destination.setCustomValidity(''));
    label.append('1st Result', destination);
    fields.append(label);
  }
  if (name.startsWith('invBinom')) {
    const result = document.createElement('label');
    result.className = 'distribution-form-choice';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.name = 'matrixForm';
    result.append(checkbox, 'Matrix form');
    fields.append(result);
  }
  distributionDialog.showModal();
}

const systemVariables = ['x', 'y', 'z', 'w', 't', 'u', 'v', 's', 'r', 'p', 'q', 'k'];
function systemWizard(command) {
  systemDialog.dataset.command = command;
  const form = $('system-form');
  form.querySelector('h2').textContent = command === 'solve'
    ? 'Solve a System of Equations' : 'Solve a System of Linear Equations';
  previousEquationCount = 2;
  form.elements.equations.value = '2';
  form.elements.variables.value = 'x,y';
  form.elements.variables.setCustomValidity('');
  systemDialog.showModal();
  form.elements.equations.focus();
  form.elements.equations.select();
}


function openMatrixCreator() {
  let dialog = document.getElementById('matrix-creator-dialog');
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = 'matrix-creator-dialog';
    dialog.className = 'matrix-creator-dialog';
    dialog.setAttribute('aria-label', 'Create Matrix');
    document.body.append(dialog);
  }
  let rows = 2, cols = 2;
  const renderGrid = () => {
    const form = document.createElement('form');
    form.method = 'dialog';
    const title = document.createElement('h2');
    title.textContent = 'Create Matrix';
    const dims = document.createElement('div');
    dims.className = 'matrix-dims';
    const rInput = document.createElement('input');
    rInput.type = 'number'; rInput.min = '1'; rInput.max = '8'; rInput.value = String(rows);
    rInput.setAttribute('aria-label', 'Rows');
    const cInput = document.createElement('input');
    cInput.type = 'number'; cInput.min = '1'; cInput.max = '8'; cInput.value = String(cols);
    cInput.setAttribute('aria-label', 'Columns');
    const rLab = document.createElement('label'); rLab.textContent = 'Rows '; rLab.append(rInput);
    const cLab = document.createElement('label'); cLab.textContent = 'Cols '; cLab.append(cInput);
    dims.append(rLab, cLab);

    const grid = document.createElement('div');
    grid.className = 'matrix-grid';
    const rebuildCells = () => {
      rows = Math.max(1, Math.min(8, Number(rInput.value) || 2));
      cols = Math.max(1, Math.min(8, Number(cInput.value) || 2));
      grid.style.gridTemplateColumns = `repeat(${cols}, minmax(48px, 1fr))`;
      grid.replaceChildren();
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cell = document.createElement('input');
          cell.type = 'text';
          cell.value = '0';
          cell.dataset.r = String(r);
          cell.dataset.c = String(c);
          cell.setAttribute('aria-label', `Row ${r + 1} Column ${c + 1}`);
          grid.append(cell);
        }
      }
    };
    rInput.onchange = rebuildCells;
    cInput.onchange = rebuildCells;
    rebuildCells();

    const actions = document.createElement('div');
    actions.className = 'dialog-actions';
    const cancel = document.createElement('button');
    cancel.type = 'button'; cancel.textContent = 'Cancel';
    cancel.onclick = () => dialog.close();
    const ok = document.createElement('button');
    ok.type = 'submit'; ok.textContent = 'Insert';
    actions.append(cancel, ok);

    form.append(title, dims, grid, actions);
    form.onsubmit = e => {
      e.preventDefault();
      const cells = [...grid.querySelectorAll('input')];
      const matrixRows = [];
      for (let r = 0; r < rows; r++) {
        const rowVals = [];
        for (let c = 0; c < cols; c++) {
          const val = cells[r * cols + c]?.value.trim() || '0';
          rowVals.push(val);
        }
        matrixRows.push(rowVals.join(','));
      }
      const expr = '[' + matrixRows.join(';') + ']';
      dialog.close();
      if (onSheet()) { sheet.insert(expr, expr.length); return; }
      dispatch({ type: 'insert', text: expr, offset: expr.length });
      focusEntry();
    };
    dialog.replaceChildren(form);
  };
  renderGrid();
  dialog.showModal();
  dialog.querySelector('.matrix-grid input')?.select();
}


function openTvmSolver() {
  let dialog = document.getElementById('tvm-solver-dialog');
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = 'tvm-solver-dialog';
    dialog.className = 'tvm-solver-dialog';
    dialog.setAttribute('aria-label', 'TVM Solver');
    document.body.append(dialog);
  }
  const fields = [
    ['n', 'N', '60', true],
    ['i', 'I(%)', '5', true],
    ['pv', 'PV', '10000', true],
    ['pmt', 'PMT', '0', true],
    ['fv', 'FV', '0', true],
    ['ppy', 'P/Y', '12', false],
    ['cpy', 'C/Y', '12', false],
  ];
  const form = document.createElement('form');
  form.method = 'dialog';
  const title = document.createElement('h2');
  title.textContent = 'Finance TVM Solver';
  const status = document.createElement('output');
  status.setAttribute('role', 'status');
  const inputs = {};
  for (const [key, labelText, defVal, solvable] of fields) {
    const row = document.createElement('div');
    row.className = 'tvm-row';
    const label = document.createElement('label');
    label.textContent = labelText;
    const inp = document.createElement('input');
    inp.type = 'number'; inp.step = 'any'; inp.value = defVal;
    inp.setAttribute('aria-label', labelText);
    inputs[key] = inp;
    row.append(label, inp);
    if (solvable) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'Solve';
      btn.onclick = () => {
        try {
          const vals = Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, Number(el.value || 0)]));
          vals.pmtAt = Number(pmtAtSel.value);
          const ans = solveTvmField(key, vals);
          inp.value = String(Number(ans.toPrecision(10)));
          status.textContent = `${labelText} = ${inp.value}`;
        } catch (err) {
          status.textContent = err.message;
        }
      };
      row.append(btn);
    }
    form.append(row);
  }
  const pmtRow = document.createElement('div');
  pmtRow.className = 'tvm-row';
  const pmtLab = document.createElement('label');
  pmtLab.textContent = 'PmtAt';
  const pmtAtSel = document.createElement('select');
  pmtAtSel.innerHTML = '<option value="0">END</option><option value="1">BEGIN</option>';
  pmtRow.append(pmtLab, pmtAtSel);
  form.append(pmtRow);

  const actions = document.createElement('div');
  actions.className = 'dialog-actions';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button'; closeBtn.textContent = 'Close';
  closeBtn.onclick = () => dialog.close();
  actions.append(closeBtn);
  form.append(status, actions);
  dialog.replaceChildren(form);
  dialog.showModal();
  inputs.n.focus();
}


function openUnitConverter() {
  let dialog = document.getElementById('unit-converter-dialog');
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = 'unit-converter-dialog';
    dialog.className = 'tvm-solver-dialog';
    dialog.setAttribute('aria-label', 'Unit Converter');
    document.body.append(dialog);
  }
  const form = document.createElement('form');
  form.method = 'dialog';
  const title = document.createElement('h2');
  title.textContent = 'Unit Converter';
  const catSel = document.createElement('select');
  for (const cat of Object.keys(unitCategories)) {
    const opt = document.createElement('option'); opt.value = cat; opt.textContent = cat;
    catSel.append(opt);
  }
  const valInput = document.createElement('input');
  valInput.type = 'number'; valInput.step = 'any'; valInput.value = '1';
  const fromSel = document.createElement('select');
  const toSel = document.createElement('select');
  const result = document.createElement('output');
  result.setAttribute('role', 'status');

  const updateUnits = () => {
    const list = unitCategories[catSel.value] ?? [];
    fromSel.replaceChildren(); toSel.replaceChildren();
    for (const u of list) {
      const o1 = document.createElement('option'); o1.value = u; o1.textContent = u.replace(/_/g, '');
      const o2 = document.createElement('option'); o2.value = u; o2.textContent = u.replace(/_/g, '');
      fromSel.append(o1); toSel.append(o2);
    }
    if (list.length > 1) toSel.selectedIndex = 1;
    compute();
  };
  const compute = () => {
    try {
      const out = convertUnitValue(valInput.value, fromSel.value, toSel.value);
      result.textContent = `${valInput.value} ${fromSel.value.replace(/_/g, '')} = ${Number(out.toPrecision(10))} ${toSel.value.replace(/_/g, '')}`;
    } catch (err) {
      result.textContent = err.message;
    }
  };
  catSel.onchange = updateUnits;
  valInput.oninput = compute;
  fromSel.onchange = compute;
  toSel.onchange = compute;

  const row = (lbl, el) => {
    const d = document.createElement('div'); d.className = 'tvm-row';
    const l = document.createElement('label'); l.textContent = lbl;
    d.append(l, el); return d;
  };
  const actions = document.createElement('div');
  actions.className = 'dialog-actions';
  const closeBtn = document.createElement('button'); closeBtn.type = 'button'; closeBtn.textContent = 'Close';
  closeBtn.onclick = () => dialog.close();
  const insertBtn = document.createElement('button'); insertBtn.type = 'submit'; insertBtn.textContent = 'Insert';
  actions.append(closeBtn, insertBtn);
  form.append(title, row('Category', catSel), row('Value', valInput), row('From', fromSel), row('To', toSel), result, actions);
  form.onsubmit = e => {
    e.preventDefault();
    const expr = `${valInput.value || 1}*${fromSel.value}►${toSel.value}`;
    dialog.close();
    dispatch({ type: 'insert', text: expr, offset: expr.length });
    focusEntry();
  };
  dialog.replaceChildren(form);
  updateUnits();
  dialog.showModal();
  valInput.select();
}


function openPiecewiseBuilder() {
  let dialog = document.getElementById('piecewise-builder-dialog');
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = 'piecewise-builder-dialog';
    dialog.className = 'tvm-solver-dialog';
    dialog.setAttribute('aria-label', 'Piecewise Function Builder');
    document.body.append(dialog);
  }
  let branches = 2;
  const renderForm = () => {
    const form = document.createElement('form');
    form.method = 'dialog';
    const title = document.createElement('h2');
    title.textContent = 'Piecewise Function';
    const countRow = document.createElement('div');
    countRow.className = 'tvm-row';
    const countLab = document.createElement('label'); countLab.textContent = 'Branches';
    const countSel = document.createElement('select');
    for (const n of [2, 3, 4, 5]) {
      const opt = document.createElement('option'); opt.value = String(n); opt.textContent = String(n);
      if (n === branches) opt.selected = true;
      countSel.append(opt);
    }
    countSel.onchange = () => { branches = Number(countSel.value); renderForm(); };
    countRow.append(countLab, countSel);
    form.append(title, countRow);

    const rows = [];
    for (let i = 0; i < branches; i++) {
      const r = document.createElement('div');
      r.className = 'piecewise-row';
      const expr = document.createElement('input');
      expr.type = 'text';
      expr.placeholder = i === 0 ? 'x^2' : '2*x + 1';
      expr.setAttribute('aria-label', `Branch ${i + 1} expression`);
      const cond = document.createElement('input');
      cond.type = 'text';
      cond.placeholder = i === 0 ? 'x < 0' : (i === branches - 1 ? '(optional / otherwise)' : 'x >= 0');
      cond.setAttribute('aria-label', `Branch ${i + 1} condition`);
      rows.push({ expr, cond });
      r.append(expr, cond);
      form.append(r);
    }

    const actions = document.createElement('div');
    actions.className = 'dialog-actions';
    const cancel = document.createElement('button'); cancel.type = 'button'; cancel.textContent = 'Cancel';
    cancel.onclick = () => dialog.close();
    const ok = document.createElement('button'); ok.type = 'submit'; ok.textContent = 'Insert';
    actions.append(cancel, ok);
    form.append(actions);
    form.onsubmit = e => {
      e.preventDefault();
      const args = [];
      for (const { expr, cond } of rows) {
        const ex = expr.value.trim() || '0';
        const co = cond.value.trim();
        args.push(ex);
        if (co) args.push(co);
      }
      const out = 'piecewise(' + args.join(', ') + ')';
      dialog.close();
      dispatch({ type: 'insert', text: out, offset: out.length });
      focusEntry();
    };
    dialog.replaceChildren(form);
    rows[0]?.expr.focus();
  };
  renderForm();
  dialog.showModal();
}


function openVariablesManager() {
  let dialog = document.getElementById('variables-manager-dialog');
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = 'variables-manager-dialog';
    dialog.className = 'tvm-solver-dialog';
    dialog.setAttribute('aria-label', 'Variables & Functions');
    document.body.append(dialog);
  }
  const renderTable = () => {
    const problem = problemOf(state);
    const locks = new Set(problem.locks ?? []);
    const entries = Object.entries(problem.variables ?? {}).sort(([a], [b]) => a.localeCompare(b));
    const form = document.createElement('form');
    form.method = 'dialog';
    const title = document.createElement('h2');
    title.textContent = 'Variables & Functions';
    const list = document.createElement('div');
    list.className = 'var-manager-list';
    if (!entries.length) {
      const empty = document.createElement('p');
      empty.className = 'tutor-empty';
      empty.textContent = 'No variables or functions stored in this problem.';
      list.append(empty);
    } else {
      for (const [name, val] of entries) {
        const row = document.createElement('div');
        row.className = 'var-manager-row';
        const nm = document.createElement('strong');
        nm.textContent = name + (val.type === 'callable' ? `(${(val.params ?? []).join(',')})` : '');
        const preview = document.createElement('span');
        preview.className = 'var-manager-val';
        preview.textContent = format(val, state.document.settings.digits);
        const lockBtn = document.createElement('button');
        lockBtn.type = 'button';
        lockBtn.textContent = locks.has(name) ? 'Unlock' : 'Lock';
        lockBtn.onclick = () => {
          const nextLocks = locks.has(name) ? [...locks].filter(x => x !== name) : [...locks, name];
          const problems = state.document.problems.map((pr, i) => i === state.problem ? { ...pr, locks: nextLocks } : pr);
          dispatch({ type: 'loadDocument', document: { ...state.document, problems }, problem: state.problem, page: state.page });
          renderTable();
        };
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.textContent = 'Del';
        delBtn.onclick = () => {
          const nextVars = { ...problem.variables };
          delete nextVars[name];
          const nextLocks = [...locks].filter(x => x !== name);
          const problems = state.document.problems.map((pr, i) => i === state.problem ? { ...pr, variables: nextVars, locks: nextLocks } : pr);
          dispatch({ type: 'loadDocument', document: { ...state.document, problems }, problem: state.problem, page: state.page });
          renderTable();
        };
        row.append(nm, preview, lockBtn, delBtn);
        list.append(row);
      }
    }
    const actions = document.createElement('div');
    actions.className = 'dialog-actions';
    const closeBtn = document.createElement('button'); closeBtn.type = 'button'; closeBtn.textContent = 'Close';
    closeBtn.onclick = () => dialog.close();
    actions.append(closeBtn);
    form.append(title, list, actions);
    dialog.replaceChildren(form);
  };
  renderTable();
  dialog.showModal();
}

function named(action) {
  if (action.startsWith('command:')) { insertCommand(action.slice(8)); focusEntry(); return; }
  if (onGraph() && /^graph-(toggle-(axes|entry|3d)|grid:)/.test(action)) {
    const page = activePaneOf(pageOf(state)).graph;
    const config = action === 'graph-toggle-axes' ? { axesHidden: !page.axesHidden } :
      action === 'graph-toggle-entry' ? { entryHidden: !page.entryHidden } :
      action === 'graph-toggle-3d' ? { mode3d: !page.mode3d, graph3d: page.graph3d ?? emptyGraph3d() } :
      { grid: action.slice(11) };
    dispatch({ type: 'graph', graph: { ...page, ...config } });
    if (!config.entryHidden && action === 'graph-toggle-entry') graph.focus();
    else $('plot').focus({ preventScroll: true });
    return;
  }
  if (onPython() && action.startsWith('python:')) { python.action(action.slice(7)); return; }
  if (onPython() && action.startsWith('python-emit:')) { python.insert(action.slice(12)); return; }
  if (onNotes() && action.startsWith('notes:')) { notesPage.action(action.slice(6)); return; }
  if (onGeometry() && action.startsWith('geometry:')) { geometryPage.action(action.slice(9)); return; }
  if (onWidget() && action.startsWith('widget:')) { widgetPage.action(action.slice(7)); return; }
  if (onProgram() && action.startsWith('program:')) { programPage.action(action.slice(8)); return; }
  if (action === 'calc:list-programs') {
    const vars = Object.entries(problemOf(state).variables).filter(([, v]) => v?.type === 'callable');
    const summary = vars.length
      ? vars.map(([k, v]) => `${k}(${(v.params || []).join(',')}) [${v.kind === 'prgm' ? 'Prgm' : 'Func'}]`).join(', ')
      : 'No stored functions or programs in this problem.';
    setState({ ...state, notice: summary, error: '' });
    return;
  }
  if (onPython() && python.edit(action)) return;
  if (onData() && action === 'plot-bins') { dataPage.editBins(); return; }
  if (onData() && action === 'plot-fn') { dataPage.editPlotFunction(); return; }
  if (onData() && action === 'plot-movable') { dataPage.toggleMovableLine(); return; }
  if (onData() && action === 'plot-residuals') { dataPage.toggleResiduals(); return; }
  if (onData() && action === 'plot-outliers') {
    const plot = activePaneOf(pageOf(state)).data;
    const cur = plot.outliers !== undefined ? plot.outliers : dataPage.plotType === 'modified';
    dispatch({ type: 'data', data: { ...plot, outliers: !cur } });
    return;
  }
  if (onData() && action.startsWith('plot-regression:')) {
    const plot = activePaneOf(pageOf(state)).data;
    const regression = action.slice(16);
    dispatch({ type: 'data', data: { ...plot, regression, fit: false } });
    return;
  }
  if (onData() && action.startsWith('plot-group:')) {
    const plot = activePaneOf(pageOf(state)).data;
    const groupBy = action.slice(11);
    const next = { ...plot };
    if (groupBy) next.groupBy = groupBy; else delete next.groupBy;
    dispatch({ type: 'data', data: next });
    return;
  }
  if (onData() && /^(plot-scale:|plot-frequency:|plot-toggle:)/.test(action)) {
    const [kind, value] = action.split(':');
    const plot = activePaneOf(pageOf(state)).data;
    const fields = kind === 'plot-scale' ? { scale: value } : kind === 'plot-frequency' ?
      { frequency: value } : { [value]: !plot[value] };
    dispatch({ type: 'data', data: { ...plot, ...fields } });
    return;
  }
  if (onData() && action.startsWith('plot-axis:')) {
    dataPage.focus(action.slice(-1));
    return;
  }
  if (onData() && action.startsWith('plot-remove:')) {
    dispatch({ type: 'data', data: { ...activePaneOf(pageOf(state)).data, [action.slice(-1)]: '', type: 'auto' } });
    return;
  }
  if (action.startsWith('plot-type:') && onData()) {
    dispatch({ type: 'data', data: { ...activePaneOf(pageOf(state)).data, type: action.slice(10) } });
    return;
  }
  if (action.startsWith('layout:')) {
    const mode = action.slice(7);
    if (mode === 'next') {
      const page = pageOf(state);
      const count = pagePanes(page).length;
      dispatch({ type: 'setActivePane', index: ((page.activePane ?? 0) + 1) % count });
    } else {
      dispatch({ type: 'setLayout', layout: mode });
    }
    return;
  }
  if (action.startsWith('pane-app:')) {
    dispatch({ type: 'setPaneApp', app: action.slice(9) });
    return;
  }
  if (action.startsWith('sheet-') && onSheet()) { sheet.tool(action); return; }
  if (onSheet() && sheet.edit(action)) return;
  if (onData() && /^(enter|approximate|delete|clear-entry|move:|history:)/.test(action)) return;
  if (onGraph()) {
    if (['enter', 'approximate'].includes(action)) { graph.confirm(); return; }
    if (action.startsWith('move:') || ['delete', 'clear-entry', 'tab', 'history:-1', 'history:1'].includes(action)) {
      graph.edit(action);
      return;
    }
    if (action === 'escape' && !menuName) { graph.openTool(''); return; }
  }
  switch (action) {
    case 'escape': escape(); return;
    case 'tab': templateField(false); return;
    case 'clear-entry': dispatch({ type: 'input', input: '', start: 0, end: 0 }); focusEntry(); return;
    case 'convert-fraction': {
      const expression = state.input.trim() || (pageOf(state).ans ? 'ans' : '');
      const input = expression + '►approxFraction()';
      dispatch({ type: 'input', input, start: input.length, end: input.length });
      focusEntry();
      return;
    }
    case 'convert-decimal': {
      if (!state.input && pageOf(state).ans) insert('ans');
      evaluate(true);
      return;
    }
    case 'solve-system': systemWizard('solve'); return;
    case 'linear-system': systemWizard('linSolve'); return;
    case 'catalog': case 'variables': showPalette(action); return;
    case 'enter': case 'approximate': evaluate(action === 'approximate' || state.latch === 'ctrl'); return;
    case 'delete': deleteEntry(); return;
    case 'clear': case 'undo': dispatch({ type: action }); focusEntry(); return;
    case 'scratch': case 'addPage': case 'addProblem': replaceContext(action); return;
    case 'addSheet': replaceContext('addPage', { sheet: true }); return;
    case 'addPython': replaceContext('addPage', { python: true }); return;
    case 'addNotes': replaceContext('addPage', { notes: true }); return;
    case 'addGeometry': replaceContext('addPage', { geometry: true }); return;
    case 'addWidget': replaceContext('addPage', { widget: true }); return;
    case 'addProgram': replaceContext('addPage', { program: true }); return;
    case 'addData': replaceContext('addPage', { data: {} }); return;
    case 'addGraph': replaceContext('addPage', { graph: true }); return;
    case 'close-page': if (!state.inScratch) closeDocumentPage(state.problem, state.page); return;
    case 'previous-page': case 'next-page': {
      const target = adjacentPage(action === 'previous-page' ? -1 : 1);
      if (target) {
        closeMenu();
        replaceContext('page', target);
        $('pages').querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
      return;
    }
    case 'choose-page': openMenu(action, 'Add Page', pageApplications); return;
    case 'insert-menu': openMenu(action, 'Insert', insertMenu); return;
    case 'graph-entry': {
      const page = pageOf(state).graph;
      if (page.entryHidden) dispatch({ type: 'graph', graph: { ...page, entryHidden: false } });
      graph.focus();
      return;
    }
    case 'graph-window': graph.openTool('window'); return;
    case 'graph-standard': dispatch({ type: 'graph', graph: { ...pageOf(state).graph, window: { ...graphWindow } } }); graph.focus(); return;
    case 'graph-visibility': graph.openTool('visibility'); return;
    case 'graph-delete': if (!graph.deleteSelection()) graph.focus(); return;
    case 'graph-box': graph.openTool('box'); return;
    case 'graph-square': graph.square(); return;
    case 'graph-quadrant': graph.quadrant(); return;
    case 'graph-user': graph.userZoom(); return;
    case 'graph-data': graph.fitData(); return;
    case 'graph-fit': graph.fit(); return;
    case 'graph-trace': graph.openTool('trace'); return;
    case 'graph-analysis': openMenu(action, 'Analyze Graph', graphAnalysis); return;
    case 'graph-table': graph.table(); return;
    case 'angle': {
      if (state.pending) { stopWorker(); dispatch({ type: 'cancel' }); }
      const settings = state.document.settings;
      dispatch({ type: 'settings', settings: { ...settings, angle: settings.angle === 'radian' ? 'degree' : 'radian' } });
      focusEntry();
      return;
    }
    case 'file-menu': openMenu(action, 'Document', documentMenu); return;
    case 'calc-menu':
      if (onPython()) {
        openMenu(action, 'Python', pythonMenu());
        return;
      }
      if (onNotes()) {
        openMenu(action, 'Notes', notesMenu);
        return;
      }
      if (onGeometry()) {
        openMenu(action, 'Geometry', geometryMenu);
        return;
      }
      if (onWidget()) {
        openMenu(action, 'Widget', widgetMenu);
        return;
      }
      if (onProgram()) {
        openMenu(action, 'Program Editor', programMenu);
        return;
      }
      if (onSheet()) {
        openMenu(action, 'Lists & Spreadsheet', sheetMenu);
        return;
      }
      if (onData()) {
        openMenu(action, 'Data & Statistics', dataMenu());
        return;
      }
      openMenu(action, pageTitle(activePaneOf(pageOf(state))), onGraph() ? graphMenu(activePaneOf(pageOf(state)).graph) : calculatorMenu); return;
    case 'home-menu': openMenu(action, 'Home', [
      { label: 'Scratchpad Calculate', action: 'scratch' },
      { label: 'New Document', action: 'new' },
      { label: 'Saved Files…', action: 'open-local' },
      { label: 'Save in Browser…', action: 'save-local' },
      { label: 'Open Document…', action: 'open' },
      { label: 'Document Settings…', action: 'settings' },
    ]); return;
    case 'trig-menu': openMenu(action, 'Trigonometry', trigMenu); return;
    case 'template-menu': openMenu(action, 'Templates', templateMenu); return;
    case 'symbol-menu': openMenu(action, 'Symbols', symbolMenu); return;
    case 'pi-menu': openMenu(action, 'Pi Symbols', piMenu); return;
    case 'inequality-menu': openMenu(action, 'Relations', inequalityMenu); return;
    case 'logic-menu': openMenu(action, 'Logic', ['and', 'or', 'not'].map(label => ({ label, action: 'emit: ' + label + ' ' }))); return;
    case 'menu-back':
      if (menuStack.length > 1) drawMenu(menuStack.pop());
      else { closeMenu(); focusEntry(); }
      return;
    case 'global-undo': {
      const snap = docUndoStack.pop();
      if (!snap) { setState({ ...state, notice: 'Nothing to undo.' }); return; }
      docRedoStack.push({ document: state.document, problem: state.problem, page: state.page });
      dispatch({ type: 'document', document: snap.document, skipUndo: true });
      const prob = Math.min(snap.problem, snap.document.problems.length - 1);
      const pg = Math.min(snap.page, snap.document.problems[prob].pages.length - 1);
      dispatch({ type: 'page', problem: prob, page: pg, skipUndo: true });
      setState({ ...state, notice: 'Undid last change.' });
      return;
    }
    case 'global-redo': {
      const snap = docRedoStack.pop();
      if (!snap) { setState({ ...state, notice: 'Nothing to redo.' }); return; }
      docUndoStack.push({ document: state.document, problem: state.problem, page: state.page });
      dispatch({ type: 'document', document: snap.document, skipUndo: true });
      const prob = Math.min(snap.problem, snap.document.problems.length - 1);
      const pg = Math.min(snap.page, snap.document.problems[prob].pages.length - 1);
      dispatch({ type: 'page', problem: prob, page: pg, skipUndo: true });
      setState({ ...state, notice: 'Redid change.' });
      return;
    }
    case 'export-doc': {
      const json = encodeDocument(state.document);
      triggerDownload('cas-document.cas.json', json, 'application/json');
      setState({ ...state, notice: 'Exported cas-document.cas.json.' });
      return;
    }
    case 'import-doc': {
      const picker = document.createElement('input');
      picker.type = 'file';
      picker.accept = '.json,.cas.json,application/json';
      picker.onchange = async () => {
        const file = picker.files?.[0];
        if (!file) return;
        try {
          const text = await file.text();
          const doc = decodeDocument(text);
          dispatch({ type: 'document', document: doc });
          setState({ ...state, notice: 'Imported ' + file.name + '.' });
        } catch (err) {
          setState({ ...state, error: 'Import failed: ' + err.message });
        }
      };
      picker.click();
      return;
    }
    case 'export-svg': {
      const pane = activePaneOf(pageOf(state));
      const svg = pane.graph ? $('plot') : pane.geometry ? $('geometry-page').querySelector('svg') : pane.data ? $('data-page').querySelector('svg') : null;
      if (!svg) { setState({ ...state, error: 'Switch to a Graph, Geometry, or Data & Statistics pane to export SVG.' }); return; }
      triggerDownload('cas-view.svg', serializeSvgElement(svg), 'image/svg+xml');
      setState({ ...state, notice: 'Exported cas-view.svg.' });
      return;
    }
    case 'export-png': {
      const pane = activePaneOf(pageOf(state));
      const svg = pane.graph ? $('plot') : pane.geometry ? $('geometry-page').querySelector('svg') : pane.data ? $('data-page').querySelector('svg') : null;
      if (!svg) { setState({ ...state, error: 'Switch to a Graph, Geometry, or Data & Statistics pane to export PNG.' }); return; }
      exportSvgAsPng(svg).then(dataUrl => {
        if (!dataUrl) return;
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = 'cas-view.png';
        a.click();
        setState({ ...state, notice: 'Exported cas-view.png.' });
      }).catch(err => setState({ ...state, error: 'PNG export failed: ' + err.message }));
      return;
    }
 tutorSidebar.toggle(); return;
    case 'tutor:setup': tutorSidebar.openSetup(); return;
    case 'export-markdown': {
      const pane = activePaneOf(pageOf(state));
      const md = pane.notes ? exportNotesMarkdown(pane.notes) : exportCalculatorMarkdown(pane.history, state.document.settings.digits);
      if (!md) { setState({ ...state, error: 'No Notes or Calculator content to export.' }); return; }
      triggerDownload('cas-export.md', md, 'text/markdown');
      setState({ ...state, notice: 'Exported cas-export.md.' });
      return;
    }
    case 'export-latex': {
      const pane = activePaneOf(pageOf(state));
      const tex = pane.notes ? exportNotesLatex(pane.notes) : exportCalculatorLatex(pane.history, state.document.settings.digits);
      if (!tex) { setState({ ...state, error: 'No Notes or Calculator content to export.' }); return; }
      triggerDownload('cas-export.tex', tex, 'application/x-tex');
      setState({ ...state, notice: 'Exported cas-export.tex.' });
      return;
    }
    case 'new':
      if (!hasDocumentWork() ||
          window.confirm('Start a new document? Save a copy first to keep the current document.')) {
        activeSavedFile = '';
        replaceContext('document', { document: newDocument() });
      }
      return;
    case 'open-local': openFilesDialog('open'); return;
    case 'save-local': openFilesDialog('save'); return;
    case 'open': if (native) post('open'); else $('open-file').click(); return;
    case 'save': {
      try {
        const contents = encodeDocument(documentForFile(state));
        if (native) { post('save', { document: contents }); return; }
        const file = new Blob([contents], { type: 'application/json' });
        const url = URL.createObjectURL(file);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'calculator.studycas';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      } catch (error) {
        $('message').textContent = error.message;
      }
      return;
    }
    case 'limit-wizard': {
      closeMenu();
      limitForm.reset();
      limitForm.elements.expression.value = state.input.slice(state.start, state.end).replaceAll('□', '');
      limitForm.elements.variable.setCustomValidity('');
      limitDialog.showModal();
      limitForm.elements.expression.select();
      return;
    }
    case 'settings': {
      closeMenu();
      const form = $('settings-form');
      form.reset();
      for (const [key, value] of Object.entries(state.document.settings)) {
        if (form.elements.namedItem(key)) form.elements.namedItem(key).value = value;
      }
      $('settings-dialog').showModal();
      return;
    }
  }
  const [, kind, argument] = /^(move|history|latch|template|emit|command|distribution|graph|zoom):(.+)$/.exec(action) ?? [];
  switch (kind) {
    case 'move': if (!moveSpatial(argument === '-1' ? 'ArrowLeft' : 'ArrowRight')) { dispatch({ type: 'move', direction: Number(argument) }); focusEntry(); } break;
    case 'history': if (!moveSpatial(argument === '-1' ? 'ArrowUp' : 'ArrowDown') && !moveSystemRow(Number(argument))) { browseHistory(Number(argument)); focusEntry(); } break;
    case 'latch': dispatch({ type: 'latch', key: argument }); focusEntry(); break;
    case 'emit': insert(argument); break;
    case 'command': insertCommand(argument); break;
    case 'distribution': distributionWizard(argument); break;
    case 'graph': graph.openTool(argument); break;
    case 'graph-entry': {
      const current = pageOf(state).graph;
      if (current?.entryHidden) dispatch({ type: 'graph', graph: { ...current, entryHidden: false } });
      graph.entryMode?.(argument);
      break;
    }
    case 'zoom': {
      const current = pageOf(state).graph;
      const window = { ...current.window };
      if (argument === 'trig') {
        const turn = { radian: 2 * Math.PI, degree: 360, gradian: 400 }[state.document.settings.angle];
        Object.assign(window, { xMin: -turn, xMax: turn, yMin: -2, yMax: 2 });
      } else for (const axis of ['x', 'y']) {
        const lower = axis + 'Min', upper = axis + 'Max';
        const middle = (window[lower] + window[upper]) / 2;
        const radius = (window[upper] - window[lower]) * (argument === 'in' ? 0.25 : 1);
        window[lower] = middle - radius;
        window[upper] = middle + radius;
      }
      if (validWindow(window)) dispatch({ type: 'graph', graph: { ...current, window } });
      focusEntry();
      break;
    }
    case 'template': {
      if (['fraction', 'power', 'power-base'].includes(argument)) { insertContextualTemplate(argument); return; }
      const selection = onGraph() ? '' : state.input.slice(state.start, state.end);
      const content = selection && selection !== '□' ? selection : '□';
      const [text, offset] = {
        sum: ['∑[□,□,□](' + content + ')', 2],
        product: ['∏[□,□,□](' + content + ')', 2],
        sqrt: ['sqrt(' + content + ')', content === '□' ? 5 : content.length + 6],
        list: ['{' + content + '}', content === '□' ? 1 : content.length + 2],
        matrix: ['[' + content + ',□;□,□]', content === '□' ? 1 : content.length + 2],
        root: ['root[□](' + content + ')', 5],
        'log-base': ['log[□](' + content + ')', 4],
        absolute: ['abs(' + content + ')', 4],
        limit: ['limit[□,□,□](' + content + ')', 6],
        exponential: ['e^(' + content + ')', content === '□' ? 3 : content.length + 4],
        'ten-power': ['10^(' + content + ')', content === '□' ? 4 : content.length + 5],
        derivative: ['d[□](' + content + ')', 2],
        'second-derivative': ['d[□,2](' + content + ')', 2],
        'nth-derivative': ['d[□,□](' + content + ')', 2],
        'point-derivative': ['d(' + content + ',□)|□=□', content === '□' ? 2 : content.length + 3],
        integral: ['∫(' + content + ',□)', content === '□' ? 2 : content.length + 3],
        definite: ['∫[□,□](' + content + ',□)', 2],
        piecewise: ['piecewise(' + content + ',□,□,□)', content === '□' ? 10 : content.length + 11],
        'delete-variable': ['DelVar □', 7],
      }[argument];
      insert(text, offset);
      break;
    }
    default:
      if (action.length === 1 || action === 'ans') insert(state.latch === 'shift' ? action.toUpperCase() : action);
  }
}

for (const [zone, row] of controls) {
  const container = document.createElement('div');
  container.className = 'key-zone zone-' + zone;
  let touchpad;
  if (zone === 'navigation') {
    touchpad = document.createElement('div');
    touchpad.className = 'touchpad';
    container.append(touchpad);
  }
  for (const [id, label, action, secondary, secondaryAction] of row) {
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'key-' + id;
    button.dataset.action = action;
    button.className = 'key';
    if (/^[0-9]$/.test(id) || ['point', 'negative'].includes(id)) button.classList.add('digit');
    if (secondaryAction) button.dataset.secondary = secondaryAction;
    button.setAttribute('aria-label', id.length === 1 ? label : id.replace('-', ' '));
    if (id === 'pi') button.title = mac ? 'Pi Symbols · ⌘ + click for Symbols' : 'Pi Symbols · Ctrl + click for Symbols';
    const top = document.createElement('span');
    top.className = 'secondary';
    top.textContent = secondary ?? '';
    button.append(top);
    if (label === 'book') {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 16');
      svg.setAttribute('aria-hidden', 'true');
      const path = document.createElementNS(svg.namespaceURI, 'path');
      path.setAttribute('d', 'M12 4C9 1 5 1 2 3v10c3-2 7-2 10 1 3-3 7-3 10-1V3c-3-2-7-2-10 1v10');
      svg.append(path);
      button.append(svg);
    } else if (label === 'templates') {
      const glyph = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      glyph.setAttribute('viewBox', '0 0 22 17');
      glyph.setAttribute('aria-hidden', 'true');
      const path = document.createElementNS(glyph.namespaceURI, 'path');
      path.setAttribute('d', 'M2 5v7m7-7v7M4.5 7h2v3h-2z M11 8.5h3m-1.5-2 2 2-2 2 M16 3h4v4h-4z M16 10h4v4h-4z');
      glyph.append(path);
      button.append(glyph);
    } else {
      const legend = document.createElement('span');
      legend.className = 'primary';
      if (id === 'exp' || id === 'log') {
        const exponent = document.createElement('sup');
        exponent.textContent = 'x';
        legend.append(label.slice(0, -1), exponent);
      } else legend.textContent = label;
      button.append(legend);
    }
    (touchpad && ['up', 'left', 'center', 'right', 'down'].includes(id) ? touchpad : container).append(button);
  }
  $('keypad').append(container);
}

document.addEventListener('pointerdown', event => {
  if (event.target.closest('#keypad button') && (menuName || document.activeElement === entry || document.activeElement.closest('#graph-page, #sheet-page, #data-page, #python-page, #notes-page, #geometry-page, #widget-page, #program-page'))) {
    syncEntrySelection();
    event.preventDefault();
  }
});
document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) {
    if (menuName && !menuPanel.contains(event.target)) closeMenu();
    return;
  }
  const { action, secondary, pick, page, command, closePage } = button.dataset;
  if (closePage) {
    const [problem, index] = closePage.split(',').map(Number);
    closeDocumentPage(problem, index);
    return;
  }
  if (action) {
    const menuKey = { 'history:-1': 'ArrowUp', 'history:1': 'ArrowDown', 'move:-1': 'ArrowLeft', 'move:1': 'ArrowRight', enter: 'Enter', tab: 'Tab', delete: 'Backspace' };
    if (menuName && useMenuKey(menuKey[action] ?? action)) return;
    if (menuName && !action.endsWith('-menu') && action !== 'menu-back' && action !== 'escape') closeMenu();
    const alternate = (state.latch === 'ctrl' || calculatorModifier(event)) && secondary;
    if (alternate && state.latch === 'ctrl') dispatch({ type: 'latch', key: 'ctrl' });
    named(alternate || action);
  }
  if (pick !== undefined) {
    dispatch({ type: 'pick', index: Number(pick) });
    evaluate();
  }
  if (page) {
    const [problem, index] = page.split(',').map(Number);
    replaceContext('page', { problem, page: index });
  }
  if (command) {
    palette.close();
    if (paletteMode === 'variables') insert(command);
    else if (statementCommands.includes(command)) insert(command + ' ');
    else insertCommand(command);
  }
});

entry.addEventListener('input', event => dispatch({ type: 'input', input: entry.value,
  start: entry.selectionStart, end: entry.selectionEnd, composing: event.isComposing }));
entry.addEventListener('compositionend', () => {
  const input = calculatorSpelling(entry.value);
  if (entry.value !== input) dispatch({ type: 'input', input, start: entry.selectionStart, end: entry.selectionEnd });
});
entry.addEventListener('scroll', () => { mirror.scrollLeft = entry.scrollLeft; });
function syncEntrySelection() {
  // Editing APIs can notify selection before they notify input. Rendering the
  // old state here would put deleted text back into the native input.
  if (document.activeElement === entry && entry.value === state.input &&
      (state.start !== entry.selectionStart || state.end !== entry.selectionEnd)) {
    dispatch({ type: 'selection', start: entry.selectionStart, end: entry.selectionEnd, nativeSelection: true });
  }
}
entry.addEventListener('selectionchange', syncEntrySelection);
entry.addEventListener('select', syncEntrySelection);
entry.addEventListener('pointerup', syncEntrySelection);
entry.addEventListener('keyup', syncEntrySelection);
entry.addEventListener('beforeinput', event => {
  if (!event.isComposing && event.inputType === 'insertText' && event.data === '√') {
    event.preventDefault();
    syncEntrySelection();
    named('template:sqrt');
    return;
  }
  if (!event.isComposing && event.inputType === 'insertText' && event.data === '^') {
    event.preventDefault();
    syncEntrySelection();
    insertContextualTemplate('power');
    return;
  }
  if (!event.isComposing && /^[()[\]{}]$/.test(event.data ?? '') && event.inputType === 'insertText') {
    event.preventDefault();
    dispatch({ type: 'selection', start: entry.selectionStart, end: entry.selectionEnd });
    insert(event.data);
  }
});
entry.addEventListener('keydown', event => {
  if (event.isComposing) return;
  syncEntrySelection();
  const key = event.key.toLowerCase();
  if (calculatorModifier(event) && !event.altKey && (key === 'z' || (!mac && key === 'y'))) {
    event.preventDefault();
    undoEntry(event.shiftKey || key === 'y');
    return;
  }
  if (event.key === 'Tab' && !event.ctrlKey && !event.metaKey && !event.altKey && templateField(event.shiftKey)) event.preventDefault();
  if (event.key === 'Enter' && !event.altKey && !event.shiftKey) {
    event.preventDefault();
    if (!event.repeat) evaluate(calculatorModifier(event) || state.latch === 'ctrl');
  } else if (/^Arrow/.test(event.key) && !event.shiftKey && !calculatorModifier(event) && !event.altKey && moveSpatial(event.key)) {
    event.preventDefault();
  } else if (['ArrowUp', 'ArrowDown'].includes(event.key) && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    const direction = event.key === 'ArrowUp' ? -1 : 1;
    if (!moveSystemRow(direction)) browseHistory(direction);
  } else if (['Delete', 'Backspace'].includes(event.key) && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
    event.preventDefault();
    deleteEntry(event.key === 'Delete');
  }
});

document.addEventListener('keydown', event => {
  if (event.isComposing) return;
  flashPhysicalKey(event);
  if (onSheet() && !menuName && !document.querySelector('dialog[open]') && calculatorModifier(event) &&
      !event.altKey && !event.shiftKey && ['g', 'r'].includes(event.key.toLowerCase())) {
    event.preventDefault();
    sheet.tool(event.key.toLowerCase() === 'g' ? 'sheet-goto' : 'sheet-recalculate');
    return;
  }
  if (document.querySelector('dialog[open]')) return;
  if (event.key === 'π' && calculatorModifier(event)) {
    event.preventDefault();
    if (!event.repeat) named('symbol-menu');
    return;
  }
  if (!menuName && calculatorModifier(event) && !event.altKey && !event.shiftKey &&
      ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
    const action = event.key === 'ArrowLeft' ? 'previous-page' : 'next-page';
    if (adjacentPage(event.key === 'ArrowLeft' ? -1 : 1)) {
      event.preventDefault();
      if (!event.repeat) named(action);
      return;
    }
  }
  if (event.key.toLowerCase() === 'i' && calculatorModifier(event) && !event.altKey && !event.shiftKey) {
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) named('choose-page');
    return;
  }
  const shortcut = event.key.toLowerCase() === 'm' && calculatorModifier(event) && !event.altKey && !(event.metaKey && !mac);
  if (shortcut || (!event.metaKey && !event.ctrlKey && !event.altKey && useMenuKey(event.key))) {
    event.preventDefault();
    event.stopPropagation();
    if (shortcut && !event.repeat) named('calc-menu');
    return;
  }
  if (event.key === 'Escape') { if (!onSheet()) named('escape'); return; }
  const inEditor = document.activeElement === entry || document.activeElement.closest('#graph-expressions');
  if (!inEditor) return;
  const key = physicalKey(event);
  const alternate = key && $('key-' + key)?.dataset.secondary;
  if (alternate && !/^[[\]{}]$/.test(event.key) && !event.altKey && (calculatorModifier(event) || state.latch === 'ctrl') && !['Enter'].includes(event.key)) {
    event.preventDefault();
    event.stopPropagation();
    if (state.latch === 'ctrl') dispatch({ type: 'latch', key: 'ctrl' });
    syncEntrySelection();
    named(alternate);
  }
}, true);
const physicalKeys = new Map([
  ['=', 'equal'], ['^', 'power'], ['*', 'multiply'], ['/', 'divide'], ['+', 'plus'],
  ['-', 'minus'], ['(', 'left-paren'], [')', 'right-paren'], ['.', 'point'], [',', 'comma'],
  ['−', 'minus'], ['×', 'multiply'], ['·', 'multiply'], ['÷', 'divide'], ['π', 'pi'], ['²', 'square'],
  ['[', 'left-paren'], [']', 'left-paren'], ['{', 'right-paren'], ['}', 'right-paren'],
  ['<', 'equal'], ['>', 'equal'], ['≤', 'equal'], ['≥', 'equal'], ['≠', 'equal'],
  [':', 'statement'], ['|', 'symbols'], ['Control', 'ctrl'], ['Meta', 'ctrl'], ['Shift', 'shift'],
  [' ', 'space'], ['Enter', 'enter'], ['Escape', 'esc'], ['Tab', 'tab'], ['Backspace', 'del'], ['Delete', 'del'],
  ['ArrowUp', 'up'], ['ArrowDown', 'down'], ['ArrowLeft', 'left'], ['ArrowRight', 'right'],
]);
const physicalCodes = new Map([
  ['NumpadDecimal', 'point'], ['NumpadAdd', 'plus'], ['NumpadSubtract', 'minus'],
  ['NumpadMultiply', 'multiply'], ['NumpadDivide', 'divide'], ['NumpadEnter', 'enter'],
]);
function physicalKey(event) {
  const value = event.key.toLowerCase();
  if (event.code === 'Digit6' && event.shiftKey && calculatorModifier(event)) return 'power';
  return physicalCodes.get(event.code) ?? physicalKeys.get(event.key) ??
    (/^[a-z0-9]$/.test(value) ? value : undefined);
}
const heldKeys = new Map();
const releases = new Map();
function flashPhysicalKey(event) {
  const chordMenu = event.key.toLowerCase() === 'm' && calculatorModifier(event);
  const key = chordMenu ? 'menu' : physicalKey(event);
  const button = key && $('key-' + key);
  if (!button || (event.key === 'Meta' && !mac)) return;
  clearTimeout(releases.get(button));
  heldKeys.set(event.code || event.key, { button, time: performance.now() });
  button.classList.add('keyboard-pressed');
  if (key === 'ctrl' || key === 'shift') button.setAttribute('aria-pressed', 'true');
}
document.addEventListener('keyup', event => {
  const id = event.code || event.key;
  const held = heldKeys.get(id);
  if (!held) return;
  heldKeys.delete(id);
  if ([...heldKeys.values()].some(item => item.button === held.button)) return;
  releases.set(held.button, setTimeout(() => {
    held.button.classList.remove('keyboard-pressed');
    if (['key-ctrl', 'key-shift'].includes(held.button.id)) held.button.setAttribute('aria-pressed', String('key-' + state.latch === held.button.id));
    releases.delete(held.button);
  }, Math.max(0, 115 - performance.now() + held.time)));
}, true);
function clearPhysicalKeys() {
  for (const timer of releases.values()) clearTimeout(timer);
  for (const button of document.querySelectorAll('.keyboard-pressed')) button.classList.remove('keyboard-pressed');
  releases.clear();
  heldKeys.clear();
  for (const key of ['ctrl', 'shift']) $('key-' + key).setAttribute('aria-pressed', String(state.latch === key));
}
window.addEventListener('blur', clearPhysicalKeys);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  clearPhysicalKeys();
  flushRecovery();
});
window.addEventListener('pagehide', flushRecovery);
document.querySelector('.paper').addEventListener('contextmenu', event => {
  event.preventDefault();
  named('calc-menu');
});

for (const dialog of [palette, distributionDialog, $('settings-dialog')]) {
  dialog.addEventListener('close', focusEntry);
}

$('entry-form').addEventListener('submit', event => { event.preventDefault(); evaluate(); focusEntry(); });
$('undo-spelling').addEventListener('click', () => undoEntry(false));
$('filter').addEventListener('input', catalogEntries);
$('catalog-dialog').addEventListener('submit', event => {
  if (event.submitter?.value === 'close' && document.activeElement !== $('filter')) return;
  event.preventDefault();
  $('commands').querySelector('button')?.click();
});
function navigateWizardFields(event) {
  if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const field = event.target;
  if (!field.matches('input[type="text"], input:not([type])')) return;
  const previous = event.key === 'ArrowUp' || (event.key === 'ArrowLeft' && field.selectionEnd === 0);
  const next = event.key === 'ArrowDown' || (event.key === 'ArrowRight' && field.selectionStart === field.value.length);
  if (!previous && !next) return;
  const fields = Array.from(event.currentTarget.querySelectorAll('input:not([type="hidden"]), select'))
    .filter(input => !input.matches(':disabled, [readonly]') && input.getClientRects().length > 0);
  const target = fields[fields.indexOf(field) + (previous ? -1 : 1)];
  if (!target) return;
  event.preventDefault();
  target.focus();
  if (target.matches('input[type="text"], input:not([type])')) target.select();
}

for (const form of [limitForm, $('system-form'), $('distribution-form')]) {
  form.addEventListener('keydown', navigateWizardFields);
}

limitDialog.addEventListener('close', focusEntry);
limitForm.elements.variable.addEventListener('input', event => event.target.setCustomValidity(''));
limitForm.addEventListener('submit', event => {
  if (event.submitter?.value === 'cancel') return;
  event.preventDefault();
  const fields = limitForm.elements;
  const variable = fields.variable.value.trim().toLowerCase();
  if (systemVariableError([variable], 1, 'solve')) {
    fields.variable.setCustomValidity('Enter one calculator variable, such as x.');
    fields.variable.reportValidity();
    return;
  }
  const point = fields.point.value.trim();
  const expression = fields.expression.value.trim();
  const direction = fields.direction.value;
  limitDialog.close();
  insert('limit[' + variable + ',' + point + (direction ? ',' + direction : '') + '](' + expression + ')');
});

const systemForm = $('system-form');
let previousEquationCount = 2;
systemDialog.addEventListener('close', focusEntry);
systemForm.elements.equations.addEventListener('input', event => {
  const count = event.target.valueAsNumber;
  const variables = systemForm.elements.variables;
  const oldDefault = systemVariables.slice(0, previousEquationCount).join(',');
  if (Number.isInteger(count) && count >= 2 && count <= 12) {
    if (variables.value === oldDefault) variables.value = systemVariables.slice(0, count).join(',');
    previousEquationCount = count;
    variables.setCustomValidity('');
  }
});
systemForm.elements.variables.addEventListener('input', event => event.target.setCustomValidity(''));
systemForm.addEventListener('submit', event => {
  if (event.submitter?.value === 'cancel') return;
  event.preventDefault();
  const count = systemForm.elements.equations.valueAsNumber;
  const field = systemForm.elements.variables;
  const names = field.value.split(',').map(name => name.trim().toLowerCase());
  const command = systemDialog.dataset.command;
  const message = systemVariableError(names, count, command);
  if (message) {
    field.setCustomValidity(message);
    field.reportValidity();
    return;
  }
  systemDialog.close();
  insert(command + '(system(' + Array(count).fill('□').join(',') + '),{' + names.join(',') + '})', command.length + 8);
});

$('distribution-close').addEventListener('click', () => { distributionDialog.close(); focusEntry(); });
$('distribution-form').addEventListener('submit', event => {
  event.preventDefault();
  const name = distributionDialog.dataset.command;
  const data = new FormData(event.target);
  let args = [...data.entries()].filter(([key]) => key.startsWith('arg')).map(([, value]) => value.trim());
  if (['ANOVA', 'ANOVA2way'].includes(name)) args = args.filter(Boolean);
  if (name === 'binomCdf') {
    if (args[2] && !args[3]) {
      const upper = event.target.elements.arg3;
      upper.setCustomValidity('Enter an upper bound or leave both bounds blank.');
      upper.reportValidity();
      upper.addEventListener('input', () => upper.setCustomValidity(''), { once: true });
      event.target.elements.arg2.addEventListener('input', () => upper.setCustomValidity(''), { once: true });
      return;
    }
    if (!args[2] && args[3]) args.splice(2, 1);
  }
  if (data.has('matrixForm')) args.push('1');
  while (args.at(-1) === '') args.pop();
  if (onSheet() && (hasInference(name) || hasNonlinearRegression(name))) {
    const destination = event.target.elements.destination;
    try {
      const focus = sheet.recordInference(destination.value, name, args);
      distributionDialog.close();
      focus();
    } catch (error) {
      destination.setCustomValidity(error.message);
      destination.reportValidity();
      event.target.addEventListener('input', () => destination.setCustomValidity(''), { once: true });
    }
    return;
  }
  distributionDialog.close();
  insert((hasInference(name) || hasStatCalculation(name)) ? name + ' ' + args.join(',') : name + '(' + args.join(',') + ')');
});
$('settings-form').addEventListener('submit', event => {
  if (event.submitter?.value !== 'apply') return;
  const settings = { ...state.document.settings, ...Object.fromEntries(new FormData(event.target)) };
  settings.digits = Number(settings.digits);
  settings.graphDecimals = Number(settings.graphDecimals);
  if (state.pending) {
    stopWorker();
    dispatch({ type: 'cancel' });
  }
  dispatch({ type: 'settings', settings });
});

function formatFileSize(bytes) {
  return bytes < 1024 ? `${bytes} B` : bytes < 1048576 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1048576).toFixed(2)} MB`;
}

function formatFileDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

async function renderSavedFilesList() {
  try {
    const files = await listSavedFiles();
    savedFilesList.replaceChildren();
    if (!files.length) {
      const empty = document.createElement('p');
      empty.className = 'saved-file-empty';
      empty.textContent = 'No files saved in this browser yet. Enter a name above to save your current document.';
      savedFilesList.append(empty);
      return;
    }
    for (const file of files) {
      const row = document.createElement('div');
      row.className = 'saved-file-row';
      const info = document.createElement('div');
      info.className = 'saved-file-info';
      const title = document.createElement('div');
      title.className = 'saved-file-name';
      title.textContent = file.name;
      const meta = document.createElement('div');
      meta.className = 'saved-file-meta';
      const parts = [
        `${file.pages ?? 1} ${(file.pages ?? 1) === 1 ? 'page' : 'pages'}`,
        formatFileSize(file.size ?? 0),
        formatFileDate(file.updatedAt),
      ].filter(Boolean);
      meta.textContent = parts.join(' · ');
      info.append(title, meta);

      const actions = document.createElement('div');
      actions.className = 'saved-file-actions';
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.textContent = 'Open';
      openBtn.addEventListener('click', async () => {
        try {
          const { entry: loadedEntry, document: opened } = await loadSavedFile(file.id);
          const hasWork = state.document.problems.some(p => p.pages.some(page => page.history.length || page.graph?.expressions.some(Boolean) || page.sheet || page.data || page.python?.source || page.notes?.blocks?.some(b => b.text || b.source) || page.geometry?.objects?.length || page.widget || page.program?.source) || Object.keys(p.variables).length);
          if ((!hasWork && !state.input) || window.confirm(`Open "${loadedEntry.name}" and replace the current document?`)) {
            activeSavedFile = loadedEntry.name;
            replaceContext('document', { document: opened });
            $('message').textContent = `Opened "${loadedEntry.name}".`;
            filesDialog.close();
            focusEntry();
          }
        } catch (error) {
          filesStatus.textContent = error.message;
        }
      });

      const renameBtn = document.createElement('button');
      renameBtn.type = 'button';
      renameBtn.textContent = 'Rename';
      renameBtn.addEventListener('click', async () => {
        const nextName = window.prompt('Rename saved file', file.name);
        if (nextName === null) return;
        try {
          const updated = await renameSavedFile(file.id, nextName);
          if (activeSavedFile.toLowerCase() === file.name.toLowerCase()) activeSavedFile = updated.name;
          filesStatus.textContent = `Renamed to "${updated.name}".`;
          await renderSavedFilesList();
        } catch (error) {
          filesStatus.textContent = error.message;
        }
      });

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'saved-file-delete';
      deleteBtn.textContent = 'Delete';
      deleteBtn.addEventListener('click', async () => {
        if (!window.confirm(`Delete "${file.name}" from browser storage?`)) return;
        try {
          await deleteSavedFile(file.id);
          if (activeSavedFile.toLowerCase() === file.name.toLowerCase()) activeSavedFile = '';
          filesStatus.textContent = `Deleted "${file.name}".`;
          await renderSavedFilesList();
        } catch (error) {
          filesStatus.textContent = error.message;
        }
      });

      actions.append(openBtn, renameBtn, deleteBtn);
      row.append(info, actions);
      savedFilesList.append(row);
    }
  } catch (error) {
    filesStatus.textContent = error.message;
  }
}

async function openFilesDialog(mode = 'open') {
  closeMenu();
  filesStatus.textContent = '';
  filesNameInput.value = activeSavedFile || '';
  await renderSavedFilesList();
  if (!filesDialog.open) filesDialog.showModal();
  if (mode === 'save' || !savedFilesList.querySelector('.saved-file-row')) {
    filesNameInput.focus();
    filesNameInput.select();
  } else {
    savedFilesList.querySelector('button')?.focus();
  }
}

filesSaveForm.addEventListener('submit', async event => {
  event.preventDefault();
  filesStatus.textContent = '';
  try {
    const saved = await saveSavedFile(filesNameInput.value, state.document);
    activeSavedFile = saved.name;
    filesNameInput.value = saved.name;
    filesStatus.textContent = `Saved "${saved.name}" in browser storage.`;
    $('message').textContent = `Saved "${saved.name}".`;
    await renderSavedFilesList();
  } catch (error) {
    filesStatus.textContent = error.message;
  }
});
$('files-close').addEventListener('click', () => { filesDialog.close(); focusEntry(); });
$('files-import').addEventListener('click', () => { filesDialog.close(); $('open-file').click(); });
$('files-export').addEventListener('click', () => named('save'));

function hasDocumentWork() {
  return documentForFile(state).problems.some(problem => Object.keys(problem.variables).length ||
    problem.pages.some(page => page.draft?.input || page.history.length ||
      page.graph || page.sheet || page.data || page.python?.source ||
      page.notes?.blocks?.some(b => b.text || b.source) || page.geometry?.objects?.length || page.widget || page.program?.source));
}

function openDocument(contents) {
  try {
    const opened = decodeDocument(contents);
    if (!hasDocumentWork() || window.confirm('Replace the current document? Save a copy first to keep it.')) {

      replaceContext('document', { document: opened });
    }
  } catch (error) {
    $('message').textContent = 'Could not open document. ' + error.message;
  }
}
$('open-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    if (file.size > 32_000_000) throw new RangeError('File exceeds the supported size.');
    openDocument(await file.text());
  } catch (error) { $('message').textContent = 'Could not open document. ' + error.message; }
});

if (!native) {
  // Initialize the calculation engine while the workspace renders.
  try { prepareWorker(); } catch { /* Retry when an expression is submitted. */ }
}
render();
focusEntry();
if (native) {
  native.menu = () => { if (!document.querySelector('dialog[open]')) named('calc-menu'); };
  native.receive = response => receiveResult(JSON.parse(response));
  native.open = openDocument;
  native.report = message => { $('message').textContent = message; };
} else if ('serviceWorker' in navigator) {
  fetch('./offline.js', { method: 'HEAD', cache: 'no-cache' }).then(response => {
    if (response.ok) return navigator.serviceWorker.register('./offline.js', { updateViaCache: 'none' });
  }).catch(() => {});
}

paperEl?.addEventListener('pointerdown', event => {
  const sec = event.target.closest('.paper-split > section[data-pane-index]');
  if (!sec) return;
  const idx = Number(sec.dataset.paneIndex);
  if (Number.isInteger(idx) && idx !== (pageOf(state).activePane ?? 0)) {
    dispatch({ type: 'setActivePane', index: idx });
  }
});
