// Scrummaster Assistant: the backend. Start with `npm start` → http://localhost:3000
// This file only starts things; the work is in server/ (see "Where is what" in CLAUDE.md):
//   config.mjs   .env values, project folder, small helpers      prompts.mjs     what the AI is told
//   routes.mjs   every web address (/api/…) + the page's files    chat.mjs        the chat loop and Approve/Reject
//   azure.mjs    calls to the model (Responses API)               models.mjs      model dropdown, EU data zone, az check
//   mcp.mjs      the Atlassian MCP child process                  jira-direct.mjs board/ticket search, ticket window (no AI)
//   settings.mjs ⚙ Settings → Server (settings.json)              usage.mjs       token log and costs (Usage window)
// Keys never leave this process. Listens on localhost only.
import http from 'node:http';
import { PORT } from './server/config.mjs';
import { loadServerSettings } from './server/settings.mjs';
import { loadPrices } from './server/usage.mjs';
import { connectMcp, closeMcp } from './server/mcp.mjs';
import { handle } from './server/routes.mjs';

await loadServerSettings();
await loadPrices();
await connectMcp();
http.createServer(handle).listen(PORT, '127.0.0.1', () => console.log(`Scrummaster tool: http://localhost:${PORT}`));

const shutdown = async () => { await closeMcp(); process.exit(0); };
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
