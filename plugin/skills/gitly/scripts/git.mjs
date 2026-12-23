// Copy of server/git.mjs. Change that file, then run: npm run build:page
// Everything that touches git. Arguments are always passed as a list (never through a shell),
// refs may not start with "-", and paths are literal and sit after "--".
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, realpathSync, rmSync, statSync } from 'node:fs';
import { readFile, lstat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve, sep } from 'node:path';

export const HOME = process.env.GITLY_HOME || join(homedir(), '.gitly');
const CLONES = join(HOME, 'repos');
const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';
const ENV = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_LITERAL_PATHSPECS: '1', GIT_EDITOR: 'true', GIT_MERGE_AUTOEDIT: 'no', LC_ALL: 'C.UTF-8', LANGUAGE: 'en' };
for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete ENV[k];

export class GitError extends Error {}

export function run(cwd, args, { input, env, timeout = 120000, max = 64 << 20, onErr } = {}) {
  return new Promise((ok, fail) => {
    const p = spawn('git', ['-c', 'core.quotepath=off', ...args], { cwd, env: { ...ENV, ...env }, windowsHide: true });
    const out = []; let size = 0, err = '', cut = false;
    const timer = setTimeout(() => { cut = true; p.kill(); }, timeout);
    p.stdout.on('data', d => { size += d.length; if (size <= max) out.push(d); else if (!cut) { cut = true; p.kill(); } });
    p.stderr.on('data', d => { err = (err + d).slice(-8000); onErr?.(String(d)); });
    p.on('error', e => { clearTimeout(timer); fail(new GitError(e.code === 'ENOENT' ? 'Git was not found. Install Git and restart Gitly.' : e.message)); });
    p.on('close', code => {
      clearTimeout(timer);
      const text = Buffer.concat(out).toString('utf8');
      if (code === 0 && !cut) return ok({ out: text, err });
      fail(new GitError(cut ? `git ${args[0]} took too long or returned too much.` : (err.trim() || text.trim() || `git ${args[0]} failed.`).replace(/^(fatal|error): /, '')));
    });
    p.stdin.on('error', () => {});
    p.stdin.end(input ?? '');
  });
}

const need = (v, what) => { if (typeof v !== 'string' || !v || v.includes('\0')) throw new GitError(`Missing ${what}.`); return v; };
const ref = v => { need(v, 'branch or commit'); if (/^-|[\s~^:?*[\\]|\.\./.test(v)) throw new GitError(`"${v}" is not a valid name.`); return v; };
const list = v => { if (!Array.isArray(v) || !v.length) throw new GitError('No files given.'); return v.map(x => need(x, 'file')); };
const int = (v, d, max) => Math.min(max, Math.max(0, Number.isFinite(+v) && v !== undefined && v !== null ? Math.floor(+v) : d));

export class Repo {
  constructor(root, managed) { this.root = root; this.managed = managed; this.name = basename(root); this.lock = Promise.resolve(); this.fetched = 0; }

  git(args, o) { return run(this.root, args, { env: { GIT_OPTIONAL_LOCKS: '0' }, ...o }).then(r => r.out); }
  try(args, o) { return this.git(args, o).catch(() => ''); }
  /** Changes run one after another so two clicks cannot fight over the index. */
  write(args, o) {
    const job = this.lock.then(() => run(this.root, args, { env: { GIT_OPTIONAL_LOCKS: '1' }, timeout: 300000, ...o }));
    this.lock = job.catch(() => {}); this.cache = null;
    return job.then(r => (this.cache = null, (r.out + '\n' + r.err).trim()));
  }

  /* ---------- live state ---------- */
  async snapshot() {
    const c = this.cache;
    if (c && Date.now() - c.at < c.keep) return c.value;
    if (this.pending) return this.pending;
    return (this.pending = this.#read().finally(() => { this.pending = null; }));
  }
  async #read() {
    const t0 = Date.now();
    const [status, refs, stash] = await Promise.all([
      this.git(['status', '--porcelain=v2', '--branch', '-z', '-uall']),
      this.git(['for-each-ref', '--sort=-committerdate', '--format=%(refname)%09%(objectname)%09%(*objectname)%09%(upstream:short)%09%(upstream:track,nobracket)%09%(committerdate:iso-strict)%09%(contents:subject)', 'refs/heads', 'refs/remotes', 'refs/tags']),
      this.try(['stash', 'list', '--format=%gd%x09%aI%x09%gs']),
    ]);
    const s = { root: this.root, name: this.name, managed: !!this.managed, branch: null, head: null, upstream: null, ahead: 0, behind: 0, changes: [], branches: [], remotes: [], tags: [], stashes: [] };
    const parts = status.split('\0');
    for (let i = 0; i < parts.length; i++) {
      const l = parts[i];
      if (l.startsWith('# branch.oid ')) s.head = l.slice(13) === '(initial)' ? null : l.slice(13);
      else if (l.startsWith('# branch.head ')) { s.branch = l.slice(14); if (s.branch === '(detached)') s.branch = null; }
      else if (l.startsWith('# branch.upstream ')) s.upstream = l.slice(18);
      else if (l.startsWith('# branch.ab ')) { const [a, b] = l.slice(12).split(' '); s.ahead = +a; s.behind = -b; }
      else if (l[0] === '?') s.changes.push({ path: l.slice(2), x: '.', y: '?' });
      else if ('12u'.includes(l[0]) && l[1] === ' ') {
        const f = l.split(' '), n = { 1: 8, 2: 9, u: 10 }[l[0]], c = { path: f.slice(n).join(' '), x: f[1][0], y: f[1][1] };
        if (l[0] === '2') c.from = parts[++i];
        if (l[0] === 'u') c.conflict = true;
        s.changes.push(c);
      }
    }
    for (const l of refs.split('\n').filter(Boolean)) {
      const [r, oid, peeled, upstream, track, date, subject] = l.split('\t');
      if (r.startsWith('refs/heads/')) s.branches.push({ name: r.slice(11), tip: oid, upstream, track, date, subject });
      else if (r.startsWith('refs/remotes/')) { if (!r.endsWith('/HEAD')) s.remotes.push({ name: r.slice(13), tip: oid, date, subject }); }
      else s.tags.push({ name: r.slice(10), tip: peeled || oid, date, subject });
    }
    s.stashes = stash.split('\n').filter(Boolean).map(l => { const [id, date, text] = l.split('\t'); return { id, date, text }; });
    const gd = (await this.gitDir());
    s.doing = existsSync(join(gd, 'MERGE_HEAD')) ? 'merge' : existsSync(join(gd, 'CHERRY_PICK_HEAD')) ? 'cherry-pick' : existsSync(join(gd, 'REVERT_HEAD')) ? 'revert' : existsSync(join(gd, 'rebase-merge')) || existsSync(join(gd, 'rebase-apply')) ? 'rebase' : null;
    // Edits to an already changed file don't alter git status, so file times go into the signature too.
    const times = await Promise.all(s.changes.slice(0, 1500).map(c => lstat(join(this.root, c.path)).then(x => x.mtimeMs + ':' + x.size, () => '-')));
    const h = x => createHash('sha1').update(x).digest('hex').slice(0, 16);
    s.sig = h([status, refs, stash, s.doing, times].join('\n'));
    s.citySig = h([s.head, refs, s.changes.filter(c => c.y === '?').map(c => c.path)].join('\n'));
    const ms = Date.now() - t0;
    this.cache = { at: Date.now(), keep: Math.max(900, ms * 4), value: s };
    return s;
  }
  async gitDir() { return (this.gd ||= resolve(this.root, (await this.git(['rev-parse', '--git-dir'])).trim())); }

  async rev(autoFetch, follow) {
    // Repos opened by link follow the remote. Local repos only do so when auto-fetch is switched on.
    const gap = !follow ? 0 : this.managed ? 60000 : autoFetch > 0 ? autoFetch * 60000 : 0;
    if (gap && !this.fetching && Date.now() - this.fetched > gap) {
      this.fetched = Date.now();
      this.fetching = this.write(['fetch', '--all', '--prune', '--quiet']).then(async () => {
        const s = await this.snapshot();
        if (this.managed && s.behind && !s.ahead && !s.changes.length) await this.write(['merge', '--ff-only', '@{u}']);
      }).catch(() => {}).finally(() => { this.fetching = null; });
    }
    const s = await this.snapshot();
    return { sig: s.sig, citySig: s.citySig };
  }

  /* ---------- history ---------- */
  async log({ ref: r, q, author, path, skip, limit } = {}) {
    if (!(await this.snapshot()).head) return { commits: [], more: false };
    const n = int(limit, 80, 500), a = ['log', '--date-order', `--skip=${int(skip, 0, 1e7)}`, `-n${n + 1}`, '--format=%H%x1f%P%x1f%an%x1f%aI%x1f%D%x1f%s%x1e', '--decorate=full'];
    if (q) a.push('-i', '-F', `--grep=${need(q, 'search text')}`);
    if (author) a.push('-i', `--author=${need(author, 'author')}`);
    a.push(...(r ? [ref(r)] : ['HEAD', '--branches', '--remotes', '--tags']), '--');
    if (path) a.push(need(path, 'file'));
    let out = await this.git(a);
    // A search for a hash should find that commit as well.
    if (q && !skip && /^[0-9a-f]{5,40}$/i.test(q)) out = await this.try(['log', '-1', a[4], '--decorate=full', q, '--']) + out;
    const commits = out.split('\x1e').map(x => x.trim()).filter(Boolean).map(l => {
      const [h, p, an, d, refs, s] = l.split('\x1f');
      return { h, p: p.split(' ').filter(Boolean), a: an, d, s, refs: refs.split(', ').filter(x => x && !x.endsWith('/HEAD')).map(x => {
        const head = x.startsWith('HEAD -> '); if (head) x = x.slice(8);
        return { head: head || x === 'HEAD', kind: x.startsWith('tag: ') ? 'tag' : x.startsWith('refs/remotes/') ? 'remote' : 'branch', name: x.replace(/^tag: /, '').replace(/^refs\/(heads|remotes|tags)\//, '') };
      }) };
    });
    return { commits: commits.slice(0, n), more: commits.length > n };
  }
  async commit({ hash }) {
    const f = (await this.git(['show', '-s', '--format=%H%x1f%P%x1f%an%x1f%aI%x1f%cn%x1f%B', ref(hash), '--'])).split('\x1f');
    const parents = f[1].split(' ').filter(Boolean), base = parents[0] || EMPTY_TREE;
    const [names, nums] = await Promise.all([this.git(['diff', '--name-status', '-M', '-z', base, f[0], '--']), this.git(['diff', '--numstat', '--no-renames', '-z', base, f[0], '--'])]);
    const count = new Map(nums.split('\0').filter(Boolean).map(l => { const [a, d, ...p] = l.split('\t'); return [p.join('\t'), [a === '-' ? null : +a, d === '-' ? null : +d]]; }));
    const files = [], t = names.split('\0');
    for (let i = 0; i < t.length - 1;) { const st = t[i++], from = /^[RC]/.test(st) ? t[i++] : undefined, path = t[i++]; const [add, del] = count.get(path) || [0, 0]; files.push({ path, from, st: st[0], add, del }); }
    return { h: f[0], p: parents, a: f[2], d: f[3], committer: f[4], message: f[5].trim(), total: files.length, files: files.slice(0, 1500) };
  }

  /* ---------- diffs and files ---------- */
  async diff({ kind, path, from, hash }) {
    need(path, 'file');
    const base = ['diff', '--no-ext-diff', '--no-textconv', '--no-color', '-M'], paths = from ? [need(from, 'file'), path] : [path];
    let text;
    if (kind === 'commit') { const p = (await this.git(['rev-parse', `${ref(hash)}^@`])).split('\n')[0]; text = await this.git([...base, p || EMPTY_TREE, hash, '--', ...paths]); }
    else if (kind === 'staged') text = await this.git([...base, '--cached', '--', ...paths]);
    else if (kind === 'untracked') {
      const f = await this.file({ path });
      if (f.binary) return { text: '', binary: true };
      const l = f.text.replace(/\n$/, '').split('\n'); text = f.text ? `@@ -0,0 +1,${l.length} @@\n` + l.map(x => '+' + x).join('\n') : '';
    } else text = await this.git([...base, '--', ...paths]);
    return { text: text.slice(0, 600000), cut: text.length > 600000, binary: /^Binary files /m.test(text) };
  }
  inside(path) {
    const full = resolve(this.root, need(path, 'file')), base = this.root.endsWith(sep) ? this.root : this.root + sep;
    let real; try { real = realpathSync(full); } catch { throw new GitError('That file is not in the folder any more.'); }
    if (!real.startsWith(base) || real.slice(base.length).split(sep)[0].toLowerCase() === '.git') throw new GitError('That file is outside the repo.');
    return real;
  }
  async file({ path, ref: r, all }) {
    let buf;
    if (r) buf = Buffer.from(await this.git(['show', `${ref(r)}:${need(path, 'file')}`]));
    else { const real = this.inside(path); if (statSync(real).size > 2 << 20) return { text: '', big: true }; buf = await readFile(real); }
    if (buf.subarray(0, 8000).includes(0)) return { text: '', binary: true };
    return all ? { text: buf.toString('utf8') } : { text: buf.toString('utf8').slice(0, 600000), cut: buf.length > 600000 };
  }
  async files({ under, all } = {}) { const l = (await this.git(['ls-files', '-z', '-c', '-o', '--exclude-standard'])).split('\0').filter(Boolean); const u = [...new Set(l)].filter(p => !under || p.startsWith(under)).sort(); return { files: all ? u : u.slice(0, 20000), total: u.length }; }
  async blame({ path, all }) {
    const out = await this.git(['blame', '--line-porcelain', '--', need(path, 'file')]), lines = []; let c = {};
    for (const l of out.split('\n')) {
      if (l[0] === '\t') { lines.push({ ...c, t: l.slice(1) }); continue; }
      const m = /^([0-9a-f]{40}) /.exec(l); if (m) c = { h: m[1] };
      else if (l.startsWith('author ')) c.a = l.slice(7); else if (l.startsWith('author-time ')) c.d = +l.slice(12) * 1000; else if (l.startsWith('summary ')) c.s = l.slice(8);
    }
    return all ? { lines } : { lines: lines.slice(0, 8000), cut: lines.length > 8000 };
  }

  /* ---------- data for the 3D city ---------- */
  async city({ maxFiles, maxCommits, maxBranches } = {}) {
    maxFiles = int(maxFiles, 900, 3000); maxCommits = int(maxCommits, 200, 1000); maxBranches = int(maxBranches, 10, 40) || 1;
    const s = await this.snapshot(), short = h => h.slice(0, 10), current = s.branch || 'HEAD';
    const branches = s.branches.map(b => ({ name: b.name, tip: b.tip })), have = new Map(branches.map(b => [b.name, b.tip]));
    for (const r of s.remotes) { const n = r.name.replace(/^[^/]+\//, ''); if (have.get(n) !== r.tip) { branches.push({ name: have.has(n) ? r.name : n, tip: r.tip }); if (!have.has(n)) have.set(n, r.tip); } }
    const branchTotal = branches.length;
    branches.sort((a, b) => (b.name === current) - (a.name === current)); branches.splice(maxBranches);
    let commits = [], total = 0, files = [], old = null;
    if (s.head) {
      const raw = await this.git(['log', 'HEAD', ...branches.map(b => b.tip), '--date-order', '--no-renames', '--diff-merges=first-parent', '-n', String(maxCommits), '--name-only', '--format=%x01%H%x02%P%x02%an%x02%aI%x02%s%x02', '--']);
      commits = raw.split('\x01').slice(1).map(b => { const [h, p, a, d, sub, f] = b.split('\x02'); return { h, p: p.split(' ').filter(Boolean), a, d, s: sub, files: f.split('\n').filter(Boolean) }; }).reverse();
      total = +(await this.git(['rev-list', '--count', 'HEAD', '--branches', '--remotes', '--']));
      if (total > commits.length && commits[0]) old = new Set((await this.try(['ls-tree', '-r', '--name-only', '-z', '--full-tree', commits[0].h])).split('\0'));
      files = (await this.git(['ls-tree', '-r', '-l', '-z', '--full-tree', 'HEAD'])).split('\0').filter(Boolean).map(l => { const t = l.indexOf('\t'), m = l.slice(0, t).split(/\s+/); return m[1] === 'blob' ? { p: l.slice(t + 1), z: +m[3] || 0, c: [] } : null; }).filter(Boolean);
    }
    const by = new Map(files.map(f => [f.p, f]));
    commits.forEach((c, i) => c.files.forEach(p => by.get(p)?.c.push(i)));
    const fileTotal = files.length;
    for (const c of s.changes) if (!by.has(c.path) && c.y !== 'D' && files.length < fileTotal + 400) { const st = await lstat(join(this.root, c.path)).catch(() => null); if (st?.isFile()) files.push({ p: c.path, z: st.size, c: [], fresh: 1 }); }
    if (files.length > maxFiles) {
      const rank = files.sort((a, b) => (b.fresh || 0) - (a.fresh || 0) || b.c.length - a.c.length || b.z - a.z), fold = new Map();
      for (const f of rank.slice(maxFiles)) {
        const dir = f.p.split('/').slice(0, -1).slice(0, 3).join('/'), g = fold.get(dir) || { p: (dir ? dir + '/' : '') + '(more files)', z: 0, c: [], more: 0 };
        g.z += f.z; g.more++; for (const i of f.c) g.c.push(i); fold.set(dir, g);
      }
      for (const g of fold.values()) g.c = [...new Set(g.c)].sort((a, b) => a - b);
      files = [...rank.slice(0, maxFiles), ...fold.values()];
    }
    if (old) for (const f of files) if (f.more || old.has(f.p)) f.old = 1;
    return { name: this.name, current, head: s.head ? short(s.head) : '', fileTotal, commitTotal: total, branchTotal, sig: s.citySig,
      branches: branches.map(b => ({ name: b.name, tip: short(b.tip) })),
      commits: commits.map(c => ({ h: short(c.h), p: c.p.map(short), a: c.a, d: c.d, s: c.s, n: c.files.length })), files };
  }

  /* ---------- actions ---------- */
  async act(op, a = {}) {
    // git stash uses pathspec magic internally, so literal paths must be off for it.
    const w = (...x) => this.write(x), st = (...x) => this.write(['stash', ...x], { env: { GIT_LITERAL_PATHSPECS: '0' } }), snap = () => { this.cache = null; return this.snapshot(); };
    // Command lines have a maximum length, 32767 characters on Windows, so many files go in several runs.
    const each = async (cmd, paths) => { let l = [], n = 0; const out = []; for (const p of paths) { if (l.length && n + p.length > 20000) { out.push(await w(...cmd, '--', ...l)); l = []; n = 0; } l.push(p); n += p.length + 3; } if (l.length) out.push(await w(...cmd, '--', ...l)); return out.filter(Boolean).join('\n'); };
    switch (op) {
      case 'stage': return each(['add', '-A'], list(a.paths));
      case 'stageAll': return w('add', '-A');
      case 'unstage': return (await snap()).head ? each(['reset', '-q', 'HEAD'], list(a.paths)) : each(['rm', '-r', '-q', '--cached'], list(a.paths));
      case 'unstageAll': return (await snap()).head ? w('reset', '-q', 'HEAD') : w('rm', '-r', '-q', '--cached', '--', '.');
      case 'discard': {
        const by = new Map((await snap()).changes.map(c => [c.path, c])), all = list(a.paths), fresh = all.filter(p => by.get(p)?.y === '?'), known = all.filter(p => by.has(p) && by.get(p).y !== '?');
        await each(['restore', '--worktree'], known);
        await each(['clean', '-f', '-q'], fresh);
        return `Discarded ${known.length + fresh.length}.`;
      }
      case 'commit': {
        const m = typeof a.message === 'string' ? a.message.trim() : ''; if (!m) throw new GitError('Write a commit message first.');
        return this.write(['commit', ...(a.amend ? ['--amend'] : []), '-F', '-'], { input: m + '\n' });
      }
      case 'undoCommit': { const s = await snap(); if (!s.head || !(await this.try(['rev-parse', '--verify', '-q', 'HEAD~1']))) throw new GitError('There is no earlier commit to go back to.'); return w('reset', '--soft', 'HEAD~1'); }
      case 'switch': {
        const n = ref(a.name), s = await snap(); if (a.detach) return w('switch', '--detach', n);
        const r = s.remotes.find(x => x.name === n);
        if (r && !s.branches.some(b => b.name === n)) { const l = n.replace(/^[^/]+\//, ''); return s.branches.some(b => b.name === l) ? w('switch', l) : w('switch', '-c', l, '--track', n); }
        return w('switch', n);
      }
      case 'branchCreate': return a.stay ? w('branch', ref(a.name), ...(a.from ? [ref(a.from)] : [])) : w('switch', '-c', ref(a.name), ...(a.from ? [ref(a.from)] : []));
      case 'branchDelete': return w('branch', a.force ? '-D' : '-d', ref(a.name));
      case 'branchRename': return w('branch', '-m', ref(a.name), ref(a.to));
      case 'tagCreate': return w('tag', ref(a.name), ...(a.from ? [ref(a.from)] : []));
      case 'merge': return w('merge', '--no-edit', ref(a.name));
      case 'revert': return w('revert', '--no-edit', ...((await this.commit({ hash: a.hash })).p.length > 1 ? ['-m', '1'] : []), ref(a.hash));
      case 'cherryPick': return w('cherry-pick', ...((await this.commit({ hash: a.hash })).p.length > 1 ? ['-m', '1'] : []), ref(a.hash));
      case 'abort': { const d = (await snap()).doing; if (!d) throw new GitError('Nothing to abort.'); return w(d, '--abort'); }
      case 'fetch': this.fetched = Date.now(); return w('fetch', '--all', '--prune');
      case 'pull': return a.merge ? w('pull', '--no-rebase', '--no-edit') : w('pull', '--ff-only');
      case 'push': {
        const s = await snap(); if (!s.branch) throw new GitError('You are not on a branch, so there is nothing to push.');
        if (s.upstream) return w('push');
        const remotes = (await this.git(['remote'])).split('\n').filter(Boolean); if (!remotes.length) throw new GitError('This repo has no remote to push to.');
        return w('push', '-u', remotes.includes('origin') ? 'origin' : remotes[0], s.branch);
      }
      case 'stash': return st('push', '-u', ...(a.message ? ['-m', need(a.message, 'message')] : []));
      case 'stashApply': return st(a.keep ? 'apply' : 'pop', `stash@{${int(a.index, 0, 1e4)}}`);
      case 'stashDrop': return st('drop', `stash@{${int(a.index, 0, 1e4)}}`);
      default: throw new GitError(`Unknown action "${op}".`);
    }
  }
}

/* ---------- opening repos ---------- */
const open = new Map(), clones = new Map();

export function parseLink(t) {
  let u = t.trim();
  if (/^(www\.)?(github|gitlab)\.com\/|^bitbucket\.org\//i.test(u)) u = 'https://' + u;
  if (/^git@[\w.-]+:[\w./~-]+$/.test(u)) { const [h, p] = u.slice(4).split(/:(.+)/); return { url: u, host: h, path: p.replace(/\.git$/, '') }; }
  if (!/^https:\/\//i.test(u)) return null;
  let x; try { x = new URL(u); } catch { return null; }
  if (x.username || x.password) throw new GitError('Remove the login from the link. Git uses the login saved on this computer.');
  let p = x.pathname.replace(/^\/+|\/+$/g, '').replace(/\.git$/, '');
  if (/^(www\.)?(github\.com|bitbucket\.org)$/i.test(x.hostname)) p = p.split('/').slice(0, 2).join('/'); else p = p.split('/-/')[0];
  if (p.split('/').length < 2 || p.split('/').some(s => !/^[\w.~-]+$/.test(s) || /^\.+$/.test(s))) throw new GitError('That link does not point to a repo.');
  return { url: `https://${x.host}/${p}.git`, host: x.host.replace(/[^\w.-]/g, '_'), path: p };
}

/** Opens a folder or a link. A link that is still downloading returns { cloning }. Without clone, a link that is not on this computer yet returns { clone }. */
export async function openRepo(target, { clone } = {}) {
  need(target, 'folder or link');
  const link = parseLink(target);
  let dir = link ? join(CLONES, link.host, ...link.path.split('/')) : resolve(target.replace(/^~(?=$|[\\/])/, homedir()).replace(/^"|"$/g, ''));
  if (link) {
    const c = clones.get(dir);
    if (c?.error) { clones.delete(dir); throw new GitError(c.error); }
    if (c && !c.done) return { cloning: link.path, progress: c.progress };
    if (!existsSync(join(dir, '.git'))) {
      if (!clone) return { clone: link.path };
      const job = { progress: 'Connecting' }; clones.set(dir, job); mkdirSync(dirname(dir), { recursive: true });
      const tmp = dir + '.part'; rmSync(tmp, { recursive: true, force: true });
      run(CLONES, ['clone', '--progress', '--', link.url, tmp], { timeout: 1800000, env: { GIT_ALLOW_PROTOCOL: 'https:ssh' }, onErr: d => { const m = [...d.matchAll(/(Receiving objects|Resolving deltas|Updating files): +(\d+)%/g)].pop(); if (m) job.progress = `${m[1]} ${m[2]}%`; } })
        .then(async () => { const { renameSync } = await import('node:fs'); renameSync(tmp, dir); job.done = true; })
        .catch(e => { rmSync(tmp, { recursive: true, force: true }); job.error = /not found|could not read Username|Authentication|terminal prompts/i.test(e.message) ? 'Repo not found, or this computer has no Git login with access to it.' : e.message; });
      return { cloning: link.path, progress: job.progress };
    }
  }
  if (!existsSync(dir)) throw new GitError(`There is no folder at ${dir}.`);
  let root; try { root = (await run(dir, ['rev-parse', '--show-toplevel'])).out.trim(); } catch (e) {
    if (/dubious ownership/.test(e.message)) throw new GitError('Git does not trust this folder because another user owns it. Add it to safe.directory in Git first.');
    throw new GitError(/not found\. Install/.test(e.message) ? e.message : `${dir} is not a git repo.`);
  }
  root = realpathSync(resolve(root));
  if (!open.has(root)) open.set(root, new Repo(root, root.startsWith((existsSync(CLONES) ? realpathSync(CLONES) : CLONES) + sep)));
  return { repo: open.get(root) };
}
