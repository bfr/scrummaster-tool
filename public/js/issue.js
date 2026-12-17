// The ticket window (#issueDlg): opens when a card on a kanban/sprint board in an answer is clicked.
// Reads the ticket straight from Jira (GET /api/issue, no AI). Modes: view → edit → review → "Confirm and save"
// (POST /api/issue/edit). The server decides what may change (write access on in ⚙ Settings and the user's own Jira
// rights; see server/jira-direct.mjs); this window only hides what the server says isn't possible.
import { $, esc, getJson, day } from './util.js';
import { md } from './format.js';
import { board } from './board.js';

const issueDlg = $('issueDlg');
let iv = null; // { issue, can, writeOff, mode: 'view' | 'edit' | 'review', draft }
$('log').addEventListener('click', (e) => {
  const card = e.target.closest('.card[data-key]');
  if (!card || (e.target.closest('a') && (e.metaKey || e.ctrlKey || e.shiftKey))) return; // Cmd/Ctrl-click on a link still opens Jira
  e.preventDefault(); openIssue(card.dataset.key);
});
$('log').addEventListener('keydown', (e) => {
  const card = e.target.closest?.('.card[data-key]');
  if (card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openIssue(card.dataset.key); }
});
$('issueBody').addEventListener('click', (e) => { const k = e.target.closest('.ikey'); if (k && iv?.mode === 'view') openIssue(k.dataset.key); });

async function openIssue(key, note = '') {
  iv = null;
  $('issueTitle').textContent = key; $('issueJira').hidden = true;
  $('issueBody').innerHTML = ''; $('issueActions').innerHTML = '<button class="ghost" id="iClose">Close</button>';
  $('iClose').onclick = () => issueDlg.close();
  $('issueMsg').textContent = 'Loading…';
  if (!issueDlg.open) issueDlg.showModal();
  const r = await getJson('/api/issue?key=' + encodeURIComponent(key) + (board?.id ? '&board=' + encodeURIComponent(board.id) : ''));
  if (r.error) { $('issueMsg').textContent = '⚠ ' + r.error; return; }
  iv = { ...r, mode: 'view' };
  renderIssue(note);
}

const field = (label, html) => `<label>${label}</label>${html}`;
const ikey = (k) => `<span class="ikey" data-key="${esc(String(k))}">${esc(String(k))}</span>`;
const istr = (v) => esc(String(v ?? ''));

function renderIssue(note = '') {
  const { issue: t, can, writeOff, mode } = iv, ed = t.edit || {};
  $('issueTitle').textContent = `${t.key} · ${t.summary || ''}`;
  if (/^https:\/\//.test(t.url || '')) { $('issueJira').href = t.url; $('issueJira').hidden = false; }
  $('issueMsg').textContent = note;
  const allowed = {
    summary: can.update && ed.summary, points: can.update && ed.storyPoints,
    desc: can.update && ed.description && t.descriptionEditableAsText,
    status: can.transition && ed.transitions?.length > 0, comment: can.comment && ed.comment,
  };
  const canAny = Object.values(allowed).some(Boolean);
  let body = '', actions = '';
  if (mode === 'view') {
    body = '<div class="issue-meta">'
      + `<span class="st ${istr(t.statusCategory)}">${istr(t.status || '?')}</span>`
      + [t.type, t.priority && 'Priority ' + t.priority, t.storyPoints != null && t.storyPoints + ' SP',
        'Assignee: ' + (t.assignee || 'unassigned'), t.reporter && 'Reporter: ' + t.reporter].filter(Boolean).map((x) => `<span>${istr(x)}</span>`).join('')
      + (t.parent ? `<span>Parent ${ikey(t.parent.key)} ${istr(t.parent.summary)}</span>` : '')
      + (t.labels?.length ? `<span>${istr(t.labels.join(', '))}</span>` : '')
      + `<span>Created ${day(t.created)} · Updated ${day(t.updated)}${t.due ? ' · Due ' + day(t.due) : ''}</span></div>`
      + `<h4>Description</h4><div class="msg">${t.description ? md(t.description) : '<p class="muted">No description.</p>'}</div>`
      + (t.subtasks?.length ? '<h4>Subtasks</h4><ul>' + t.subtasks.map((x) => `<li>${ikey(x.key)} <span class="st">${istr(x.status)}</span>${istr(x.summary)}</li>`).join('') + '</ul>' : '')
      + (t.links?.length ? '<h4>Links</h4><ul>' + t.links.map((x) => `<li>${istr(x.relation)} ${x.key ? ikey(x.key) : '?'} <span class="st">${istr(x.status)}</span>${istr(x.summary)}</li>`).join('') + '</ul>' : '')
      + `<h4>Comments${t.commentTotal > (t.comments?.length || 0) ? ` (latest ${t.comments.length} of ${t.commentTotal})` : ''}</h4>`
      + (t.comments?.length ? t.comments.map((c) => `<div class="icomment"><small><b>${istr(c.author || '?')}</b> · ${day(c.created)}</small><div class="msg">${md(c.body || '')}</div></div>`).join('') : '<p class="muted">No comments.</p>');
    const why = writeOff ? 'Changes are switched off (⚙ Settings → Allow changes to Jira and Confluence).'
      : canAny ? '' : 'Your Jira account cannot change this ticket.';
    actions = `<span class="muted">${why}</span>${canAny ? '<button class="primary" id="iEdit">Edit</button>' : ''}<button class="ghost" id="iClose">Close</button>`;
  } else if (mode === 'edit') {
    const d = iv.draft, dis = (ok) => (ok ? '' : ' disabled title="Not changeable here"');
    body = '<div class="iform">'
      + field('Title', `<input id="iSummary" maxlength="255" value="${istr(d.summary)}"${dis(allowed.summary)}>`)
      + field('Status', `<select id="iStatus"${dis(allowed.status)}><option value="">${istr(t.status)} (no change)</option>`
        + (ed.transitions || []).map((x) => `<option value="${istr(x.id)}"${x.id === d.transition ? ' selected' : ''}>${istr(x.name)}${x.to && x.to !== x.name ? ' → ' + istr(x.to) : ''}</option>`).join('') + '</select>')
      + field('Story points', `<input id="iPoints" type="number" min="0" max="1000" step="0.5" value="${d.points ?? ''}"${dis(allowed.points)}>`)
      + (allowed.desc
        ? field('Description <small>(**bold**, _italic_, `code`, [link](https://…), - lists, ## headings)</small>', `<textarea id="iDesc">${istr(d.description)}</textarea>`)
        : field('Description', `<p class="muted">${can.update && ed.description ? 'This description has images, tables, mentions or other formatting the app can\'t keep: edit it in Jira.' : 'Not changeable here.'}</p>`))
      + (allowed.comment ? field('Add a comment', `<textarea id="iComment" placeholder="Optional">${istr(d.comment)}</textarea>`) : '')
      + '</div>';
    actions = '<span class="muted">Nothing is saved before you confirm.</span><button class="ghost" id="iCancel">Cancel</button><button class="primary" id="iReview">Review changes</button>';
  } else { // review
    const ch = issueChanges();
    body = '<p>These changes will be made in Jira:</p><ul class="ireview">' + ch.lines.map((l) => `<li>${l}</li>`).join('') + '</ul>';
    actions = '<span class="muted"></span><button class="ghost" id="iBack">Back</button><button class="primary" id="iSave">Confirm and save</button>';
  }
  $('issueBody').innerHTML = body;
  $('issueActions').innerHTML = actions;
  issueDlg.scrollTop = 0;
  const on = (id, fn) => { if ($(id)) $(id).onclick = fn; };
  on('iClose', () => issueDlg.close());
  on('iEdit', () => { iv.draft = { summary: t.summary || '', transition: '', points: t.storyPoints, description: t.description || '', comment: '' }; iv.mode = 'edit'; renderIssue(); });
  on('iCancel', () => { iv.mode = 'view'; renderIssue(); });
  on('iReview', () => { readDraft(); if (!issueChanges().lines.length) { $('issueMsg').textContent = 'Nothing has changed yet.'; return; } iv.mode = 'review'; renderIssue(); });
  on('iBack', () => { iv.mode = 'edit'; renderIssue(); });
  on('iSave', saveIssue);
}

function readDraft() {
  const v = (id) => $(id) && !$(id).disabled ? $(id).value : undefined, d = iv.draft;
  if (v('iSummary') !== undefined) d.summary = v('iSummary');
  if (v('iStatus') !== undefined) d.transition = v('iStatus');
  if (v('iPoints') !== undefined) d.points = v('iPoints') === '' ? null : Number(v('iPoints'));
  if (v('iDesc') !== undefined) d.description = v('iDesc');
  if (v('iComment') !== undefined) d.comment = v('iComment');
}

// What differs from the ticket as loaded: the request body for the server and the lines shown in "Review changes".
function issueChanges() {
  const t = iv.issue, d = iv.draft, body = { key: t.key }, lines = [];
  if (d.summary.trim() && d.summary.trim() !== (t.summary || '')) { body.summary = d.summary.trim(); lines.push(`<b>Title:</b> ${istr(t.summary)} → ${istr(body.summary)}`); }
  if (d.transition) {
    const x = t.edit.transitions.find((y) => y.id === d.transition);
    body.transition = d.transition; lines.push(`<b>Status:</b> ${istr(t.status)} → ${istr(x?.to || x?.name)}`);
  }
  if (d.points !== t.storyPoints && !(d.points == null && t.storyPoints == null) && !Number.isNaN(d.points)) {
    body.storyPoints = d.points; if (board?.id) body.boardId = String(board.id); lines.push(`<b>Story points:</b> ${t.storyPoints ?? '-'} → ${d.points ?? '-'}`);
  }
  if (d.description !== (t.description || '')) {
    body.description = d.description; body.descriptionBefore = t.description || '';
    lines.push(`<b>Description</b> replaced with:\n${istr(d.description.length > 600 ? d.description.slice(0, 600) + '…' : d.description)}`);
  }
  if (d.comment.trim()) { body.comment = d.comment.trim(); lines.push(`<b>New comment:</b>\n${istr(body.comment)}`); }
  return { body, lines };
}

async function saveIssue() {
  $('iSave').disabled = true; $('issueMsg').textContent = 'Saving…';
  const r = await fetch('/api/issue/edit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(issueChanges().body) })
    .then(async (x) => ({ ok: x.ok, ...(await x.json().catch(() => ({}))) })).catch((e) => ({ error: e.message, done: [] }));
  if (!r.ok) {
    const partly = r.done?.length ? ` Already done: ${r.done.join(' ')}` : ' Nothing was changed.';
    $('issueMsg').textContent = '⚠ ' + (r.error || 'Saving failed.') + partly;
    $('iSave').disabled = false;
    if (r.done?.length) $('iSave').hidden = true; // some steps went through: reopen the ticket rather than repeat them
    return;
  }
  openIssue(iv.issue.key, '✅ Saved in Jira. Boards already shown in the chat don\'t update by themselves.');
}
