import { validSheet, validData } from '../spreadsheet/data.mjs';
import { parse } from './parser.mjs';
import { defaultGraphDecimals, validSlider, validWindow } from '../graphs/graph.mjs';
import { validGraph3d } from '../graphs/graph3d.mjs';

export const initialSettings = {
  mode: 'auto', angle: 'radian', complex: 'real', digits: 12, graphDecimals: defaultGraphDecimals,
  expFormat: 'normal', vectorFormat: 'rectangular', base: 'decimal', unitSystem: 'si',
};
export const storageKey = 'study-cas-document-v1';
export const emptyNotes = () => ({ blocks: [{ kind: 'text', text: '', style: 'body' }] });
export const emptyGeometry = () => ({ objects: [], axes: true, grid: true, measurements: [] });
export const emptyWidget = () => ({ kind: 'quadratic', params: { a: 1, b: -2, c: -3 } });
export const emptyProgram = () => ({ name: 'myprog', kind: 'prgm', params: [], lib: null, source: 'Disp "Hello, Study CAS"' });
export const emptyPage = () => ({ history: [], ans: null });
export const emptyProblem = () => ({ variables: {}, locks: [], pages: [emptyPage()] });
export function newDocument() {
  return { format: 'study-cas', version: 1, settings: { ...initialSettings }, problems: [emptyProblem()] };
}

const documentLimit = 8_000_000;
const fail = () => { throw new TypeError('Invalid or unsupported Study CAS document.'); };
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const name = value => typeof value === 'string' && value.length <= 2048 &&
  !/^(?:constructor|__proto__|prototype|tostring|valueof|hasownproperty)$/i.test(value) &&
  /^[a-zα-ωΑ-ΩΔΣΠχ_][a-z\d_α-ωΑ-ΩΔΣΠχ²̄̂°µμΩÅ.]*$/i.test(value);

const allowedOps = new Set([
  '+', '-', '*', '/', '^', '.+', '.-', '.*', './', '.^',
  '=', '≤', '≥', '≠', '<', '>', 'and', 'or', 'xor', 'nand', 'nor', '⇒', '⇔',
  '|', '&', '∠', '►', "'", 'not',
]);

const allowedSymbolicFunctions = new Set([
  'sqrt', 'root', 'sin', 'cos', 'tan', 'csc', 'sec', 'cot',
  'arcsin', 'arccos', 'arctan', 'arccsc', 'arcsec', 'arccot',
  'sinh', 'cosh', 'tanh', 'csch', 'sech', 'coth',
  'arcsinh', 'arccosh', 'arctanh', 'arccsch', 'arcsech', 'arccoth',
  'ln', 'log', 'exp', 'abs', 'sign', 'floor', 'ceiling', 'round', 'ipart', 'fpart', 'int',
  'd', 'taylor', 'integral', 'nint', 'domain', 'limit', 'sumseq', 'prodseq', 'series', 'dominantterm',
  'when', 'piecewise', 'iffn', 'conj', 'real', 'imag', 'angle', 'desolve', 'impdif',
]);

function validateValue(value, depth = 0) {
  if (depth > 128 || !record(value)) fail();
  const child = item => validateValue(item, depth + 1);
  switch (value.type) {
    case 'void': case 'undef': case 'done': break;
    case 'exact':
      if (typeof value.n !== 'string' || typeof value.d !== 'string' ||
          !/^-?(0|[1-9]\d{0,299})$/.test(value.n) || !/^[1-9]\d{0,299}$/.test(value.d)) fail();
      if (value.base !== undefined && ![2, 10, 16].includes(value.base)) fail();
      if (value.display !== undefined && !['dms', 'deg'].includes(value.display)) fail();
      break;
    case 'approximate':
      if (!Number.isFinite(value.value)) fail();
      if (value.display !== undefined && !['dms', 'deg'].includes(value.display)) fail();
      break;
    case 'symbol': if (!name(value.name)) fail(); break;
    case 'constant': if (!['pi', 'e', 'i', 'infinity'].includes(value.name)) fail(); break;
    case 'boolean': if (typeof value.value !== 'boolean') fail(); break;
    case 'string': if (typeof value.value !== 'string' || value.value.length > 4096) fail(); break;
    case 'angle': child(value.value); break;
    case 'polar': child(value.r); child(value.theta); break;
    case 'quantity':
      child(value.value);
      if (!Array.isArray(value.units) || value.units.length > 32) fail();
      for (const pair of value.units) {
        if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== 'string' || !Number.isInteger(pair[1])) fail();
      }
      break;
    case 'callable':
      if (!['func', 'prgm'].includes(value.kind) || !Array.isArray(value.params) ||
          !value.params.every(name) || typeof value.source !== 'string' || value.source.length > 2048) fail();
      if (value.definitionIndex !== undefined) {
        const definition = parse(value.source)[value.definitionIndex];
        if (value.kind !== 'func' || !Number.isInteger(value.definitionIndex) ||
            !['define', 'store', 'assign'].includes(definition?.type) || definition.target?.kind !== 'call' ||
            JSON.stringify(definition.target.params) !== JSON.stringify(value.params)) fail();
        value.body = definition.value;
      }
      if (value.lib !== undefined && value.lib !== null && !['pub', 'priv'].includes(value.lib)) fail();
      break;
    case 'operation':
      if (!allowedOps.has(value.op)) fail();
      if (value.left !== undefined) child(value.left);
      child(value.right);
      break;
    case 'function':
      if (typeof value.name !== 'string' || !allowedSymbolicFunctions.has(value.name) ||
          !Array.isArray(value.args) || value.args.length > (value.name === 'piecewise' ? 512 : 16)) fail();
      if (value.radians !== undefined && (value.radians !== true || !['sin', 'cos'].includes(value.name) || value.args.length !== 1)) fail();
      value.args.forEach(child);
      break;
    case 'list':
      if (!Array.isArray(value.items) || value.items.length > 512) fail();
      value.items.forEach(child);
      break;
    case 'matrix': {
      if (!Array.isArray(value.rows) || !Array.isArray(value.rows[0]) || value.rows.length > 64) fail();
      const width = value.rows[0].length;
      if (!width || width > 64 || value.rows.length * width > 512) fail();
      for (const row of value.rows) {
        if (!Array.isArray(row) || row.length !== width) fail();
        for (const element of row) {
          if (['matrix', 'list', 'callable'].includes(element?.type)) fail();
          child(element);
        }
      }
      break;
    }
    default: fail();
  }
}


function validNotes(notes) {
  if (!record(notes) || !Array.isArray(notes.blocks) || notes.blocks.length < 1 || notes.blocks.length > 200) return false;
  for (const block of notes.blocks) {
    if (!record(block)) return false;
    if (block.kind === 'text') {
      if (typeof block.text !== 'string' || block.text.length > 16000) return false;
      if (block.style !== undefined && !['body', 'heading'].includes(block.style)) return false;
    } else if (block.kind === 'math') {
      if (typeof block.source !== 'string' || block.source.length > 2048) return false;
      if (block.output !== undefined && (typeof block.output !== 'string' || block.output.length > 4096)) return false;
      if (block.error !== undefined && (typeof block.error !== 'string' || block.error.length > 1024)) return false;
      if (block.result !== undefined) validateValue(block.result);
    } else {
      return false;
    }
  }
  return true;
}


function validGeometry(geometry) {
  if (!record(geometry) || !Array.isArray(geometry.objects) || geometry.objects.length > 256) return false;
  if (geometry.axes !== undefined && typeof geometry.axes !== 'boolean') return false;
  if (geometry.grid !== undefined && typeof geometry.grid !== 'boolean') return false;
  if (geometry.snap !== undefined && typeof geometry.snap !== 'boolean') return false;
  const pointIds = new Set();
  for (const obj of geometry.objects) {
    if (!record(obj) || typeof obj.id !== 'string' || typeof obj.kind !== 'string') return false;
    if (obj.kind === 'point') {
      if (!Number.isFinite(obj.x) || !Number.isFinite(obj.y)) return false;
      if (obj.constraint !== undefined) {
        if (!record(obj.constraint) || !['midpoint', 'perp-bisector-dir', 'perp-dir', 'parallel-dir'].includes(obj.constraint.kind)) return false;
        if (typeof obj.constraint.a !== 'string' || typeof obj.constraint.b !== 'string') return false;
        if ((obj.constraint.kind === 'perp-dir' || obj.constraint.kind === 'parallel-dir') && typeof obj.constraint.c !== 'string') return false;
        if (obj.constraint.kind === 'perp-bisector-dir' && typeof obj.constraint.m !== 'string') return false;
      }
      pointIds.add(obj.id);
    }
  }
  for (const obj of geometry.objects) {
    if (obj.kind === 'point') {
      if (obj.constraint) {
        if (!pointIds.has(obj.constraint.a) || !pointIds.has(obj.constraint.b)) return false;
        if (obj.constraint.c !== undefined && !pointIds.has(obj.constraint.c)) return false;
        if (obj.constraint.m !== undefined && !pointIds.has(obj.constraint.m)) return false;
      }
    } else if (['segment', 'line', 'ray', 'vector'].includes(obj.kind)) {
      if (typeof obj.a !== 'string' || typeof obj.b !== 'string' || !pointIds.has(obj.a) || !pointIds.has(obj.b)) return false;
    } else if (obj.kind === 'circle') {
      if (typeof obj.center !== 'string' || typeof obj.edge !== 'string' || !pointIds.has(obj.center) || !pointIds.has(obj.edge)) return false;
    } else if (obj.kind === 'polygon') {
      if (!Array.isArray(obj.points) || obj.points.length < 3 || !obj.points.every(p => typeof p === 'string' && pointIds.has(p))) return false;
    } else return false;
  }
  if (geometry.measurements !== undefined) {
    if (!Array.isArray(geometry.measurements) || geometry.measurements.length > 64) return false;
    for (const m of geometry.measurements) {
      if (!record(m) || !['length', 'angle', 'area'].includes(m.kind)) return false;
      if (typeof m.a !== 'string' || typeof m.b !== 'string' || !pointIds.has(m.a) || !pointIds.has(m.b)) return false;
      if ((m.kind === 'angle' || m.kind === 'area') && (typeof m.c !== 'string' || !pointIds.has(m.c))) return false;
    }
  }
  return true;
}


function validWidget(widget) {
  if (!record(widget)) return false;
  if (!['quadratic', 'unit-circle', 'normal', 'tvm', 'matrix'].includes(widget.kind)) return false;
  if (!record(widget.params)) return false;
  const entries = Object.entries(widget.params);
  if (entries.length > 16) return false;
  const validParamValue = v =>
    (typeof v === 'number' && Number.isFinite(v)) ||
    typeof v === 'boolean' ||
    (typeof v === 'string' && v.length <= 128) ||
    (Array.isArray(v) && v.length <= 16 && v.every(item =>
      (typeof item === 'number' && Number.isFinite(item)) ||
      (Array.isArray(item) && item.length <= 16 && item.every(cell => typeof cell === 'number' && Number.isFinite(cell)))));
  if (!entries.every(([k, v]) => typeof k === 'string' && k.length <= 32 && validParamValue(v))) return false;
  if (widget.kind === 'matrix') {
    const { size, a, b } = widget.params;
    if (size !== 2 && size !== 3) return false;
    if (!Array.isArray(a) || a.length < size || a.length > 3 ||
        !a.every(row => Array.isArray(row) && row.length >= size && row.length <= 3 && row.every(c => typeof c === 'number' && Number.isFinite(c)))) return false;
    if (!Array.isArray(b) || b.length < size || b.length > 3 ||
        !b.every(c => typeof c === 'number' && Number.isFinite(c))) return false;
  }
  return true;
}


function validProgram(program) {
  if (!record(program)) return false;
  if (typeof program.name !== 'string' || program.name.length > 64) return false;
  if (!['prgm', 'func'].includes(program.kind)) return false;
  if (!Array.isArray(program.params) || program.params.length > 16 ||
      !program.params.every(p => typeof p === 'string' && p.length <= 32)) return false;
  if (program.lib !== null && program.lib !== undefined && !['pub', 'priv'].includes(program.lib)) return false;
  if (typeof program.source !== 'string' || program.source.length > 16000) return false;
  return true;
}

function validDraft({ input, start, end }) {
  return typeof input === 'string' && input.length <= 2048 && Number.isInteger(start) &&
    Number.isInteger(end) && start >= 0 && end >= start && end <= input.length;
}

export function pageEntry(page) {
  const { input = '', start = 0, end = 0 } = page.draft ?? {};
  return { input, start, end };
}

function validateDocument(doc) {
  if (!record(doc) || doc.format !== 'study-cas' || doc.version !== 1 || !record(doc.settings)) fail();
  const { mode, angle, complex, digits, graphDecimals, expFormat, vectorFormat, base, unitSystem } = doc.settings;
  if (!['auto', 'exact', 'approximate'].includes(mode) || !['radian', 'degree', 'gradian'].includes(angle) ||
      !['real', 'rectangular', 'polar'].includes(complex) || !Number.isInteger(digits) || digits < 1 || digits > 15) fail();
  if (expFormat !== undefined && !['normal', 'scientific', 'engineering'].includes(expFormat)) fail();
  if (vectorFormat !== undefined && !['rectangular', 'cylindrical', 'spherical'].includes(vectorFormat)) fail();
  if (base !== undefined && !['decimal', 'hex', 'binary'].includes(base)) fail();
  if (graphDecimals !== undefined && (!Number.isInteger(graphDecimals) || graphDecimals < 0 || graphDecimals > 15)) fail();
  if (unitSystem !== undefined && !['si', 'eng'].includes(unitSystem)) fail();
  if (!Array.isArray(doc.problems) || doc.problems.length < 1 || doc.problems.length > 32) fail();
  for (const problem of doc.problems) {
    if (!record(problem) || !record(problem.variables) || !Array.isArray(problem.pages) ||
        problem.pages.length < 1 || problem.pages.length > 32 || Object.keys(problem.variables).length > 256) fail();
    if (problem.locks !== undefined && (!Array.isArray(problem.locks) || !problem.locks.every(name))) fail();
    for (const [key, value] of Object.entries(problem.variables)) {
      if (!name(key)) fail();
      validateValue(value);
    }
    const validatePage = (page, allowNested) => {
      if (!record(page) || !Array.isArray(page.history) || page.history.length > 200) fail();
      if ([page.graph, page.sheet, page.data, page.python, page.notes, page.geometry, page.widget, page.program].filter(value => value !== undefined).length > 1 ||
          (page.sheet !== undefined && !validSheet(page.sheet)) ||
          (page.python !== undefined && (!record(page.python) || typeof page.python.source !== 'string' ||
            page.python.source.length > 16000)) ||
          (page.notes !== undefined && !validNotes(page.notes)) ||
          (page.geometry !== undefined && !validGeometry(page.geometry)) ||
          (page.widget !== undefined && !validWidget(page.widget)) ||
          (page.program !== undefined && !validProgram(page.program)) ||
          (page.data !== undefined && !validData(page.data))) fail();
      if (page.graph?.scatter !== undefined && (!record(page.graph.scatter) ||
          !['x', 'y'].every(key => typeof page.graph.scatter[key] === 'string' && page.graph.scatter[key].length <= 2048))) fail();
      if (page.graph?.sliders !== undefined && (!Array.isArray(page.graph.sliders) || page.graph.sliders.length > 8 ||
          !page.graph.sliders.every(validSlider) || new Set(page.graph.sliders.map(slider => slider.name)).size !== page.graph.sliders.length)) fail();
      if (page.graph !== undefined && (!record(page.graph) || !validWindow(page.graph.window) ||
          (page.graph.hiddenCurves !== undefined && (!Array.isArray(page.graph.hiddenCurves) ||
            page.graph.hiddenCurves.length > 8 || new Set(page.graph.hiddenCurves).size !== page.graph.hiddenCurves.length ||
            !page.graph.hiddenCurves.every(index => Number.isInteger(index) && index >= 0 &&
              index < (page.graph.expressions?.length ?? 0)))) ||
          (page.graph.axesHidden !== undefined && typeof page.graph.axesHidden !== 'boolean') ||
          (page.graph.entryHidden !== undefined && typeof page.graph.entryHidden !== 'boolean') ||
          (page.graph.grid !== undefined && !['none', 'lined', 'dotted'].includes(page.graph.grid)) ||
          (page.graph.userWindow !== undefined && !validWindow(page.graph.userWindow)) ||
          (page.graph.geometry !== undefined && !validGeometry(page.graph.geometry)) ||
          (page.graph.mode3d !== undefined && typeof page.graph.mode3d !== 'boolean') ||
          (page.graph.graph3d !== undefined && !validGraph3d(page.graph.graph3d)) ||
          !Array.isArray(page.graph.expressions) || page.graph.expressions.length < 1 || page.graph.expressions.length > 8 ||
          !page.graph.expressions.every(source => typeof source === 'string' && source.length <= 2048))) fail();
      if (page.draft !== undefined && (!record(page.draft) || !validDraft(page.draft))) fail();
      if (page.ans !== null) validateValue(page.ans);
      for (const item of page.history) {
        if (!record(item) || typeof item.source !== 'string' || typeof item.forceApproximate !== 'boolean') fail();
        if (item.output !== undefined && (!Array.isArray(item.output) || !item.output.every(s => typeof s === 'string'))) fail();
        item.ast = parse(item.source);
        validateValue(item.result);
      }
      if (page.layout !== undefined) {
        if (!allowNested || !['single', 'split-h', 'split-v', 'grid-2x2'].includes(page.layout)) fail();
      }
      if (page.activePane !== undefined) {
        if (!allowNested || !Number.isInteger(page.activePane) || page.activePane < 0 || page.activePane > 3) fail();
      }
      if (page.panes !== undefined) {
        if (!allowNested || !Array.isArray(page.panes) || page.panes.length > 3) fail();
        for (const pane of page.panes) validatePage(pane, false);
      }
    };
    for (const page of problem.pages) validatePage(page, true);
  }
  return doc;
}

export function decodeDocument(text) {
  if (text.length > documentLimit) throw new RangeError('Document exceeds the 8 million character limit.');
  return validateDocument(JSON.parse(text));
}

export function encodeDocument(doc) {
  const text = JSON.stringify(doc);
  if (text.length > documentLimit) throw new RangeError('Document exceeds the 8 million character limit.');
  return text;
}

export function decodeRecovery(text) {
  if (text.length > documentLimit) throw new RangeError('Recovery exceeds the 8 million character limit.');
  const saved = JSON.parse(text);
  if (saved?.format === 'study-cas') return { document: validateDocument(saved) };
  if (saved?.format !== 'study-cas-recovery' || saved.version !== 1) fail();
  const document = validateDocument(saved.document);
  const { problem, page, input, start, end } = saved;
  if (!Number.isInteger(problem) || !Number.isInteger(page) || !document.problems[problem]?.pages[page]) return { document };
  if (!validDraft(saved)) return { document, problem, page, ...(document.problems[problem].pages[page].draft ? pageEntry(document.problems[problem].pages[page]) : {}) };
  return { document, problem, page, input, start, end };
}

export function encodeRecovery({ document, problem, page, input, start, end }) {
  const text = JSON.stringify({ format: 'study-cas-recovery', version: 1, document, problem, page, input, start, end });
  if (text.length > documentLimit) throw new RangeError('Recovery exceeds the 8 million character limit.');
  return text;
}
