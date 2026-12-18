export default {
  label: 'Daily stand-up',
  hint: 'What changed since the last working day',
  board: true,
  prompt: (board) => `
    Prepare our daily stand-up for board "${board.name}" (id ${board.id}).
    Use jira_recent_changes for this board.
    Summarise by person: what moved forward, what is new, what is flagged or blocked.
    Then point out anything that looks stuck. Keep it short.`,
};
