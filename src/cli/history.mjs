import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function isHistoryDisabled() {
  const v = String(process.env.STUDY_CAS_NO_HISTORY ?? '').trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'yes';
}

export function defaultHistoryPath() {
  return path.join(os.homedir(), '.study-cas-history');
}

export function loadCliHistory(filePath = defaultHistoryPath(), limit = 500) {
  if (isHistoryDisabled()) return [];
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    return lines.slice(-limit);
  } catch {
    return [];
  }
}

export function saveCliHistory(entries = [], filePath = defaultHistoryPath(), limit = 500) {
  if (isHistoryDisabled()) return false;
  try {
    const deduped = [];
    for (const entry of entries) {
      const clean = String(entry ?? '').trim();
      if (!clean) continue;
      if (deduped.at(-1) !== clean) deduped.push(clean);
    }
    const bounded = deduped.slice(-limit);
    const dir = path.dirname(filePath);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const tmp = path.join(dir, `.study-cas-history.${process.pid}.${Date.now()}.tmp`);
    fs.writeFileSync(tmp, bounded.join('\n') + (bounded.length ? '\n' : ''), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, filePath);
    try { fs.chmodSync(filePath, 0o600); } catch {}
    return true;
  } catch {
    return false;
  }
}
