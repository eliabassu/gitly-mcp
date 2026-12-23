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
export async function open(target, clone = true) {
  const r = await openRepo(target, { clone });
  if (!r.repo) return r;
  current = r.repo.root;
  config.recent = [current, ...config.recent.filter(x => x !== current)].slice(0, 12); save();
  return r;
}
/** Without a target this falls back to the last used repo. That is fine for reading, but writes must not guess. */
export async function repoOf(target) {
  for (const t of target ? [target] : [current, process.env.GITLY_REPO, process.cwd(), config.recent[0]]) {
    if (!t) continue;
    try { const r = await openRepo(t); if (r.repo) return r.repo; if (target) throw new GitError(r.clone ? `${r.clone} is not on this computer yet. Open it with gitly_open first.` : `${r.cloning} is still downloading.`); } catch (e) { if (target) throw e; }
  }
  throw new GitError('No repo is open yet.');
}

const READS = ['state', 'log', 'commit', 'diff', 'file', 'files', 'blame', 'city', 'rev'];
export async function read(op, a = {}) {
  if (op === 'hello') { let root = null; try { root = (await repoOf(a.repo)).root; } catch { /* nothing open */ } return { app: 'gitly', repo: root, recent: config.recent, settings: config.settings, focus: focus.n }; }
  if (op === 'open') { const r = await open(a.target, false); return r.repo ? { repo: r.repo.root } : r; }
  if (!READS.includes(op)) throw new GitError(`Unknown request "${op}".`);
  const repo = await repoOf(a.repo);
  if (op === 'state') return repo.snapshot();
  // Only the view keeps a repo in step with its remote. A plain read never changes anything.
  if (op === 'rev') return { ...(await repo.rev(+config.settings.autoFetch || 0, a.view === true)), focus: focus.n ? focus : undefined };
  return repo[op](a);
}

/* ---------- the same reads in portions that fit a model ---------- */
const CHARS = 40000, LINE = 2000, short = s => s.length > LINE ? s.slice(0, LINE) + '… (line cut)' : s;
/** A portion of a list. next says where the following one starts. */
function part(list, a, usual) {
  const start = Math.max(1, Math.floor(+a.start) || 1), max = Math.min(5000, Math.max(1, Math.floor(+a.lines) || usual)), items = [];
  let size = 0; for (const x of list.slice(start - 1, start - 1 + max)) { size += JSON.stringify(x).length; if (items.length && size > CHARS) break; items.push(x); }
  const end = start - 1 + items.length; return [items, { start, total: list.length, ...(end < list.length ? { next: end + 1 } : {}) }];
}
const linesOf = t => { const l = t.split('\n'); if (l[l.length - 1] === '') l.pop(); return l.map(short); };
export async function brief(op, a = {}) {
  if (a.view === true) return read(op, a);
  if (op === 'city') return read(op, { maxFiles: 100, maxCommits: 30, ...a });
  const r = await read(op, { ...a, all: true });
  if ((op === 'file' || op === 'diff') && r.text) { const [l, more] = part(linesOf(r.text), a, 500); return { ...r, text: l.join('\n'), ...more }; }
  if (op === 'blame') { const [lines, more] = part(r.lines.map(l => ({ h: l.h.slice(0, 10), a: l.a, d: new Date(l.d).toISOString().slice(0, 10), t: short(l.t) })), a, 200); return { lines, ...more }; }
  if (op === 'files') { const [files, more] = part(r.files, a, 1000); return { files, ...more }; }
  if (op === 'commit') { const [files, more] = part(r.files, a, 200); return { ...r, files, ...more, total: r.total }; }
  if (op === 'log') { const [commits, more] = part(r.commits, {}, 500); return { commits, more: r.more || !!more.next }; }
  if (op === 'state') { const [changes, more] = part(r.changes, a, 200), few = k => r[k].slice(0, 50); return { ...r, changes, changesTotal: more.total, next: more.next, branches: few('branches'), remotes: few('remotes'), tags: few('tags'), stashes: few('stashes'), totals: { branches: r.branches.length, remotes: r.remotes.length, tags: r.tags.length, stashes: r.stashes.length } }; }
  return r;
}

/** What an action would destroy for good, in words, or null when it can be taken back. */
export async function loses(op, a = {}) {
  if (!['discard', 'stashDrop', 'abort'].includes(op) && !(op === 'branchDelete' && a.force)) return null;
  const repo = await target(a); repo.cache = null; const s = await repo.snapshot(), at = ` in ${repo.root}`;
  if (op === 'abort') return s.doing ? `Abort the ${s.doing}${at}. Conflicts that were already fixed are lost` : null;
  if (op === 'branchDelete') return `Delete the branch "${a.name}" with all commits that are not merged${at}`;
  if (op === 'stashDrop') { const t = s.stashes[Math.floor(+a.index) || 0]; if (!t) throw new GitError('There is no such stash.'); return `Delete the stash "${t.text}"${at}`; }
  const by = new Map(s.changes.map(c => [c.path, c])), l = (Array.isArray(a.paths) ? a.paths : []).filter(p => by.has(p)); if (!l.length) throw new GitError('None of those files has changes.');
  return `Throw away the changes in ${l.length} file${l.length === 1 ? '' : 's'}${at}:\n` + l.slice(0, 15).map(p => `- ${p}${by.get(p).y === '?' ? ' (new, will be deleted)' : ''}`).join('\n') + (l.length > 15 ? `\n- and ${l.length - 15} more` : '');
}

/* ---------- writing ---------- */
async function target(a) {
  if (!a.repo && !current) throw new GitError('No repo is open yet. Open one with gitly_open or give its folder as args.repo.');
  return repoOf(a.repo || current);
}
export async function write(op, a = {}) {
  if (op === 'settings') {
    const s = a.settings; if (!s || typeof s !== 'object' || JSON.stringify(s).length > 20000) throw new GitError('Those settings are not valid.');
    config.settings = s; save(); return { ok: true };
  }
  if (op === 'forget') { config.recent = config.recent.filter(x => x !== a.target); save(); return { ok: true }; }
  if (op === 'clone') { const r = await open(a.target); return r.repo ? { ok: true, repo: r.repo.root } : { ok: true, ...r }; }
  const repo = await target(a);
  return { ok: true, repo: repo.root, out: await repo.act(op, a) };
}
