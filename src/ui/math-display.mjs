import { format } from '../core/values.mjs';
import { isBoundSymbol } from './editor.mjs';
import { eulerGlyph, mathCases, mathRadical } from './templates.mjs';

const namespace = 'http://www.w3.org/1998/Math/MathML';
const binding = { '→': 1, '|': 1, '⇔': 2, '⇒': 2, xor: 3, nor: 3, nand: 3, or: 3.5, and: 4, '=': 5, '<': 5, '>': 5, '≤': 5, '≥': 5, '≠': 5, '+': 10, '-': 10, '.+': 10, '.-': 10, '*': 20, '/': 20, '.*': 20, './': 20, '&': 25, '^': 40, '.^': 40 };
const glyphs = { '*': '·', '-': '−', pi: 'π', infinity: '∞' };
function node(tag, ...children) {
  const element = document.createElementNS(namespace, tag);
  element.append(...children);
  return element;
}
const operator = name => node('mo', glyphs[name] ?? name);
const grouped = child => node('mrow', operator('('), child, operator(')'));
function vector(items, render, opening, closing) {
  const nodes = [operator(opening)];
  for (const [i, item] of items.entries()) {
    if (i) nodes.push(operator(','));
    nodes.push(render(item));
  }
  return node('mrow', ...nodes, operator(closing));
}
const displayCache = new Map();
const DISPLAY_CACHE_LIMIT = 256;
const DISPLAY_CACHE_MAX_KEY_BYTES = 262144;
let displayCacheKeyBytes = 0;

export function clearMathDisplayCache() {
  displayCache.clear();
  displayCacheKeyBytes = 0;
}

function stableKeyStringify(obj) {
  return JSON.stringify(obj, (_, v) => (typeof v === 'bigint' ? `${v}n` : v));
}

function serializeBoundVars(variables) {
  if (!variables || typeof variables !== 'object') return [];
  return Object.keys(variables).sort().map(k => [k, variables[k]]);
}

export function mathDisplay(value, digits, settings = null, variables) {
  let cacheKey = null;
  try {
    cacheKey = stableKeyStringify([
      value,
      digits,
      settings?.base ?? '',
      settings?.angle ?? '',
      settings?.format ?? '',
      settings?.exponential ?? '',
      settings?.vectorFormat ?? '',
      settings?.complexFormat ?? '',
      settings?.mode ?? '',
      serializeBoundVars(variables),
    ]);
    if (cacheKey.length > 8192) cacheKey = null;
    if (cacheKey && displayCache.has(cacheKey)) {
      const hit = displayCache.get(cacheKey);
      displayCache.delete(cacheKey);
      displayCache.set(cacheKey, hit);
      return hit.cloneNode(true);
    }
  } catch {
    cacheKey = null;
  }
  const built = buildMathDisplay(value, digits, settings, variables);
  if (cacheKey !== null) {
    while ((displayCache.size >= DISPLAY_CACHE_LIMIT || displayCacheKeyBytes + cacheKey.length > DISPLAY_CACHE_MAX_KEY_BYTES) && displayCache.size > 0) {
      const oldestKey = displayCache.keys().next().value;
      displayCache.delete(oldestKey);
      displayCacheKeyBytes -= oldestKey.length;
    }
    displayCache.set(cacheKey, built);
    displayCacheKeyBytes += cacheKey.length;
    return built.cloneNode(true);
  }
  return built;
}

function buildMathDisplay(value, digits, settings = null, variables) {
  const scalar = text => text.startsWith('-')
    ? node('mrow', operator('-'), node('mn', text.slice(1))) : node('mn', text);

  function render(item, minimum = 0) {
    switch (item.type) {
      case 'void': return node('mi', '_');
      case 'undef': return node('mtext', 'undef');
      case 'done': return node('mtext', 'Done');
      case 'callable': return node('mtext', item.kind === 'prgm' ? 'Prgm' : 'Func');
      case 'angle': return node('mrow', operator('∠'), render(item.value, 50));
      case 'polar': return node('mrow', operator('('), render(item.r), operator('∠'), render(item.theta), operator(')'));
      case 'quantity': return node('mtext', format(item, digits, 0, false, settings));
      case 'exact': {
        const base = item.base ?? (item.d === '1' && settings?.base === 'binary' ? 2 : item.d === '1' && settings?.base === 'hex' ? 16 : 10);
        if (item.d === '1' && (base === 2 || base === 16)) return node('mn', format(item, digits, 0, false, settings));
        if (item.display === 'dms' || item.display === 'deg') return node('mn', format(item, digits, 0, false, settings));
        if (item.d !== '1') {
          const fraction = node('mfrac', node('mn', item.n.replace(/^-/, '')), node('mn', item.d));
          if (!item.n.startsWith('-')) return fraction;
          const negative = node('mrow', operator('-'), fraction);
          return minimum >= 30 ? grouped(negative) : negative;
        }
        return item.n.startsWith('-') && minimum >= 30 ? grouped(scalar(item.n)) : scalar(item.n);
      }
      case 'approximate': {
        const number = scalar(format(item, digits, 0, false, settings));
        return item.value < 0 && minimum >= 30 ? grouped(number) : number;
      }
      case 'symbol': case 'constant': {
        if (item.type === 'constant' && item.name === 'e') return eulerGlyph();
        const indexed = /^([a-z])_?(\d+)$/i.exec(item.name);
        const head = node('mi', indexed ? indexed[1] : glyphs[item.name] ?? item.name);
        if (item.type === 'constant' || isBoundSymbol(item.name, variables)) head.classList.add('bound-symbol');
        return indexed ? node('msub', head, node('mn', indexed[2])) : head;
      }
      case 'boolean': return node('mtext', String(item.value));
      case 'string': return node('mtext', JSON.stringify(item.value));
      case 'list': return vector(item.items, renderItem, '{', '}');
      case 'matrix': {
        const table = node('mtable', ...item.rows.map(row =>
          node('mtr', ...row.map(cell => node('mtd', render(cell))))));
        return node('mrow', operator('['), table, operator(']'));
      }
      case 'function':
        if (item.name === 'sqrt') return mathRadical(render(item.args[0]));
        if (item.name === 'root' && item.args.length === 2) return mathRadical(render(item.args[0]), render(item.args[1]));
        if (item.name === 'piecewise') return mathCases(item.args.map(renderItem));
        if (item.name === 'abs' && item.args.length === 1) return node('mrow', operator('|'), render(item.args[0]), operator('|'));
        if (item.name === 'log' && item.args.length === 2) {
          return node('mrow', node('msub', node('mi', 'log'), render(item.args[1])), grouped(render(item.args[0])));
        }
        return node('mrow', node('mi', item.name), vector(item.args, renderItem, '(', ')'));
      case 'operation': {
        const { op, left, right } = item;
        const level = binding[op] ?? 0;
        if (op === '/') return node('mfrac', render(left), render(right));
        if (op === '^') return node('msup', render(left, level + 1), render(right));
        if (op === 'not') {
          const inner = node('mrow', node('mtext', 'not\u00a0'), render(right, 5));
          return 4 < minimum ? grouped(inner) : inner;
        }
        if (op === '*' && left.type === 'exact' && left.n === '-1' && left.d === '1') {
          const negative = node('mrow', operator('-'), render(right, 30));
          return minimum > 30 ? grouped(negative) : negative;
        }
        const wordOps = ['or', 'and', 'xor', 'nand', 'nor'];
        const middle = wordOps.includes(op) ? node('mtext', '\u00a0' + op + '\u00a0') : operator(op);
        const expression = node('mrow', render(left, level), middle, render(right, level + Number(!['+', '*'].includes(op))));
        return level < minimum ? grouped(expression) : expression;
      }
      default: return node('mtext', format(item, digits, 0, false, settings));
    }
  }
  const renderItem = item => render(item);
  return node('math', render(value));
}
