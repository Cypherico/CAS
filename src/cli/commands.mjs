import { benchmarkExpression } from './bench.mjs';
import { renderAsciiPlot, renderValueTable } from './plot.mjs';
import fs from 'node:fs';
import { exportSessionText, loadDocumentIntoSession, saveSessionDocument } from './documents.mjs';
import { catalog, commands as engineCommands } from '../core/engine.mjs';
import { format } from '../core/values.mjs';
import { createStyler } from './format.mjs';
import { resetSession } from './session.mjs';

export const DOT_COMMANDS = [
  '.help', '.exit', '.quit', '.clear', '.reset',
  '.vars', '.delvar', '.history', '.commands', '.info', '.save', '.load', '.export', '.plot', '.table', '.bench',
  '.mode', '.angle', '.digits', '.complex',
  '.steps', '.latex', '.pretty', '.json', '.time',
];

const DOT_HELP = `REPL Commands:
  .help                   Show this command list
  .exit, .quit            Exit the CLI
  .clear                  Clear the terminal screen
  .reset                  Clear all variables, ans, and history
  .vars                   List defined variables
  .delvar <name>          Delete a variable
  .history [n]            Show recent calculation history
  .commands [filter]      List CAS commands (optionally filtered)
  .info <command>         Show arity/signature info for a CAS command
  .save <file>            Save session to a .studycas document
  .load <file>            Load a .studycas document into session
  .export <md|tex> [file] Export session as Markdown or LaTeX
  .plot <expr> [min max]  Plot f(x) as ASCII art
  .table <expr> [a s n]   Print value table for f(x)
  .bench <expr> [runs]    Benchmark expression evaluation time
  .mode [exact|approx]    Get or set calculation mode
  .angle [rad|deg|grad]   Get or set angle unit
  .digits [1..15]         Get or set display precision
  .complex [real|rect|polar] Get or set complex format
  .steps [on|off]         Toggle step-by-step derivations
  .latex [on|off]         Toggle LaTeX output
  .pretty [on|off]        Toggle Unicode pretty-printing
  .json [on|off]          Toggle JSON output
  .time [on|off]          Toggle timing output`;

function parseToggle(arg, current) {
  if (!arg) return !current;
  if (arg === 'on' || arg === 'true' || arg === '1') return true;
  if (arg === 'off' || arg === 'false' || arg === '0') return false;
  throw new RangeError(`Expected on or off, got ${arg}`);
}

export function isDotCommand(line) {
  return /^\.[a-zA-Z]/.test(String(line ?? '').trim());
}

export function runDotCommand(line, session, io = {}) {
  const stdout = io.stdout ?? process.stdout;
  const styler = io.styler ?? createStyler(false);
  const trimmed = String(line ?? '').trim();
  const [cmdRaw, ...rest] = trimmed.split(/\s+/);
  const cmd = cmdRaw.toLowerCase();
  const arg = rest[0]?.toLowerCase();

  if (cmd === '.exit' || cmd === '.quit') return { exit: true };
  if (cmd === '.help') { stdout.write(DOT_HELP + '\n'); return { exit: false }; }
  if (cmd === '.clear') { stdout.write('\x1b[2J\x1b[H'); return { exit: false }; }
  if (cmd === '.reset') {
    resetSession(session);
    stdout.write(styler.dim('Session reset.') + '\n');
    return { exit: false };
  }
  if (cmd === '.vars') {
    const entries = Object.entries(session.variables);
    if (!entries.length) { stdout.write(styler.dim('No variables defined.') + '\n'); return { exit: false }; }
    for (const [k, v] of entries) {
      stdout.write(`${styler.cyan(k)} = ${format(v, session.digits)}\n`);
    }
    return { exit: false };
  }
  if (cmd === '.delvar') {
    if (!rest[0]) throw new RangeError('Usage: .delvar <name>');
    const key = rest[0];
    if (!Object.hasOwn(session.variables, key)) {
      stdout.write(styler.dim(`Variable "${key}" is not defined.`) + '\n');
    } else {
      delete session.variables[key];
      stdout.write(styler.dim(`Deleted "${key}".`) + '\n');
    }
    return { exit: false };
  }
  if (cmd === '.history') {
    const limit = rest[0] ? Math.max(1, Number(rest[0]) || 20) : 20;
    const slice = session.history.slice(-limit);
    if (!slice.length) { stdout.write(styler.dim('History is empty.') + '\n'); return { exit: false }; }
    const start = session.history.length - slice.length + 1;
    slice.forEach((item, idx) => {
      stdout.write(`${styler.dim(`${start + idx}:`)} ${item.source} = ${format(item.result, session.digits)}\n`);
    });
    return { exit: false };
  }
  if (cmd === '.commands') {
    const q = rest[0]?.toLowerCase() ?? '';
    const matches = q ? catalog.filter(name => name.toLowerCase().includes(q)) : catalog;
    if (!matches.length) {
      stdout.write(styler.dim(`No CAS commands matching "${rest[0]}".`) + '\n');
    } else {
      stdout.write(matches.join('  ') + '\n');
      stdout.write(styler.dim(`(${matches.length} command${matches.length === 1 ? '' : 's'})`) + '\n');
    }
    return { exit: false };
  }
  if (cmd === '.info') {
    if (!rest[0]) throw new RangeError('Usage: .info <command>');
    const key = Object.keys(engineCommands).find(k => k.toLowerCase() === rest[0].toLowerCase()) ?? rest[0].toLowerCase();
    if (!Object.hasOwn(engineCommands, key)) {
      stdout.write(styler.dim(`No command info for "${rest[0]}".`) + '\n');
    } else {
      const arities = engineCommands[key];
      const arityText = Array.isArray(arities) ? arities.join(', ') + ' arg(s)' : 'variadic';
      stdout.write(`${styler.cyan(key)}: ${arityText}\n`);
    }
    return { exit: false };
  }
  if (cmd === '.save') {
    const filePath = rest.join(' ').trim();
    if (!filePath) throw new RangeError('Usage: .save <file>');
    saveSessionDocument(filePath, session);
    stdout.write(styler.dim(`Saved session to ${filePath}.`) + '\n');
    return { exit: false };
  }
  if (cmd === '.load') {
    const filePath = rest.join(' ').trim();
    if (!filePath) throw new RangeError('Usage: .load <file>');
    loadDocumentIntoSession(filePath, session);
    stdout.write(styler.dim(`Loaded ${filePath} (${session.history.length} history entries).`) + '\n');
    return { exit: false };
  }
  if (cmd === '.export') {
    const kind = (rest[0] ?? 'md').toLowerCase();
    if (!['md', 'tex', 'latex'].includes(kind)) throw new RangeError('Usage: .export <md|tex> [file]');
    const content = exportSessionText(session, kind);
    const outFile = rest.slice(1).join(' ').trim();
    if (outFile) {
      fs.writeFileSync(outFile, content, 'utf8');
      stdout.write(styler.dim(`Exported ${kind} to ${outFile}.`) + '\n');
    } else {
      stdout.write((content || styler.dim('(Nothing to export)')) + '\n');
    }
    return { exit: false };
  }
  if (cmd === '.plot') {
    if (!rest.length) throw new RangeError('Usage: .plot <expr> [xmin xmax]');
    let xmin = -10, xmax = 10, exprTokens = rest;
    if (rest.length >= 3 && Number.isFinite(Number(rest.at(-2))) && Number.isFinite(Number(rest.at(-1)))) {
      xmin = Number(rest.at(-2));
      xmax = Number(rest.at(-1));
      exprTokens = rest.slice(0, -2);
    }
    const expr = exprTokens.join(' ').trim();
    if (!expr) throw new RangeError('Usage: .plot <expr> [xmin xmax]');
    if (!(xmin < xmax)) throw new RangeError('Plot range requires xmin < xmax.');
    stdout.write(renderAsciiPlot(expr, session, { xmin, xmax }) + '\n');
    return { exit: false };
  }
  if (cmd === '.table') {
    if (!rest.length) throw new RangeError('Usage: .table <expr> [start step count]');
    let start = -5, step = 1, count = 11, exprTokens = rest;
    if (rest.length >= 4 && rest.slice(-3).every(v => Number.isFinite(Number(v)))) {
      start = Number(rest.at(-3));
      step = Number(rest.at(-2));
      count = Number(rest.at(-1));
      exprTokens = rest.slice(0, -3);
    }
    const expr = exprTokens.join(' ').trim();
    if (!expr) throw new RangeError('Usage: .table <expr> [start step count]');
    if (step === 0) throw new RangeError('Table step must be nonzero.');
    if (!Number.isInteger(count) || count < 1 || count > 500) throw new RangeError('Table count must be an integer between 1 and 500.');
    stdout.write(renderValueTable(expr, session, { start, step, count }) + '\n');
    return { exit: false };
  }
  if (cmd === '.bench') {
    if (!rest.length) throw new RangeError('Usage: .bench <expr> [runs]');
    let runs = 25, exprTokens = rest;
    if (rest.length >= 2 && /^\d+$/.test(rest.at(-1))) {
      runs = Number(rest.at(-1));
      exprTokens = rest.slice(0, -1);
    }
    const expr = exprTokens.join(' ').trim();
    if (!expr) throw new RangeError('Usage: .bench <expr> [runs]');
    if (!Number.isInteger(runs) || runs < 1 || runs > 1000) throw new RangeError('Benchmark runs must be an integer between 1 and 1000.');
    const stats = benchmarkExpression(expr, session, runs);
    stdout.write(`${stats.runs} runs: avg ${stats.avgMs.toFixed(2)} ms (min ${stats.minMs.toFixed(2)} ms, max ${stats.maxMs.toFixed(2)} ms)\n`);
    return { exit: false };
  }
  if (cmd === '.mode') {
    if (!arg) { stdout.write(`mode: ${session.exact ? 'exact' : 'approx'}\n`); return { exit: false }; }
    if (arg !== 'exact' && arg !== 'approx') throw new RangeError('Usage: .mode [exact|approx]');
    session.exact = arg === 'exact';
    stdout.write(styler.dim(`Mode set to ${arg}.`) + '\n');
    return { exit: false };
  }
  if (cmd === '.angle') {
    if (!arg) { stdout.write(`angle: ${session.angle}\n`); return { exit: false }; }
    if (!['rad', 'deg', 'grad'].includes(arg)) throw new RangeError('Usage: .angle [rad|deg|grad]');
    session.angle = arg;
    stdout.write(styler.dim(`Angle unit set to ${arg}.`) + '\n');
    return { exit: false };
  }
  if (cmd === '.digits') {
    if (!arg) { stdout.write(`digits: ${session.digits}\n`); return { exit: false }; }
    const n = Number(arg);
    if (!Number.isInteger(n) || n < 1 || n > 15) throw new RangeError('Usage: .digits [1..15]');
    session.digits = n;
    stdout.write(styler.dim(`Digits set to ${n}.`) + '\n');
    return { exit: false };
  }
  if (cmd === '.complex') {
    if (!arg) { stdout.write(`complex: ${session.complex}\n`); return { exit: false }; }
    const normalized = arg === 'rect' ? 'rectangular' : arg;
    if (!['real', 'rectangular', 'polar'].includes(normalized)) throw new RangeError('Usage: .complex [real|rectangular|polar]');
    session.complex = normalized;
    stdout.write(styler.dim(`Complex format set to ${normalized}.`) + '\n');
    return { exit: false };
  }
  if (cmd === '.steps') { session.steps = parseToggle(arg, session.steps); stdout.write(styler.dim(`Steps ${session.steps ? 'on' : 'off'}.`) + '\n'); return { exit: false }; }
  if (cmd === '.latex') { session.latex = parseToggle(arg, session.latex); stdout.write(styler.dim(`LaTeX ${session.latex ? 'on' : 'off'}.`) + '\n'); return { exit: false }; }
  if (cmd === '.pretty') { session.pretty = parseToggle(arg, session.pretty); stdout.write(styler.dim(`Pretty ${session.pretty ? 'on' : 'off'}.`) + '\n'); return { exit: false }; }
  if (cmd === '.json') { session.json = parseToggle(arg, session.json); stdout.write(styler.dim(`JSON ${session.json ? 'on' : 'off'}.`) + '\n'); return { exit: false }; }
  if (cmd === '.time') { session.time = parseToggle(arg, session.time); stdout.write(styler.dim(`Timing ${session.time ? 'on' : 'off'}.`) + '\n'); return { exit: false }; }

  throw new RangeError(`Unknown command: ${cmd}. Type .help for a list of commands.`);
}
