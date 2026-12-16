import { format } from './values.mjs';

function escapeLatex(text) {
  return String(text ?? '')
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([&%$#_{}])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}');
}

function exprToLatex(expr) {
  return String(expr ?? '')
    .replace(/\bpi\b/g, '\\pi ')
    .replace(/\binfinity\b/g, '\\infty ')
    .replace(/\bsqrt\(([^()]+)\)/g, '\\sqrt{$1}')
    .replace(/\b(sin|cos|tan|csc|sec|cot|arcsin|arccos|arctan|sinh|cosh|tanh|ln|log|exp)\b/g, '\\$1')
    .replace(/\*/g, ' \\cdot ')
    .replace(/>=/g, '\\ge ')
    .replace(/<=/g, '\\le ')
    .replace(/!=/g, '\\neq ')
    .replace(/≠/g, '\\neq ')
    .replace(/≥/g, '\\ge ')
    .replace(/≤/g, '\\le ')
    .replace(/∞/g, '\\infty ')
    .replace(/π/g, '\\pi ');
}

function wrapLatexDocument(body, title = 'CAS Export') {
  return [
    '\\documentclass[11pt]{article}',
    '\\usepackage[utf8]{inputenc}',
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

export function exportNotesMarkdown(notes) {
  if (!notes?.blocks?.length) return '';
  return notes.blocks.map(block => {
    if (block.kind === 'text') {
      const text = block.text ?? '';
      return block.heading ? `## ${text}` : text;
    }
    if (block.kind === 'math') {
      const expr = block.expression ?? '';
      const out = block.error ? `Error: ${block.error}` : (block.output ?? '');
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

export function exportNotesLatex(notes, title = 'CAS Notes') {
  if (!notes?.blocks?.length) return '';
  const body = notes.blocks.map(block => {
    if (block.kind === 'text') {
      const text = block.text ?? '';
      if (!text.trim()) return '';
      return block.heading ? `\\section*{${escapeLatex(text)}}` : escapeLatex(text);
    }
    if (block.kind === 'math') {
      const expr = exprToLatex(block.expression ?? '');
      if (!expr.trim()) return '';
      if (block.error) return `\\[\n  ${expr} \\quad \\text{(Error: ${escapeLatex(block.error)})}\n\\]`;
      const out = block.output ? exprToLatex(block.output) : '';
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
    const out = exprToLatex(formatHistoryOutput(item, digits));
    return `  \\item \\(${src}\\) $\\longrightarrow$ \\(${out}\\)`;
  }).join('\n');
  return wrapLatexDocument(`\\begin{enumerate}\n${items}\n\\end{enumerate}`, title);
}

export function serializeSvgElement(svg) {
  if (!svg) return '';
  const clone = svg.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  if (!clone.getAttribute('width') && svg.clientWidth) clone.setAttribute('width', String(svg.clientWidth));
  if (!clone.getAttribute('height') && svg.clientHeight) clone.setAttribute('height', String(svg.clientHeight));
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + clone.outerHTML;
}

export function exportSvgAsPng(svg, scale = 2) {
  const xml = serializeSvgElement(svg);
  if (!xml) return Promise.resolve(null);
  const w = Number(svg.getAttribute('width')) || svg.clientWidth || 800;
  const h = Number(svg.getAttribute('height')) || svg.clientHeight || 500;
  return new Promise((resolve, reject) => {
    const img = new Image();
    const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/png'));
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = err => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}
