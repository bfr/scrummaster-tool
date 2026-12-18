// The quick-task buttons' layout, as changed with "Edit" next to "Quick tasks" in the sidebar: order, hidden buttons and
// your own titles/descriptions. Saved in quick-tasks.json (git-ignored). The buttons themselves (and their prompts) are
// the files in public/js/quick-tasks/; this file never changes what a button sends.
// quick-tasks.json: { buttons: [...] } in order; each button:
//   { "id": "velocity", "visible": true,
//     "title":       { "original": "Velocity", "override": null },          (override null = use the original)
//     "description": { "original": "Last sprints and next commitment", "override": "My text" },
//     "prompt":      { "original": "What is the velocity of board \"<board name>\" …", "kanban"?: "…" } }  (reference only)
// The page sends the whole layout with the originals taken from the button files, so they are refreshed on every save.
// Whether the layout may be changed: settings.json "quickTasks".
import { writeFile } from 'node:fs/promises';
import { inRoot, readJson, httpError } from './config.mjs';
import { accessOf } from './settings.mjs';

const FILE = inRoot('quick-tasks.json');
const ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
const MAX = { title: 60, description: 120, prompt: 5000 };

/** GET /api/quick-tasks: { access, buttons } in the quick-tasks.json shape above. */
export async function quickTaskLayout() {
  const access = accessOf('quickTasks');
  if (access === 'hidden') return { access, buttons: [] }; // "hidden": the page shows the buttons as in the files
  const saved = await readJson(FILE);
  return { access, buttons: Array.isArray(saved.buttons) ? saved.buttons.filter((b) => ID.test(b?.id)).map(upgrade) : [] };
}
// Files saved before 2026-12-18 had original: { title, description, prompt, kanbanPrompt } and title/description as plain text.
const upgrade = (b) => (b.original && typeof b.title !== 'object' ? {
  id: b.id, visible: b.visible,
  title: { original: b.original.title ?? null, override: b.title ?? null },
  description: { original: b.original.description ?? null, override: b.description ?? null },
  prompt: { original: b.original.prompt ?? null, ...(b.original.kanbanPrompt ? { kanban: b.original.kanbanPrompt } : {}) },
} : b);

const text = (v, field, id) => {
  if (v === null || v === undefined || v === '') return null; // null = use the original
  if (typeof v !== 'string' || v.trim().length > MAX[field]) throw httpError(400, `${id}: the ${field} must be text of at most ${MAX[field]} characters`);
  return v.trim() || null;
};

/** POST /api/quick-tasks { buttons: [...] } in the new order. */
export async function saveQuickTaskLayout(body) {
  if (accessOf('quickTasks') !== 'edit') throw httpError(403, 'Editing the quick tasks is turned off in settings.json');
  const list = body?.buttons;
  if (!Array.isArray(list) || list.length > 100) throw httpError(400, 'buttons must be a list');
  const seen = new Set();
  const buttons = list.map((b) => {
    if (!ID.test(b?.id ?? '') || seen.has(b.id)) throw httpError(400, 'Each button needs its own id');
    seen.add(b.id);
    return {
      id: b.id,
      visible: b.visible !== false,
      title: { original: text(b.title?.original, 'title', b.id), override: text(b.title?.override, 'title', b.id) },
      description: { original: text(b.description?.original, 'description', b.id), override: text(b.description?.override, 'description', b.id) },
      // The prompt is stored for reference only (the button sends the one in its file); boards appear as <board name>/<board id>.
      prompt: {
        original: text(b.prompt?.original, 'prompt', b.id),
        ...(b.prompt?.kanban ? { kanban: text(b.prompt.kanban, 'prompt', b.id) } : {}),
      },
    };
  });
  const out = { _comment: 'Quick-task buttons in order. Edited in the app: visible, and title/description override (null = the original). Originals and prompts are a copy of the button files for reference: change prompts in public/js/quick-tasks/. See server/quick-tasks.mjs.', buttons };
  await writeFile(FILE, JSON.stringify(out, null, 2) + '\n');
  return { access: 'edit', buttons };
}
