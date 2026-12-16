import { parse } from './parser.mjs';
import { format } from './values.mjs';

const ESCAPE_MAP = {
  '\\': '\\textbackslash{}',
  '&': '\\&',
  '%': '\\%',
  '$': '\\$',
  '#': '\\#',
  '_': '\\_',
  '{': '\\{',
  '}': '\\}',
  '~': '\\textasciitilde{}',
  '^': '\\textasciicircum{}',
};

const UNICODE_TEXT_MAP = {
  'π': '$\\pi$',
  'θ': '$\\theta$',
  'Δ': '$\\Delta$',
  'α': '$\\alpha$',
  'β': '$\\beta$',
  'γ': '$\\gamma$',
  'λ': '$\\lambda$',
  'μ': '$\\mu$',
  'σ': '$\\sigma$',
  'φ': '$\\phi$',
  'ω': '$\\omega$',
  '∞': '$\\infty$',
  '≤': '$\\le$',
  '≥': '$\\ge$',
  '≠': '$\\neq$',
  '→': '$\\to$',
  '−': '-',
  '×': '$\\times$',
  '÷': '$\\div$',
  '±': '$\\pm$',
  '·': '$\\cdot$',
  '′': "'",
  '’': "'",
  '‘': '`',
  '“': '``',
  '”': "''",
  '—': '---',
  '–': '--',
  '…': '\\ldots{}',
};

export function escapeLatex(text) {
  return String(text ?? '').replace(/[\\&%$#_{}~^]|[πθΔαβγλμσφω∞≤≥≠→−×÷±·′’‘“”—–…]/g, ch =>
    ESCAPE_MAP[ch] ?? UNICODE_TEXT_MAP[ch] ?? ch
  );
}

const LATEX_GREEK = new Set([
  'alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta', 'eta', 'theta',
  'iota', 'kappa', 'lambda', 'mu', 'nu', 'xi', 'pi', 'rho', 'sigma',
  'tau', 'upsilon', 'phi', 'chi', 'psi', 'omega',
  'Gamma', 'Delta', 'Theta', 'Lambda', 'Xi', 'Pi', 'Sigma', 'Phi', 'Psi', 'Omega',
]);

const LATEX_FUNCS = new Set([
  'sin', 'cos', 'tan', 'csc', 'sec', 'cot',
  'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'ln', 'log', 'exp',
]);

function nameToLatex(name) {
  if (name === 'infinity' || name === 'inf' || name === '∞') return '\\infty';
  if (name === 'π') return '\\pi';
  if (name === 'θ') return '\\theta';
  if (name === 'Δ') return '\\Delta';
  if (LATEX_GREEK.has(name)) return `\\${name}`;
  if (name === 'undef' || name === 'void' || name === 'true' || name === 'false') return `\\text{${name}}`;
  if (name.length === 1) return name;
  return `\\operatorname{${escapeLatex(name)}}`;
}

function wrapParens(str, need) {
  return need ? `\\left(${str}\\right)` : str;
}

function precOf(node) {
  if (!node || node.type !== 'binary') return 100;
  if (node.op === '=' || node.op === ':=' || node.op === 'sto' || node.op === '<' || node.op === '>' || node.op === '<=' || node.op === '>=' || node.op === '!=' || node.op === '≤' || node.op === '≥' || node.op === '≠') return 10;
  if (node.op === 'and' || node.op === 'or' || node.op === 'xor') return 5;
  if (node.op === '+' || node.op === '-') return 20;
  if (node.op === '*' || node.op === '/') return 30;
  if (node.op === '^') return 40;
  return 100;
}

export function astToLatex(node) {
  if (!node) return '';
  switch (node.type) {
    case 'number':
      return node.value;
    case 'name':
      return nameToLatex(node.name);
    case 'string':
      return `\\text{``${escapeLatex(node.value)}''}`;
    case 'prefix': {
      const inner = astToLatex(node.arg);
      if (node.op === '-') {
        const need = node.arg?.type === 'binary' && precOf(node.arg) < 30;
        return `-${wrapParens(inner, need)}`;
      }
      if (node.op === '+') return `+${inner}`;
      return `\\operatorname{${escapeLatex(node.op)}} ${inner}`;
    }
    case 'postfix': {
      const inner = astToLatex(node.arg);
      if (node.op === 'prime') return `${inner}'`;
      if (node.op === '!') return `${wrapParens(inner, node.arg?.type === 'binary')}!`;
      if (node.op === '%') return `${inner}\\%`;
      if (node.op === 'T') return `${wrapParens(inner, node.arg?.type === 'binary')}^{\\mathsf{T}}`;
      return `${inner}${escapeLatex(node.op)}`;
    }
    case 'list':
      return `\\left\\{${node.items.map(astToLatex).join(', ')}\\right\\}`;
    case 'matrix': {
      // Check if 2D matrix (rows of matrix/list) or 1D row
      const isNested = node.rows.length > 0 && node.rows[0].length === 1 && node.rows[0][0]?.type === 'matrix';
      const rows = isNested ? node.rows.map(r => r[0].rows[0]) : node.rows;
      return `\\begin{bmatrix}${rows.map(r => r.map(astToLatex).join(' & ')).join(' \\\\ ')}\\end{bmatrix}`;
    }
    case 'binary': {
      const op = node.op;
      if (op === '/') {
        return `\\frac{${astToLatex(node.left)}}{${astToLatex(node.right)}}`;
      }
      if (op === '^') {
        const lNeed = node.left.type === 'binary' || node.left.type === 'prefix';
        const base = wrapParens(astToLatex(node.left), lNeed);
        const exp = astToLatex(node.right);
        return `{${base}}^{${exp}}`;
      }
      if (op === '*') {
        const lNeed = node.left.type === 'binary' && precOf(node.left) < 30;
        const rNeed = node.right.type === 'binary' && precOf(node.right) < 30;
        return `${wrapParens(astToLatex(node.left), lNeed)} \\cdot ${wrapParens(astToLatex(node.right), rNeed)}`;
      }
      if (op === ':=' || op === 'sto') {
        return `${astToLatex(node.left)} := ${astToLatex(node.right)}`;
      }
      const opMap = {
        '=': '=',
        '<': '<',
        '>': '>',
        '<=': '\\le',
        '≤': '\\le',
        '>=': '\\ge',
        '≥': '\\ge',
        '!=': '\\neq',
        '≠': '\\neq',
        '+': '+',
        '-': '-',
        'and': '\\text{ and }',
        'or': '\\text{ or }',
        'xor': '\\text{ xor }',
      };
      const l = astToLatex(node.left);
      const rNeed = op === '-' && node.right.type === 'binary' && (node.right.op === '+' || node.right.op === '-');
      const r = wrapParens(astToLatex(node.right), rNeed);
      return `${l} ${opMap[op] ?? escapeLatex(op)} ${r}`;
    }
    case 'call': {
      const fn = node.name.toLowerCase();
      const args = node.args;
      if ((fn === 'sqrt' || fn === '√') && args.length >= 1) {
        return `\\sqrt{${astToLatex(args[0])}}`;
      }
      if (fn === 'root' && args.length >= 2) {
        return `\\sqrt[${astToLatex(args[1])}]{${astToLatex(args[0])}}`;
      }
      if (fn === 'abs' && args.length === 1) {
        return `\\left|${astToLatex(args[0])}\\right|`;
      }
      if ((fn === 'integral' || fn === '∫') && args.length >= 2) {
        const integrand = astToLatex(args[0]);
        const v = astToLatex(args[1]);
        if (args.length >= 4) {
          return `\\int_{${astToLatex(args[2])}}^{${astToLatex(args[3])}} ${integrand} \\, d${v}`;
        }
        return `\\int ${integrand} \\, d${v}`;
      }
      if ((fn === 'd' || fn === 'derivative' || fn === '∂') && args.length >= 2) {
        const expr = astToLatex(args[0]);
        const v = astToLatex(args[1]);
        if (args[2]) {
          const ord = astToLatex(args[2]);
          return `\\frac{d^{${ord}}}{d${v}^{${ord}}}\\left(${expr}\\right)`;
        }
        return `\\frac{d}{d${v}}\\left(${expr}\\right)`;
      }
      if (fn === 'limit' && args.length >= 3) {
        return `\\lim_{${astToLatex(args[1])} \\to ${astToLatex(args[2])}} ${astToLatex(args[0])}`;
      }
      if ((fn === 'sum' || fn === 'sumseq') && args.length >= 4) {
        return `\\sum_{${astToLatex(args[1])}=${astToLatex(args[2])}}^{${astToLatex(args[3])}} ${astToLatex(args[0])}`;
      }
      if ((fn === 'product' || fn === 'prodseq') && args.length >= 4) {
        return `\\prod_{${astToLatex(args[1])}=${astToLatex(args[2])}}^{${astToLatex(args[3])}} ${astToLatex(args[0])}`;
      }
      if (fn === 'piecewise' && args.length >= 2) {
        const rows = [];
        for (let i = 0; i < args.length; i += 2) {
          if (i + 1 < args.length) {
            rows.push(`${astToLatex(args[i + 1])} & \\text{if } ${astToLatex(args[i])}`);
          } else {
            rows.push(`${astToLatex(args[i])} & \\text{otherwise}`);
          }
        }
        return `\\begin{cases} ${rows.join(' \\\\ ')} \\end{cases}`;
      }
      if (fn === 'when' && args.length >= 2) {
        const t = astToLatex(args[1]);
        const f = args[2] ? astToLatex(args[2]) : '\\text{undef}';
        return `\\begin{cases} ${t} & \\text{if } ${astToLatex(args[0])} \\\\ ${f} & \\text{otherwise} \\end{cases}`;
      }
      const fnLatex = LATEX_FUNCS.has(fn) ? `\\${fn}` : `\\operatorname{${escapeLatex(node.name)}}`;
      return `${fnLatex}\\left(${args.map(astToLatex).join(', ')}\\right)`;
    }
    default:
      return '';
  }
}

export function exprToLatex(expr) {
  const s = String(expr ?? '').trim();
  if (!s) return '';
  try {
    const stmts = parse(s);
    if (stmts && stmts.length) {
      return stmts.map(astToLatex).join(';\\; ');
    }
  } catch {
    // Fall back to safe text if unparseable
  }
  return `\\text{${escapeLatex(s)}}`;
}

export function valueToLatex(val, digits = 6) {
  if (!val || typeof val !== 'object') return exprToLatex(String(val ?? ''));
  switch (val.type) {
    case 'exact': {
      const n = val.n < 0n ? -val.n : val.n;
      const sign = val.n < 0n ? '-' : '';
      if (val.d === 1n) return `${sign}${n}`;
      return `${sign}\\frac{${n}}{${val.d}}`;
    }
    case 'approximate':
      return format(val, digits);
    case 'complex':
      return exprToLatex(format(val, digits));
    case 'symbol':
    case 'constant':
      return nameToLatex(val.name);
    case 'boolean':
      return `\\text{${val.value ? 'true' : 'false'}}`;
    case 'undef':
      return '\\text{undef}';
    case 'void':
      return '\\text{void}';
    case 'string':
      return `\\text{``${escapeLatex(val.value)}''}`;
    case 'list':
      return `\\left\\{${val.items.map(it => valueToLatex(it, digits)).join(', ')}\\right\\}`;
    case 'matrix':
      return `\\begin{bmatrix}${val.rows.map(r => r.map(c => valueToLatex(c, digits)).join(' & ')).join(' \\\\ ')}\\end{bmatrix}`;
    case 'operation': {
      const op = val.op;
      if (op === '/') return `\\frac{${valueToLatex(val.left, digits)}}{${valueToLatex(val.right, digits)}}`;
      if (op === '^') {
        const lNeed = val.left.type === 'operation';
        return `{${wrapParens(valueToLatex(val.left, digits), lNeed)}}^{${valueToLatex(val.right, digits)}}`;
      }
      if (op === '*') {
        const lNeed = val.left.type === 'operation' && (val.left.op === '+' || val.left.op === '-');
        const rNeed = val.right.type === 'operation' && (val.right.op === '+' || val.right.op === '-');
        return `${wrapParens(valueToLatex(val.left, digits), lNeed)} \\cdot ${wrapParens(valueToLatex(val.right, digits), rNeed)}`;
      }
      const opMap = { '<=': '\\le', '≤': '\\le', '>=': '\\ge', '≥': '\\ge', '!=': '\\neq', '≠': '\\neq' };
      return `${valueToLatex(val.left, digits)} ${opMap[op] ?? op} ${valueToLatex(val.right, digits)}`;
    }
    case 'function': {
      const fn = val.name.toLowerCase();
      const args = val.args ?? [];
      if ((fn === 'sqrt' || fn === '√') && args.length === 1) return `\\sqrt{${valueToLatex(args[0], digits)}}`;
      if (fn === 'abs' && args.length === 1) return `\\left|${valueToLatex(args[0], digits)}\\right|`;
      if (fn === 'when' && args.length >= 2) {
        const t = valueToLatex(args[1], digits);
        const f = args[2] ? valueToLatex(args[2], digits) : '\\text{undef}';
        return `\\begin{cases} ${t} & \\text{if } ${valueToLatex(args[0], digits)} \\\\ ${f} & \\text{otherwise} \\end{cases}`;
      }
      const fnLatex = LATEX_FUNCS.has(fn) ? `\\${fn}` : `\\operatorname{${escapeLatex(val.name)}}`;
      return `${fnLatex}\\left(${args.map(a => valueToLatex(a, digits)).join(', ')}\\right)`;
    }
    default:
      return exprToLatex(format(val, digits));
  }
}

function wrapLatexDocument(body, title = 'CAS Export') {
  return [
    '\\documentclass[11pt]{article}',
    '\\usepackage[T1]{fontenc}',
    '\\usepackage{amsmath,amssymb}',
    '\\usepackage[margin=1in]{geometry}',
    `\\title{${escapeLatex(title)}}`,
    '\\date{}',
    '\\begin{document}',
    '\\maketitle',
    body,
    '\\end{document}',
    '',
  ].join('\n');
}

function isAssignmentOrVoid(source, result) {
  if (result && (result.type === 'undef' || result.type === 'void')) return true;
  return false;
}

export function exportNotesMarkdown(notes, digits = 6) {
  if (!notes?.blocks?.length) return '';
  return notes.blocks.map(block => {
    if (block.kind === 'text') {
      const text = block.text ?? '';
      const isHeading = block.style === 'heading' || Boolean(block.heading);
      return isHeading ? `## ${text}` : text;
    }
    if (block.kind === 'math') {
      const expr = block.source ?? block.expression ?? '';
      if (block.error) return `$$${expr}$$ *(Error: ${block.error})*`;
      if (block.result) {
        if (block.result.type === 'undef' || block.result.type === 'void') {
          return `$$${expr}$$ *(${format(block.result, digits)})*`;
        }
        return `$$${expr} = ${format(block.result, digits)}$$`;
      }
      if (Array.isArray(block.output) && block.output.length) {
        return `$$${expr}$$\n\n> Output: ${block.output.join('; ')}`;
      }
      const out = typeof block.output === 'string' ? block.output : '';
      return out ? `$$${expr} = ${out}$$` : `$$${expr}$$`;
    }
    return '';
  }).filter(Boolean).join('\n\n');
}

function formatHistoryOutput(item, digits) {
  if (item.error) return `Error: ${item.error}`;
  if (item.result) return format(item.result, digits);
  if (Array.isArray(item.output) && item.output.length) return item.output.join('; ');
  return '';
}

export function exportCalculatorMarkdown(history = [], digits = 6) {
  if (!history.length) return '';
  return history.map((item, idx) => {
    const out = formatHistoryOutput(item, digits);
    return `${idx + 1}. \`${item.source}\` → \`${out}\``;
  }).join('\n');
}

export function exportNotesLatex(notes, title = 'CAS Notes', digits = 6) {
  if (!notes?.blocks?.length) return '';
  const body = notes.blocks.map(block => {
    if (block.kind === 'text') {
      const text = block.text ?? '';
      if (!text.trim()) return '';
      const isHeading = block.style === 'heading' || Boolean(block.heading);
      return isHeading ? `\\section*{${escapeLatex(text)}}` : escapeLatex(text);
    }
    if (block.kind === 'math') {
      const rawSource = block.source ?? block.expression ?? '';
      const expr = exprToLatex(rawSource);
      if (!expr.trim()) return '';
      if (block.error) return `\\[\n  ${expr} \\quad \\text{(Error: ${escapeLatex(block.error)})}\n\\]`;
      if (block.result) {
        if (isAssignmentOrVoid(rawSource, block.result)) {
          return `\\[\n  ${expr} \\quad (${valueToLatex(block.result, digits)})\n\\]`;
        }
        return `\\[\n  ${expr} = ${valueToLatex(block.result, digits)}\n\\]`;
      }
      if (Array.isArray(block.output) && block.output.length) {
        return `\\[\n  ${expr} \\quad \\text{(Output: ${escapeLatex(block.output.join('; '))})}\n\\]`;
      }
      const out = typeof block.output === 'string' && block.output.trim() ? exprToLatex(block.output) : '';
      return out ? `\\[\n  ${expr} = ${out}\n\\]` : `\\[\n  ${expr}\n\\]`;
    }
    return '';
  }).filter(Boolean).join('\n\n');
  return body ? wrapLatexDocument(body, title) : '';
}

export function exportCalculatorLatex(history = [], digits = 6, title = 'CAS Calculator Session') {
  if (!history.length) return '';
  const items = history.map(item => {
    const src = exprToLatex(item.source ?? '');
    if (item.error) {
      return `  \\item \\(${src}\\) $\\longrightarrow$ \\text{Error: ${escapeLatex(item.error)}}`;
    }
    if (item.result) {
      return `  \\item \\(${src}\\) $\\longrightarrow$ \\(${valueToLatex(item.result, digits)}\\)`;
    }
    if (Array.isArray(item.output) && item.output.length) {
      return `  \\item \\(${src}\\) $\\longrightarrow$ \\text{${escapeLatex(item.output.join('; '))}}`;
    }
    return `  \\item \\(${src}\\)`;
  }).join('\n');
  return wrapLatexDocument(`\\begin{enumerate}\n${items}\n\\end{enumerate}`, title);
}

function resolveSvgDimensions(svg) {
  const attrW = svg.getAttribute?.('width') ?? '';
  const attrH = svg.getAttribute?.('height') ?? '';
  let w = attrW && !String(attrW).includes('%') ? Number.parseFloat(attrW) : NaN;
  let h = attrH && !String(attrH).includes('%') ? Number.parseFloat(attrH) : NaN;

  if ((!Number.isFinite(w) || w <= 0 || !Number.isFinite(h) || h <= 0) && typeof svg.getBoundingClientRect === 'function') {
    const rect = svg.getBoundingClientRect();
    if (rect.width > 0) w = rect.width;
    if (rect.height > 0) h = rect.height;
  }
  if (!Number.isFinite(w) || w <= 0) w = svg.clientWidth || NaN;
  if (!Number.isFinite(h) || h <= 0) h = svg.clientHeight || NaN;

  const vb = svg.getAttribute?.('viewBox');
  if ((!Number.isFinite(w) || w <= 0 || !Number.isFinite(h) || h <= 0) && vb) {
    const parts = vb.trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
      if (!Number.isFinite(w) || w <= 0) w = parts[2];
      if (!Number.isFinite(h) || h <= 0) h = parts[3];
    }
  }
  return {
    width: Number.isFinite(w) && w > 0 ? Math.round(w) : 800,
    height: Number.isFinite(h) && h > 0 ? Math.round(h) : 500,
  };
}

function inlineSvgStyles(origRoot, cloneRoot) {
  if (typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') return;
  const rootStyle = window.getComputedStyle(origRoot);
  const resolveCssVars = (val) => String(val ?? '').replace(/var\((--[^,)]+)(?:,\s*([^)]+))?\)/g, (_, name, fallback) => {
    const resolved = rootStyle.getPropertyValue(name)?.trim();
    return resolved || fallback?.trim() || 'currentColor';
  });

  const origNodes = [origRoot, ...origRoot.querySelectorAll('*')];
  const cloneNodes = [cloneRoot, ...cloneRoot.querySelectorAll('*')];
  const styleProps = ['stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'fill', 'fill-opacity', 'stroke-opacity', 'opacity', 'font-family', 'font-size', 'font-weight', 'text-anchor'];

  for (let i = 0; i < origNodes.length && i < cloneNodes.length; i++) {
    const orig = origNodes[i];
    const clone = cloneNodes[i];
    const tag = clone.tagName?.toLowerCase?.() ?? '';
    if (tag === 'foreignobject') {
      for (const child of clone.children ?? []) {
        if (!child.getAttribute('xmlns')) child.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
      }
      continue;
    }
    if (tag === 'math' && !clone.getAttribute('xmlns')) {
      clone.setAttribute('xmlns', 'http://www.w3.org/1998/Math/MathML');
      continue;
    }
    for (const attr of ['stroke', 'fill']) {
      const v = clone.getAttribute?.(attr);
      if (v && v.includes('var(')) clone.setAttribute(attr, resolveCssVars(v));
    }
    try {
      const cs = window.getComputedStyle(orig);
      for (const prop of styleProps) {
        const v = cs.getPropertyValue(prop);
        if (v && v !== 'none' && !clone.style[prop]) {
          if (prop === 'fill' && v === 'rgb(0, 0, 0)' && !orig.getAttribute('fill')) continue;
          clone.style.setProperty(prop, resolveCssVars(v));
        }
      }
    } catch {
      // Ignore unstyled detached nodes
    }
  }
}

export function serializeSvgElement(svg) {
  if (!svg) return '';
  const clone = svg.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  const { width, height } = resolveSvgDimensions(svg);
  const wAttr = clone.getAttribute?.('width');
  const hAttr = clone.getAttribute?.('height');
  if (!wAttr || String(wAttr).includes('%')) clone.setAttribute('width', String(width));
  if (!hAttr || String(hAttr).includes('%')) clone.setAttribute('height', String(height));
  if (!clone.getAttribute?.('viewBox')) clone.setAttribute('viewBox', `0 0 ${width} ${height}`);
  inlineSvgStyles(svg, clone);
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + clone.outerHTML;
}

export function exportSvgAsPng(svg, scale = 2, options = {}) {
  const xml = serializeSvgElement(svg);
  if (!xml) return Promise.resolve(null);
  const { transparent = false, maxDimension = 4096 } = options;
  const { width: w, height: h } = resolveSvgDimensions(svg);
  const safeScale = Math.min(4, Math.max(0.25, Number(scale) || 2));
  let targetW = Math.max(1, Math.round(w * safeScale));
  let targetH = Math.max(1, Math.round(h * safeScale));
  if (targetW > maxDimension || targetH > maxDimension) {
    const ratio = Math.min(maxDimension / targetW, maxDimension / targetH);
    targetW = Math.max(1, Math.round(targetW * ratio));
    targetH = Math.max(1, Math.round(targetH * ratio));
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    let cleaned = false;
    const cleanup = () => {
      if (!cleaned) {
        cleaned = true;
        URL.revokeObjectURL(url);
      }
    };
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          cleanup();
          reject(new Error('2D canvas context is unavailable.'));
          return;
        }
        if (!transparent) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        } else {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        cleanup();
        resolve(canvas.toDataURL('image/png'));
      } catch (err) {
        cleanup();
        reject(err);
      }
    };
    img.onerror = () => {
      cleanup();
      reject(new Error('Failed to render SVG image for PNG export.'));
    };
    img.src = url;
  });
}
