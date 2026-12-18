export default {
  label: 'Backlog top 20',
  hint: 'Ranked; missing estimates',
  board: true,
  prompt: (board) => `
    Show the top 20 of the ranked backlog of board "${board.name}" (id ${board.id}) with jira_get_backlog.
    Point out issues without an estimate and issues labelled Refinement.`,
};
