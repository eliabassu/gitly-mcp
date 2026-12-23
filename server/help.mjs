// First steps, docs and updates. Shared by the gitly_help tool and the commands (MCP prompts).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { opened, repoOf } from './api.mjs';
import { GitError, HOME, run } from './git.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), FILE = join(HOME, 'update.json'), DAY = 864e5;
const PAGE = 'https://github.com/eliabassu/gitly-mcp', SOURCE = process.env.GITLY_SOURCE || PAGE + '.git';
const readVersion = () => JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;
export const VERSION = readVersion();
// While git installs an update this file can be missing or half written for a moment.
const onDisk = () => { try { return readVersion(); } catch { return VERSION; } };
const GUIDE = readFileSync(join(ROOT, 'docs', 'GUIDE.md'), 'utf8');
const checkout = existsSync(join(ROOT, '.git'));

/* ---------- updates ---------- */
// This file is read again every time, because several Gitly processes can run at once.
const load = () => { try { const s = JSON.parse(readFileSync(FILE, 'utf8')); return { auto: s.auto === true, checked: +s.checked || 0, latest: /^\d+\.\d+\.\d+$/.test(s.latest) ? s.latest : null, error: typeof s.error === 'string' ? s.error : '' }; } catch { return { auto: false, checked: 0, latest: null, error: '' }; } };
const save = patch => { mkdirSync(HOME, { recursive: true }); writeFileSync(FILE, JSON.stringify({ ...load(), ...patch }, null, 2)); };
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
// Never open a login window for something that runs in the background.
const git = (...args) => run(ROOT, args, { timeout: 60000, env: { GCM_INTERACTIVE: 'never', GIT_SSH_COMMAND: 'ssh -oBatchMode=yes' } }).then(r => r.out.trim());

async function check() {
  const tags = [...(await git('ls-remote', '--tags', '--refs', SOURCE)).matchAll(/refs\/tags\/v(\d+\.\d+\.\d+)$/gm)].map(m => m[1]);
  const latest = tags.reduce((a, b) => (a && newer(a, b) ? a : b), null); save({ latest }); return latest;
}
/** Only moves a clean main branch forward to the release tag. Never touches anyone's work. */
async function install(version) {
  if (!checkout) return;
  if (await git('branch', '--show-current') !== 'main') throw new GitError('The Gitly folder is not on its main branch, so it was not updated.');
  if (await git('status', '--porcelain', '-uno')) throw new GitError('The Gitly folder has changes of its own, so it was not updated.');
  const tag = `refs/tags/v${version}`; await git('fetch', '--no-tags', SOURCE, `${tag}:${tag}`); await git('merge', '--ff-only', tag);
}
/** One line about a new version, or nothing. */
export function updateNote() {
  const disk = onDisk(); if (newer(disk, VERSION)) return `Gitly ${disk} is installed. Restart Claude to use it.`;
  const { auto, latest, error } = load(); if (auto && error) return `The last automatic update of Gitly did not work: ${error}`;
  if (!latest || !newer(latest, VERSION)) return '';
  return `Gitly ${latest} is out, this is ${VERSION}. ` + (checkout ? 'Say "Update Gitly now" to install it.' : `Download gitly.mcpb from ${PAGE}/releases/tag/v${latest} and install it over this one.`);
}
async function attempt(andInstall) {
  save({ checked: Date.now() });
  try { const v = await check(); if (andInstall && v && newer(v, onDisk())) await install(v); save({ error: '' }); return v; }
  catch (e) { const error = /not found|could not read Username|Authentication|terminal prompts|cannot prompt|Permission denied/i.test(e.message) ? 'This computer has no access to the Gitly repo on GitHub.' : e.message.slice(0, 300); save({ error }); throw new GitError(error); }
}
/** Runs at start. Checks once a day at most, and only when auto-update is on. */
export async function autoUpdate() {
  const s = load(); if (!s.auto || Date.now() - s.checked < DAY) return;
  await attempt(true).catch(() => { /* kept in the file and shown by updateNote */ });
}
async function updates(set) {
  if (set && !['on', 'off', 'check', 'now'].includes(set)) throw new GitError('Use on, off, check or now.');
  if (set === 'on' || set === 'off') save({ auto: set === 'on' });
  const out = [`Auto-update is ${load().auto ? 'on' : 'off'}.`];
  if (set && set !== 'off') {
    try {
      const v = await attempt(set !== 'check');
      out.push(updateNote() || (v ? `Gitly ${VERSION} is up to date.` : `No release has been published yet. This is ${VERSION}.`));
    } catch (e) { out.push(`The update did not work: ${e.message}`); }
  } else if (set !== 'off') out.push(updateNote());
  out.push(checkout ? 'When on, Gitly looks for a new release once a day and installs it. It is used after the next restart of Claude.' : 'When on, Gitly looks for a new release once a day and tells you. An extension cannot replace itself, so you install the new gitly.mcpb yourself.');
  if (!set) out.push('Change it with on or off. check only looks, now looks and installs.');
  return out.filter(Boolean).join('\n');
}

/* ---------- setup ---------- */
async function setup(where) {
  let repo = null; try { repo = await repoOf(); } catch { /* none yet */ }
  const ask = (...a) => run(repo?.root || homedir(), a).then(r => r.out.trim(), () => ''), [git, name, mail] = await Promise.all([ask('--version'), ask('config', 'user.name'), ask('config', 'user.email')]);
  const steps = [
    [!!git, 'Git is installed', git ? git.replace('git version ', '') : 'Install it from https://git-scm.com, then restart Claude.'],
    [!!(name && mail), 'Git knows who you are', name && mail ? 'Your commits get your name and email.' : 'Needed to commit. Run in a terminal, with your own details:\n   git config --global user.name "Your Name"\n   git config --global user.email "you@example.com"'],
    [!!opened(), 'A repo is open', opened() ? `${repo.name} (${repo.root}). Say "Open <folder or link> in Gitly" for another one.` : repo ? `Not in this session yet. Say "Open ${repo.root} in Gitly", or name another folder or link.` : 'Say "Open C:\\Projects\\my-repo in Gitly", or use a link like https://github.com/owner/repo.'],
    [load().auto, 'Auto-update (optional)', load().auto ? 'On.' : 'Off. Say "Turn on Gitly auto-update" to switch it on.'],
  ];
  return [`Gitly ${VERSION} setup`, '', ...steps.map(([ok, t, d], i) => `${i + 1}. [${ok ? 'done' : 'to do'}] ${t}. ${d}`), '',
    `Gitly opens ${where}. To push and pull it uses the login Git already has on this computer.`, 'Next: say "Open my repo in Gitly". For the full guide, ask "How does Gitly work?".', updateNote()].join('\n').trim();
}

export function help(topic, { set, where } = {}) {
  if (topic === 'setup') return setup(where);
  if (topic === 'docs') return GUIDE;
  if (topic === 'auto-update') return updates(set);
  throw new GitError('Use setup, docs or auto-update.');
}

/* ---------- commands ---------- */
// Claude Code shows them in the / menu as gitly:setup (MCP). Typed in full they are /mcp__gitly__setup; a bare /gitly:setup does not run.
export const PROMPTS = [
  { name: 'setup', title: 'Set up Gitly', description: 'First steps: checks what is ready and what is left to do' },
  { name: 'docs', title: 'Gitly guide', description: 'How to use Gitly', arguments: [{ name: 'question', description: 'What you want to know. Leave out for an overview.', required: false }] },
  { name: 'auto-update', title: 'Gitly updates', description: 'Turn automatic updates on or off, or look for one now', arguments: [{ name: 'mode', description: 'on, off, check or now. Leave out to see the setting.', required: false }] },
];
export async function prompt(name, args = {}, where) {
  if (name === 'setup') return `${await setup(where)}\n\nWalk me through this. Say briefly what is done, then help me with the first step that is still to do, one step at a time. Ask before changing my Git settings. Use gitly_help with topic setup to check again.`;
  if (name === 'docs') return `${help('docs')}\n\n${args.question ? `Answer this from the guide above: ${args.question}` : 'Give me a short overview of the guide above and ask what I want to know more about.'}`;
  if (name === 'auto-update') return `Call gitly_help with topic auto-update${args.mode ? ` and set ${JSON.stringify(args.mode)}` : ''}, then tell me the result in one or two sentences.`;
  return null;
}
