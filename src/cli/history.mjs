import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function defaultHistoryPath() {
  return path.join(os.homedir(), '.study-cas-history');
}

export function loadCliHistory(filePath = defaultHistoryPath(), limit = 500) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    return lines.slice(-limit);
  } catch {
    return [];
  }
}

export function saveCliHistory(entries = [], filePath = defaultHistoryPath(), limit = 500) {
  try {
    const deduped = [];
    for (const entry of entries) {
      const clean = String(entry ?? '').trim();
      if (!clean) continue;
      if (deduped.at(-1) !== clean) deduped.push(clean);
    }
    const bounded = deduped.slice(-limit);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, bounded.join('\n') + (bounded.length ? '\n' : ''), 'utf8');
    return true;
  } catch {
    return false;
  }
}
