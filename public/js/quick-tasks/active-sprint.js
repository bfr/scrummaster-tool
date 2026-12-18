export default {
  label: 'Active sprint',
  hint: 'Goal, progress and risks',
  board: true,
  prompt: (board) => `
    Give me an overview of the active sprint of board "${board.name}" (id ${board.id}):
    goal, dates, progress by status with story points, and anything that looks stuck or at risk.`,

  // Kanban boards have no sprints: there the button becomes "Board overview".
  kanban: {
    label: 'Board overview',
    hint: 'Open work by status and risks',
    prompt: (board) => `
      Give me an overview of Kanban board "${board.name}" (id ${board.id}):
      its open work by status, and anything that looks stuck or at risk.`,
  },
};
