// Jira calls the browser makes WITHOUT the AI: the board picker, the ticket search and the ticket window (view and Save).
// SECURITY: this file holds the only ways the browser can reach the MCP directly, so its rules stay together here:
//  - DIRECT_TOOLS: read-only tools only. Never put a write tool here: direct calls skip the Approve step.
//  - EDIT_TOOLS / editIssue(): the one exception to "every change goes through Approve". The ticket window's
//    "Confirm and save", after a review of the exact changes, is the user's approval. Only these tools, only while write
//    access is on, and every value is checked here (never trust the browser). Don't widen it without asking the user.
//  - Never add a generic "call any tool" route.
import { httpError } from './config.mjs';
import { allowWrite } from './settings.mjs';
import { mcpStatus, findTool, isReadOnly, callTool, resultText } from './mcp.mjs';

export const DIRECT_TOOLS = { boards: 'jira_list_boards', issues: 'jira_find_issues', issue: 'jira_get_issue' };
export const EDIT_TOOLS = { update: 'jira_update_issue', transition: 'jira_transition_issue', comment: 'jira_add_comment' };
export const ISSUE_KEY = /^[A-Za-z][A-Za-z0-9_]{0,49}-\d{1,10}$/;
export const PROJECT_KEY = /^[A-Za-z][A-Za-z0-9_]{0,49}$/;
const BOARD_ID = /^\d{1,20}$/;

/** Call one of DIRECT_TOOLS and return its structured result. */
async function callDirect(name, args) {
  const { connected, error } = mcpStatus();
  if (!connected) throw httpError(503, error || 'The Atlassian MCP is not connected');
  if (!isReadOnly(findTool(name))) throw httpError(503, `${name} is not available - update atlassian-mcp (npm install)`);
  const res = await callTool(name, args, 30000);
  if (res.isError) throw httpError(502, resultText(res, ' ').slice(0, 500));
  return res.structuredContent || {};
}

/** GET /api/boards?q=: boards by name; a project key ("UHF") also finds that project's boards. */
export async function findBoards(q) {
  const byName = await callDirect(DIRECT_TOOLS.boards, { ...(q ? { name: q } : {}), max_results: 50 });
  let boards = byName.boards || [];
  if (PROJECT_KEY.test(q)) {
    const byProject = await callDirect(DIRECT_TOOLS.boards, { project_key: q, max_results: 50 }).catch(() => ({}));
    const seen = new Set(boards.map((b) => b.id));
    boards = [...(byProject.boards || []).filter((b) => !seen.has(b.id)), ...boards];
  }
  return { boards };
}

/** GET /api/issues/find: the "Find a ticket" pop-up (key, number or title words; optional status / assigned-to-me filters). */
export async function findIssues({ q, project, status, mine }) {
  const out = await callDirect(DIRECT_TOOLS.issues, {
    query: q, max_results: 15, ...(PROJECT_KEY.test(project) ? { project_key: project } : {}),
    ...(['todo', 'in_progress', 'done', 'not_done'].includes(status) ? { status } : {}),
    ...(mine ? { assigned_to_me: true } : {}),
  });
  return { issues: out.issues || [], source: out.source || null };
}

const canEdit = (name) => mcpStatus().connected && allowWrite() && !!findTool(name);

/** GET /api/issue: the ticket window. `edit` (from Jira) = what this user may change; `can` = what the app allows. */
export async function getIssue(key, boardId) {
  if (!ISSUE_KEY.test(key)) throw httpError(400, 'Invalid issue key');
  // The chosen board lets story points be changed like on Jira's boards, when the field isn't on the edit screen.
  const issue = await callDirect(DIRECT_TOOLS.issue, { key, comments: 10, edit_info: true, ...(BOARD_ID.test(boardId) ? { board_id: boardId } : {}) });
  const can = { update: canEdit(EDIT_TOOLS.update), transition: canEdit(EDIT_TOOLS.transition), comment: canEdit(EDIT_TOOLS.comment) };
  return { issue, can, writeOff: !allowWrite() };
}

/** Run one of EDIT_TOOLS for the ticket window; returns the tool's text. */
async function callEdit(name, args) {
  if (!canEdit(name)) throw httpError(403, 'Changes to Jira are switched off (⚙ Settings → Allow changes to Jira and Confluence).');
  const res = await callTool(name, args, 60000);
  const text = resultText(res, ' ').slice(0, 1000);
  if (res.isError) throw httpError(502, text);
  return text;
}

/** POST /api/issue/edit, the ticket window's Save: check every value, then change Jira in a fixed order.
 *  Returns the steps done; on failure the error carries `done` (steps that already went through). */
export async function editIssue(body) {
  const bad = (message) => httpError(400, message, { done: [] });
  const { key, summary, description, descriptionBefore, storyPoints, boardId, transition, comment } = body || {};
  if (typeof key !== 'string' || !ISSUE_KEY.test(key)) throw bad('Invalid issue key');
  const update = { key };
  if (summary !== undefined) {
    if (typeof summary !== 'string' || !summary.trim() || summary.length > 255) throw bad('The title must be 1-255 characters');
    update.summary = summary.trim();
  }
  if (description !== undefined) {
    if (typeof description !== 'string' || description.length > 30000) throw bad('The description is too long');
    // Re-check on the server: only plain descriptions may be replaced, and only if nobody changed it in the meantime.
    const now = await callDirect(DIRECT_TOOLS.issue, { key, comments: 0 });
    if (!now.descriptionEditableAsText) throw bad('This description has formatting the app cannot keep (images, tables, mentions…). Edit it in Jira.');
    if (now.description !== descriptionBefore) throw httpError(409, 'The description was changed in Jira meanwhile. Reopen the ticket and try again.', { done: [] });
    update.description = description;
  }
  if (storyPoints !== undefined) {
    if (storyPoints !== null && !(typeof storyPoints === 'number' && storyPoints >= 0 && storyPoints <= 1000)) throw bad('Story points must be a number from 0 to 1000');
    update.story_points = storyPoints;
    if (boardId !== undefined) {
      if (typeof boardId !== 'string' || !BOARD_ID.test(boardId)) throw bad('Invalid board id');
      update.board_id = boardId;
    }
  }
  if (transition !== undefined && (typeof transition !== 'string' || !/^\d{1,10}$/.test(transition))) throw bad('Invalid status change');
  if (comment !== undefined && (typeof comment !== 'string' || !comment.trim() || comment.length > 30000)) throw bad('The comment must be 1-30,000 characters');

  const done = [];
  try {
    if (Object.keys(update).length > 1) done.push(await callEdit(EDIT_TOOLS.update, update));
    if (transition !== undefined) done.push(await callEdit(EDIT_TOOLS.transition, { key, transition }));
    if (comment !== undefined) done.push(await callEdit(EDIT_TOOLS.comment, { key, body: comment.trim() }));
  } catch (e) { throw Object.assign(e, { done }); }
  console.log(`Ticket window changed ${key.toUpperCase()} (${done.length} step${done.length === 1 ? '' : 's'})`);
  return done;
}
