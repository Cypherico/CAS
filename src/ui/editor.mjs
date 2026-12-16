import { catalog, commands } from '../core/engine.mjs';

import { reservedWords } from '../core/parser.mjs';

const pairs = { '(': ')', '[': ']', '{': '}' };
const closers = Object.values(pairs);
const openers = Object.fromEntries(Object.entries(pairs).map(([open, close]) => [close, open]));
const tokens = /"(?:[^"\\]|\\.)*(?:"|$)|(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?|[\p{L}_][\p{L}\p{M}\d_.►]*|[^]/giu;

export const statementCommands = ['define', 'DelVar', 'FiveNumSummary', 'OneVar', 'TwoVar', 'LinRegMx', 'LinRegBx', 'zInterval_1Prop'];
const commandCase = new Map([...catalog, ...statementCommands].map(name => [name.toLowerCase(), name]));
const callNames = Object.keys(commands).filter(name => name.length >= 3);
const identifier = /^[a-z][a-z\d_]{2,}$/i;

export function calculatorSpelling(source) {
  return source.replace(tokens, text => commandCase.get(text.toLowerCase()) ?? text);
}

function oneSpellingEdit(text, name) {
  if (Math.abs(text.length - name.length) > 1) return false;
  const first = [...text].findIndex((letter, i) => letter !== name[i]);
  if (first === -1) return text.length !== name.length;
  if (text.length > name.length) return text.slice(first + 1) === name.slice(first);
  if (text.length < name.length) return text.slice(first) === name.slice(first + 1);
  return text.slice(first + 1) === name.slice(first + 1) ||
    (text[first] === name[first + 1] && text[first + 1] === name[first] && text.slice(first + 2) === name.slice(first + 2));
}

export const spellingReviewMessage = 'Command spelling corrected. Review and press Enter.';

export function correctCommandSpelling(source, variables = {}, { definitions = true } = {}) {
  const keywords = new Set(), declarations = new Set();
  if (definitions) {
    const header = /(?:^|:)\s*(?:([a-z]+)\s+)?([\p{L}_][\p{L}\d_.]*)\s*\([^()]*\)\s*(:=|=(?!=))/giu;
    const strings = /"(?:[^"\\]|\\.)*(?:"|$)/gu;
    const unquoted = source.replace(strings, value => ' '.repeat(value.length));
    for (const match of unquoted.matchAll(header)) {
      const [, keyword, name, operator] = match;
      if (!keyword && operator !== ':=') continue;
      const key = keyword?.toLowerCase();
      if (key && key !== 'define') {
        if (!oneSpellingEdit(key, 'define') || Object.hasOwn(variables, key) || Object.hasOwn(commands, key)) continue;
        keywords.add(match.index + match[0].indexOf(keyword));
      }
      declarations.add(name.toLowerCase());
    }
  }
  const corrected = source.replace(tokens, (text, offset) => {
    if (keywords.has(offset)) return 'define';
    if (!identifier.test(text)) return text;
    const key = text.toLowerCase();
    if (reservedWords.has(key) || Object.hasOwn(variables, key) || Object.hasOwn(commands, key) || declarations.has(key) ||
        !/^\s*\(/.test(source.slice(offset + text.length))) return text;
    const matches = callNames.filter(name => oneSpellingEdit(key, name));
    if (matches.length !== 1) return text;
    return commandCase.get(matches[0]) ?? matches[0];
  });
  return corrected !== source && corrected.length <= 2048 ? calculatorSpelling(corrected) : null;
}

const displayToken = text => text === '*' || text === '×' ? '·' : commandCase.get(text.toLowerCase()) ?? text;
export const calculatorDisplay = source => source.replace(tokens, displayToken);

export function expressionBefore(source, start, end, mode) {
  let boundary = start;
  const stack = [];
  const operators = new Set(mode === 'power'
    ? ['+', '-', '−', '*', '×', '·', '/', '÷', ',', ';', ':', '|', '=', '<', '>', '≤', '≥', '≠', '→']
    : [',', ';', ':', '|', '=', '<', '>', '≤', '≥', '≠', '→']);
  for (const match of source.slice(start, end).matchAll(tokens)) {
    const [text] = match;
    const position = start + match.index;
    if (Object.hasOwn(pairs, text)) stack.push({ close: pairs[text], position });
    else if (closers.includes(text)) {
      if (stack.pop()?.close !== text) boundary = position + text.length;
    } else if (stack.length === 0 && operators.has(text)) boundary = position + text.length;
    else if (stack.length === 0 && /^(?:and|or)$/i.test(text)) boundary = position + text.length;
  }
  if (stack.length) return expressionBefore(source, stack.at(-1).position + 1, end, mode);
  while (boundary < end && /\s/u.test(source[boundary])) boundary++;
  while (end > boundary && /\s/u.test(source[end - 1])) end--;
  if (end <= boundary || !/[\p{L}\dπ∞□)\]}⁰¹²³⁴⁵⁶⁷⁸⁹!]$/u.test(source.slice(boundary, end))) return null;
  return [boundary, end];
}

function bracketLayout(source) {
  const open = [], matched = [];
  for (const match of source.matchAll(tokens)) {
    const [text] = match;
    const { index } = match;
    if (Object.hasOwn(pairs, text)) open.push({ close: pairs[text], index });
    else if (closers.includes(text)) {
      if (open.at(-1)?.close === text) matched.push([open.pop().index, index]);
      else open.length = 0;
    }
  }
  return { open, matched };
}

export function editText(input, start, end, text, offset = text.length, boundary = 0) {
  if ((Object.hasOwn(pairs, text) || Object.hasOwn(openers, text)) &&
      [...input.matchAll(tokens)].some(match => match[0].startsWith('"') && match.index < start &&
        (start < match.index + match[0].length || start === input.length && !/^"(?:[^"\\]|\\.)*"$/u.test(match[0])))) {
    return { text, offset };
  }
  const selected = input.slice(start, end);
  if (Object.hasOwn(pairs, text)) {
    const content = selected === '□' ? '' : selected;
    return { text: text + content + pairs[text], offset: 1 + content.length };
  }
  if (Object.hasOwn(openers, text)) {
    if (start === end && input[start] === text) return { skip: true };
    const opening = openers[text];
    if (selected && selected !== '□') return { text: opening + selected + text, offset: selected.length + 2 };
    if (start === end && bracketLayout(input.slice(boundary, start)).open.at(-1)?.close !== text) {
      const previous = expressionBefore(input, boundary, start, 'bracket');
      if (previous) {
        const wrapped = opening + input.slice(previous[0], start) + text;
        return { text: wrapped, offset: wrapped.length, start: previous[0] };
      }
    }
  }
  return { text, offset };
}

export function bracketDeletion(source, start, end, forward) {
  if (end - start > 1) return null;
  const target = forward || start !== end ? start : start - 1;
  const bracket = source[target];
  if (!Object.hasOwn(pairs, bracket) && !closers.includes(bracket)) return null;
  const { matched, open } = bracketLayout(source);
  const pair = matched.find(([left, right]) => target === left || target === right);
  if (!pair && !open.some(item => item.index === target)) return null;
  const after = pair?.[0] === target ? pair[1] + 1 : target + 1;
  return { input: source.slice(0, target) + source.slice(after), start: target, end: target };
}

export function isBoundSymbol(text, variables = {}) {
  const key = text.toLowerCase();
  return ['e', 'i', 'pi', 'π'].includes(key) || Object.hasOwn(variables, key);
}

export function expressionTokens(input, cursor, variables) {
  const parts = Array.from(input.matchAll(tokens), match => {
    const [text] = match;
    const name = text.toLowerCase();
    const command = '∫∑∏'.includes(text) || /^(define|delvar|zinterval_1prop)$/.test(name) ||
      Object.hasOwn(commands, name) && (name !== 'd' || /^\s*[[(]/.test(input.slice(match.index + text.length)));
    return { text, display: displayToken(text), at: match.index, command,
      bound: !command && isBoundSymbol(text, variables) };
  });
  const stack = [], matches = [];
  for (const [i, part] of parts.entries()) {
    if (Object.hasOwn(pairs, part.text)) stack.push(i);
    else if (closers.includes(part.text)) {
      const open = stack.pop();
      if (pairs[parts[open]?.text] === part.text) matches.push([open, i]);
      else stack.length = 0;
    }
  }
  const pair = matches.find(([open, close]) => parts[open].at + 1 === cursor || parts[close].at === cursor) ??
    matches.find(([open, close]) => parts[open].at === cursor || parts[close].at + 1 === cursor) ??
    matches.find(([open, close]) => parts[open].at < cursor && parts[close].at >= cursor);
  if (pair) {
    const [open, close] = pair;
    parts[open].matched = parts[close].matched = true;
    let previous = open - 1;
    while (previous >= 0 && /^\s+$/.test(parts[previous].text)) previous--;
    if (parts[previous]?.command) parts[previous].active = true;
  }
  return parts;
}
