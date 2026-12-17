// The model controls in the header: the model dropdown (with the EU data-zone badge), the reasoning level, and the
// "Refresh models and regions" dialog. See server/models.mjs (model list, az check) and server/azure.mjs (reasoning probe).
import { $, esc, banner, hideBanner } from './util.js';
import { setting } from './settings.js';

let modelInfo = {}; // deployment id → { dataZone, region, sku, verified }
// Last used model / reasoning level (used when ⚙ Settings → "Remember model and reasoning level" is on).
const LAST_MODEL_KEY = 'scrummaster.lastModel', LAST_EFFORT_KEY = 'scrummaster.lastEffort';
$('effort').addEventListener('change', () => localStorage.setItem(LAST_EFFORT_KEY, $('effort').value));

// Enable only the reasoning levels the selected deployment accepts (probed by the server).
let reasoningReq = 0;
async function updateReasoning() {
  const sel = $('effort'), model = $('model').value, req = ++reasoningReq;
  if (!model) return;
  sel.disabled = true; sel.title = 'Checking which reasoning levels this model supports…';
  const r = await fetch('/api/reasoning?model=' + encodeURIComponent(model)).then((x) => x.json()).catch(() => null);
  if (req !== reasoningReq) return; // user switched model meanwhile
  const levels = r?.levels;
  [...sel.options].forEach((o) => { o.disabled = !!levels && o.value !== 'default' && !levels.includes(o.value); });
  if (levels && !levels.length) { sel.value = 'default'; sel.disabled = true; sel.title = 'This model does not support reasoning levels'; return; }
  const lastEffort = setting('setRemember') && localStorage.getItem(LAST_EFFORT_KEY);
  if (lastEffort && [...sel.options].some((o) => o.value === lastEffort && !o.disabled)) sel.value = lastEffort;
  if (sel.selectedOptions[0]?.disabled) sel.value = 'default';
  sel.disabled = false; sel.title = levels ? 'Greyed-out levels are not supported by this model' : 'Could not check supported levels';
}

function updateZone() {
  const m = modelInfo[$('model').value]; const z = $('zone');
  if (!m) { z.className = 'ctl'; z.textContent = ''; return; }
  $('model').style.borderColor = m.dataZone ? 'var(--ok)' : 'var(--warn)';
  z.className = 'ctl zone ' + (m.dataZone ? 'eu' : 'warn');
  z.textContent = m.dataZone ? '🇪🇺 ' + (m.region || 'EU data zone') : '⚠ ' + (m.region || 'not confirmed EU');
  z.title = (m.verified ? `Verified with az: SKU ${m.sku}. ` : 'Not verified (built-in list). ') + (m.dataZone ? 'Data is processed within the EU.' : 'Data may be processed outside the EU. Avoid personal data.');
}

export async function loadModels(keep) {
  try {
    const m = await fetch('/api/models').then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error); return j; });
    modelInfo = Object.fromEntries(m.models.map((x) => [x.id, x]));
    $('model').innerHTML = m.models.map((x) => `<option value="${esc(x.id)}" title="${esc((x.region || '') + (x.sku ? ' · ' + x.sku : ''))}">${x.dataZone ? '🇪🇺' : '⚠️'}  ${esc(x.id)}</option>`).join('');
    $('model').onchange = () => { localStorage.setItem(LAST_MODEL_KEY, $('model').value); updateZone(); updateReasoning(); };
    const st = await fetch('/api/status').then((r) => r.json());
    const last = setting('setRemember') && localStorage.getItem(LAST_MODEL_KEY);
    if (keep && modelInfo[keep]) $('model').value = keep;
    else if (last && modelInfo[last]) $('model').value = last;
    else if (st.defaultModel && modelInfo[st.defaultModel]) $('model').value = st.defaultModel;
    $('refreshModels').dataset.tip = 'Refresh models and regions\n' + (m.verifiedAt ? `✓ Regions verified with az on ${new Date(m.verifiedAt).toLocaleString()}` : 'Regions not verified: using the built-in list of EU deployments.') + '\nClick to reload from the API or check with the Azure CLI.';
    updateZone(); updateReasoning();
    if (m.warning) banner(m.warning);
  } catch (e) { $('model').innerHTML = '<option value="">unavailable</option>'; banner('Could not load models: ' + e.message); }
}

const dlg = $('refreshDlg');
async function doRefresh(source) {
  $('optApi').disabled = $('optAz').disabled = true; $('dlgMsg').textContent = 'Asking Azure…';
  try {
    const r = await fetch('/api/models/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ source }) });
    const j = await r.json(); if (!r.ok) throw new Error(j.error);
    hideBanner(); await loadModels($('model').value);
    const n = Object.keys(modelInfo).length;
    $('dlgMsg').textContent = source === 'az'
      ? `✓ Checked ${j.count} deployments with az. ${n} are chat models and are shown in the list; the rest (embeddings, Claude, other APIs) can't be used in this chat.`
      : `✓ Done: ${n} chat models loaded.`;
  } catch (e) { $('dlgMsg').textContent = '⚠ ' + e.message; }
  $('optApi').disabled = false; await checkAz();
}
async function checkAz() {
  const s = await fetch('/api/az/status').then((r) => r.json()).catch(() => ({}));
  const ok = s.installed && s.signedIn;
  $('optAz').disabled = !ok;
  $('azHint').textContent = ok ? `Reads each deployment's real SKU, so the EU / global status is verified. Signed in as ${s.user || 'your az account'}; needs read access to the Foundry resource.`
    : s.installed ? 'Not signed in. Run "az login" in a terminal, then reopen this dialog.' : 'Not available: the Azure CLI (az) is not installed on this computer.';
}
$('refreshModels').onclick = () => { $('dlgMsg').textContent = ''; dlg.showModal(); checkAz(); };
$('optApi').onclick = () => doRefresh('api');
$('optAz').onclick = () => doRefresh('az');
$('dlgClose').onclick = () => dlg.close();
dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
