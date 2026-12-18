// The sidebar: the board box ("Board & Ticket") and the "Tools available" list.
// (The ticket row is in pickers.js, the quick-task buttons in quick-tasks-ui.js, the tool list's content in status.js.)
import { $, esc, LENS } from './util.js';
import { board, clearBoard, boardInfo, onBoardChange } from './board.js';
import { openPicker } from './pickers.js';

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

onBoardChange(renderBoard);

// "Tools available": collapsed by default; open/closed is remembered in this browser.
$('toolsBox').open = localStorage.getItem('scrummaster.toolsOpen') === 'on';
$('toolsBox').addEventListener('toggle', () => {
  localStorage.setItem('scrummaster.toolsOpen', $('toolsBox').open ? 'on' : 'off');
  if ($('toolsBox').open) $('toolsBox').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); // it sits at the bottom of the sidebar
});
