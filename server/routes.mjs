// Every web address the app answers, in one table (ROUTES), plus the page's own files from public/.
// A route gets { req, res, query, body } and returns the JSON to send; errors with a status (httpError) become
// { error } with that status. Only the chat writes its own streamed response.
// Security: listens on 127.0.0.1 only (server.mjs); here every request must be addressed to localhost (blocks DNS
// rebinding) and POSTs must come from this app's own page (blocks other sites in the browser). There is no login.
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { inRoot, httpError, azureConfigured, DEFAULT_MODEL } from './config.mjs';
import { settingsView, saveServerSettings, allowWrite } from './settings.mjs';
import { mcpStatus, mcpTools, restartMcp } from './mcp.mjs';
import { listModels, clearModelCache, refreshFromAz, azStatus, REQUIRE_DATA_ZONE, isDataZone } from './models.mjs';
import { probeReasoning } from './azure.mjs';
import { usageReport } from './usage.mjs';
import { quickTaskLayout, saveQuickTaskLayout } from './quick-tasks.mjs';
import { findBoards, findIssues, getIssue, editIssue } from './jira-direct.mjs';
import { chat, cleanHistory, answerApproval } from './chat.mjs';

const ROUTES = {
  // ── App state ──
  'GET /api/status': () => ({
    azureConfigured: azureConfigured(), defaultModel: DEFAULT_MODEL,
    mcp: { ...mcpStatus(), readOnly: !allowWrite() },
  }),
  'GET /api/tools': () => ({ tools: mcpTools().map((t) => ({ name: t.name, description: t.description })) }),
  'GET /api/usage': () => usageReport(),

  // ── ⚙ Settings → Server (what may change is decided in settings.json, see server/settings.mjs) ──
  'GET /api/settings': () => settingsView(),
  'POST /api/settings': async ({ body }) => {
    if (await saveServerSettings(await body(200_000))) {
      console.log(`Write tools ${allowWrite() ? 'ENABLED' : 'disabled'} from the app's settings; restarting the MCP`);
      await restartMcp(); // the MCP registers write tools only when started with ALLOW_WRITE_TOOLS=true
    }
    return settingsView();
  },

  // ── Quick-task buttons: order, hidden ones, own titles (the buttons themselves are public/js/quick-tasks/) ──
  'GET /api/quick-tasks': () => quickTaskLayout(),
  'POST /api/quick-tasks': async ({ body }) => saveQuickTaskLayout(await body(100_000)),

  // ── Models (header dropdown, reasoning levels, "Refresh models and regions") ──
  'GET /api/models': () => listModels().catch((e) => { throw httpError(502, e.message); }),
  'GET /api/reasoning': async ({ query }) => {
    const model = query.get('model');
    if (!(await listModels()).models.some((m) => m.id === model)) throw httpError(404, 'Unknown model');
    return probeReasoning(model);
  },
  'GET /api/az/status': () => azStatus(),
  'POST /api/models/refresh': async ({ body }) => {
    try {
      const { source } = await body();
      if (source === 'az') return await refreshFromAz();
      clearModelCache(); // 'api': just re-ask Azure with the API key
      const v = await listModels();
      return { count: v.models.length, source: v.source };
    } catch (e) { throw httpError(502, e.message); }
  },

  // ── Direct Jira lookups and the ticket window (no AI; rules in server/jira-direct.mjs) ──
  'GET /api/boards': ({ query }) => findBoards((query.get('q') || '').trim().slice(0, 100)),
  'GET /api/issues/find': ({ query }) => findIssues({
    q: (query.get('q') || '').trim().slice(0, 200), project: (query.get('project') || '').trim(),
    status: query.get('status'), mine: query.get('mine') === '1',
  }),
  'GET /api/issue': ({ query }) => getIssue((query.get('key') || '').trim(), query.get('board') || ''),
  'POST /api/issue/edit': async ({ body }) => ({ done: await editIssue(await body(200_000)) }),

  // ── Chat (streams newline-delimited JSON events) and the Approve/Reject answer ──
  'POST /api/chat': streamChat,
  'POST /api/approve': async ({ body }) => {
    const { id, approve } = await body(10_000);
    if (!answerApproval(id, approve)) throw httpError(404, 'This request is no longer waiting (it timed out or the chat was stopped).');
    return { ok: true };
  },
};

async function streamChat({ res, body }) {
  const { model, effort, history: rawHistory, board, language } = await body();
  const history = cleanHistory(rawHistory);
  if (typeof model !== 'string' || !model || !history.length) throw httpError(400, 'model and history required');
  if (REQUIRE_DATA_ZONE && !isDataZone(model)) throw httpError(403, `${model} is not a confirmed EU data-zone deployment (REQUIRE_DATA_ZONE=true)`);
  if (!azureConfigured()) throw httpError(503, 'Azure is not configured (see .env)');
  res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' });
  const ac = new AbortController();
  res.on('close', () => ac.abort());
  const emit = (ev) => !res.writableEnded && res.write(JSON.stringify(ev) + '\n');
  try { await chat({ model, effort, history, board, language }, emit, ac.signal); }
  catch (e) { emit({ type: 'error', error: e.message }); }
  res.end();
}

// ── The page: public/index.html, its CSS and its JavaScript modules ──
const PUBLIC = inRoot('public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
async function servePublic(pathname, res) {
  let file;
  try { file = resolve(PUBLIC, '.' + (pathname === '/' ? '/index.html' : decodeURIComponent(pathname))); } catch { return false; }
  // Only files inside public/, of the known types, and no hidden (dot) files or folders.
  if (!file.startsWith(PUBLIC + sep) || !TYPES[extname(file)] || file.slice(PUBLIC.length).includes(`${sep}.`)) return false;
  try {
    // no-cache: the browser checks for a newer file each time, so a page refresh picks up edits.
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)], 'Cache-Control': 'no-cache' });
    res.end(data);
    return true;
  } catch { return false; }
}

const json = (res, status, value) => {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
};

async function readBody(req, limit = 1_000_000) {
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > limit) throw httpError(413, 'Request too large'); chunks.push(c); }
  try { return JSON.parse(Buffer.concat(chunks).toString() || '{}'); } catch { throw httpError(400, 'The request is not valid JSON'); }
}

/** The http.createServer handler. */
export async function handle(req, res) {
  try {
    const host = (req.headers.host || '').split(':')[0];
    if (!['localhost', '127.0.0.1'].includes(host)) return json(res, 403, { error: 'Forbidden' });
    if (req.method === 'POST' && req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return json(res, 403, { error: 'Forbidden' });

    const url = new URL(req.url, 'http://localhost');
    const route = ROUTES[`${req.method} ${url.pathname}`];
    if (route) {
      const value = await route({ req, res, query: url.searchParams, body: (limit) => readBody(req, limit) });
      if (!res.headersSent) json(res, 200, value);
      return;
    }
    if (req.method === 'GET' && !url.pathname.startsWith('/api/') && await servePublic(url.pathname, res)) return;
    json(res, 404, { error: 'Not found' });
  } catch (e) {
    if (!res.headersSent) json(res, e.status || 500, { error: e.message, ...(e.done ? { done: e.done } : {}) });
    else res.end();
  }
}
