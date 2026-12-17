// The chat: sending a question (send), showing the streamed answer, tool calls, Approve/Reject cards and follow-up buttons.
// The conversation lives only in this browser tab (`history`); POST /api/chat streams events, one JSON object per line:
// tool_call, tool_result, approval_request, notice, message (the answer) and error. See server/chat.mjs.
import { $, esc, money } from './util.js';
import { splitChoices, renderAnswer } from './format.js';
import { setting } from './settings.js';
import { board } from './board.js';

const log = $('log'), input = $('input');
let history = [], busy = false;

/** Add a message box to the chat. raw = put `html` in as plain text. */
export function add(cls, html, raw) {
  $('empty')?.remove();
  const d = document.createElement('div'); d.className = `msg ${cls}`;
  raw ? (d.textContent = html) : (d.innerHTML = html);
  log.appendChild(d); log.scrollTop = log.scrollHeight; return d;
}
export function showEmpty() {
  log.innerHTML = '<div class="empty" id="empty"><div class="logo">✦</div><h2>How can I help?</h2><p>Choose your board, then ask a question, pick a quick task, or look up a ticket by key, number or words.</p></div>';
}

/** Send a question (from the input box, a quick task, a follow-up button or the ticket search). */
export async function send(text) {
  text = text.trim(); if (!text || busy) return;
  document.querySelectorAll('.choices').forEach((c) => c.remove()); // old choices no longer apply
  busy = true; $('send').disabled = $('ticketSearch').disabled = true;
  history.push({ role: 'user', content: text });
  add('user', text, true);
  const typing = document.createElement('div'); typing.className = 'typing'; typing.innerHTML = '<span class="spin"></span> Thinking…';
  log.appendChild(typing); log.scrollTop = log.scrollHeight;
  const before = (el) => log.insertBefore(el, typing); // everything for this question goes above the "Thinking…" line
  const toolBox = toolCallBox(before);
  try {
    const res = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: $('model').value, effort: $('effort').value, history, board, language: setting('setLang') }) });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    await readEvents(res, (ev) => {
      if (ev.type === 'tool_call') toolBox.call(ev);
      else if (ev.type === 'tool_result') toolBox.result(ev);
      else if (ev.type === 'approval_request') before(approvalCard(ev, typing));
      else if (ev.type === 'notice') before(Object.assign(document.createElement('div'), { className: 'msg notice', textContent: ev.text }));
      else if (ev.type === 'message') { history.push({ role: 'assistant', content: ev.content }); showAnswer(ev, before); }
      else if (ev.type === 'error') throw new Error(ev.error);
      log.scrollTop = log.scrollHeight;
    });
  } catch (e) {
    history.pop(); // let the user retry the same question
    add('error', '⚠ ' + e.message, true);
  } finally {
    typing.remove(); busy = false; $('send').disabled = $('ticketSearch').disabled = false; input.focus(); log.scrollTop = log.scrollHeight;
  }
}

/** Read the streamed answer: one JSON event per line. */
async function readEvents(res, onEvent) {
  const reader = res.body.getReader(), dec = new TextDecoder(); let buf = '';
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl; while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl); buf = buf.slice(nl + 1);
      if (line) onEvent(JSON.parse(line));
    }
  }
}

/** One collapsed "N tool calls" box per question; its header shows the count and the latest call. */
function toolCallBox(before) {
  const calls = {}; let group = null, latest = null;
  const update = () => {
    const n = group.querySelectorAll('.items > details.tool').length;
    group.querySelector('.count').textContent = `${n} tool call${n === 1 ? '' : 's'}`;
    group.querySelector('.latest').innerHTML = latest.querySelector('summary').innerHTML;
  };
  return {
    call(ev) {
      if (!group) {
        group = document.createElement('details'); group.className = 'toolgroup';
        group.innerHTML = '<summary><span class="count"></span><span class="latest"></span></summary><div class="items"></div>';
        before(group);
      }
      const d = document.createElement('details'); d.className = 'tool';
      d.innerHTML = `<summary><span class="state"><span class="spin"></span></span> <b>${esc(ev.name)}</b> <span class="args">${esc(JSON.stringify(ev.args))}</span></summary><pre></pre>`;
      group.querySelector('.items').appendChild(d); calls[ev.id] = d; latest = d;
      update();
    },
    result(ev) {
      const d = calls[ev.id]; d.querySelector('.state').textContent = ev.ok ? '✓' : '✗'; d.querySelector('pre').textContent = ev.preview;
      update();
    },
  };
}

/** The Approve/Reject card for a tool that changes data. The server waits for the answer (POST /api/approve). */
function approvalCard(ev, typing) {
  typing.lastChild.textContent = ' Waiting for your approval…';
  const card = document.createElement('div'); card.className = 'approval';
  card.innerHTML = `<b>Approve this change?</b> The assistant wants to run <b>${esc(String(ev.title || ev.name))}</b>`
    + `${ev.destructive ? ' <span class="danger">— this can overwrite or remove existing content</span>' : ''}. It changes real data in Jira/Confluence.`
    + `<pre>${esc(JSON.stringify(ev.args, null, 2))}</pre><div class="row"><button class="primary">Approve</button><button class="ghost">Reject</button>`
    + `<span class="muted">No answer in ${Math.round((ev.timeoutSec || 300) / 60)} min = rejected.</span></div>`;
  const [yes, no] = card.querySelectorAll('button'), note = card.querySelector('.row .muted');
  const decide = async (approve) => {
    yes.disabled = no.disabled = true; note.textContent = approve ? 'Approved — running…' : 'Rejected — nothing was changed.';
    const r = await fetch('/api/approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: ev.id, approve }) }).catch(() => null);
    if (!r?.ok) note.textContent = '⚠ ' + ((await r?.json().catch(() => null))?.error || 'Could not send your answer.');
    typing.lastChild.textContent = ' Thinking…';
  };
  yes.onclick = () => decide(true); no.onclick = () => decide(false);
  return card;
}

/** The answer box: text, follow-up buttons, token/cost line, and the hidden "Raw answer" (⚙ Settings → Show raw answers). */
function showAnswer(ev, before) {
  const { body, choices } = splitChoices(ev.content);
  const m = add('assistant', '');
  m.dataset.raw = body;
  const u = ev.usage; if (u) m.dataset.meta = `<div class="meta">${esc($('model').value)} · ${esc(String(u.prompt_tokens))} in / ${esc(String(u.completion_tokens))} out tokens`
    + `${typeof u.cost === 'number' ? ' · ' + esc(money(u.cost, u.currency)) : ''}</div>`;
  renderAnswer(m);
  before(m);
  const raw = document.createElement('details'); raw.className = 'raw'; // the model's raw answer incl. the hidden [[choices]] block
  raw.innerHTML = '<summary>Raw answer</summary><pre></pre>'; raw.querySelector('pre').textContent = ev.content;
  before(raw);
  addChoices(choices, m);
}

// Follow-up buttons go inside the answer box, right under the text (before the token line).
function addChoices(choices, answer) {
  if (!choices.length) return;
  const box = document.createElement('div'); box.className = 'choices';
  choices.forEach((c) => {
    const b = document.createElement('button'); b.textContent = c.label.charAt(0).toUpperCase() + c.label.slice(1); b.title = c.request;
    b.onclick = () => (c.request === '-' ? box.remove() : send(c.request)); // "-" = just close (e.g. No)
    box.appendChild(b);
  });
  answer.insertBefore(box, answer.querySelector(':scope > .meta'));
}

// ── The input box and "New chat" ──
$('composer').addEventListener('submit', (e) => { e.preventDefault(); const v = input.value; input.value = ''; input.style.height = 'auto'; send(v); });
input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('composer').requestSubmit(); } });
input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 200) + 'px'; });
$('clear').onclick = () => { if (busy) return; history = []; showEmpty(); };
