// Calls to the model: the Azure OpenAI v1 Responses API (POST {AOAI_BASE_URL}/responses), with the API key from .env.
// Chat Completions can't combine function tools with reasoning on some models (e.g. gpt-6.1-sol); the Responses API
// works for all our deployments. Every successful call is logged for the Usage window (recordUsage).
import { BASE_URL, API_KEY } from './config.mjs';
import { recordUsage, usageOf } from './usage.mjs';

// store: false = Azure keeps no copy of the conversation; reasoning state travels back to us encrypted instead.
export async function callModel({ model, effort, instructions, input, tools }) {
  const body = { model, instructions, input, max_output_tokens: 8000, store: false };
  if (tools.length) body.tools = tools;
  if (effort && effort !== 'default') body.reasoning = { effort };
  if (!/^gpt-4/.test(model)) body.include = ['reasoning.encrypted_content']; // gpt-4o has no reasoning to carry over

  let retries = 0, droppedEffort = false;
  for (;;) {
    const r = await fetch(`${BASE_URL}/responses`, {
      method: 'POST',
      headers: { 'api-key': API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(180000),
    }).catch((e) => ({ ok: false, status: 0, text: async () => e.message }));
    if (r.ok) {
      const json = await r.json();
      recordUsage(model, 'chat', usageOf(json));
      return { json, droppedEffort };
    }
    const text = await r.text();
    // Models without reasoning (e.g. gpt-4o) reject reasoning settings: retry once without them.
    if (r.status === 400 && (body.reasoning || body.include) && /reasoning/i.test(text)) {
      delete body.reasoning; delete body.include; droppedEffort = !!effort && effort !== 'default'; continue;
    }
    // Transient Azure errors (429 / 5xx / network): back off and retry up to 3 times.
    if ([0, 429, 500, 502, 503, 504].includes(r.status) && retries < 3) {
      const wait = Number(r.headers?.get?.('retry-after')) * 1000 || 1000 * 2 ** retries;
      await new Promise((ok) => setTimeout(ok, Math.min(wait, 10000))); retries++; continue;
    }
    let msg = text;
    try { msg = JSON.parse(text).error?.message || text; } catch {}
    throw new Error(`Azure ${r.status}: ${msg.slice(0, 500)}`);
  }
}

// ── Reasoning levels per model (GET /api/reasoning) ──
// Not every model supports reasoning levels (reasoning.effort), and the accepted values differ. Instead of a hard-coded table we probe the
// deployment once (tiny requests, 16 tokens) and remember the answer until the server restarts.
const REASONING_LEVELS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh'];
const reasoningCache = new Map();

export async function probeReasoning(model) {
  if (reasoningCache.has(model)) return reasoningCache.get(model);
  const results = await Promise.all(REASONING_LEVELS.map(async (level) => {
    try {
      const r = await fetch(`${BASE_URL}/responses`, {
        method: 'POST', headers: { 'api-key': API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, input: 'hi', max_output_tokens: 16, reasoning: { effort: level }, store: false }),
        signal: AbortSignal.timeout(30000),
      });
      if (r.ok) { recordUsage(model, 'check', usageOf(await r.json().catch(() => null))); return [level, true]; }
      if (r.status === 400) return [level, false];
    } catch {}
    return [level, null]; // unknown (rate limit, timeout...)
  }));
  const unknown = results.some(([, v]) => v === null);
  const value = { levels: results.filter(([, v]) => v !== false).map(([l]) => l), probed: !unknown };
  if (!unknown) reasoningCache.set(model, value); // don't cache an uncertain answer
  return value;
}
