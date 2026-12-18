// ─── The quick-task buttons in the sidebar. EDIT ME. ───
// Full guide (adding, editing, writing prompts): AGENTS.md in this folder.
// Each button is its own file in this folder. To change a button's name, hint or prompt, edit its file.
// To add a button: copy a file, change it, and add it to QUICK_TASKS below with a new id (its file name). To remove one:
// take it out of the list. The list sets the default order (keep buttons of one group next to each other).
// In the app, "Edit" next to "Quick tasks" changes the order, hides buttons and renames them; that is saved in
// quick-tasks.json and never changes these files or what a button sends.
//
// Fields of a button file:
//   label   the button's name           hint   the small text under it
//   prompt  what is sent to the assistant, as if you typed it. Write it over as many lines as you like: lines are
//           joined with spaces, and an empty line starts a new paragraph.
//   board   true = the button is about the team's board. The prompt then gets the chosen board:
//           (board) => `… "${board.name}" (id ${board.id}) …`. Without a chosen board the button asks for one.
//   group   colour group (see GROUPS). Optional: board buttons are 'board', others 'help'.
//   kanban  optional { label, hint, prompt } used instead when the chosen board is a Kanban board.
import dailyStandup from './daily-standup.js';
import activeSprint from './active-sprint.js';
import backlogTop20 from './backlog-top-20.js';
import velocity from './velocity.js';
import staleIssues from './stale-issues.js';
import myOpenIssues from './my-open-issues.js';
import recentConfluence from './recent-confluence.js';
import checkConnection from './check-connection.js';
import whatCanYouDo from './what-can-you-do.js';

// id: button  (the id is saved in quick-tasks.json, so don't rename an id once people have customised their buttons)
export const QUICK_TASKS = {
  'daily-standup': dailyStandup,
  'active-sprint': activeSprint,
  'backlog-top-20': backlogTop20,
  'velocity': velocity,
  'stale-issues': staleIssues,
  'my-open-issues': myOpenIssues,
  'recent-confluence': recentConfluence,
  'check-connection': checkConnection,
  'what-can-you-do': whatCanYouDo,
};

// Colour groups: name shown as the button's tooltip. Colours are in app.css (.preset.g-board etc.).
export const GROUPS = { board: 'Your team\'s board', mine: 'Your own work', docs: 'Confluence', help: 'Help and setup' };

import { ticketPrompt as ticket } from './ticket.js';
export const ticketPrompt = (key) => tidy(ticket(key));

/** The button as it applies to this board: its Kanban variant on a Kanban board, and the prompt as plain text. */
export function forBoard(task, board) {
  const t = task.kanban && board?.type === 'kanban' ? { ...task, ...task.kanban } : task;
  const prompt = typeof t.prompt === 'function' ? (board ? t.prompt(board) : '') : t.prompt;
  return { ...t, group: GROUPS[t.group] ? t.group : t.board ? 'board' : 'help', prompt: tidy(prompt) };
}

/** Prompts are written over several indented lines: lines are joined with spaces, an empty line starts a new paragraph. */
export const tidy = (text) => String(text).trim().split(/\n\s*\n/)
  .map((para) => para.split('\n').map((l) => l.trim()).filter(Boolean).join(' ')).join('\n\n');
