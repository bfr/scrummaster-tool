// The quick-task buttons in the sidebar, and their Edit mode ("Edit" next to "Quick tasks"): drag to reorder, × to hide,
// click to rename (title and description only; the prompt stays as in the button's file), "Reset order and visibility".
// The buttons come from quick-tasks/ (files); order, hidden buttons and own titles are saved on the server in
// quick-tasks.json (GET/POST /api/quick-tasks, see server/quick-tasks.mjs). settings.json "quickTasks" decides if Edit shows.
import { $, esc, getJson, postJson } from './util.js';
import { board, onBoardChange } from './board.js';
import { openPicker } from './pickers.js';
import { send } from './chat.js';
import { QUICK_TASKS, GROUPS, forBoard } from './quick-tasks/index.js';

let layout = { access: 'view', buttons: [] }; // as saved on the server
let editing = false;

export async function loadQuickTasks() {
  const r = await getJson('/api/quick-tasks');
  if (!r.error) layout = r;
  renderQuickTasks();
}
onBoardChange(renderQuickTasks);

/** The buttons in the saved order: saved ones whose file still exists, then new button files in their default order. */
function arranged() {
  const saved = new Map(layout.buttons.map((b) => [b.id, b]));
  const ids = [...layout.buttons.map((b) => b.id).filter((id) => QUICK_TASKS[id]), ...Object.keys(QUICK_TASKS).filter((id) => !saved.has(id))];
  return ids.map((id) => {
    const s = saved.get(id) || {};
    return { id, task: QUICK_TASKS[id], visible: s.visible !== false, title: s.title?.override || null, description: s.description?.override || null };
  });
}

export function renderQuickTasks() {
  const box = $('presets');
  box.innerHTML = '';
  box.classList.toggle('editing', editing);
  $('qtEdit').hidden = layout.access !== 'edit';
  $('qtEdit').textContent = editing ? 'Done' : 'Edit';
  $('qtTools').hidden = !editing;
  let lastGroup = null;
  for (const item of arranged()) {
    if (!item.visible && !editing) continue;
    const t = forBoard(item.task, board), needsBoard = t.board && !board;
    const b = document.createElement('button');
    b.className = `preset g-${t.group}` + (t.group !== lastGroup ? ' group-start' : '') + (needsBoard && !editing ? ' needs' : '') + (item.visible ? '' : ' off');
    b.title = GROUPS[t.group]; lastGroup = t.group;
    b.dataset.id = item.id;
    b.innerHTML = `${esc(item.title || t.label)}<small>${esc(needsBoard && !editing ? 'Choose a board first' : item.description || t.hint)}</small>`;
    if (editing) {
      b.draggable = true;
      b.title = item.visible ? 'Drag to move, click to edit' : 'Hidden. Click + to show it again';
      b.insertAdjacentHTML('beforeend', `<span class="qt-x" title="${item.visible ? 'Hide this button' : 'Show this button again'}">${item.visible ? '×' : '+'}</span>`);
      b.onclick = (e) => (e.target.closest('.qt-x') ? setVisible(item.id, !item.visible) : openEditor(item.id));
    } else {
      b.onclick = () => (needsBoard ? openPicker('board') : send(t.prompt));
    }
    box.appendChild(b);
  }
}

// The prompt as text for quick-tasks.json (reference only): boards as placeholders, plus the Kanban version if there is one.
const SAMPLE = { scrum: { id: '<board id>', name: '<board name>', type: 'scrum' }, kanban: { id: '<board id>', name: '<board name>', type: 'kanban' } };
const promptOf = (task) => ({
  original: forBoard(task, SAMPLE.scrum).prompt, ...(task.kanban ? { kanban: forBoard(task, SAMPLE.kanban).prompt } : {}),
});

/** Save the layout: items in this order. The originals are taken from the button files now, so they are always current. */
async function save(items) {
  $('qtMsg').textContent = '';
  try {
    layout = await postJson('/api/quick-tasks', {
      buttons: items.map((i) => ({
        id: i.id, visible: i.visible,
        title: { original: i.task.label, override: i.title },
        description: { original: i.task.hint, override: i.description },
        prompt: promptOf(i.task),
      })),
    });
  } catch (e) { $('qtMsg').textContent = '⚠ ' + e.message; }
  renderQuickTasks();
}
const change = (id, fields) => save(arranged().map((i) => (i.id === id ? { ...i, ...fields } : i)));
const setVisible = (id, visible) => change(id, { visible });

$('qtEdit').onclick = () => { editing = !editing; renderQuickTasks(); };
$('qtReset').onclick = () => { // back to the files' order, all visible; own titles stay
  const byId = new Map(arranged().map((i) => [i.id, i]));
  save(Object.keys(QUICK_TASKS).map((id) => ({ ...byId.get(id), visible: true })));
};

// ── Drag to reorder (Edit mode). The button moves while dragging; the order is saved when it is dropped. ──
let dragged = null;
const box = $('presets');
box.addEventListener('dragstart', (e) => {
  dragged = e.target.closest('.preset');
  if (!dragged) return;
  dragged.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', dragged.dataset.id);
});
box.addEventListener('dragover', (e) => {
  if (!dragged) return;
  e.preventDefault();
  const over = e.target.closest('.preset');
  if (!over || over === dragged) return;
  const r = over.getBoundingClientRect();
  box.insertBefore(dragged, e.clientY < r.top + r.height / 2 ? over : over.nextSibling);
});
box.addEventListener('drop', (e) => e.preventDefault());
box.addEventListener('dragend', () => {
  if (!dragged) return;
  dragged.classList.remove('dragging'); dragged = null;
  const byId = new Map(arranged().map((i) => [i.id, i]));
  const order = [...box.querySelectorAll('.preset')].map((b) => b.dataset.id);
  if (order.join() !== [...byId.keys()].join()) save(order.map((id) => byId.get(id)));
});

// ── The edit pop-up: original and own title/description, "Reset to original", show/hide ──
let editingId = null;
const originalHere = (id) => forBoard(QUICK_TASKS[id], board); // the original as shown on the chosen board (Kanban variant)
function openEditor(id) {
  const item = arranged().find((i) => i.id === id), t = originalHere(id), task = item.task;
  editingId = id;
  $('qtOrigTitle').textContent = t.label;
  $('qtOrigDesc').textContent = t.hint;
  $('qtTitle').value = item.title || t.label;
  $('qtDesc').value = item.description || t.hint;
  $('qtVisible').checked = item.visible;
  // The prompt, read-only, with <board name>/<board id> placeholders (the Kanban version when a Kanban board is chosen).
  $('qtPrompt').value = forBoard(task, board?.type === 'kanban' ? SAMPLE.kanban : SAMPLE.scrum).prompt;
  $('qtPromptFile').textContent = `public/js/quick-tasks/${id}.js`;
  // Buttons with a Kanban variant: name the other board type's original too.
  const other = board?.type === 'kanban' ? { kind: 'other boards', label: task.label, hint: task.hint } : { kind: 'Kanban boards', ...task.kanban };
  $('qtKanban').hidden = !task.kanban;
  $('qtKanban').textContent = task.kanban ? `On ${other.kind} the original is "${other.label}" (${other.hint}). Your own title and description are used on every board.` : '';
  $('qtDlg').showModal();
  $('qtTitle').focus();
}
$('qtOriginal').onclick = () => {
  const t = originalHere(editingId);
  $('qtTitle').value = t.label; $('qtDesc').value = t.hint;
};
$('qtCancel').onclick = () => $('qtDlg').close();
$('qtSave').onclick = () => {
  const t = originalHere(editingId);
  const own = (v, original) => (v.trim() && v.trim() !== original ? v.trim() : null); // same as the original = no override
  change(editingId, { title: own($('qtTitle').value, t.label), description: own($('qtDesc').value, t.hint), visible: $('qtVisible').checked });
  $('qtDlg').close();
};
$('qtDlg').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') $('qtSave').click(); });
