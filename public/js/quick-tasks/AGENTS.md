# Quick-task buttons: how to add, edit and remove them

Guide for AI coding agents (Claude, Codex…) and people. The buttons are the "Quick tasks" in the app's sidebar. Each one sends
a fixed prompt to the assistant, as if the user had typed it. Usually the user asks in plain words ("add a button that lists
unassigned bugs", "make the stand-up shorter"): make the change, then say in plain words what the button now does.

## The files in this folder
- One file per button, e.g. `velocity.js`. The file name is the button's **id**.
- `index.js`: the `QUICK_TASKS` list (id → button; the list order is the default order), the colour `GROUPS`, and the
  helpers that turn a button into what is shown and sent (`forBoard()`, `tidy()`). Read the comment at its top.
- `ticket.js`: not a button. It's the prompt sent when the user picks a ticket in the sidebar's "Look up a ticket".

## A button file
```js
export default {
  label: 'Velocity',                          // the button's title (keep it short: 1-3 words)
  hint: 'Last sprints and next commitment',   // the small text under it (a few words)
  board: true,                                // the button is about the team's chosen board
  prompt: (board) => `
    What is the velocity of board "${board.name}" (id ${board.id}) over the last 6 sprints,
    and what should we commit to in the next sprint?`,
};
```
- `prompt` is plain text, written over as many lines as you like: the lines are joined with spaces, and an empty line
  starts a new paragraph.
- **About the board:** set `board: true` and make `prompt` a function of `board` (`board.name`, `board.id`, `board.type`,
  `board.projectKey`). Without a chosen board the button asks the user to choose one. Without `board: true`, `prompt` is a
  plain string (template text in backticks or quotes).
- `group` (optional): the colour. `board` purple, `mine` teal (the user's own work), `docs` sky blue (Confluence), `help`
  grey. Default: `board` for board buttons, `help` for the rest. A new group needs an entry in `GROUPS` (`index.js`) and a
  colour in `public/app.css` (`.preset.g-<name>`).
- `kanban` (optional): `{ label, hint, prompt }` used instead on Kanban boards, which have no sprints. See `active-sprint.js`.
  Any other condition (different text for some boards etc.) needs new code in `forBoard()` in `index.js`: keep it rare.

## Add a button
1. Copy the most similar file to a new name (small letters, digits and dashes, e.g. `unassigned-bugs.js`) and change it.
2. In `index.js`: import it and add it to `QUICK_TASKS` with that name as the id, where it belongs in the order. Keep buttons
   of one group next to each other.

## Edit a button
Change its file. The title and description in the file are the **originals**: users may have renamed a button in the app
(saved in `quick-tasks.json`), in which case they keep seeing their own title. Prompts can only be changed in the file.

## Remove or reorder buttons
- Remove: take its line (and import) out of `index.js` and delete its file.
- Reorder: move its line in `QUICK_TASKS`. This is the default order; users who reordered buttons in the app keep their own
  order, and new buttons appear after their saved ones.
- Don't rename an existing id (file name): people's saved order, hidden buttons and titles in `quick-tasks.json` refer to it.

## Writing good prompts
- Say what to show and how briefly, e.g. "top 20", "Keep it short", "Show title, space and link". The answer layouts
  (tables, kanban boards, progress bars) are set in the system prompt (`server/prompts.mjs`, STANDARD LAYOUTS), not here.
- Name the board as `"${board.name}" (id ${board.id})` so the AI uses that board. Naming a tool (e.g. `jira_recent_changes`,
  `jira_get_backlog`) makes the AI pick it reliably; the tools are listed under "Tools available" in the sidebar.
- Keep buttons general: no project keys, people, epics or page ids. The app is used by different teams.

## What the app adds on top (no need to change these)
- "Edit" next to "Quick tasks" lets users reorder, rename (title and description only) and hide buttons, saved in
  `quick-tasks.json` in the app folder. The edit pop-up shows the prompt read-only and tells users to ask an AI to change it.
- That file also keeps a copy of each button's original title, description and prompt for reference; it is refreshed when the
  user saves, so don't edit it to change a button.

## Check your change
- `npm test` (`test/quick-tasks.test.mjs` checks every button: title, hint, group, a prompt for every kind of board).
- No restart needed: refresh the page, click the button and check that it sends what you meant.
