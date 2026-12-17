// Usage and costs (header button → Usage window, and the cost at the end of each answer).
// Every successful Azure call is appended to usage.jsonl (git-ignored): time, deployment, kind ('chat', or 'check' = a
// reasoning-level probe) and token counts. Never prompts or answers. Costs are worked out when shown, from model-prices.json
// (per 1M tokens), so fixing a price also fixes past costs; the file is reread for every answer and report (no restart).
// Cached (read from the prompt cache) and cache-write tokens are both part of input_tokens and have their own prices
// (cached_input, cache_write; only some models charge for cache writes). Reasoning tokens are part of output_tokens.
import { readFile, appendFile } from 'node:fs/promises';
import { inRoot, readJson } from './config.mjs';

const USAGE_FILE = inRoot('usage.jsonl'), PRICES_FILE = inRoot('model-prices.json');
let prices = { models: {}, deployments: {}, currency: 'EUR' };

export async function loadPrices() {
  const p = await readJson(PRICES_FILE);
  prices = { ...p, models: p.models || {}, deployments: p.deployments || {}, currency: p.currency || 'EUR' };
}
export const currency = () => prices.currency;

/** Price entry for a deployment, or null (not listed, mapped to null, or in another currency). */
export function priceOf(deployment) {
  const key = Object.hasOwn(prices.deployments, deployment) ? prices.deployments[deployment] : deployment;
  const p = key ? prices.models[key] : null;
  return p && typeof p.input === 'number' && typeof p.output === 'number' && (!p.currency || p.currency === prices.currency) ? p : null;
}

/** Cost of token counts u = { input, cached, cacheWrite, output } at price entry p (per 1M tokens). */
export function costAt(p, u) {
  const input = u.input || 0, cached = Math.min(u.cached || 0, input), written = Math.min(u.cacheWrite || 0, input - cached);
  return ((input - cached - written) * p.input + cached * (p.cached_input ?? p.input) + written * (p.cache_write ?? p.input)
    + (u.output || 0) * p.output) / 1e6;
}
/** Cost for a deployment, or null when it has no price. */
export function costOf(deployment, u) {
  const p = priceOf(deployment);
  return p ? costAt(p, u) : null;
}

/** Token counts from a Responses API answer. */
export const usageOf = (json) => ({
  input: json?.usage?.input_tokens || 0, cached: json?.usage?.input_tokens_details?.cached_tokens || 0,
  cacheWrite: json?.usage?.input_tokens_details?.cache_write_tokens || 0,
  output: json?.usage?.output_tokens || 0, reasoning: json?.usage?.output_tokens_details?.reasoning_tokens || 0,
});

export function recordUsage(model, kind, u) {
  if (!u.input && !u.output) return;
  appendFile(USAGE_FILE, JSON.stringify({ t: new Date().toISOString(), model, kind, ...u }) + '\n')
    .catch((e) => console.error(`Could not write ${USAGE_FILE}: ${e.message}`));
}

const localDay = (d) => d.toLocaleDateString('sv-SE'); // YYYY-MM-DD in this computer's time zone

/** GET /api/usage: totals per deployment for today, this month and all time. */
export async function usageReport() {
  await loadPrices();
  let text = '';
  try { text = await readFile(USAGE_FILE, 'utf8'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const today = localDay(new Date()), month = today.slice(0, 7);
  const periods = { today: new Map(), month: new Map(), all: new Map() };
  let since = null;
  for (const line of text.split('\n')) {
    let r;
    try { r = JSON.parse(line); } catch { continue; }
    if (!r?.t || typeof r.model !== 'string') continue;
    since ??= r.t;
    const day = localDay(new Date(r.t));
    const add = (map) => {
      const row = map.get(r.model) || { model: r.model, calls: 0, input: 0, cached: 0, cacheWrite: 0, output: 0, reasoning: 0, cost: 0, priced: !!priceOf(r.model) };
      row.calls++;
      for (const k of ['input', 'cached', 'cacheWrite', 'output', 'reasoning']) row[k] += Number(r[k]) || 0;
      row.cost += costOf(r.model, r) || 0;
      map.set(r.model, row);
    };
    add(periods.all);
    if (day.startsWith(month)) add(periods.month);
    if (day === today) add(periods.today);
  }
  const summary = (map) => {
    const models = [...map.values()].sort((a, b) => b.cost - a.cost || b.input + b.output - a.input - a.output);
    const total = { calls: 0, input: 0, cached: 0, cacheWrite: 0, output: 0, reasoning: 0, cost: 0 };
    for (const m of models) for (const k of Object.keys(total)) total[k] += m[k];
    return { models, total, unpriced: models.filter((m) => !m.priced).map((m) => m.model) };
  };
  return {
    currency: prices.currency, checked: prices.checked || null, source: /^https:\/\//.test(prices.source || '') ? prices.source : null,
    notes: [prices.currency_note, prices.price_note].filter(Boolean),
    since, periods: { today: summary(periods.today), month: summary(periods.month), all: summary(periods.all) },
  };
}
