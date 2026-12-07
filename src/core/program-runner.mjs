import { calculate, commands } from './engine.mjs';
import { parse } from './parser.mjs';
import { callableValue, doneValue, format, undefValue } from './values.mjs';

const RESERVED = new Set([
  'e', 'i', 'pi', 'infinity', 'true', 'false', 'ans', 'and', 'or', 'xor', 'not',
  'define', 'prgm', 'func', 'endprgm', 'endfunc', 'if', 'then', 'else', 'elseif', 'endif',
  'for', 'endfor', 'while', 'endwhile', 'loop', 'endloop', 'local', 'disp', 'return',
]);

export function validateProgramName(name) {
  const trimmed = (name || '').trim();
  if (!trimmed || !/^[a-zA-Z_][a-zA-Z0-9_.]*$/.test(trimmed) || RESERVED.has(trimmed.toLowerCase()) || Object.hasOwn(commands, trimmed.toLowerCase())) {
    throw new TypeError(`Invalid program/function name: "${name}".`);
  }
  return trimmed.toLowerCase();
}

export function parseParams(raw) {
  if (Array.isArray(raw)) return raw.map(p => String(p).trim().toLowerCase()).filter(Boolean);
  const text = String(raw || '').trim();
  if (!text) return [];
  const parts = text.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  for (const p of parts) {
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(p) || RESERVED.has(p)) {
      throw new TypeError(`Invalid parameter name: "${p}".`);
    }
  }
  if (new Set(parts).size !== parts.length) {
    throw new TypeError('Parameter names must be distinct.');
  }
  return parts;
}

function splitTopLevelCommas(text) {
  const out = [];
  let depth = 0, inStr = false, cur = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') { inStr = !inStr; cur += ch; continue; }
    if (!inStr) {
      if ('([{'.includes(ch)) depth++;
      else if (')]}'.includes(ch)) depth = Math.max(0, depth - 1);
      else if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; continue; }
    }
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function stripComment(line) {
  let inStr = false;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') inStr = !inStr;
    if (!inStr && line[i] === '©') return line.slice(0, i).trim();
  }
  return line.trim();
}

export function checkProgramSyntax(source) {
  const rawLines = String(source || '').split(/\r?\n/);
  const stack = [];
  const cleaned = [];

  for (let i = 0; i < rawLines.length; i++) {
    const lineNum = i + 1;
    const text = stripComment(rawLines[i]);
    if (!text) continue;
    const lower = text.toLowerCase();

    if (/^if\b/.test(lower)) {
      if (!/\bthen\s*$/.test(lower)) {
        // single-line If cond expr is allowed if it has space after cond, or require Then for block
        const m = text.match(/^if\s+(.+?)\s+then$/i);
        if (!m) throw new SyntaxError(`Line ${lineNum}: Expected "If <condition> Then".`);
        parse(m[1]);
      } else {
        const cond = text.replace(/^if\s+/i, '').replace(/\s+then$/i, '').trim();
        if (!cond) throw new SyntaxError(`Line ${lineNum}: Missing condition after If.`);
        parse(cond);
      }
      stack.push({ type: 'if', line: lineNum });
    } else if (/^elseif\b/.test(lower)) {
      if (stack[stack.length - 1]?.type !== 'if') throw new SyntaxError(`Line ${lineNum}: ElseIf without matching If.`);
      const cond = text.replace(/^elseif\s+/i, '').replace(/\s+then$/i, '').trim();
      if (!cond) throw new SyntaxError(`Line ${lineNum}: Missing condition after ElseIf.`);
      parse(cond);
    } else if (lower === 'else') {
      if (stack[stack.length - 1]?.type !== 'if') throw new SyntaxError(`Line ${lineNum}: Else without matching If.`);
    } else if (lower === 'endif') {
      if (stack.pop()?.type !== 'if') throw new SyntaxError(`Line ${lineNum}: EndIf without matching If.`);
    } else if (/^for\b/.test(lower)) {
      const rest = text.replace(/^for\s+/i, '').trim();
      const parts = splitTopLevelCommas(rest);
      if (parts.length < 3 || parts.length > 4) throw new SyntaxError(`Line ${lineNum}: Expected "For var, start, end[, step]".`);
      if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(parts[0])) throw new SyntaxError(`Line ${lineNum}: Invalid loop variable "${parts[0]}".`);
      parse(parts[1]); parse(parts[2]); if (parts[3]) parse(parts[3]);
      stack.push({ type: 'for', line: lineNum });
    } else if (lower === 'endfor') {
      if (stack.pop()?.type !== 'for') throw new SyntaxError(`Line ${lineNum}: EndFor without matching For.`);
    } else if (/^while\b/.test(lower)) {
      const cond = text.replace(/^while\s+/i, '').trim();
      if (!cond) throw new SyntaxError(`Line ${lineNum}: Missing condition after While.`);
      parse(cond);
      stack.push({ type: 'while', line: lineNum });
    } else if (lower === 'endwhile') {
      if (stack.pop()?.type !== 'while') throw new SyntaxError(`Line ${lineNum}: EndWhile without matching While.`);
    } else if (/^local\b/.test(lower)) {
      const vars = splitTopLevelCommas(text.replace(/^local\s+/i, ''));
      if (!vars.length || vars.some(v => !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(v))) {
        throw new SyntaxError(`Line ${lineNum}: Invalid Local variable list.`);
      }
    } else if (/^disp\b/.test(lower)) {
      const exprs = splitTopLevelCommas(text.replace(/^disp\s+/i, ''));
      if (!exprs.length) throw new SyntaxError(`Line ${lineNum}: Expected expression after Disp.`);
      exprs.forEach(e => parse(e));
    } else if (/^return\b/.test(lower)) {
      const expr = text.replace(/^return\b/i, '').trim();
      if (expr) parse(expr);
    } else {
      const assignMatch = text.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*:=\s*(.+)$/);
      if (assignMatch) parse(assignMatch[2]);
      else parse(text);
    }
    cleaned.push(text);
  }

  if (stack.length) {
    const unclosed = stack[stack.length - 1];
    throw new SyntaxError(`Line ${unclosed.line}: Unclosed ${unclosed.type} block.`);
  }
  return cleaned;
}

export function compileProgram({ name, kind = 'prgm', params = [], lib = null, source = '' }) {
  const validName = validateProgramName(name);
  const validParams = parseParams(params);
  const lines = checkProgramSyntax(source);

  if (kind === 'func' && lines.length === 1 && /^return\s+/i.test(lines[0])) {
    const expr = lines[0].replace(/^return\s+/i, '').trim();
    const defSource = `Define ${validName}(${validParams.join(',')})=${expr}`;
    const [ast] = parse(defSource);
    return {
      name: validName,
      value: { ...callableValue('func', validParams, ast.value, defSource, lib), definitionIndex: 0 },
    };
  }

  return {
    name: validName,
    value: callableValue(kind, validParams, lines, source, lib),
  };
}

export function executeProgram(callable, args = [], variables = {}, settings = { mode: 'auto', angle: 'radian', complex: 'real', digits: 12 }) {
  const lines = Array.isArray(callable.body) ? callable.body : checkProgramSyntax(callable.source);
  const params = callable.params || [];
  if (args.length !== params.length) {
    throw new TypeError(`Expected ${params.length} argument(s), got ${args.length}.`);
  }

  const localNames = new Set(params);
  const scope = Object.assign(Object.create(null), variables);
  for (let i = 0; i < params.length; i++) {
    scope[params[i]] = args[i];
  }

  const output = [];
  const evalExpr = (exprText) => {
    const res = calculate({ source: exprText, settings, variables: scope });
    Object.assign(scope, res.variables);
    return res.result;
  };
  const isTrue = (val) => {
    if (val?.type === 'boolean') return val.value;
    if (val?.type === 'exact') return val.n !== '0';
    if (val?.type === 'approximate') return val.value !== 0;
    return false;
  };
  const toNum = (val) => {
    if (val?.type === 'exact') return Number(val.n) / Number(val.d);
    if (val?.type === 'approximate') return val.value;
    throw new TypeError('Expected numeric loop bound.');
  };

  let steps = 0;
  const maxSteps = 5000;

  function findBlockEnd(startIdx, openRe, closeRe) {
    let depth = 0;
    for (let i = startIdx; i < lines.length; i++) {
      const l = lines[i].toLowerCase();
      if (openRe.test(l)) depth++;
      else if (closeRe.test(l)) {
        depth--;
        if (depth === 0) return i;
      }
    }
    return lines.length;
  }

  function runRange(start, end) {
    let i = start;
    while (i < end) {
      if (++steps > maxSteps) throw new RangeError('Program execution limit exceeded.');
      const text = lines[i];
      const lower = text.toLowerCase();

      if (/^local\b/.test(lower)) {
        for (const v of splitTopLevelCommas(text.replace(/^local\s+/i, ''))) {
          localNames.add(v.toLowerCase());
          if (!Object.hasOwn(scope, v.toLowerCase())) scope[v.toLowerCase()] = undefValue();
        }
        i++;
        continue;
      }
      if (/^disp\b/.test(lower)) {
        const exprs = splitTopLevelCommas(text.replace(/^disp\s+/i, ''));
        const parts = exprs.map(e => {
          const val = evalExpr(e);
          return val.type === 'string' ? val.value : format(val, settings.digits ?? 12, 0, false, settings);
        });
        output.push(parts.join(' '));
        i++;
        continue;
      }
      if (/^return\b/.test(lower)) {
        const expr = text.replace(/^return\b/i, '').trim();
        return { returned: true, value: expr ? evalExpr(expr) : doneValue() };
      }
      if (/^if\b/.test(lower)) {
        const endIf = findBlockEnd(i, /^if\b/, /^endif$/);
        const branches = [];
        let depth = 0, branchStart = i;
        let cond = text.replace(/^if\s+/i, '').replace(/\s+then$/i, '').trim();
        for (let k = i + 1; k < endIf; k++) {
          const kl = lines[k].toLowerCase();
          if (/^if\b/.test(kl)) depth++;
          else if (kl === 'endif') depth--;
          else if (depth === 0 && (/^elseif\b/.test(kl) || kl === 'else')) {
            branches.push({ cond, start: branchStart + 1, end: k });
            branchStart = k;
            cond = kl === 'else' ? null : lines[k].replace(/^elseif\s+/i, '').replace(/\s+then$/i, '').trim();
          }
        }
        branches.push({ cond, start: branchStart + 1, end: endIf });
        for (const br of branches) {
          if (br.cond === null || isTrue(evalExpr(br.cond))) {
            const res = runRange(br.start, br.end);
            if (res?.returned) return res;
            break;
          }
        }
        i = endIf + 1;
        continue;
      }
      if (/^for\b/.test(lower)) {
        const endFor = findBlockEnd(i, /^for\b/, /^endfor$/);
        const parts = splitTopLevelCommas(text.replace(/^for\s+/i, '').trim());
        const varName = parts[0].toLowerCase();
        const startVal = toNum(evalExpr(parts[1]));
        const endVal = toNum(evalExpr(parts[2]));
        const stepVal = parts[3] ? toNum(evalExpr(parts[3])) : 1;
        if (stepVal === 0) throw new RangeError('For loop step cannot be zero.');
        for (let v = startVal; stepVal > 0 ? v <= endVal : v >= endVal; v += stepVal) {
          if (++steps > maxSteps) throw new RangeError('Program execution limit exceeded.');
          scope[varName] = calculate({ source: String(v), settings, variables: scope }).result;
          const res = runRange(i + 1, endFor);
          if (res?.returned) return res;
        }
        i = endFor + 1;
        continue;
      }
      if (/^while\b/.test(lower)) {
        const endWhile = findBlockEnd(i, /^while\b/, /^endwhile$/);
        const cond = text.replace(/^while\s+/i, '').trim();
        while (isTrue(evalExpr(cond))) {
          if (++steps > maxSteps) throw new RangeError('Program execution limit exceeded.');
          const res = runRange(i + 1, endWhile);
          if (res?.returned) return res;
        }
        i = endWhile + 1;
        continue;
      }

      const assignMatch = text.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*:=\s*(.+)$/);
      if (assignMatch) {
        scope[assignMatch[1].toLowerCase()] = evalExpr(assignMatch[2]);
      } else {
        evalExpr(text);
      }
      i++;
    }
    return null;
  }

  const res = runRange(0, lines.length);
  return {
    result: res?.returned ? res.value : doneValue(),
    output,
  };
}

export function traceProgram(callable, args = [], variables = {}, settings = { mode: 'auto', angle: 'radian', complex: 'real', digits: 12 }) {
  const lines = String(callable?.source ?? '').split(/\r?\n/);
  const { result, output, error } = (() => {
    try { return { ...executeProgram(callable, args, variables, settings), error: null }; }
    catch (err) { return { result: null, output: [], error: err.message }; }
  })();
  const steps = [];
  const scope = { ...variables };
  (callable?.params ?? []).forEach((p, i) => { if (args[i] !== undefined) scope[p] = args[i]; });
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw || raw.startsWith('©') || /^(Prgm|EndPrgm|Func|EndFunc)$/i.test(raw)) continue;
    const assignMatch = /^([a-zA-Z]\w*)\s*:=(.+)$/.exec(raw);
    if (assignMatch) {
      try {
        const val = calculate({ source: assignMatch[2].trim(), variables: scope, settings }, parse(assignMatch[2].trim())).result;
        scope[assignMatch[1]] = val;
      } catch {}
    }
    const watch = {};
    for (const [k, v] of Object.entries(scope)) {
      if (v && v.type !== 'callable') watch[k] = format(v, settings.digits ?? 6);
    }
    steps.push({ line: i + 1, text: raw, vars: watch });
    if (steps.length >= 200) break;
  }
  return { steps, result, output, error };
}
