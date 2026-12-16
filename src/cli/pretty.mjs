import { format } from '../core/values.mjs';

function formatMatrixBox(rows, digits) {
  const formatted = rows.map(row => row.map(cell => format(cell, digits)));
  const colCount = Math.max(0, ...formatted.map(r => r.length));
  const widths = Array.from({ length: colCount }, (_, c) =>
    Math.max(1, ...formatted.map(r => (r[c] ?? '').length)));
  if (formatted.length === 1) {
    const inner = formatted[0].map((v, c) => v.padStart(widths[c])).join('  ');
    return `[ ${inner} ]`;
  }
  return formatted.map((row, rIdx) => {
    const inner = row.map((v, c) => v.padStart(widths[c])).join('  ');
    if (rIdx === 0) return `┌ ${inner} ┐`;
    if (rIdx === formatted.length - 1) return `└ ${inner} ┘`;
    return `│ ${inner} │`;
  }).join('\n');
}

export function formatPrettyValue(value, digits = 6) {
  if (!value) return '';
  if (value.type === 'matrix' && Array.isArray(value.rows) && value.rows.length) {
    return formatMatrixBox(value.rows, digits);
  }
  return format(value, digits)
    .replace(/\bpi\b/g, 'π')
    .replace(/\binfinity\b/g, '∞')
    .replace(/\bsqrt\(/g, '√(')
    .replace(/\*/g, '·');
}
