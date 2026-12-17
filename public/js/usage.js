// The Usage window (header button): tokens and costs per model for today / this month / all time.
// The server keeps the log (usage.jsonl) and the prices (model-prices.json); see server/usage.mjs.
import { $, esc, getJson, money, num } from './util.js';

let usageData = null;
async function openUsage() {
  $('usageBody').innerHTML = '<p class="muted">Loading…</p>'; $('usageNotes').textContent = '';
  if (!$('usageDlg').open) $('usageDlg').showModal();
  usageData = await getJson('/api/usage');
  renderUsage();
}
function renderUsage() {
  const d = usageData;
  if (!d || d.error) { $('usageBody').innerHTML = `<p class="muted">⚠ ${esc(d?.error || 'No data')}</p>`; return; }
  const period = document.querySelector('input[name="usagePeriod"]:checked').value;
  const p = d.periods[period], cur = d.currency;
  const cost = (m) => (m.priced === false ? '<span class="muted" title="No price in model-prices.json">no price</span>' : esc(money(m.cost, cur)));
  const writes = p.total.cacheWrite > 0; // the "cache writes" column only when some model reported them
  const row = (m, name) => `<td>${name}</td><td>${num(m.calls)}</td><td>${num(m.input)}</td><td>${num(m.cached)}</td>`
    + (writes ? `<td>${num(m.cacheWrite || 0)}</td>` : '') + `<td>${num(m.output)}</td><td>${cost(m)}</td>`;
  $('usageBody').innerHTML = !p.models.length ? '<p class="muted">No model calls in this period.</p>'
    : `<p class="big">${esc(money(p.total.cost, cur))} <small>${num(p.total.input + p.total.output)} tokens in ${num(p.total.calls)} model calls</small></p>`
      + '<table><thead><tr><th>Model</th><th>Calls</th><th>Input</th><th title="Read from the prompt cache (cheaper)">of which cached</th>' + (writes ? '<th title="Written to the prompt cache (some models charge extra)">cache writes</th>' : '') + '<th>Output</th><th>Cost</th></tr></thead><tbody>'
      + p.models.map((m) => `<tr>${row(m, esc(m.model))}</tr>`).join('') + '</tbody>'
      + (p.models.length > 1 ? `<tfoot><tr>${row(p.total, 'Total')}</tr></tfoot>` : '') + '</table>';
  $('usageNotes').innerHTML = [
    p.unpriced.length ? `⚠ No price for ${esc(p.unpriced.join(', '))}: the total leaves ${p.unpriced.length === 1 ? 'it' : 'them'} out.` : '',
    `Prices per 1M tokens from model-prices.json${d.checked ? ` (checked ${esc(d.checked)}` + (d.source ? `, <a href="${esc(d.source)}" target="_blank" rel="noopener">Azure price list</a>` : '') + ')' : ''}, in ${esc(cur)}. ${d.notes.map(esc).join(' ')}`,
    'Each answer is usually several model calls (one per tool round). Output includes reasoning tokens. Logged since '
      + (d.since ? esc(new Date(d.since).toLocaleDateString('en-GB')) : 'now') + ' in usage.jsonl on this computer.',
  ].filter(Boolean).map((x) => `<p>${x}</p>`).join('');
}
$('openUsage').onclick = openUsage;
$('usageClose').onclick = () => $('usageDlg').close();
document.querySelectorAll('input[name="usagePeriod"]').forEach((r) => { r.onchange = renderUsage; });
