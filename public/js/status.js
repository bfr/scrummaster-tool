// The header's MCP status (coloured dot + text), the tool list in the sidebar, and setup banners.
// Called at start-up and after write access is switched in ⚙ Settings.
import { $, esc, banner } from './util.js';

export async function refreshMcpStatus() {
  const [status, tools] = await Promise.all([fetch('/api/status').then((r) => r.json()), fetch('/api/tools').then((r) => r.json())]);
  $('mcpDot').className = 'dot ' + (status.mcp.connected ? 'ok' : 'bad');
  $('mcpText').textContent = status.mcp.connected ? `MCP · ${tools.tools.length} tools${status.mcp.readOnly ? ' (read-only)' : ''}` : 'MCP offline';
  $('mcpText').title = status.mcp.error || '';
  $('mcpText').parentElement.title = 'Atlassian MCP: ' + $('mcpText').textContent + (status.mcp.error ? ' – ' + status.mcp.error : '');
  $('toolsCount').textContent = `(${tools.tools.length})`;
  $('tools').innerHTML = tools.tools.map((t) => `<span title="${esc(t.description || '')}">${esc(t.name)}</span>`).join('');
  if (!status.azureConfigured) banner('Azure is not configured — set AOAI_BASE_URL and AZURE_API_KEY in .env.');
  if (status.mcp.error) banner(status.mcp.error);
  return status;
}
