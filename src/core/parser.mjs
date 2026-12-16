const aliases = {
  '∞': 'infinity', '−': '-', '×': '*', '·': '*', '÷': '/', 'π': 'pi', '∫': 'integral',
  '∑': 'sumseq', 'Σ': 'sumseq', '∏': 'prodseq', 'Π': 'prodseq',
  '²': '^2', '³': '^3', '<=': '≤', '>=': '≥', '!=': '≠', '/=': '≠',
  '=>': '⇒', '<=>': '⇔', '=:': '→', '@t': 'ᵀ', '@T': 'ᵀ',
  '@r': 'ʳ', '@R': 'ʳ', '@d': '°', '@D': '°', '@g': 'ᵍ', '@G': 'ᵍ', '@<': '∠', '@>': '►',
  '@i': 'i', '@I': 'i', '@e': 'e',
  '.−': '.-', '.·': '.*', '.•': '.*', '.⁄': './',
  'σint': 'sigmaint', 'σprn': 'sigmaprn', 'δlist': 'deltalist', 'δtmpcnv': 'deltatmpcnv',
};

const trigInverses = new Set([
  'sin', 'cos', 'tan', 'csc', 'sec', 'cot',
  'sinh', 'cosh', 'tanh', 'csch', 'sech', 'coth',
]);

const convOperators = new Set([
  '►decimal', '►approxfraction', '►base2', '►base10', '►base16',
  '►rect', '►polar', '►cylind', '►sphere', '►dd', '►dms',
  '►rad', '►grad', '►exp', '►ln', '►sin', '►cos', '►logbase',
]);

const statements = new Set([
  'local', 'return', 'lbl', 'goto', 'disp', 'dispat', 'text', 'request', 'requeststr', 'wait',
  'delvar', 'copyvar', 'clearaz', 'lock', 'unlock', 'fill', 'sorta', 'sortd', 'randseed', 'refreshprobevars',
  'onevar', 'twovar', 'fivenumsummary', 'linregmx', 'linregbx', 'medmed', 'quadreg', 'cubicreg', 'quartreg',
  'powerreg', 'expreg', 'lnreg', 'sinreg', 'logistic', 'logisticd', 'multreg',
  'ztest', 'ttest', 'ztest_2samp', 'ttest_2samp', 'ztest_1prop', 'ztest_2prop',
  'χ²gof', 'chi2gof', 'χ²2way', 'chi22way', 'ftest_2samp', 'anova', 'anova2way', 'linregttest', 'multregtests',
  'zinterval', 'tinterval', 'zinterval_2samp', 'tinterval_2samp', 'zinterval_1prop', 'zinterval_2prop',
  'linregtintervals', 'multregintervals',
  'clear', 'setwindow', 'setcolor', 'setpen', 'drawline', 'drawrect', 'fillrect',
  'drawcircle', 'fillcircle', 'drawarc', 'fillarc', 'drawpoly', 'fillpoly', 'drawtext',
  'plotxy', 'usebuffer', 'paintbuffer',
]);

export const reservedWords = new Set([
  'and', 'or', 'not', 'xor', 'nand', 'nor',
  'then', 'elseif', 'else', 'endif', 'endfor', 'endfunc', 'endprgm', 'endwhile', 'endloop', 'endtry',
  'func', 'prgm', 'if', 'for', 'while', 'loop', 'try', 'exit', 'cycle', 'stop', 'clrerr', 'passerr',
]);

const binding = {
  '→': 1, '|': 1.5, '⇔': 2, '⇒': 2.5,
  xor: 3, nor: 3, nand: 3, or: 3.5, and: 4,
  '=': 5, '<': 5, '>': 5, '≤': 5, '≥': 5, '≠': 5,
  '►': 6,
  '+': 10, '-': 10, '.+': 10, '.-': 10,
  '*': 20, '/': 20, '.*': 20, './': 20,
  '∠': 22,
  '&': 25,
  '^': 40, '.^': 40,
};

const syntax = (message, at) => { throw new SyntaxError(message + ' at position ' + (at + 1)); };

function normalizeIdentifier(raw) {
  let s = raw.normalize('NFC');
  s = s.replace(/@>/g, '►');
  if (s.startsWith('ΣInt') || s.startsWith('Σint')) return 'sigmaint';
  if (s.startsWith('ΣPrn') || s.startsWith('Σprn')) return 'sigmaprn';
  if (s.startsWith('ΔList') || s.startsWith('Δlist')) return 'deltalist';
  if (s.startsWith('ΔtmpCnv') || s.startsWith('Δtmpcnv')) return 'deltatmpcnv';
  if (s.endsWith('⁻¹')) {
    const stem = s.slice(0, -2).toLowerCase();
    if (trigInverses.has(stem)) return 'arc' + stem;
  }
  const lower = s.toLowerCase();
  if (lower.startsWith('stat.')) {
    if (/^stat\.Σ(?:x²|y²|xy|x|y)$/i.test(s) && s.includes('Σ')) {
      return 'stat.sum' + lower.slice(6).replace('²', '2');
    }
    return lower
      .replace(/^stat\.(?:x̄|xbar)([12]?)$/, 'stat.x$1')
      .replace(/^stat\.(?:ȳ|ȳ|ybar)([12]?)$/, 'stat.y$1')
      .replace('stat.p̂', 'stat.phat')
      .replace('stat.σ', 'stat.sigma')
      .replace('stat.χ²', 'stat.chi2')
      .replace('stat.r²', 'stat.r2')
      .replace('stat.adjr²', 'stat.adjr2');
  }
  return lower.replace(/^χ²/, 'chi2').replace(/χ²$/, 'chi2');
}

function tokenize(source) {
  const tokens = [];
  let i = 0;
  const n = source.length;
  const push = (value, at, extra = {}) => tokens.push({ value, at, ...extra });

  while (i < n) {
    const ch = source[i];
    if (ch === '\n') {
      if (tokens.length && tokens.at(-1).value !== ':') push(':', i);
      i++;
      continue;
    }
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '©') {
      while (i < n && source[i] !== '\n') i++;
      continue;
    }
    // Binary & Hex literals: 0b..., 0h...
    if (ch === '0' && (source[i + 1] === 'b' || source[i + 1] === 'B')) {
      const m = /^0[bB][01]+/.exec(source.slice(i));
      if (!m) syntax('Invalid binary literal', i);
      if (m[0].length - 2 > 64) throw new RangeError('Binary integer exceeds 64 digits.');
      push(m[0].toLowerCase(), i, { kind: 'binary' });
      i += m[0].length;
      continue;
    }
    if (ch === '0' && (source[i + 1] === 'h' || source[i + 1] === 'H')) {
      const m = /^0[hH][0-9a-fA-F]+/.exec(source.slice(i));
      if (!m) syntax('Invalid hexadecimal literal', i);
      if (m[0].length - 2 > 16) throw new RangeError('Hexadecimal integer exceeds 16 digits.');
      push(m[0].toLowerCase(), i, { kind: 'hex' });
      i += m[0].length;
      continue;
    }
    // Numbers (careful not to steal '.' before './', '.*', etc. when followed by '[')
    if (/\d/.test(ch) || (ch === '.' && /\d/.test(source[i + 1] ?? ''))) {
      const m = /^(?:\d+(?:\.(?![+\-*\/^−·•⁄]\s*\[)\d*)?|\.\d+)(?:(?:@E|[eE])[+-]?\d+)?/.exec(source.slice(i));
      if (m) {
        push(m[0].replace('@E', 'e').toLowerCase(), i, { kind: 'number' });
        i += m[0].length;
        continue;
      }
    }
    // Seconds " after a DMS number/minute vs string literal "..."
    if (ch === '"') {
      const prev = tokens.at(-1);
      if (prev?.kind === 'number' && tokens.some(t => t.value === '°' || t.value === '′')) {
        push('″', i);
        i++;
        continue;
      }
      let j = i + 1;
      let str = '';
      let closed = false;
      while (j < n) {
        if (source[j] === '\\' && j + 1 < n) {
          const esc = source[j + 1];
          str += esc === 'n' ? '\n' : esc === 't' ? '\t' : esc;
          j += 2;
        } else if (source[j] === '"') {
          closed = true;
          j++;
          break;
        } else if (source[j] === '\n') {
          break;
        } else {
          str += source[j++];
        }
      }
      if (!closed) syntax('Unterminated string literal', i);
      push(JSON.stringify(str), i, { kind: 'string' });
      i = j;
      continue;
    }
    // Two-character / three-character operators & @ escapes
    const rest = source.slice(i);
    const multi = /^(?:<=>|=>|<=|>=|!=|\/=|:=|=:|\.\+|\.-|\.−|\.\*|\.·|\.•|\.\/|\.⁄|\.\^|@c\d+|@n\d+|@[tTrRdDgGieE<>])/.exec(rest);
    if (multi) {
      const raw = multi[0];
      if (raw.startsWith('@c') || raw.startsWith('@n')) {
        push(raw.slice(1).toLowerCase(), i, { kind: 'ident' });
      } else if (raw === '@E') {
        push('e', i, { kind: 'ident' });
      } else {
        const mapped = aliases[raw] ?? raw;
        if (mapped === '►') {
          // Check if followed immediately by conversion suffix like @>Decimal or @>approxFraction
          const after = /^[a-zA-Z0-9]+/.exec(source.slice(i + raw.length));
          if (after && convOperators.has('►' + after[0].toLowerCase())) {
            push('►' + after[0].toLowerCase(), i, { kind: 'convOp' });
            i += raw.length + after[0].length;
            continue;
          }
        }
        push(mapped, i);
      }
      i += raw.length;
      continue;
    }
    // ► conversion operators (►Decimal, ►approxFraction, ►Base2, ...)
    if (ch === '►') {
      const after = /^[a-zA-Z0-9]+/.exec(rest.slice(1));
      if (after && convOperators.has('►' + after[0].toLowerCase())) {
        push('►' + after[0].toLowerCase(), i, { kind: 'convOp' });
        i += 1 + after[0].length;
        continue;
      }
      push('►', i);
      i++;
      continue;
    }
    // Units starting with underscore or void '_'
    if (ch === '_') {
      const unitMatch = /^_(?:°[CKFR]|[a-zA-ZµμΩÅ][a-zA-Z0-9µμΩÅ_]*)/.exec(rest);
      if (unitMatch) {
        push(unitMatch[0], i, { kind: 'unit' });
        i += unitMatch[0].length;
      } else {
        push('_', i, { kind: 'void' });
        i++;
      }
      continue;
    }
    // Conversion functions like list►mat, mat►list, exp►list, freqTable►list, P►Rx, R►Pθ
    const convFn = /^(?:list(?:►|@>)mat|mat(?:►|@>)list|exp(?:►|@>)list|freqtable(?:►|@>)list|p(?:►|@>)rx|p(?:►|@>)ry|r(?:►|@>)pr|r(?:►|@>)p(?:θ|theta))(?![a-zA-Z0-9])/i.exec(rest);
    if (convFn) {
      const normalized = convFn[0].toLowerCase().replace('@>', '►').replace('►ptheta', '►pθ');
      const mapped = normalized === 'list►mat' ? 'listtomat' : normalized === 'mat►list' ? 'mattolist' : normalized;
      push(mapped, i, { kind: 'ident' });
      i += convFn[0].length;
      continue;
    }
    const raised = /^[⁺⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/u.exec(rest)?.[0];
    if (raised) {
      const exponent = raised.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/gu, digit => String('⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(digit)));
      push('^', i);
      if (exponent.startsWith('⁻')) push('-', i);
      push(exponent.replace(/^[⁺⁻]/u, ''), i, { kind: 'number' });
      i += raised.length;
      continue;
    }
    // Single-quote minutes / prime and double-prime
    if (ch === '′' || ch === '\'') {
      if (source[i + 1] === '\'' && tokens.at(-1)?.kind === 'number' && tokens.some(t => t.value === '°' || t.value === '′')) {
        push('″', i);
        i += 2;
        continue;
      }
      const prev = tokens.at(-1);
      if (prev && (prev.kind === 'ident' || prev.value === "'")) push("'", i);
      else push('′', i);
      i++;
      continue;
    }
    if (ch === '″') {
      push('″', i);
      i++;
      continue;
    }
    // Inverse trig/hyperbolic with ⁻¹ suffix
    const trigInv = /^(?:sin|cos|tan|csc|sec|cot|sinh|cosh|tanh|csch|sech|coth)⁻¹/i.exec(rest);
    if (trigInv) {
      push('arc' + trigInv[0].slice(0, -2).toLowerCase(), i, { kind: 'ident' });
      i += trigInv[0].length;
      continue;
    }
    // Identifiers (including Unicode math letters, χ², ΣInt, ΔList, dotted names stat.*, trailing _)
    const ident = /^(?:χ²[a-zA-Z0-9]*|invχ²|Σ(?:Int|Prn)|Δ(?:List|tmpCnv)|[a-zA-Zα-ωΑ-Ω][a-zA-Z0-9_α-ωΑ-Ω]*(?:\.[a-zA-Zα-ωΑ-Ωσχȳ²̄̂][a-zA-Z0-9_α-ωΑ-Ω²̄̂]*)*)/.exec(rest);
    if (ident) {
      const raw = ident[0];
      if (raw.toLowerCase() === 'void') {
        push('_', i, { kind: 'void' });
      } else {
        const norm = normalizeIdentifier(raw);
        if (norm === 'pi' || norm === 'theta') push(norm, i, { kind: 'ident' });
        else if (Object.hasOwn(aliases, norm)) push(aliases[norm], i, { kind: 'ident' });
        else push(norm, i, { kind: 'ident' });
      }
      i += raw.length;
      continue;
    }
    // Single-character operators / punctuation / aliases
    if (Object.hasOwn(aliases, ch)) {
      const mapped = aliases[ch];
      push(mapped, i, { kind: ['pi', 'infinity', 'sumseq', 'prodseq', 'sqrt', 'integral'].includes(mapped) ? 'ident' : undefined });
      i++;
      continue;
    }
    push(ch, i);
    i++;
  }
  return tokens;
}

const parseCache = new Map();
const PARSE_CACHE_LIMIT = 512;
const PARSE_CACHE_MAX_CHARS = 262144;
let parseCacheChars = 0;

function cloneAst(node) {
  if (Array.isArray(node)) return node.map(cloneAst);
  if (!node || typeof node !== 'object') return node;
  const out = {};
  for (const [k, v] of Object.entries(node)) {
    out[k] = cloneAst(v);
  }
  return out;
}

function freezeAst(node) {
  if (Array.isArray(node)) {
    node.forEach(freezeAst);
    return Object.freeze(node);
  }
  if (!node || typeof node !== 'object') return node;
  for (const v of Object.values(node)) freezeAst(v);
  return Object.freeze(node);
}

export function clearParseCache() {
  parseCache.clear();
  parseCacheChars = 0;
}

export function parse(source) {
  if (typeof source === 'string' && parseCache.has(source)) {
    const cached = parseCache.get(source);
    parseCache.delete(source);
    parseCache.set(source, cached);
    return cloneAst(cached);
  }
  const parsed = parseUncached(source);
  if (typeof source === 'string' && source.length <= 2048) {
    const frozen = freezeAst(cloneAst(parsed));
    while ((parseCache.size >= PARSE_CACHE_LIMIT || parseCacheChars + source.length > PARSE_CACHE_MAX_CHARS) && parseCache.size > 0) {
      const oldestKey = parseCache.keys().next().value;
      parseCache.delete(oldestKey);
      parseCacheChars -= oldestKey.length;
    }
    parseCache.set(source, frozen);
    parseCacheChars += source.length;
  }
  return parsed;
}

function parseUncached(source) {
  if (source.length > 2048) throw new RangeError('Entry exceeds 2048 characters.');
  const tokens = tokenize(source);
  if (tokens.length > 1024) throw new RangeError('Entry exceeds 1024 tokens.');
  tokens.push({ value: '', at: source.length });

  let cursor = 0;
  const peek = (offset = 0) => tokens[cursor + offset] ?? tokens.at(-1);
  const take = () => tokens[cursor++];
  const accept = value => peek().value === value && Boolean(take());
  const expect = value => { if (!accept(value)) syntax('Expected ' + value, peek().at); };
  const isName = tok => tok.kind === 'ident' && !reservedWords.has(tok.value) && !statements.has(tok.value);
  const isAnyName = tok => tok.kind === 'ident' && !reservedWords.has(tok.value);
  const isNumber = tok => ['number', 'binary', 'hex'].includes(tok.kind);

  const listGroup = close => {
    const elements = [];
    if (accept(close)) return elements;
    do { elements.push(expression()); } while (accept(','));
    expect(close);
    return elements;
  };
  const argGroup = (close, boundSlots = false, limitFields = false) => {
    const elements = [];
    if (accept(close)) return elements;
    for (;;) {
      const limitDirection = limitFields && elements.length === 2;
      if (limitDirection && ['+', '-'].includes(peek().value) && peek(1).value === close) {
        const direction = take();
        elements.push({ type: 'number', value: direction.value === '+' ? '1' : '-1', at: direction.at });
      } else if ((boundSlots || limitDirection) && peek().value === '□') {
        elements.push({ type: 'omitted', at: take().at });
      } else if (peek().value === ',' || peek().value === close) {
        elements.push({ type: 'omitted', at: peek().at });
      } else {
        const limitPoint = limitFields && elements.length === 1;
        elements.push(expression(0, limitPoint));
        if (limitPoint && ['+', '-'].includes(peek().value) && peek(1).value === close) {
          const direction = take();
          elements.push({ type: 'number', value: direction.value === '+' ? '1' : '-1', at: direction.at });
        }
      }
      if (accept(',')) continue;
      break;
    }
    expect(close);
    return elements;
  };

  function expression(min = 0, limitPoint = false) {
    const tok = take();
    const { value, at, kind } = tok;
    let left;
    if (kind === 'binary') left = { type: 'based', base: 2, value: value.slice(2), at };
    else if (kind === 'hex') left = { type: 'based', base: 16, value: value.slice(2), at };
    else if (kind === 'number') left = { type: 'number', value, at };
    else if (kind === 'void') left = { type: 'void', at };
    else if (kind === 'unit') left = { type: 'unit', name: value, at };
    else if (kind === 'string') left = { type: 'string', value: JSON.parse(value), at };
    else if (isAnyName(tok) && !reservedWords.has(value)) {
      if (value === 'integral' && accept('[')) {
        const bounds = argGroup(']', true);
        if (bounds.length !== 2 || (bounds[0].type === 'omitted') !== (bounds[1].type === 'omitted')) {
          syntax('Supply both integral bounds or leave both blank', at);
        }
        expect('(');
        const args = argGroup(')');
        if (args.length !== 2) syntax('Supply an integrand and a variable', at);
        if (bounds[0].type !== 'omitted') args.push(...bounds);
        left = { type: 'call', name: value, args, at };
      } else if (['root', 'd', 'log', 'limit', 'sumseq', 'prodseq'].includes(value) && accept('[')) {
        const fields = argGroup(']', false, value === 'limit');
        if (value === 'limit' && fields.length === 3 && fields[2].type === 'omitted') fields.pop();
        expect('(');
        const [expression, ...extra] = argGroup(')');
        const length = value === 'limit' ? [2, 3] : value === 'd' ? [1, 2]
          : ['sumseq', 'prodseq'].includes(value) ? [3] : [1];
        if (!expression || extra.length || !length.includes(fields.length) ||
            [expression, ...fields].some(field => field.type === 'omitted')) syntax('Complete the template', at);
        left = { type: 'call', name: value, args: [expression, ...fields], at };
      } else if (accept('(')) {
        left = { type: 'call', name: value, args: argGroup(')'), at };
      } else {
        left = { type: 'name', name: value, at };
      }
    }
    else if (value === '√') left = { type: 'call', name: 'sqrt', args: [expression(41)], at };
    else if (value === '+' || value === '-') left = { type: 'prefix', op: value, arg: expression(30, limitPoint), at };
    else if (value === 'not') left = { type: 'call', name: 'not', args: [expression(4.5)], at };
    else if (value === '#') left = { type: 'indirection', arg: expression(60), at };
    else if (value === '∠') left = { type: 'anglePrefix', arg: expression(25), at };
    else if (value === '(') {
      left = expression();
      expect(')');
    } else if (value === '{') {
      left = { type: 'list', items: listGroup('}'), at };
    } else if (value === '[') {
      const rows = [];
      if (!accept(']')) {
        do {
          const row = [];
          do { row.push(expression()); } while (accept(','));
          rows.push(row);
        } while (accept(';'));
        expect(']');
      }
      left = { type: 'matrix', rows, at };
    } else {
      syntax('Expected an expression', at);
    }

    for (;;) {
      const next = peek();
      if (limitPoint && ['+', '-'].includes(next.value) && peek(1).value === ']') return left;
      if (next.kind === 'convOp' && min < 1.2) {
        take();
        const args = accept('(') ? argGroup(')') : [];
        left = { type: 'convertOp', name: next.value, target: left, args, at: next.at };
        continue;
      }
      if (['!', 'ᵀ', 'ʳ', 'ᵍ', '%', "'"].includes(next.value) && min < 50) {
        take();
        const opMap = { 'ᵀ': 'transpose', '!': '!', 'ʳ': 'rad', 'ᵍ': 'grad', '%': 'percent', "'": 'prime' };
        const target = next.value === "'" && left.type === 'name' && accept('(') ?
          { type: 'call', name: left.name, args: argGroup(')'), at: left.at } : left;
        left = { type: 'postfix', op: opMap[next.value], arg: target, at: next.at };
        continue;
      }
      if (next.value === '°' && min < 50) {
        take();
        if (isNumber(peek()) && (peek(1).value === '′' || peek(1).value === '″')) {
          const mTok = take();
          let mNode = { type: 'number', value: mTok.value, at: mTok.at };
          let sNode = null;
          if (accept('′')) {
            if (isNumber(peek()) && peek(1).value === '″') {
              const sTok = take();
              sNode = { type: 'number', value: sTok.value, at: sTok.at };
              expect('″');
            }
          } else {
            expect('″');
            sNode = mNode;
            mNode = { type: 'number', value: '0', at: mTok.at };
          }
          left = { type: 'dms', deg: left, min: mNode, sec: sNode ?? { type: 'number', value: '0', at: next.at }, at: next.at };
        } else {
          left = { type: 'postfix', op: 'deg', arg: left, at: next.at };
        }
        continue;
      }
      if (next.value === '[' && min < 50) {
        take();
        left = { type: 'subscript', target: left, indices: argGroup(']'), at: next.at };
        continue;
      }
      // Adjacent identifiers, units, radicals, or opening '(' begin an implicit product.
      const implicit = (isName(next) || next.kind === 'unit' || ['(', '√'].includes(next.value)) &&
        !['→', ':=', '|', '⇔', '⇒'].includes(next.value);
      const op = implicit ? '*' : next.value;
      const level = binding[op];
      if (!level || level <= min) return left;
      if (!implicit) take();
      if (op === '→') {
        const target = parseTarget();
        left = { type: 'store', target, value: left, at: next.at };
      } else {
        left = { type: 'binary', op, left, right: expression(level - (op.endsWith('^') ? 1 : 0), limitPoint), at: next.at };
      }
    }
  }

  function parseTarget() {
    const tok = peek();
    if (tok.value === '#') {
      take();
      return { kind: 'indirection', arg: expression(60), at: tok.at };
    }
    if (!isAnyName(tok)) syntax('Expected a variable name', tok.at);
    take();
    if (accept('(')) {
      const params = [];
      if (!accept(')')) {
        do {
          const p = take();
          if (!isAnyName(p)) syntax('Expected a parameter name', p.at);
          params.push(p.value);
        } while (accept(','));
        expect(')');
      }
      return { kind: 'call', name: tok.value, params, at: tok.at };
    }
    if (accept('[')) {
      return { kind: 'subscript', name: tok.value, indices: argGroup(']'), at: tok.at };
    }
    return { kind: 'var', name: tok.value, at: tok.at };
  }

  const endKeywords = new Set(['endif', 'else', 'elseif', 'endfor', 'endwhile', 'endloop', 'endfunc', 'endprgm', 'endtry', '']);

  function skipSeparators() {
    while (accept(':')) {}
  }

  function parseBlock(stopSet) {
    const body = [];
    for (;;) {
      skipSeparators();
      if (stopSet.has(peek().value)) break;
      if (!peek().value) syntax('Unexpected end of block', peek().at);
      body.push(statement());
    }
    return body;
  }

  function parseCommandArgs() {
    const args = [];
    const endsArg = v => v === ':' || v === '' || endKeywords.has(v);
    if (endsArg(peek().value)) return args;
    // Allow optional surrounding parentheses around full argument list: Cmd(a, b)
    if (peek().value === '(') {
      let depth = 0;
      let j = cursor;
      let wrapsAll = false;
      while (tokens[j]?.value) {
        if (tokens[j].value === '(') depth++;
        else if (tokens[j].value === ')') {
          depth--;
          if (depth === 0) {
            wrapsAll = endsArg(tokens[j + 1]?.value ?? '');
            break;
          }
        }
        j++;
      }
      if (wrapsAll) {
        take();
        return argGroup(')');
      }
    }
    for (;;) {
      if (peek().value === ',' || endsArg(peek().value)) {
        args.push({ type: 'omitted', at: peek().at });
      } else {
        args.push(expression());
      }
      if (accept(',')) continue;
      break;
    }
    return args;
  }

  function parseCallableBody(kind, params, name, lib, at) {
    skipSeparators();
    const stop = new Set([kind === 'func' ? 'endfunc' : 'endprgm']);
    const body = parseBlock(stop);
    expect(kind === 'func' ? 'endfunc' : 'endprgm');
    return { type: 'defineCallable', kind, name, params, body, lib, at };
  }

  function statement() {
    skipSeparators();
    const tok = peek();
    const { value, at } = tok;

    if (value === 'define') {
      take();
      let lib = null;
      if (peek().value === 'libpub' || peek().value === 'libpriv') {
        lib = take().value === 'libpub' ? 'pub' : 'priv';
      }
      const target = parseTarget();
      expect('=');
      if (peek().value === 'func' || peek().value === 'prgm') {
        const kind = take().value;
        if (target.kind !== 'call') syntax('Expected function/program parameter list', target.at);
        return parseCallableBody(kind, target.params, target.name, lib, at);
      }
      return { type: 'define', target, value: expression(), lib, at };
    }

    if (value === 'func' || value === 'prgm') {
      const kind = take().value;
      return parseCallableBody(kind, [], null, null, at);
    }

    if (value === 'if') {
      take();
      const branches = [];
      const cond = expression();
      if (!accept('then')) {
        // Single-line If cond stmt
        const body = [statement()];
        return { type: 'if', branches: [{ cond, body }], elseBody: [], at };
      }
      branches.push({ cond, body: parseBlock(new Set(['elseif', 'else', 'endif'])) });
      while (accept('elseif')) {
        const c = expression();
        expect('then');
        branches.push({ cond: c, body: parseBlock(new Set(['elseif', 'else', 'endif'])) });
      }
      let elseBody = [];
      if (accept('else')) {
        elseBody = parseBlock(new Set(['endif']));
      }
      expect('endif');
      return { type: 'if', branches, elseBody, at };
    }

    if (value === 'for') {
      take();
      const variable = take();
      if (!isName(variable)) syntax('Expected loop variable', variable.at);
      expect(',');
      const low = expression();
      expect(',');
      const high = expression();
      const step = accept(',') ? expression() : null;
      const body = parseBlock(new Set(['endfor']));
      expect('endfor');
      return { type: 'for', name: variable.value, low, high, step, body, at };
    }

    if (value === 'while') {
      take();
      const cond = expression();
      const body = parseBlock(new Set(['endwhile']));
      expect('endwhile');
      return { type: 'while', cond, body, at };
    }

    if (value === 'loop') {
      take();
      const body = parseBlock(new Set(['endloop']));
      expect('endloop');
      return { type: 'loop', body, at };
    }

    if (value === 'try') {
      take();
      const tryBody = parseBlock(new Set(['else']));
      expect('else');
      const elseBody = parseBlock(new Set(['endtry']));
      expect('endtry');
      return { type: 'try', tryBody, elseBody, at };
    }

    if (['exit', 'cycle', 'stop', 'clrerr', 'passerr'].includes(value)) {
      take();
      return { type: 'control', name: value, at };
    }

    if (statements.has(value)) {
      take();
      const args = parseCommandArgs();
      return { type: 'statement', name: value, args, at };
    }

    // Check assignment forms: name := expr, name(p) := expr / Func / Prgm, name[i] := expr, #s := expr
    if (isAnyName(tok) && peek(1).value === ':=') {
      take(); take();
      return { type: 'assign', target: { kind: 'var', name: value, at }, value: expression(1), at };
    }
    if (isAnyName(tok) && peek(1).value === '(') {
      let depth = 0, j = cursor + 1;
      let assignAfter = false;
      while (tokens[j]?.value) {
        if (tokens[j].value === '(') depth++;
        else if (tokens[j].value === ')') {
          depth--;
          if (depth === 0) { assignAfter = tokens[j + 1]?.value === ':='; break; }
        }
        j++;
      }
      if (assignAfter) {
        const target = parseTarget();
        expect(':=');
        if (peek().value === 'func' || peek().value === 'prgm') {
          const kind = take().value;
          return parseCallableBody(kind, target.params, target.name, null, at);
        }
        return { type: 'assign', target, value: expression(1), at };
      }
    }
    if (isAnyName(tok) && peek(1).value === '[') {
      let depth = 0, j = cursor + 1;
      let assignAfter = false;
      while (tokens[j]?.value) {
        if (tokens[j].value === '[') depth++;
        else if (tokens[j].value === ']') {
          depth--;
          if (depth === 0) { assignAfter = tokens[j + 1]?.value === ':='; break; }
        }
        j++;
      }
      if (assignAfter) {
        const target = parseTarget();
        expect(':=');
        return { type: 'assign', target, value: expression(1), at };
      }
    }
    if (value === '#') {
      const save = cursor;
      take();
      const arg = expression(60);
      if (accept(':=')) {
        return { type: 'assign', target: { kind: 'indirection', arg, at }, value: expression(1), at };
      }
      cursor = save;
    }

    const expr = expression();
    if (expr.type === 'store' && expr.target?.kind === 'var') {
      return { type: 'store', name: expr.target.name, target: expr.target, value: expr.value, at: expr.at };
    }
    return expr;
  }

  const program = [];
  skipSeparators();
  if (!peek().value) return [{ type: 'comment', at: 0 }];
  while (peek().value) {
    program.push(statement());
    skipSeparators();
  }
  return program;
}
