// The page's answer formatting (public/js/format.js): Markdown, kanban/progress blocks, plain text, follow-up buttons.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { md, plainText, splitChoices } from '../public/js/format.js';

test('md escapes HTML before formatting', () => {
  assert.equal(md('<script>x</script> **bold**'), '<p>&lt;script&gt;x&lt;/script&gt; <strong>bold</strong></p>');
});

test('md: links only for http(s), tables, callouts', () => {
  assert.match(md('[Jira](https://x.atlassian.net/browse/A-1)'), /<a href="https:\/\/x\.atlassian\.net\/browse\/A-1" target="_blank" rel="noopener">Jira<\/a>/);
  assert.doesNotMatch(md('[bad](javascript:alert(1))'), /<a /);
  assert.match(md('| A | B |\n|---|---|\n| 1 | 2 |'), /<table><thead><tr><th>A<\/th><th>B<\/th><\/tr><\/thead><tbody><tr><td>1<\/td><td>2<\/td><\/tr>/);
  assert.match(md('> ⚠ Risky'), /<blockquote class="warn">⚠ Risky<\/blockquote>/);
  assert.match(md('> ✅ Fine'), /<blockquote class="good">/);
});

test('kanban block: columns, clickable cards with issue keys, "+N more"', () => {
  const html = md('```kanban\n## To do (2) {todo}\n- [ABC-1](https://x/browse/ABC-1) Title — Ann\n- +1 more\n## Done (1) {done}\n- No key here\n```');
  assert.match(html, /<div class="kanban"><div class="col k-todo"><h4>To do \(2\)<\/h4>/);
  assert.match(html, /<div class="card" data-key="ABC-1" tabindex="0"/);
  assert.match(html, /<div class="more">\+1 more<\/div>/);
  assert.match(html, /<div class="col k-done">.*<div class="card">No key here<\/div>/);
});

test('kanban columns written without the fence still become a board', () => {
  assert.match(md('## Review (1) {review}\n- ABC-2 Fix\n\n## Done (0) {done}\n- ABC-3 Old'), /<div class="kanban">.*k-review.*k-done/);
});

test('progress block', () => {
  assert.match(md('```progress\nDone SP | 31 | 75\n```'), /<div class="pbars"><span>Done SP<\/span><div class="bar"><span style="width:41\.3%"><\/span><\/div><span class="num">31 \/ 75 \(41%\)<\/span>/);
});

test('plainText removes Markdown for copy-pasting', () => {
  const raw = '## Sprint\n**Bold** and [ABC-1](https://x/browse/ABC-1) and [page](https://x/wiki)\n> ⚠ Risk\n```progress\nDone | 1 | 4\n```\n## To do (1) {todo}';
  assert.equal(plainText(raw), 'Sprint\nBold and ABC-1 and page (https://x/wiki)\n⚠ Risk\nDone: 1 / 4 (25%)\nTo do (1):');
});

test('splitChoices hides the [[choices]] block and returns the buttons', () => {
  const { body, choices } = splitChoices('Answer text.\n- Velocity :: Show velocity\n[[choices]]\n- Velocity :: Show velocity\n- No :: -\n[[/choices]]');
  assert.equal(body, 'Answer text.\n- Show velocity');
  assert.deepEqual(choices, [{ label: 'Velocity', request: 'Show velocity' }, { label: 'No', request: '-' }]);
  assert.deepEqual(splitChoices('No block').choices, []);
});
