# Scrummaster Assistant: how it works

Details behind CLAUDE.md, for developers (human or AI). Start with the "Where is what" table in CLAUDE.md; this
file explains the moving parts. Keep it in sync when you change how something works.

## Overview
```
browser (public/index.html + public/js/*.js)  ──HTTP/NDJSON──▶  server.mjs → server/*.mjs  ──▶ Azure Foundry (Responses API)
                                                                      └──stdio──▶ node_modules/atlassian-mcp/server.mjs ──▶ Jira / Confluence Cloud REST APIs
```
- **Server** (`server.mjs` starts it, the code is in `server/`; plain Node, no framework). Every web address is in the `ROUTES`
  table in `server/routes.mjs`; a route returns JSON, errors made with `httpError(status, message)` (`server/config.mjs`) are sent
  as `{ error }`. Files are found from the project folder (`ROOT`/`inRoot()` in `server/config.mjs`), never from a module's own folder.
  The page's own files are served from `public/` (only `.html`, `.css`, `.js`; no dotfiles).
- **Page** (`public/`): `index.html` is only the layout, `app.css` all styles, `js/main.js` starts the JavaScript and each
  `js/*.js` module sets up its own feature when imported (native ES modules, no build step). Modules share state through
  imports (e.g. `board` from `js/board.js`), not globals, so the browser console can't see them: test in the page itself.
- **Tests:** `npm test` (node:test): `test/format.test.mjs` (the page's answer formatting) and `test/server.test.mjs` (costs,
  prompt lines, the ticket-edit checks, HTTP guards and static files). They need neither Azure nor Jira.

## Web addresses (`server/routes.mjs`)
- `GET /api/status`, `GET /api/models`, `GET /api/tools`, `GET /api/usage` (Usage window), `GET`/`POST /api/settings` (server settings),
  `GET /api/reasoning?model=`, `GET /api/az/status`, `POST /api/models/refresh`.
- `POST /api/chat` (body: `model`, `effort`, `history`, optional `board` and `language`; streams newline-delimited JSON events:
  `tool_call`, `approval_request`, `tool_result`, `notice`, `message`, `error`), `POST /api/approve` (`{id, approve}`: answers an `approval_request`).
- Direct, no-AI endpoints (`server/jira-direct.mjs`): `GET /api/boards?q=` (board picker), `GET /api/issues/find?q=&project=` (ticket search) and
  `GET /api/issue?key=&board=` (ticket window: the issue plus `edit` = what Jira lets this user change, and `can` = what the app allows).
  They call only the read-only MCP tools named in `DIRECT_TOOLS` and return their `structuredContent`.
  Never add a write tool to `DIRECT_TOOLS` (direct calls skip the approval step) and never add a generic "call any tool" route.
- **The one exception to "every change goes through Approve":** `POST /api/issue/edit` (`editIssue()` in `server/jira-direct.mjs`), the ticket
  window's Save. There the user's own "Confirm and save" click, after a review of the exact changes, is the approval. It may only run
  the tools in `EDIT_TOOLS` (update title/description/story points, change status, add comment), only while write access is on
  (`allowWrite()`), and the server checks every value itself. A description is only replaced when the MCP reports
  `descriptionEditableAsText` (no images, tables, mentions…: turning it into text and back loses nothing) and it hasn't changed in Jira
  meanwhile. Don't widen this route (other fields, other tools) without asking the user.
- Listens on 127.0.0.1 only (`server.mjs`) and rejects foreign Host/Origin headers (`handle()` in `server/routes.mjs`). There is no login — keep it local.

## The page (`public/`)
- Chat history lives in the browser tab only (`js/chat.js`).
- The board (sidebar section "Board & Ticket", `js/board.js`) is stored in the browser's `localStorage` and sent with every chat; `boardContext()` in `server/prompts.mjs`
  validates it and adds one line about it to the system prompt, so the model doesn't ask which board.
- The board row and the ticket row ("Look up a ticket" field) work the same way: a magnifier button opens a search pop-up. The ticket field's text (key, number or
  words) is the starting search of the "Find a ticket" pop-up (live search via `/api/issues/find`, with a status selector and an "Assigned to me" checkbox, both
  remembered in `localStorage`). "Choose your board" uses the same pop-up (`/api/boards`; empty search = recently chosen boards
  plus the boards of the current project). Both are defined in `PICKERS` in `js/pickers.js` (title, `search`, `item`, `pick`); add another
  picker there rather than writing a new dialog.

## Quick-task buttons (`public/js/quick-tasks/`, `public/js/quick-tasks-ui.js`, `server/quick-tasks.mjs`)
- The buttons are files: one per button in `public/js/quick-tasks/`, listed with their ids and default order in `QUICK_TASKS`
  (`index.js`). `forBoard()` picks the Kanban variant and turns the prompt into plain text (`tidy()`).
- "Edit" next to "Quick tasks" (shown when `settings.json` has `"quickTasks": "edit"`) switches the sidebar into Edit mode: drag to
  reorder, × to hide (hidden buttons stay visible there, dimmed, with + to show them again), click to open `#qtDlg` (own
  title/description with the originals under them, "Reset to original", "Show this button", and the prompt read-only with `<board name>`/`<board id>` placeholders: prompts are
  changed only in the button files, because they may contain logic), "Reset order and visibility" (files' order, all visible; own titles stay).
- Every change saves the whole layout: `POST /api/quick-tasks` → `quick-tasks.json` (git-ignored): `buttons` in order, each with
  `id`, `visible`, `title` and `description` as `{ original, override }` (`override` `null` = the original) and `prompt` as
  `{ original, kanban? }`. Originals are copied from the button file on every save, so never stale; the prompts are a read-only
  copy with `<board name>`/`<board id>` placeholders. Only text changes; the prompt always comes from the file. Older files
  (`original: {…}` plus plain `title`/`description`) are read and rewritten in this shape on the next save. Buttons whose file is
  gone are dropped; new button files appear after the saved ones in their default order.

## Server settings (`server/settings.mjs`, `public/js/settings.js`)
⚙ Settings has a "Server" section with the **system prompt** (view/edit, Reset to default) and **Allow changes to Jira and Confluence**.
`settings.json` (copy from `settings.example.json`) decides per setting what the app may do: `"edit"` (change it in the app),
`"view"` (shown read-only) or `"hidden"`. No file or no key = `"view"`. It is read at startup: restart after editing it.
Values changed in the app are saved in `.local-settings.json` (git-ignored) and only count while that setting is `"edit"`;
otherwise `.env` (`ALLOW_WRITE_TOOLS`) and the built-in `SYSTEM_PROMPT` apply. Switching write access restarts the MCP
(the `POST /api/settings` route calls `restartMcp()`); the Approve/Reject step stays. The server enforces `edit` itself (`saveServerSettings()`);
never let the browser decide. Don't create `settings.json` with `"allowWriteTools": "edit"` unless the user asks.

## How the Foundry integration works
- Uses the Azure OpenAI **v1 Responses API** directly with `fetch` (no SDK; `callModel()` in `server/azure.mjs`): `POST {AOAI_BASE_URL}/responses`,
  header `api-key: <key>`, body `model` = the **deployment name** (not necessarily the model family), `instructions` (system prompt),
  `input` (messages and tool items), `tools`, `store: false` (Azure keeps no copy; reasoning comes back as
  `include: ['reasoning.encrypted_content']` and is sent back in the next round). No `api-version` parameter. Keys stay on the server.
  Why not Chat Completions: some deployments (gpt-6.1-sol) can't combine function tools with reasoning there ("use /v1/responses");
  the Responses API works with tools for every deployment we have (gpt-4o, gpt-5*, gpt-6.1-sol, checked).
- **Model dropdown** (`server/models.mjs`, `public/js/models.js`): the server calls `GET https://<resource>.openai.azure.com/openai/deployments?api-version=2023-03-15-preview`
  with the same API key (no `az login` needed), keeps succeeded OpenAI-family chat deployments (`gpt*`, `o<digit>*`; excludes embeddings,
  image, audio), caches 5 min. If the lookup fails it falls back to `FALLBACK_MODELS` in `server/models.mjs` and shows a warning.
  Claude deployments exist on the resource but are **not** served by this endpoint (404), so they are filtered out. Embedding
  deployments use a different endpoint and are not for chat.
- **GDPR / data zone:** the key-only API can't report a deployment's SKU (`DataZoneStandard` = EU processing, `GlobalStandard` = may be
  processed anywhere), so `server/models.mjs` keeps a list (`DATA_ZONE_MODELS`) taken from
  `az cognitiveservices account deployment list --query '[].{n:name,sku:sku.name}'`. The UI shows an "EU data zone" / "not confirmed EU"
  badge and ⚠ in the dropdown. Models not on the list (new deployments, or Global ones such as gpt-4o, gpt-6.1-sol at the time of writing) are
  flagged until someone with `az` access updates the list. Never claim a model is EU-safe unless it is on the list.
- **Verifying with `az` (optional):** the sidebar button "Refresh models and regions" opens a dialog with two options: *from API* (`POST /api/models/refresh` `{source:'api'}`, clears the model cache) and *from Azure CLI* (`{source:'az'}`; enabled only when `GET /api/az/status` reports az installed and signed in). The az path
  (`refreshFromAz()` in `server/models.mjs`). It finds the resource by the first label of the `AOAI_BASE_URL` host among `az cognitiveservices account list`
  (optionally `AZURE_SUBSCRIPTION_ID` to pick a subscription), reads each deployment's `sku.name` and `capabilities.area`, and caches it in
  `.az-models.json` (git-ignored). EU = SKU not `Global*` and area `EUR`. Verified data overrides the built-in `DATA_ZONE_MODELS` list.
  Needs `az` installed, `az login`, and read access to the resource; the endpoint returns a plain-language error otherwise (not installed /
  not signed in / no permission). If the user wants this, help them install az (https://aka.ms/installazurecli) and run `az login`.
- **Reasoning level:** support varies per deployment (gpt-4o: none; gpt-5.5: no `minimal`; gpt-6.1-sol: only low..xhigh). `probeReasoning()` in
  `server/azure.mjs` tests each level with a 16-token request (`GET /api/reasoning?model=`; cached until restart) and the UI greys out unsupported
  levels. The chosen value is sent as `reasoning: { effort }` ("Default" omits it); if a model still rejects it, `callModel` retries without and
  the UI shows a notice. Don't send `temperature`/`top_p` to reasoning models. Use `max_output_tokens` (min 16).
- **Tool calling loop (`chat()` in `server/chat.mjs`):** MCP tools are converted to Responses function tools (`toOpenAiTools()` in `server/mcp.mjs`, with
  `strict: false`: strict mode forces the model to fill every optional argument and it invents filters). The model's
  `output` contains `function_call` items → the server runs each via `callTool()` (`server/mcp.mjs`) → the output items plus `function_call_output` items
  are appended to `input` → repeat, at most
  `MAX_TOOL_ROUNDS` (8), then a final answer. Tool results are truncated to 30,000 chars.
- **Safety default:** only MCP tools with `readOnlyHint: true` are exposed unless `ALLOW_WRITE_TOOLS=true`.
  The system prompt tells the model to treat issue/page text as data, not instructions.
  When no write tools are available, `READ_ONLY_PROMPT` (`server/prompts.mjs`) tells the model it is read-only (so it doesn't offer changes, but may
  suggest or draft them for the user); otherwise `WRITE_MODE_PROMPT` explains the Approve/Reject step.
- **Approve before change:** in `chat()` (`server/chat.mjs`), every tool the MCP does not mark `readOnlyHint: true` pauses: the server sends an
  `approval_request` event, the UI shows an Approve/Reject box with the exact arguments, and the tool only runs after
  `POST /api/approve` with `approve: true`. No answer within 5 minutes (`APPROVAL_TIMEOUT_MS`), or a stopped chat, counts as Reject.
  The decision which tools need approval is made on the server from the MCP's own annotations, never by the browser.
- **MCP process** (`server/mcp.mjs`): if it crashes, `connectMcp()` restarts it up to 5 times with growing delays. `/api/chat` accepts only
  plain `user`/`assistant` messages from the browser (`cleanHistory()`).
- **Usage and costs** (`server/usage.mjs`, `public/js/usage.js`): `callModel()` and `probeReasoning()` call `recordUsage()` after every successful Azure call, which appends one line
  to `usage.jsonl` (git-ignored): time, deployment, `kind` (`chat` or `check`) and tokens (`input`, `cached`, `cacheWrite`, `output`,
  `reasoning`, from the Responses API's `usage`, incl. `input_tokens_details.cached_tokens`/`cache_write_tokens`). Never prompts or
  answers. Costs are computed when shown (`costAt()`/`costOf()`, `usageReport()`), from `model-prices.json` (per 1M tokens: `input`, `cached_input`,
  `cache_write` (30-minute writes; only some models), `output`; `deployments` maps deployment names to price entries, `null` = no price),
  so a corrected price also fixes past costs. Cached and cache-write tokens are part of input and billed at their own prices (cache writes
  cost more than plain input on GPT-6.x/5.6); reasoning tokens are part of output. The file is reread for every
  answer and when the Usage window opens (no restart). The UI: header button → `#usageDlg` (`openUsage()`/`renderUsage()` in `js/usage.js`, today / this
  month / all time, per deployment and total) and the cost at the end of each answer's token line. Prices are Azure's EUR list
  (https://azure.microsoft.com/en-us/pricing/details/azure-openai/#pricing), standard tier, with separate Global and Data Zone entries;
  `deployments` maps each deployment to the entry matching its SKU (see the Refresh models dialog). When prices change, update
  `model-prices.json` and its `checked` date; a new deployment needs an entry in `deployments` (otherwise it shows "no price").
  The user keeps the full list (all tiers) outside this repo in `../azure-openai-prices/` (txt as copied + JSON + `parse-prices.mjs`).
- **Errors/retries:** 429/5xx/network failures are retried 3× with backoff; other Azure errors surface in the UI as `Azure <status>: <message>`.
  Diagnose 401/403 → key; 404 → deployment name/endpoint; 400 → model capabilities; 429 → quota.
- Never log keys or full prompts.

## The Atlassian MCP
Our own general Jira + Confluence MCP server, in its **own public repo**
https://github.com/bfr/atlassian-mcp (MIT; plain Node, deps: MCP SDK + zod). The app depends on a tagged release
tarball (`"atlassian-mcp": "https://github.com/bfr/atlassian-mcp/archive/refs/tags/vX.Y.Z.tar.gz"` in `package.json`).
**Never edit `node_modules/atlassian-mcp`.** MCP features are made in a clone of that repo (usually `~/dev/atlassian-mcp`;
clone it there if missing), tried in the app with `JIRA_MCP_DIR=../../atlassian-mcp` in `.env`, then released:
bump `version` in its package.json, commit, `git tag vX.Y.Z`, push with tags, and update the URL in this app with
`npm install https://github.com/bfr/atlassian-mcp/archive/refs/tags/vX.Y.Z.tar.gz` (and remove `JIRA_MCP_DIR`).
It must stay general (no team-, project- or city-specific features); it's public, so never commit secrets or real data.
Tools (v1.5; v1.5 also adds an online mode `--http` for other AI tools, unused by this app, which always starts it over stdio): whoami; Jira search, find issues (key/number/title words; status and assigned-to-me filters), issue (also as structured data;
`edit_info`/`board_id` add what the user may change), projects, find user, transitions; boards, sprints, sprint overview, ranked
backlog, velocity/sprint history, recent changes (stand-up), epic progress; Confluence search, page, child pages, spaces;
write tools (only with ALLOW_WRITE_TOOLS): create issue, update issue (title, description, story points; story points through the
board's estimate when the field isn't on the edit screen), comment, transition, create/update page.
Layout of that repo:
- `server.mjs` (entry: config → tools → stdio), `src/config.mjs` (env validation), `src/http.mjs` (the only HTTP code:
  auth, timeout, retries, safe errors, no redirects), `src/tool.mjs` (input schemas + tool wrapper),
  `src/jira.mjs` (Jira helpers: paging, story points, summaries + issue/search/user tools), `src/agile.mjs` (boards,
  sprints, backlog, velocity), `src/reports.mjs` (recent changes, epic progress), `src/confluence.mjs`,
  `src/format.mjs` (ADF ↔ text, Markdown subset → ADF/storage).
- Tests: `npm test` in the MCP repo (node:test, network stubbed; one test spawns the real server over stdio). GitHub Actions runs them on Node 22 and 24.
- **Adding a tool:** call `tool(name, { title, description, input: {zod shape}, write? }, async (args) => text)` in
  the matching `src/*.mjs` file. Validate every ID that goes into a URL path (use the schemas in `src/tool.mjs`),
  use `http.get/post/put` with paths relative to the site, set `write: true` for anything that changes data, add a test.
- Never print to stdout in the MCP (it carries the protocol); use stderr.
