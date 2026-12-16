import fs from 'node:fs';
import { CLI_VERSION, HELP_TEXT, parseCliArgs } from './args.mjs';
import { runBatchFile, runBatchText } from './batch.mjs';
import { loadDocumentIntoSession } from './documents.mjs';
import { runEvaluations } from './eval.mjs';
import { createStyler } from './format.mjs';
import { startRepl } from './repl.mjs';
import { createCliSession } from './session.mjs';

async function readStreamText(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

export async function runCli(argv = process.argv.slice(2), io = {}) {
  const stdin = io.stdin ?? process.stdin;
  const stdout = io.stdout ?? process.stdout;
  const stderr = io.stderr ?? process.stderr;

  let opts;
  try {
    opts = parseCliArgs(argv);
  } catch (err) {
    stderr.write(`Error: ${err.message}\n`);
    return 2;
  }

  if (opts.help) {
    stdout.write(HELP_TEXT);
    return 0;
  }
  if (opts.version) {
    stdout.write(`study-cas ${CLI_VERSION}\n`);
    return 0;
  }

  const styler = createStyler(opts.color && Boolean(stdout.isTTY) && !opts.json);
  const session = createCliSession(opts);

  if (opts.doc) {
    try {
      loadDocumentIntoSession(opts.doc, session);
    } catch (err) {
      stderr.write(`Error loading document "${opts.doc}": ${err.message}\n`);
      return 1;
    }
  }

  if (opts.file) {
    if (opts.file === '-') {
      const text = await readStreamText(stdin);
      return runBatchText(text, session, { stdout, stderr, styler });
    }
    try {
      return runBatchFile(opts.file, session, { stdout, stderr, styler });
    } catch (err) {
      stderr.write(`Error reading "${opts.file}": ${err.message}\n`);
      return 1;
    }
  }

  const expressions = [...opts.evals];
  for (const pos of opts.positionals) {
    if (!opts.doc && (pos.endsWith('.studycas') || pos.endsWith('.cas.json')) && fs.existsSync(pos)) {
      loadDocumentIntoSession(pos, session);
    } else if ((pos.endsWith('.cas') || pos.endsWith('.txt')) && fs.existsSync(pos)) {
      const code = runBatchFile(pos, session, { stdout, stderr, styler });
      if (code !== 0) return code;
    } else {
      expressions.push(pos);
    }
  }

  if (expressions.length > 0) {
    return runEvaluations(expressions, session, { stdout, stderr, styler });
  }

  if (opts.positionals.length > 0 && opts.positionals.every(p => p.endsWith('.cas') || (p.endsWith('.studycas') || p.endsWith('.cas.json')))) {
    if (opts.positionals.some(p => p.endsWith('.cas'))) return 0;
  }

  if (!stdin.isTTY && !opts.doc) {
    const text = await readStreamText(stdin);
    if (text.trim()) return runBatchText(text, session, { stdout, stderr, styler });
    return 0;
  }

  return startRepl(session, {
    input: stdin,
    output: stdout,
    stderr,
    styler,
    quiet: opts.quiet,
    historyPath: io.historyPath,
  });
}
