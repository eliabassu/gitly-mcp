#!/usr/bin/env node
// Gitly: turns any git repo into one HTML page that shows it as a 3D city.
// Usage: node gitly.mjs <folder or link> [--out gitly.html] [--name "Title"] [--files 900] [--commits 300] [--branches 10] [--depth N]
// The page gets file names, sizes and commit details. Never file contents, email addresses or folders of this computer.
import { mkdtempSync, existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GitError, Repo, parseLink, run } from './git.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), PER_COMMIT = 100;
const noMail = s => s.replace(/\s*<?[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>?/g, '');
const args = process.argv.slice(2), opt = {}, rest = [];
for (let i = 0; i < args.length; i++) args[i].startsWith('--') ? (opt[args[i].slice(2)] = args[++i]) : rest.push(args[i]);
const num = (k, d, max) => Math.min(max, Math.max(1, Math.floor(+opt[k]) || d));

const temp = mkdtempSync(join(tmpdir(), 'gitly-'));
async function find(target) {
  const link = parseLink(target);
  if (link) {
    console.log(`Downloading ${link.path} ...`); const dir = join(temp, 'repo');
    // No checkout: nothing from a stranger's repo is written out or run, only its history is read.
    await run(temp, ['clone', '--quiet', '--no-checkout', ...(opt.depth ? ['--depth', String(num('depth', 100, 1e6)), '--no-single-branch'] : []), '--', link.url, dir], { timeout: 1800000, env: { GIT_ALLOW_PROTOCOL: 'https:ssh' } })
      .catch(e => { throw new GitError(/not found|could not read Username|Authentication|terminal prompts/i.test(e.message) ? 'That repo does not exist, or it is private and there is no Git login for it here.' : `The download failed: ${e.message}`); });
    return { dir, name: link.path.split('/').pop(), remote: true };
  }
  const dir = resolve(target.replace(/^~(?=$|[\\/])/, homedir()));
  if (!existsSync(dir) || !statSync(dir).isDirectory()) throw new GitError(`There is no folder at ${dir}.`);
  const top = await run(dir, ['rev-parse', '--show-toplevel']).then(r => r.out.trim(), e => { if (/dubious ownership/.test(e.message)) throw new GitError(`Git does not trust ${dir} because another user owns it. Run: git config --global --add safe.directory "${dir}"`); if (/Install Git/.test(e.message)) throw e; return ''; });
  if (top) return { dir: resolve(top), name: basename(resolve(top)) };
  // A plain folder, such as an unpacked ZIP download: take one snapshot in a temporary repo. The folder itself stays untouched.
  const git = join(temp, 'snap.git'), g = (...a) => run(dir, ['--git-dir=' + git, '--work-tree=' + dir, '-c', 'core.autocrlf=false', '-c', 'core.safecrlf=false', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=' + join(temp, 'none'), '-c', 'user.name=Gitly', '-c', 'user.email=gitly@localhost', ...a]);
  await run(temp, ['init', '-q', '--bare', '-b', 'main', git]); await g('add', '-A'); await g('commit', '-q', '--allow-empty', '-m', 'Snapshot of the folder');
  return { dir: git, name: basename(dir), remote: true, plain: true };
}

/** Message and changed files of many commits, in two git runs instead of three per commit. */
async function details(repo, hashes) {
  const log = (...a) => repo.git(['log', '--no-walk', '--stdin', '-z', '--diff-merges=first-parent', '--root', ...a], { input: hashes.join('\n') + '\n', max: 512 << 20, timeout: 600000 }), out = {};
  const parts = t => t.split('\x01').slice(1).map(x => { const i = x.lastIndexOf('\x02'); return [x.slice(0, i).split('\x1f'), x.slice(i + 1).split('\0').map(l => l.replace(/^\n+/, ''))]; });
  for (const [[h, p, a, d, m], t] of parts(await log('-M', '--name-status', '--format=%x01%H%x1f%P%x1f%an%x1f%aI%x1f%B%x02'))) {
    const files = []; for (let i = 0; i < t.length;) { const st = t[i++]; if (!/^[A-Z]\d*$/.test(st)) continue; const from = /^[RC]/.test(st) ? t[i++] : undefined; files.push({ path: t[i++], from, st: st[0], add: null, del: null }); }
    out[h.slice(0, 10)] = { h, p: p.split(' ').filter(Boolean), a: noMail(a) || 'Unknown', d, message: noMail(m).trim(), total: files.length, files: files.slice(0, PER_COMMIT) };
  }
  for (const [[h], t] of parts(await log('--no-renames', '--numstat', '--format=%x01%H%x02'))) {
    const by = new Map(out[h.slice(0, 10)].files.map(f => [f.path, f]));
    for (const l of t) { const [a, d, ...p] = l.split('\t'), f = by.get(p.join('\t')); if (f && a !== '-') { f.add = +a; f.del = +d; } }
  }
  return out;
}

async function main() {
  if (!rest[0]) throw new GitError('Say which repo: a folder or a link like https://github.com/owner/repo');
  const from = await find(rest[0]), repo = new Repo(from.dir), name = opt.name || from.name, commitsMax = num('commits', 300, 500);
  repo.name = name;
  // One fixed state for the whole page, without what only belongs on this computer.
  const bare = from.plain ? await run(from.dir, ['rev-parse', 'HEAD']).then(r => r.out.trim()) : null;
  const s = bare ? { branch: 'main', head: bare, upstream: null, changes: [], branches: [{ name: 'main', tip: bare, track: '', date: new Date().toISOString(), subject: 'Snapshot of the folder' }], remotes: [], tags: [], citySig: bare } : { ...await repo.snapshot() };
  if (!s.head) throw new GitError('This repo has no commits yet, so there is nothing to show.');
  const tags = s.tags.length, tidy = l => l.slice(0, 200).map(b => ({ name: b.name, tip: b.tip, track: '', date: b.date, subject: noMail(b.subject || '') }));
  Object.assign(s, { root: name, name, managed: false, ahead: 0, behind: 0, stashes: [], doing: null, sig: s.citySig, changes: from.remote ? [] : s.changes.filter(c => c.y !== '?' && c.x !== 'A') });
  repo.snapshot = async () => s;
  const city = await repo.city({ maxFiles: num('files', 900, 3000), maxCommits: commitsMax, maxBranches: num('branches', 10, 40) });
  const log = await repo.log({ limit: commitsMax });
  const files = [...new Set((await repo.git(['ls-tree', '-r', '--name-only', '-z', '--full-tree', 'HEAD'])).split('\0').filter(Boolean))].sort();
  const all = await details(repo, [...new Set([...log.commits.map(c => c.h), ...(await repo.git(['rev-parse', ...city.commits.map(c => c.h)])).split('\n').filter(Boolean)])]);
  for (const c of [...log.commits, ...city.commits]) { c.a = noMail(c.a) || 'Unknown'; c.s = noMail(c.s); }
  const shallow = !from.plain && (await repo.try(['rev-parse', '--is-shallow-repository'])).trim() === 'true';
  Object.assign(s, { branches: tidy(s.branches), remotes: tidy(s.remotes.filter(r => !s.branches.some(b => b.tip === r.tip && r.name.endsWith('/' + b.name)))), tags: tidy(s.tags) });
  const data = { made: new Date().toISOString(), state: s, city, log: log.commits, more: log.more, commits: all, files: files.slice(0, 20000), filesTotal: files.length };
  const esc = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const page = readFileSync(join(HERE, '..', 'assets', 'template.html'), 'utf8').replace('__TITLE__', () => esc(name + ' city')).replace('"__DATA__"', () => JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029'));
  const out = resolve(opt.out || 'gitly.html'); writeFileSync(out, page);
  console.log(`Wrote ${out} (${Math.round(Buffer.byteLength(page) / 1024)} KB)\n${name}: ${files.length} files, ${city.commitTotal} commits (newest ${city.commits.length} shown), ${city.branchTotal} branches, ${tags} tags`);
  if (shallow) console.log('Note: this is a shallow clone, so older history is missing.');
  if (from.plain) console.log('Note: this folder has no Git history, so the page shows its files as one snapshot.');
}
main().catch(e => { console.error('Gitly: ' + (e instanceof GitError ? e.message : e.stack)); process.exitCode = 1; }).finally(() => { try { rmSync(temp, { recursive: true, force: true, maxRetries: 3 }); } catch { /* the system clears its temp folder */ } });
