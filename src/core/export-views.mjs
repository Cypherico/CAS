import { format } from './values.mjs';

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

export function exportCalculatorMarkdown(history = [], digits = 6) {
  if (!history.length) return '';
  return history.map((item, idx) => {
    const out = item.result ? format(item.result, digits) : '';
    return `${idx + 1}. \`${item.source}\` → \`${out}\``;
  }).join('\n');
}

export function serializeSvgElement(svg) {
  if (!svg) return '';
  const clone = svg.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  if (!clone.getAttribute('width') && svg.clientWidth) clone.setAttribute('width', String(svg.clientWidth));
  if (!clone.getAttribute('height') && svg.clientHeight) clone.setAttribute('height', String(svg.clientHeight));
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + clone.outerHTML;
}
