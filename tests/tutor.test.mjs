import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTutorSystemPrompt,
  clearTutorConfig,
  isTutorConfigured,
  loadTutorConfig,
  normalizeChatEndpoint,
  requestTutorReply,
  saveTutorConfig,
} from '../src/core/tutor.mjs';

function memoryStorage() {
  const store = new Map();
  return {
    getItem: k => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k),
  };
}

test('normalizeChatEndpoint handles base URL, /v1, and full /chat/completions URL', () => {
  assert.equal(normalizeChatEndpoint('https://api.openai.com'), 'https://api.openai.com/v1/chat/completions');
  assert.equal(normalizeChatEndpoint('https://api.openai.com/v1/'), 'https://api.openai.com/v1/chat/completions');
  assert.equal(normalizeChatEndpoint('http://localhost:11434/v1/chat/completions'), 'http://localhost:11434/v1/chat/completions');
});

test('tutor config saves, loads, and clears cleanly in localStorage', () => {
  const storage = memoryStorage();
  assert.equal(isTutorConfigured(loadTutorConfig(storage)), false);
  const saved = saveTutorConfig({ endpoint: 'https://api.openai.com/v1', apiKey: 'sk-test', model: 'gpt-4o-mini' }, storage);
  assert.equal(isTutorConfigured(saved), true);
  assert.deepEqual(loadTutorConfig(storage), saved);
  const wiped = clearTutorConfig(storage);
  assert.equal(isTutorConfigured(wiped), false);
});

test('requestTutorReply sends OpenAI-compatible payload with CAS context and parses reply', async () => {
  let captured;
  const mockFetch = async (url, init) => {
    captured = { url, init };
    return {
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'Try `solve(x^2-4=0,x)` in Calculator.' } }] }),
    };
  };
  const reply = await requestTutorReply(
    { endpoint: 'https://api.openai.com/v1', apiKey: 'sk-abc', model: 'gpt-4o-mini' },
    [{ role: 'user', content: 'How do I solve x^2 - 4 = 0?' }],
    { appName: 'Calculator', angle: 'radian', mode: 'exact' },
    mockFetch,
  );
  assert.equal(captured.url, 'https://api.openai.com/v1/chat/completions');
  assert.equal(captured.init.headers.Authorization, 'Bearer sk-abc');
  const body = JSON.parse(captured.init.body);
  assert.equal(body.messages[0].role, 'system');
  assert.match(body.messages[0].content, /Current page: Calculator/);
  assert.match(reply, /solve\(x\^2-4=0,x\)/);
  assert.match(buildTutorSystemPrompt({ appName: 'Graphs' }), /Current page: Graphs/);
});
