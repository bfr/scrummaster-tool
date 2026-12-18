// The sidebar: the board box ("Board & Ticket"), the quick-task buttons (from quick-tasks/) and the "Tools available" list.
// (The ticket row is in pickers.js, the tool list's content in status.js.)
import { $, esc, LENS } from './util.js';
import { board, clearBoard, boardInfo, onBoardChange } from './board.js';
import { openPicker } from './pickers.js';
import { send } from './chat.js';
import { QUICK_TASKS, GROUPS, forBoard } from './quick-tasks/index.js';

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

export function renderQuickTasks() {
  $('presets').innerHTML = '';
  let lastGroup = null;
  QUICK_TASKS.forEach((task) => {
    const t = forBoard(task, board), needsBoard = t.board && !board;
    const b = document.createElement('button');
    b.className = `preset g-${t.group}` + (t.group !== lastGroup ? ' group-start' : '') + (needsBoard ? ' needs' : '');
    b.title = GROUPS[t.group]; lastGroup = t.group;
    b.innerHTML = `${esc(t.label)}<small>${esc(needsBoard ? 'Choose a board first' : t.hint)}</small>`;
    b.onclick = () => (needsBoard ? openPicker('board') : send(t.prompt));
    $('presets').appendChild(b);
  });
}
onBoardChange(() => { renderBoard(); renderQuickTasks(); });

// "Tools available": collapsed by default; open/closed is remembered in this browser.
$('toolsBox').open = localStorage.getItem('scrummaster.toolsOpen') === 'on';
$('toolsBox').addEventListener('toggle', () => {
  localStorage.setItem('scrummaster.toolsOpen', $('toolsBox').open ? 'on' : 'off');
  if ($('toolsBox').open) $('toolsBox').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); // it sits at the bottom of the sidebar
});
