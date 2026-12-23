/* The git client around the city. All text from the repo goes in through textContent. */
{
const $ = id => document.getElementById(id), q = (s, r = document) => r.querySelector(s);
const el = (tag, o = {}, ...kids) => { const e = document.createElement(tag); for (const k in o) k === 'class' ? e.className = o[k] : k === 'data' ? Object.assign(e.dataset, o[k]) : k.startsWith('aria') ? e.setAttribute(k.replace('aria', 'aria-').toLowerCase(), o[k]) : e[k] = o[k]; e.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false)); return e; };
const btn = (t, onclick, cls = '', o = {}) => el('button', { type: 'button', textContent: t, onclick, class: cls, ...o });
const MODE = window.GITLY.mode, SNAP = MODE === 'snap'; // snap: a page made by the skill, it only shows saved data

/* ---------- connection: local web page, inside a chat, or a Claude page ---------- */
const parse = r => { const t = (r?.content || []).filter(c => c.type === 'text').map(c => c.text).join(''); if (r?.isError) throw new Error(t || 'That did not work.'); return JSON.parse(t); };
const links = {
  async web() { return (kind, op, args) => fetch('/api', { method: 'POST', headers: { 'content-type': 'application/json', 'x-gitly': window.GITLY.token }, body: JSON.stringify({ kind, op, args }) }).then(async r => { const j = await r.json(); if (j.error) throw new Error(j.error); return j; }, () => { throw Object.assign(new Error('Gitly is not running any more.'), { offline: true }); }); },
  async app() {
    let id = 0; const wait = new Map(), post = m => parent.postMessage({ jsonrpc: '2.0', ...m }, '*');
    const ask = (method, params) => new Promise((ok, fail) => { wait.set(++id, { ok, fail }); post({ id, method, params }); });
    addEventListener('message', e => {
      if (e.source !== parent) return; const m = e.data; if (!m || m.jsonrpc !== '2.0') return;
      if (m.method === undefined && wait.has(m.id)) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w.fail(new Error(m.error.message)) : w.ok(m.result); return; }
      if (m.method === 'ui/notifications/tool-result') { const s = m.params?.structuredContent; if (s?.repo) openRepo(s.repo); else if (s?.target) openRepo(s.target); }
      else if (m.id !== undefined && m.method) post({ id: m.id, result: {} });
    });
    const init = await ask('ui/initialize', { appInfo: { name: 'gitly', version: '1.0.0' }, appCapabilities: { availableDisplayModes: ['inline', 'fullscreen'] }, protocolVersion: '2026-01-26' });
    post({ method: 'ui/notifications/initialized' }); post({ method: 'ui/notifications/size-changed', params: { height: 720 } });
    if (init.hostContext?.availableDisplayModes?.includes('fullscreen')) { $('full').hidden = false; let big = false; $('full').onclick = async () => { const r = await ask('ui/request-display-mode', { mode: big ? 'inline' : 'fullscreen' }); big = r.mode === 'fullscreen'; $('full').textContent = big ? 'Smaller' : 'Full screen'; }; }
    return async (kind, op, args) => parse(await ask('tools/call', { name: 'gitly_' + kind, arguments: { op, args } }));
  },
  async page() {
    const off = m => Object.assign(new Error(m), { offline: true }), mcp = await window.claude?.use?.('mcp'); if (!mcp) throw off('This view cannot reach your computer.');
    let name = null; const names = ['host:gitly', 'host:Gitly'];
    return async (kind, op, args) => {
      let last; for (const n of name ? [name] : names) {
        try { const r = await mcp.callTool(n, 'gitly_' + kind, { op, args }); name = n; const res = r.result || r; if (res.content) return parse(res); return typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload; }
        catch (e) { last = e; if (e.code !== 'server_not_connected' && e.code !== 'server_not_found') throw new Error(e.message || 'That did not work.'); }
      } throw off(last?.message || 'Gitly is not connected.');
    };
  },
  async snap() {
    const D = window.GITLY.data, KEY = 'gitly-settings', at = h => D.commits[h.slice(0, 10)], touches = (h, p) => at(h)?.files.some(f => f.path === p || f.from === p);
    const under = ref => { const b = [...D.state.branches, ...D.state.remotes, ...D.state.tags].find(b => b.name === ref), seen = new Set(), todo = b ? [b.tip] : []; while (todo.length) { const c = at(todo.pop()); if (c && !seen.has(c.h)) { seen.add(c.h); todo.push(...c.p); } } return seen; };
    const ops = {
      hello() { let settings = {}; try { settings = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* storage is off */ } return { settings, recent: [], repo: D.state.name, focus: 0 }; },
      open: () => ({ repo: D.state.name }), state: () => D.state, city: () => D.city, files: () => ({ files: D.files, total: D.filesTotal }),
      log({ q, ref, path, skip = 0, limit }) { const f = q?.toLowerCase(), on = ref && under(ref), l = D.log.filter(c => (!on || on.has(c.h)) && (!path || touches(c.h, path)) && (!f || c.h.startsWith(f) || at(c.h).message.toLowerCase().includes(f))); return { commits: l.slice(skip, skip + limit), more: l.length > skip + limit }; },
      commit({ hash }) { const c = at(hash); if (!c) throw new Error('This commit is older than what this page holds.'); return c; },
      settings({ settings }) { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* storage is off */ } return {}; },
    };
    return async (kind, op, args) => ops[op](args);
  },
};
let call; const read = (op, a = {}) => call('read', op, { repo: repo || undefined, ...a }), write = (op, a = {}) => call('write', op, { repo: repo || undefined, ...a });

/* ---------- settings ---------- */
const THEMES = {
  Comic: { sky: '#ffc928', rays: '#ffd044', dots: '#ffb31f', ink: '#17120f', panel: '#fffaf0', accent: '#f5382c', lit: '#ffe64d', main: '#3a302c', ground: '#fff3d6', signal: '#fff27a', plants: '#3fae62', folders: FOLDER_COLORS },
  Treetops: { sky: '#0d3a40', rays: '#11464b', dots: '#1a6360', ink: '#06191c', panel: '#10302f', accent: '#1fc7ad', lit: '#8dffe0', main: '#d9c08a', ground: '#8a6a45', signal: '#c8ffef', plants: '#3a9c5c', folders: ['#35c9b0', '#9a7bff', '#ff7ac2', '#5aa9ff', '#b6e35a', '#ffb35a'], style: 'trees', halftone: false, sunburst: false, outline: .7 },
  Cyberpunk: { sky: '#130a26', rays: '#1a0e33', dots: '#3a1766', ink: '#05030d', panel: '#150d29', accent: '#ff2e88', lit: '#ffe14d', main: '#00e5ff', ground: '#2a1a4a', signal: '#00fff0', plants: '#3fae62', folders: ['#00e5ff', '#ff2e9a', '#9d5cff', '#4dff9e', '#ff8a2b', '#3d7bff'], style: 'neon', halftone: false, sunburst: false, outline: .5 },
  Office: { sky: '#e6ebee', rays: '#eef2f4', dots: '#d3dbe0', ink: '#4a5863', panel: '#ffffff', accent: '#2563c9', lit: '#ffe9b0', main: '#4d5b67', ground: '#ffffff', signal: '#2563c9', plants: '#58a273', folders: ['#3b78c4', '#4f9d84', '#d98a4b', '#8a78b8', '#c96a6a', '#6b8794'], style: 'office', halftone: false, sunburst: false, outline: .35 },
};
// What a theme sets besides its colours.
/* A colour choice is two hues. Every theme uses them in its own way: Comic paints the sky, Treetops the leaves and the night,
   Cyberpunk only what glows, and Office just a few accents on white. */
const TINTS = { Original: null, Sunset: [24, 338], Berry: [325, 265], Ocean: [203, 16], Mint: [160, 285], Grape: [266, 40], Cherry: [354, 205] };
const H = (h, s, l) => '#' + new THREE.Color().setHSL((h % 360 + 360) % 360 / 360, s / 100, l / 100).getHexString();
const DYES = {
  Comic: (a, b) => ({ sky: H(a, 92, 63), rays: H(a, 95, 68), dots: H(a, 85, 56), ink: H(a, 30, 8), panel: H(a, 70, 97), accent: H(b, 80, 47), main: H(a, 25, 18), ground: H(a, 75, 94), folders: [H(b, 80, 55), H(a + 180, 75, 42), H(b + 55, 85, 62), H(a + 120, 60, 45), '#ffffff', H(a - 50, 75, 58)] }),
  Treetops: (a, b) => ({ sky: H(a, 50, 15), rays: H(a, 50, 18), dots: H(a, 45, 25), ink: H(a, 50, 6), panel: H(a, 40, 13), accent: H(b, 75, 60), lit: H(b, 100, 82), signal: H(b, 100, 90), plants: H(a, 48, 46), folders: [H(b, 70, 66), H(a + 60, 60, 64), H(b + 50, 75, 68), H(a - 60, 60, 66), H(a + 150, 55, 64), H(b - 40, 75, 66)] }),
  Cyberpunk: (a, b) => ({ sky: H(a, 60, 8), rays: H(a, 60, 11), dots: H(a, 65, 24), ink: H(a, 70, 3), panel: H(a, 50, 10), accent: H(b, 100, 60), lit: H(b + 30, 100, 72), main: H(a, 100, 58), ground: H(a, 38, 20), signal: H(a, 100, 75), folders: [H(a, 100, 58), H(b, 100, 60), H(a + 45, 100, 64), H(b + 45, 100, 60), H(a - 45, 95, 64), H(b - 45, 100, 66)] }),
  Office: (a, b) => ({ sky: H(a, 24, 92), rays: H(a, 26, 95), dots: H(a, 18, 85), ink: H(a, 14, 33), accent: H(a, 62, 40), main: H(a, 14, 34), signal: H(a, 62, 45), folders: [H(a, 50, 52), H(b, 45, 58), H(a + 40, 36, 52), H(b + 40, 40, 58), H(a - 40, 34, 58), H(a, 12, 52)] }),
};
const LOOK = { tint: 'Original', style: 'city', folk: 'match', cars: 'match', ui: 'match', halftone: true, sunburst: true, outline: 1 };
const KINDS = [['city', 'City'], ['trees', 'Village in the trees'], ['neon', 'Cyberpunk'], ['office', 'Office']], SAME = ['match', 'Same as the city'];
const CHOICES = { style: KINDS, folk: [SAME, ['city', 'Townspeople'], ['trees', 'Forest people'], ['neon', 'Punks'], ['office', 'Office workers']], cars: [SAME, ['city', 'Trams'], ['trees', 'Leaf boats'], ['neon', 'Neon pods'], ['office', 'Monorail']], ui: [SAME, ['city', 'Comic'], ['trees', 'Soft'], ['neon', 'Terminal'], ['office', 'Clean']], npcs: [['off', 'Nobody'], ['random', 'Random people'], ...SNAP ? [] : [['vars', 'Code variables']]] };
const BASE = { theme: 'Comic', ...THEMES.Comic, ...LOOK, npcs: 'random', npcCount: 30, npcSize: 1, pace: 1, mine: [], trains: true, platform: 1.5, height: 1, heightBy: 'size', labels: true, spin: true, signals: true, maxFiles: 900, maxCommits: 200, maxBranches: 10, autoFetch: 0 };
const dye = (t, tint) => ({ ...LOOK, ...THEMES[t], ...TINTS[tint] ? { ...DYES[t](...TINTS[tint]), tint } : {} });
const COLOURS = Object.keys(THEMES.Comic), MAX_MINE = 20;
/** Only the parts that make up a theme. */
const lookOf = s => Object.fromEntries([...COLOURS, ...Object.keys(LOOK)].map(k => [k, s[k]]));
const HEX = /^#[0-9a-f]{6}$/i; let S = { ...BASE };
const tidy = s => { const o = { ...BASE, ...s }; for (const k in THEMES.Comic) if (k === 'folders') { o[k] = (Array.isArray(o[k]) ? o[k] : []).filter(c => HEX.test(c)).slice(0, 16); if (!o[k].length) o[k] = BASE[k]; } else if (!HEX.test(o[k])) o[k] = BASE[k]; if (!(o.tint in TINTS)) o.tint = ''; for (const k in CHOICES) if (!CHOICES[k].some(c => c[0] === o[k])) o[k] = BASE[k]; for (const k in BASE) if (typeof BASE[k] === 'boolean') o[k] = !!o[k]; else if (typeof BASE[k] === 'number') o[k] = Number.isFinite(+o[k]) ? +o[k] : BASE[k]; return o; };
const title = t => String(t ?? '').trim().slice(0, 30) || 'My theme';
const clean = s => { const o = tidy(s); o.mine = (Array.isArray(o.mine) ? o.mine : []).slice(0, MAX_MINE).map(m => ({ name: title(m?.name), ...lookOf(tidy(m)) })); return o; };
function paint() {
  const d = document.documentElement.style, dark = lum(S.panel) < .45, b = document.body.classList;
  for (const [k, v] of Object.entries({ sky: S.sky, rays: S.rays, dots: S.dots, lit: S.lit, signal: S.signal, ink: S.ink, panel: S.panel, accent: S.accent, on: onColor(S.accent), text: dark ? '#f7f5ff' : '#17120f', line: dark ? `color-mix(in srgb, ${S.lit} 40%, #b9bdd6)` : S.ink })) d.setProperty('--' + k, v);
  document.body.dataset.style = S.style; document.body.dataset.ui = S.ui === 'match' ? S.style : S.ui; d.colorScheme = dark ? 'dark' : 'light'; b.toggle('dark', dark); b.toggle('rays', S.sunburst); b.toggle('halftone', S.halftone); drawLooks(); $('pace').textContent = { 1: 'Normal', 2: 'Fast', .5: 'Slow' }[S.pace] || 'Normal';
}
let saveT; const set = (patch, reload) => { S = clean({ ...S, ...patch }); paint(); clearTimeout(saveT); saveT = setTimeout(async () => { city.settings(S); if (call) { await write('settings', { settings: S }).catch(fail); if (reload) loadCity().catch(fail); } }, 250); };

/* ---------- state ---------- */
let repo = null, state = null, tab = 'changes', rev = null, cityRev = null, focusN = 0, busy = 0, picked = null, drawer = null, epoch = 0;
if (SNAP) { tab = 'history'; document.body.classList.add('snap'); }
const hist = { commits: [], more: false, q: '', ref: '', path: '' }; let message = '', amend = false;
const city = makeCity({ canvas: $('c'), tags: $('tags'), say: $('say'),
  onSelect(o) { if (!o) { picked = null; render(); return; } if (o.file && !o.more) openFile(o.file); else if (o.commit) openCommit(o.commit); else if (o.dir !== undefined) { fileFilter = o.dir ? o.dir + '/' : ''; go('files'); } },
  onTime({ t, n, date, text, playing, files, done }) { film(playing, done, t, n, date, text, files); $('t').max = Math.max(n, 1); $('t').value = t; $('t').disabled = $('play').disabled = !n; $('when').textContent = date ? day(date) : ''; $('play').textContent = playing ? 'Pause' : 'Play'; } });

/** While the history plays, the menus make room for the city and a caption tells the story. */
function film(on, done, t, n, date, text, files) {
  $('cap').hidden = !on; $('pace').hidden = !on; if (on) { q('h2', $('cap')).textContent = done ? state?.name || 'Done' : text; q('p', $('cap')).textContent = done ? `${plural(n, 'commit')}, ${plural(files, 'file')}` : `${day(date)}, commit ${t} of ${n}, ${plural(files, 'file')}`; }
  if (document.body.classList.toggle('film', on) !== film.on) { film.on = on; insets(); }
}
const PACES = [1, 2, .5]; $('pace').onclick = () => { S.pace = PACES[(PACES.indexOf(S.pace) + 1) % PACES.length]; city.pace(S.pace); paint(); if (call) write('settings', { settings: S }).catch(fail); };

let toastT; const toast = (t, bad) => { const e = $('toast'); e.textContent = t; e.className = 'box' + (bad ? ' bad' : ''); e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => e.hidden = true, bad ? 9000 : 3200); };
const fail = e => { console.warn(e); toast(e.message || String(e), true); };
const ask = (title, text, { input, value = '', yes = 'OK' } = {}) => new Promise(done => { const d = $('ask'), i = $('askin'); q('h2', d).textContent = title; q('p', d).textContent = text; q('p', d).hidden = !text; i.hidden = !input; i.value = value; i.placeholder = input || ''; q('.hot', d).textContent = yes; d.returnValue = 'no'; d.onclose = () => done(d.returnValue === 'yes' ? (input ? i.value.trim() : true) : null); d.showModal(); input ? i.select() : $('askno').focus(); });
// No form elements anywhere: a sandboxed chat view may not allow them, and then their buttons do nothing.
const yes = () => { const i = $('askin'); i.hidden || i.value.trim() ? $('ask').close('yes') : i.focus(); };
$('askyes').onclick = yes; $('askno').onclick = () => $('ask').close('no'); $('askin').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); yes(); } };

/** Runs a git action, then refreshes. Returns true when it worked. */
async function act(op, args, done) {
  busy++; document.body.setAttribute('aria-busy', 'true');
  try { await write(op, args); if (done) toast(done); return true; }
  catch (e) {
    if (op === 'pull' && !args?.merge && /fast-forward|diverg/i.test(e.message)) { if (await ask('Both sides changed', 'You and the remote both have new commits. Merge the remote changes into your branch?', { yes: 'Merge' })) return act('pull', { merge: true }, 'Pulled and merged'); }
    else if (op === 'branchDelete' && !args.force && /not fully merged/i.test(e.message)) { if (await ask('Delete anyway?', `"${args.name}" has commits that are not merged. Deleting it can lose them.`, { yes: 'Delete branch' })) return act(op, { ...args, force: true }, 'Branch deleted'); }
    else fail(e); return false;
  } finally { busy--; document.body.removeAttribute('aria-busy'); await refresh().catch(fail); }
}

/* ---------- loading ---------- */
async function loadCity(fresh) { const me = epoch, d = await read('city', { maxFiles: S.maxFiles, maxCommits: S.maxCommits, maxBranches: S.maxBranches }); if (me !== epoch) return; cityRev = d.sig; city.load(d, { fresh }); meet(d.files).catch(fail); }
/** Names a few people after variables and functions in the code. The text stays in this view. */
let met = ''; const CODE = /\.(m?[jt]sx?|cjs|vue|svelte|py|rb|go|rs|java|kt|swift|c|cc|cpp|h|hpp|cs|php|lua|dart|scala)$/i;
async function meet(files) {
  if (files) meet.files = files; if (SNAP || S.npcs !== 'vars' || !meet.files) return; const key = epoch + cityRev; if (met === key) return; met = key;
  const l = meet.files.filter(f => CODE.test(f.p) && !f.old && f.z < 200000), step = Math.max(1, l.length / 12), out = [], seen = new Set();
  const texts = await Promise.all(Array.from({ length: Math.min(12, l.length) }, (_, i) => l[Math.floor(i * step)].p).map(path => read('file', { path }).then(r => ({ path, text: r.text || '' }), () => null)));
  if (met !== key) return;
  for (const t of texts) if (t) { let n = 0; for (const m of t.text.matchAll(/\b(?:const|let|var|val|def|fn|func|function|class|static|type|struct|enum)\s+(?:mut\s+)?([A-Za-z_$][\w$]{2,23})|^\s*([A-Za-z_]\w{2,23})\s*(?::=|=(?!=))/gm)) { const name = m[1] || m[2]; if (seen.has(name) || n >= 10) continue; seen.add(name); n++; out.push({ name, path: t.path, n }); } }
  city.people(out.sort((a, b) => a.n - b.n)); if (!out.length) toast('No variables found in this code, so random people moved in.');
}
async function loadHistory(more) {
  const me = epoch, key = [hist.q, hist.ref, hist.path].join('\n'), r = await read('log', { q: hist.q || undefined, ref: hist.ref || undefined, path: hist.path || undefined, skip: more ? hist.commits.length : 0, limit: more ? 80 : Math.max(80, Math.min(500, hist.commits.length)) });
  if (me !== epoch || key !== [hist.q, hist.ref, hist.path].join('\n')) return; hist.commits = more ? hist.commits.concat(r.commits) : r.commits; hist.more = r.more; if (tab === 'history') render();
}
async function refresh(fresh) {
  const me = epoch, s = await read('state'); if (me !== epoch) return; const newCity = fresh || s.citySig !== cityRev, moved = !state || state.head !== s.head || state.branches.length !== s.branches.length || newCity;
  state = s; rev = s.sig; const m = new Map(); for (const c of s.changes) m.set(c.path, c.conflict ? 'U' : c.y !== '.' ? c.y : c.x); city.status(m);
  if (!SNAP) document.title = s.name + ' in Gitly'; render(); if (newCity) await loadCity(fresh); if (moved) { fileList = null; await loadHistory(); if (tab === 'files') render(); } if (drawer?.again && drawer.live) drawer.again();
}
let opening = 0;
async function openRepo(target) {
  const me = ++opening; $('hint').textContent = 'Opening…';
  try {
    let r; for (;;) { r = await call('read', 'open', { target }); if (me !== opening) return; if (r.clone) { await call('write', 'clone', { target }); if (me !== opening) return; continue; } if (!r.cloning) break; $('start').hidden = false; $('hint').textContent = `Downloading ${r.cloning}\n${r.progress}`; await new Promise(x => setTimeout(x, 1200)); if (me !== opening) return; }
    epoch++; repo = r.repo; state = null; cityRev = null; Object.assign(hist, { commits: [], q: '', ref: '', path: '' }); fileFilter = ''; fileList = null; message = ''; amend = false; picked = null; closeDrawer(); $('start').hidden = true; await refresh(true);
  } catch (e) { if (me !== opening) return; showStart(e.message); }
}
const FIRST = ['Paste the folder of a repo, or a link to one, and press Open.', 'Click a building to read a file, or a ball on the rail to see a commit.', 'Use the Changes tab to stage, commit and push.', 'Something missing? Tell Claude "Set up Gitly".'];
async function showStart(hint) {
  $('start').hidden = false; $('hint').textContent = hint || 'Open a folder on this computer, or paste a repo link.'; $('startx').hidden = !repo; $('recent').replaceChildren();
  try { const h = await call('read', 'hello', {}); $('recent').replaceChildren(...h.recent.length ? h.recent.map(r => btn(r, () => openRepo(r))) : [el('h2', { textContent: 'First steps' }), el('ol', {}, ...FIRST.map(t => el('li', { textContent: t })))]); } catch { /* offline: the hint says so */ }
}
const openIt = () => { const t = $('target').value.trim(); if (t) openRepo(t); };
$('openit').onclick = openIt; $('target').onkeydown = e => { if (e.key === 'Enter') openIt(); };
$('startx').onclick = () => { opening++; $('start').hidden = true; };
if (!SNAP) $('repo').onclick = () => showStart();

let wasOff = false;
async function poll() {
  const gap = MODE === 'page' ? 4000 : 1500; let next = document.hidden ? 8000 : gap;
  if (repo && !busy && !document.hidden) try {
    const me = epoch, r = await read('rev'); if (wasOff) { wasOff = false; toast('Connected again'); }
    if (me === epoch && !busy) { if (r.sig !== rev) await refresh(); if (r.focus && r.focus.n > focusN) { focusN = r.focus.n; if (r.focus.repo !== repo) await openRepo(r.focus.repo); r.focus.commit ? openCommit(r.focus.commit) : openFile(r.focus.file); } }
  } catch (e) { if (!wasOff) { wasOff = true; toast(e.offline ? 'Lost the connection to Gitly. Trying again…' : e.message, true); } next = 6000; }
  setTimeout(poll, next);
}
addEventListener('visibilitychange', () => { if (!SNAP && !document.hidden && repo && !busy) read('rev').then(r => r.sig !== rev && refresh()).catch(() => {}); });

/* ---------- panel ---------- */
const go = t => { if (drawer) { closeDrawer(); document.body.classList.remove('nopanel'); } tab = t; $('body').scrollTop = 0; render(); if (t === 'files' && !fileList) loadFiles(); };
$('tabs').onclick = e => e.target.dataset.tab && go(e.target.dataset.tab);
$('sync').onclick = e => { const a = e.target.dataset.act; if (a) act(a, {}, { fetch: 'Fetched', pull: 'Pulled', push: 'Pushed' }[a]); };
$('branch').onclick = () => go('branches');
let fileFilter = '', fileList = null, branchFilter = '';
async function loadFiles() { try { fileList = await read('files'); if (tab === 'files') render(); } catch (e) { fail(e); } }

function render() {
  if (!state) return; const s = state;
  $('repo').firstChild.textContent = s.name; $('repo').title = s.root;
  $('branch').firstChild.textContent = s.branch || (s.head ? 'No branch, at ' + s.head.slice(0, 7) : 'No commits yet');
  q('[data-act=pull]').textContent = s.behind ? `Pull ${s.behind}` : 'Pull'; q('[data-act=push]').textContent = s.ahead ? `Push ${s.ahead}` : 'Push'; q('[data-act=pull]').disabled = !s.upstream;
  if (SNAP) { $('repo').title = `${s.name}, as of ${day(window.GITLY.data.made)}`; $('branch').title = 'Show branches'; }
  $('doing').hidden = !s.doing; if (s.doing) $('doing').replaceChildren(el('span', { textContent: `A ${s.doing} is in progress. Fix the conflicts, stage the files, then commit.` }), btn('Abort', async () => { if (await ask(`Abort the ${s.doing}?`, 'Your branch goes back to how it was before.', { yes: 'Abort' })) act('abort', {}, 'Aborted'); }));
  for (const b of $('tabs').children) { const on = b.dataset.tab === tab; b.setAttribute('aria-selected', on); if (b.dataset.tab === 'changes') b.textContent = s.changes.length ? `Changes ${s.changes.length}` : 'Changes'; }
  $('body').setAttribute('aria-labelledby', 'tab-' + tab);
  const box = $('body'), top = box.scrollTop, act0 = document.activeElement, keep = box.contains(act0) && act0.id ? [act0.id, act0.selectionStart, act0.selectionEnd] : null;
  box.replaceChildren(...{ changes: vChanges, history: vHistory, branches: vBranches, files: vFiles }[tab]()); box.scrollTop = top;
  if (keep) { const e = $(keep[0]); if (e) { e.focus(); try { e.setSelectionRange(keep[1], keep[2]); } catch { /* not a text field */ } } }
}
const later = (f, ms) => { let t; return v => { clearTimeout(t); t = setTimeout(() => f(v), ms); }; };
const split = p => { const i = p.lastIndexOf('/'); return [p.slice(i + 1), i < 0 ? '' : p.slice(0, i)]; };
const badge = s => { const c = s === '?' ? 'A' : s === 'T' ? 'M' : s; return el('span', { class: 'st ' + c, textContent: c, title: { A: 'New', M: 'Changed', D: 'Deleted', R: 'Renamed', C: 'Copied', U: 'Conflict' }[c] || c }); };
const line = (c, st, open, ...buttons) => { const [n, d] = split(c.path); return el('div', { class: 'item' + (picked === c.path ? ' on' : '') }, badge(st), el('button', { type: 'button', class: 'main', title: c.path, onclick: open }, el('b', { textContent: n }), d && el('small', { textContent: d })), ...buttons); };

function vChanges() {
  const s = state, staged = s.changes.filter(c => c.x !== '.' && !c.conflict), rest = s.changes.filter(c => c.y !== '.' || c.conflict), MAX = 400;
  const show = (c, kind) => () => { picked = c.path; city.focus({ file: c.path }); openDiff({ kind: c.y === '?' ? 'untracked' : kind, path: c.path, from: kind === 'staged' ? c.from : undefined }); render(); };
  const discard = async l => { const fresh = l.filter(c => c.y === '?').length; if (await ask(l.length === 1 ? `Discard ${split(l[0].path)[0]}?` : `Discard ${plural(l.length, 'file')}?`, (fresh ? `${plural(fresh, 'new file')} will be deleted. ` : '') + 'Your unstaged edits are lost. This cannot be undone.', { yes: 'Discard' })) act('discard', { paths: l.map(c => c.path) }, 'Discarded'); };
  const commit = async () => { if (await act('commit', { message, amend }, amend ? 'Commit changed' : 'Committed')) { message = ''; amend = false; render(); } };
  const ok = () => message.trim() && (staged.length || amend || s.doing) && !s.changes.some(c => c.conflict);
  const go = btn(amend ? 'Change last commit' : staged.length ? `Commit ${plural(staged.length, 'file')}` : 'Commit', commit, 'hot', { id: 'commit', disabled: !ok() });
  return [
    el('div', { class: 'pad' }, el('textarea', { id: 'msg', placeholder: 'What did you change?', ariaLabel: 'Commit message', value: message, oninput: e => { message = e.target.value; go.disabled = !ok(); }, onkeydown: e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && ok()) commit(); } }),
      el('label', { class: 'tick' }, el('input', { type: 'checkbox', id: 'amend', checked: amend, disabled: !s.head, onchange: async e => { amend = e.target.checked; if (amend && !message.trim()) try { message = (await read('commit', { hash: s.head })).message; } catch (x) { fail(x); } render(); } }), 'Change the last commit'),
      el('div', { class: 'row' }, go, s.changes.length ? btn('Stash', async () => { const m = await ask('Stash your changes', 'Puts all changes aside so you can get them back later.', { input: 'Name', value: 'Work in progress', yes: 'Stash' }); if (m) act('stash', { message: m }, 'Stashed'); }) : null)),
    ...(staged.length ? [el('h3', {}, el('span', { textContent: `Staged, ${plural(staged.length, 'file')}` }), btn('Unstage all', () => act('unstageAll'))), ...staged.slice(0, MAX).map(c => line(c, c.x, show(c, 'staged'), btn('Unstage', () => act('unstage', { paths: c.from ? [c.path, c.from] : [c.path] }), 'mini')))] : []),
    ...(rest.length ? [el('h3', {}, el('span', { textContent: `Changed, ${plural(rest.length, 'file')}` }), btn('Discard all', () => discard(rest.filter(c => !c.conflict))), btn('Stage all', () => act('stageAll'))), ...rest.slice(0, MAX).map(c => line(c, c.conflict ? 'U' : c.y, show(c, 'unstaged'), c.conflict ? null : btn('Discard', () => discard([c]), 'mini'), btn(c.conflict ? 'Mark fixed' : 'Stage', () => act('stage', { paths: [c.path] }), 'mini'))), rest.length > MAX ? el('p', { class: 'none', textContent: `${rest.length - MAX} more files are not listed.` }) : null].filter(Boolean) : []),
    ...(s.changes.length ? [] : [el('p', { class: 'none', textContent: 'No changes. Edit a file and it shows up here and in the city.' })]),
    ...(s.stashes.length ? [el('h3', {}, el('span', { textContent: 'Stashes' })), ...s.stashes.map((t, i) => el('div', { class: 'item' }, el('div', { class: 'main' }, el('b', { textContent: t.text.replace(/^(On|WIP on) [^:]+: /, '') }), el('small', { textContent: day(t.date) })), btn('Drop', async () => { if (await ask('Delete this stash?', 'The changes in it are lost.', { yes: 'Delete stash' })) act('stashDrop', { index: i }, 'Stash deleted'); }, 'mini'), btn('Restore', () => act('stashApply', { index: i }, 'Restored'), 'mini')))] : []),
  ];
}

/* history with a branch graph */
function lanes(list) {
  const col = [], rows = [], hue = i => S.folders.filter(c => c.toLowerCase() !== '#ffffff')[i % 7] || S.accent;
  for (const c of list) {
    let at = col.indexOf(c.h); const before = col.slice(); if (at < 0) { at = col.indexOf(null); if (at < 0) at = col.length; }
    for (let i = 0; i < col.length; i++) if (col[i] === c.h) col[i] = null; const to = [];
    c.p.forEach((p, i) => { let k = col.indexOf(p); if (k < 0) { k = i === 0 ? at : col.indexOf(null); if (k < 0) k = col.length; col[k] = p; } to.push(k); });
    while (col.length && col[col.length - 1] === null) col.pop(); rows.push({ at, before, after: col.slice(), h: c.h, to, hue });
  } return rows;
}
const svg = (t, o) => { const e = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in o) e.setAttribute(k, o[k]); return e; };
function graph(r) {
  const X = i => 9 + Math.min(i, 6) * 11, w = X(Math.min(6, Math.max(r.at, r.before.length - 1, r.after.length - 1, 0))) + 9, g = svg('svg', { class: 'graph', width: w, height: 50, viewBox: `0 0 ${w} 50`, 'aria-hidden': 'true' });
  const ln = (a, y0, b, y1, c) => g.append(svg('path', { d: `M${X(a)} ${y0}C${X(a)} ${(y0 + y1) / 2} ${X(b)} ${(y0 + y1) / 2} ${X(b)} ${y1}`, fill: 'none', stroke: r.hue(c), 'stroke-width': 3 }));
  r.before.forEach((h, i) => { if (h === null) return; if (h === r.h) ln(i, 0, r.at, 25, i); else { const k = r.after[i] === h ? i : r.after.indexOf(h); if (k >= 0) ln(i, 0, k, 50, i); } });
  r.to.forEach(k => ln(r.at, 25, k, 50, k)); g.append(svg('circle', { cx: X(r.at), cy: 25, r: 5.5, fill: r.hue(r.at), stroke: 'var(--line)', 'stroke-width': 2.5 })); return g;
}
const search = later(v => { hist.q = v; hist.commits = []; loadHistory().catch(fail); }, 300);
function vHistory() {
  const plain = !hist.q && !hist.path, rows = plain ? lanes(hist.commits) : [], names = [...state.branches.map(b => b.name), ...state.remotes.map(b => b.name)];
  return [
    el('div', { class: 'pad' }, el('input', { id: 'hq', type: 'search', placeholder: 'Search messages or a hash', ariaLabel: 'Search history', value: hist.q, oninput: e => search(e.target.value.trim()) }),
      el('select', { id: 'href', ariaLabel: 'Branch', onchange: e => { hist.ref = e.target.value; hist.commits = []; loadHistory().catch(fail); } }, el('option', { value: '', textContent: 'All branches' }), ...names.map(n => el('option', { value: n, textContent: n, selected: n === hist.ref }))),
      hist.path ? el('div', { class: 'row' }, el('span', { textContent: 'Only ' + hist.path, style: 'flex:1;overflow-wrap:anywhere' }), btn('Show all', () => { hist.path = ''; hist.commits = []; loadHistory().catch(fail); }, 'mini', { style: 'flex:none' })) : null),
    ...hist.commits.map((c, i) => el('div', { class: 'item commit' + (picked === c.h ? ' on' : '') }, plain && graph(rows[i]), el('button', { type: 'button', class: 'main', title: c.s, onclick: () => openCommit(c.h), style: plain ? '' : 'padding-left:8px' }, el('b', {}, ...c.refs.slice(0, 3).map(r => el('span', { class: 'ref' + (r.head ? ' head' : r.kind === 'tag' ? ' tag2' : ''), textContent: r.name })), c.s), el('small', { textContent: `${c.a}, ${day(c.d)}, ${c.h.slice(0, 7)}` })))),
    hist.more ? el('div', { class: 'pad' }, btn('Load more', () => loadHistory(true).catch(fail))) : SNAP && window.GITLY.data.more && hist.commits.length ? el('p', { class: 'none', textContent: 'Older commits are not in this page.' }) : null, hist.commits.length ? null : el('p', { class: 'none', textContent: hist.q || hist.path ? 'No commits match.' : 'No commits yet.' }),
  ].filter(Boolean);
}

function vBranches() {
  const s = state, f = branchFilter.toLowerCase(), hit = b => b.name.toLowerCase().includes(f), have = new Set(s.branches.map(b => b.name));
  const make = from => async () => { const n = await ask('New branch', `Starts from ${from ? from.slice(0, 40) : s.branch || 'the current commit'}.`, { input: 'Branch name', yes: 'Create' }); if (n) act('branchCreate', { name: n.replace(/\s+/g, '-'), from }, 'On the new branch'); };
  const row = (b, sub, ...x) => el('div', { class: 'item' }, el('button', { type: 'button', class: 'main', title: b.name, onclick: () => { hist.ref = b.name; hist.q = hist.path = ''; hist.commits = []; go('history'); loadHistory().catch(fail); } }, el('b', {}, b.name === s.branch && !b.remote ? el('span', { class: 'ref head', textContent: 'current' }) : null, b.name), el('small', { textContent: sub })), ...SNAP ? [] : x);
  return [
    el('div', { class: 'pad' }, el('input', { id: 'bq', type: 'search', placeholder: 'Find a branch or tag', ariaLabel: 'Find a branch or tag', value: branchFilter, oninput: e => { branchFilter = e.target.value; render(); } }), SNAP ? '' : btn('New branch', make())),
    el('h3', {}, el('span', { textContent: SNAP ? 'Branches' : 'On this computer' })),
    ...s.branches.filter(hit).map(b => row(b, [b.track, day(b.date), b.subject].filter(Boolean).join(', '), ...(b.name === s.branch ? [btn('Rename', async () => { const n = await ask('Rename branch', '', { input: 'New name', value: b.name, yes: 'Rename' }); if (n && n !== b.name) act('branchRename', { name: b.name, to: n.replace(/\s+/g, '-') }, 'Renamed'); }, 'mini')] : [btn('Delete', async () => { if (await ask(`Delete ${b.name}?`, 'Only the branch on this computer is deleted.', { yes: 'Delete branch' })) act('branchDelete', { name: b.name }, 'Branch deleted'); }, 'mini'), btn('Merge', async () => { if (await ask(`Merge ${b.name}?`, `Its commits are merged into ${s.branch || 'the current commit'}.`, { yes: 'Merge' })) act('merge', { name: b.name }, 'Merged'); }, 'mini'), btn('Switch', () => act('switch', { name: b.name }, `On ${b.name}`), 'mini')]))),
    s.remotes.length ? el('h3', {}, el('span', { textContent: 'On the remote' })) : null,
    ...s.remotes.filter(hit).slice(0, 200).map(b => row({ ...b, remote: true }, day(b.date) + ', ' + b.subject, btn(have.has(b.name.replace(/^[^/]+\//, '')) ? 'Switch' : 'Check out', () => act('switch', { name: b.name }, 'Switched'), 'mini'))),
    s.tags.length ? el('h3', {}, el('span', { textContent: 'Tags' })) : null, ...s.tags.filter(hit).slice(0, 200).map(b => row(b, day(b.date), btn('Branch from here', make(b.name), 'mini'))),
  ].filter(Boolean);
}

function vFiles() {
  const input = el('input', { id: 'fq', type: 'search', placeholder: 'Find a file', ariaLabel: 'Find a file', value: fileFilter, oninput: e => { fileFilter = e.target.value; render(); } });
  if (!fileList) return [el('div', { class: 'pad' }, input), el('p', { class: 'none', textContent: 'Loading files…' })];
  const f = fileFilter.toLowerCase(), st = new Map(state.changes.map(c => [c.path, c.conflict ? 'U' : c.y !== '.' ? c.y : c.x])); let rows;
  if (f && !(f.endsWith('/') && fileList.files.some(p => p.toLowerCase().startsWith(f)))) rows = fileList.files.filter(p => p.toLowerCase().includes(f)).slice(0, 200).map(p => ({ path: p }));
  else { const dirs = new Set(), files = []; for (const p of fileList.files) if (p.toLowerCase().startsWith(f)) { const r = p.slice(f.length), i = r.indexOf('/'); i < 0 ? files.push({ path: p }) : dirs.add(p.slice(0, f.length + i + 1)); } rows = [...(f ? [{ dir: fileFilter.replace(/[^/]*\/$/, ''), up: true }] : []), ...[...dirs].map(d => ({ dir: d })), ...files.slice(0, 1000)]; }
  return [el('div', { class: 'pad' }, input), ...rows.map(r => r.dir !== undefined ? el('div', { class: 'item' }, el('button', { type: 'button', class: 'main', onclick: () => { fileFilter = r.dir; city.focus({ dir: r.dir.slice(0, -1) }); $('body').scrollTop = 0; render(); } }, el('b', { textContent: r.up ? '../' : r.dir.slice(f.length) })))
    : el('div', { class: 'item' + (picked === r.path ? ' on' : '') }, el('button', { type: 'button', class: 'main', title: r.path, onclick: () => openFile(r.path) }, el('b', { textContent: split(r.path)[0], style: 'font-weight:500' }), f && !f.endsWith('/') ? el('small', { textContent: split(r.path)[1] }) : null), st.has(r.path) ? badge(st.get(r.path)) : null)),
    rows.length ? null : el('p', { class: 'none', textContent: 'No files match.' })].filter(Boolean);
}

/* ---------- drawer: diffs, files, commits, settings ---------- */
let dn = 0;
/** Only one menu is open at a time: the drawer takes the place of the side panel, and closing it brings the panel back. */
const insets = () => { const b = document.body.classList, w = drawer ? $('drawer').offsetWidth : b.contains('nopanel') ? 0 : $('side').offsetWidth; b.toggle('menu', !!drawer); document.body.style.setProperty('--menu', (w ? w + 40 : drawer ? 40 : 120) + 'px'); city.inset(innerWidth > 820 && w && !b.contains('film') ? w + 24 : 0, 0); };
function openDrawer(title, acts, again, live) { drawer = { again, live }; $('drawer').hidden = false; $('drawer').classList.remove('studio'); q('h2', $('drawer')).textContent = title; q('h2', $('drawer')).title = title; q('.acts').replaceChildren(...acts); insets(); return ++dn; }
function closeDrawer() { drawer = null; dn++; $('drawer').hidden = true; $('view').replaceChildren(); insets(); }
q('.x').onclick = () => { closeDrawer(); picked = null; city.focus(null); render(); };
const put = (n, ...k) => { if (n === dn) { const t = $('view').scrollTop; $('view').replaceChildren(...k); $('view').scrollTop = t; } };
const note = t => el('p', { class: 'none', textContent: t });
function diffView(d) {
  if (d.binary) return note('This is not a text file, so there is no diff.'); if (!d.text.trim()) return note('No text changes.');
  const box = el('div', { class: 'code' }); let a = 0, b = 0, on = false, n = 0;
  for (const l of d.text.split('\n')) {
    const h = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)/.exec(l) || /^@@@+ .*\+(\d+)(?:,\d+)? @@@+(.*)/.exec(l); if (h) { a = +h[1]; b = +(h.length > 3 ? h[2] : h[1]); on = true; box.append(el('div', { class: 'h' }, el('i'), el('i'), el('span', { textContent: h[h.length - 1].trim() || '…' }))); continue; }
    if (l.startsWith('diff --')) on = false; if (!on || l[0] === '\\' || (l === '' && a)) continue; if (++n > 6000) { box.append(el('div', { class: 'h' }, el('span', { textContent: 'The rest of this diff is not shown.' }))); break; }
    const p = l[0] === '+', m = l[0] === '-'; box.append(el('div', { class: p ? 'p' : m ? 'm' : '' }, el('i', { textContent: p ? '' : a++ }), el('i', { textContent: m ? '' : b++ }), el('span', { textContent: (p ? '+' : m ? '-' : ' ') + l.slice(1) })));
  } return box;
}
function openDiff(o) {
  const load = async n => { try { put(n, diffView(await read('diff', o))); } catch (e) { put(n, note(e.message)); } };
  const c = o.kind !== 'commit', n = openDrawer(split(o.path)[0], [btn('Open file', () => openFile(o.path)), o.kind === 'commit' ? btn('Back', () => openCommit(o.hash)) : null].filter(Boolean), () => load(dn), c); put(n, note('Loading…')); load(n);
}
function openFile(path, blame) {
  picked = path; city.focus({ file: path }); render();
  if (SNAP) {
    const D = window.GITLY.data, size = D.city.files.find(f => f.p === path)?.z, l = D.log.filter(c => D.commits[c.h.slice(0, 10)].files.some(f => f.path === path));
    const n = openDrawer(split(path)[0], [btn('History', () => { hist.path = path; hist.q = hist.ref = ''; hist.commits = []; go('history'); loadHistory().catch(fail); })]);
    return put(n, el('div', { class: 'pad' }, el('p', { class: 'msg', textContent: path }), size === undefined ? null : el('p', { class: 'msg', textContent: size < 1024 ? plural(size, 'byte') : size < 1 << 20 ? (size / 1024).toFixed(1) + ' KB' : (size / (1 << 20)).toFixed(1) + ' MB' })), el('h3', {}, el('span', { textContent: l.length ? 'Changed in ' + plural(l.length, 'commit') : 'Not changed in the commits on this page' })),
      ...l.slice(0, 200).map(c => el('div', { class: 'item' }, el('button', { type: 'button', class: 'main', onclick: () => openCommit(c.h) }, el('b', { textContent: c.s }), el('small', { textContent: `${c.a}, ${day(c.d)}` })))));
  }
  const n = openDrawer(split(path)[0], [btn('History', () => { hist.path = path; hist.q = hist.ref = ''; hist.commits = []; go('history'); loadHistory().catch(fail); }), btn(blame ? 'Plain' : 'Who wrote it', () => openFile(path, !blame))]);
  put(n, note('Loading…')); (async () => {
    const box = el('div', { class: 'code' }), head = el('div', { class: 'pad' }, el('p', { class: 'msg', textContent: path }));
    if (blame) { const r = await read('blame', { path }); let last; r.lines.forEach((l, i) => { box.append(el('div', {}, btn(l.h === last ? '' : /^0+$/.test(l.h) ? 'Not committed yet' : `${l.a}, ${day(l.d)}`, () => /^0+$/.test(l.h) || openCommit(l.h), 'by', { title: l.s || '', tabIndex: l.h === last ? -1 : 0 }), el('i', { textContent: i + 1 }), el('span', { textContent: l.t }))); last = l.h; }); return put(n, head, box); }
    const r = await read('file', { path }); if (r.binary || r.big) return put(n, head, note(r.big ? 'This file is too big to show.' : 'This is not a text file.'));
    r.text.split('\n').slice(0, 8000).forEach((l, i) => box.append(el('div', {}, el('i', { textContent: i + 1 }), el('span', { textContent: l })))); put(n, head, box);
  })().catch(e => put(n, note(e.message)));
}
async function openCommit(hash) {
  const n = openDrawer('Commit', []); put(n, note('Loading…')); city.focus({ commit: hash });
  try {
    const c = await read('commit', { hash }); if (n !== dn) return; picked = c.h; render(); const [subject, ...rest] = c.message.split('\n'), last = state.head === c.h;
    q('h2', $('drawer')).textContent = subject; q('h2', $('drawer')).title = subject;
    const copy = btn('Copy hash', () => navigator.clipboard.writeText(c.h).then(() => toast('Copied'), () => toast(c.h))), more = SNAP ? [copy] : [btn('Branch from here', async () => { const b = await ask('New branch', `Starts from "${subject.slice(0, 80)}".`, { input: 'Branch name', yes: 'Create' }); if (b) act('branchCreate', { name: b.replace(/\s+/g, '-'), from: c.h }, 'On the new branch'); }),
      btn('Tag', async () => { const t = await ask('New tag', '', { input: 'Tag name', value: '', yes: 'Create tag' }); if (t) act('tagCreate', { name: t.replace(/\s+/g, '-'), from: c.h }, 'Tag created'); }),
      btn('Check out', async () => { if (await ask('Check out this commit?', 'Your files change to how they were then. Switch to a branch to come back.', { yes: 'Check out' })) act('switch', { name: c.h, detach: true }, 'Checked out'); }),
      btn('Revert', async () => { if (await ask('Revert this commit?', 'Adds a new commit that undoes it.', { yes: 'Revert' })) act('revert', { hash: c.h }, 'Reverted'); }),
      last ? btn('Undo commit', async () => { if (await ask('Undo the last commit?', 'The commit is removed and its changes stay staged. If you already pushed it, use Revert instead.', { yes: 'Undo commit' })) act('undoCommit', {}, 'Commit undone'); }) : btn('Cherry-pick', async () => { if (await ask('Copy this commit?', `Adds it to ${state.branch || 'the current commit'}.`, { yes: 'Cherry-pick' })) act('cherryPick', { hash: c.h }, 'Copied'); }),
      copy];
    put(n, el('div', { class: 'pad' }, rest.join('\n').trim() ? el('p', { class: 'msg', textContent: rest.join('\n').trim() }) : null, el('p', { class: 'msg', textContent: `${c.a}, ${day(c.d)}, ${c.h.slice(0, 10)}` }), el('div', { class: 'row wrap' }, ...more)),
      el('h3', {}, el('span', { textContent: plural(c.total, 'changed file') })), ...c.files.map(f => line(f, f.st, () => SNAP ? openFile(f.path) : openDiff({ kind: 'commit', hash: c.h, path: f.path, from: f.from }), f.add === null ? null : el('span', { class: 'num' }, el('span', { class: 'add', textContent: '+' + f.add }), ' ', el('span', { class: 'del', textContent: '-' + f.del })))), c.total > c.files.length ? note(`${c.total - c.files.length} more files are not listed.`) : '');
  } catch (e) { put(n, note(e.message)); }
}

/* ---------- themes: the bar over the city and the Customize panel ---------- */
/** A picture of a look: a scene of its style, drawn in its colours. */
function picture(c) {
  const F = i => c.folders[i % c.folders.length], ink = c.ink, W = 320, HT = 150;
  const R = (x, y, w, h, f, m = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" ${m}/>`, O = (x, y, r, f, m = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${m}/>`, D = (d, f, m = '') => `<path d="${d}" fill="${f}" ${m}/>`, G = (t, x) => `<g ${t}>${x}</g>`;
  const each = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join(''), fade = (id, a, b, more = '') => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1" ${more}><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`, pen = w => `stroke="${ink}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
  const windows = (x, y, w, h, on, off, sx = 9, sy = 11) => { let o = '', k = Math.round(x); for (let j = y; j + 6 < h; j += sy) for (let i = x; i + 5 <= x + w; i += sx) { k = k * 16807 % 2147483647 || 7; o += R(i, j, 5, 6, k % 5 < 2 ? on : off); } return o; };
  const SCENES = {
    city() {
      const b = (x, y, w, f) => R(x, y, w, 128 - y, f, pen(3)) + R(x + w - 7, y + 2, 5.5, 125 - y, ink, 'opacity=".22"') + windows(x + 6, y + 8, w - 16, 118, c.lit, ink);
      return `<defs><pattern id="h" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="4" cy="4" r="2.3" fill="${c.dots}"/></pattern></defs>` + R(0, 0, W, HT, c.sky) + each(12, i => { const a = i / 12 * 6.283, e = a + .26; return D(`M170 90L${170 + 300 * Math.cos(a)} ${90 + 300 * Math.sin(a)}L${170 + 300 * Math.cos(e)} ${90 + 300 * Math.sin(e)}Z`, c.rays); }) + R(0, 70, W, 80, 'url(#h)', 'opacity=".7"')
        + D('M232 10l9 13 15-7-2 16 17 3-13 10 9 14-16-2-5 15-10-12-14 8 2-16-16-5 14-8-7-14 15 3z', c.accent, pen(3)) + D('M240 26l-9 16h9l-4 14 14-19h-9l5-11z', '#ffffff', pen(1.5))
        + `<ellipse cx="172" cy="128" rx="138" ry="17" fill="${c.ground}" ${pen(3)}/>` + b(92, 62, 34, F(0)) + b(130, 26, 38, F(1)) + b(172, 48, 34, F(2)) + b(210, 76, 32, F(3))
        + D('M-5 142C70 118 230 150 330 116', 'none', `stroke="${ink}" stroke-width="9"`) + D('M-5 142C70 118 230 150 330 116', 'none', `stroke="${F(0)}" stroke-width="4"`) + G('transform="translate(250 117) rotate(-9)"', R(0, 0, 44, 17, F(1), pen(2.5) + ' rx="4"') + R(5, 4, 9, 6, '#ffffff') + R(18, 4, 9, 6, '#ffffff') + R(31, 4, 9, 6, '#ffffff'))
        + G('transform="translate(46 0)"', D('M-20 152Q-20 108 0 108T20 152Z', c.accent, pen(3)) + D('M17 122Q34 112 32 92', 'none', `stroke="${ink}" stroke-width="10" stroke-linecap="round"`) + D('M17 122Q34 112 32 92', 'none', `stroke="${c.accent}" stroke-width="5" stroke-linecap="round"`) + O(32, 90, 5, '#ffd9b8', pen(2.5)) + O(0, 88, 22, '#ffd9b8', pen(3)) + D('M-22 86Q-22 62 2 64T22 84Q8 84 2 74Q-6 86-22 86Z', '#4a2e22', pen(3)) + O(-6, 92, 2.6, ink) + O(9, 92, 2.6, ink) + D('M-5 99Q2 106 9 99', 'none', pen(2.5)));
    },
    trees() {
      const pine = (x, y, k, f, o) => G(`opacity="${o}"`, R(x - 3 * k, y, 6 * k, 160, f) + O(x, y, 24 * k, f) + O(x - 17 * k, y + 13 * k, 17 * k, f) + O(x + 18 * k, y + 11 * k, 18 * k, f));
      const hut = (x, y, k, f) => G(`transform="translate(${x} ${y}) scale(${k})"`, R(-13, -20, 26, 20, f) + R(6, -20, 7, 20, ink, 'opacity=".25"') + R(-5, -14, 10, 14, c.lit) + O(0, -8, 17, c.lit, 'opacity=".2"') + D('M-24-17L0-46L24-17Q0-10-24-17Z', '#7b5233') + D('M0-46L24-17Q14-14 4-14Z', '#5a3a24'));
      const man = (x, y, k, f) => G(`transform="translate(${x} ${y}) scale(${k})"`, D('M2-16Q16-14 14-30', 'none', 'stroke="#3f9fe0" stroke-width="2.4" stroke-linecap="round"') + D('M-4 0L-2-20M4 0L2-20', 'none', 'stroke="#3f9fe0" stroke-width="4" stroke-linecap="round"') + D('M-6-18L-8-40Q0-46 8-40L6-18Z', '#3f9fe0') + D('M-7-25L-7-16L0-12L7-16L7-25Z', f) + D('M-8-39L-15-24M8-39L17-30', 'none', 'stroke="#3f9fe0" stroke-width="3.4" stroke-linecap="round"') + D('M-7-54L-19-61L-8-48ZM7-54L19-61L8-48Z', '#3488cc') + `<ellipse cx="0" cy="-51" rx="9" ry="10.5" fill="#4aa9ea"/>` + D('M-9-54Q-6-65 3-62T9-52Q3-59-9-54Z', '#1d2233') + O(-3.6, -50, 1.9, c.lit) + O(3.6, -50, 1.9, c.lit));
      return `<defs>${fade('s', H2(c.sky, -.25), H2(c.sky, .3))}<radialGradient id="m"><stop stop-color="${c.lit}" stop-opacity=".55"/><stop offset="1" stop-color="${c.lit}" stop-opacity="0"/></radialGradient></defs>` + R(0, 0, W, HT, 'url(#s)') + O(232, 42, 78, 'url(#m)') + O(232, 42, 25, H2(c.lit, .55)) + O(224, 36, 5, c.lit, 'opacity=".5"') + O(240, 50, 3.5, c.lit, 'opacity=".5"')
        + [[20, 58, 1], [82, 36, 1.1], [168, 60, .9], [300, 46, 1.2]].map(([x, y, k]) => pine(x, y, k, H2(c.plants, -.35), .4)).join('') + pine(2, 50, 1.5, H2(c.plants, -.25), .95) + pine(318, 70, 1.4, H2(c.plants, -.2), .95)
        + D('M98 156Q116 128 110 106L170 106Q164 130 186 156Z', '#6a452b') + D('M146 156Q152 130 148 106L170 106Q164 130 186 156Z', '#4f3220') + D('M190 104Q222 122 262 112', 'none', 'stroke="#8a6a45" stroke-width="3"') + D('M190 90Q222 108 262 98', 'none', 'stroke="#8a6a45" stroke-width="1.5"') + each(7, i => R(196 + i * 10, 95 + [3, 6, 8, 9, 8, 6, 3][i], 1.5, 14, '#8a6a45'))
        + `<ellipse cx="140" cy="104" rx="66" ry="10" fill="#8a6a45"/><ellipse cx="288" cy="112" rx="34" ry="7" fill="#8a6a45"/>` + hut(104, 102, .95, F(0)) + hut(172, 102, .85, F(1)) + hut(138, 100, 1.35, F(2)) + hut(292, 110, .9, F(3))
        + each(13, i => O(78 + i * 10.4, 113 + (i * 7) % 5, 8 + (i * 5) % 5, H2(c.plants, [0, .16, -.14][i % 3]))) + each(6, i => O(262 + i * 11, 120 + i % 2 * 3, 9, H2(c.plants, [.1, -.1][i % 2])))
        + G('', man(214, 146, 1.25, F(0)) + man(52, 140, .9, F(2))) + D('M190 143Q222 154 262 140Q258 156 224 157T190 143Z', H2(c.plants, .25)) + [[40, 30], [70, 88], [128, 24], [190, 66], [206, 20], [270, 82], [250, 128], [24, 112]].map(([x, y]) => O(x, y, 5, c.lit, 'opacity=".25"') + O(x, y, 1.8, c.signal)).join('');
    },
    neon() {
      const b = (x, y, w, f) => R(x, y, w, 112 - y, H2(c.sky, -.35)) + windows(x + 5, y + 7, w - 9, 108, f, H2(c.sky, .1), 8, 10) + D(`M${x} 112V${y}H${x + w}V112`, 'none', `stroke="${f}" stroke-width="4" opacity=".3"`) + D(`M${x} 112V${y}H${x + w}V112`, 'none', `stroke="${f}" stroke-width="1.5"`);
      return `<defs>${fade('s', H2(c.sky, -.3), H2(c.accent, -.45))}${fade('u', c.lit, c.accent)}<clipPath id="k"><path d="M0 0H320V112H0Z"/></clipPath></defs>` + R(0, 0, W, HT, 'url(#s)') + G('clip-path="url(#k)"', O(168, 74, 62, c.accent, 'opacity=".16"') + O(168, 74, 50, 'url(#u)') + each(6, i => R(110, 74 + i * 7.5, 120, 1.4 + i * .8, H2(c.accent, -.5))))
        + b(14, 52, 30, F(2)) + b(48, 24, 34, F(0)) + b(86, 66, 26, F(3)) + b(222, 62, 26, F(4)) + b(250, 16, 36, F(1)) + b(288, 48, 30, F(0)) + R(64, 10, 2, 14, F(0)) + O(65, 9, 3, c.lit) + R(267, 4, 2, 12, F(1)) + O(268, 4, 3, c.lit)
        + R(84, 30, 13, 44, F(1)) + each(4, i => R(87, 34 + i * 10, 7, 6, H2(c.sky, -.3))) + R(236, 44, 13, 38, F(0)) + each(3, i => R(239, 48 + i * 11, 7, 7, H2(c.sky, -.3)))
        + R(0, 111, W, 39, H2(c.sky, -.3)) + each(17, i => D(`M${160 + (i - 8) * 11} 112L${160 + (i - 8) * 58} 150`, 'none', `stroke="${c.main}" stroke-width="1" opacity=".55"`)) + [112, 117, 125, 137].map(y => R(0, y, W, 1.2, c.main, 'opacity=".7"')).join('') + R(0, 110, W, 2, c.main)
        + D('M-4 92H324', 'none', `stroke="${c.accent}" stroke-width="7" opacity=".25"`) + D('M-4 92H324', 'none', `stroke="${c.accent}" stroke-width="2"`) + G('transform="translate(196 78)"', D('M0 12Q2 0 16 0H52Q62 2 66 12Z', H2(c.sky, .12)) + R(16, 3, 34, 4, c.lit) + R(0, 11, 66, 2, F(0)))
        + G('transform="translate(150 152)"', D('M-30 0L-26-34Q0-46 26-34L30 0Z', '#191423') + D('M-26-34Q0-46 26-34', 'none', `stroke="${F(1)}" stroke-width="2.5"`) + D('M-9-38L0-20L9-38', 'none', `stroke="${F(0)}" stroke-width="2.5"`) + R(-14, -70, 28, 32, '#d3a893', 'rx="7"') + D('M-4-68L-9-92L-2-84L2-97L6-84L13-90L8-68Z', F(1)) + R(-18, -61, 36, 10, c.main, 'rx="3" opacity=".35"') + R(-16, -60, 32, 8, c.main, 'rx="2"') + R(-12, -58, 12, 2, '#ffffff'));
    },
    office() {
      const b = (x, y, w, f) => R(x + 6, y + 6, w, 122 - y, ink, 'opacity=".08" rx="3"') + R(x, y, w, 124 - y, '#ffffff', 'rx="3"') + each(Math.floor((112 - y) / 13), i => R(x + 5, y + 9 + i * 13, w - 10, 7, i % 3 === 1 ? '#c3dcee' : '#9fc4de') + R(x + 5 + w * .55, y + 9 + i * 13, w * .16, 7, '#ffffff', 'opacity=".45"')) + R(x, 118, w, 6, f) + R(x - 2, y - 3, w + 4, 5, f, 'rx="2"');
      const plant = (x, y, k) => G(`transform="translate(${x} ${y}) scale(${k})"`, O(0, -18, 10, c.plants) + O(-7, -12, 7, H2(c.plants, -.12)) + O(7, -12, 7, H2(c.plants, .14)) + D('M-7-6H7L5 6H-5Z', '#ffffff', `stroke="${H2(ink, .5)}" stroke-width="1"`));
      return `<defs>${fade('s', H2(c.sky, .1), '#ffffff')}</defs>` + R(0, 0, W, HT, 'url(#s)') + O(262, 34, 17, c.accent, 'opacity=".14"') + D('M30 34h34a9 9 0 0 0-3-17a13 13 0 0 0-24 2a8 8 0 0 0-7 15zM196 24h26a7 7 0 0 0-2-13a10 10 0 0 0-18 1a6 6 0 0 0-6 12z', '#ffffff')
        + `<ellipse cx="168" cy="126" rx="150" ry="15" fill="${H2(c.sky, -.06)}"/>` + b(86, 58, 44, F(1)) + b(136, 24, 48, F(0)) + b(190, 66, 46, F(2)) + b(244, 48, 40, F(3))
        + R(60, 104, 5, 30, '#ffffff') + R(296, 104, 5, 30, '#ffffff') + R(0, 100, W, 5, H2(ink, .55)) + G('transform="translate(196 84)"', R(0, 0, 76, 17, '#ffffff', `rx="8" stroke="${H2(ink, .5)}" stroke-width="1"`) + R(6, 4, 64, 6, '#54636f', 'rx="3"') + R(3, 12, 70, 2.5, c.accent)) + plant(110, 134, .9) + plant(236, 137, 1.1) + plant(300, 134, .8)
        + G('transform="translate(48 152)"', D('M-22 0L-20-36Q0-48 20-36L22 0Z', '#ffffff', `stroke="${H2(ink, .55)}" stroke-width="1.5"`) + D('M-4-41L0-36L4-41L6-12L0-5L-6-12Z', c.accent) + O(0, -60, 18, '#f2c7a2') + D('M-18-60Q-20-81 1-80T18-60Q8-62 5-70Q-4-60-18-60Z', '#3b2b25') + O(-5, -57, 1.9, '#2c2522') + O(7, -57, 1.9, '#2c2522') + D('M-3-50Q1-47 6-50', 'none', 'stroke="#2c2522" stroke-width="1.6" stroke-linecap="round"') + R(24, -26, 28, 20, '#a9764b', 'rx="3"') + D('M32-26v-5h12v5', 'none', 'stroke="#7d5433" stroke-width="2.5"') + R(36, -19, 4, 4, '#ffe9b0'));
    },
  };
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${HT}" preserveAspectRatio="xMidYMid slice">${SCENES[c.style]()}</svg>`)}")`;
}
/** Lighter (k above 0) or darker. */
const H2 = (c, k) => '#' + new THREE.Color(c).lerp(new THREE.Color(k > 0 ? '#fff' : '#000'), Math.abs(k)).getHexString();
const themeName = () => THEMES[S.theme] ? S.theme : Object.keys(THEMES).find(t => (THEMES[t].style || 'city') === S.style);
const presets = () => [...Object.keys(THEMES).map(name => ({ name, look: dye(name, S.tint) })), ...S.mine.map(m => ({ name: m.name, look: lookOf(m), mine: true }))];
const isOn = p => p.mine ? Object.keys(p.look).every(k => String(S[k]) === String(p.look[k])) : S.theme === p.name;
/** The colour choices, shown the way the current theme uses them. */
const tints = small => Object.keys(TINTS).map(t => { const l = dye(themeName(), t), b = btn(small ? '' : t, () => wear({ ...lookOf(S), ...Object.fromEntries(COLOURS.map(k => [k, l[k]])), tint: t }, S.theme), 'tint', { ariaLabel: t + ' colours', title: t, ariaPressed: String(S.tint === t) }), i = el('i'); i.style.background = `conic-gradient(${l.accent} 0 33%, ${l.style === 'trees' ? l.plants : l.folders[0]} 0 66%, ${l.sky} 0)`; b.prepend(i); return b; });
const undo = [];
/** Puts on a whole look. Undo brings the one before back. */
function wear(look, name) { undo.push({ ...lookOf(S), theme: S.theme }); if (undo.length > 30) undo.shift(); set({ ...look, theme: name }); if (drawer?.studio) openCustomize(); }
let shownLooks = '';
function drawLooks() {
  const l = presets(), key = JSON.stringify([S.mine, S.theme, S.tint, S.style, l.map(isOn)]); if (key === shownLooks) return; shownLooks = key;
  const was = document.activeElement?.closest?.('#swatches') ? [...$('swatches').children].indexOf(document.activeElement) : -1;
  $('swatches').replaceChildren(...l.map(p => { const b = btn('', () => wear(p.look, p.name), '', { ariaLabel: p.name, title: p.name, ariaPressed: String(isOn(p)) }); b.style.backgroundImage = picture(p.look); return b; }), el('span', { class: 'gap' }), ...tints(true)); if (was >= 0) $('swatches').children[was]?.focus();
}
const tick = (k, t) => el('label', { class: 'opt' }, t, el('input', { type: 'checkbox', id: 'set-' + k, checked: S[k], onchange: e => set({ [k]: e.target.checked }) }));
const num = (k, t, min, max, step, load) => el('label', { class: 'opt' }, t, el('input', { type: load ? 'number' : 'range', id: 'set-' + k, min, max, step, value: S[k], [load ? 'onchange' : 'oninput']: e => { const v = Math.min(max, Math.max(min, +e.target.value || min)); if (load) e.target.value = v; set({ [k]: v }, load); } }));
const color = (k, t) => el('label', { class: 'opt' }, t, el('input', { type: 'color', id: 'set-' + k, value: S[k], oninput: e => set({ [k]: e.target.value, tint: '' }) }));
const choose = (k, t) => el('label', { class: 'opt' }, t, el('select', { id: 'set-' + k, onchange: e => { set({ [k]: e.target.value }); meet().catch(fail); } }, ...CHOICES[k].map(([v, t]) => el('option', { value: v, textContent: t, selected: S[k] === v }))));
const group = (t, ...k) => el('fieldset', {}, el('legend', { textContent: t }), ...k), cols = (...k) => el('div', { class: 'cols' }, ...k);
const cards = (l, on, pick) => el('div', { class: 'cards' }, l.map(p => { const b = btn('', () => pick(p), '', { ariaPressed: String(on(p)) }), i = el('i'); i.style.backgroundImage = picture(p.look); b.append(i, el('span', { textContent: p.name })); return b; }));

/* A theme as text, to pass on to someone else. */
const pack = (name, look) => 'gitly-theme:' + btoa(unescape(encodeURIComponent(JSON.stringify({ name, ...look }))));
const unpack = t => { try { const o = JSON.parse(decodeURIComponent(escape(atob(t.trim().replace(/^gitly-theme:/, ''))))); if (!o || !HEX.test(o.sky)) throw 0; return { name: title(o.name), look: lookOf(tidy(o)) }; } catch { throw new Error('That is not a Gitly theme.'); } };
const keep = async (name, look) => { const others = S.mine.filter(m => m.name !== name); if (others.length >= MAX_MINE) throw new Error(`You can keep ${MAX_MINE} themes. Delete one first.`); undo.push({ ...lookOf(S), theme: S.theme }); set({ ...look, theme: name, mine: [...others, { name, ...look }] }); openCustomize(); };
const saveTheme = async () => { const n = await ask('Save this look', 'It gets its own place in the theme bar.', { input: 'Name of your theme', value: S.mine.some(m => m.name === S.theme) ? S.theme : '', yes: 'Save' }); if (n) await keep(title(n), lookOf(S)); };
const pasteTheme = async () => { const t = await ask('Add a theme', 'Paste the text of a theme that someone copied for you.', { input: 'gitly-theme:…', yes: 'Add' }); if (t) { const p = unpack(t); await keep(p.name, p.look); } };
const copyTheme = async () => { const t = pack(S.theme, lookOf(S)); try { await navigator.clipboard.writeText(t); toast('Theme copied. Others can add it with "Add from text".'); } catch { await ask('Copy this text', 'Select it and copy it.', { input: 'Theme', value: t }); } };
/** A random theme and colour choice, with visitors from another theme. */
function surprise() {
  const any = l => l[Math.floor(Math.random() * l.length)], t = any(Object.keys(THEMES)), k = () => Math.random() < .5 ? 'match' : any(KINDS)[0];
  wear({ ...dye(t, any(Object.keys(TINTS).filter(x => x !== S.tint))), folk: k(), cars: k() }, t);
}

let part = 'Themes';
$('custom').onclick = () => drawer?.studio ? q('.x').click() : openCustomize();
function openCustomize() {
  const back = btn('Undo', () => { const u = undo.pop(); if (u) { set(u); openCustomize(); } }, '', { disabled: !undo.length });
  const n = openDrawer('Customize', [btn('Surprise me', surprise, 'hot'), back]); drawer.studio = true; $('drawer').classList.add('studio'); insets();
  const pal = el('div', { class: 'pal' }), drawPal = () => pal.replaceChildren(...S.folders.map((c, i) => el('input', { type: 'color', value: c, ariaLabel: `Folder colour ${i + 1}`, oninput: e => { const f = [...S.folders]; f[i] = e.target.value; set({ folders: f, tint: '' }); } })), S.folders.length < 16 ? btn('Add', () => { set({ folders: [...S.folders, '#ff7a1a'], tint: '' }); drawPal(); }) : '', S.folders.length > 1 ? btn('Remove last', () => { set({ folders: S.folders.slice(0, -1), tint: '' }); drawPal(); }) : ''); drawPal();
  const PARTS = {
    Themes: () => [cards(presets(), isOn, p => wear(p.look, p.name)), group('Colours', el('div', { class: 'tints' }, tints())),
      group('Your own', el('p', { class: 'msg', textContent: 'Change anything in the other tabs, then save the result as your own theme.' }), el('div', { class: 'row wrap' }, btn('Save this look', () => saveTheme().catch(fail), 'hot'), btn('Copy as text', () => copyTheme().catch(fail)), btn('Add from text', () => pasteTheme().catch(fail))),
        ...S.mine.map((m, i) => el('div', { class: 'opt' }, el('span', { textContent: m.name }), btn('Delete', async () => { if (await ask('Delete this theme?', m.name, { yes: 'Delete' })) { set({ mine: S.mine.filter((_, j) => j !== i) }); openCustomize(); } }, '', { ariaLabel: 'Delete ' + m.name }))))],
    City: () => [group('City', cols(choose('style', 'Buildings'), num('platform', 'Platform size', 1, 2.5, .1), num('height', 'Building height', .4, 2, .1), num('outline', 'Outline thickness', 0, 2.5, .1), tick('labels', 'Labels'), tick('sunburst', 'Sunburst'), tick('halftone', 'Halftone dots'), tick('spin', 'Slow rotation'), tick('signals', 'Random signals')))],
    People: () => [group('People', cols(choose('npcs', 'Who lives here'), choose('folk', 'Characters'), num('npcCount', 'How many', 1, 120, 1), num('npcSize', 'Size', .6, 2, .1))), group('Trains', cols(tick('trains', 'Trains'), choose('cars', 'Kind of train')))],
    Colours: () => [group('Choose', el('div', { class: 'tints' }, tints())), group('Background', cols(color('sky', 'Background'), color('rays', 'Sunburst'), color('dots', 'Dots'))), group('City', cols(color('ground', 'Platforms'), color('plants', 'Plants'), color('lit', 'Lights'), color('main', 'Current branch'), color('signal', 'Signals'), color('ink', 'Outlines'))), group('Folders and other branches', pal)],
    Panels: () => [group('Panels and buttons', cols(choose('ui', 'Style'), color('panel', 'Panels'), color('accent', 'Buttons')))],
  };
  put(n, el('div', { class: 'parts', role: 'tablist' }, Object.keys(PARTS).map(p => btn(p, () => { part = p; openCustomize(); $('view').scrollTop = 0; $('part-' + p).focus(); }, '', { id: 'part-' + p, role: 'tab', ariaSelected: String(p === part) }))), el('div', { class: 'set' }, ...PARTS[part]()));
}

$('gear').onclick = () => openSettings();
function openSettings() {
  const n = openDrawer('Settings', [btn('Reset all', async () => { if (await ask('Reset all settings?', 'Colours and options go back to the defaults. Your own themes stay.', { yes: 'Reset' })) { set({ ...BASE, mine: S.mine }, true); openSettings(); } })]);
  put(n, el('div', { class: 'set' },
    group('Looks', el('div', { class: 'row wrap' }, btn('Customize', openCustomize, 'hot'))),
    group('Buildings', el('label', { class: 'opt' }, 'Taller means', el('select', { id: 'set-heightBy', onchange: e => set({ heightBy: e.target.value }) }, ...[['size', 'Bigger file'], ['changes', 'More commits']].map(([v, t]) => el('option', { value: v, textContent: t, selected: S.heightBy === v }))))),
    ...SNAP ? [] : [group('How much to show', el('div', { class: 'cols' }, num('maxFiles', 'Files', 50, 3000, 50, true), num('maxCommits', 'Commits', 10, 1000, 10, true), num('maxBranches', 'Branches', 1, 40, 1, true))),
    group('Updates', el('p', { class: 'msg', textContent: 'Changes on this computer show up within seconds. Repos opened by link check the remote every minute.' }), el('label', { class: 'opt' }, 'Fetch local repos automatically', el('select', { id: 'set-autoFetch', onchange: e => set({ autoFetch: +e.target.value }) }, ...[[0, 'Off'], [1, 'Every minute'], [5, 'Every 5 minutes'], [15, 'Every 15 minutes']].map(([v, t]) => el('option', { value: v, textContent: t, selected: +S.autoFetch === v })))))]));
}

/* ---------- bottom bar, keys, start ---------- */
$('play').onclick = () => city.play(); $('t').oninput = e => city.seek(+e.target.value);
const togglePanel = () => { if (drawer) { q('.x').click(); document.body.classList.remove('nopanel'); } else document.body.classList.toggle('nopanel'); insets(); }; $('grip').onclick = togglePanel; addEventListener('resize', insets);
addEventListener('keydown', e => {
  if ($('ask').open) return; if (e.key === 'Escape') { if (!$('start').hidden) { if (repo) $('startx').click(); } else if (drawer) q('.x').click(); else city.reset(); return; }
  if (e.target.closest('input,textarea,select,button') || e.ctrlKey || e.metaKey || e.altKey || !$('start').hidden) return;
  if (e.key === ' ') { e.preventDefault(); city.play(); } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const h = city.step(e.key === 'ArrowRight' ? 1 : -1); if (h) openCommit(h); } else if (e.key === 'p') togglePanel(); else if (e.key === 'c') $('custom').click();
});
if (innerWidth <= 820) document.body.classList.add('nopanel');
const SETUP = 'This page shows the repos on your computer through the Gitly server.\n\n1. Install gitly.mcpb in the Claude desktop app (Settings, Extensions).\n2. Open this page in the Claude desktop app and allow Gitly when asked.';
async function start() {
  paint(); insets(); city.settings(S);
  try { const link = await links[MODE](); call = (kind, op, args) => link(kind, op, { ...args, view: true }); const h = await call('read', 'hello', {}); S = clean(h.settings); paint(); city.settings(S); focusN = h.focus || 0; if (opening) return; if (h.repo) await openRepo(h.repo); else await showStart(); }
  catch (e) { $('start').hidden = false; $('hint').textContent = MODE === 'page' && (e.offline || !call) ? SETUP : e.message; $('openform').hidden = true; if (!q('#again')) $('recent').append(btn('Try again', () => { $('openform').hidden = false; $('recent').replaceChildren(); start(); }, 'hot', { id: 'again' })); return; }
  if (!start.on && !SNAP) { start.on = true; poll(); }
}
start();
}
