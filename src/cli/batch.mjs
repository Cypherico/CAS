import fs from 'node:fs';
import { isDotCommand, runDotCommand } from './commands.mjs';
import { needsContinuation } from './multiline.mjs';
import { evaluateInSession } from './session.mjs';
import { renderEntry } from './output.mjs';
import { createStyler, formatError } from './format.mjs';

export function runBatchText(text, session, io = {}) {
  const stdout = io.stdout ?? process.stdout;
  const stderr = io.stderr ?? process.stderr;
  const styler = io.styler ?? createStyler(false);
  const lines = String(text ?? '').split(/\r?\n/);
  let buffer = '';
  let exitCode = 0;

  const flush = chunk => {
    const trimmed = chunk.replace(/\\\r?\n/g, ' ').replace(/\r?\n+/g, ' ').trim();
    if (!trimmed) return false;
    try {
      if (isDotCommand(trimmed)) {
        const res = runDotCommand(trimmed, session, { stdout, stderr, styler });
        return Boolean(res?.exit);
      }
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
    return false;
  };

  for (const rawLine of lines) {
    const stripped = rawLine.trim();
    if (!buffer && (!stripped || stripped.startsWith('#') || stripped.startsWith('//'))) continue;
    buffer = buffer ? `${buffer}\n${rawLine}` : rawLine;
    if (isDotCommand(buffer) || !needsContinuation(buffer)) {
      const shouldExit = flush(buffer);
      buffer = '';
      if (shouldExit) break;
    }
  }
  if (buffer.trim()) flush(buffer);
  return exitCode;
}

export function runBatchFile(filePath, session, io = {}) {
  const text = fs.readFileSync(filePath, 'utf8');
  return runBatchText(text, session, io);
}
