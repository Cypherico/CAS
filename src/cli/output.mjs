import { formatPrettyValue } from './pretty.mjs';
import { format } from '../core/values.mjs';
import { createStyler } from './format.mjs';

import { exprToLatex, valueToLatex } from '../core/export-views.mjs';

export function formatValueAsLatex(valueOrText, digits = 6) {
  if (valueOrText && typeof valueOrText === 'object' && 'type' in valueOrText) {
    return valueToLatex(valueOrText, digits);
  }
  return exprToLatex(String(valueOrText ?? ''));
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

  const rendered = session.latex ? formatValueAsLatex(entry.result, session.digits) : (session.pretty ? formatPrettyValue(entry.result, session.digits) : text);
  lines.push(styler.green(rendered));

  if (entry.notice) {
    lines.push(styler.yellow(`Note: ${entry.notice}`));
  }
  if (session.time) {
    lines.push(styler.gray(`(${entry.elapsedMs.toFixed(2)} ms)`));
  }
  return lines.join('\n');
}
