import { bracketDeletion, calculatorDisplay, editText, expressionBefore, expressionTokens } from './editor.mjs';

const namespace = 'http://www.w3.org/1998/Math/MathML';
const node = (tag, ...contents) => {
  const element = document.createElementNS(namespace, tag);
  element.append(...contents);
  return element;
};
const op = value => node('mo', value);
export function eulerGlyph() {
  const glyph = node('mtext', 'e');
  glyph.classList.add('euler-constant');
  return glyph;
}
const parenthesized = content => node('mrow', op('('), content, op(')'));
export function mathCases(fields) {
  const table = node('mtable');
  table.classList.add('math-cases');
  for (let i = 0; i < fields.length; i += 2) {
    const condition = fields[i + 1] ?? node('mtext', 'otherwise');
    table.append(node('mtr', node('mtd', fields[i]), node('mtd', condition)));
  }
  return node('mrow', op('{'), table);
}

function padded(content, attributes) {
  const element = node('mpadded', content);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
}

const gap = (width = '.15em') => {
  const space = node('mspace');
  space.setAttribute('width', width);
  return space;
};

export function mathRadical(content, degree) {
  const radicand = node('mrow', content, gap('.12em'));
  radicand.classList.add('math-radicand');
  const radical = node('mrow', gap('.72em'), radicand);
  radical.classList.add('math-radical');
  if (!degree) return radical;
  const index = node('msup', gap('0em'), padded(degree, { voffset: '-.14em' }));
  index.classList.add('math-root-index');
  const root = node('mrow', index, radical);
  root.classList.add('math-nth-root');
  return root;
}

function integralSign(definite) {
  const sign = op('∫');
  sign.classList.add(definite ? 'integral-bounded' : 'integral-unbounded');
  return sign;
}

export function templateIcon(kind, field, count = 3) {
  const slot = index => {
    if (field) return field(index);
    const block = node('mspace');
    block.setAttribute('width', '.56em');
    block.setAttribute('height', '.59em');
    block.setAttribute('depth', '.05em');
    block.classList.add('palette-slot');
    return block;
  };
  const matrix = (rows, brace = '[') => node('mrow', op(brace),
    node('mtable', ...rows.map(row => node('mtr', ...row.map(i => node('mtd', slot(i)))))),
    ...(brace === '[' ? [op(']')] : []));
  const derivative = (order, variable, expression) => {
    const d = node('mi', 'd');
    const v = slot(variable);
    return node('mrow', node('mfrac', order ? node('msup', d, order()) : d,
      node('mrow', node('mi', 'd'), order ? node('msup', v, order()) : v)), parenthesized(slot(expression)));
  };
  let shape;
  switch (kind) {
    case 'fraction': shape = node('mfrac', slot(0), slot(1)); break;
    case 'power': shape = node('msup', slot(0), slot(1)); break;
    case 'subscript': shape = node('msub', slot(0), slot(1)); break;
    case 'sqrt': shape = mathRadical(slot(0)); break;
    case 'root': shape = mathRadical(slot(1), slot(0)); break;
    case 'exponential': shape = node('msup', eulerGlyph(), slot(0)); break;
    case 'log-base': shape = node('mrow', node('msub', node('mi', 'log'), slot(0)), parenthesized(slot(1))); break;
    case 'matrix': shape = matrix([[0, 1], [2, 3]]); break;
    case 'list': shape = node('mrow', op('{'), slot(0), op('}')); break;
    case 'piecewise': shape = mathCases(Array.from({ length: field ? count : 4 }, (_, i) => slot(i))); break;
    case 'absolute': shape = node('mrow', op('|'), slot(0), op('|')); break;
    case 'system': shape = matrix(Array.from({ length: count }, (_, index) => [index]), '{'); break;
    case 'derivative': shape = derivative(null, 0, 1); break;
    case 'second-derivative': shape = derivative(() => node('mn', '2'), 0, 1); break;
    case 'nth-derivative': shape = derivative(() => slot(1), 0, 2); break;
    case 'integral': shape = node('mrow', integralSign(false), slot(0), gap(), node('mi', 'd'), slot(1)); break;
    case 'definite': shape = node('mrow', node('msubsup', integralSign(true), slot(0), slot(1)), slot(2), gap(), node('mi', 'd'), slot(3)); break;
    case 'sum': case 'product': {
      const sign = op(kind === 'sum' ? '∑' : '∏');
      sign.setAttribute('movablelimits', 'false');
      shape = node('mrow', node('munderover', sign, node('mrow', slot(0), op('='), slot(1)), slot(2)), gap(), parenthesized(slot(3)));
      break;
    }
    case 'limit': {
      const point = count === 4 || !field ? node('msup', slot(1), slot(3)) : slot(1);
      shape = node('mrow', node('munder', node('mi', 'lim'), node('mrow', slot(0), op('→'), point)), gap(), parenthesized(slot(2)));
      break;
    }
    default: shape = node('mrow', slot(0), op(','), slot(1));
  }
  return node('math', shape);
}

function group(input, start, allowIncomplete = false) {
  const stack = [input[start]];
  const fields = [];
  let from = start + 1, quoted = false;
  for (let index = from; index < input.length; index++) {
    const key = input[index];
    if (quoted && key === '\\') { index++; continue; }
    if (key === '"') { quoted = !quoted; continue; }
    if (quoted) continue;
    if ('([{'.includes(key)) stack.push(key);
    else if (')]}'.includes(key)) {
      if ('([{'.indexOf(stack.pop()) !== ')]}'.indexOf(key)) return null;
      if (!stack.length) return { fields: [...fields, [from, index]], end: index + 1 };
    } else if ((key === ',' || key === ';') && stack.length === 1) {
      fields.push([from, index]);
      from = index + 1;
    }
  }
  return allowIncomplete ? { fields: [...fields, [from, input.length]], end: input.length } : null;
}

export function templateRegions(input, from = 0, to = input.length) {
  const regions = [];
  const pattern = /"(?:[^"\\]|\\.)*(?:"|$)|(?:root|d|log|limit|system|sqrt|abs|piecewise|[√∫∑∏])(?=[[(])|(?:(?:\d+(?:\.\d*)?|\.\d+)(?:e[+−-]?\d+)?|[\p{L}_][\p{L}\p{M}\d_.]*|□)\^|\p{L}_\d+(?![\p{L}\p{M}\d_.])|[\p{L}_][\p{L}\p{M}\d_.]*|[([{]/giu;
  const section = input.slice(0, to);
  pattern.lastIndex = from;
  const powerEnd = exponent => {
    const grouped = input[exponent] === '(' ? group(input, exponent) : null;
    if (grouped) return [grouped.end, [exponent + 1, grouped.end - 1]];
    const token = /^[+−-]?(?:(?:\d+(?:\.\d*)?|\.\d+)(?:e[+−-]?\d+)?|[\p{L}_][\p{L}\d_.]*)/u.exec(input.slice(exponent, to))?.[0];
    const end = exponent + (token?.length ?? 0);
    return [end, [exponent, end]];
  };
  let match, callOpening = -1;
  while ((match = pattern.exec(section))) {
    const raw = match[0];
    if (raw.startsWith('"')) continue;
    const start = match.index;
    let kind, fields, end;
    if (raw.endsWith('^')) {
      const exponent = pattern.lastIndex;
      let field;
      [end, field] = powerEnd(exponent);
      kind = 'power';
      fields = [[start, exponent - 1], field];
    } else if (/^\p{L}_\d+$/u.test(raw)) {
      end = start + raw.length;
      kind = 'subscript';
      fields = [[start, start + 1], [start + 2, end]];
    } else if (raw === '(' || raw === '[' || raw === '{') {
      const first = group(input, start);
      if (!first) continue;
      if (raw === '(' && start !== callOpening && input.slice(first.end, first.end + 2) === '/(') {
        const second = group(input, first.end + 1);
        if (!second) continue;
        kind = 'fraction';
        fields = [[start + 1, first.end - 1], [first.end + 2, second.end - 1]];
        end = second.end;
      } else if (raw === '(' && input[first.end] === '^') {
        let field;
        [end, field] = powerEnd(first.end + 1);
        kind = 'power';
        fields = [[start, first.end], field];
      } else if (raw === '[' && first.fields.length === 4 && first.fields.some(([, tail]) => input[tail] === ';')) {
        kind = 'matrix';
        ({ fields, end } = first);
      } else if (raw === '{' && first.fields.length === 1 && input[first.fields[0][0]] === '□') {
        kind = 'list';
        ({ fields, end } = first);
      } else continue;
    } else {
      const name = raw.toLowerCase();
      const opening = pattern.lastIndex;
      if (!['root', 'd', 'log', 'limit', 'system', 'sqrt', 'abs', 'piecewise', '√', '∫', '∑', '∏'].includes(name) ||
          !['(', '['].includes(input[opening])) {
        callOpening = opening + (/^\s*/u.exec(section.slice(opening))[0].length);
        continue;
      }
      const first = group(name === 'piecewise' ? section : input, opening, name === 'piecewise');
      if (!first) continue;
      const second = input[opening] === '[' && input[first.end] === '(' ? group(input, first.end) : null;
      end = second?.end ?? first.end;
      kind = ({ '√': 'sqrt', '∫': 'integral', '∑': 'sum', '∏': 'product', d: 'derivative', abs: 'absolute' })[name] ?? name;
      fields = first.fields;
      if (second) {
        fields = name === 'limit' && first.fields.length === 3
          ? [...fields.slice(0, 2), ...second.fields, fields[2]] : [...fields, ...second.fields];
        if (name === '∫') kind = 'definite';
        if (name === 'log') kind = 'log-base';
        if (name === 'd' && first.fields.length === 2) {
          if (input.slice(...first.fields[1]) === '2') { kind = 'second-derivative'; fields = [fields[0], fields[2]]; }
          else kind = 'nth-derivative';
        }
      } else if (['root', 'd', 'log'].includes(name)) {
        if (fields.length !== 2) continue;
        if (name === 'log') kind = 'log-base';
        fields = [fields[1], fields[0]];
      } else if (name === 'limit') continue;
      else if ((name === '∑' || name === '∏') && fields.length === 4) fields = [fields[1], fields[2], fields[3], fields[0]];
      else if (name === '∫' && fields.length === 4) {
        kind = 'definite';
        fields = [fields[2], fields[3], fields[0], fields[1]];
      }
    }
    const expected = { power: 2, fraction: 2, root: 2, sqrt: 1, absolute: 1, 'log-base': 2,
      derivative: 2, 'second-derivative': 2, 'nth-derivative': 3, integral: 2, definite: 4, sum: 4, product: 4, matrix: 4 };
    if (end > to || (expected[kind] && fields.length !== expected[kind])) continue;
    regions.push({ kind, fields, start, end });
    pattern.lastIndex = end;
  }
  return regions;
}

export function templateContext(input, cursor, selectionEnd = cursor) {
  let active, owner, field;
  let start = 0, end = input.length;
  for (let depth = 0; depth < 28; depth++) {
    const found = templateRegions(input, start, end).find(region => cursor >= region.start && selectionEnd <= region.end);
    if (!found) break;
    active = found;
    const range = found.fields.find(([left, right]) => cursor >= left && selectionEnd <= right && (left > start || right < end));
    if (!range) break;
    owner = found;
    field = range;
    [start, end] = field;
  }
  return { active, owner, field };
}

export const activeTemplate = (input, cursor) => templateContext(input, cursor).active;

export function editMathText(source, start, end, text, offset) {
  const boundary = /^[)\]}]$/.test(text) ? templateContext(source, start, end).field?.[0] : undefined;
  return editText(source, start, end, text, offset, boundary);
}

export function contextualTemplate(source, start, end, mode) {
  const range = templateContext(source, start, end).field;
  let selection = source.slice(start, end);
  if (start === end) {
    const before = expressionBefore(source, range?.[0] ?? 0, start, mode);
    if (before) {
      [start, end] = before;
      selection = source.slice(start, end);
    }
  }
  const content = selection && selection !== '□' ? selection : '□';
  let text, offset;
  if (mode === 'fraction') {
    text = '(' + content + ')/(□)';
    offset = content === '□' ? 1 : content.length + 4;
  } else {
    const direct = /^[\p{L}\d_.□]+$/u.test(content) || content.startsWith('(') && group(content, 0)?.end === content.length;
    const base = direct ? content : '(' + content + ')';
    text = base + '^(□)';
    offset = content === '□' ? 0 : base.length + 2;
  }
  const cursor = start + offset;
  return { input: source.slice(0, start) + text + source.slice(end), start: cursor, end: cursor + 1 };
}

export function structuralDeletion(source, start, end, forward) {
  const template = activeTemplate(source, start);
  if (!template || !['fraction', 'power', 'root', 'log-base', 'sqrt', 'absolute', 'derivative',
    'second-derivative', 'nth-derivative', 'integral', 'definite', 'limit', 'sum', 'product', 'matrix', 'list', 'piecewise'].includes(template.kind) ||
      end > template.end) return bracketDeletion(source, start, end, forward);
  const target = forward || start !== end ? start : start - 1;
  // A caret can sit at the start of a power while Backspace targets a
  // visible bracket immediately before it. Inspect the target's own region.
  if (target >= 0 && target < template.start) {
    const adjacent = templateContext(source, target, target + 1).active;
    if (!adjacent || adjacent.fields.some(([left, right]) => left <= target && target < right)) {
      const removed = bracketDeletion(source, start, end, forward);
      if (removed) return removed;
    }
  }
  if (['integral', 'definite'].includes(template.kind)) {
    // The closing delimiter is hidden in MathML, so the outer caret and the
    // end of dx look adjacent. Delete the visible variable at either position.
    const differential = template.fields.at(-1);
    if (!forward && start === template.end && start === end) [start, end] = [differential[1], differential[1]];
    if (!forward && end === template.end && start >= differential[0]) end = differential[1];
    const field = template.fields.find(([from, to]) => start >= from && end <= to);
    if (field) {
      const [from, to] = field;
      const collapsed = start === end;
      const left = collapsed && !forward ? start - 1 : start;
      const right = collapsed && forward ? end + 1 : end;
      if (left >= from && right <= to && left < right && (collapsed || source.slice(left, right) !== '□')) {
        const blank = left === from && right === to;
        return {
          input: source.slice(0, left) + (blank ? '□' : '') + source.slice(right),
          start: left,
          end: left + Number(blank),
        };
      }
      if (field === differential && source.slice(from, to) === '□' && (!forward && left < from || forward && right > to)) {
        return { input: source, start: from, end: to };
      }
    }
  }
  const fields = template.fields.map(([left, right]) => source.slice(left, right));
  const blank = value => !value || value === '□';
  const box = template.fields.findIndex(([left, right]) => start >= left && end <= right);
  const onEmpty = box >= 0 && blank(fields[box]);
  const allEmpty = fields.every(blank);
  const atEdge = box < 0 && start === end && (forward ? start === template.start : start === template.end);
  const fullSelection = start === template.start && end === template.end;
  if (!(atEdge || fullSelection || onEmpty && (allEmpty || ['fraction', 'power'].includes(template.kind) && box === 1))) {
    const target = forward || start !== end ? start : start - 1;
    const visibleBracket = template.fields.some(([left, right]) => target >= left && target < right);
    return visibleBracket ? bracketDeletion(source, start, end, forward) : null;
  }
  const numerator = ['fraction', 'power'].includes(template.kind) && blank(fields[1]) && !blank(fields[0]) ? fields[0] : '';
  const text = fullSelection ? '' : numerator;
  return {
    input: source.slice(0, template.start) + text + source.slice(template.end),
    start: template.start + text.length,
    end: template.start + text.length,
  };
}

export function spatialExpression(source, cursor, selectionEnd, variables) {
  const sourceRange = (element, start, end, attribute) => {
    element.setAttribute(attribute, start + ':' + end);
    return element;
  };
  const emptyField = (start, end) => {
    const box = sourceRange(node('mspace'), start, end, 'data-math-text');
    box.setAttribute('width', '.65em');
    box.setAttribute('height', '.84em');
    box.setAttribute('depth', '.12em');
    box.classList.add('math-empty');
    return box;
  };
  const displaySource = calculatorDisplay(source);
  const highlights = expressionTokens(source, cursor, variables)
    .filter(token => token.text === '□' || token.bound || cursor >= 0 && (token.command || token.matched));
  const highlightEdges = highlights.flatMap(token => [token.at, token.at + token.text.length]);
  const boxCaret = source.slice(cursor, selectionEnd) === '□';
  let anchorPlaced = false;
  const anchor = () => {
    const marker = node('mspace');
    anchorPlaced = true;
    marker.setAttribute('width', '.015em');
    marker.setAttribute('height', '0');
    marker.setAttribute('depth', '0');
    marker.classList.add('math-caret-anchor');
    return marker;
  };
  function plain(start, end) {
    const boundaries = [...new Set([start, end, cursor, selectionEnd, ...highlightEdges].filter(i => i >= start && i <= end))].sort((a, b) => a - b);
    const parts = [];
    for (const [index, position] of boundaries.entries()) {
      if (!anchorPlaced && position === cursor && (cursor === selectionEnd || boxCaret)) parts.push(anchor());
      const tail = boundaries[index + 1];
      if (tail === undefined) continue;
      const text = source.slice(position, tail);
      const part = text === '□' ? emptyField(position, tail)
        : sourceRange(node('mtext', displaySource.slice(position, tail).replaceAll(' ', '\u00a0')), position, tail, 'data-math-text');
      const highlight = highlights.find(token => token.at <= position && tail <= token.at + token.text.length);
      if (highlight?.command) part.classList.add('recognized-command');
      if (highlight?.active) part.classList.add('active-command');
      if (highlight?.matched) part.classList.add('matching-bracket');
      if (highlight?.bound) part.classList.add('bound-symbol');
      if (highlight?.bound && /^e$/i.test(text)) part.classList.add('euler-constant');
      if (position >= cursor && tail <= selectionEnd) part.classList.add('math-selected');
      parts.push(part);
    }
    if (start === end && parts.length === 0 && start === cursor) parts.push(anchor());
    return parts;
  }
  function render(start, end, depth = 0) {
    const items = [];
    let at = start;
    for (const region of depth < 24 ? templateRegions(source, start, end) : []) {
      items.push(...plain(at, region.start));
      const count = cursor < 0 && region.kind === 'limit' && region.fields.length === 4 &&
        ['', '□'].includes(source.slice(...region.fields[3]).trim()) ? 3 : region.fields.length;
      const shape = templateIcon(region.kind, index => {
        const field = region.fields[index];
        if (!field) return node('mtext', ' ');
        const [left, right] = field;
        const suffix = region.kind === 'limit' && region.fields.length === 3 && index === 1
          ? /[+−-]\s*$/.exec(source.slice(left, right)) : null;
        const pieces = suffix?.index > 0
          ? [node('msup', node('mrow', ...render(left, left + suffix.index, depth + 1)),
            node('mrow', ...plain(left + suffix.index, right)))]
          : render(left, right, depth + 1);
        if (left === right) pieces.push(emptyField(left, right));
        const slot = sourceRange(node('mrow', ...pieces), left, right, 'data-math-slot');
        return slot;
      }, count).firstChild;
      if (region.kind === 'subscript' && highlights.some(token => token.bound && token.at === region.start)) {
        shape.classList.add('bound-symbol');
      }
      items.push(shape);
      at = region.end;
    }
    items.push(...plain(at, end));
    return items;
  }
  const math = node('math', node('mrow', ...render(0, source.length)));
  math.setAttribute('aria-hidden', 'true');
  return math;
}

export function paintMathEntry(preview, input, variables) {
  const { value, selectionStart: start, selectionEnd: end } = input;
  const math = spatialExpression(value, start, end, variables);
  const previous = preview.querySelector('math');
  if (previous) previous.replaceWith(math);
  else preview.prepend(math);
  let caret = preview.querySelector('.math-edit-caret');
  const anchor = preview.querySelector('.math-caret-anchor') ??
    (start === end ? [...preview.querySelectorAll('[data-math-slot]')].findLast(slot => {
      const [left, right] = slot.dataset.mathSlot.split(':').map(Number);
      return start >= left && start <= right;
    }) : null);
  const visible = anchor ?? preview.querySelector('.math-selected');
  if (!visible) { caret?.remove(); return; }
  const frame = preview.getBoundingClientRect();
  const rect = visible.getBoundingClientRect();
  if (rect.right > frame.right - 12) preview.scrollLeft += rect.right - frame.right + 12;
  else if (rect.left < frame.left + 6) preview.scrollLeft -= frame.left + 6 - rect.left;
  if (!anchor) { caret?.remove(); return; }
  const fontSize = Number.parseFloat(getComputedStyle(anchor).fontSize);
  const caretHeight = Math.max(8, fontSize * .9);
  const top = rect.bottom - caretHeight * .83;
  if (top < frame.top + 4) preview.scrollTop -= frame.top + 4 - top;
  else if (top + caretHeight > frame.bottom - 4) preview.scrollTop += top + caretHeight - frame.bottom + 4;
  const position = anchor.getBoundingClientRect();
  if (!caret) {
    caret = document.createElement('span');
    caret.className = 'math-edit-caret';
    caret.setAttribute('aria-hidden', 'true');
    preview.append(caret);
  }
  const inset = value[start] === '□' ? 3 : 0;
  caret.style.left = (position.left - frame.left + preview.scrollLeft + inset) + 'px';
  caret.style.top = (position.bottom - caretHeight * .83 - frame.top + preview.scrollTop) + 'px';
  caret.style.height = caretHeight + 'px';
}

export function mathClickSelection(event, source) {
  const part = event.target.closest('[data-math-text], [data-math-slot]');
  if (!part) return [source.length, source.length];
  const [start, end] = (part.dataset.mathText ?? part.dataset.mathSlot).split(':').map(Number);
  if (source.slice(start, end) === '□') return [start, end];
  const range = document.caretRangeFromPoint?.(event.clientX, event.clientY);
  const rect = part.getBoundingClientRect();
  const fraction = rect.width ? Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)) : 0;
  const cursor = range && range.startContainer === part.firstChild ? Math.min(end, start + range.startOffset)
    : start + Math.round(fraction * (end - start));
  return [cursor, cursor];
}
