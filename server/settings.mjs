// Server settings (⚙ Settings → "Server"): the system prompt and "Allow changes to Jira and Confluence".
// settings.json (optional, edited by hand, git-ignored; see settings.example.json) decides what the app's Settings may do:
//   { "systemPrompt": "edit" | "view" | "hidden", "allowWriteTools": "edit" | "view" | "hidden", "quickTasks": … }
// "edit" = shown and changeable in the app, "view" = shown read-only, "hidden" = not shown. Missing file/key = "view".
// Values changed in the app are saved in .local-settings.json (git-ignored) and only count while access is "edit".
// Read once at startup: restart the app after editing settings.json.
// The server enforces "edit" itself (saveServerSettings): never let the browser decide.
import { writeFile } from 'node:fs/promises';
import { inRoot, readJson, httpError, ENV_ALLOW_WRITE } from './config.mjs';
import { SYSTEM_PROMPT } from './prompts.mjs';

const ACCESS_FILE = inRoot('settings.json'), VALUES_FILE = inRoot('.local-settings.json');
const SETTING_KEYS = ['systemPrompt', 'allowWriteTools', 'quickTasks'];
const access = {};
let saved = {};

export async function loadServerSettings() {
  const a = await readJson(ACCESS_FILE);
  for (const k of SETTING_KEYS) access[k] = ['edit', 'view', 'hidden'].includes(a[k]) ? a[k] : 'view';
  saved = await readJson(VALUES_FILE);
}
/** 'edit', 'view' or 'hidden' for one setting (quickTasks: may the quick-task buttons be reordered, renamed and hidden?). */
export const accessOf = (key) => access[key];

// Effective values: an app-saved value counts only where the app may edit it; otherwise .env / the built-in prompt.
export const systemPrompt = () => (access.systemPrompt === 'edit' && typeof saved.systemPrompt === 'string' && saved.systemPrompt.trim() ? saved.systemPrompt : SYSTEM_PROMPT);
export const allowWrite = () => (access.allowWriteTools === 'edit' && typeof saved.allowWriteTools === 'boolean' ? saved.allowWriteTools : ENV_ALLOW_WRITE);

/** What GET /api/settings shows (hidden settings are left out). */
export function settingsView() {
  const out = {};
  if (access.systemPrompt !== 'hidden') out.systemPrompt = { access: access.systemPrompt, value: systemPrompt(), isDefault: systemPrompt() === SYSTEM_PROMPT };
  if (access.allowWriteTools !== 'hidden') out.allowWriteTools = { access: access.allowWriteTools, value: allowWrite() };
  return out;
}

/** Save changes from the app. Returns true when write access changed (the caller then restarts the MCP). */
export async function saveServerSettings(body) {
  const next = { ...saved };
  if ('systemPrompt' in body) {
    if (access.systemPrompt !== 'edit') throw httpError(403, 'Editing the system prompt is turned off in settings.json');
    const v = body.systemPrompt;
    if (v === null) delete next.systemPrompt; // Reset to default
    else if (typeof v === 'string' && v.trim() && v.length <= 50000) next.systemPrompt = v;
    else throw httpError(400, 'The system prompt must be text (1-50,000 characters)');
  }
  if ('allowWriteTools' in body) {
    if (access.allowWriteTools !== 'edit') throw httpError(403, 'Changing write access is turned off in settings.json');
    if (typeof body.allowWriteTools !== 'boolean') throw httpError(400, 'allowWriteTools must be true or false');
    next.allowWriteTools = body.allowWriteTools;
  }
  const writeBefore = allowWrite();
  await writeFile(VALUES_FILE, JSON.stringify(next, null, 2) + '\n');
  saved = next;
  return allowWrite() !== writeBefore;
}
