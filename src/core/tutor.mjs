export const tutorStorageKey = 'study-cas:tutor-config:v1';

export function defaultTutorConfig() {
  return { endpoint: '', apiKey: '', model: 'gpt-4o-mini' };
}

export function loadTutorConfig(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem?.(tutorStorageKey);
    if (!raw) return defaultTutorConfig();
    const parsed = JSON.parse(raw);
    return {
      endpoint: typeof parsed?.endpoint === 'string' ? parsed.endpoint.trim() : '',
      apiKey: typeof parsed?.apiKey === 'string' ? parsed.apiKey.trim() : '',
      model: typeof parsed?.model === 'string' && parsed.model.trim() ? parsed.model.trim() : 'gpt-4o-mini',
    };
  } catch {
    return defaultTutorConfig();
  }
}

export function saveTutorConfig(config, storage = globalThis.localStorage) {
  const clean = {
    endpoint: String(config?.endpoint ?? '').trim(),
    apiKey: String(config?.apiKey ?? '').trim(),
    model: String(config?.model ?? '').trim() || 'gpt-4o-mini',
  };
  storage?.setItem?.(tutorStorageKey, JSON.stringify(clean));
  return clean;
}

export function clearTutorConfig(storage = globalThis.localStorage) {
  storage?.removeItem?.(tutorStorageKey);
  return defaultTutorConfig();
}

export function isTutorConfigured(config) {
  return Boolean(config?.endpoint?.trim() && config?.apiKey?.trim());
}

export function normalizeChatEndpoint(endpoint) {
  const trimmed = String(endpoint ?? '').trim().replace(/\/+$/, '');
  if (!trimmed) throw new Error('Enter an OpenAI-compatible API endpoint URL.');
  if (/\/chat\/completions$/i.test(trimmed)) return trimmed;
  if (/\/v\d+$/i.test(trimmed)) return trimmed + '/chat/completions';
  return trimmed + '/v1/chat/completions';
}

export function buildTutorSystemPrompt(context = {}) {
  const app = context.appName || 'Calculator';
  const angle = context.angle || 'radian';
  const mode = context.mode || 'auto';
  return [
    'You are a concise, practical TI-Nspire CX II CAS tutor embedded inside the Study CAS workbench.',
    `Current page: ${app}. Settings: angle=${angle}, calculation mode=${mode}.`,
    'Teach the user how to solve their problem step-by-step using this CAS workbench:',
    '- Calculator: solve(eq, x), cSolve(eq, x), factor(expr), expand(expr), derivative(expr, x), integral(expr, x), deSolve(ode, x, y), := or -> to store variables/functions.',
    '- Graphs (Insert 2): f1(x), Relation (x^2+y^2=25), Equation Templates (Line/Parabola/Circle/Ellipse/Hyperbola), Parametric, Polar, Sequence, Diff Eq, and Analyze Conics.',
    '- Geometry (Insert 3): points, segments, lines, circles, triangles, length/angle measurement.',
    '- Lists & Spreadsheet (Insert 4): named columns (xs, ys), formulas (=a[]*2), Generate Sequence, Data Capture, Function Table, Stat Calculations.',
    '- Data & Statistics (Insert 5): Dot/Box/Histogram/Normal/Scatter plots, Movable Line, Residual Squares, Plot Function.',
    '- Notes (Insert 6): text blocks, headings, live CAS Math Boxes.',
    '- Widget (Insert 8): interactive STEM explorers & saved custom widgets.',
    '- Program Editor (Insert 9): TI-Basic Prgm/Func with Local, For, If/Else, Disp, Return.',
    '- Python (Insert A): math, random, cmath, ti_plotlib, ti_draw, ti_system.',
    'Keep answers crisp and focused. Wrap runnable CAS expressions in backticks like `solve(x^2-4=0,x)` so the user can insert them.',
  ].join('\n');
}

export async function requestTutorReply(config, messages, context = {}, fetchImpl = globalThis.fetch) {
  if (!isTutorConfigured(config)) throw new Error('Configure an API endpoint and key first.');
  if (typeof fetchImpl !== 'function') throw new Error('Fetch API is unavailable in this environment.');
  const url = normalizeChatEndpoint(config.endpoint);
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + config.apiKey.trim(),
    },
    body: JSON.stringify({
      model: config.model || 'gpt-4o-mini',
      temperature: 0.3,
      messages: [
        { role: 'system', content: buildTutorSystemPrompt(context) },
        ...messages.map(({ role, content }) => ({ role, content })),
      ],
    }),
  });
  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`API ${response.status}: ${errText.slice(0, 160) || response.statusText || 'Request failed'}`);
  }
  const data = await response.json();
  const reply = data?.choices?.[0]?.message?.content;
  if (typeof reply !== 'string' || !reply.trim()) throw new Error('Empty response from API.');
  return reply.trim();
}
