// The connection to the Atlassian MCP (node_modules/atlassian-mcp, a child process talking over stdio).
// Everything else uses the functions below; nothing outside this file touches the MCP client directly.
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport, getDefaultEnvironment } from '@modelcontextprotocol/sdk/client/stdio.js';
import { MCP_DIR, httpError } from './config.mjs';
import { allowWrite } from './settings.mjs';

let client = null;
let tools = []; // the tools exposed to the app: all of them with write access on, otherwise only those marked read-only
let lastError = null;
let restarts = 0;
let shuttingDown = false;
const MAX_RESTARTS = 5;

// Only Atlassian settings are passed to the MCP (plus PATH/HOME etc. from the SDK's safe defaults),
// so it never sees the Azure key. The MCP can also read its own .env file in MCP_DIR.
const MCP_ENV_KEYS = /^(ATLASSIAN_|JIRA_|CONFLUENCE_)/;
function mcpEnv() {
  const out = { ...getDefaultEnvironment(), ALLOW_WRITE_TOOLS: allowWrite() ? 'true' : 'false' };
  for (const [k, v] of Object.entries(process.env)) if (MCP_ENV_KEYS.test(k) && k !== 'JIRA_MCP_DIR' && v !== undefined) out[k] = v;
  return out;
}

export async function connectMcp() {
  try {
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [join(MCP_DIR, 'server.mjs')],
      cwd: MCP_DIR, // the MCP loads its own .env from here
      env: mcpEnv(),
      stderr: 'pipe',
    });
    transport.stderr?.on('data', (d) => process.stderr.write(`[mcp] ${d}`));
    const c = new Client({ name: 'scrummaster-tool', version: '0.1.0' });
    await c.connect(transport);
    const { tools: all } = await c.listTools();
    client = c;
    tools = all.filter((t) => allowWrite() || t.annotations?.readOnlyHint === true);
    lastError = null;
    console.log(`MCP connected: ${tools.length}/${all.length} tools exposed${allowWrite() ? '' : ' (read-only)'}`);
    transport.onclose = () => {
      if (client === c) { client = null; tools = []; }
      if (shuttingDown || closedOnPurpose.has(c)) return;
      // Restart a crashed MCP a few times (with growing delay) instead of staying offline until the app restarts.
      if (restarts < MAX_RESTARTS) {
        restarts++;
        lastError = 'MCP server exited; restarting…';
        console.error(`MCP exited; restart ${restarts}/${MAX_RESTARTS}`);
        setTimeout(connectMcp, 1000 * 2 ** restarts);
      } else {
        lastError = 'MCP server keeps exiting; restart the app (see the terminal for the error)';
      }
    };
    setTimeout(() => { if (client === c) restarts = 0; }, 60000); // stable for a minute: reset the counter
  } catch (e) {
    client = null;
    lastError = `Could not start MCP at ${MCP_DIR}: ${e.message}`;
    console.error(lastError);
  }
}

const closedOnPurpose = new WeakSet(); // clients we close ourselves are not "crashes"
/** Start the MCP again, e.g. after write access was switched (it registers write tools only when started with them on). */
export async function restartMcp() {
  const old = client;
  if (old) { closedOnPurpose.add(old); client = null; tools = []; await old.close().catch(() => {}); }
  restarts = 0;
  await connectMcp();
}
export async function closeMcp() { shuttingDown = true; await client?.close().catch(() => {}); }

export const mcpStatus = () => ({ connected: !!client, error: lastError });
export const mcpTools = () => tools;
export const findTool = (name) => tools.find((t) => t.name === name);
export const isReadOnly = (tool) => tool?.annotations?.readOnlyHint === true;
export const hasWriteTools = () => tools.some((t) => !isReadOnly(t));

/** Run an exposed tool; returns the MCP result ({ content, structuredContent, isError }). */
export async function callTool(name, args, timeoutMs) {
  if (!client) throw httpError(503, lastError || 'The Atlassian MCP is not connected');
  if (!findTool(name)) throw httpError(503, `${name} is not available`);
  return client.callTool({ name, arguments: args }, undefined, { timeout: timeoutMs });
}
/** The text parts of a tool result, joined. */
export const resultText = (res, sep = '\n') => (res.content || []).map((c) => (c.type === 'text' ? c.text : `[${c.type}]`)).join(sep);

// MCP tools as Responses API function tools. strict: false keeps optional arguments optional (in strict mode the model
// must fill in every field and invents values such as label "null", which silently filters out every issue).
export const toOpenAiTools = () =>
  tools.map((t) => ({
    type: 'function', name: t.name, description: t.description || '', strict: false,
    parameters: t.inputSchema || { type: 'object', properties: {} },
  }));
