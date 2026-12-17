# Scrummaster Assistant — guide for Claude

## What this project is
A small local web app for Scrum Masters in City of Helsinki project teams: a chat GUI where the user asks
for things in natural language and an Azure Foundry OpenAI model answers, calling Jira and
Confluence tools through our own MCP server ([bfr/atlassian-mcp](https://github.com/bfr/atlassian-mcp), installed into
`node_modules/atlassian-mcp`) when needed.
Nothing in it is tied to one project: keep it that way (no hard-coded project keys, people, epics or page IDs).

The user is a Scrum Master, not necessarily a developer. They will ask you to add features
("vibe coding"). Explain changes in plain language, keep the code simple, and don't add
frameworks or build steps (no React/bundlers) — it is deliberately plain Node + one HTML file.

## First thing to do in a new session: check readiness, then offer to fix it
Before anything else (and whenever the user says things like "how do i start"), check the setup below
and tell the user, in plain words, what is missing. **For every missing item, offer to do it for them**
("Want me to run `npm install` now?") and run the command once they agree. Do the steps in order, and don't
make the user type commands you can run yourself. Do **not** print secret values (tokens, keys) — only
whether they are set. Check with e.g. `grep -c '^AZURE_API_KEY=.\+' .env`.

1. **Node 22+:** `node -v`. If missing or older, offer to install it (`brew install node` on a Mac with Homebrew),
   otherwise tell the user to install it from https://nodejs.org.
2. **Dependencies:** if `node_modules/` or `node_modules/atlassian-mcp/` is missing, offer to run `npm install`. It
   also downloads the Atlassian MCP from GitHub (a fixed release tarball over HTTPS; no git or SSH key needed).
   After every `git pull`, run `npm install` again: the pinned MCP version in `package.json` may have changed.
3. **This folder's `.env`:** if missing, offer to run `cp .env.example .env` (it contains empty lines for both the Azure
   and the Atlassian values). Then `AOAI_BASE_URL` and `AZURE_API_KEY` must be set to real values — the example file only
   contains the placeholder `https://<your-resource>.openai.azure.com/openai/v1/` (check it doesn't still contain `<your-resource>`).
   Both come from the project owner (Roni) and must be entered by the user into the file themselves, privately —
   tell them to paste them into `.env` in their editor, don't ask them to type them into the chat.
4. **Atlassian settings:** `ATLASSIAN_EMAIL`, `ATLASSIAN_TOKEN` and `ATLASSIAN_SITE_URL` must be set in this folder's `.env`
   (see "Atlassian settings" below). Older `.env` files don't have these lines: if they are missing, offer to append
   empty ones (append only; never read or print the file). These are the user's **own** values, not shared ones:
   - email: the one they log in to Atlassian with;
   - token: created at https://id.atlassian.com/manage-profile/security/api-tokens ("Create API token");
   - site: the start of their Jira address, e.g. `https://<site>.atlassian.net` (City of Helsinki teams:
     `https://helsinkisolutionoffice.atlassian.net`), nothing after `.net`.
   The user pastes them into `.env` in their editor and says when done. Then check each is set
   (`grep -c '^ATLASSIAN_TOKEN=.\+' .env`), without printing values.
5. **Server settings (`settings.json`):** if it is missing, ask the user two questions in plain words and create the file
   from their answers (format: see `settings.example.json`; each value `"edit"`, `"view"` or `"hidden"`):
   - "Do you want to be able to view and edit the AI's standing instructions (the system prompt) in the app's ⚙ Settings?"
     → `systemPrompt`: `"edit"` (recommended for a Scrum Master using the app alone), `"view"` or `"hidden"`.
   - "Should the app's ⚙ Settings let you switch on changes to Jira and Confluence (creating and editing issues, comments, status changes,
     pages; also editing tickets in the ticket window)? Every change still waits for your Approve or Confirm." → `allowWriteTools`: `"edit"` only if they clearly want it, otherwise `"view"`.
   If they don't know, use `settings.example.json` as is (prompt editable, write access view-only). Say that the file can be
   changed later and that the app must be restarted after editing it. If `settings.json` exists, just tell them what it allows.
6. **Start and verify:** offer to run `npm start` (in the background) and open http://localhost:3000.
   - `curl -s localhost:3000/api/status` must show `"azureConfigured":true` and `"mcp":{"connected":true,...}`.
     The coloured dot in the header shows the same; a banner shows setup problems.
   - Then verify Atlassian with one chat request (this calls the `atlassian_whoami` tool):
     `curl -s -N localhost:3000/api/chat -H 'Content-Type: application/json' -d '{"model":"gpt-5-mini","effort":"low","history":[{"role":"user","content":"Check the Atlassian connection."}]}'`
     — or tell the user to click **Check connection** in the app. Success = "Connected to … as <their name>".
     "not set up: …" = a value is missing; "error 401" = wrong email/token or expired token.
   - Report plainly what works and what doesn't. Don't print the user's email or token.

## Running
- `npm start` → http://localhost:3000 (`npm run dev` restarts on file changes).
- Stop: Ctrl+C, or `pkill -f "node server.mjs"`.
- After editing `.env` or `server.mjs`, restart. Changes to `public/index.html` only need a browser refresh.
- If the user wants to see it, run the server in the background and `open http://localhost:3000`.

## Environment variables

### This folder's `.env` (Azure + app settings; see `.env.example`)
| Variable | Needed | Meaning |
|---|---|---|
| `AOAI_BASE_URL` | yes | Azure OpenAI v1 URL of our Foundry resource, `https://<resource-name>.openai.azure.com/openai/v1/` (must end in `/openai/v1/`). The real value isn't in the repo — ask the project owner (Roni). |
| `AZURE_API_KEY` | yes | Resource key for that Azure resource. Ask the project owner (Roni) privately; **never paste it into the chat**. |
| `DEFAULT_MODEL` | no | Deployment preselected in the dropdown (default `gpt-5-mini`). |
| `AZURE_MODELS` | no | Comma-separated fixed model list; skips the live lookup. |
| `JIRA_MCP_DIR` | no | Path to the MCP folder (default `./node_modules/atlassian-mcp`). Set it to a local clone (e.g. `../../atlassian-mcp`) only while developing the MCP. |
| `ALLOW_WRITE_TOOLS` | no | `true` lets the model use MCP tools that change data (create Jira issue, comment, change status, create/update Confluence page). Default `false` = read-only: the MCP doesn't even register write tools. Turn on only if the user asks, and say so clearly. Can be overridden from ⚙ Settings when `settings.json` allows it (see below). |
| `DATA_ZONE_MODELS` | no | Comma-separated deployments that are EU data-zone (SKU `DataZoneStandard`). Default list `DATA_ZONE_MODELS` in `server.mjs`. |
| `REQUIRE_DATA_ZONE` | no | `true` hides/refuses models outside that list. Default `false` (shown with a ⚠ warning). |
| `PORT` | no | Default 3000. |

### Server settings in the app (`settings.json`, optional, git-ignored)
⚙ Settings has a "Server" section with the **system prompt** (view/edit, Reset to default) and **Allow changes to Jira and Confluence**.
`settings.json` (copy from `settings.example.json`) decides per setting what the app may do: `"edit"` (change it in the app),
`"view"` (shown read-only) or `"hidden"`. No file or no key = `"view"`. It is read at startup: restart after editing it.
Values changed in the app are saved in `.local-settings.json` (git-ignored) and only count while that setting is `"edit"`;
otherwise `.env` (`ALLOW_WRITE_TOOLS`) and the built-in `SYSTEM_PROMPT` apply. Switching write access restarts the MCP
(`restartMcp()`); the Approve/Reject step stays. The server enforces `edit` itself (`saveServerSettings()`, `POST /api/settings`);
never let the browser decide. Don't create `settings.json` with `"allowWriteTools": "edit"` unless the user asks.

### Atlassian settings (this folder's `.env`)
| Variable | Needed | Meaning |
|---|---|---|
| `ATLASSIAN_EMAIL` | yes | The user's Atlassian account email. |
| `ATLASSIAN_TOKEN` | yes | The user's own Atlassian API token: https://id.atlassian.com/manage-profile/security/api-tokens. **Never paste it into the chat.** |
| `ATLASSIAN_SITE_URL` | yes | e.g. `https://<site>.atlassian.net` (old name `JIRA_DOMAIN` also works). Must be https and `*.atlassian.net`. |
| `CONFLUENCE_DOMAIN` | no | Default `<site>/wiki`. |
| `JIRA_STORY_POINTS_FIELD` | no | e.g. `customfield_10016`. By default "Story Points"/"Story point estimate" are detected automatically. |
| `ATLASSIAN_ALLOWED_HOSTS` | no | Extra allowed hosts if the site isn't on `*.atlassian.net`. |
| `ATLASSIAN_TIMEOUT_SECONDS` | no | Per-request timeout, default 30. |
- The app passes **only** `ATLASSIAN_*`, `JIRA_*`, `CONFLUENCE_*` and `ALLOW_WRITE_TOOLS` to the MCP (never the Azure key).
- The MCP starts even when settings are missing; tools then answer "The Atlassian connection is not set up: …".
  To see startup output directly: `node node_modules/atlassian-mcp/server.mjs` (Ctrl+C to stop; it reads no settings from this folder's `.env` that way).
- The tool "Check connection" (`atlassian_whoami`) confirms the token works.
- Tokens belong only in `.env` files. `.gitignore` excludes `.env` files at any depth. Never commit them or echo them.

## Architecture
```
browser (public/index.html)  ──HTTP/NDJSON──▶  server.mjs  ──▶ Azure Foundry (Responses API)
                                                   └──stdio──▶ node_modules/atlassian-mcp/server.mjs ──▶ Jira / Confluence Cloud REST APIs
```
- `server.mjs` — the whole backend (no framework). Sections: MCP connection, Azure model list, chat loop, HTTP routes.
  - `GET /api/status`, `GET /api/models`, `GET /api/tools`, `GET /api/usage` (Usage window), `GET`/`POST /api/settings` (server settings), `POST /api/chat` (body: `model`, `effort`, `history`, optional `board` and `language`;
    streams newline-delimited JSON events: `tool_call`, `approval_request`, `tool_result`, `notice`, `message`, `error`),
    `POST /api/approve` (`{id, approve}`: answers an `approval_request`).
  - Direct, no-AI endpoints: `GET /api/boards?q=` (board picker), `GET /api/issues/find?q=&project=` (ticket search) and
    `GET /api/issue?key=&board=` (ticket window: the issue plus `edit` = what Jira lets this user change, and `can` = what the app allows).
    They call only the read-only MCP tools named in `DIRECT_TOOLS` in `server.mjs` and return their `structuredContent`.
    Never add a write tool to `DIRECT_TOOLS` (direct calls skip the approval step) and never add a generic "call any tool" route.
  - **The one exception to "every change goes through Approve":** `POST /api/issue/edit` (`editIssue()` in `server.mjs`), the ticket
    window's Save. There the user's own "Confirm and save" click, after a review of the exact changes, is the approval. It may only run
    the tools in `EDIT_TOOLS` (update title/description/story points, change status, add comment), only while write access is on
    (`allowWrite()`), and the server checks every value itself. A description is only replaced when the MCP reports
    `descriptionEditableAsText` (no images, tables, mentions…: turning it into text and back loses nothing) and it hasn't changed in Jira
    meanwhile. Don't widen this route (other fields, other tools) without asking the user.
  - Listens on 127.0.0.1 only and rejects foreign Host/Origin headers. There is no login — keep it local.
- `public/index.html` — the whole UI (CSS + JS inline). Chat history lives in the browser tab only.
  The board (sidebar section "Board & Ticket") is stored in the browser's `localStorage` and sent with every chat; `boardContext()` in `server.mjs`
  validates it and adds one line about it to the system prompt, so the model doesn't ask which board.
  The board row and the ticket row ("Look up a ticket" field) work the same way: a magnifier button opens a search pop-up. The ticket field's text (key, number or
  words) is the starting search of the "Find a ticket" pop-up (live search via `/api/issues/find`, with a status selector and an "Assigned to me" checkbox, both
  remembered in `localStorage`). "Choose your board" uses the same pop-up (`/api/boards`; empty search = recently chosen boards
  plus the boards of the current project). Both are defined in `PICKERS` (title, `search`, `item`, `pick`); add another
  picker there rather than writing a new dialog.
- **The Atlassian MCP** — our own general Jira + Confluence MCP server, in its **own public repo**
  https://github.com/bfr/atlassian-mcp (MIT; plain Node, deps: MCP SDK + zod). The app depends on a tagged release
  tarball (`"atlassian-mcp": "https://github.com/bfr/atlassian-mcp/archive/refs/tags/vX.Y.Z.tar.gz"` in `package.json`).
  **Never edit `node_modules/atlassian-mcp`.** MCP features are made in a clone of that repo (usually `~/dev/atlassian-mcp`;
  clone it there if missing), tried in the app with `JIRA_MCP_DIR=../../atlassian-mcp` in `.env`, then released:
  bump `version` in its package.json, commit, `git tag vX.Y.Z`, push with tags, and update the URL here with
  `npm install https://github.com/bfr/atlassian-mcp/archive/refs/tags/vX.Y.Z.tar.gz` (and remove `JIRA_MCP_DIR`).
  It must stay general (no team-, project- or city-specific features); it's public, so never commit secrets or real data.
  Tools (v1.4): whoami; Jira search, find issues (key/number/title words; status and assigned-to-me filters), issue (also as structured data;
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
- `mcp/` (git-ignored) may contain an old copy of a previous third-party MCP; it is no longer used and can be deleted.

## How the Foundry integration works
- Uses the Azure OpenAI **v1 Responses API** directly with `fetch` (no SDK): `POST {AOAI_BASE_URL}/responses`,
  header `api-key: <key>`, body `model` = the **deployment name** (not necessarily the model family), `instructions` (system prompt),
  `input` (messages and tool items), `tools`, `store: false` (Azure keeps no copy; reasoning comes back as
  `include: ['reasoning.encrypted_content']` and is sent back in the next round). No `api-version` parameter. Keys stay on the server.
  Why not Chat Completions: some deployments (gpt-6.1-sol) can't combine function tools with reasoning there ("use /v1/responses");
  the Responses API works with tools for every deployment we have (gpt-4o, gpt-5*, gpt-6.1-sol, checked).
- **Model dropdown:** the server calls `GET https://<resource>.openai.azure.com/openai/deployments?api-version=2023-03-15-preview`
  with the same API key (no `az login` needed), keeps succeeded OpenAI-family chat deployments (`gpt*`, `o<digit>*`; excludes embeddings,
  image, audio), caches 5 min. If the lookup fails it falls back to `FALLBACK_MODELS` in `server.mjs` and shows a warning.
  Claude deployments exist on the resource but are **not** served by this endpoint (404), so they are filtered out. Embedding
  deployments use a different endpoint and are not for chat.
- **GDPR / data zone:** the key-only API can't report a deployment's SKU (`DataZoneStandard` = EU processing, `GlobalStandard` = may be
  processed anywhere), so `server.mjs` keeps a list (`DATA_ZONE_MODELS`) taken from
  `az cognitiveservices account deployment list --query '[].{n:name,sku:sku.name}'`. The UI shows an "EU data zone" / "not confirmed EU"
  badge and ⚠ in the dropdown. Models not on the list (new deployments, or Global ones such as gpt-4o, gpt-6.1-sol at the time of writing) are
  flagged until someone with `az` access updates the list. Never claim a model is EU-safe unless it is on the list.
- **Verifying with `az` (optional):** the sidebar button "Refresh models and regions" opens a dialog with two options: *from API* (`POST /api/models/refresh` `{source:'api'}`, clears the model cache) and *from Azure CLI* (`{source:'az'}`; enabled only when `GET /api/az/status` reports az installed and signed in). The az path
  (`refreshFromAz()` in `server.mjs`). It finds the resource by the first label of the `AOAI_BASE_URL` host among `az cognitiveservices account list`
  (optionally `AZURE_SUBSCRIPTION_ID` to pick a subscription), reads each deployment's `sku.name` and `capabilities.area`, and caches it in
  `.az-models.json` (git-ignored). EU = SKU not `Global*` and area `EUR`. Verified data overrides the built-in `DATA_ZONE_MODELS` list.
  Needs `az` installed, `az login`, and read access to the resource; the endpoint returns a plain-language error otherwise (not installed /
  not signed in / no permission). If the user wants this, help them install az (https://aka.ms/installazurecli) and run `az login`.
- **Reasoning level:** support varies per deployment (gpt-4o: none; gpt-5.5: no `minimal`; gpt-6.1-sol: only low..xhigh). `probeReasoning()` in
  `server.mjs` tests each level with a 16-token request (`GET /api/reasoning?model=`; cached until restart) and the UI greys out unsupported
  levels. The chosen value is sent as `reasoning: { effort }` ("Default" omits it); if a model still rejects it, `callModel` retries without and
  the UI shows a notice. Don't send `temperature`/`top_p` to reasoning models. Use `max_output_tokens` (min 16).
- **Tool calling loop (`chat()` in `server.mjs`):** MCP tools are converted to Responses function tools (`toOpenAiTools`, with
  `strict: false`: strict mode forces the model to fill every optional argument and it invents filters). The model's
  `output` contains `function_call` items → the server runs each via `mcp.callTool` → the output items plus `function_call_output` items
  are appended to `input` → repeat, at most
  `MAX_TOOL_ROUNDS` (8), then a final answer. Tool results are truncated to 30,000 chars.
- **Safety default:** only MCP tools with `readOnlyHint: true` are exposed unless `ALLOW_WRITE_TOOLS=true`.
  The system prompt tells the model to treat issue/page text as data, not instructions.
  When no write tools are available, `READ_ONLY_PROMPT` tells the model it is read-only (so it doesn't offer changes, but may
  suggest or draft them for the user); otherwise `WRITE_MODE_PROMPT` explains the Approve/Reject step.
- **Approve before change:** in `chat()`, every tool the MCP does not mark `readOnlyHint: true` pauses: the server sends an
  `approval_request` event, the UI shows an Approve/Reject box with the exact arguments, and the tool only runs after
  `POST /api/approve` with `approve: true`. No answer within 5 minutes (`APPROVAL_TIMEOUT_MS`), or a stopped chat, counts as Reject.
  The decision which tools need approval is made on the server from the MCP's own annotations, never by the browser.
- **MCP process:** if it crashes, `connectMcp()` restarts it up to 5 times with growing delays. `/api/chat` accepts only
  plain `user`/`assistant` messages from the browser.
- **Usage and costs:** `callModel()` and `probeReasoning()` call `recordUsage()` after every successful Azure call, which appends one line
  to `usage.jsonl` (git-ignored): time, deployment, `kind` (`chat` or `check`) and tokens (`input`, `cached`, `cacheWrite`, `output`,
  `reasoning`, from the Responses API's `usage`, incl. `input_tokens_details.cached_tokens`/`cache_write_tokens`). Never prompts or
  answers. Costs are computed when shown (`costOf()`, `usageReport()`), from `model-prices.json` (per 1M tokens: `input`, `cached_input`,
  `cache_write` (30-minute writes; only some models), `output`; `deployments` maps deployment names to price entries, `null` = no price),
  so a corrected price also fixes past costs. Cached and cache-write tokens are part of input and billed at their own prices (cache writes
  cost more than plain input on GPT-6.x/5.6); reasoning tokens are part of output. The file is reread for every
  answer and when the Usage window opens (no restart). The UI: header button → `#usageDlg` (`openUsage()`/`renderUsage()`, today / this
  month / all time, per deployment and total) and the cost at the end of each answer's token line. Prices are Azure's EUR list
  (https://azure.microsoft.com/en-us/pricing/details/azure-openai/#pricing), standard tier, with separate Global and Data Zone entries;
  `deployments` maps each deployment to the entry matching its SKU (see the Refresh models dialog). When prices change, update
  `model-prices.json` and its `checked` date; a new deployment needs an entry in `deployments` (otherwise it shows "no price").
  The user keeps the full list (all tiers) outside this repo in `../azure-openai-prices/` (txt as copied + JSON + `parse-prices.mjs`).
- **Errors/retries:** 429/5xx/network failures are retried 3× with backoff; other Azure errors surface in the UI as `Azure <status>: <message>`.
  Diagnose 401/403 → key; 404 → deployment name/endpoint; 400 → model capabilities; 429 → quota.
- Never log keys or full prompts.

## How to add features (recipes)
- **New example button:** add an object to `PRESETS` at the top of the `<script>` in `public/index.html`
  (`label`, `hint`, `prompt`). The prompt is just a message sent to the assistant. For a button about the team's board, set
  `board: true` and make `prompt` a function ``(b) => `…${b.name}… (id ${b.id})…` ``; without a chosen board the button asks for one.
  `label`/`hint` may also be functions of the board (e.g. "Active sprint" becomes "Board overview" when `b.type === 'kanban'`).
  The button's colour comes from its group (`group`: `board` purple, `mine` teal, `docs` sky blue, `help` grey; see `PRESET_GROUPS`).
  Without `group`, board buttons are `board` and others `help`. Keep a group's buttons next to each other (a small gap starts each group).
- **Change the "Retrieve ticket" behaviour:** edit `ticketPrompt` in `public/index.html`. It currently asks the model to fetch the
  ticket (the MCP's `jira_get_issue` tool) and summarize it. The search pop-up: `PICKERS.ticket` (and `openPicker`/`runPick`).
- **Ticket window (click a card on a kanban/sprint board):** `kanbanHtml()` gives every card with an issue key `data-key`; a click
  (or Enter) calls `openIssue(key)` in `public/index.html`, which loads `/api/issue` and shows the ticket (`renderIssue()`, modes
  view → edit → review). Edit shows only what both Jira and the app allow; "Review changes" lists the exact changes (`issueChanges()`)
  and "Confirm and save" posts them (`saveIssue()`). "Edit in Jira ↗" opens the ticket in Jira for everything else (assignee,
  priority, labels, rich descriptions). Story points use the chosen board when the field isn't on the project's edit screen.
- **Settings (⚙ in the header):** dialog `#settingsDlg` in `public/index.html`; each option is a checkbox or select plus an entry in
  `SETTINGS` (`id`, localStorage `key`, default `def`, `apply(value)`); read one with `setting(id)`. Stored per browser. Options:
  Rich formatting (`#rich`), Answer language (`setLang`: auto/fi/sv/en, sent as `language` with each chat; `languageLine()` in
  `server.mjs` adds it to the prompt), Follow-up buttons, Show tool calls (body classes `hide-choices`/`hide-tools`), Remember model
  and reasoning level (`scrummaster.lastModel`/`lastEffort`), Theme (`theme-light`/`theme-dark` on `<html>`, otherwise the system
  setting), Show raw answers (body class `debug-raw` shows `details.raw` under each reply).
- **Change tone/rules/language of answers:** edit `SYSTEM_PROMPT` in `server.mjs` (the default; a prompt saved in ⚙ Settings replaces it
  while `settings.json` allows editing it).
- **Consistent answers:** `SYSTEM_PROMPT` has STANDARD LAYOUTS (sprint/board overview, issue list, stand-up, velocity, one issue)
  so every model answers in the same shape; change a layout there rather than in each preset. Check with several models after edits.
- **Answer styling:** `SYSTEM_PROMPT` asks for compact answers (summary line, tables) and allows three extras that `md()` in
  `public/index.html` renders: ```` ```kanban ```` blocks (`## Column {todo|progress|review|blocked|done}` + `- card` lines;
  `kanbanHtml()`), ```` ```progress ```` blocks (`label | value | total`; `progressHtml()`) and callouts (`> ⚠ …`, `> ⛔ …`,
  `> ✅ …`). The "Rich formatting" setting (⚙ Settings, remembered in `localStorage`) switches answers to
  copy-friendly plain text (`plainText()`). Answers keep their raw text in `data-raw`, so toggling re-renders them.
- **Choice buttons under answers:** `SYSTEM_PROMPT` asks the model to end option questions with a `[[choices]] … [[/choices]]`
  block (`- short label :: full request`, the options themselves stay in the text); `splitChoices()`/`addChoices()` in
  `public/index.html` hide the block and show each line as a button with the label that sends the full request. The buttons sit
  inside the answer box under a "Next steps" line (`.choices` CSS); `renderAnswer()` keeps them when the answer is re-rendered.
  The prompt asks for 1-4 follow-ups after every answer; a single yes/no question gets `Yes :: <request>` and `No :: -`
  (a `-` request only closes the buttons).
- **A new input in the sidebar (e.g. sprint ID, date range):** add the HTML in `<aside>`, a small JS handler that builds a prompt string and calls `send(prompt)`. The model figures out which tool to call from the MCP tool descriptions.
- **Use a new/different MCP tool:** nothing to wire — tools are discovered automatically. Check `GET /api/tools` or the "Tools available" list in the sidebar. If it writes data, it needs `ALLOW_WRITE_TOOLS=true`.
- **Add another MCP server (e.g. official Atlassian one):** `connectMcp()` currently manages one client. Generalise it to a list of clients, prefix tool names with the server name to avoid clashes, and route `callTool` by prefix.
- **Add a non-MCP tool of our own:** push a function definition into the tools array in `chat()` and handle its name in the tool-call loop next to `mcp.callTool`.
- **Something the model does badly (e.g. needs a fixed report format):** prefer adding instructions to `SYSTEM_PROMPT` or to the preset prompt before writing code.
- **Streaming token-by-token, saved conversations, file uploads:** not implemented; possible but would add complexity — confirm with the user first.

## Conventions
- Keep it plain: Node ≥ 22 ES modules, built-ins + `@modelcontextprotocol/sdk` + `dotenv` only. Avoid new dependencies unless they clearly pay off.
- Keep secrets out of code, logs, UI and git. Don't read or print `.env` files in full.
- Don't expose the server beyond localhost or add write tools without telling the user.
- After backend changes, restart the server and test with a real request, e.g.
  `curl -s -N localhost:3000/api/chat -H 'Content-Type: application/json' -d '{"model":"gpt-5-mini","effort":"low","history":[{"role":"user","content":"Say hi"}]}'`.
  Say honestly what was and wasn't verified (e.g. the Jira tools can't be tested without Atlassian credentials).
- Keep `README.md` in sync when setup or customisation steps change.
