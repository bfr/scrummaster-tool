export default {
  label: 'Stale issues',
  hint: 'In progress, no update in 5 days',
  board: true,
  prompt: (board) => `
    Which issues on board "${board.name}" (id ${board.id}) (its active sprint, if it has one)
    are in progress but have not been updated in the last 5 days?`,
};
