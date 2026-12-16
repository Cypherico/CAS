import { formatPrettyValue } from './pretty.mjs';
import { format } from '../core/values.mjs';
import { createStyler } from './format.mjs';

export function formatValueAsLatex(text) {
  return String(text ?? '')
    .replace(/\bpi\b/g, '\\pi ')
    .replace(/\binfinity\b/g, '\\infty ')
    .replace(/∞/g, '\\infty ')
    .replace(/π/g, '\\pi ')
    .replace(/\bsqrt\(([^()]+)\)/g, '\\sqrt{$1}')
    .replace(/√\(([^()]+)\)/g, '\\sqrt{$1}')
    .replace(/>=/g, '\\ge ')
    .replace(/<=/g, '\\le ')
    .replace(/!=/g, '\\neq ')
    .replace(/\*/g, ' \\cdot ');
}

export function renderEntry(entry, session, styler = createStyler(false)) {
  if (!entry) return '';
  const text = format(entry.result, session.digits);

  if (session.json) {
    return JSON.stringify({
      source: entry.source,
      output: text,
      result: entry.result,
      notice: entry.notice || undefined,
      steps: entry.steps?.length ? entry.steps : undefined,
      elapsedMs: session.time ? Number(entry.elapsedMs.toFixed(3)) : undefined,
    });
  }

  const lines = [];
  if (session.steps && entry.steps?.length) {
    lines.push(styler.dim('Steps:'));
    for (const step of entry.steps) {
      if (typeof step === 'string') {
        lines.push(`  ${styler.cyan('•')} ${step}`);
      } else {
        const label = step.label ?? step.rule ?? 'Step';
        const detail = step.detail ?? step.expression ?? '';
        lines.push(`  ${styler.cyan('•')} ${styler.bold(label)}${detail ? `: ${detail}` : ''}`);
      }
    }
  }

  const rendered = session.latex ? formatValueAsLatex(text) : (session.pretty ? formatPrettyValue(entry.result, session.digits) : text);
  lines.push(styler.green(rendered));

  if (entry.notice) {
    lines.push(styler.yellow(`Note: ${entry.notice}`));
  }
  if (session.time) {
    lines.push(styler.gray(`(${entry.elapsedMs.toFixed(2)} ms)`));
  }
  return lines.join('\n');
}
