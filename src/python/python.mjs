// An offline interpreter for a bounded subset of Python. Source never executes as JavaScript.
const identifier = /^[A-Za-z_]\w*$/;
const keywords = new Set('False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield'.split(' '));
const nameOk = name => typeof name === 'string' && identifier.test(name) && !keywords.has(name);
const priorities = new Map([
  ['or', 1], ['and', 2], ['==', 4], ['!=', 4], ['<', 4], ['<=', 4], ['>', 4], ['>=', 4],
  ['+', 5], ['-', 5], ['*', 6], ['/', 6], ['//', 6], ['%', 6], ['**', 8],
]);
const tokenPattern = /\s+|#.*$|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|[A-Za-z_]\w*|\*\*|\/\/|==|!=|<=|>=|\+=|-=|\*=|\/=|[+\-*/%=<>()[\],:.]/gy;

function tokens(text) {
  const result = [];
  let offset = 0;
  while (offset < text.length) {
    tokenPattern.lastIndex = offset;
    const match = tokenPattern.exec(text);
    if (!match) throw new SyntaxError('Unexpected character ' + text[offset]);
    offset = tokenPattern.lastIndex;
    if (match[0][0] === '#') break;
    if (match[0].trim()) result.push(match[0]);
    if (result.length > 256) throw new SyntaxError('Expression is too long');
  }
  return result;
}

function expression(parts) {
  let i = 0;
  function need(token) {
    if (parts[i++] !== token) throw new SyntaxError('Expected ' + token);
  }
  function series(end) {
    const args = [];
    while (parts[i] !== end) {
      args.push(read(0));
      if (parts[i] !== ',') break;
      i++;
    }
    need(end);
    return args;
  }
  function read(min) {
    const token = parts[i++];
    let node;
    if (['+', '-', 'not'].includes(token)) node = ['unary', token, read(token === 'not' ? 3 : 7)];
    else if (token === '(') { node = read(0); need(')'); }
    else if (token === '[') node = ['list', series(']')];
    else if (/^["']/.test(token ?? '')) node = ['value', token.slice(1, -1)
      .replace(/\\([nrt"'\\])/g, (_, key) => ({ n: '\n', r: '\r', t: '\t' })[key] ?? key)];
    else if (/^(?:\d|\.\d)/.test(token ?? '')) {
      if (/^0\d+$/.test(token) && Number(token)) throw new SyntaxError('Leading zeros in decimal integers');
      node = ['value', Number(token)];
    }
    else if (['True', 'False', 'None'].includes(token)) node = ['value', token === 'None' ? null : token === 'True'];
    else if (token && nameOk(token)) node = ['name', token];
    else throw new SyntaxError('Expected an expression');
    while (parts[i] === '.' || parts[i] === '[' || (['member', 'name'].includes(node[0]) && parts[i] === '(')) {
      if (parts[i] === '.') {
        i++;
        const member = parts[i++];
        if (!nameOk(member)) throw new SyntaxError('Expected attribute name');
        node = ['member', node, member];
      } else if (parts[i] === '(') {
        i++;
        node = ['call', node, series(')')];
      } else {
        i++;
        node = ['index', node, read(0)];
        need(']');
      }
    }
    while (priorities.has(parts[i]) && priorities.get(parts[i]) >= min) {
      const op = parts[i++], precedence = priorities.get(op);
      const right = read(op === '**' ? precedence : precedence + 1);
      if (precedence === 4 && node[0] === 'compare') node[1].push([op, right]);
      else if (precedence === 4) node = ['compare', [[op, right]], node];
      else node = ['binary', op, node, right];
    }
    return node;
  }
  const ast = read(0);
  if (i !== parts.length) throw new SyntaxError('Unexpected token ' + parts[i]);
  return ast;
}

const builtinModuleNames = new Set(['math', 'random', 'cmath', 'ti_plotlib', 'ti_draw', 'ti_system', 'turtle']);
export function compilePython(source, compileOptions = {}) {
  const allowedModules = new Set([...builtinModuleNames, ...(compileOptions.modules ?? [])]);
  if (typeof source !== 'string' || source.length > 16000) throw new SyntaxError('Program exceeds 16,000 characters');
  const lines = source.split(/\r?\n/).map((text, index) => ({
    text: text.trimEnd(), line: index + 1, indent: text.match(/^ */)[0].length,
  })).filter(({ text }) => text.trim() && !text.trimStart().startsWith('#'));
  if (lines.length > 400) throw new SyntaxError('Program exceeds 400 lines');
  let index = 0;
  function block(indent, depth = 0, context = {}) {
    const statements = [];
    while (index < lines.length && lines[index].indent >= indent) {
      const { text, line, indent: alignment } = lines[index++];
      try {
        if (alignment !== indent || /^\t/.test(text.slice(indent)) || depth > 24) throw new SyntaxError('Unexpected indentation');
        const p = tokens(text.slice(indent));
        const [first, second, third] = p;
        const body = child => {
          if (p.at(-1) !== ':') throw new SyntaxError('Expected :');
          if (!(lines[index]?.indent > indent)) throw new SyntaxError('Expected an indented block');
          return block(lines[index].indent, depth + 1, child);
        };
        let statement;
        if (first === 'if' || first === 'while') {
          const condition = expression(p.slice(1, -1));
          const yes = body(first === 'while' ? { ...context, loop: true } : context);
          const branches = [[condition, yes]];
          let no = [];
          if (first === 'if') while (lines[index]?.indent === indent && /^(?:else:|elif\s)/.test(lines[index].text.trimStart())) {
            const alternative = tokens(lines[index++].text.trimStart());
            if (alternative.at(-1) !== ':' || !(lines[index]?.indent > indent)) throw new SyntaxError('Expected an indented branch');
            if (alternative[0] === 'else') {
              if (alternative.length !== 2) throw new SyntaxError('Expected else:');
              no = block(lines[index].indent, depth + 1, context);
              break;
            }
            const test = expression(alternative.slice(1, -1));
            branches.push([test, block(lines[index].indent, depth + 1, context)]);
          }
          statement = first === 'if' ? ['if', branches, no] : ['while', condition, yes];
        } else if (first === 'for' && nameOk(second) && third === 'in') {
          statement = ['for', second, expression(p.slice(3, -1)), body({ ...context, loop: true })];
        } else if (first === 'def' && nameOk(second) && third === '(' && p.at(-2) === ')') {
          const args = p.slice(3, -2);
          if (args.some((arg, i) => i % 2 ? arg !== ',' : !nameOk(arg))) throw new SyntaxError('Expected parameter names');
          const params = args.filter((_, i) => i % 2 === 0);
          if (new Set(params).size !== params.length) throw new SyntaxError('Duplicate parameter name');
          statement = ['def', second, params, body({ fn: true })];
        } else if (first === 'return' && context.fn) statement = ['return', p.length > 1 ? expression(p.slice(1)) : ['value', null]];
        else if (first === 'pass' && p.length === 1) statement = ['pass'];
        else if (context.loop && ['break', 'continue'].includes(first) && p.length === 1) statement = [first];
        else if (first === 'import' && allowedModules.has(second) && (p.length === 2 || (p.length === 4 && third === 'as' && nameOk(p[3])))) {
          statement = ['import_mod', second, p.length === 4 ? p[3] : second];
        } else if (first === 'from' && allowedModules.has(second) && third === 'import') {
          const imports = p.slice(3);
          if (p.length === 4 && p[3] === '*') {
            statement = ['from_import', second, '*'];
          } else {
            if (!imports.length || imports.some((item, i) => i % 2 ? item !== ',' : !nameOk(item)) || imports.length % 2 !== 1) {
              throw new SyntaxError('Select valid names to import from ' + second);
            }
            statement = ['from_import', second, imports.filter((_, i) => i % 2 === 0)];
          }
        } else if (nameOk(first) && ['=', '+=', '-=', '*=', '/='].includes(second)) {
          const value = expression(p.slice(2));
          statement = ['assign', first, second === '=' ? value : ['binary', second[0], ['name', first], value]];
        } else statement = ['expression', expression(p)];
        statements.push({ line, statement });
      } catch (error) {
        if (error.line) throw error;
        error.line = line;
        throw error;
      }
    }
    return statements;
  }
  return block(0);
}

const math = new Map(Object.entries({ pi: Math.PI, e: Math.E, sqrt: Math.sqrt, sin: Math.sin, cos: Math.cos,
  tan: Math.tan, floor: Math.floor, ceil: Math.ceil, exp: Math.exp, log: Math.log }));
const truth = value => Array.isArray(value) ? value.length > 0 : Boolean(value);
const repr = value => Array.isArray(value) ? '[' + value.map(item => typeof item === 'string' ? JSON.stringify(item) : repr(item)).join(', ') + ']' :
  value === null ? 'None' : value === true ? 'True' : value === false ? 'False' : String(value);
const number = value => {
  if (typeof value !== 'number' && typeof value !== 'boolean') throw new TypeError('Expected a number');
  return Number(value);
};
const integer = value => {
  if (!Number.isSafeInteger(number(value))) throw new TypeError('Expected an integer');
  return Number(value);
};
function bounded(value) {
  if (typeof value === 'number' && !Number.isFinite(value)) throw new RangeError('Number is outside the supported range');
  if (typeof value === 'string' && value.length > 8192 || Array.isArray(value) && value.length > 2048) throw new RangeError('Value is too large');
  if (Array.isArray(value)) {
    let budget = 8192;
    function measure(item, depth) {
      budget -= typeof item === 'string' ? item.length + 1 : 1;
      if (budget < 0 || depth > 24) throw new RangeError('List is too large');
      if (Array.isArray(item)) for (const child of item) measure(child, depth + 1);
    }
    measure(value, 0);
  }
  return value;
}
function binary(op, a, b) {
  if (op === '+' && typeof a === 'string' && typeof b === 'string') return a + b;
  if (op === '+' && Array.isArray(a) && Array.isArray(b)) return a.concat(b);
  if (op === '*' && typeof a === 'string') {
    const n = Math.max(0, integer(b));
    if (a.length && n > 8192 / a.length) throw new RangeError('String is too long');
    return a ? a.repeat(n) : '';
  }
  if (op === '*' && typeof b === 'string') return binary(op, b, a);
  a = number(a); b = number(b);
  if (['/', '//', '%'].includes(op) && b === 0) throw new RangeError('division by zero');
  switch (op) {
    case '+': return a + b;
    case '-': return a - b;
    case '*': return a * b;
    case '/': return a / b;
    case '//': return Math.floor(a / b);
    case '%': {
      const remainder = a % b;
      return remainder && (remainder < 0) !== (b < 0) ? remainder + b : remainder;
    }
    case '**': return a ** b;
  }
}
function equal(a, b, depth = 0) {
  if (depth > 24) throw new RangeError('Comparison nesting limit reached');
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => equal(v, b[i], depth + 1));
  if (typeof a === 'boolean') a = Number(a);
  if (typeof b === 'boolean') b = Number(b);
  return a === b;
}

export function createPythonSession(options = {}) {
  let output = '';
  let plotCommands = [];
  let drawCommands = [];
  let rngState = 123456789;
  const nextRand = () => {
    rngState = (1664525 * rngState + 1013904223) >>> 0;
    return rngState / 4294967296;
  };
  const globals = new Map();

  const randomMod = new Map(Object.entries({
    random: () => nextRand(),
    seed: (s = 123456789) => { rngState = Math.trunc(number(s)) >>> 0; return null; },
    uniform: (a, b) => number(a) + (number(b) - number(a)) * nextRand(),
    randint: (a, b) => {
      const lo = integer(a), hi = integer(b);
      if (hi < lo) throw new RangeError('empty range for randint');
      return lo + Math.floor(nextRand() * (hi - lo + 1));
    },
    randrange: (...args) => {
      const [start, stop, step = 1] = (args.length === 1 ? [0, ...args] : args).map(integer);
      const count = Math.max(0, Math.ceil((stop - start) / step));
      if (!count) throw new RangeError('empty range for randrange');
      return start + Math.floor(nextRand() * count) * step;
    },
    choice: seq => {
      if ((!Array.isArray(seq) && typeof seq !== 'string') || !seq.length) throw new RangeError('Cannot choose from an empty sequence');
      return seq[Math.floor(nextRand() * seq.length)];
    },
  }));

  const cmathMod = new Map([
    ...math.entries(),
    ['phase', x => number(x) < 0 ? Math.PI : 0],
    ['polar', x => { const v = number(x); return [Math.abs(v), v < 0 ? Math.PI : 0]; }],
    ['rect', (r, phi) => number(r) * Math.cos(number(phi))],
  ]);

  const tiPlotlib = new Map(Object.entries({
    cls: () => { plotCommands = [{ cmd: 'cls' }]; return null; },
    window: (xmin, xmax, ymin, ymax) => { plotCommands.push({ cmd: 'window', args: [number(xmin), number(xmax), number(ymin), number(ymax)] }); return null; },
    auto_window: (xs, ys) => {
      if (!Array.isArray(xs) || !Array.isArray(ys) || !xs.length || !ys.length) return null;
      const xVals = xs.map(number), yVals = ys.map(number);
      const xmin = Math.min(...xVals), xmax = Math.max(...xVals), ymin = Math.min(...yVals), ymax = Math.max(...yVals);
      const dx = (xmax - xmin) || 2, dy = (ymax - ymin) || 2;
      plotCommands.push({ cmd: 'window', args: [xmin - dx * 0.1, xmax + dx * 0.1, ymin - dy * 0.1, ymax + dy * 0.1] });
      return null;
    },
    axes: (mode = 'on') => { plotCommands.push({ cmd: 'axes', args: [String(mode)] }); return null; },
    grid: (xs = 1, ys = 1, style = 'solid') => { plotCommands.push({ cmd: 'grid', args: [number(xs), number(ys), String(style)] }); return null; },
    color: (r, g, b) => { plotCommands.push({ cmd: 'color', args: [integer(r), integer(g), integer(b)] }); return null; },
    pen: (size = 'thin', style = 'solid') => { plotCommands.push({ cmd: 'pen', args: [String(size), String(style)] }); return null; },
    plot: (x, y, mark = 'o') => {
      const xs = Array.isArray(x) ? x.map(number) : [number(x)];
      const ys = Array.isArray(y) ? y.map(number) : [number(y)];
      plotCommands.push({ cmd: 'plot', args: [xs, ys, String(mark)] });
      return null;
    },
    scatter: (x, y, mark = 'o') => {
      const xs = Array.isArray(x) ? x.map(number) : [number(x)];
      const ys = Array.isArray(y) ? y.map(number) : [number(y)];
      plotCommands.push({ cmd: 'scatter', args: [xs, ys, String(mark)] });
      return null;
    },
    line: (x1, y1, x2, y2, mode = 'default') => { plotCommands.push({ cmd: 'line', args: [number(x1), number(y1), number(x2), number(y2), String(mode)] }); return null; },
    text_at: (row, text, align = 'left') => { plotCommands.push({ cmd: 'text_at', args: [integer(row), String(text), String(align)] }); return null; },
    title: text => { plotCommands.push({ cmd: 'title', args: [String(text)] }); return null; },
    labels: (xl, yl) => { plotCommands.push({ cmd: 'labels', args: [String(xl), String(yl)] }); return null; },
    show_plot: () => { plotCommands.push({ cmd: 'show_plot' }); return null; },
  }));

  const tiDraw = new Map(Object.entries({
    clear: () => { drawCommands = [{ cmd: 'clear' }]; return null; },
    set_color: (r, g, b) => { drawCommands.push({ cmd: 'set_color', args: [integer(r), integer(g), integer(b)] }); return null; },
    set_pen: (size = 'thin', style = 'solid') => { drawCommands.push({ cmd: 'set_pen', args: [String(size), String(style)] }); return null; },
    draw_line: (x1, y1, x2, y2) => { drawCommands.push({ cmd: 'draw_line', args: [number(x1), number(y1), number(x2), number(y2)] }); return null; },
    draw_rect: (x, y, w, h) => { drawCommands.push({ cmd: 'draw_rect', args: [number(x), number(y), number(w), number(h)] }); return null; },
    fill_rect: (x, y, w, h) => { drawCommands.push({ cmd: 'fill_rect', args: [number(x), number(y), number(w), number(h)] }); return null; },
    draw_circle: (x, y, r) => { drawCommands.push({ cmd: 'draw_circle', args: [number(x), number(y), number(r)] }); return null; },
    fill_circle: (x, y, r) => { drawCommands.push({ cmd: 'fill_circle', args: [number(x), number(y), number(r)] }); return null; },
    draw_text: (x, y, text) => { drawCommands.push({ cmd: 'draw_text', args: [number(x), number(y), String(text)] }); return null; },
  }));

  const tiSystem = new Map(Object.entries({
    disp_clr: () => { output = ''; return null; },
    disp_at: (row, text) => { output += '[' + integer(row) + '] ' + String(text) + '\n'; return null; },
    recall_list: name => {
      const v = options.casVariables?.[String(name)];
      if (!v || v.type !== 'list') throw new ReferenceError("CAS list '" + name + "' not found");
      return v.items.map(item => Number(item.value ?? 0));
    },
    store_list: (name, values) => {
      if (!Array.isArray(values)) throw new TypeError('Expected a list');
      options.onStoreList?.(String(name), values.map(number));
      return null;
    },
  }));


  let tx = 180, ty = 120, tAngle = 0, tPen = true, tColor = [25, 94, 117], tWidth = 1.5;
  const resetTurtle = () => { tx = 180; ty = 120; tAngle = 0; tPen = true; tColor = [25, 94, 117]; tWidth = 1.5; };
  const colorMap = { red: [180, 45, 45], blue: [36, 90, 167], green: [34, 112, 101], black: [20, 28, 34], orange: [195, 110, 25], purple: [117, 80, 146] };
  const moveTurtleTo = (nx, ny) => {
    if (tPen) {
      drawCommands.push({ cmd: 'set_color', args: tColor });
      drawCommands.push({ cmd: 'set_pen', args: [tWidth >= 3 ? 'thick' : tWidth >= 2 ? 'medium' : 'thin', 'solid'] });
      drawCommands.push({ cmd: 'draw_line', args: [tx, ty, nx, ny] });
    }
    tx = nx; ty = ny;
  };
  const turtleMod = new Map(Object.entries({
    clear: () => { drawCommands = [{ cmd: 'clear' }]; resetTurtle(); return null; },
    home: () => { moveTurtleTo(180, 120); tAngle = 0; return null; },
    penup: () => { tPen = false; return null; }, pu: () => { tPen = false; return null; },
    pendown: () => { tPen = true; return null; }, pd: () => { tPen = true; return null; },
    forward: d => { const rad = (tAngle * Math.PI) / 180; moveTurtleTo(tx + number(d) * Math.cos(rad), ty - number(d) * Math.sin(rad)); return null; },
    fd: d => { const rad = (tAngle * Math.PI) / 180; moveTurtleTo(tx + number(d) * Math.cos(rad), ty - number(d) * Math.sin(rad)); return null; },
    backward: d => { const rad = (tAngle * Math.PI) / 180; moveTurtleTo(tx - number(d) * Math.cos(rad), ty + number(d) * Math.sin(rad)); return null; },
    bk: d => { const rad = (tAngle * Math.PI) / 180; moveTurtleTo(tx - number(d) * Math.cos(rad), ty + number(d) * Math.sin(rad)); return null; },
    left: a => { tAngle = (tAngle + number(a)) % 360; return null; },
    lt: a => { tAngle = (tAngle + number(a)) % 360; return null; },
    right: a => { tAngle = (tAngle - number(a)) % 360; return null; },
    rt: a => { tAngle = (tAngle - number(a)) % 360; return null; },
    setheading: a => { tAngle = number(a) % 360; return null; },
    goto: (x, y) => { moveTurtleTo(180 + number(x), 120 - number(y)); return null; },
    setpos: (x, y) => { moveTurtleTo(180 + number(x), 120 - number(y)); return null; },
    pencolor: c => { tColor = typeof c === 'string' ? (colorMap[c.toLowerCase()] ?? [25, 94, 117]) : [25, 94, 117]; return null; },
    color: c => { tColor = typeof c === 'string' ? (colorMap[c.toLowerCase()] ?? [25, 94, 117]) : [25, 94, 117]; return null; },
    pensize: w => { tWidth = Math.max(1, number(w)); return null; },
    circle: r => {
      drawCommands.push({ cmd: 'set_color', args: tColor });
      drawCommands.push({ cmd: 'draw_circle', args: [tx, ty, Math.abs(number(r))] });
      return null;
    },
  }));

  const builtinModules = new Map([
    ['math', math],
    ['random', randomMod],
    ['cmath', cmathMod],
    ['ti_plotlib', tiPlotlib],
    ['ti_draw', tiDraw],
    ['ti_system', tiSystem],
    ['turtle', turtleMod],
  ]);

  const builtins = new Map(Object.entries({
    print(...args) {
      output += args.map(repr).join(' ') + '\n';
      if (output.length > 32000) throw new RangeError('Output limit reached');
      return null;
    },
    input(prompt = '') {
      const p = prompt === undefined ? '' : String(prompt);
      if (p) output += p;
      const res = options.onInput ? options.onInput(p) : (globalThis.prompt?.(p) ?? '');
      const text = res === null || res === undefined ? '' : String(res);
      output += text + '\n';
      return text;
    },
    range(...args) {
      if (!args.length || args.length > 3) throw new TypeError('range expects one to three arguments');
      const [start, stop, step = 1] = (args.length === 1 ? [0, ...args] : args).map(integer);
      if (!step) throw new RangeError('range step cannot be zero');
      const length = Math.max(0, Math.ceil((stop - start) / step));
      if (length > 2048) throw new RangeError('range exceeds 2048 items');
      return Array.from({ length }, (_, i) => start + i * step);
    },
    len(value) {
      if (!Array.isArray(value) && typeof value !== 'string') throw new TypeError('Expected a list or string');
      return value.length;
    },
    abs: value => Math.abs(number(value)),
    int: value => typeof value === 'string' && /^[+-]?\d+$/.test(value.trim()) ? Number(value) : Math.trunc(number(value)),
    float: value => typeof value === 'string' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value.trim()) ? Number(value) : number(value),
    str: repr,
    bool: truth,
    list: value => Array.isArray(value) ? [...value] : typeof value === 'string' ? [...value] : (() => { throw new TypeError('Expected an iterable'); })(),
    type: value => Array.isArray(value) ? 'list' : typeof value === 'string' ? 'str' : typeof value === 'boolean' ? 'bool' : value === null ? 'NoneType' : Number.isInteger(value) ? 'int' : 'float',
    round: (val, digits = 0) => { const f = 10 ** integer(digits); return Math.round(number(val) * f) / f; },
    min: (...args) => { const arr = args.length === 1 && Array.isArray(args[0]) ? args[0] : args; if (!arr.length) throw new RangeError('min() arg is empty'); return Math.min(...arr.map(number)); },
    max: (...args) => { const arr = args.length === 1 && Array.isArray(args[0]) ? args[0] : args; if (!arr.length) throw new RangeError('max() arg is empty'); return Math.max(...arr.map(number)); },
    sorted: (arr, rev = false) => {
      if (!Array.isArray(arr)) throw new TypeError('Expected a list');
      const copy = [...arr].sort((a, b) => typeof a === 'string' && typeof b === 'string' ? a.localeCompare(b) : number(a) - number(b));
      return truth(rev) ? copy.reverse() : copy;
    },
    enumerate: (arr, start = 0) => {
      if (!Array.isArray(arr) && typeof arr !== 'string') throw new TypeError('Expected an iterable');
      const s = integer(start);
      return [...arr].map((v, i) => [s + i, v]);
    },
    zip: (...iters) => {
      if (!iters.length) return [];
      const len = Math.min(...iters.map(it => it.length ?? 0));
      return Array.from({ length: len }, (_, i) => iters.map(it => it[i]));
    },
    chr: code => String.fromCharCode(integer(code)),
    ord: ch => { if (typeof ch !== 'string' || ch.length !== 1) throw new TypeError('ord() expected a character'); return ch.charCodeAt(0); },
    sum(values) {
      if (!Array.isArray(values)) throw new TypeError('Expected a list');
      return values.reduce((sum, value) => sum + number(value), 0);
    },
  }));
  let remaining, depth, traceLog = null;
  function step() {
    if (--remaining < 0) throw new RangeError('Program exceeded the execution limit');
  }
  function find(scope, key) {
    if (scope.has(key)) return scope.get(key);
    if (globals.has(key)) return globals.get(key);
    if (builtins.has(key)) return builtins.get(key);
    throw new ReferenceError("name '" + key + "' is not defined");
  }
  function member(scope, targetNode, attribute) {
    const target = targetNode[0] === 'name' ? find(scope, targetNode[1]) : value(targetNode, scope);
    if (target instanceof Map) {
      if (!target.has(attribute)) throw new ReferenceError("module has no attribute '" + attribute + "'");
      return target.get(attribute);
    }
    if (Array.isArray(target)) {
      if (attribute === 'append') return item => { target.push(item); return null; };
      if (attribute === 'pop') return (idx = -1) => {
        if (!target.length) throw new RangeError('pop from empty list');
        const i = integer(idx) < 0 ? target.length + integer(idx) : integer(idx);
        if (i < 0 || i >= target.length) throw new RangeError('pop index out of range');
        return target.splice(i, 1)[0];
      };
      if (attribute === 'clear') return () => { target.length = 0; return null; };
      if (attribute === 'reverse') return () => { target.reverse(); return null; };
      if (attribute === 'sort') return () => { target.sort((a, b) => typeof a === 'string' && typeof b === 'string' ? a.localeCompare(b) : number(a) - number(b)); return null; };
      if (attribute === 'count') return item => target.filter(x => equal(x, item)).length;
      if (attribute === 'index') return item => { const i = target.findIndex(x => equal(x, item)); if (i < 0) throw new RangeError('value not in list'); return i; };
    }
    if (typeof target === 'string') {
      if (attribute === 'upper') return () => target.toUpperCase();
      if (attribute === 'lower') return () => target.toLowerCase();
      if (attribute === 'strip') return () => target.trim();
      if (attribute === 'split') return (sep = null) => sep === null ? target.trim().split(/\s+/).filter(Boolean) : target.split(String(sep));
      if (attribute === 'replace') return (a, b) => target.split(String(a)).join(String(b));
      if (attribute === 'join') return items => { if (!Array.isArray(items)) throw new TypeError('Expected a list'); return items.map(String).join(target); };
    }
    throw new TypeError("'" + typeof target + "' object has no attribute '" + attribute + "'");
  }
  function value(node, scope) {
    step();
    const [kind, a, b, c] = node;
    switch (kind) {
      case 'value': return bounded(a);
      case 'name': {
        const result = find(scope, a);
        if (typeof result === 'function' || result instanceof Map) throw new TypeError('Expected a scalar or list value');
        return result;
      }
      case 'list': return bounded(a.map(item => value(item, scope)));
      case 'member': {
        const result = member(scope, a, b);
        if (typeof result === 'function') throw new TypeError('Function references require a call');
        return result;
      }
      case 'call': {
        const fn = a[0] === 'member' ? member(scope, a[1], a[2]) : find(scope, a[1]);
        if (typeof fn !== 'function') throw new TypeError(a[1] + ' is not callable');
        if (++depth > 40) throw new RangeError('Call depth limit reached');
        try { return bounded(fn(...b.map(node => value(node, scope)))); }
        finally { depth--; }
      }
      case 'index': {
        const target = value(a, scope);
        if (typeof target !== 'string' && !Array.isArray(target)) throw new TypeError('Expected a list or string');
        let index = integer(value(b, scope));
        if (index < 0) index += target.length;
        if (index < 0 || index >= target.length) throw new RangeError('Index out of range');
        return target[index];
      }
      case 'unary': {
        const input = value(b, scope);
        return a === 'not' ? !truth(input) : a === '-' ? -number(input) : number(input);
      }
      case 'binary': {
        const left = value(b, scope);
        if (a === 'and') return truth(left) ? value(c, scope) : left;
        if (a === 'or') return truth(left) ? left : value(c, scope);
        return bounded(binary(a, left, value(c, scope)));
      }
      case 'compare': {
        let left = value(b, scope);
        for (const [op, next] of a) {
          const right = value(next, scope);
          let match;
          if (op === '==' || op === '!=') match = equal(left, right) === (op === '==');
          else {
            const strings = typeof left === 'string' && typeof right === 'string';
            const l = strings ? left : number(left), r = strings ? right : number(right);
            match = op === '<' ? l < r : op === '>' ? l > r : op === '<=' ? l <= r : l >= r;
          }
          if (!match) return false;
          left = right;
        }
        return true;
      }
    }
  }
  function execute(program, scope, shell = false) {
    for (const { line, statement: [kind, a, b, c] } of program) {
      try {
        step();
        if (scope.size > 256) throw new RangeError('Variable limit reached');
        if (kind === 'assign') scope.set(a, value(b, scope));
        else if (kind === 'import_mod') {
          if (builtinModules.has(a)) scope.set(b, builtinModules.get(a));
          else if (options.modules?.[a]) {
            const modScope = new Map();
            execute(options.modules[a], modScope);
            scope.set(b, modScope);
          } else throw new ReferenceError("No module named '" + a + "'");
        } else if (kind === 'from_import') {
          let mod = builtinModules.get(a);
          if (!mod && options.modules?.[a]) {
            mod = new Map();
            execute(options.modules[a], mod);
          }
          if (!mod) throw new ReferenceError("No module named '" + a + "'");
          if (b === '*') {
            for (const [k, v] of mod.entries()) scope.set(k, v);
          } else {
            for (const name of b) {
              if (!mod.has(name)) throw new ReferenceError("cannot import name '" + name + "' from '" + a + "'");
              scope.set(name, mod.get(name));
            }
          }
        }
        else if (kind === 'def') scope.set(a, (...args) => {
          if (args.length !== b.length) throw new TypeError(a + ' expects ' + b.length + ' arguments');
          return execute(c, new Map(b.map((name, i) => [name, args[i]])))?.value ?? null;
        });
        else if (kind === 'expression') {
          const result = value(a, scope);
          if (shell && result !== null) builtins.get('print')(result);
        } else if (kind === 'if') {
          const branch = a.find(([condition]) => truth(value(condition, scope)));
          const result = execute(branch?.[1] ?? b, scope);
          if (result) return result;
        } else if (kind === 'while') {
          while (truth(value(a, scope))) {
            const result = execute(b, scope);
            if (result?.kind === 'break') break;
            if (result?.kind === 'return') return result;
          }
        } else if (kind === 'for') {
          const items = value(b, scope);
          if (!Array.isArray(items) && typeof items !== 'string') throw new TypeError('Expected an iterable');
          for (const item of items) {
            step();
            scope.set(a, item);
            const result = execute(c, scope);
            if (result?.kind === 'break') break;
            if (result?.kind === 'return') return result;
          }
        } else if (kind === 'return') return { kind, value: value(a, scope) };
        else if (['break', 'continue'].includes(kind)) return { kind };
        if (traceLog && traceLog.length < 400) {
          const vars = {};
          for (const [k, v] of scope.entries()) {
            if (typeof v !== 'function' && !(v instanceof Map)) vars[k] = repr(v);
          }
          traceLog.push({ line, vars });
        }
      } catch (error) {
        error.line ??= line;
        throw error;
      }
    }
  }
  return {
    run(program, shell = false, runOpts = {}) {
      output = ''; plotCommands = []; drawCommands = []; resetTurtle(); remaining = 20000; depth = 0;
      traceLog = runOpts.trace ? [] : null;
      const extras = () => ({
        ...(plotCommands.length ? { plotCommands } : {}),
        ...(drawCommands.length ? { drawCommands } : {}),
        ...(traceLog ? { trace: traceLog } : {}),
      });
      try { execute(program, globals, shell); return { output, ...extras() }; }
      catch (error) { return { output: output.slice(0, 32000), ...extras(), error }; }
    },
  };
}
