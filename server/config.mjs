// Settings from .env, the project folder and two small helpers every server module uses.
// Loaded first by every module that reads process.env, so .env is always in place before anything reads it.
import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const env = process.env;

/** The project folder (where .env, settings.json, usage.jsonl and public/ live). Use this, never a module's own folder. */
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const inRoot = (...parts) => join(ROOT, ...parts);

export const PORT = Number(env.PORT || 3000);
export const BASE_URL = (env.AOAI_BASE_URL || '').replace(/\/+$/, ''); // Azure OpenAI v1 URL, …/openai/v1
export const API_KEY = env.AZURE_API_KEY || '';
export const azureConfigured = () => !!(BASE_URL && API_KEY);
export const DEFAULT_MODEL = env.DEFAULT_MODEL || null;
export const MCP_DIR = resolve(ROOT, env.JIRA_MCP_DIR || './node_modules/atlassian-mcp'); // installed from github:bfr/atlassian-mcp
export const ENV_ALLOW_WRITE = env.ALLOW_WRITE_TOOLS === 'true';

/** An Error with an HTTP status (and optional extra fields) that the routes send back as { error, ...extra }. */
export const httpError = (status, message, extra = {}) => Object.assign(new Error(message), { status }, extra);

/** Parsed JSON file, or {} when it is missing or broken (a broken file is reported in the terminal). */
export async function readJson(file) {
  try { return JSON.parse(await readFile(file, 'utf8')); }
  catch (e) { if (e.code !== 'ENOENT') console.error(`Ignoring ${file}: ${e.message}`); return {}; }
}
