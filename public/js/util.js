// Small helpers used everywhere on the page.

export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** GET JSON; on failure returns { error } instead of throwing. */
export const getJson = (url) => fetch(url)
  .then(async (r) => { const j = await r.json().catch(() => ({})); return r.ok ? j : { error: j.error || r.statusText }; })
  .catch((e) => ({ error: e.message }));
/** POST JSON; throws an Error with the server's message when the answer is not OK. */
export async function postJson(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || r.statusText), { data: j });
  return j;
}

export const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

export const money = (v, cur = 'EUR') => { // small amounts keep 4 decimals so a single answer isn't shown as 0.00
  const digits = Math.abs(v) < 0.01 ? 4 : 2;
  try { return new Intl.NumberFormat('en-GB', { style: 'currency', currency: cur, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v); }
  catch { return `${v.toFixed(digits)} ${cur}`; }
};
export const num = (n) => new Intl.NumberFormat('en-GB').format(n);
export const day = (iso) => (iso ? String(iso).slice(0, 10) : '-');

/** Show a setup problem in the red bar under the header. */
export const banner = (text) => { $('banner').textContent = text; $('banner').style.display = 'block'; };
export const hideBanner = () => { $('banner').style.display = 'none'; };

export const LENS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>';
