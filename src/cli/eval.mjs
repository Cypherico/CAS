import { evaluateInSession } from './session.mjs';
import { renderEntry } from './output.mjs';
import { createStyler, formatError } from './format.mjs';

export function runEvaluations(expressions, session, io = {}) {
  const stdout = io.stdout ?? process.stdout;
  const stderr = io.stderr ?? process.stderr;
  const styler = io.styler ?? createStyler(false);
  let exitCode = 0;

  for (const expr of expressions) {
    const trimmed = String(expr ?? '').trim();
    if (!trimmed) continue;
    try {
      const entry = evaluateInSession(session, trimmed);
      if (entry) {
        const rendered = renderEntry(entry, session, styler);
        if (rendered) stdout.write(rendered + '\n');
      }
    } catch (err) {
      exitCode = 1;
      if (session.json) {
        stdout.write(JSON.stringify({ source: trimmed, error: err?.message ?? String(err) }) + '\n');
      } else {
        stderr.write(formatError(err, trimmed, styler) + '\n');
      }
    }
  }
  return exitCode;
}
