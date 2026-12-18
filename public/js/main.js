// Start of the page's JavaScript (loaded by index.html). Each module sets up its own part of the page when imported:
//   quick-tasks/ EDIT ME: quick-task buttons          chat.js      sending questions, streamed answers, approvals
//   format.js    how answers look (Markdown, kanban)   sidebar.js   board box, tools list
//   quick-tasks-ui.js  the quick-task buttons and their Edit mode (order, hide, rename)
//   board.js     the chosen board (localStorage)       pickers.js   "Choose your board" / "Find a ticket" pop-up
//   issue.js     ticket window (click a kanban card)   settings.js  ⚙ Settings dialog
//   models.js    model + reasoning level, refresh      usage.js     Usage window (tokens and costs)
//   status.js    MCP status, tool list, banners        util.js      small shared helpers
import './settings.js';
import './issue.js';
import './usage.js';
import { showEmpty } from './chat.js';
import { renderBoard } from './sidebar.js';
import { loadQuickTasks } from './quick-tasks-ui.js';
import { refreshMcpStatus } from './status.js';
import { loadModels } from './models.js';

renderBoard();
showEmpty();
await loadQuickTasks();
await refreshMcpStatus();
await loadModels();
