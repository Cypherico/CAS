import { catalog } from '../core/engine.mjs';
import { DOT_COMMANDS } from './commands.mjs';

const CONSTANTS = ['pi', 'e', 'i', 'infinity', 'ans', 'true', 'false'];

export function createCompleter(session) {
  return function complete(line) {
    const text = String(line ?? '');
    const trimmed = text.trimStart();
    if (trimmed.startsWith('.')) {
      const hits = DOT_COMMANDS.filter(cmd => cmd.startsWith(trimmed));
      return [hits.length ? hits : DOT_COMMANDS, trimmed];
    }

    const match = text.match(/([A-Za-z_][A-Za-z0-9_]*)$/);
    const token = match ? match[1] : '';
    if (!token) return [[], text];

    const lower = token.toLowerCase();
    const vars = Object.keys(session?.variables ?? {});
    const pool = [...new Set([...vars, ...CONSTANTS, ...catalog])];
    const hits = pool.filter(item => item.toLowerCase().startsWith(lower));
    return [hits, token];
  };
}
