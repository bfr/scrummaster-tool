// Server parts that need neither Azure nor Jira: costs, prompt lines, the ticket-edit checks and the HTTP guards.
// (The Jira tools themselves are tested in the atlassian-mcp repo.)
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { costAt, usageOf } from '../server/usage.mjs';
import { boardContext, languageLine } from '../server/prompts.mjs';
import { editIssue } from '../server/jira-direct.mjs';
import { cleanHistory } from '../server/chat.mjs';
import { handle } from '../server/routes.mjs';

test('costAt: cached and cache-write tokens are part of input and priced separately', () => {
  const p = { input: 2, cached_input: 0.5, cache_write: 3, output: 10 };
  // 1M input of which 0.2M cached and 0.3M written, 0.1M output: 0.5*2 + 0.2*0.5 + 0.3*3 + 0.1*10 = 3.0
  assert.equal(costAt(p, { input: 1e6, cached: 2e5, cacheWrite: 3e5, output: 1e5 }), 3);
  assert.equal(costAt({ input: 2, output: 10 }, { input: 1e6, cached: 1e6, output: 0 }), 2); // no cached price → input price
});

test('usageOf reads the Responses API usage block', () => {
  assert.deepEqual(usageOf({ usage: { input_tokens: 10, input_tokens_details: { cached_tokens: 4, cache_write_tokens: 6 }, output_tokens: 3, output_tokens_details: { reasoning_tokens: 1 } } }),
    { input: 10, cached: 4, cacheWrite: 6, output: 3, reasoning: 1 });
  assert.deepEqual(usageOf(null), { input: 0, cached: 0, cacheWrite: 0, output: 0, reasoning: 0 });
});

test('boardContext only uses validated board fields', () => {
  assert.equal(boardContext({ id: 'x' }), '');
  const line = boardContext({ id: 12, name: 'Team "A"`\n', type: 'kanban', projectKey: 'abc' });
  assert.match(line, /board is "Team +A" \(board id 12, kanban\)/); // quotes/control chars removed, bad project key left out
  assert.match(line, /NO sprints/);
  assert.equal(languageLine('fi'), '\nAlways answer in Finnish, whatever language the question is in (Jira text stays as it is).');
  assert.equal(languageLine('xx'), '');
});

test('cleanHistory keeps only user/assistant text', () => {
  assert.deepEqual(cleanHistory([{ role: 'system', content: 'x' }, { role: 'user', content: 'hi', extra: 1 }, { role: 'assistant', content: 5 }]),
    [{ role: 'user', content: 'hi' }]);
  assert.deepEqual(cleanHistory('nope'), []);
});

test('editIssue refuses bad values before touching Jira', async () => {
  const fails = async (body, msg) => assert.rejects(editIssue(body), (e) => e.status === 400 && msg.test(e.message) && Array.isArray(e.done));
  await fails({ key: '../x' }, /Invalid issue key/);
  await fails({ key: 'ABC-1', summary: '' }, /title/);
  await fails({ key: 'ABC-1', storyPoints: '9' }, /Story points/);
  await fails({ key: 'ABC-1', storyPoints: 5, boardId: 'x' }, /board id/);
  await fails({ key: 'ABC-1', transition: 'x' }, /status change/);
  await fails({ key: 'ABC-1', comment: '  ' }, /comment/);
  await fails({ key: 'ABC-1', description: 'x'.repeat(30001) }, /too long/);
});

// The real request handler on a random port (no MCP connected, so no Jira calls happen).
const server = http.createServer(handle);
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
after(() => server.close());
const request = (path, { method = 'GET', headers = {}, body } = {}) => new Promise((ok, fail) => {
  const req = http.request({ host: '127.0.0.1', port: server.address().port, path, method, headers: { host: 'localhost', ...headers } }, (res) => {
    let data = ''; res.on('data', (c) => { data += c; }); res.on('end', () => ok({ status: res.statusCode, type: res.headers['content-type'], data }));
  });
  req.on('error', fail); req.end(body);
});

test('HTTP: only localhost hosts, same-origin POSTs', async () => {
  assert.equal((await request('/api/status', { headers: { host: 'evil.example' } })).status, 403);
  assert.equal((await request('/api/approve', { method: 'POST', headers: { origin: 'https://evil.example' }, body: '{}' })).status, 403);
  assert.equal((await request('/api/approve', { method: 'POST', body: '{bad' })).status, 400);
  assert.equal((await request('/api/nope')).status, 404);
});

test('HTTP: the page and its modules are served, nothing else', async () => {
  const page = await request('/');
  assert.equal(page.status, 200); assert.match(page.type, /text\/html/);
  assert.match((await request('/js/main.js')).type, /text\/javascript/);
  assert.match((await request('/app.css')).type, /text\/css/);
  for (const path of ['/../.env', '/%2e%2e/server.mjs', '/.env', '/../package.json', '/js/../../server.mjs', '/%E0%A4%A']) {
    assert.equal((await request(path)).status, 404, path);
  }
});

test('quick-task layout can only be saved when settings.json allows it', async () => {
  const { saveQuickTaskLayout } = await import('../server/quick-tasks.mjs');
  // settings.json is not loaded in tests, so access is not "edit": nothing is written.
  await assert.rejects(saveQuickTaskLayout({ buttons: [] }), (e) => e.status === 403);
});
