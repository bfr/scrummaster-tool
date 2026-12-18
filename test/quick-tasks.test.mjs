// Every quick-task button file (public/js/quick-tasks/) is complete and gives a usable prompt for every kind of board.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QUICK_TASKS, GROUPS, forBoard, ticketPrompt, tidy } from '../public/js/quick-tasks/index.js';

const BOARDS = { none: null, scrum: { id: 220, name: 'Team board', type: 'scrum' }, kanban: { id: 318, name: 'Flow', type: 'kanban' } };

test('every button has a label, a hint and a prompt, for every kind of board', () => {
  assert.ok(Object.keys(QUICK_TASKS).length > 0);
  Object.entries(QUICK_TASKS).forEach(([id, task], i) => {
    assert.match(id, /^[a-z0-9][a-z0-9-]{0,59}$/, `id "${id}": use small letters, digits and dashes`);
    assert.ok(task && typeof task === 'object', `button ${id} in QUICK_TASKS is missing (check the import)`);
    for (const [kind, board] of Object.entries(BOARDS)) {
      const t = forBoard(task, board), name = `${t.label || `button ${i + 1}`} (${kind})`;
      assert.ok(typeof t.label === 'string' && t.label.trim(), `${name}: label`);
      assert.ok(typeof t.hint === 'string' && t.hint.trim(), `${name}: hint`);
      assert.ok(GROUPS[t.group], `${name}: unknown group "${task.group}"`);
      if (t.board && !board) continue; // asks for a board instead of sending
      assert.ok(t.prompt.length > 10, `${name}: prompt`);
      assert.doesNotMatch(t.prompt, /undefined|\$\{/, `${name}: prompt has an unfilled value`);
      if (t.board) assert.match(t.prompt, new RegExp(`id ${board.id}\\b`), `${name}: board prompt should name the board id`);
      else assert.equal(typeof task.prompt, 'string', `${name}: uses the board, so it needs board: true`);
    }
  });
});

test('no two buttons share a label', () => {
  const labels = Object.values(QUICK_TASKS).map((t) => t.label);
  assert.equal(new Set(labels).size, labels.length);
});

test('prompts: lines joined with spaces, empty line = new paragraph', () => {
  assert.equal(tidy('\n    First line\n    second line.\n\n    New paragraph.'), 'First line second line.\n\nNew paragraph.');
  assert.match(ticketPrompt('ABC-1'), /^Retrieve ticket ABC-1 and summarize it/);
});
