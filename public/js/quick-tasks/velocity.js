export default {
  label: 'Velocity',
  hint: 'Last sprints and next commitment',
  board: true,
  prompt: (board) => `
    What is the velocity of board "${board.name}" (id ${board.id}) over the last 6 sprints,
    and what should we commit to in the next sprint?`,
};
