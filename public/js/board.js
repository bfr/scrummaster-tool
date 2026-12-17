// The team's board ("Board & Ticket" in the sidebar): chosen once, remembered in this browser (localStorage) and sent
// with every chat, so the AI doesn't have to ask which board. Other modules read `board`; only this file changes it.
import { esc } from './util.js';

const BOARD_KEY = 'scrummaster.board', RECENT_BOARDS_KEY = 'scrummaster.recentBoards';
const validBoard = (b) => b && /^\d+$/.test(String(b.id)) && typeof b.name === 'string';

export let board = null; // { id, name, type, projectKey } or null
export let recentBoards = []; // the last 5 chosen boards (the board picker's start list)
try { board = JSON.parse(localStorage.getItem(BOARD_KEY)); } catch {}
try { recentBoards = (JSON.parse(localStorage.getItem(RECENT_BOARDS_KEY)) || []).filter(validBoard); } catch {}
if (!validBoard(board)) board = null;

const listeners = [];
/** Run fn whenever the board changes (the sidebar redraws the board box and the quick tasks). */
export const onBoardChange = (fn) => listeners.push(fn);

export function setBoard(b) {
  board = { id: b.id, name: b.name, type: b.type, projectKey: b.projectKey };
  localStorage.setItem(BOARD_KEY, JSON.stringify(board));
  recentBoards = [board, ...recentBoards.filter((r) => r.id !== board.id)].slice(0, 5);
  localStorage.setItem(RECENT_BOARDS_KEY, JSON.stringify(recentBoards));
  listeners.forEach((fn) => fn());
}
export function clearBoard() { // the recent-boards list is kept, so choosing it again is one click
  board = null; localStorage.removeItem(BOARD_KEY);
  listeners.forEach((fn) => fn());
}

/** "scrum · UHF (Project name) · id 220" */
export const boardInfo = (b) => `${esc(b.type || '')}${b.projectKey ? ' · ' + esc(b.projectKey) + (b.projectName ? ' (' + esc(b.projectName) + ')' : '') : ''} · id ${esc(String(b.id))}`;
