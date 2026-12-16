export function needsContinuation(source) {
  const text = String(source ?? '');
  if (!text.trim()) return false;
  if (text.trimEnd().endsWith('\\')) return true;

  let paren = 0;
  let bracket = 0;
  let brace = 0;
  let inQuote = null;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuote) {
      if (ch === '\\') { i++; continue; }
      if (ch === inQuote) inQuote = null;
      continue;
    }
    if (ch === '"' || ch === "'") { inQuote = ch; continue; }
    if (ch === '(') paren++;
    else if (ch === ')') paren--;
    else if (ch === '[') bracket++;
    else if (ch === ']') bracket--;
    else if (ch === '{') brace++;
    else if (ch === '}') brace--;
  }

  if (inQuote || paren > 0 || bracket > 0 || brace > 0) return true;
  const trimmed = text.trimEnd();
  return /(:=|->|[+\-*/^,])$/.test(trimmed);
}
