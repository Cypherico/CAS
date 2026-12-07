import { emptyGeometry, emptyNotes, emptyPage, emptyProblem, emptyProgram, emptyWidget, newDocument } from './documents.mjs';
import { emptySheet, emptyData } from '../spreadsheet/data.mjs';
import { emptyGraph } from '../graphs/graph.mjs';

export function createSession(document = newDocument()) {
  return { document, scratch: emptyProblem(), inScratch: false, problem: 0, page: 0,
    input: '', start: 0, end: 0, picked: -1, latch: '', pending: null, undo: null, error: '', notice: '' };
}
export const problemOf = state => state.inScratch ? state.scratch : state.document.problems[state.problem];
export const pageOf = state => problemOf(state).pages[state.inScratch ? 0 : state.page];
const applyInput = (state, input, start, end = start) => ({ ...state, input, start, end, picked: -1, error: '', notice: '' });

function replacePage(state, page, variables = problemOf(state).variables) {
  const problem = problemOf(state);
  const pages = problem.pages.map((existing, index) => index === (state.inScratch ? 0 : state.page) ? page : existing);
  const next = { ...problem, pages, variables };
  if (state.inScratch) return { ...state, scratch: next };
  const problems = state.document.problems.map((value, index) => index === state.problem ? next : value);
  return { ...state, document: { ...state.document, problems } };
}

export function reduce(state, action) {
  const page = pageOf(state);
  switch (action.type) {
    case 'input': return applyInput(state, action.input.slice(0, 2048), action.start, action.end);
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
        return { ...replacePage(state, { ...page, history: page.history.filter((_, i) => i !== Math.floor(state.picked / 2)) }), picked: -1 };
      }
      const collapsed = state.start === state.end;
      const start = Math.max(0, state.start - (collapsed && !action.forward ? 1 : 0));
      const end = state.end + (collapsed && action.forward ? 1 : 0);
      return applyInput(state, state.input.slice(0, start) + state.input.slice(end), start);
    }
    case 'pick': return { ...state, picked: action.index };
    case 'latch': return { ...state, latch: state.latch === action.key ? '' : action.key };
    case 'python': return page.python ? replacePage(state, { ...page, python: { source: action.source } }) : state;
    case 'notes': return page.notes ? replacePage(state, { ...page, notes: action.notes }, action.variables ?? problemOf(state).variables) : state;
    case 'geometry': return page.geometry ? replacePage(state, { ...page, geometry: action.geometry }) : state;
    case 'widget': return page.widget ? replacePage(state, { ...page, widget: action.widget }) : state;
    case 'program': return page.program ? replacePage(state, { ...page, program: action.program }) : state;
    case 'storeVariable': return replacePage(state, page, { ...problemOf(state).variables, [action.name]: action.value });
    case 'sheet': return page.sheet ? replacePage(state, { ...page, sheet: action.sheet }) : state;
    case 'data': return page.data ? replacePage(state, { ...page, data: action.data }) : state;
    case 'graph': return page.graph ? replacePage(state, { ...page, graph: action.graph }) : state;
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
      return { ...replacePage(state, { ans: result, history: [...page.history.slice(-199), row] }, variables), undo: null, notice };
    }
    case 'cancel': return { ...state, pending: null, picked: -1, latch: '', error: action.message ?? '', notice: '' };
    case 'clear': return state.pending ? state : {
      ...replacePage(state, { ...page, history: [] }), picked: -1, undo: page.history,
    };
    case 'undo': return state.undo && !state.pending ?
      { ...replacePage(state, { ...page, history: state.undo }), picked: -1, undo: null } : state;
    case 'settings': return { ...state, document: { ...state.document, settings: action.settings } };
    case 'scratch': return applyInput({ ...state, pending: null, inScratch: !state.inScratch, undo: null }, '', 0);
    case 'document': return { ...createSession(action.document), scratch: state.scratch };
    case 'page': return applyInput({ ...state, inScratch: false, pending: null, problem: action.problem, page: action.page, undo: null }, '', 0);
    case 'closePage': {
      const problem = state.document.problems[action.problem];
      if (!problem?.pages[action.page]) return state;
      const pages = problem.pages.filter((_, index) => index !== action.page);
      if (!pages.length) pages.push(emptyPage());
      const problems = state.document.problems.map((item, index) => index === action.problem ? { ...item, pages } : item);
      const next = { ...state, document: { ...state.document, problems } };
      if (state.problem !== action.problem) return next;
      if (state.page > action.page) return { ...next, page: state.page - 1 };
      if (state.page !== action.page || state.inScratch) return next;
      return applyInput({ ...next, page: Math.min(state.page, pages.length - 1), pending: null, latch: '', undo: null }, '', 0);
    }
    case 'addProblem': {
      if (state.document.problems.length >= 32) return { ...state, error: 'Problem limit reached.' };
      const problems = [...state.document.problems, emptyProblem()];
      return applyInput({ ...state, document: { ...state.document, problems }, inScratch: false, pending: null,
        problem: problems.length - 1, page: 0, undo: null }, '', 0);
    }
    case 'addPage': {
      const current = state.document.problems[state.problem];
      if (current.pages.length >= 32) return { ...state, error: 'Page limit reached.' };
      const content = action.graph ? { graph: emptyGraph() } : action.sheet ? { sheet: emptySheet() } :
        action.data ? { data: { ...emptyData(), ...action.data } } : action.python ? { python: { source: '' } } :
        action.notes ? { notes: emptyNotes() } :
        action.geometry ? { geometry: emptyGeometry() } : action.widget ? { widget: emptyWidget() } : action.program ? { program: emptyProgram() } : action.customPage ? action.customPage : {};
      const problems = state.document.problems.map((item, index) => index === state.problem ?
        { ...item, pages: [...item.pages, { ...emptyPage(), ...content }] } : item);
      return applyInput({ ...state, document: { ...state.document, problems }, inScratch: false,
        pending: null, page: current.pages.length, undo: null }, '', 0);
    }
    default: return state;
  }
}
