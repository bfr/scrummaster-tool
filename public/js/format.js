// How answers look: the small Markdown renderer (md), the extra blocks the system prompt allows (```kanban, ```progress,
// "> ⚠" callouts), plain text for copy-pasting (plainText), and the hidden [[choices]] block (splitChoices).
// Everything here except renderAnswer() is plain text → text, without the page, so it is tested in test/format.test.mjs.
import { $, esc } from './util.js';

// Small, safe markdown renderer (escapes first). Replace with marked + DOMPurify if you need more.
export function md(src) {
  const blocks = [];
  const inline = (s) => s
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
    .replace(/(^|[\s(])_([^_\s][^_]*?)_(?=$|[\s).,;:!?])/g, '$1<em>$2</em>')
    .replace(/~~([^~]+)~~/g, '<del>$1</del>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
  const fenced = (lang, c) => lang === 'kanban' ? kanbanHtml(c, inline) : lang === 'progress' ? progressHtml(c, inline) : `<pre><code>${c}</code></pre>`;
  const t = esc(src).replace(/```(\w*)\n([\s\S]*?)```/g, (_, l, c) => { blocks.push(fenced(l, c)); return `\u0000${blocks.length - 1}\u0000`; });
  const lines = t.split('\n'); const out = []; let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (isTableStart(lines, i)) { // Markdown table, with or without the outer pipes
      const row = (r, tag) => '<tr>' + r.trim().replace(/^\||\|$/g, '').split('|').map((c) => `<${tag}>${inline(c.trim())}</${tag}>`).join('') + '</tr>';
      let html = '<table><thead>' + row(l, 'th') + '</thead><tbody>'; i += 2;
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) html += row(lines[i++], 'td');
      out.push(html + '</tbody></table>'); continue;
    }
    let b;
    if ((b = l.match(/^\s*\u0000(\d+)\u0000\s*$/))) { out.push(blocks[b[1]]); i++; continue; } // a fenced block on its own line
    // Kanban columns written without the ```kanban fence: a "## Title {tag}" line followed by list items.
    if (KANBAN_COL.test(l)) {
      const part = [];
      while (i < lines.length && (KANBAN_COL.test(lines[i]) || /^\s*[-*]\s+/.test(lines[i]) || (!lines[i].trim() && KANBAN_NEXT(lines, i)))) {
        const x = lines[i++]; if (x.trim()) part.push(KANBAN_COL.test(x) && !/^\s*#/.test(x) ? '## ' + x.trim() : x);
      }
      out.push(kanbanHtml(part.join('\n'), inline)); continue;
    }
    if (/^\s*&gt;/.test(l)) { // callout; its first character picks the colour
      const kindOf = (x) => /^\s*⚠/.test(x) ? 'warn' : /^\s*(⛔|🔴|❌)/.test(x) ? 'bad' : /^\s*(✅|🟢)/.test(x) ? 'good' : /^\s*(ℹ|💡)/.test(x) ? 'info' : '';
      const groups = []; // each line that starts with a callout emoji begins its own box
      while (i < lines.length && /^\s*&gt;/.test(lines[i])) {
        const x = lines[i++].replace(/^\s*&gt;\s?/, '');
        if (!groups.length || kindOf(x)) groups.push({ kind: kindOf(x), lines: [x] }); else groups.at(-1).lines.push(x);
      }
      groups.forEach((g) => out.push(`<blockquote class="${g.kind}">${inline(g.lines.join('<br>'))}</blockquote>`)); continue;
    }
    let m;
    if ((m = l.match(/^(#{1,3})\s+(.*)/))) { out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`); i++; continue; }
    if (/^\s*[-*]\s+/.test(l)) { let h = '<ul>'; while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) h += `<li>${inline(lines[i++].replace(/^\s*[-*]\s+/, ''))}</li>`; out.push(h + '</ul>'); continue; }
    if (/^\s*\d+\.\s+/.test(l)) { let h = '<ol>'; while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) h += `<li>${inline(lines[i++].replace(/^\s*\d+\.\s+/, ''))}</li>`; out.push(h + '</ol>'); continue; }
    if (!l.trim()) { i++; continue; }
    let p = []; while (i < lines.length && lines[i].trim() && !/^(#{1,3}\s|\s*[-*]\s|\s*\d+\.\s|\s*\||\s*&gt;|\s*\u0000\d+\u0000\s*$)/.test(lines[i]) && !KANBAN_COL.test(lines[i]) && !isTableStart(lines, i)) p.push(lines[i++]);
    if (!p.length) { p.push(lines[i++]); }
    out.push(`<p>${inline(p.join('<br>'))}</p>`);
  }
  return out.join('').replace(/\u0000(\d+)\u0000/g, (_, n) => blocks[n]);
}

// A table starts with a header row containing "|" followed by a separator row like "--- | :---:" (outer pipes optional).
const isTableStart = (lines, i) => (lines[i] || '').includes('|') && /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(lines[i + 1] || '');
const KANBAN_COL = /^\s*(?:#{1,4}\s*)?\S.*\{(?:todo|progress|review|blocked|done)\}\s*$/;
// Blank lines inside an unfenced kanban: keep going if the next non-blank line is another column or card.
const KANBAN_NEXT = (lines, i) => { while (i < lines.length && !lines[i].trim()) i++; return i < lines.length && (KANBAN_COL.test(lines[i]) || /^\s*[-*]\s+/.test(lines[i])); };
export const ISSUE_KEY_RE = /\b([A-Z][A-Z0-9_]{0,49}-\d{1,10})\b/;
// ```kanban: "## Column {tag}" lines start columns, "- card" lines are cards. Input is already HTML-escaped.
export function kanbanHtml(c, inline) {
  const cols = [];
  for (const line of c.split('\n')) {
    let m;
    if ((m = line.match(/^#+\s*(.*?)\s*(?:\{(todo|progress|review|blocked|done)\})?\s*$/))) cols.push({ title: m[1], tag: m[2] ? 'k-' + m[2] : '', cards: [] });
    else if ((m = line.match(/^\s*[-*]\s+(.*)/)) && cols.length) cols.at(-1).cards.push(m[1]);
  }
  if (!cols.length) return `<pre><code>${c}</code></pre>`;
  return '<div class="kanban">' + cols.map((col) => `<div class="col ${col.tag}"><h4>${inline(col.title)}</h4>`
    + col.cards.map((x) => {
      if (/^\+\s*\d+/.test(x)) return `<div class="more">${inline(x)}</div>`;
      const key = x.match(ISSUE_KEY_RE)?.[1]; // a card with an issue key opens the ticket window when clicked
      return key ? `<div class="card" data-key="${key}" tabindex="0" title="Click for details">${inline(x)}</div>` : `<div class="card">${inline(x)}</div>`;
    }).join('') + '</div>').join('') + '</div>';
}
// ```progress: "label | value | total" per line.
export function progressHtml(c, inline) {
  const rows = c.split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((r) => r.length >= 3 && r[0]);
  if (!rows.length) return `<pre><code>${c}</code></pre>`;
  return '<div class="pbars">' + rows.map(([label, v, total]) => {
    const pct = Math.max(0, Math.min(100, (parseFloat(v) / parseFloat(total)) * 100 || 0));
    return `<span>${inline(label)}</span><div class="bar"><span style="width:${pct.toFixed(1)}%"></span></div><span class="num">${v} / ${total} (${Math.round(pct)}%)</span>`;
  }).join('') + '</div>';
}

// Plain text for copy-pasting: no Markdown markers; issue-key links become just the key (Jira links keys itself).
export function plainText(raw) {
  let inBlock = '';
  return raw.split('\n').flatMap((l) => {
    const fence = l.match(/^\s*```(\w*)/);
    if (fence) { inBlock = inBlock ? '' : (fence[1] || 'code'); return []; }
    if (inBlock === 'progress') {
      const [label, v, total] = l.split('|').map((x) => x.trim());
      if (!total) return [l];
      const pct = Math.round((parseFloat(v) / parseFloat(total)) * 100 || 0);
      return [`${label}: ${v} / ${total} (${pct}%)`];
    }
    if (inBlock === 'code') return [l];
    return [l
      .replace(/^\s*(?:#{1,6}\s*)?(\S.*?)\s*\{(?:todo|progress|review|blocked|done)\}\s*$/, '$1:')
      .replace(/^\s*#{1,6}\s*/, '')
      .replace(/^\s*>\s?/, '')
      .replace(/\[([A-Z][A-Z0-9_]*-\d+)\]\([^)]+\)/g, '$1')
      .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '$1 ($2)')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')];
  }).join('\n');
}

// The assistant may end an answer with a [[choices]] block (see SYSTEM_PROMPT in server/prompts.mjs): shown as buttons, not as text.
export function splitChoices(text) {
  const m = /\[\[choices\]\]([\s\S]*?)(?:\[\[\/choices\]\]\s*)?$/.exec(text || '');
  // If the model also wrote "label :: request" lines in the visible text, keep only the request part there.
  const OPTION = /^(\s*(?:(?:[-*•]|\d+[.)])\s+)?)([^\n:|`]{1,60}?)\s::\s(.+)$/gm;
  const tidy = (t) => t.replace(OPTION, '$1$3');
  if (!m) return { body: text, choices: [] };
  // Each line: "short label :: full request" (the button shows the label and sends the request).
  const choices = m[1].split('\n').map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim()).filter(Boolean).slice(0, 4)
    .map((l) => { const [label, request] = l.split('::').map((x) => x.trim()); return { label: label.slice(0, 60), request: (request || label).slice(0, 300) }; });
  return { body: tidy(text.slice(0, m.index).trimEnd()), choices };
}

/** (Re)draw an answer box from its raw text (data-raw): rich or plain, per ⚙ Settings → Rich formatting. */
export function renderAnswer(el) {
  const raw = el.dataset.raw || '';
  el.classList.toggle('plain', !$('rich').checked);
  const choices = el.querySelector(':scope > .choices'); // follow-up buttons live in the box: keep them when re-rendering
  if ($('rich').checked) el.innerHTML = md(raw || '(empty response)'); else el.textContent = plainText(raw);
  if (choices) el.appendChild(choices);
  if (el.dataset.meta) el.insertAdjacentHTML('beforeend', el.dataset.meta);
}
