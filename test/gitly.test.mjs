// node --test   (uses throwaway repos in the temp folder, never yours)
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, test } from 'node:test';
import { Script } from 'node:vm';

const tmp = realpathSync.native(mkdtempSync(join(tmpdir(), 'gitly-'))), entry = join(dirname(fileURLToPath(import.meta.url)), '..', 'server', 'index.mjs');
process.env.GITLY_HOME = join(tmp, 'home');
const { openRepo, parseLink } = await import('../server/git.mjs');
const { startWeb } = await import('../server/web.mjs');
const sh = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: 'pipe' }).trim();
const up = join(tmp, 'up.git'), dir = join(tmp, 'work'); mkdirSync(up); sh(up, 'init', '-q', '--bare', '-b', 'main');
mkdirSync(dir); sh(dir, 'init', '-q', '-b', 'main'); sh(dir, 'config', 'user.name', 'T'); sh(dir, 'config', 'user.email', 't@e.x'); sh(dir, 'config', 'commit.gpgsign', 'false'); sh(dir, 'config', 'core.autocrlf', 'false'); sh(dir, 'remote', 'add', 'origin', up);
const put = (f, t) => { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), t); };
const ODD = `src/über uns [x]${process.platform === 'win32' ? '' : '*'}.txt`; // Windows does not allow * in names
const { repo } = await openRepo(dir), state = () => { repo.cache = null; return repo.snapshot(); }, paths = s => s.changes.map(c => c.x + c.y + ' ' + c.path);
after(() => setTimeout(() => process.exit(), 50));

test('the skill has up-to-date copies and pages that parse', async () => {
  const { skillFiles } = await import('../server/build-page.mjs'), { page } = await import('../server/page.mjs'), root = join(dirname(entry), '..');
  for (const [f, t] of Object.entries(skillFiles())) assert.ok(readFileSync(join(root, f), 'utf8').replace(/\r\n/g, '\n') === t, f + ' is out of date, run: npm run build:page');
  for (const p of [page('web'), skillFiles()['plugin/skills/gitly/assets/template.html']]) for (const [, js] of p.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Script(js);
});
test('the skill turns a repo, or a folder without Git, into a page', async () => {
  const script = join(dirname(entry), '..', 'plugin', 'skills', 'gitly', 'scripts', 'gitly.mjs'), r = join(tmp, 'skill repo'), g = (...a) => sh(r, ...a), out = join(tmp, 'city.html');
  const make = (...a) => { const log = execFileSync(process.execPath, [script, ...a, '--out', out], { encoding: 'utf8', stdio: 'pipe' }), t = readFileSync(out, 'utf8'), m = /window\.GITLY=(.*);<\/script>/.exec(t); return { log, t, d: JSON.parse(m[1]).data }; };
  mkdirSync(join(r, 'src'), { recursive: true }); g('init', '-q', '-b', 'main'); for (const [k, v] of [['user.name', 'Ann'], ['user.email', 'ann@secret.example'], ['commit.gpgsign', 'false'], ['core.autocrlf', 'false']]) g('config', k, v);
  writeFileSync(join(r, 'src', 'a.js'), 'TOP_SECRET\n'); g('add', '-A'); g('commit', '-qm', 'one </script><b>'); g('mv', 'src/a.js', 'src/b.js'); writeFileSync(join(r, 'c.txt'), '1\n2\n'); g('add', '-A'); g('commit', '-qm', 'two\n\nCo-Authored-By: Bob <bob@secret.example>');
  g('switch', '-qc', 'side', 'HEAD~1'); writeFileSync(join(r, 'd.txt'), 'x\n'); g('add', '-A'); g('commit', '-qm', 'three'); g('switch', '-q', 'main'); g('merge', '-q', '--no-edit', 'side'); writeFileSync(join(r, 'private-notes.txt'), 'x'); writeFileSync(join(r, 'c.txt'), 'edit');
  const before = g('status', '--porcelain'), { t, d } = make(r); assert.equal(g('status', '--porcelain'), before);
  assert.deepEqual(d.files, ['c.txt', 'd.txt', 'src/b.js']); assert.equal(d.log.length, 4); assert.equal(d.state.branch, 'main'); assert.deepEqual(d.state.branches.map(b => b.name).sort(), ['main', 'side']);
  const c = s => { const x = d.log.find(l => l.s.startsWith(s)); return d.commits[x.h.slice(0, 10)]; };
  assert.deepEqual(c('two').files.map(f => [f.st, f.path, f.from, f.add]), [['A', 'c.txt', undefined, 2], ['R', 'src/b.js', 'src/a.js', 1]]); assert.equal(c('two').message, 'two\n\nCo-Authored-By: Bob'); assert.deepEqual(c('Merge').files.map(f => f.path), ['d.txt']); assert.equal(c('one').files[0].st, 'A');
  for (const s of ['secret.example', 'TOP_SECRET', 'private-notes', 'one </script>', tmp, tmp.replaceAll('\\', '\\\\')]) assert.ok(!t.includes(s), s); assert.deepEqual(d.state.changes.map(x => x.path), ['c.txt']);
  const plain = join(tmp, 'plain'); mkdirSync(plain); writeFileSync(join(plain, 'x.txt'), 'x'); const p = make(plain); assert.match(p.log, /no Git history/); assert.deepEqual(p.d.files, ['x.txt']); assert.ok(!existsSync(join(plain, '.git')));
  assert.throws(() => make(join(tmp, 'missing')), /There is no folder/);
});
test('a repo without commits works', async () => {
  put('a.txt', 'one\n'); let s = await state(); assert.equal(s.head, null); assert.deepEqual(paths(s), ['.? a.txt']);
  assert.equal((await repo.city()).files.length, 1); assert.deepEqual((await repo.log()).commits, []);
  await repo.act('stageAll'); await repo.act('unstageAll'); assert.deepEqual(paths(await state()), ['.? a.txt']);
  await repo.act('stage', { paths: ['a.txt'] }); await repo.act('commit', { message: 'first' }); assert.equal((await state()).changes.length, 0);
});
test('stage, unstage, amend, undo, odd names', async () => {
  put(ODD, 'hi\n'); put('a.txt', 'one\ntwo\n');
  await repo.act('stage', { paths: [ODD] }); assert.deepEqual(paths(await state()).sort(), ['.M a.txt', 'A. ' + ODD]);
  assert.match((await repo.diff({ kind: 'unstaged', path: 'a.txt' })).text, /\+two/); assert.match((await repo.diff({ kind: 'staged', path: ODD })).text, /\+hi/);
  await repo.act('commit', { message: 'second\n\nbody $(x) `y`' }); let c = await repo.commit({ hash: 'HEAD' }); assert.equal(c.message, 'second\n\nbody $(x) `y`'); assert.equal(c.files[0].add, 1);
  await repo.act('commit', { message: 'renamed', amend: true }); assert.equal((await repo.log()).commits[0].s, 'renamed');
  await repo.act('undoCommit'); assert.equal((await repo.log()).commits.length, 1); await repo.act('unstageAll'); await repo.act('stageAll'); await repo.act('commit', { message: 'second' });
  assert.equal((await repo.blame({ path: 'a.txt' })).lines.length, 2); assert.equal((await repo.log({ q: 'SECOND' })).commits.length, 1);
});
test('discard only touches the given files', async () => {
  put('a.txt', 'bad\n'); put('new1.txt', 'x'); put('new2.txt', 'y');
  await repo.act('discard', { paths: ['a.txt', 'new1.txt', 'never-listed.txt'] }); assert.equal(readFileSync(join(dir, 'a.txt'), 'utf8'), 'one\ntwo\n'); assert.ok(!existsSync(join(dir, 'new1.txt'))); assert.ok(existsSync(join(dir, 'new2.txt'))); await repo.act('discard', { paths: ['new2.txt'] });
});
test('branches, merge conflicts, abort, push, pull, stash', async () => {
  await repo.act('push'); let s = await state(); assert.equal(s.upstream, 'origin/main');
  await repo.act('branchCreate', { name: 'feat/x' }); put('a.txt', 'one\nfeature\n'); await repo.act('stageAll'); await repo.act('commit', { message: 'feat' });
  await repo.act('switch', { name: 'main' }); put('a.txt', 'one\nmain\n'); await repo.act('stageAll'); await repo.act('commit', { message: 'main edit' });
  await assert.rejects(repo.act('merge', { name: 'feat/x' })); s = await state(); assert.equal(s.doing, 'merge'); assert.ok(s.changes[0].conflict); await repo.act('abort'); assert.equal((await state()).doing, null);
  await assert.rejects(repo.act('branchDelete', { name: 'feat/x' }), /not fully merged/); await repo.act('branchDelete', { name: 'feat/x', force: true });
  const other = join(tmp, 'other'); sh(tmp, 'clone', '-q', '-b', 'main', up, other); sh(other, 'config', 'user.name', 'O'); sh(other, 'config', 'user.email', 'o@e.x'); writeFileSync(join(other, 'o.txt'), 'o'); sh(other, 'add', '-A'); sh(other, 'commit', '-qm', 'other'); sh(other, 'push', '-q');
  await repo.act('fetch'); s = await state(); assert.deepEqual([s.ahead, s.behind], [1, 1]); await assert.rejects(repo.act('pull'), /fast-forward|diverg/i); await repo.act('pull', { merge: true }); await repo.act('push'); assert.equal((await state()).ahead, 0);
  put('s.txt', 's'); await repo.act('stash', { message: 'wip' }); assert.equal((await state()).stashes.length, 1); await repo.act('stashApply', { index: 0 }); assert.deepEqual(paths(await state()), ['.? s.txt']); await repo.act('discard', { paths: ['s.txt'] });
});
test('the signature changes when a file is edited twice', async () => { put('a.txt', 'v1'); const a = (await state()).sig; await new Promise(r => setTimeout(r, 20)); put('a.txt', 'v2'); assert.notEqual((await state()).sig, a); await repo.act('discard', { paths: ['a.txt'] }); });
test('bad input is refused', async t => {
  await assert.rejects(repo.act('switch', { name: '--orphan' }), /valid name/); await assert.rejects(repo.log({ ref: '--output=/tmp/x' }), /valid name/); await assert.rejects(repo.act('stage', { paths: [] })); await assert.rejects(repo.act('rm'), /Unknown/);
  writeFileSync(join(tmp, 'secret'), 'no'); await assert.rejects(repo.file({ path: '../secret' }), /outside/); await assert.rejects(repo.file({ path: '.git/config' }), /outside/);
  await assert.rejects(openRepo(tmp), /not a git repo/); await assert.rejects(openRepo('ext::sh -c id'));
  await t.test('a link out of the repo', async t => {
    // Windows only allows symlinks with admin rights or developer mode.
    try { symlinkSync(join(tmp, 'secret'), join(dir, 'link')); } catch (e) { if (process.platform === 'win32' && e.code === 'EPERM') return t.skip('symlinks are not allowed here'); throw e; }
    await assert.rejects(repo.file({ path: 'link' }), /outside/); await repo.act('discard', { paths: ['link'] });
  });
});
test('repo links', () => {
  assert.equal(parseLink('github.com/a/b').url, 'https://github.com/a/b.git'); assert.equal(parseLink('https://github.com/a/b/tree/main/src').path, 'a/b'); assert.equal(parseLink('git@github.com:a/b.git').path, 'a/b'); assert.equal(parseLink('http://x.y/a/b'), null);
  assert.throws(() => parseLink('https://me:pw@github.com/a/b'), /login/); assert.throws(() => parseLink('https://github.com/a'), /point/); assert.equal(parseLink('C:\\x\\y'), null);
});
test('the local page needs the secret', async () => {
  const url = await startWeb(), u = new URL(url), t = u.searchParams.get('t'), api = (h, b = { kind: 'read', op: 'hello' }) => fetch(u.origin + '/api', { method: 'POST', headers: h, body: JSON.stringify(b) });
  assert.equal((await fetch(u.origin)).status, 403); assert.equal((await api({})).status, 403); assert.equal((await api({ 'x-gitly': t })).status, 200); const html = await (await fetch(url)).text(); assert.ok(html.includes(t) && !html.includes('/*APP*/'));
  const { request } = await import('node:http'); const code = await new Promise(r => request({ host: '127.0.0.1', port: u.port, path: '/?t=' + t, headers: { host: 'evil.example' } }, x => r(x.statusCode)).end()); assert.equal(code, 403);
});
/** A Gitly process to talk to. */
function start(file, cwd, env = {}, onAsk) {
  const p = spawn(process.execPath, [file], { cwd, env: { ...process.env, GITLY_PORT: '0', ...env } }), wait = new Map(); let buf = '', id = 0;
  p.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); if (m.method) p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, result: onAsk(m) }) + '\n'); else wait.get(m.id)?.(m); } });
  const ask = (method, params) => new Promise(r => { wait.set(++id, r); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
  return { ask, tool: async (name, args) => { const r = (await ask('tools/call', { name, arguments: args })).result; return { bad: !!r.isError, t: r.content[0].text }; }, help: async a => (await ask('tools/call', { name: 'gitly_help', arguments: a })).result.content[0].text, stop: () => p.kill() };
}
test('setup, docs and commands', async () => {
  const none = join(tmp, 'none'), cfg = join(tmp, 'gitconfig'); mkdirSync(none); writeFileSync(cfg, '');
  const g = start(entry, none, { GITLY_HOME: join(tmp, 'home-new'), GIT_CONFIG_GLOBAL: cfg, GIT_CONFIG_NOSYSTEM: '1', GITLY_REPO: '' });
  let s = await g.help({ topic: 'setup' }); assert.match(s, /1\. \[done\]/); assert.match(s, /2\. \[to do\][^]*git config --global user\.name/); assert.match(s, /3\. \[to do\]/); assert.match(s, /4\. \[to do\]/);
  const o = await g.ask('initialize', { capabilities: { extensions: { 'io.modelcontextprotocol/ui': {} } } }); assert.ok(o.result.capabilities.prompts);
  const open = async () => (await g.ask('tools/call', { name: 'gitly_open', arguments: { target: dir } })).result.content[0].text; assert.match(await open(), /first repo opened/); assert.doesNotMatch(await open(), /first repo opened/);
  const k = start(entry, dir, { GITLY_HOME: join(tmp, 'home-k') }); s = await k.help({ topic: 'setup' }); assert.match(s, /3\. \[to do\] A repo is open\. Not in this session/); k.stop();
  s = await g.help({ topic: 'setup' }); assert.match(s, /2\. \[done\]/); assert.match(s, /3\. \[done\]/); assert.ok(!s.includes('t@e.x'));
  assert.match(await g.help({ topic: 'docs' }), /# Gitly guide/); assert.match(await g.help({ topic: 'nope' }), /Use setup/);
  assert.deepEqual((await g.ask('prompts/list')).result.prompts.map(p => p.name), ['setup', 'docs', 'auto-update']);
  const get = async (name, args) => (await g.ask('prompts/get', { name, arguments: args })).result.messages[0].content.text;
  assert.match(await get('setup'), /Gitly .* setup/); assert.match(await get('docs', { question: 'why?' }), /why\?/); assert.match(await get('auto-update', { mode: 'on' }), /set "on"/); assert.equal((await g.ask('prompts/get', { name: 'x' })).error.code, -32602); g.stop();
});
test('auto-update', async () => {
  const root = join(dirname(entry), '..'), rel = join(tmp, 'rel'), copy = join(tmp, 'copy'), clone = join(tmp, 'clone'), version = d => JSON.parse(readFileSync(join(d, 'package.json'), 'utf8')).version;
  assert.equal(version(root), JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8')).version);
  for (const d of [rel, copy]) for (const f of ['server', 'app', 'docs', 'package.json']) cpSync(join(root, f), join(d, f), { recursive: true });
  sh(rel, 'init', '-q', '-b', 'main'); for (const [k, v] of [['user.name', 'T'], ['user.email', 't@e.x'], ['commit.gpgsign', 'false'], ['tag.gpgsign', 'false'], ['core.autocrlf', 'false']]) sh(rel, 'config', k, v);
  sh(rel, 'add', '-A'); sh(rel, 'commit', '-qm', 'now'); sh(tmp, 'clone', '-q', '-c', 'core.autocrlf=false', rel, clone);
  const env = { GITLY_SOURCE: rel, GITLY_HOME: join(tmp, 'home-up') }, on = d => start(join(d, 'server', 'index.mjs'), dir, env); let g = on(clone);
  assert.match(await g.help({ topic: 'auto-update' }), /is off/); assert.match(await g.help({ topic: 'auto-update', set: 'check' }), /No release/);
  for (const v of ['9.9.0', '9.10.0']) { writeFileSync(join(rel, 'package.json'), JSON.stringify({ name: 'gitly', version: v, type: 'module' })); sh(rel, 'commit', '-qam', v); sh(rel, 'tag', 'v' + v); }
  sh(rel, 'commit', '-q', '--allow-empty', '-m', 'not released');
  assert.match(await g.help({ topic: 'auto-update', set: 'check' }), /9\.10\.0 is out/); assert.notEqual(version(clone), '9.10.0');
  const readme = join(clone, 'docs', 'GUIDE.md'), before = readFileSync(readme); writeFileSync(readme, 'mine'); assert.match(await g.help({ topic: 'auto-update', set: 'now' }), /changes of its own/); assert.equal(readFileSync(readme, 'utf8'), 'mine'); writeFileSync(readme, before);
  await g.ask('initialize', {}); const page = async () => (await g.ask('resources/read', { uri: 'ui://gitly/city.html' })).result.contents[0].text, app = join(clone, 'app', 'app.js'), code = readFileSync(app, 'utf8');
  writeFileSync(app, 'NEWER'); assert.ok(!(await page()).includes('NEWER')); writeFileSync(app, code);
  g.stop(); const broken = start(join(clone, 'server', 'index.mjs'), dir, { ...env, GITLY_SOURCE: join(tmp, 'gone') }); assert.match(await broken.help({ topic: 'auto-update', set: 'on' }), /did not work/); assert.match(await broken.help({ topic: 'setup' }), /did not work/); broken.stop();
  const c = on(copy); assert.match(await c.help({ topic: 'auto-update', set: 'on' }), /is on[^]*releases\/tag\/v9\.10\.0/); c.stop();
  // A day later the next start installs it by itself.
  writeFileSync(join(env.GITLY_HOME, 'update.json'), JSON.stringify({ auto: true, checked: 1 })); g = on(clone); await g.ask('initialize', {});
  const done = sh(rel, 'rev-parse', 'v9.10.0'); for (let i = 0; i < 200 && sh(clone, 'rev-parse', 'HEAD') !== done; i++) await new Promise(r => setTimeout(r, 100));
  assert.equal(version(clone), '9.10.0'); assert.equal(sh(clone, 'rev-parse', 'HEAD'), done); assert.match(await g.help({ topic: 'auto-update' }), /Restart Claude/);
  writeFileSync(join(clone, 'package.json'), ''); assert.match(await g.help({ topic: 'auto-update' }), /is on/);
  assert.match(await g.help({ topic: 'auto-update', set: 'off' }), /is off/); g.stop();
});
test('things that cannot be undone need a yes', async () => {
  const lost = join(dir, 'lost.txt'), args = { repo: dir, paths: ['lost.txt'] }; put('lost.txt', 'x');
  let g = start(entry, dir, { GITLY_HOME: join(tmp, 'home-a') }); await g.ask('initialize', { capabilities: {} });
  let r = await g.tool('gitly_write', { op: 'discard', args }); assert.ok(r.bad); assert.match(r.t, /Nothing was changed[^]*lost\.txt \(new, will be deleted\)[^]*confirm: true/); assert.ok(existsSync(lost));
  assert.ok(!(await g.tool('gitly_write', { op: 'discard', args: { ...args, confirm: true } })).bad); assert.ok(!existsSync(lost)); g.stop();
  put('lost.txt', 'x'); let answer = 'decline', seen = [];
  g = start(entry, dir, { GITLY_HOME: join(tmp, 'home-a') }, m => { seen.push(m); return { action: typeof answer === 'function' ? answer() : answer }; }); await g.ask('initialize', { capabilities: { elicitation: {} } });
  r = await g.tool('gitly_write', { op: 'discard', args: { ...args, confirm: true } }); assert.ok(r.bad); assert.match(r.t, /did not agree/); assert.ok(existsSync(lost)); assert.equal(seen[0].method, 'elicitation/create'); assert.match(seen[0].params.message, /lost\.txt/);
  assert.ok(!(await g.tool('gitly_write', { op: 'stage', args })).bad); assert.equal(seen.length, 1); await g.tool('gitly_write', { op: 'unstage', args });
  const conflict = join(tmp, 'conflict'), c = (...a) => sh(conflict, ...a), f = join(conflict, 'f'); mkdirSync(conflict); c('init', '-q', '-b', 'main'); for (const [k, v] of [['user.name', 'T'], ['user.email', 't@e.x'], ['commit.gpgsign', 'false'], ['core.autocrlf', 'false']]) c('config', k, v);
  writeFileSync(f, 'a\n'); c('add', '-A'); c('commit', '-qm', 'a'); c('switch', '-qc', 'x'); writeFileSync(f, 'x\n'); c('commit', '-qam', 'x'); c('switch', '-q', 'main'); writeFileSync(f, 'm\n'); c('commit', '-qam', 'm'); assert.throws(() => c('merge', 'x')); writeFileSync(f, 'fixed by hand\n');
  r = await g.tool('gitly_write', { op: 'abort', args: { repo: conflict } }); assert.ok(r.bad); assert.match(seen[1].params.message, /Abort the merge/); assert.equal(readFileSync(f, 'utf8'), 'fixed by hand\n');
  put('stash.txt', 'one'); await repo.act('stash', { message: 'one' }); answer = () => { put('stash.txt', 'two'); sh(dir, 'stash', 'push', '-u', '-m', 'two'); return 'accept'; };
  r = await g.tool('gitly_write', { op: 'stashDrop', args: { repo: dir, index: 0 } }); assert.ok(r.bad); assert.match(r.t, /changed while/); assert.equal((await state()).stashes.length, 2); await repo.act('stashDrop', { index: 0 }); await repo.act('stashDrop', { index: 0 }); put('lost.txt', 'x');
  answer = 'accept'; assert.ok(!(await g.tool('gitly_write', { op: 'discard', args })).bad); assert.ok(!existsSync(lost)); g.stop();
});
test('answers for the model come in portions', async () => {
  const { brief, read } = await import('../server/api.mjs'), size = x => JSON.stringify(x).length; put('big/long.txt', Array.from({ length: 30000 }, (_, i) => 'line ' + (i + 1)).join('\n') + '\n'); put('big/wide.txt', 'w'.repeat(900000));
  for (let i = 0; i < 1500; i++) writeFileSync(join(dir, 'big', 'f' + i), ''); await repo.act('stageAll'); await repo.act('commit', { message: 'big' });
  const a = { repo: dir, path: 'big/long.txt' }; let all = [], start = 1; while (start) { const r = await brief('file', { ...a, start, lines: 5000 }); assert.ok(size(r) < 60000); assert.equal(r.total, 30000); all.push(...r.text.split('\n')); start = r.next; }
  assert.equal(all.length, 30000); assert.equal(all[29999], 'line 30000');
  for (const [op, o] of [['blame', a], ['file', a], ['file', { ...a, path: 'big/wide.txt' }], ['diff', { ...a, kind: 'commit', hash: 'HEAD' }], ['files', a], ['commit', { ...a, hash: 'HEAD' }], ['city', a], ['state', a]]) assert.ok(size(await brief(op, o)) < 60000, op);
  assert.equal((await brief('blame', { ...a, start: 29999 })).lines[0].t, 'line 29999'); const f = await brief('files', { repo: dir, under: 'big/' }); assert.equal(f.total, 1502); assert.equal(f.next, 1001);
  assert.equal((await brief('blame', { ...a, view: true })).lines.length, 8000); assert.ok((await read('file', a)).text.length > 300000);
  await repo.act('undoCommit'); await repo.act('unstageAll'); await repo.act('discard', { paths: (await state()).changes.map(c => c.path) });
});
test('thousands of long paths at once', async () => {
  const deep = 'many/' + 'long-folder-name-'.repeat(4), names = Array.from({ length: 1200 }, (_, i) => `${deep}/file-${i}.txt`); mkdirSync(join(dir, deep), { recursive: true }); for (const n of names) writeFileSync(join(dir, n), '');
  await repo.act('stage', { paths: names }); assert.equal((await state()).changes.filter(c => c.x === 'A').length, 1200); await repo.act('unstage', { paths: names }); assert.equal((await state()).changes.filter(c => c.y === '?').length, 1200);
  await repo.act('discard', { paths: names }); assert.equal((await state()).changes.length, 0);
});
test('reading never downloads, and merges can be cherry-picked', async () => {
  const { read } = await import('../server/api.mjs'); assert.deepEqual(await read('open', { target: 'https://example.invalid/a/b' }), { clone: 'a/b' }); await assert.rejects(read('state', { repo: 'https://example.invalid/a/b' }), /gitly_open/); assert.ok(!existsSync(join(tmp, 'home', 'repos', 'example.invalid')));
  await repo.act('branchCreate', { name: 'side' }); put('side.txt', 's'); await repo.act('stageAll'); await repo.act('commit', { message: 'side' }); await repo.act('switch', { name: 'main' }); put('m.txt', 'm'); await repo.act('stageAll'); await repo.act('commit', { message: 'm' });
  const base = sh(dir, 'rev-parse', 'HEAD'); await repo.act('merge', { name: 'side' }); const merge = sh(dir, 'rev-parse', 'HEAD'); await repo.act('branchCreate', { name: 'pick', from: base }); await repo.act('cherryPick', { hash: merge }); assert.ok(existsSync(join(dir, 'side.txt'))); await repo.act('switch', { name: 'main' });
});
test('writes never guess the repo', async () => {
  const { open, read, write } = await import('../server/api.mjs'), home = join(tmp, 'home'); mkdirSync(home, { recursive: true });
  // A new process that only knows the repo from the recent list and from its working folder.
  writeFileSync(join(home, 'config.json'), JSON.stringify({ recent: [dir], settings: {} })); put('w.txt', 'w');
  const p = spawn(process.execPath, [entry], { cwd: dir, env: { ...process.env, GITLY_PORT: '0' } }), wait = new Map(); let buf = '', id = 0;
  p.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); wait.get(m.id)?.(m.result); } });
  const tool = (name, args) => new Promise(r => { wait.set(++id, r); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } }) + '\n'); });
  assert.ok(!(await tool('gitly_read', { op: 'state' })).isError);
  const no = await tool('gitly_write', { op: 'stageAll' }); assert.equal(no.isError, true); assert.match(no.content[0].text, /No repo is open/); assert.ok(paths(await state()).includes('.? w.txt'));
  const named = await tool('gitly_write', { op: 'stageAll', args: { repo: dir } }); assert.equal(JSON.parse(named.content[0].text).repo, dir); p.kill();
  await assert.rejects(write('unstageAll'), /No repo is open/); await read('state', { repo: dir }); await assert.rejects(write('unstageAll'), /No repo is open/);
  await open(dir); assert.equal((await write('unstageAll')).repo, dir); await repo.act('discard', { paths: ['w.txt'] });
});
test('MCP over stdio', async () => {
  const p = spawn(process.execPath, [entry], { cwd: dir, env: { ...process.env, GITLY_PORT: '0' } }), wait = new Map(); let buf = '', id = 0;
  p.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); wait.get(m.id)?.(m); } });
  const ask = (method, params) => new Promise(r => { wait.set(++id, r); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
  const i = await ask('initialize', { protocolVersion: '2025-06-18', capabilities: { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] } } }, clientInfo: { name: 't', version: '1' } }); assert.equal(i.result.serverInfo.name, 'gitly');
  assert.equal((await ask('tools/list')).result.tools.length, 5); const o = await ask('tools/call', { name: 'gitly_open', arguments: { target: dir } }); assert.equal(o.result.structuredContent.repo, dir);
  const r = await ask('resources/read', { uri: 'ui://gitly/city.html' }); assert.match(r.result.contents[0].text, /"mode":"app"/); assert.doesNotMatch(r.result.contents[0].text, /<form/); const e = await ask('tools/call', { name: 'gitly_read', arguments: { op: 'nope' } }); assert.equal(e.result.isError, true);
  const s = await ask('tools/call', { name: 'gitly_show', arguments: { commit: 'HEAD' } }); assert.ok(!s.result.isError); assert.equal((await ask('nope')).error.code, -32601); p.kill();
});
