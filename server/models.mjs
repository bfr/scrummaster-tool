// The model dropdown: which chat deployments the Azure resource has, and whether each one keeps data in the EU.
// GET /api/models, POST /api/models/refresh and GET /api/az/status use this file.
import { readFile, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { BASE_URL, API_KEY, inRoot } from './config.mjs';

const run = promisify(execFile);
const env = process.env;
let modelCache = { at: 0, value: null };
export const clearModelCache = () => { modelCache = { at: 0, value: null }; };

// Premade fallback, used when the live lookup fails. Edit freely (or set AZURE_MODELS in .env).
const FALLBACK_MODELS = ['gpt-5-mini', 'gpt-5-nano', 'gpt-5', 'gpt-5.1', 'gpt-5.5', 'gpt-4o'];
// GDPR: deployments whose SKU is DataZoneStandard (EU data zone: processing stays in the EU).
// The key-only API can't report the SKU, so this is a snapshot (the UI's "Refresh" button replaces it with live `az` data) of `az cognitiveservices account deployment list`
// (sku.name). Anything not listed here is shown as "not confirmed EU" - update the list when deployments change,
// or override with DATA_ZONE_MODELS=gpt-5,gpt-5-mini in .env.
const DATA_ZONE_MODELS = (env.DATA_ZONE_MODELS ? env.DATA_ZONE_MODELS.split(',') : ['gpt-5', 'gpt-5-mini', 'gpt-5-nano', 'gpt-5.1', 'gpt-5.5'])
  .map((s) => s.trim()).filter(Boolean);
export const REQUIRE_DATA_ZONE = env.REQUIRE_DATA_ZONE === 'true'; // true = hide and refuse non-data-zone models
export const isDataZone = (id) => DATA_ZONE_MODELS.includes(id);
const NON_CHAT = /embedding|dall-e|tts|whisper|transcribe|realtime|audio|image|sora/i;
const asList = (ids) => ids.map((id) => ({ id, model: id }));

async function listModelsRaw() {
  if (modelCache.value && Date.now() - modelCache.at < 5 * 60_000) return modelCache.value;
  let value;
  if (env.AZURE_MODELS) {
    value = { source: 'env', models: asList(env.AZURE_MODELS.split(',').map((s) => s.trim()).filter(Boolean)) };
  } else {
    try {
      // The Azure resource key is enough to list deployments through the data-plane endpoint (no az login needed).
      const origin = new URL(BASE_URL).origin;
      const r = await fetch(`${origin}/openai/deployments?api-version=2023-03-15-preview`, { headers: { 'api-key': API_KEY }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const models = ((await r.json()).data || [])
        // Only OpenAI-family chat deployments: Claude etc. are not served by the OpenAI v1 endpoint.
        .filter((d) => d.status === 'succeeded' && /^(gpt|o\d)/i.test(d.model) && !NON_CHAT.test(d.model))
        .map((d) => ({ id: d.id, model: d.model }))
        .sort((a, b) => a.id.localeCompare(b.id));
      if (!models.length) throw new Error('no chat deployments found');
      value = { source: 'azure', models };
    } catch (e) {
      // Not cached long: retry on next page load
      return { source: 'fallback', warning: `Could not load live model list (${e.message}); showing the premade list.`, models: asList(FALLBACK_MODELS) };
    }
  }
  modelCache = { at: Date.now(), value };
  return value;
}

// ── Optional: verify SKU / data region with Azure CLI (button in the UI) ──
// Needs `az` installed, `az login`, and read access to the Foundry resource. Result is cached in .az-models.json.
const AZ_CACHE = inRoot('.az-models.json');
let azInfo = null; // { fetchedAt, account, deployments: { name: { sku, area, location, eu } } }
try { azInfo = JSON.parse(await readFile(AZ_CACHE, 'utf8')); } catch {}

export async function refreshFromAz() {
  const az = (args) => run('az', [...args, '-o', 'json'], { timeout: 60000 }).then((r) => JSON.parse(r.stdout));
  const fail = (e) => {
    if (e.code === 'ENOENT') throw new Error('Azure CLI (az) is not installed on this computer.');
    const m = (e.stderr || e.message || '').toString();
    if (/az login|AADSTS|Please run|credentials/i.test(m)) throw new Error('Not signed in to Azure. Run `az login` in a terminal, then try again.');
    if (/AuthorizationFailed|does not have authorization|forbidden|403/i.test(m)) throw new Error('Your Azure account has no permission to read this Foundry resource.');
    throw new Error(`az failed: ${m.split('\n').find((l) => l.trim()) || e.message}`.slice(0, 300));
  };
  try {
    const name = new URL(BASE_URL).hostname.split('.')[0]; // account name = first label of the endpoint host
    const sub = env.AZURE_SUBSCRIPTION_ID ? ['--subscription', env.AZURE_SUBSCRIPTION_ID] : [];
    const accounts = await az(['cognitiveservices', 'account', 'list', ...sub]);
    const acc = accounts.find((a) => a.name.toLowerCase() === name.toLowerCase());
    if (!acc) throw new Error(`No Azure resource "${name}" visible to your az account/subscription (set AZURE_SUBSCRIPTION_ID in .env if you use several).`);
    const [, subId, rg] = acc.id.match(/subscriptions\/([^/]+)\/resourceGroups\/([^/]+)/i);
    const deps = await az(['cognitiveservices', 'account', 'deployment', 'list', '--subscription', subId, '-g', rg, '-n', acc.name]);
    const deployments = {};
    for (const d of deps) {
      const sku = d.sku?.name || 'unknown', area = d.properties?.capabilities?.area || null;
      // EU processing = not a Global SKU and Microsoft says the area is EUR (data zone EU, or a regional deployment in an EU region)
      deployments[d.name] = { sku, area, location: acc.location, eu: !/^Global/i.test(sku) && area === 'EUR' };
    }
    azInfo = { fetchedAt: new Date().toISOString(), account: name, deployments };
    await writeFile(AZ_CACHE, JSON.stringify(azInfo, null, 2));
    clearModelCache();
    return { count: Object.keys(deployments).length, fetchedAt: azInfo.fetchedAt };
  } catch (e) { if (e.message?.startsWith('No Azure resource')) throw e; fail(e); }
}

// Is az installed and signed in? (used to enable/disable the option in the refresh dialog)
export async function azStatus() {
  try {
    const { stdout } = await run('az', ['account', 'show', '-o', 'json'], { timeout: 15000 });
    return { installed: true, signedIn: true, user: JSON.parse(stdout).user?.name || null };
  } catch (e) {
    return e.code === 'ENOENT' ? { installed: false, signedIn: false } : { installed: true, signedIn: false };
  }
}

const regionLabel = (sku) => (/^DataZone/i.test(sku) ? 'EU data zone' : /^Global/i.test(sku) ? 'Global (any region)' : `Regional (${azInfo?.deployments && Object.values(azInfo.deployments)[0]?.location || 'single region'})`);

export async function listModels() {
  const v = await listModelsRaw();
  let models = v.models.map((m) => {
    const info = azInfo?.deployments?.[m.id];
    if (info) return { ...m, dataZone: info.eu, verified: true, sku: info.sku, region: regionLabel(info.sku) };
    return { ...m, dataZone: isDataZone(m.id), verified: false };
  });
  if (REQUIRE_DATA_ZONE) models = models.filter((m) => m.dataZone);
  return { ...v, models, requireDataZone: REQUIRE_DATA_ZONE, verifiedAt: azInfo?.fetchedAt || null };
}
