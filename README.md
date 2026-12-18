# Scrummaster Assistant

> **For easy setup, see [Let Claude set it up](#easiest-way-to-get-started-let-claude-set-it-up):** Claude Code installs and configures everything for you.

A small local chat app for Scrum Masters in City of Helsinki project teams. Ask for things in plain language
("show me ticket ABC-123", "how is the active sprint going?") and an OpenAI model hosted in Azure Foundry answers,
using Jira and Confluence through the general-purpose Atlassian MCP server [bfr/atlassian-mcp](https://github.com/bfr/atlassian-mcp) (installed automatically by `npm install`).
It works with any project on your Atlassian site: nothing is hard-coded to one team.

It is meant as a **template**: a simple, working starting point that you extend yourself with Claude Code.

## Features

- Chat interface with styled answers: tables, a mini kanban board of statuses, progress bars and coloured warnings. Untick **Rich formatting** in ⚙ Settings to see answers as plain text for copy-pasting into Jira, Confluence or Teams
- **⚙ Settings** (top right, remembered in your browser): rich formatting, answer language (same as question / Suomi / Svenska / English), follow-up buttons, tool-call box, remembering your model and reasoning level, light/dark theme, and *Show raw answers* for debugging
- Tool calls are grouped in one collapsed box per question that shows how many calls were made and the latest one; open it to see each call and its raw output
- When the assistant offers options ("Which would you prefer?"), they also appear as short buttons under the answer; click one to ask for it
- Ask about Jira and Confluence in plain language (English or Finnish): issues and searches, a sprint's progress, the ranked
  backlog, velocity and a suggested commitment, "what changed since yesterday" for the stand-up, epic progress, what a
  person is working on, Confluence pages. Works with Scrum and Kanban boards of any project
- **Model selector** filled from the Azure deployments (looked up with just the API key; premade list as fallback)
- **Reasoning level selector**: the app checks which levels the chosen model accepts and greys out the rest (disabled completely for models like gpt-4o)
- **Board & Ticket** (sidebar): pick your team's board once in a search pop-up (by name or project key; the same pop-up as the ticket search); the browser remembers it and the assistant uses it. The × in the board box clears it (the × in the ticket field clears the text)
- **Quick-task buttons** with predefined prompts, e.g. *Daily stand-up* (what changed on your board since the last working day), active sprint, backlog, velocity. **Edit** next to *Quick tasks* lets you drag them into your own order, rename them (each keeps a *Reset to original*) and hide the ones you don't use; saved in `quick-tasks.json`.
- **Ticket search:** type a key (`ABC-123`, or just `123` for your board's project) or words from the title and press the magnifier button (or Enter); pick the ticket from the list (an exact key is first, so Enter opens it). Optionally only one status (to do / in progress / done / not done) or only tickets assigned to you
- **Ticket window:** click a card on a board in an answer (sprint or Kanban overview) to see the whole ticket: fields, description, subtasks, links and latest comments, read straight from Jira (no AI). With changes switched on (⚙ Settings) you can edit the title, status and story points, add a comment, and edit the description when it is plain enough to keep its formatting (no images, tables or mentions). **Review changes** shows exactly what will change; nothing is saved before **Confirm and save**. **Edit in Jira ↗** opens the ticket in Jira for everything else
- **Usage and costs** (bar-chart button in the header): tokens and costs per model and in total, for today, this month and all time; each answer's token line also shows what it cost. Every model call is logged (tokens only, no text) in `usage.jsonl` on your computer; prices per model come from `model-prices.json` (Azure's [EUR price list](https://azure.microsoft.com/en-us/pricing/details/azure-openai/#pricing), checked 2026-12-18, with separate Global and Data Zone prices; edit the file when prices change or you add a deployment). Models without a price show tokens only
- **GDPR flag:** each model is marked "EU data zone" or "not confirmed EU" (global deployments may process data outside the EU)
- **Refresh models and regions** button opens a dialog: *refresh from API* (works for everyone) or *refresh from Azure CLI* (greyed out unless `az` is installed and signed in). The az option: with the `az` CLI installed, `az login` done and read access to the Foundry resource, it reads each deployment's real SKU (EU data zone / Global / Regional) and remembers it in the git-ignored `.az-models.json`. Without it the built-in list is used
- Read-only by default: the model can only use MCP tools that read data. If changes are turned on (`ALLOW_WRITE_TOOLS=true` or ⚙ Settings), every change the AI wants to make waits for you to click **Approve**, and changes in the ticket window wait for **Confirm and save**

## Easiest way to get started: let Claude set it up

1. Install [Claude Code](https://claude.com/claude-code) and [Node.js](https://nodejs.org) 22 or newer.
2. Get this project and open a terminal in its folder:
   ```bash
   git clone <this repository's URL> scrummaster-tool
   cd scrummaster-tool
   claude
   ```
3. Type **`how do i start`**.

Claude reads the project's `CLAUDE.md`, checks what is missing (Node, dependencies, API keys) and walks you
through each step, asks which server settings you want (whether you can edit the AI's instructions and switch on Jira/Confluence
changes in the app; saved in `settings.json`), then starts the app at http://localhost:3000. You'll need two things from other people/places:
the Azure API key (ask the project owner privately) and your own Atlassian API token (see below).

The same `CLAUDE.md` also teaches Claude how the app works, so afterwards you can simply ask it for features:
"add a button that lists tickets in the current sprint", "answer in Finnish by default", and so on.

## Manual setup

```bash
npm install                     # also downloads the Atlassian MCP from github.com/bfr/atlassian-mcp
cp .env.example .env
```

Fill in `.env`:
- `AOAI_BASE_URL`, `AZURE_API_KEY`: ask the project owner.
- `ATLASSIAN_EMAIL`, `ATLASSIAN_TOKEN`, `ATLASSIAN_SITE_URL`: your own account. Create the token at
  https://id.atlassian.com/manage-profile/security/api-tokens.

Then:

```bash
npm start        # http://localhost:3000
```

Click **Check connection** in the app to confirm Atlassian works. If something is missing, the tools say which setting.

## Configuration (`.env` in this folder)

| Variable | Needed | Meaning |
|---|---|---|
| `AOAI_BASE_URL` | yes | Azure OpenAI v1 URL ending in `/openai/v1/` |
| `AZURE_API_KEY` | yes | Resource key for that Azure account |
| `DEFAULT_MODEL` | no | Deployment preselected in the dropdown (default `gpt-5-mini`) |
| `AZURE_MODELS` | no | Fixed comma-separated model list instead of the live lookup |
| `ATLASSIAN_EMAIL` | yes | Your Atlassian account email |
| `ATLASSIAN_TOKEN` | yes | Your Atlassian API token |
| `ATLASSIAN_SITE_URL` | yes | `https://<site>.atlassian.net` |
| `JIRA_STORY_POINTS_FIELD` | no | Story points field; detected automatically by default |
| `JIRA_MCP_DIR` | no | Use another copy of the MCP, e.g. your own clone while developing it (default `./node_modules/atlassian-mcp`) |
| `ALLOW_WRITE_TOOLS` | no | `true` lets the model create/change things (Jira issues, comments, statuses, Confluence pages). Default `false`. Can also be switched in ⚙ Settings if `settings.json` allows it |
| `DATA_ZONE_MODELS` | no | Deployments that run in the EU data zone (default list in `server/models.mjs`) |
| `REQUIRE_DATA_ZONE` | no | `true` hides and refuses all models not in that list (GDPR). Default `false` = they are shown with a warning |
| `PORT` | no | Default 3000 |

### Server settings in the app (`settings.json`)
⚙ Settings → *Server* shows the **system prompt** and **Allow changes to Jira and Confluence**. Whether you can only see them or also change them is decided by `settings.json` in this folder (copy `settings.example.json`; restart after editing):

```json
{ "systemPrompt": "edit", "allowWriteTools": "view", "quickTasks": "edit" }
```

Each value is `"edit"`, `"view"` (shown, read-only) or `"hidden"`. Without the file all are view-only. `quickTasks` decides whether the **Edit** link next to *Quick tasks* is shown. Changes made in the app are saved in `.local-settings.json`; *Reset to default* restores the built-in prompt. **Allow changes** covers both the AI's changes (each one waits for Approve) and the **Edit** button in the ticket window.

## Customising

| Want to… | Edit |
|---|---|
| Change a quick-task button's name, hint or prompt | Its own file in `public/js/quick-tasks/` (e.g. `velocity.js`) |
| Add, remove or reorder quick-task buttons | The `QUICK_TASKS` list in `public/js/quick-tasks/index.js` (instructions at the top of that file) |
| Change what is asked when you pick a ticket | `public/js/quick-tasks/ticket.js` |
| Change the assistant's behaviour/language | `SYSTEM_PROMPT` in `server/prompts.mjs` (or ⚙ Settings, if allowed) |
| Colours and layout | `public/app.css` / `public/index.html` |
| Add a Jira/Confluence tool | In the MCP's own repo, [bfr/atlassian-mcp](https://github.com/bfr/atlassian-mcp) — see "Developing the MCP" below |
| Fixed model list / fallback list | `AZURE_MODELS` in `.env`, or `FALLBACK_MODELS` in `server/models.mjs` |

For anything else, the **"Where is what"** table in [`CLAUDE.md`](CLAUDE.md) lists which file does what.

## How it works

```
browser (public/) ──▶ server.mjs + server/ ──▶ Azure Foundry (Responses API)
                              └─stdio─▶ atlassian-mcp ──▶ Jira / Confluence Cloud
```

The server asks the model, runs whatever MCP tools it requests, feeds the results back, and repeats until the
model has an answer. Keys stay on the server.

- `server.mjs` starts the server; the code is in `server/`, one file per job (prompts, chat loop, models, MCP connection, routes…).
- `public/index.html` is the page layout, `public/app.css` the styles and `public/js/` the page's code, one module per feature.
  Plain files, no build step: edit and refresh.
- `npm test` runs the automated tests (no Azure or Jira needed).
- Details: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md); file map: "Where is what" in [`CLAUDE.md`](CLAUDE.md).

## Developing the MCP

The MCP lives in its own repository, [bfr/atlassian-mcp](https://github.com/bfr/atlassian-mcp), so other teams and tools (Claude Desktop, Claude Code) can use it
without this app. The app installs a fixed release of it (see `atlassian-mcp` in `package.json`).

1. Clone it next to this project: `git clone https://github.com/bfr/atlassian-mcp.git ../../atlassian-mcp`, then `npm install` there.
2. To try your changes in the app, add `JIRA_MCP_DIR=../../atlassian-mcp` to `.env` and restart. Run `npm test` in the MCP folder.
3. To release: commit and push in the MCP repo, bump `version` in its `package.json`, then `git tag vX.Y.Z && git push --tags`.
4. In this app: `npm install https://github.com/bfr/atlassian-mcp/archive/refs/tags/vX.Y.Z.tar.gz`, and remove `JIRA_MCP_DIR` from `.env`.

## Security notes

- The app listens on `127.0.0.1` only and has **no login**. Don't expose it on a network.
- Want a team to connect Claude or Copilot to Jira through a shared server? Don't put this app (or the MCP with a
  "stdio to HTTP" converter) online: everyone would act as the person whose token it holds. Use the MCP's own
  [online mode](https://github.com/bfr/atlassian-mcp#online-mode-shared-server) (from v1.5.0), where each person connects with their
  own Atlassian key and the server stores none.
- Secrets live only in the git-ignored `.env` files. Never commit them or paste them into a chat.
- Only OpenAI-family chat deployments are listed; Claude deployments on the same Azure resource aren't served by the OpenAI v1 endpoint.
- The Atlassian MCP uses your personal Atlassian token, so it can do whatever you can. That is why it is read-only by
  default, and why it only gets the Atlassian settings (never the Azure key). See [its security notes](https://github.com/bfr/atlassian-mcp#security).
- Text in issues and pages comes from other people; the assistant is told to treat it as data.
- With changes turned on, the app itself (not the AI) stops before every tool that changes data and shows exactly what would be sent; nothing happens until you click Approve (no answer in 5 minutes = rejected).
- The ticket window is the only place where the app changes Jira without the AI: only title, description, story points, status and new comments, only with changes turned on, and only after you confirm the listed changes. The server checks every value and refuses to replace a description that has formatting it can't keep.
- The board picker and ticket search call two fixed read-only tools directly, without the AI.
- Chat history exists only in the browser tab.
