// One small API shared by the MCP tools, the local web page and the Claude page.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GitError, HOME, openRepo } from './git.mjs';

const FILE = join(HOME, 'config.json');
let config = { recent: [], settings: {} };
try { const c = JSON.parse(readFileSync(FILE, 'utf8')); config = { recent: Array.isArray(c.recent) ? c.recent : [], settings: c.settings && typeof c.settings === 'object' ? c.settings : {} }; } catch { /* first start */ }
const save = () => { mkdirSync(HOME, { recursive: true }); writeFileSync(FILE, JSON.stringify(config, null, 2)); };

let current = null, focus = { n: 0 };
export const setFocus = f => { focus = { ...f, n: focus.n + 1 }; };

export const opened = () => current;
export const isNew = () => !config.recent.length;
export async function open(target) {
  const r = await openRepo(target);
  if (r.cloning) return r;
  current = r.repo.root;
  config.recent = [current, ...config.recent.filter(x => x !== current)].slice(0, 12); save();
  return r;
}
/** Without a target this falls back to the last used repo. That is fine for reading, but writes must not guess. */
export async function repoOf(target) {
  for (const t of target ? [target] : [current, process.env.GITLY_REPO, process.cwd(), config.recent[0]]) {
    if (!t) continue;
    try { const r = await openRepo(t); if (r.repo) return r.repo; if (target) throw new GitError(`${r.cloning} is still downloading.`); } catch (e) { if (target) throw e; }
  }
  throw new GitError('No repo is open yet.');
}

const READS = ['state', 'log', 'commit', 'diff', 'file', 'files', 'blame', 'city', 'rev'];
export async function read(op, a = {}) {
  if (op === 'hello') { let root = null; try { root = (await repoOf(a.repo)).root; } catch { /* nothing open */ } return { app: 'gitly', repo: root, recent: config.recent, settings: config.settings, focus: focus.n }; }
  if (op === 'open') { const r = await open(a.target); return r.repo ? { repo: r.repo.root } : r; }
  if (!READS.includes(op)) throw new GitError(`Unknown request "${op}".`);
  const repo = await repoOf(a.repo);
  if (op === 'state') return repo.snapshot();
  if (op === 'rev') return { ...(await repo.rev(+config.settings.autoFetch || 0)), focus: focus.n ? focus : undefined };
  return repo[op](a);
}
export async function write(op, a = {}) {
  if (op === 'settings') {
    const s = a.settings; if (!s || typeof s !== 'object' || JSON.stringify(s).length > 20000) throw new GitError('Those settings are not valid.');
    config.settings = s; save(); return { ok: true };
  }
  if (op === 'forget') { config.recent = config.recent.filter(x => x !== a.target); save(); return { ok: true }; }
  if (!a.repo && !current) throw new GitError('No repo is open yet. Open one with gitly_open or give its folder as args.repo.');
  const repo = await repoOf(a.repo || current);
  return { ok: true, repo: repo.root, out: await repo.act(op, a) };
}
