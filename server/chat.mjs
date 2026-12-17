// The chat: one question → the model, which may call MCP tools (up to MAX_TOOL_ROUNDS rounds) → the answer.
// Progress is streamed to the browser as events: tool_call, approval_request, tool_result, notice, message, error.
// Tools that change data wait for the user's Approve/Reject (askApproval → POST /api/approve → answerApproval).
import { randomUUID } from 'node:crypto';
import { callModel } from './azure.mjs';
import { mcpStatus, findTool, isReadOnly, hasWriteTools, callTool, resultText, toOpenAiTools } from './mcp.mjs';
import { WRITE_MODE_PROMPT, READ_ONLY_PROMPT, boardContext, languageLine } from './prompts.mjs';
import { systemPrompt } from './settings.mjs';
import { loadPrices, costOf, currency } from './usage.mjs';

const MAX_TOOL_ROUNDS = 8;
const MAX_TOOL_RESULT_CHARS = 30000;
const APPROVAL_TIMEOUT_MS = 5 * 60 * 1000; // an unanswered approval counts as "no"

// Write tools wait here until the user clicks Approve/Reject in the browser (POST /api/approve).
const pendingApprovals = new Map(); // approval id -> settle(approved: boolean)
function askApproval(emit, signal, tool, args) {
  const id = randomUUID();
  return new Promise((resolve) => {
    const settle = (approved) => {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      pendingApprovals.delete(id);
      resolve(approved);
    };
    const onAbort = () => settle(false);
    const timer = setTimeout(() => settle(false), APPROVAL_TIMEOUT_MS);
    signal.addEventListener('abort', onAbort, { once: true });
    pendingApprovals.set(id, settle);
    emit({ type: 'approval_request', id, name: tool.name, title: tool.title || tool.annotations?.title || tool.name,
      destructive: tool.annotations?.destructiveHint === true, args, timeoutSec: APPROVAL_TIMEOUT_MS / 1000 });
  });
}
/** POST /api/approve. Returns false when that request is no longer waiting. */
export function answerApproval(id, approve) {
  const settle = typeof id === 'string' ? pendingApprovals.get(id) : undefined;
  if (!settle) return false;
  settle(approve === true);
  return true;
}

/** Only plain user/assistant text from the browser; system and tool messages are created here only. */
export const cleanHistory = (raw) => (Array.isArray(raw)
  ? raw.filter((m) => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string').map((m) => ({ role: m.role, content: m.content }))
  : []);

export async function chat({ model, effort, history, board, language }, emit, signal) {
  const instructions = systemPrompt() + (hasWriteTools() ? WRITE_MODE_PROMPT : READ_ONLY_PROMPT) + boardContext(board) + languageLine(language);
  const input = history.map((m) => ({ role: m.role, content: m.content }));
  const tools = mcpStatus().connected ? toOpenAiTools() : [];
  const usage = { prompt_tokens: 0, completion_tokens: 0, cached_tokens: 0, cache_write_tokens: 0 };
  await loadPrices(); // so price edits count without a restart

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    if (signal.aborted) return;
    const { json, droppedEffort } = await callModel({ model, effort, instructions, input, tools: round === MAX_TOOL_ROUNDS ? [] : tools });
    if (droppedEffort && round === 0) emit({ type: 'notice', text: `${model} does not support reasoning levels; used its default.` });
    usage.prompt_tokens += json.usage?.input_tokens || 0;
    usage.completion_tokens += json.usage?.output_tokens || 0;
    usage.cached_tokens += json.usage?.input_tokens_details?.cached_tokens || 0;
    usage.cache_write_tokens += json.usage?.input_tokens_details?.cache_write_tokens || 0;
    const output = json.output || [];
    const calls = output.filter((o) => o.type === 'function_call');
    const text = output.filter((o) => o.type === 'message')
      .flatMap((o) => o.content || []).filter((c) => c.type === 'output_text').map((c) => c.text).join('\n');

    if (!calls.length) {
      if (!text && json.status === 'incomplete') throw new Error(`The model stopped before answering (${json.incomplete_details?.reason || 'incomplete'}).`);
      const cost = costOf(model, { input: usage.prompt_tokens, cached: usage.cached_tokens, cacheWrite: usage.cache_write_tokens, output: usage.completion_tokens });
      emit({ type: 'message', content: text, usage: { ...usage, cost, currency: currency() } });
      return;
    }
    input.push(...output); // the model's own items (reasoning, function calls) go back in as they came
    for (const call of calls) {
      let args = {};
      try { args = JSON.parse(call.arguments || '{}'); } catch {}
      emit({ type: 'tool_call', id: call.call_id, name: call.name, args });
      let text, isError = false;
      try {
        const tool = findTool(call.name);
        if (!mcpStatus().connected || !tool) throw new Error('Tool not available');
        // Anything not marked read-only by the MCP itself needs the user's OK first (decided here, never by the browser).
        const approved = isReadOnly(tool) || await askApproval(emit, signal, tool, args);
        if (signal.aborted) return;
        if (!approved) {
          text = 'The user did not approve this action, so it was NOT done. Do not try it again unless the user asks.';
          isError = true;
        } else {
          const res = await callTool(call.name, args, 120000);
          text = resultText(res);
          isError = !!res.isError;
        }
      } catch (e) { text = `Tool error: ${e.message}`; isError = true; }
      if (text.length > MAX_TOOL_RESULT_CHARS) text = text.slice(0, MAX_TOOL_RESULT_CHARS) + '\n…[truncated]';
      emit({ type: 'tool_result', id: call.call_id, name: call.name, ok: !isError, preview: text.slice(0, 1500) });
      input.push({ type: 'function_call_output', call_id: call.call_id, output: text });
    }
  }
}
