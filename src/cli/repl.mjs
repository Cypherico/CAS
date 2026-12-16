import readline from 'node:readline';
import { CLI_VERSION } from './args.mjs';
import { isDotCommand, runDotCommand } from './commands.mjs';
import { createCompleter } from './completer.mjs';
import { createStyler, formatBanner, formatError, formatPrompt } from './format.mjs';
import { defaultHistoryPath, loadCliHistory, saveCliHistory } from './history.mjs';
import { needsContinuation } from './multiline.mjs';
import { renderEntry } from './output.mjs';
import { evaluateInSession } from './session.mjs';

export function startRepl(session, options = {}) {
  const input = options.input ?? process.stdin;
  const output = options.output ?? process.stdout;
  const stderr = options.stderr ?? process.stderr;
  const styler = options.styler ?? createStyler(Boolean(output.isTTY));
  const quiet = Boolean(options.quiet);
  const historyPath = options.historyPath ?? defaultHistoryPath();
  const history = loadCliHistory(historyPath);

  if (!quiet && !session.json) {
    output.write(formatBanner(CLI_VERSION, session, styler) + '\n');
  }

  const rl = readline.createInterface({
    input,
    output,
    terminal: Boolean(input.isTTY && output.isTTY),
    completer: createCompleter(session),
    history: [...history].reverse(),
    historySize: 500,
    prompt: formatPrompt(session, styler, false),
  });

  let buffer = '';

  const showPrompt = () => {
    rl.setPrompt(formatPrompt(session, styler, Boolean(buffer)));
    rl.prompt();
  };

  return new Promise(resolve => {
    let closed = false;
    const finish = () => {
      if (closed) return;
      closed = true;
      saveCliHistory(history, historyPath);
      resolve(0);
    };

    rl.on('SIGINT', () => {
      if (buffer) {
        buffer = '';
        output.write('\n');
        showPrompt();
      } else {
        output.write('\n');
        rl.close();
      }
    });

    rl.on('line', line => {
      const stripped = line.trim();
      if (!buffer && !stripped) {
        showPrompt();
        return;
      }

      buffer = buffer ? `${buffer}\n${line}` : line;
      if (!isDotCommand(buffer) && needsContinuation(buffer)) {
        showPrompt();
        return;
      }

      const source = buffer.replace(/\\\r?\n/g, ' ').replace(/\r?\n+/g, ' ').trim();
      buffer = '';
      if (source) history.push(source);

      try {
        if (isDotCommand(source)) {
          const res = runDotCommand(source, session, { stdout: output, stderr, styler });
          if (res?.exit) {
            rl.close();
            return;
          }
        } else {
          const entry = evaluateInSession(session, source);
          if (entry) {
            const rendered = renderEntry(entry, session, styler);
            if (rendered) output.write(rendered + '\n');
          }
        }
      } catch (err) {
        if (session.json) {
          output.write(JSON.stringify({ source, error: err?.message ?? String(err) }) + '\n');
        } else {
          stderr.write(formatError(err, source, styler) + '\n');
        }
      }
      showPrompt();
    });

    rl.on('close', finish);
    showPrompt();
  });
}
