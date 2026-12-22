import { emptyGeometry, emptyNotes, emptyPage, emptyProblem, emptyProgram, emptyWidget, newDocument, pageEntry } from './documents.mjs';
import { emptySheet, emptyData } from '../spreadsheet/data.mjs';
import { emptyGraph } from '../graphs/graph.mjs';

export function createSession(document = newDocument()) {
  return { document, scratch: emptyProblem(), inScratch: false, problem: 0, page: 0,
    ...pageEntry(document.problems[0].pages[0]), picked: -1, latch: '', pending: null, undo: null, error: '', notice: '' };
}
export const problemOf = state => state.inScratch ? state.scratch : state.document.problems[state.problem];
export const pageOf = state => problemOf(state).pages[state.inScratch ? 0 : state.page];
export const pagePanes = page => {
  if (!page?.layout || page.layout === 'single') return [page];
  const need = page.layout === 'grid-2x2' ? 4 : 2;
  return [page, ...(page.panes ?? [])].slice(0, need);
};
export const activePaneOf = page => {
  const panes = pagePanes(page);
  const idx = page?.activePane ?? 0;
  return panes[idx] ?? panes[0];
};
const paneContent = app => {
  if (app === 'graph') return { graph: emptyGraph() };
  if (app === 'sheet') return { sheet: emptySheet() };
  if (app === 'data') return { data: emptyData() };
  if (app === 'python') return { python: { source: '' } };
  if (app === 'notes') return { notes: emptyNotes() };
  if (app === 'geometry') return { geometry: emptyGeometry() };
  if (app === 'widget') return { widget: emptyWidget() };
  if (app === 'program') return { program: emptyProgram() };
  return {};
};
const applyInput = (state, input, start, end = start) => ({ ...state, input, start, end, picked: -1, error: '', notice: '' });

function replacePage(state, page, variables = problemOf(state).variables) {
  const problem = problemOf(state);
  const pages = problem.pages.map((existing, index) => index === (state.inScratch ? 0 : state.page) ? page : existing);
  const next = { ...problem, pages, variables };
  if (state.inScratch) return { ...state, scratch: next };
  const problems = state.document.problems.map((value, index) => index === state.problem ? next : value);
  return { ...state, document: { ...state.document, problems } };
}

function replaceActivePane(state, nextPane, variables = problemOf(state).variables) {
  const page = pageOf(state);
  const pane = activePaneOf(page);
  const idx = page?.activePane ?? 0;
  if (!page?.layout || page.layout === 'single' || idx === 0) return replacePage(state, nextPane, variables);
  const panes = [...(page.panes ?? [])];
  panes[idx - 1] = nextPane;
  return replacePage(state, { ...page, panes }, variables);
}

// Keep live keystrokes in the editor. Snapshot them only at navigation or export.
function captureDraft(state) {
  const page = pageOf(state);
  const { input, start, end } = state;
  if (page.graph || page.sheet || page.data || page.python || page.notes || page.geometry || page.widget || page.program ||
      (!input && !page.draft) || (page.draft?.input === input && page.draft.start === start && page.draft.end === end)) return state;
  const updated = { ...page };
  if (input) updated.draft = { input, start, end };
  else delete updated.draft;
  return replacePage(state, updated);
}

export function documentForFile(state) {
  return state.inScratch ? state.document : captureDraft(state).document;
}

function activatePage(state) {
  const { input, start, end } = pageEntry(pageOf(state));
  return applyInput({ ...state, pending: null, undo: null, latch: '' }, input, start, end);
}

export function reduce(state, action) {
  const page = pageOf(state);
  const pane = activePaneOf(page);
  switch (action.type) {
    case 'input': {
      if (action.input.length > 2048) return { ...state, error: 'Entry exceeds 2048 characters.' };
      return applyInput(state, action.input, action.start, action.end);
    }
    case 'selection': return { ...state, start: action.start, end: action.end, picked: -1 };
    case 'insert': {
      const left = action.start ?? state.start;
      const start = left + action.offset;
      const input = state.input.slice(0, left) + action.text + state.input.slice(state.end);
      if (input.length > 2048) return { ...state, error: 'Entry exceeds 2048 characters.' };
      const end = input[start] === '□' ? start + 1 : start;
      return applyInput({ ...state, latch: '' }, input, start, end);
    }
    case 'move': {
      const pos = action.direction < 0 ? state.start : state.end;
      const offset = state.start === state.end ? action.direction : 0;
      return applyInput(state, state.input, Math.min(state.input.length, Math.max(0, pos + offset)));
    }
    case 'delete': {
      if (state.picked >= 0) {
        if (state.pending) return state;
        return { ...replaceActivePane(state, { ...pane, history: pane.history.filter((_, i) => i !== Math.floor(state.picked / 2)) }), picked: -1 };
      }
      const collapsed = state.start === state.end;
      const start = Math.max(0, state.start - (collapsed && !action.forward ? 1 : 0));
      const end = state.end + (collapsed && action.forward ? 1 : 0);
      return applyInput(state, state.input.slice(0, start) + state.input.slice(end), start);
    }
    case 'pick': return { ...state, picked: action.index };
    case 'latch': return { ...state, latch: state.latch === action.key ? '' : action.key };
    case 'python': return pane.python ? replaceActivePane(state, { ...pane, python: { source: action.source } }) : state;
    case 'notes': return pane.notes ? replaceActivePane(state, { ...pane, notes: action.notes }, action.variables ?? problemOf(state).variables) : state;
    case 'geometry': return pane.geometry ? replaceActivePane(state, { ...pane, geometry: action.geometry }) : state;
    case 'widget': return pane.widget ? replaceActivePane(state, { ...pane, widget: action.widget }) : state;
    case 'program': return pane.program ? replaceActivePane(state, { ...pane, program: action.program }) : state;
    case 'storeVariable': return replacePage(state, page, { ...problemOf(state).variables, [action.name]: action.value });
    case 'sheet': return pane.sheet ? replaceActivePane(state, { ...pane, sheet: action.sheet }) : state;
    case 'data': return pane.data ? replaceActivePane(state, { ...pane, data: action.data }) : state;
    case 'graph': return pane.graph ? replaceActivePane(state, { ...pane, graph: action.graph }) : state;
    case 'start': return { ...state, pending: action.pending, error: '', notice: '', latch: '' };
    case 'resolve': {
      if (state.pending?.id !== action.response.id) return state;
      const pending = state.pending;
      state = { ...state, pending: null };
      if (action.response.error) return { ...state, error: action.response.error };
      const { ast, result, variables: scope, notice } = action.response;
      const variables = { ...scope };
      for (const name of pending.linkedLists ?? []) {
        if (Object.hasOwn(problemOf(state).variables, name)) variables[name] = problemOf(state).variables[name];
        else delete variables[name];
      }
      const row = { source: pending.source, forceApproximate: pending.forceApproximate, ast, result };
      if (state.input === pending.source) state = applyInput(state, '', 0);
      return { ...replaceActivePane(state, { ...pane, ans: result, history: [...pane.history.slice(-199), row] }, variables), undo: null, notice };
    }
    case 'cancel': return { ...state, pending: null, picked: -1, latch: '', error: action.message ?? '', notice: '' };
    case 'clear': return state.pending ? state : {
      ...replaceActivePane(state, { ...pane, history: [] }), picked: -1, undo: pane.history,
    };
    case 'undo': return state.undo && !state.pending ?
      { ...replaceActivePane(state, { ...pane, history: state.undo }), picked: -1, undo: null } : state;
    case 'settings': return { ...state, document: { ...state.document, settings: action.settings } };
    case 'scratch': return activatePage({ ...captureDraft(state), inScratch: !state.inScratch });
    case 'document': return { ...createSession(action.document), scratch: state.scratch };
    case 'page': return activatePage({ ...captureDraft(state), inScratch: false, problem: action.problem, page: action.page });
    case 'closePage': {
      const problem = state.document.problems[action.problem];
      if (!problem?.pages[action.page]) return state;
      const pages = problem.pages.filter((_, index) => index !== action.page);
      if (!pages.length) pages.push(emptyPage());
      const problems = state.document.problems.map((item, index) => index === action.problem ? { ...item, pages } : item);
      const next = { ...state, document: { ...state.document, problems } };
      if (state.problem !== action.problem) return next;
      if (state.page > action.page) return { ...next, page: state.page - 1 };
      if (state.page !== action.page) return next;
      next.page = Math.min(state.page, pages.length - 1);
      return state.inScratch ? next : activatePage(next);
    }
    case 'addProblem': {
      if (state.document.problems.length >= 32) return { ...state, error: 'Problem limit reached.' };
      state = captureDraft(state);
      const problems = [...state.document.problems, emptyProblem()];
      return applyInput({ ...state, document: { ...state.document, problems }, inScratch: false, pending: null,
        problem: problems.length - 1, page: 0, undo: null }, '', 0);
    }
    case 'setLayout': {
      if (state.inScratch) return state;
      const layout = action.layout;
      if (!['single', 'split-h', 'split-v', 'grid-2x2'].includes(layout)) return state;
      const need = layout === 'single' ? 0 : layout === 'grid-2x2' ? 3 : 1;
      const panes = [...(page.panes ?? [])];
      const defaults = ['graph', 'sheet', 'notes'];
      while (panes.length < need) {
        const app = panes.length === 0 && page.graph ? 'calculator' : defaults[panes.length] ?? 'calculator';
        panes.push({ ...emptyPage(), ...paneContent(app) });
      }
      const activePane = Math.min(page.activePane ?? 0, need);
      return replacePage(state, { ...page, layout, panes: panes.slice(0, Math.max(panes.length, need)), activePane });
    }
    case 'setActivePane': {
      if (state.inScratch) return state;
      const max = pagePanes(page).length - 1;
      const activePane = Math.max(0, Math.min(max, action.index));
      return replacePage(state, { ...page, activePane });
    }
    case 'setPaneApp': {
      if (state.inScratch) return state;
      const fresh = { ...emptyPage(), ...paneContent(action.app) };
      const idx = page.activePane ?? 0;
      if (!page.layout || page.layout === 'single' || idx === 0) {
        const cleared = { ...page };
        for (const k of ['graph', 'sheet', 'data', 'python', 'notes', 'geometry', 'widget', 'program']) delete cleared[k];
        return replacePage(state, { ...cleared, ...fresh });
      }
      const panes = [...(page.panes ?? [])];
      panes[idx - 1] = fresh;
      return replacePage(state, { ...page, panes });
    }
    case 'addPage': {
      const current = state.document.problems[state.problem];
      if (current.pages.length >= 32) return { ...state, error: 'Page limit reached.' };
      state = captureDraft(state);
      const content = action.graph ? { graph: emptyGraph() } : action.sheet ? { sheet: emptySheet() } :
        action.data ? { data: { ...emptyData(), ...action.data } } : action.python ? { python: { source: '' } } :
        action.notes ? { notes: emptyNotes() } :
        action.geometry ? { geometry: emptyGeometry() } : action.widget ? { widget: emptyWidget() } : action.program ? { program: emptyProgram() } : action.customPage ? action.customPage : {};
      const problems = state.document.problems.map((item, index) => index === state.problem ?
        { ...item, pages: [...item.pages, { ...emptyPage(), ...content }] } : item);
      return applyInput({ ...state, document: { ...state.document, problems }, inScratch: false,
        pending: null, page: current.pages.length, undo: null }, '', 0);
    }
    case 'notify': return { ...state, notice: action.notice ?? '', error: action.error ?? '' };
    default: return state;
  }
}
