// The sidebar: the board box ("Board & Ticket"), the quick-task buttons (from presets.js) and the "Tools available" list.
// (The ticket row is in pickers.js, the tool list's content in status.js.)
import { $, esc, LENS } from './util.js';
import { board, clearBoard, boardInfo, onBoardChange } from './board.js';
import { openPicker } from './pickers.js';
import { send } from './chat.js';
import { PRESETS, PRESET_GROUPS } from './presets.js';

export function renderBoard() {
  const info = board
    ? `<b title="${esc(board.name)}">${esc(board.name)}<small>${boardInfo(board)}</small></b>`
      + '<button class="clear-x" id="boardClear" type="button" title="Clear board" aria-label="Clear board">×</button>'
    : `<b title="Pick your team's board once; this browser remembers it.">No board chosen<small>Use 🔍 to pick yours</small></b>`;
  $('boardBox').innerHTML = `<div class="ticket-row"><div class="field"><div class="board-current">${info}</div></div>`
    + `<button class="primary icon" id="boardSearch" title="Search boards" aria-label="Search boards">${LENS}</button></div>`;
  $('boardSearch').onclick = () => openPicker('board');
  if (board) $('boardClear').onclick = clearBoard;
}

export function renderPresets() {
  $('presets').innerHTML = '';
  let lastGroup = null;
  PRESETS.forEach((p) => {
    const b = document.createElement('button');
    const group = PRESET_GROUPS[p.group] ? p.group : p.board ? 'board' : 'help';
    b.className = `preset g-${group}` + (group !== lastGroup ? ' group-start' : '') + (p.board && !board ? ' needs' : '');
    b.title = PRESET_GROUPS[group]; lastGroup = group;
    const val = (x) => (typeof x === 'function' ? x(board) : x); // label/hint may depend on the board
    b.innerHTML = `${esc(val(p.label))}<small>${esc(p.board && !board ? 'Choose a board first' : val(p.hint))}</small>`;
    b.onclick = () => {
      if (p.board && !board) { openPicker('board'); return; }
      send(typeof p.prompt === 'function' ? p.prompt(board) : p.prompt);
    };
    $('presets').appendChild(b);
  });
}
onBoardChange(() => { renderBoard(); renderPresets(); });

// "Tools available": collapsed by default; open/closed is remembered in this browser.
$('toolsBox').open = localStorage.getItem('scrummaster.toolsOpen') === 'on';
$('toolsBox').addEventListener('toggle', () => {
  localStorage.setItem('scrummaster.toolsOpen', $('toolsBox').open ? 'on' : 'off');
  if ($('toolsBox').open) $('toolsBox').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); // it sits at the bottom of the sidebar
});
