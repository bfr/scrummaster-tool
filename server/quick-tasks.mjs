// The quick-task buttons' layout, as changed with "Edit" next to "Quick tasks" in the sidebar: order, hidden buttons and
// your own titles/descriptions. Saved in quick-tasks.json (git-ignored). The buttons themselves (and their prompts) are
// the files in public/js/quick-tasks/; this file never changes what a button sends.
// The page sends the whole layout, including each button's current original title/description from its file, so the
// stored originals (title, description and the prompt, for reference only) are refreshed on every save. Whether the layout may be changed: settings.json "quickTasks".
import { writeFile } from 'node:fs/promises';
import { inRoot, readJson, httpError } from './config.mjs';
import { accessOf } from './settings.mjs';

const FILE = inRoot('quick-tasks.json');
const ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
const MAX = { title: 60, description: 120, prompt: 5000 };

/** GET /api/quick-tasks: { access, buttons: [{ id, visible, original: { title, description, prompt, kanbanPrompt? }, title, description }] }. */
export async function quickTaskLayout() {
  const access = accessOf('quickTasks');
  if (access === 'hidden') return { access, buttons: [] }; // "hidden": the page shows the buttons as in the files
  const saved = await readJson(FILE);
  return { access, buttons: Array.isArray(saved.buttons) ? saved.buttons.filter((b) => ID.test(b?.id)) : [] };
}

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
      original: {
        title: text(b.original?.title, 'title', b.id), description: text(b.original?.description, 'description', b.id),
        // The prompt is stored for reference only (the button sends the one in its file); boards appear as <board name>/<board id>.
        prompt: text(b.original?.prompt, 'prompt', b.id),
        ...(b.original?.kanbanPrompt ? { kanbanPrompt: text(b.original.kanbanPrompt, 'prompt', b.id) } : {}),
      },
      title: text(b.title, 'title', b.id),
      description: text(b.description, 'description', b.id),
    };
  });
  const out = { _comment: 'Quick-task buttons: order, visible, your own title/description (null = original). Edited in the app; prompts are only a copy for reference: change them in public/js/quick-tasks/. See server/quick-tasks.mjs.', buttons };
  await writeFile(FILE, JSON.stringify(out, null, 2) + '\n');
  return { access: 'edit', buttons };
}
