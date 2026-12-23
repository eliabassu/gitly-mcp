/* The 3D city. makeCity() returns a view that can load new data at any time and keeps the camera. */
const FOLDER_COLORS = ['#2f6bff', '#f5382c', '#19b8c9', '#ff6fb1', '#8a4fff', '#ffffff', '#1faa62', '#ff7a1a', '#b8e04a', '#8a5a3c', '#8fa3b3', '#c2185b'];
const plural = (n, w, p = w + 's') => n.toLocaleString('en') + ' ' + (n === 1 ? w : p);
const day = s => new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const kb = z => z < 1024 ? z + ' bytes' : z < 1048576 ? (z / 1024).toFixed(1) + ' KB' : (z / 1048576).toFixed(1) + ' MB';
const lum = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255); return .3 * r + .59 * g + .11 * b; };
const onColor = c => lum(c) > .55 ? '#17120f' : '#ffffff';

function makeCity({ canvas, tags, say, onSelect, onTime }) {
  const R = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const V = (x, y, z) => new THREE.Vector3(x, y, z), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const cam = new THREE.PerspectiveCamera(28, 1, 8, 20000), at = V(0, 0, 0);
  const cur = { yaw: .6, pitch: .76, dist: 900 }, goal = { yaw: .6, pitch: .76, dist: 900, at: V(0, 0, 0) };
  let S = {}, W = 1, H = 1, inset = { l: 0, r: 0 }, home = 900, now = 0, lastTouch = -9, sel = null, C = null, status = new Map(), first = true;

  /* ---- comic shader: flat tones, halftone shadow, windows, ink outline ---- */
  const U = { dpr: { value: 1 }, line: { value: .3 }, ink: { value: new THREE.Color() }, lit: { value: new THREE.Color() }, fade: { value: new THREE.Color() }, dots: { value: 1 } };
  const vert = ink => `
attribute vec3 aCol; attribute vec3 aDim; attribute vec4 aInf; uniform float line; uniform vec3 uCol;
varying vec3 vC,vN,vP,vD; varying vec4 vI;
void main(){ vec3 p=position; vP=p;
#ifdef USE_INSTANCING
 vC=aCol; vD=aDim; vI=aInf; vN=normalize(normal/max(aDim,.001)); vec4 w=instanceMatrix*vec4(p,1.);
 ${ink ? 'if(aDim.y>.05) w.xyz+=(p-vec3(0.,.5,0.))*2.*line;' : ''}
#else
 vC=uCol; vD=vec3(1.); vI=vec4(0.); vN=normal; vec4 w=vec4(p${ink ? '+normal*line' : ''},1.);
#endif
 gl_Position=projectionMatrix*viewMatrix*w; }`;
  const frag = `
uniform float dpr,dots; uniform vec3 lit,fade; varying vec3 vC,vN,vP,vD; varying vec4 vI;
float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
void main(){ vec3 n=normalize(vN),c=vC; float d=dot(n,normalize(vec3(.55,.75,.36)));
 if(vI.w>.5&&abs(n.y)<.3){ float u=vI.w>1.5?atan(vP.x,vP.z)*vD.x*.5:(abs(n.x)>.5?vP.z*vD.z:vP.x*vD.x); vec2 q=vec2(u/1.02+.5,(vP.y*vD.y-.7)/1.5),g=fract(q),id=floor(q);
  float in1=step(.2,g.x)*step(g.x,.8)*step(.22,g.y)*step(g.y,.78)*step(0.,q.y)*step(id.y+1.,(vD.y-1.)/1.5);
  float on=step(h(id+vI.x*91.+floor(n.x*3.)*7.),.16+vI.y), far=clamp(fwidth(q.y)*1.6-.35,0.,1.);
  c=mix(c,mix(vec3(.12,.1,.2),lit,on),in1*(1.-far*.75)); }
 vec3 sh=c*vec3(.5,.42,.56); vec2 s=mat2(.707,-.707,.707,.707)*gl_FragCoord.xy/(4.6*dpr);
 float r=length(fract(s)-.5), k=smoothstep(.45,-.55,d)*.78;
 float shade=mix(d<.12?1.:0.,1.-smoothstep(k-.07,k+.07,r),dots);
 c=d>.72?mix(c,vec3(1.),.22):mix(c,sh,shade);
 c=mix(c,lit,vI.y*.45); c=mix(c,fade,vI.z*.8); gl_FragColor=vec4(c,1.); }`;
  const mat = (ink, col) => { const m = new THREE.ShaderMaterial({ uniforms: { ...U, uCol: { value: new THREE.Color(col || '#fff') } }, vertexShader: vert(ink), fragmentShader: ink ? 'uniform vec3 ink;void main(){gl_FragColor=vec4(ink,1.);}' : frag, side: ink ? THREE.BackSide : THREE.FrontSide, extensions: { derivatives: true } }); return m; };
  const fill = mat(false), hull = mat(true);
  const up = g => g.translate(0, .5, 0);
  const SHAPES = {
    box: () => up(new THREE.BoxGeometry(1, 1, 1)), cyl: () => up(new THREE.CylinderGeometry(.5, .5, 1, 20)),
    house: () => { const s = new THREE.Shape(); s.moveTo(-.5, 0); s.lineTo(.5, 0); s.lineTo(.5, .55); s.lineTo(0, 1); s.lineTo(-.5, .55); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -.5); },
  };
  const kindOf = p => { const e = p.split('.').pop().toLowerCase(); return /^(png|jpe?g|gif|svg|webp|ico|icns|mp[34]|wav|mov|ttf|otf|woff2?|psd|ai|blend|glb)$/.test(e) ? 'cyl' : /^(md|mdx|txt|rst|adoc|pdf|docx?)$/.test(e) || /license/i.test(p) ? 'house' : 'box'; };

  function build(D) {
    const scene = new THREE.Scene(), geos = [], own = [], els = [], N = D.commits.length;
    let seed = 7; const rnd = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
    const PAL = S.folders?.length ? S.folders : FOLDER_COLORS;

    /* folder tree, with small folders folded into their parent */
    const root = { name: D.name, path: '', dirs: new Map(), files: [], depth: 0 };
    for (const f of D.files) { const s = f.p.split('/'); let n = root; for (const d of s.slice(0, -1)) { if (!n.dirs.has(d)) n.dirs.set(d, { name: d, path: (n.path ? n.path + '/' : '') + d, dirs: new Map(), files: [], parent: n }); n = n.dirs.get(d); } f.name = s.pop(); f.dir = n; n.files.push(f); }
    const MAXD = 30, every = (n, o = []) => { o.push(n); for (const k of n.dirs.values()) every(k, o); return o; };
    const fold = n => { for (const f of n.files) { f.dir = n.parent; n.parent.files.push(f); } for (const [k, v] of n.parent.dirs) if (v === n) n.parent.dirs.delete(k); };
    for (;;) { const l = every(root), leaf = l.filter(n => n.parent && !n.dirs.size && (n.parent !== root || root.dirs.size > 12)).sort((a, b) => a.files.length - b.files.length)[0]; if (!leaf || (leaf.files.length >= 6 && l.length <= MAXD)) break; fold(leaf); }
    const dirs = [];
    (function walk(n, depth) {
      while (n.parent && !n.files.length && n.dirs.size === 1) { const k = [...n.dirs.values()][0]; n.name += '/' + k.name; n.path = k.path; n.files = k.files; n.dirs = k.dirs; for (const f of n.files) f.dir = n; }
      n.depth = depth; dirs.push(n); n.kids = [...n.dirs.values()]; n.all = n.files.length; n.birth = N; n.g = 1;
      for (const k of n.kids) { k.parent = n; walk(k, depth + 1); n.all += k.all; n.birth = Math.min(n.birth, k.birth); }
      for (const f of n.files) { f.birth = f.old ? -1 : f.fresh ? N - 1 : f.c.length ? f.c[0] : -1; n.birth = Math.min(n.birth, f.birth); }
    })(root, 0);
    root.kids.slice().sort((a, b) => b.all - a.all).forEach((z, i) => z.color = PAL[i % PAL.length]);
    root.color = S.panel || '#ffffff'; for (const n of dirs) n.color = n.color || n.parent.color;

    /* buildings, tallest in the middle */
    const CELL = 5.2, tall = +S.height || 1;
    for (const n of dirs) {
      const spots = [], m = Math.ceil(Math.sqrt(n.files.length)) + 2; for (let x = -m; x <= m; x++) for (let z = -m; z <= m; z++) spots.push([x * CELL, z * CELL]);
      spots.sort((a, b) => Math.hypot(...a) - Math.hypot(...b)); n.r = 2.6; n.pos = V(0, 0, 0);
      for (const f of n.files) { f.kind = kindOf(f.p); const raw = S.heightBy === 'changes' ? 2.5 + 4.6 * Math.log2(1 + f.c.length) : 2.5 + 2.5 * Math.log2(1 + f.z / 500); f.h = Math.min(f.kind === 'box' || S.heightBy === 'changes' ? raw : raw * .55, 34) * tall; }
      n.files.sort((a, b) => b.h - a.h).forEach((f, i) => { f.w = f.kind === 'house' ? 3.7 : 3.1 + rnd() * .7; f.x = spots[i][0]; f.y = spots[i][1]; });
      if (n.files.length) n.r = n.files.reduce((s, f) => Math.max(s, Math.hypot(f.x, f.y)), 0) + 3.6;
    }
    /* every folder keeps to its own wedge, so districts cannot overlap */
    const GAP = 11, need = n => n.need = Math.max(2 * n.r + GAP, n.kids.reduce((s, k) => s + need(k), 0)); need(root);
    (function put(n, a0, a1, dist) {
      const row = []; n.kids.slice().sort((a, b) => b.need - a.need).forEach((k, i) => i % 2 ? row.push(k) : row.unshift(k));
      const sum = row.reduce((s, k) => s + k.need, 0); let a = a0;
      for (const k of row) { const da = (a1 - a0) * k.need / sum, m = a + da / 2; a += da; const d = Math.max(dist + n.r + k.r + 20, (k.r + GAP / 2) / Math.sin(Math.min(da, Math.PI) / 2)); k.pos.set(Math.cos(m) * d, 16 - k.depth * 12, Math.sin(m) * d); put(k, m - da / 2, m + da / 2, d); }
    })(root, -.6, Math.PI * 2 - .6, 0); root.pos.y = 16;
    const MID = V(0, 0, 0), reach = n => Math.hypot(n.pos.x - MID.x, n.pos.z - MID.z) + n.r;
    for (let i = 1; i < 400; i++) { const f = dirs.reduce((a, b) => reach(b) > reach(a) ? b : a), d = reach(f) - f.r || 1, k = Math.min(.5, reach(f) / i * .5 / d); MID.x += (f.pos.x - MID.x) * k; MID.z += (f.pos.z - MID.z) * k; }
    const RING = Math.max(60, ...dirs.map(reach)) + 14, SC = Math.max(1, RING / 190), CORE = V(0, 12 - root.r * .35, 0);

    /* branches on the ring rail */
    const idx = new Map(D.commits.map((c, i) => [c.h, i])), strands = [], taken = new Map();
    const BC = [S.main || '#3a302c', ...PAL.filter(c => c !== '#ffffff')];
    const follow = (h, name) => { const l = []; while (idx.has(h) && !taken.has(h)) { l.push(h); taken.set(h, strands.length); h = D.commits[idx.get(h)].p[0]; } if (l.length) strands.push({ name, color: strands.length ? BC[1 + (strands.length - 1) % (BC.length - 1)] : BC[0], list: l.reverse().map(x => idx.get(x)), fork: idx.has(h) ? idx.get(h) : null, merge: null }); return l.length; };
    follow(D.head, D.current);
    const same = []; for (const b of D.branches) { if (b.name === D.current) continue; if (!follow(b.tip, b.name) && idx.has(b.tip)) same.push(b); }
    for (let i = N - 1; i >= 0; i--) for (const p of D.commits[i].p.slice(1)) follow(p, '');
    D.commits.forEach((c, i) => c.p.slice(1).forEach(p => { const s = strands[taken.get(p)]; if (s && s.merge === null && taken.get(c.h) !== taken.get(p) && s.list[s.list.length - 1] === idx.get(p)) s.merge = i; }));
    const step = Math.min(.16, 5.4 / Math.max(N, 1)), ang = i => .95 + (N - 1 - i) * step, busy = [];
    strands.forEach((s, k) => { s.lane = 0; if (!k) return; const a = s.fork ?? s.list[0], b = s.merge ?? s.list[s.list.length - 1]; let l = 0; while (l < 6 && (busy[l] || []).some(q => a < q[1] && b > q[0])) l++; (busy[l] = busy[l] || []).push([a, b]); s.lane = Math.min(l, 6) + 1; });
    const lane = (s, i) => { const a = ang(i), k = strands[s].lane, r = RING + k * 10 * SC; return V(MID.x + Math.cos(a) * r, -22 + k * 3 * SC, MID.z + Math.sin(a) * r); };
    const OUT = RING + Math.max(0, ...strands.map(s => s.lane)) * 10 * SC;
    strands.forEach((s, k) => s.raw = s.list.map(i => lane(k, i)));
    const posOf = i => { const s = strands[taken.get(D.commits[i].h)]; return s.raw[s.list.indexOf(i)]; };
    strands.forEach((s, k) => {
      s.at = new Map(); s.pts = [];
      const seq = (s.fork !== null ? [s.fork] : []).concat(s.list, k && s.merge !== null ? [s.merge] : []);
      seq.forEach((c, i) => { if (i) { const a = seq[i - 1]; for (let q = a + 2; c - a > 3 && q < c - 1; q += 2) s.pts.push(lane(k, q)); } if (taken.get(D.commits[c].h) === k) s.at.set(c, s.pts.length); s.pts.push(posOf(c)); });
      if (k === 0) { const e = s.raw[s.raw.length - 1]; s.pts.push(V(e.x * .8, -38, e.z * .8), V(e.x * .3, -40, e.z * .3), CORE.clone()); }
      if (s.pts.length < 2) s.pts.push(s.pts[0].clone().add(V(4, 2, 4)));
      s.curve = new THREE.CatmullRomCurve3(s.pts, false, 'catmullrom', .5);
    });
    const slice = (s, a, b) => { const L = s.pts.length - 1, n = Math.max(2, Math.ceil(Math.abs(b - a) * 6)), o = []; for (let i = 0; i <= n; i++) o.push(s.curve.getPoint((a + (b - a) * i / n) / L)); return o; };
    const route = (i, hop = 0) => {
      const k = taken.get(D.commits[i].h), s = strands[k], a = s.at.get(i), L = s.pts.length - 1;
      if (k === 0) return slice(s, a, L); if (hop > 20) return [CORE.clone()];
      if (s.merge !== null) return slice(s, a, L).concat(route(s.merge, hop + 1)); if (s.fork !== null) return slice(s, a, 0).concat(route(s.fork, hop + 1));
      return slice(s, a, L).concat([CORE.clone()]);
    };

    /* meshes */
    const inst = (geo, n) => {
      const cap = Math.max(n, 1), m = new THREE.InstancedMesh(geo, fill, cap), o = new THREE.InstancedMesh(geo, hull, cap), M = new THREE.Matrix4(); geos.push(geo);
      for (const [k, s] of [['aCol', 3], ['aDim', 3], ['aInf', 4]]) geo.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(cap * s), s));
      o.instanceMatrix = m.instanceMatrix; m.frustumCulled = o.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(o, m);
      const a = geo.attributes, col = new THREE.Color();
      m.size = c => { m.count = o.count = c; }; m.size(n);
      m.put = (i, x, y, z, w, h, d) => { M.makeScale(w, h, d); M.setPosition(x, y, z); m.setMatrixAt(i, M); a.aDim.setXYZ(i, w, h, d); };
      m.tint = (i, c) => { col.set(c); a.aCol.setXYZ(i, col.r, col.g, col.b); }; m.inf = (i, p, q, r, s) => a.aInf.setXYZW(i, p, q, r, s);
      m.sync = () => { m.instanceMatrix.needsUpdate = a.aCol.needsUpdate = a.aDim.needsUpdate = a.aInf.needsUpdate = true; }; return m;
    };
    const meshes = {};
    for (const k in SHAPES) { const l = D.files.filter(f => f.kind === k), m = meshes[k] = inst(SHAPES[k](), l.length); m.items = l; l.forEach((f, i) => { f.seed = rnd(); f.g = 1; f.heat = 0; f.dim = 0; f.jump = -9; m.tint(i, new THREE.Color(f.dir.color).lerp(new THREE.Color(rnd() < .5 ? '#fff' : S.ink), rnd() * .2)); }); }
    const plats = dirs.filter(n => n.files.length), knots = dirs.filter(n => !n.files.length);
    const pads = inst(up(new THREE.CylinderGeometry(.5, .5, 1, 40)), plats.length), rock = inst(up(new THREE.CylinderGeometry(.46, .12, 1, 40)), plats.length), balls = inst(up(new THREE.SphereGeometry(.5, 20, 14)), knots.length);
    plats.forEach((n, i) => { pads.tint(i, S.ground || '#fff3d6'); rock.tint(i, n.color); }); knots.forEach((n, i) => balls.tint(i, n.color));
    const stops = inst(up(new THREE.SphereGeometry(.5, 20, 14)), N);
    D.commits.forEach((c, i) => { const k = taken.get(c.h); stops.tint(i, k ? strands[k].color : '#fff'); c.pos = k !== undefined ? posOf(i) : V(0, -9e3, 0); c.jump = -9; });
    const PMAX = 260, sparks = inst(up(new THREE.SphereGeometry(.5, 14, 10)), PMAX); for (let i = 0; i < PMAX; i++) sparks.tint(i, S.signal || '#fff27a');
    const pins = inst(up(new THREE.OctahedronGeometry(.5)), Math.max(D.files.length, 1)); pins.size(0);
    const tube = (curve, r, col, seg) => { const g = new THREE.TubeGeometry(curve, seg, r, 8, false), m = mat(false, col), a = new THREE.Mesh(g, m), b = new THREE.Mesh(g, hull); own.push(m); geos.push(g); a.frustumCulled = b.frustumCulled = false; scene.add(b, a); const full = g.index.count; return u => g.setDrawRange(0, Math.floor(seg * u) * full / seg); };
    for (const n of dirs) if (n.parent) {
      const p = n.parent, a = p.pos.clone(), b = n.pos.clone(), dir = b.clone().sub(a).setY(0).normalize(); if (p.files.length) a.y -= 5; if (n.files.length) b.y -= 5;
      n.curve = new THREE.CubicBezierCurve3(a, a.clone().addScaledVector(dir, p.r * .8 + 4).add(V(0, -9, 0)), b.clone().addScaledVector(dir, -n.r * .8 - 4).add(V(0, -5.4, 0)), b);
      n.wire = []; for (let i = 0; i <= 24; i++) n.wire.push(n.curve.getPoint(i / 24)); n.grow = tube(n.curve, Math.min(.6 + Math.sqrt(n.all) * .09, 1.8) * Math.sqrt(SC), n.color, 28);
    }
    for (const s of strands) tube(s.curve, .8 * SC, s.color, Math.min(900, s.pts.length * 9));

    /* labels */
    const mk = (txt, cls, col) => { const e = document.createElement('div'); e.className = 'tag ' + cls; e.textContent = txt; if (col) { e.style.background = col; e.style.color = onColor(col); } tags.append(e); els.push(e); return e; };
    const front = n => { const a = Math.atan2(cam.position.x - n.pos.x, cam.position.z - n.pos.z); return V(n.pos.x + Math.sin(a) * n.r, n.pos.y - 2, n.pos.z + Math.cos(a) * n.r); }, labels = [];
    for (const n of dirs.slice().sort((a, b) => (a.depth > 1) - (b.depth > 1) || b.all - a.all)) labels.push({ e: mk(n.name, n.depth > 1 ? 'sub' : '', n.depth === 1 ? n.color : ''), n, p: () => front(n) });
    for (const s of strands.filter(s => s.name).slice(0, 12).reverse()) labels.unshift({ e: mk(s.name, 'br', s.color), p: () => s.raw[Math.floor((s.raw.length - 1) * (s === strands[0] ? 1 : .5))].clone().add(V(0, 9, 0)), last: s.list[0] });
    for (const b of same.slice(0, 6)) labels.push({ e: mk(b.name, 'br', '#ffffff'), p: () => D.commits[idx.get(b.tip)].pos.clone().add(V(0, 9, 0)), last: idx.get(b.tip) });

    return { D, N, scene, dirs, root, MID, RING, OUT, SC, step, strands, taken, idx, route, meshes, plats, knots, pads, rock, balls, stops, sparks, pins, PMAX, labels, files: new Map(D.files.map(f => [f.p, f])),
      dispose() { geos.forEach(g => g.dispose()); own.forEach(m => m.dispose()); els.forEach(e => e.remove()); } };
  }

  /* ---- signals and time ---- */
  let pulses = [], T = 0, playing = false, nextAt = 0, idle = 3, saying = null, hush = 0, hs = null, hk = null;
  const has = (f, i) => f.c.includes(i);
  function fire(i, quick) {
    const c = C.D.commits[i]; if (!c || !C.taken.has(c.h)) return; const dur = quick ? .55 : .85, hit = now + dur, done = new Set(); c.jump = now;
    pulses.push({ path: C.route(i), t0: now, dur, size: 4.2 });
    for (const f of C.D.files) { if (!has(f, i)) continue; const chain = []; for (let n = f.dir; n.parent; n = n.parent) chain.unshift(n); let t = hit; for (const n of chain) { const d = quick ? .16 : .26; if (!done.has(n)) { done.add(n); if (pulses.length < C.PMAX - 1) pulses.push({ path: n.wire, t0: t, dur: d, size: 2.6 }); } t += d; } f.jump = t + Math.random() * .15; f.lit = 1; }
  }
  const speak = (i, secs) => { saying = i; hush = secs ? now + secs : 0; say.hidden = i === null; if (i !== null) { const c = C.D.commits[i]; say.children[0].textContent = c.s; say.children[1].textContent = `${plural(c.n, 'file')}, ${day(c.d)}`; } };
  const setT = (v, keep) => { T = v; if (!keep) for (const f of C.D.files) f.wait = 0; onTime({ t: T, n: C.N, date: C.D.commits[T - 1]?.d, playing }); };
  const stop = () => { if (playing) { playing = false; speak(null); setT(T, true); } };
  const playFire = i => { fire(i, true); speak(i); for (const f of C.D.files) if (f.birth === i) f.wait = f.jump; };
  function play() { if (!C || !C.N) return; if (playing) return stop(); select(null); playing = true; if (T >= C.N) { setT(1); for (const f of C.D.files) if (f.birth >= 0) f.g = 0; for (const n of C.dirs) if (n !== C.root && n.birth >= 0) n.g = 0; playFire(0); } else setT(T, true); nextAt = now + .9; }

  /* ---- camera and input ---- */
  function size() {
    const b = canvas.parentElement.getBoundingClientRect(); W = Math.max(1, b.width); H = Math.max(1, b.height); const p = Math.min(devicePixelRatio || 1, 2); R.setPixelRatio(p); R.setSize(W, H, false); U.dpr.value = p; cam.aspect = W / H;
    const free = Math.max(200, W - inset.l - inset.r); cam.setViewOffset(W, H, Math.round((inset.r - inset.l) / 2), Math.round(H * .062), W, H); cam.updateProjectionMatrix();
    if (!C) return; const v = Math.tan(cam.fov * Math.PI / 360), a = free / H, old = home; home = Math.max(C.OUT * 1.12 / (v * a) * (a < .8 ? .8 : 1), C.OUT * 1.03 / v); goal.dist *= home / old; cur.dist *= home / old;
  }
  const back = () => { goal.at.copy(C.MID); goal.dist = home; };
  const zoom = k => goal.dist = Math.min(home * 1.8, Math.max(45, goal.dist * k));
  const ptr = new Map(); let moved = 0, gap = 0;
  const local = e => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 1) moved = 0; gap = 0; canvas.classList.add('drag'); document.activeElement?.blur?.(); });
  canvas.addEventListener('pointermove', e => {
    const p = ptr.get(e.pointerId); if (!p) { hover(...local(e)); return; } const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; moved += Math.abs(dx) + Math.abs(dy); lastTouch = now;
    const pan = () => { const k = cur.dist * .0011 / Math.min(ptr.size, 2), s = Math.sin(cur.yaw), c = Math.cos(cur.yaw); goal.at.x -= (dx * c + dy * s) * k; goal.at.z -= (-dx * s + dy * c) * k; };
    if (ptr.size > 1) { const [a, b] = [...ptr.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(gap / g); gap = g; pan(); }
    else if (e.shiftKey || e.buttons === 2) pan(); else { goal.yaw -= dx * .006; goal.pitch = Math.min(1.45, Math.max(.06, goal.pitch + dy * .005)); }
  });
  const lift = e => { if (!ptr.has(e.pointerId)) return; const one = ptr.size === 1; ptr.delete(e.pointerId); gap = 0; if (!ptr.size) canvas.classList.remove('drag'); if (e.type === 'pointerup' && one && moved < 7) { const h = pick(...local(e)); select(h, true); onSelect(h && plain(h)); } };
  canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('wheel', e => { e.preventDefault(); lastTouch = now; zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * .0014)); }, { passive: false });

  const ray = new THREE.Raycaster(), tip = document.createElement('div'); tip.className = 'tag tip'; tip.hidden = true; tags.append(tip); let hov = 0;
  function pick(x, y) {
    if (!C) return null; ray.setFromCamera({ x: x / W * 2 - 1, y: 1 - y / H * 2 }, cam); const h = ray.intersectObjects([...Object.values(C.meshes), C.pads, C.balls, C.stops].filter(m => m.count))[0]; if (!h) return null; const i = h.instanceId;
    if (h.object === C.stops) return i < T ? { commit: i } : null; if (h.object === C.pads) return { dir: C.plats[i] }; if (h.object === C.balls) return { dir: C.knots[i] }; return { file: h.object.items[i] };
  }
  const plain = o => o.file ? { file: o.file.p, more: o.file.more } : o.dir ? { dir: o.dir.path } : { commit: C.D.commits[o.commit].h };
  const WORD = { A: 'new', '?': 'new', M: 'changed', D: 'deleted', R: 'renamed', C: 'copied', T: 'changed', U: 'conflict' };
  function hover(x, y) { if (now - hov < .04) return; hov = now; const h = pick(x, y); canvas.classList.toggle('hit', !!h); tip.hidden = !h; if (!h) return; const f = h.file, st = f && status.get(f.p); tip.textContent = f ? `${f.name}, ${kb(f.z)}, ${plural(f.c.length, 'commit')}${st ? ', ' + WORD[st] : ''}` : h.dir ? `${h.dir.path || C.D.name}, ${plural(h.dir.all, 'file')}` : C.D.commits[h.commit].s; tip.style.transform = `translate(${Math.max(4, Math.min(x + 14, W - tip.offsetWidth - 8))}px,${Math.max(4, y - 34)}px)`; }
  canvas.addEventListener('pointerleave', () => tip.hidden = true);

  function select(o, fly) {
    sel = o; if (!o) { if (!playing) speak(null); return; } stop(); lastTouch = now; speak(null);
    if (o.file) { const f = o.file; if (f.birth >= T) setT(C.N); f.jump = now; if (fly) { goal.at.set(f.dir.pos.x + f.x, f.dir.pos.y + f.h * .5, f.dir.pos.z + f.y); goal.dist = Math.min(goal.dist, Math.max(home * .28, 90)); } }
    else if (o.dir) { if (fly) { goal.at.copy(o.dir.pos); goal.dist = Math.min(home, Math.max(o.dir.r * 7, home * .3)); } }
    else { if (o.commit >= T) setT(C.N); if (fly) back(); fire(o.commit); speak(o.commit); }
  }
  /** Highlights something by name. Returns false when the city does not show it. */
  function focus(o) {
    if (!C) return false; if (!o) { select(null); return true; }
    if (o.commit) { const i = C.idx.get(o.commit.slice(0, 10)); if (i === undefined) { select(null); return false; } select({ commit: i }, true); return true; }
    if (o.file) { const f = C.files.get(o.file); if (!f) { select(null); return false; } select({ file: f }, true); return true; }
    const d = C.dirs.find(n => n.path === o.dir); if (d) select({ dir: d }, true); return !!d;
  }

  /* ---- frame ---- */
  const proj = v => { v.project(cam); return [(v.x + 1) * W / 2, (1 - v.y) * H / 2, v.z]; };
  function drawLabels() {
    const L = inset.l, E = W - inset.r, used = [[0, H - 92, W, H]];
    if (saying !== null) { const [x, y] = proj(C.D.commits[saying].pos.clone().add(V(0, 5, 0))), w = say.offsetWidth, h = say.offsetHeight, X = Math.max(L + 8, Math.min(E - w - 8, x - 28)), Y = Math.max(10, Math.min(H - h - 110, y - h - 16)); say.style.transform = `translate(${X}px,${Y}px)`; used.push([X, Y, X + w, Y + h]); }
    for (const l of C.labels) {
      let b, ok = false; if (S.labels !== false) { const [x, y, z] = proj(l.p()); l.w = l.w || l.e.offsetWidth;
        if (z < 1 && (l.n ? l.n.g > .6 : l.last < T)) for (const o of [l.side || 0, 0, .45, -.45]) { const c = x + o * l.w; b = l.n ? [c - l.w / 2, y + 3, c + l.w / 2, y + 27] : [c - l.w / 2, y - 26, c + l.w / 2, y]; ok = b[0] > L + 2 && b[2] < E - 2 && b[1] > 2 && !used.some(u => b[0] < u[2] + 3 && b[2] > u[0] - 3 && b[1] < u[3] + 2 && b[3] > u[1] - 2); if (ok) { l.side = o; break; } } }
      l.e.style.visibility = ok ? 'visible' : 'hidden'; if (ok) { used.push(b); l.e.style.transform = `translate(${b[0]}px,${b[1]}px)`; }
    }
  }
  const lit = () => { if (!sel) return null; const s = new Set(); for (const f of C.D.files) if (sel.file ? f === sel.file : sel.dir ? (() => { for (let n = f.dir; n; n = n.parent) if (n === sel.dir) return true; })() : has(f, sel.commit)) s.add(f); return s; };
  const bounce = t => t < 0 || t > .9 || calm ? 0 : Math.sin(t * 15) * Math.exp(-t * 5) * .45;
  let prev = performance.now();
  function frame(ms) {
    requestAnimationFrame(frame); const dt = Math.min(.05, Math.max(0, (ms - prev) / 1000)); prev = ms; now += dt; if (!C || !W) return;
    if (playing && now >= nextAt) { if (T >= C.N) stop(); else { setT(T + 1, true); playFire(T - 1); nextAt = now + Math.max(.32, Math.min(1.1, 40 / C.N)) + (T >= C.N ? 1.6 : 0); } }
    if (hush && now > hush) speak(null);
    if (!calm && S.signals !== false && !playing && !sel && T && now > idle) { idle = now + 5 + Math.random() * 3; fire(Math.max(0, T - 1 - Math.floor(Math.random() * Math.min(12, T)))); }
    if (!calm && S.spin !== false && now - lastTouch > 4 && !sel) goal.yaw += dt * .045;
    const k = calm ? 1 : 1 - Math.exp(-dt * 7); cur.yaw += (goal.yaw - cur.yaw) * k; cur.pitch += (goal.pitch - cur.pitch) * k; cur.dist += (goal.dist - cur.dist) * k; at.lerp(goal.at, k);
    const cp = Math.cos(cur.pitch); cam.position.set(at.x + Math.sin(cur.yaw) * cp * cur.dist, at.y + Math.sin(cur.pitch) * cur.dist, at.z + Math.cos(cur.yaw) * cp * cur.dist); cam.lookAt(at); cam.updateMatrixWorld();
    U.line.value = Math.min(.9, Math.max(.1, cur.dist * .00052)) * (S.outline ?? 1);
    if (sel !== hk) { hk = sel; hs = lit(); }
    const grow = (g, on) => calm ? +on : g + ((on ? 1 : 0) - g) * (1 - Math.exp(-dt * (on ? 9 : 14)));
    for (const n of C.dirs) { n.g = grow(n.g, n === C.root || n.birth < T && (!playing || n.g > .5 || n.files.concat(n.kids.flatMap(q => q.files)).some(f => f.birth < T && now > (f.wait || 0) - .3))); if (n.grow) n.grow(n.g > .99 ? 1 : n.g); }
    let pc = 0;
    for (const key in C.meshes) {
      const m = C.meshes[key]; m.items.forEach((f, i) => {
        f.g = grow(f.g, f.birth < T && now >= (f.wait || 0)); if (f.lit && now > f.jump) { f.heat = 1; f.lit = 0; }
        f.heat *= Math.exp(-dt * (sel ? .35 : 1.1)); f.dim += ((hs && !hs.has(f) ? 1 : 0) - f.dim) * (1 - Math.exp(-dt * 8)); const b = bounce(now - f.jump), g = Math.min(f.g, f.dir.g), s = g < .02 ? 0 : 1, n = f.dir, w = f.w * (1 - b * .4) * s, st = T >= C.N && status.get(f.p);
        m.put(i, n.pos.x + f.x, n.pos.y, n.pos.z + f.y, w, Math.max(.001, f.h * g * (1 + b)), w); m.inf(i, f.seed, Math.max(f.heat, st ? .45 : 0), f.dim, key === 'cyl' ? 2 : key === 'box' ? 1 : 0);
        if (st) { const z = 3.4 * C.SC; C.pins.put(pc, n.pos.x + f.x, n.pos.y + f.h + 1.4 + (calm ? 0 : Math.sin(now * 3 + f.seed * 9) * .5), n.pos.z + f.y, z, z * 1.5, z); C.pins.tint(pc, st === 'A' || st === '?' ? '#2fd07a' : st === 'D' || st === 'U' ? '#ff3b30' : '#ffb020'); C.pins.inf(pc++, 0, 0, f.dim, 0); }
      }); m.sync();
    }
    C.pins.size(pc); C.pins.sync();
    C.plats.forEach((n, i) => { const g = n.g < .02 ? 0 : n.g, d = n.r * 2 * g, t = 4 + n.r * .35, q = hs && sel.dir !== n && !n.files.some(f => hs.has(f)) ? .8 : 0; C.pads.put(i, n.pos.x, n.pos.y - 1.6, n.pos.z, d, 1.6 * Math.max(g, .001), d); C.rock.put(i, n.pos.x, n.pos.y - 1.6 - t * g, n.pos.z, d, t * Math.max(g, .001), d); C.pads.inf(i, 0, 0, q, 0); C.rock.inf(i, 0, 0, q, 0); }); C.pads.sync(); C.rock.sync();
    C.knots.forEach((n, i) => { const d = 5.2 * (n.g < .02 ? 0 : n.g); C.balls.put(i, n.pos.x, n.pos.y - d / 2, n.pos.z, d, Math.max(d, .001), d); }); C.balls.sync();
    C.D.commits.forEach((c, i) => { const on = i < T, d = (on ? Math.min(5.8 * C.SC, Math.max(C.RING * C.step * .72, 1.5 * C.SC)) : 1.5 * C.SC) * (1 + bounce(now - c.jump)) * (sel && sel.commit === i ? 1.5 : 1); C.stops.put(i, c.pos.x, c.pos.y - d / 2, c.pos.z, d, d, d); C.stops.inf(i, 0, now - c.jump < 1 ? .8 : 0, on ? 0 : .6, 0); }); C.stops.sync();
    let c = 0; for (let i = pulses.length - 1; i >= 0; i--) { const p = pulses[i], u = (now - p.t0) / p.dur; if (u > 1.15) { pulses.splice(i, 1); continue; } if (u < 0) continue; for (let j = 0; j < 3 && c < C.PMAX; j++) { const v = u - j * .05; if (v < 0 || v > 1) continue; const x = v * (p.path.length - 1), a = Math.floor(x), A = p.path[a], B = p.path[Math.min(a + 1, p.path.length - 1)], f = x - a, s = p.size * C.SC * (1 - j * .25); C.sparks.put(c, A.x + (B.x - A.x) * f, A.y + (B.y - A.y) * f - s / 2, A.z + (B.z - A.z) * f, s, s, s); C.sparks.inf(c, 0, 1, 0, 0); c++; } } C.sparks.size(c); C.sparks.sync();
    R.render(C.scene, cam); drawLabels();
  }
  requestAnimationFrame(frame);
  document.fonts?.ready.then(() => C?.labels.forEach(l => l.w = 0));
  new ResizeObserver(size).observe(canvas.parentElement);

  const colors = () => { U.ink.value.set(S.ink); U.lit.value.set(S.lit); U.fade.value.set(S.sky).lerp(new THREE.Color('#ffffff'), .25); U.dots.value = S.halftone === false ? 0 : 1; };
  return {
    /** Shows new data. fresh = another repo, so the camera starts over. */
    load(data, { fresh } = {}) {
      const before = C && !fresh ? new Set(C.D.commits.map(c => c.h)) : null, keep = sel && C && !fresh ? plain(sel) : null, wasT = C && T < C.N && !fresh ? T : null;
      stop(); C?.dispose(); pulses = []; saying = null; say.hidden = true; sel = hk = hs = null; colors(); C = build(data); T = C.N; size();
      if (fresh || first) { first = false; goal.dist = cur.dist = home; goal.at.copy(C.MID); at.copy(C.MID); goal.yaw = cur.yaw = .6; goal.pitch = cur.pitch = .76; }
      setT(wasT && wasT < C.N ? wasT : C.N); idle = now + 3;
      if (keep) { const o = keep.commit ? { commit: C.idx.get(keep.commit) } : keep.file ? { file: C.files.get(keep.file) } : { dir: C.dirs.find(n => n.path === keep.dir) }; if (Object.values(o)[0] !== undefined) { sel = o; } }
      else if (before) { const news = C.D.commits.map((c, i) => i).filter(i => !before.has(C.D.commits[i].h)).slice(-5); news.forEach(i => fire(i)); if (news.length) speak(news[news.length - 1], 5); }
    },
    settings(s) { S = s; colors(); if (C) { const strip = f => ({ p: f.p, z: f.z, c: f.c, more: f.more, old: f.old, fresh: f.fresh }); const d = { ...C.D, files: C.D.files.map(strip) }; this.load(d); } },
    status(m) { status = m; }, focus, play, reset() { select(null); if (C) back(); },
    seek(t) { stop(); select(null); setT(t); speak(t - 1); fire(t - 1, true); },
    step(d) { if (!C?.N) return null; const i = Math.max(0, Math.min(C.N - 1, (sel?.commit ?? (d > 0 ? T - 1 : T)) + d)); select({ commit: i }); return C.D.commits[i].h; },
    inset(l, r) { if (inset.l === l && inset.r === r) return; inset = { l, r }; size(); },
  };
}
