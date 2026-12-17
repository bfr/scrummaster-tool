// ─── EDIT ME: the quick-task buttons in the sidebar. `prompt` is sent to the assistant as-is. ───
// board: true = needs the board chosen under "Board & Ticket"; then `prompt` is a function that gets that board.
// group (optional) picks the button's colour, see PRESET_GROUPS: board buttons default to 'board', others to 'help'.
// Keep buttons of one group next to each other. label/hint may also be functions of the board.
export const PRESET_GROUPS = { board: 'Your team\'s board', mine: 'Your own work', docs: 'Confluence', help: 'Help and setup' };
export const PRESETS = [
  { label: 'Daily stand-up', hint: 'What changed since the last working day', board: true,
    prompt: (b) => `Prepare our daily stand-up for board "${b.name}" (id ${b.id}). Use jira_recent_changes for this board. Summarise by person: what moved forward, what is new, what is flagged or blocked. Then point out anything that looks stuck. Keep it short.` },
  // On a Kanban board (no sprints) this button becomes "Board overview".
  { label: (b) => (b?.type === 'kanban' ? 'Board overview' : 'Active sprint'),
    hint: (b) => (b?.type === 'kanban' ? 'Open work by status and risks' : 'Goal, progress and risks'), board: true,
    prompt: (b) => (b.type === 'kanban'
      ? `Give me an overview of Kanban board "${b.name}" (id ${b.id}): its open work by status, and anything that looks stuck or at risk.`
      : `Give me an overview of the active sprint of board "${b.name}" (id ${b.id}): goal, dates, progress by status with story points, and anything that looks stuck or at risk.`) },
  { label: 'Backlog top 20', hint: 'Ranked; missing estimates', board: true,
    prompt: (b) => `Show the top 20 of the ranked backlog of board "${b.name}" (id ${b.id}) with jira_get_backlog. Point out issues without an estimate and issues labelled Refinement.` },
  { label: 'Velocity', hint: 'Last sprints and next commitment', board: true,
    prompt: (b) => `What is the velocity of board "${b.name}" (id ${b.id}) over the last 6 sprints, and what should we commit to in the next sprint?` },
  { label: 'Stale issues', hint: 'In progress, no update in 5 days', board: true,
    prompt: (b) => `Which issues on board "${b.name}" (id ${b.id}) (its active sprint, if it has one) are in progress but have not been updated in the last 5 days?` },
  { label: 'My open issues', hint: 'Assigned to me, not done', group: 'mine', prompt: 'List my unresolved Jira issues (assignee = currentUser()), most recently updated first.' },
  { label: 'Recent Confluence', hint: 'Pages changed this week', group: 'docs', prompt: 'Which Confluence pages were changed in the last 7 days? Show title, space and link.' },
  { label: 'Check connection', hint: 'Which Atlassian account is used', prompt: 'Check the Atlassian connection and tell me which account and site you use.' },
  { label: 'What can you do?', hint: 'List tools and examples', prompt: 'What tools do you have and what can I ask you?' },
];
// Ticket button prompt. Change it to fetch whatever you need.
export const ticketPrompt = (id) => `Retrieve ticket ${id} and summarize it: status, assignee, epic, story points and what is left to do.`;
