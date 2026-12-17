// The ⚙ Settings dialog. Two parts:
//  - This browser's settings (SETTINGS below), stored in localStorage. Read one anywhere with setting('setLang').
//  - "Server": the system prompt and "Allow changes to Jira and Confluence". What may be changed is decided on the
//    server (settings.json; see server/settings.mjs); "view" = shown read-only.
import { $ } from './util.js';
import { renderAnswer } from './format.js';
import { refreshMcpStatus } from './status.js';

// Each entry: the input's id, localStorage key, default, what to do when it changes (also once at start-up).
// Checkboxes store 'on'/'off', selects their value. Add the input to #settingsDlg in index.html.
const SETTINGS = [
  // Rich formatting off = answers as plain text (good for copy-pasting).
  { id: 'rich', key: 'scrummaster.rich', def: true, apply: () => document.querySelectorAll('.msg.assistant[data-raw]').forEach(renderAnswer) },
  { id: 'setLang', key: 'scrummaster.lang', def: 'auto', apply: () => {} }, // sent with each chat (server adds it to the prompt)
  { id: 'setChoices', key: 'scrummaster.choices', def: true, apply: (on) => document.body.classList.toggle('hide-choices', !on) },
  { id: 'setTools', key: 'scrummaster.tools', def: true, apply: (on) => document.body.classList.toggle('hide-tools', !on) },
  { id: 'setRemember', key: 'scrummaster.remember', def: true, apply: () => {} }, // used by js/models.js
  { id: 'setTheme', key: 'scrummaster.theme', def: 'system', apply: (v) => {
    document.documentElement.classList.toggle('theme-light', v === 'light'); document.documentElement.classList.toggle('theme-dark', v === 'dark'); } },
  { id: 'setDebugRaw', key: 'scrummaster.debugRaw', def: false, apply: (on) => document.body.classList.toggle('debug-raw', on) },
];
export const setting = (id) => { const el = $(id); return el.type === 'checkbox' ? el.checked : el.value; };
for (const st of SETTINGS) {
  const el = $(st.id), saved = localStorage.getItem(st.key), box = el.type === 'checkbox';
  if (box) el.checked = saved === null ? st.def : saved === 'on'; else el.value = saved ?? st.def;
  if (!box && el.selectedIndex < 0) el.value = st.def;
  st.apply(setting(st.id));
  el.onchange = () => { localStorage.setItem(st.key, box ? (el.checked ? 'on' : 'off') : el.value); st.apply(setting(st.id)); };
}
$('openSettings').onclick = () => { $('settingsDlg').showModal(); loadServerSettings(); };
$('settingsClose').onclick = () => $('settingsDlg').close();

// ── Server part ──
const LOCKED = '<span class="lock">🔒 view only (settings.json)</span>';
function showServerSettings(st) {
  $('srvWriteRow').hidden = !st.allowWriteTools; $('srvPromptRow').hidden = !st.systemPrompt;
  $('serverSettings').hidden = !st.allowWriteTools && !st.systemPrompt;
  if (st.allowWriteTools) {
    const w = st.allowWriteTools, title = $('srvWrite').nextElementSibling.querySelector('b');
    $('srvWrite').checked = w.value; $('srvWrite').disabled = w.access !== 'edit';
    title.innerHTML = 'Allow changes to Jira and Confluence' + (w.access !== 'edit' ? LOCKED : '');
  }
  if (st.systemPrompt) {
    const p = st.systemPrompt, title = $('srvPromptRow').querySelector('b');
    $('srvPrompt').value = p.value; $('srvPrompt').readOnly = p.access !== 'edit';
    $('srvPromptActions').hidden = p.access !== 'edit'; $('srvPromptReset').disabled = p.isDefault;
    title.innerHTML = 'System prompt' + (p.isDefault ? ' <span class="lock">default</span>' : ' <span class="lock">edited</span>') + (p.access !== 'edit' ? LOCKED : '');
  }
}
async function loadServerSettings() {
  $('srvMsg').textContent = '';
  try { showServerSettings(await fetch('/api/settings').then((r) => r.json())); }
  catch (e) { $('srvMsg').textContent = 'Could not load server settings: ' + e.message; }
}
async function saveServerSetting(change, busyText, doneText) {
  $('srvMsg').textContent = busyText;
  try {
    const r = await fetch('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(change) });
    const j = await r.json(); if (!r.ok) throw new Error(j.error);
    showServerSettings(j); $('srvMsg').textContent = doneText;
  } catch (e) { $('srvMsg').textContent = '⚠ ' + e.message; loadServerSettings(); }
}
$('srvWrite').onchange = async () => {
  const on = $('srvWrite').checked;
  await saveServerSetting({ allowWriteTools: on }, 'Restarting the Atlassian connection…',
    on ? '⚠ Changes allowed: the AI can now propose changes; each one waits for your Approve.' : 'Read-only again: the AI can no longer change anything.');
  refreshMcpStatus();
};
$('srvPromptSave').onclick = () => saveServerSetting({ systemPrompt: $('srvPrompt').value }, 'Saving…', 'Saved. New chats and messages use it.');
$('srvPromptReset').onclick = () => saveServerSetting({ systemPrompt: null }, 'Resetting…', 'Back to the default prompt.');
