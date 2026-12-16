export function createStyler(enabled = true) {
  const wrap = (code, text) => (enabled ? `\x1b[${code}m${text}\x1b[0m` : String(text));
  return {
    enabled,
    bold: t => wrap('1', t),
    dim: t => wrap('2', t),
    red: t => wrap('31', t),
    green: t => wrap('32', t),
    yellow: t => wrap('33', t),
    blue: t => wrap('34', t),
    cyan: t => wrap('36', t),
    gray: t => wrap('90', t),
  };
}

export function formatBanner(version, session, styler) {
  const mode = session.exact ? 'EXACT' : 'APPROX';
  const meta = `${mode} · ${session.angle.toUpperCase()} · ${session.digits} digits · ${session.complex}`;
  return [
    `${styler.bold(styler.cyan(`Study CAS v${version}`))} ${styler.dim(`[${meta}]`)}`,
    styler.dim('Type an expression, .help for commands, or .exit to quit.'),
  ].join('\n');
}

export function formatPrompt(session, styler, continuation = false) {
  if (continuation) return styler.dim('... ');
  const tag = session.exact ? 'cas' : 'approx';
  return `${styler.cyan(tag)}${styler.dim('>')} `;
}

export function formatError(err, source = '', styler = createStyler(false)) {
  const msg = err?.message ?? String(err);
  const lines = [`${styler.red('Error:')} ${msg}`];
  const at = typeof err?.at === 'number' && err.at >= 0 ? err.at : -1;
  if (source && at >= 0 && !source.includes('\n')) {
    lines.push(`  ${source}`);
    lines.push(`  ${' '.repeat(Math.min(at, source.length))}${styler.red('^')}`);
  }
  return lines.join('\n');
}
