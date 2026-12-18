# Scrummaster Assistant — guide for Claude

## What this project is
A small local web app for Scrum Masters in City of Helsinki project teams: a chat GUI where the user asks
for things in natural language and an Azure Foundry OpenAI model answers, calling Jira and
Confluence tools through our own MCP server ([bfr/atlassian-mcp](https://github.com/bfr/atlassian-mcp), installed into
`node_modules/atlassian-mcp`) when needed.
Nothing in it is tied to one project: keep it that way (no hard-coded project keys, people, epics or page IDs).

The user is a Scrum Master, not necessarily a developer. They will ask you to add features
("vibe coding"). Explain changes in plain language, keep the code simple, and don't add
frameworks or build steps (no React/bundlers) — it is deliberately plain Node + plain HTML, CSS and JavaScript modules.
How it works in detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Where is what
| To change… | Look in |
|---|---|
| Start-up of the server (only that) | `server.mjs` |
| Every web address (`/api/…`), the localhost/Origin guard, serving the page's files | `server/routes.mjs` (the `ROUTES` table) |
| What the AI is told: `SYSTEM_PROMPT` (STANDARD LAYOUTS of answers), read-only/write lines, board and language lines | `server/prompts.mjs` |
| The chat loop: model ↔ tools, the Approve/Reject step | `server/chat.mjs` |
| Calls to the model (Responses API, retries), reasoning-level probe | `server/azure.mjs` |
| Model dropdown list, EU data zone list (`DATA_ZONE_MODELS`), `FALLBACK_MODELS`, the `az` check | `server/models.mjs` |
| The Atlassian MCP process (start, restart, tool list, `callTool`) | `server/mcp.mjs` |
| Board/ticket search and the ticket window's view and Save (no AI) — **security rules** | `server/jira-direct.mjs` |
| ⚙ Settings → Server (system prompt, write access; `settings.json`) | `server/settings.mjs` |
| Token log and costs (`usage.jsonl`, `model-prices.json`) | `server/usage.mjs` |
| `.env` values, project folder (`inRoot()`), `httpError`, `readJson` | `server/config.mjs` |
| Page layout (header, sidebar, dialogs) | `public/index.html` |
| All styles and colours, light/dark theme | `public/app.css` |
| **Quick-task buttons**: one file per button; order and colour groups in `index.js`; the ticket prompt in `ticket.js` | `public/js/quick-tasks/` |
| Sending questions, streamed answers, tool-call box, Approve card, follow-up buttons | `public/js/chat.js` |
| How answers look: Markdown, ```` ```kanban ````/```` ```progress ```` blocks, callouts, plain text, `[[choices]]` | `public/js/format.js` |
| The chosen board (stored in the browser) | `public/js/board.js` |
| Quick-task buttons on screen and their Edit mode (drag to reorder, rename, hide) | `public/js/quick-tasks-ui.js`, saved by `server/quick-tasks.mjs` in `quick-tasks.json` |
| Board box, tools list | `public/js/sidebar.js` |
| "Choose your board" / "Find a ticket" pop-up (`PICKERS`), the ticket row | `public/js/pickers.js` |
| Ticket window (click a kanban card) | `public/js/issue.js` |
| ⚙ Settings dialog (`SETTINGS`, `setting(id)`) | `public/js/settings.js` |
| Model + reasoning dropdowns, "Refresh models and regions" | `public/js/models.js` |
| Usage window | `public/js/usage.js` |
| MCP status dot, tool list, banners | `public/js/status.js` |
| Small helpers (`$`, `esc`, `getJson`, `money`…) / page start-up | `public/js/util.js` / `public/js/main.js` |
| Tests (`npm test`) | `test/` |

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
   `settings.example.json` also has `"quickTasks": "edit"` (reorder, rename and hide quick-task buttons; only button text, never
   prompts). An older `settings.json` without that line shows no Edit link: offer to add it.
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
- After editing `.env` or anything in `server.mjs`/`server/`, restart. Changes in `public/` only need a browser refresh.
- If the user wants to see it, run the server in the background and `open http://localhost:3000`.
- `npm test` runs the automated tests (no Azure or Jira needed). Run them after every change.
- After `git pull`: `npm install`, then restart the server (a page refresh alone isn't enough when server files changed).
- `mcp/` (git-ignored), if present, is an old copy of a previous third-party MCP; it is no longer used and can be deleted.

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
| `DATA_ZONE_MODELS` | no | Comma-separated deployments that are EU data-zone (SKU `DataZoneStandard`). Default list `DATA_ZONE_MODELS` in `server/models.mjs`. |
| `REQUIRE_DATA_ZONE` | no | `true` hides/refuses models outside that list. Default `false` (shown with a ⚠ warning). |
| `PORT` | no | Default 3000. |


### Server settings in the app (`settings.json`, optional, git-ignored)
⚙ Settings has a "Server" section with the **system prompt** (view/edit, Reset to default) and **Allow changes to Jira and Confluence**.
`settings.json` (copy from `settings.example.json`) decides per setting what the app may do: `"edit"` (change it in the app),
`"view"` (shown read-only) or `"hidden"`. No file or no key = `"view"`. It is read at startup: restart after editing it.
Values changed in the app are saved in `.local-settings.json` (git-ignored). Details: docs/ARCHITECTURE.md.
Don't create `settings.json` with `"allowWriteTools": "edit"` unless the user asks.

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

## Rules that keep it safe (don't break these)
- **Every change to Jira/Confluence waits for the user.** In the chat, tools the MCP does not mark `readOnlyHint: true` pause for
  Approve/Reject (`server/chat.mjs`); that decision is made on the server, never by the browser. Write tools exist only while write
  access is on (`ALLOW_WRITE_TOOLS` or ⚙ Settings).
- **The browser's direct Jira calls are limited to `server/jira-direct.mjs`.** `DIRECT_TOOLS` must stay read-only; never add a
  generic "call any tool" route. The one exception to Approve is the ticket window's "Confirm and save" (`editIssue()`, only
  `EDIT_TOOLS`, every value checked on the server). Don't widen it (other fields, other tools) without asking the user.
- **Local only:** the server listens on 127.0.0.1 and refuses other Host/Origin headers (`server/routes.mjs`). There is no login.
- **Secrets:** keys and tokens only in `.env`; never in code, logs, UI, chat or git. Only `ATLASSIAN_*`, `JIRA_*`, `CONFLUENCE_*` and
  `ALLOW_WRITE_TOOLS` reach the MCP (`mcpEnv()` in `server/mcp.mjs`). Never log keys or full prompts.
- **EU data zone:** never claim a model is EU-safe unless it is on the `DATA_ZONE_MODELS` list or verified with `az`.
- **The MCP is its own public repo:** never edit `node_modules/atlassian-mcp`; see "The Atlassian MCP" in docs/ARCHITECTURE.md
  for how to change and release it.

## How to add features (recipes)
- **Quick-task buttons** live in `public/js/quick-tasks/`, one file per button (e.g. `velocity.js`) with `label`, `hint` and `prompt`.
  To change a button, edit its file. To add one, copy a file, change it, and add it to `QUICK_TASKS` in `quick-tasks/index.js`
  (that list also sets the order; removing a line removes the button). The prompt is just a message sent to the assistant, written
  over as many lines as you like (lines are joined with spaces, an empty line starts a paragraph; `tidy()`). For a button about the
  team's board, set `board: true` and make `prompt` a function ``(board) => `…"${board.name}" (id ${board.id})…` ``; without a chosen
  board the button asks for one. An optional `kanban: { label, hint, prompt }` replaces them on Kanban boards (see `active-sprint.js`).
  The button's colour comes from its group (`group`: `board` purple, `mine` teal, `docs` sky blue, `help` grey; see `GROUPS` in
  `index.js`). Without `group`, board buttons are `board` and others `help`. Keep a group's buttons next to each other (a small gap
  starts each group). `test/quick-tasks.test.mjs` checks every button file. The key in `QUICK_TASKS` is the button's id, saved in
  `quick-tasks.json`: don't rename it once people have customised their buttons. Users reorder, rename (title and description only,
  never the prompt) and hide buttons in the app (Edit next to "Quick tasks", when `settings.json` has `"quickTasks": "edit"`).
- **Change the "Retrieve ticket" behaviour:** edit `public/js/quick-tasks/ticket.js`. It currently asks the model to fetch the
  ticket (the MCP's `jira_get_issue` tool) and summarize it. The search pop-up: `PICKERS.ticket` in `public/js/pickers.js`.
- **Ticket window (click a card on a kanban/sprint board):** `kanbanHtml()` (`public/js/format.js`) gives every card with an issue
  key `data-key`; a click (or Enter) calls `openIssue(key)` in `public/js/issue.js`, which loads `/api/issue` and shows the ticket
  (`renderIssue()`, modes view → edit → review). Edit shows only what both Jira and the app allow; "Review changes" lists the exact
  changes (`issueChanges()`) and "Confirm and save" posts them (`saveIssue()`). "Edit in Jira ↗" opens the ticket in Jira for
  everything else (assignee, priority, labels, rich descriptions). Story points use the chosen board when the field isn't on the
  project's edit screen.
- **Settings (⚙ in the header):** add the input to `#settingsDlg` in `public/index.html` and an entry to `SETTINGS` in
  `public/js/settings.js` (`id`, localStorage `key`, default `def`, `apply(value)`); read one with `setting(id)`. Stored per browser.
  Options: Rich formatting (`#rich`), Answer language (`setLang`: auto/fi/sv/en, sent as `language` with each chat; `languageLine()` in
  `server/prompts.mjs` adds it to the prompt), Follow-up buttons, Show tool calls (body classes `hide-choices`/`hide-tools`), Remember
  model and reasoning level (`scrummaster.lastModel`/`lastEffort`, `public/js/models.js`), Theme (`theme-light`/`theme-dark` on `<html>`,
  otherwise the system setting), Show raw answers (body class `debug-raw` shows `details.raw` under each reply).
- **Change tone/rules/language of answers:** edit `SYSTEM_PROMPT` in `server/prompts.mjs` (the default; a prompt saved in ⚙ Settings
  replaces it while `settings.json` allows editing it).
- **Consistent answers:** `SYSTEM_PROMPT` has STANDARD LAYOUTS (sprint/board overview, issue list, stand-up, velocity, one issue)
  so every model answers in the same shape; change a layout there rather than in each preset. Check with several models after edits.
- **Answer styling:** `SYSTEM_PROMPT` asks for compact answers (summary line, tables) and allows three extras that `md()` in
  `public/js/format.js` renders: ```` ```kanban ```` blocks (`## Column {todo|progress|review|blocked|done}` + `- card` lines;
  `kanbanHtml()`), ```` ```progress ```` blocks (`label | value | total`; `progressHtml()`) and callouts (`> ⚠ …`, `> ⛔ …`,
  `> ✅ …`). The "Rich formatting" setting switches answers to copy-friendly plain text (`plainText()`). Answers keep their raw
  text in `data-raw`, so toggling re-renders them (`renderAnswer()`). Add a test in `test/format.test.mjs` when you change these.
- **Choice buttons under answers:** `SYSTEM_PROMPT` asks the model to end option questions with a `[[choices]] … [[/choices]]`
  block (`- short label :: full request`, the options themselves stay in the text); `splitChoices()` (`public/js/format.js`) hides
  the block and `addChoices()` (`public/js/chat.js`) shows each line as a button with the label that sends the full request. The
  buttons sit inside the answer box under a "Next steps" line (`.choices` CSS); `renderAnswer()` keeps them when the answer is
  re-rendered. The prompt asks for 1-4 follow-ups after every answer; a single yes/no question gets `Yes :: <request>` and `No :: -`
  (a `-` request only closes the buttons).
- **A new input in the sidebar (e.g. sprint ID, date range):** add the HTML in `<aside>` in `public/index.html` and a small handler
  (e.g. in `public/js/sidebar.js`) that builds a prompt string and calls `send(prompt)` from `public/js/chat.js`. The model figures
  out which tool to call from the MCP tool descriptions.
- **A new web address:** add it to `ROUTES` in `server/routes.mjs` (return JSON; throw `httpError(status, message)` for errors) and
  put the work in the module it belongs to.
- **Use a new/different MCP tool:** nothing to wire — tools are discovered automatically. Check `GET /api/tools` or the "Tools available" list in the sidebar. If it writes data, it needs `ALLOW_WRITE_TOOLS=true`.
- **Add another MCP server (e.g. official Atlassian one):** `server/mcp.mjs` currently manages one client. Generalise it to a list of clients, prefix tool names with the server name to avoid clashes, and route `callTool` by prefix.
- **Add a non-MCP tool of our own:** push a function definition into the tools array in `chat()` (`server/chat.mjs`) and handle its name in the tool-call loop next to `callTool`.
- **Something the model does badly (e.g. needs a fixed report format):** prefer adding instructions to `SYSTEM_PROMPT` or to the preset prompt before writing code.
- **Streaming token-by-token, saved conversations, file uploads:** not implemented; possible but would add complexity — confirm with the user first.

## Conventions
- Keep it plain: Node ≥ 22 ES modules, built-ins + `@modelcontextprotocol/sdk` + `dotenv` only; in the browser, native ES modules
  without a build step. Avoid new dependencies unless they clearly pay off.
- One job per file (see "Where is what"); put new code next to the code it belongs with, and add a row to the table for a new file.
  Server files take paths from `inRoot()` and report errors with `httpError()`; page modules share state by importing it.
- Keep secrets out of code, logs, UI and git. Don't read or print `.env` files in full.
- Don't expose the server beyond localhost or add write tools without telling the user.
- After changes run `npm test`; after backend changes also restart the server and test with a real request, e.g.
  `curl -s -N localhost:3000/api/chat -H 'Content-Type: application/json' -d '{"model":"gpt-5-mini","effort":"low","history":[{"role":"user","content":"Say hi"}]}'`.
  After page changes, load the page and check the browser console. Say honestly what was and wasn't verified
  (e.g. the Jira tools can't be tested without Atlassian credentials).
- Keep `README.md` and `docs/ARCHITECTURE.md` in sync when setup, customisation or how things work changes.
