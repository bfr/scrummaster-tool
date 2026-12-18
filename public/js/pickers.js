// One search pop-up (#pickDlg) for both "Choose your board" and "Find a ticket" (direct Jira lookups; no AI involved),
// and the ticket row in the sidebar ("Look up a ticket").
// Each picker: title, placeholder, filters (show the ticket filters?), search(q) → { items, msg } or { error },
// item(x) → HTML of one result, pick(x) → what choosing it does. Add another picker to PICKERS rather than a new dialog.
import { $, esc, getJson, debounce } from './util.js';
import { board, recentBoards, setBoard, boardInfo } from './board.js';
import { send } from './chat.js';
import { ticketPrompt } from './quick-tasks/index.js';

const FIND_FILTERS_KEY = 'scrummaster.findFilters'; // the ticket status / "Assigned to me" choices are remembered
try {
  const f = JSON.parse(localStorage.getItem(FIND_FILTERS_KEY)) || {};
  if ([...$('findStatus').options].some((o) => o.value === f.status)) $('findStatus').value = f.status;
  $('findMine').checked = f.mine === true;
} catch {}

const PICKERS = {
  ticket: {
    title: 'Find a ticket', placeholder: 'Key, number or words from the title', filters: true,
    async search(q) {
      const project = board?.projectKey && $('findScope').checked ? board.projectKey : '';
      const status = $('findStatus').value, mine = $('findMine').checked;
      localStorage.setItem(FIND_FILTERS_KEY, JSON.stringify({ status, mine }));
      const r = await getJson(`/api/issues/find?q=${encodeURIComponent(q)}&project=${encodeURIComponent(project)}`
        + `&status=${encodeURIComponent(status)}&mine=${mine ? 1 : 0}`);
      if (r.error) return r;
      const items = r.issues || [];
      return { items, msg: !items.length ? (q || status || mine ? 'No tickets found. Try other words or fewer filters.' : 'No recently viewed tickets.')
        : r.source === 'recently updated' ? 'Recently updated:' : !q ? 'Recently viewed:'
        : r.source === 'text search' ? 'Titles containing these words:' : 'Matches:' };
    },
    item: (i) => `<b>${esc(String(i.key))}</b><span class="st ${esc(String(i.statusCategory || ''))}">${esc(String(i.status || '?'))}</span>${esc(String(i.summary || ''))}`
      + `<small>${esc(String(i.type || ''))}${i.assignee ? ' · ' + esc(String(i.assignee)) : ''}`
      + `${/^https:\/\//.test(i.url || '') ? ` · <a href="${esc(i.url)}" target="_blank" rel="noopener">open in Jira ↗</a>` : ''}</small>`,
    pick: (i) => { showTicket(i); send(ticketPrompt(i.key)); },
  },
  board: {
    title: 'Choose your board', placeholder: 'Board name or project key, e.g. UHF', filters: false,
    async search(q) {
      if (q) {
        const r = await getJson('/api/boards?q=' + encodeURIComponent(q));
        return r.error ? r : { items: r.boards || [], msg: r.boards?.length ? 'Matches:' : 'No boards found.' };
      }
      // Empty search: boards chosen before, then the other boards of the current board's project.
      let items = [...recentBoards];
      if (board?.projectKey) {
        const r = await getJson('/api/boards?q=' + encodeURIComponent(board.projectKey));
        const seen = new Set(items.map((b) => b.id));
        items.push(...(r.boards || []).filter((b) => b.projectKey === board.projectKey && !seen.has(b.id)));
      }
      return { items, msg: items.length ? 'Your recent boards and boards of your project:' : 'Type a board name or a project key, e.g. UHF.' };
    },
    item: (b) => `<b>${esc(b.name)}</b>${board && b.id === board.id ? '<span class="st done">current</span>' : ''}<small>${boardInfo(b)}</small>`,
    pick: (b) => setBoard(b),
  },
};

const pickDlg = $('pickDlg');
let picker = null, pickReq = 0, pickItems = [], pickActive = -1;
/** Open the pop-up: kind = 'ticket' or 'board', q = starting search. */
export function openPicker(kind, q = '') {
  picker = PICKERS[kind];
  $('pickTitle').textContent = picker.title;
  $('pickQ').placeholder = picker.placeholder;
  $('pickQ').value = q;
  $('ticketFilters').style.display = picker.filters ? '' : 'none';
  $('findScopeRow').style.display = board?.projectKey ? '' : 'none';
  $('findProject').textContent = board?.projectKey || '';
  pickItems = []; renderPick();
  pickDlg.showModal(); $('pickQ').focus(); runPick();
}
const runPick = debounce(async () => {
  const my = ++pickReq, current = picker;
  $('pickMsg').textContent = 'Searching…';
  const r = await current.search($('pickQ').value.trim());
  if (my !== pickReq || current !== picker) return; // a newer search is on its way
  pickItems = r.error ? [] : r.items; pickActive = pickItems.length ? 0 : -1;
  $('pickMsg').textContent = r.error ? '⚠ ' + r.error : r.msg;
  renderPick();
});
function renderPick() {
  $('pickList').innerHTML = pickItems.map((x, n) => `<li data-i="${n}" class="${n === pickActive ? 'active' : ''}">${picker.item(x)}</li>`).join('');
  $('pickList').querySelectorAll('li').forEach((li) => { li.onclick = (e) => { if (!e.target.closest('a')) choosePick(+li.dataset.i); }; });
  $('pickList').querySelector('li.active')?.scrollIntoView({ block: 'nearest' });
}
function choosePick(n) {
  const x = pickItems[n]; if (!x) return;
  pickDlg.close(); picker.pick(x);
}
$('pickQ').oninput = runPick;
['findScope', 'findStatus', 'findMine'].forEach((id) => { $(id).onchange = runPick; });
$('pickQ').onkeydown = (e) => {
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && pickItems.length) {
    e.preventDefault(); pickActive = (pickActive + (e.key === 'ArrowDown' ? 1 : -1) + pickItems.length) % pickItems.length; renderPick();
  } else if (e.key === 'Enter') { e.preventDefault(); choosePick(pickActive); }
};
$('pickClose').onclick = () => pickDlg.close();
pickDlg.addEventListener('click', (e) => { if (e.target === pickDlg) pickDlg.close(); });

// ── The ticket row: Search (or Enter) opens "Find a ticket" with what was typed; an exact key comes first, so Enter again opens it.
const searchTickets = () => openPicker('ticket', $('ticketId').value.trim());
$('ticketSearch').onclick = searchTickets;
$('ticketId').addEventListener('keydown', (e) => { if (e.key === 'Enter') searchTickets(); });
$('ticketId').addEventListener('input', () => { $('ticketClear').hidden = !$('ticketId').value; });
// After picking a ticket the row shows it like the board box (key, title below); × goes back to an empty search field.
function showTicket(t) {
  const box = $('ticketShown');
  if (t) box.innerHTML = `<b>${esc(String(t.key))}<small title="${esc(String(t.summary || ''))}">${esc(String(t.summary || ''))}</small></b>`;
  box.hidden = !t; $('ticketId').hidden = !!t; $('ticketId').value = ''; $('ticketClear').hidden = !t;
}
$('ticketShown').onclick = () => openPicker('ticket');
$('ticketClear').onclick = () => { showTicket(null); $('ticketId').focus(); };
