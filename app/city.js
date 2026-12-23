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

  /* Each style has its own buildings, scenery, trains and people. tone: 0 own colour (with windows), 1 wood, 2 own colour, 3 skin, 4 dark, 5 light, 6 white, 7 own colour, glowing */
  const STYLES = {
    city: { look: 0, wood: '#8a5a3c', skin: ['#ffd9b8', '#7a4a2e'], rim: 0, tall: 1 },
    trees: { look: 1, wood: '#7b5233', skin: ['#3f9fe0', '#2f6fc4'], rim: 1.4, tall: 1.35 },
    neon: { look: 2, wood: '#3a2a5c', skin: ['#e8c0a8', '#6b4a78'], rim: 1.4, tall: 1.05 },
    office: { look: 3, wood: '#a9764b', skin: ['#ffd9b8', '#7a4a2e'], rim: 1.4, tall: 1.05 },
  };
  const style = () => STYLES[S.style] ? S.style : 'city', kindFor = k => STYLES[S[k]] ? S[k] : style(); // folk and cars follow the city unless they are set

  /* ---- comic shader: flat tones, halftone shadow, windows, ink outline ---- */
  const U = { dpr: { value: 1 }, line: { value: .3 }, ink: { value: new THREE.Color() }, lit: { value: new THREE.Color() }, fade: { value: new THREE.Color() }, dots: { value: 1 }, look: { value: 0 }, wood: { value: new THREE.Color() }, skinA: { value: new THREE.Color() }, skinB: { value: new THREE.Color() } };
  const vert = ink => `
attribute vec3 aCol; attribute vec3 aDim; attribute vec4 aInf; attribute float aTone; uniform float line; uniform vec3 uCol;
varying vec3 vC,vN,vP,vD; varying vec4 vI; varying float vT;
void main(){ vec3 p=position; vP=p;
#ifdef USE_INSTANCING
 vC=aCol; vD=aDim; vI=aInf; vT=aTone; vec3 dm=max(aDim,.001); vN=normalize(mat3(instanceMatrix)*(normal/(dm*dm))); vec4 w=instanceMatrix*vec4(p,1.);
 ${ink ? 'if(aDim.y>.05) w.xyz+=mat3(instanceMatrix)*((p-vec3(0.,.5,0.))*2.*line/dm);' : ''}
#else
 vC=uCol; vD=vec3(1.); vI=vec4(0.,0.,0.,-1.); vT=0.; vN=normal; vec4 w=vec4(p${ink ? '+normal*line' : ''},1.);
#endif
 gl_Position=projectionMatrix*viewMatrix*w; }`;
  const frag = `
uniform float dpr,dots,look; uniform vec3 lit,fade,wood,skinA,skinB; varying vec3 vC,vN,vP,vD; varying vec4 vI; varying float vT;
float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
void main(){ vec3 n=normalize(vN),c=vC; float d=dot(n,normalize(vec3(.55,.75,.36)));
 bool neon=look>1.5&&look<2.5, office=look>2.5, glow=vT>4.5&&vT<5.5||vT>6.5||neon&&vI.w<-.5;
 if(vT>.5&&vT<1.5)c=wood; else if(vT>2.5&&vT<3.5)c=mix(skinA,skinB,vI.x); else if(vT>3.5&&vT<4.5)c=vec3(.13,.11,.15); else if(vT>4.5&&vT<5.5)c=lit; else if(vT>5.5&&vT<6.5)c=vec3(.97);
 vec3 own=c; if(vI.w>.5&&vT<2.5&&(vT<.5||vT>1.5)){ if(neon)c=own*.2+vec3(.03,.02,.06); if(office)c=vP.y*vD.y<1.1||vT>1.5?own:mix(vec3(1.),own,.12); }
 if(neon&&vI.w>.5&&vI.w<1.5&&vT<.5&&min(abs(vP.x),abs(vP.z))>.5-.16/max(vD.x,.1)){ c=own; glow=true; }
 else if(vI.w>.5&&vT<.5&&abs(vN.y)<.3){ float u=vI.w>1.5?atan(vP.x,vP.z)*vD.x*.5:(abs(n.x)>.5?vP.z*vD.z:vP.x*vD.x); vec2 q=vec2(u/1.02+.5,(vP.y*vD.y-.7)/1.5),g=fract(q),id=floor(q);
  float in1=step(.2,g.x)*step(g.x,.8)*step(.22,g.y)*step(g.y,.78)*step(0.,q.y)*step(id.y+1.,(vD.y-1.)/1.5);
  float on=step(h(id+vI.x*91.+floor(n.x*3.)*7.),(neon?.5:look>.5&&!office?.4:.16)+vI.y), far=clamp(fwidth(q.y)*1.6-.35,0.,1.);
  if(office)in1=step(.24,g.y)*step(g.y,.74)*step(1.,q.y)*step(id.y+1.,(vD.y-1.)/1.5);
  vec3 dark=office?vec3(.5,.67,.8):neon?own*.1:vec3(.12,.1,.2), bright=neon?mix(own,lit,step(.6,h(id.yx+vI.x*37.))):office?vec3(.68,.82,.92):lit;
  c=mix(c,mix(dark,bright,on),in1*(1.-far*(neon?.35:.75))); }
 vec3 sh=c*(office?vec3(.8,.83,.88):vec3(.5,.42,.56)); vec2 s=mat2(.707,-.707,.707,.707)*gl_FragCoord.xy/(4.6*dpr);
 float r=length(fract(s)-.5), k=smoothstep(.45,-.55,d)*.78;
 float shade=mix(d<.12?1.:0.,1.-smoothstep(k-.07,k+.07,r),dots);
 if(!glow)c=d>.72?mix(c,vec3(1.),office?.08:.22):mix(c,sh,shade);
 c=mix(c,lit,vI.y*.45); c=mix(c,fade,vI.z*.8); gl_FragColor=vec4(c,1.); }`;
  const mat = (ink, col) => { const m = new THREE.ShaderMaterial({ uniforms: { ...U, uCol: { value: new THREE.Color(col || '#fff') } }, vertexShader: vert(ink), fragmentShader: ink ? 'uniform vec3 ink;void main(){gl_FragColor=vec4(ink,1.);}' : frag, side: ink ? THREE.BackSide : THREE.FrontSide, extensions: { derivatives: true } }); return m; };
  const fill = mat(false), hull = mat(true);
  const up = g => g.translate(0, .5, 0);
  /** Joins simple parts into one shape: [geometry, tone, x, y, z] */
  const join = parts => {
    const P = [], N = [], T = []; for (const [g, tone, x = 0, y = 0, z = 0] of parts) { const q = g.translate(x, y, z), f = q.index ? q.toNonIndexed() : q; P.push(...f.attributes.position.array); N.push(...f.attributes.normal.array); for (let i = f.attributes.position.count; i--;) T.push(tone); }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); o.setAttribute('aTone', new THREE.Float32BufferAttribute(T, 1)); return o;
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n), ball = (r, x = 1, y = 1, z = 1) => new THREE.SphereGeometry(r, 12, 8).scale(x, y, z);
  const legs = (x, h, w = .1) => [[box(w, h, w + .02), 4, -x, h / 2], [box(w, h, w + .02), 4, x, h / 2]];
  const SHAPES = {
    city: {
      box: () => up(box(1, 1, 1)), cyl: () => up(cyl(.5, .5, 1, 20)),
      house: () => { const s = new THREE.Shape(); s.moveTo(-.5, 0); s.lineTo(.5, 0); s.lineTo(.5, .55); s.lineTo(0, 1); s.lineTo(-.5, .55); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -.5); },
      rock: () => up(cyl(.46, .12, 1, 40)),
      npc: () => join([...legs(.09, .16), [cyl(.15, .22, .4), 0, 0, .34], [ball(.21), 3, 0, .72], [ball(.215, 1, .72, 1), 4, 0, .81, -.05]]),
      train: () => join([[box(1, .75, 1), 0, 0, .5], [box(1.04, .16, .9), 6, 0, .62], [box(.8, .16, .8), 4, 0, .08]]),
    },
    trees: { // huts with thatched roofs on platforms in giant trees
      box: () => join([[cyl(.36, .4, .46), 0, 0, .23], [cyl(.24, .5, .13), 1, 0, .5], [cyl(.27, .27, .2), 0, 0, .63], [cyl(.02, .44, .28), 1, 0, .86]]),
      cyl: () => join([[cyl(.12, .18, .55), 6, 0, .27], [new THREE.SphereGeometry(.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1, 1), 2, 0, .5], [cyl(.49, .3, .08, 16), 5, 0, .47]]),
      house: () => join([[cyl(.05, .5, .92, 7), 2, 0, .46], [cyl(.03, .03, .2, 5), 1, 0, .9]]),
      rock: () => join([[cyl(.46, .24, .16, 20), 1, 0, .92], [cyl(.24, .17, .5, 14), 1, 0, .6], [cyl(.17, .34, .36, 14), 1, 0, .18]]),
      npc: () => join([[cyl(.035, .045, .42, 6), 3, -.06, .21], [cyl(.035, .045, .42, 6), 3, .06, .21], [cyl(.12, .14, .1), 0, 0, .43], [cyl(.12, .08, .28), 3, 0, .6], [cyl(.125, .115, .08), 0, 0, .67], [ball(.13, .9, 1.1, .95), 3, 0, .87], [cyl(0, .05, .2, 5).rotateZ(1.1), 3, -.17, .94], [cyl(0, .05, .2, 5).rotateZ(-1.1), 3, .17, .94], [ball(.03), 5, -.055, .89, .115], [ball(.03), 5, .055, .89, .115], [cyl(.05, .02, .42, 6).rotateX(.25), 4, 0, .72, -.15], [cyl(.022, .03, .42, 5).rotateX(-.9), 3, 0, .35, -.2]]),
      train: () => join([[ball(.5, 1, .7, 1.15), 2, 0, .42], [cyl(.4, .4, .1), 1, 0, .72], [cyl(0, .12, .5, 6).rotateX(1.2), 2, 0, .6, .68]]),
      a: () => join([[cyl(.05, .11, .7, 8), 1, 0, .35], [ball(.36, 1, .5, 1), 2, 0, .74], [ball(.26, 1, .5, 1), 2, .24, .62, .08], [ball(.24, 1, .5, 1), 2, -.22, .66, -.1], [ball(.22, 1, .55, 1), 2, 0, .89]]),
      b: () => join([[ball(.5), 2, 0, .5]]),
    },
    neon: { // dark towers with glowing edges
      box: () => join([[box(1, .72, 1), 0, 0, .36], [box(.66, .16, .66), 0, 0, .8], [box(.07, .14, .07), 5, .1, .93, .1]]),
      cyl: () => join([[cyl(.5, .5, .9, 16), 0, 0, .45], [cyl(.53, .53, .07, 16), 7, 0, .3], [cyl(.53, .53, .07, 16), 7, 0, .7], [cyl(.3, .3, .1, 12), 5, 0, .95]]),
      house: () => join([[cyl(.32, .7, .86, 4).rotateY(Math.PI / 4), 2, 0, .43], [cyl(.34, .36, .08, 4).rotateY(Math.PI / 4), 7, 0, .9]]),
      rock: () => join([[cyl(.47, .3, .5, 8), 2, 0, .75], [cyl(.3, .06, .5, 8), 2, 0, .25]]),
      npc: () => join([...legs(.09, .28, .12), [box(.36, .36, .24), 0, 0, .46], [box(.38, .05, .26), 5, 0, .42], [box(.28, .26, .26), 3, 0, .78], [box(.3, .09, .06), 5, 0, .8, .13], [box(.06, .16, .3), 7, 0, .97, -.02], [box(.1, .1, .1), 4, .23, .5]]),
      train: () => join([[box(1, .5, 1), 4, 0, .45], [box(1.06, .1, 1.02), 7, 0, .3], [box(1.06, .06, 1.02), 5, 0, .62], [box(.7, .1, .8), 7, 0, .08]]),
      a: () => join([[box(.1, 1, .1), 4, 0, .5], [box(.24, .62, 1), 7, 0, .66], [box(.3, .1, .7), 5, 0, .8], [box(.3, .1, .5), 4, 0, .6]]),
      b: () => new THREE.TorusGeometry(.5, .008, 6, 48).rotateX(Math.PI / 2).translate(0, .5, 0),
    },
    office: { // white blocks with glass bands
      box: () => join([[box(1, .94, 1), 0, 0, .47], [box(1.06, .035, 1.06), 6, 0, .955], [box(.3, .03, .3), 4, .15, .985, .15]]),
      cyl: () => join([[cyl(.5, .5, .94, 24), 0, 0, .47], [cyl(.54, .54, .06, 24), 6, 0, .97]]),
      house: () => join([[box(.9, .78, .9), 0, 0, .39], [box(1.12, .12, 1.12), 6, 0, .84], [box(.5, .08, .5), 2, 0, .95]]),
      rock: () => join([[cyl(.48, .48, .12, 40), 6, 0, .94], [cyl(.1, .1, .8, 16), 6, 0, .5], [cyl(.2, .22, .08, 24), 2, 0, .06]]),
      npc: () => join([...legs(.08, .34, .11), [cyl(.13, .16, .34), 6, 0, .5], [box(.06, .24, .04), 0, 0, .52, .15], [ball(.17), 3, 0, .82], [ball(.175, 1, .7, 1), 4, 0, .9, -.04], [box(.08, .17, .24), 1, .24, .28]]),
      train: () => join([[box(1, .62, 1), 6, 0, .48], [box(1.03, .2, .86), 4, 0, .58], [box(1.03, .07, 1.01), 0, 0, .28], [box(.6, .16, .8), 4, 0, .08]]),
      a: () => join([[cyl(.34, .24, .4), 6, 0, .2], [ball(.42, 1, .85, 1), 2, 0, .64]]),
      b: () => join([[box(1, .12, .4), 1, 0, .6], [box(.1, .55, .36), 4, -.36, .28], [box(.1, .55, .36), 4, .36, .28]]),
    },
  };
  const NAMES = {
    city: ['Pip', 'Momo', 'Gus', 'Lola', 'Otto', 'Bea', 'Finn', 'Nori', 'Zuzu', 'Hank', 'Mabel', 'Rio'], trees: ['Neyra', 'Tawo', 'Silu', 'Oren', 'Kaya', 'Miru', 'Ekko', 'Luma', 'Tani', 'Sova', 'Aru', 'Yuma'],
    neon: ['Glitch', 'Vex', 'Nova', 'Chrome', 'Zero', 'Pixel', 'Ghost', 'Razor', 'Echo', 'Hex', 'Synth', 'Volt'], office: ['Sam from Sales', 'Kim from IT', 'Alex, intern', 'Jo from HR', 'Max, 3 meetings late', 'Robin from Legal', 'Lee, on a call', 'Toni from Design', 'Pat, needs coffee', 'Chris from Finance'],
  };
  const kindOf = p => { const e = p.split('.').pop().toLowerCase(); return /^(png|jpe?g|gif|svg|webp|ico|icns|mp[34]|wav|mov|ttf|otf|woff2?|psd|ai|blend|glb)$/.test(e) ? 'cyl' : /^(md|mdx|txt|rst|adoc|pdf|docx?)$/.test(e) || /license/i.test(p) ? 'house' : 'box'; };

  function build(D) {
    const scene = new THREE.Scene(), geos = [], own = [], els = [], N = D.commits.length;
    let seed = 7; const rnd = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
    const PAL = S.folders?.length ? S.folders : FOLDER_COLORS, ST = style(), shapes = SHAPES[ST], RIM = STYLES[ST].rim;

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
    root.color = (ST === 'trees' || ST === 'neon' ? S.main : S.panel) || '#ffffff'; for (const n of dirs) n.color = n.color || n.parent.color;

    /* buildings, tallest in the middle */
    const wide = Math.min(2.5, Math.max(1, +S.platform || 1)), big = 1 + (wide - 1) * .7, CELL = 5.2 * big, tall = (+S.height || 1) * big; // what stands on a platform grows with it
    for (const n of dirs) {
      const spots = [], m = Math.ceil(Math.sqrt(n.files.length)) + 2; for (let x = -m; x <= m; x++) for (let z = -m; z <= m; z++) spots.push([x * CELL, z * CELL]);
      spots.sort((a, b) => Math.hypot(...a) - Math.hypot(...b)); n.r = 2.6; n.pos = V(0, 0, 0);
      for (const f of n.files) { f.kind = kindOf(f.p); const raw = S.heightBy === 'changes' ? 2.5 + 4.6 * Math.log2(1 + f.c.length) : 2.5 + 2.5 * Math.log2(1 + f.z / 500); f.h = Math.min(f.kind === 'box' || S.heightBy === 'changes' ? raw : raw * .55, 34) * tall; }
      n.files.sort((a, b) => b.h - a.h).forEach((f, i) => { f.w = (f.kind === 'house' ? 3.7 : 3.1 + rnd() * .7) * (ST === 'trees' ? 1.25 : 1) * big; f.x = spots[i][0]; f.y = spots[i][1]; });
      if (n.files.length) n.r = n.files.reduce((s, f) => Math.max(s, Math.hypot(f.x, f.y)), 0) + 3.6 * big; n.core = n.r; if (n.files.length) n.r = n.r * (1 + (wide - 1) * .4) + (wide - 1) * 4; // people walk between core and r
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
      const cap = Math.max(n, 1), m = new THREE.InstancedMesh(geo, fill, cap), o = new THREE.InstancedMesh(geo, hull, cap), M = new THREE.Matrix4(), SCALE = V(1, 1, 1); geos.push(geo);
      for (const [k, s] of [['aCol', 3], ['aDim', 3], ['aInf', 4]]) geo.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(cap * s), s));
      o.instanceMatrix = m.instanceMatrix; m.frustumCulled = o.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(o, m);
      const a = geo.attributes, col = new THREE.Color();
      m.size = c => { m.count = o.count = c; }; m.size(n);
      m.put = (i, x, y, z, w, h, d) => { M.makeScale(w, h, d); M.setPosition(x, y, z); m.setMatrixAt(i, M); a.aDim.setXYZ(i, w, h, d); };
      m.pose = (i, p, q, w, h, d) => { M.compose(p, q, SCALE.set(w, h, d)); m.setMatrixAt(i, M); a.aDim.setXYZ(i, w, h, d); };
      m.tint = (i, c) => { col.set(c); a.aCol.setXYZ(i, col.r, col.g, col.b); }; m.inf = (i, p, q, r, s) => a.aInf.setXYZW(i, p, q, r, s);
      m.sync = () => { m.instanceMatrix.needsUpdate = a.aCol.needsUpdate = a.aDim.needsUpdate = a.aInf.needsUpdate = true; }; return m;
    };
    const meshes = {};
    for (const k of ['box', 'cyl', 'house']) { const l = D.files.filter(f => f.kind === k), m = meshes[k] = inst(shapes[k](), l.length); m.items = l; l.forEach((f, i) => { f.seed = rnd(); f.g = 1; f.heat = 0; f.dim = 0; f.jump = -9; m.tint(i, new THREE.Color(f.dir.color).lerp(new THREE.Color(rnd() < .5 ? '#fff' : S.ink), rnd() * .2)); }); }
    const plats = dirs.filter(n => n.files.length), knots = dirs.filter(n => !n.files.length);
    const pads = inst(up(new THREE.CylinderGeometry(.5, .5, 1, 40)), plats.length), rock = inst(shapes.rock(), plats.length), balls = inst(up(new THREE.SphereGeometry(.5, 20, 14)), knots.length);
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

    /* scenery around the districts */
    const any = l => l[Math.floor(rnd() * l.length)], deco = [], put = (k, items) => { if (!items.length) return; const m = inst(shapes[k](), items.length); m.items = items; items.forEach((o, i) => { m.tint(i, o.c); m.inf(i, 0, 0, 0, 0); }); deco.push(m); };
    if (shapes.a) {
      const A = [], B = [], GREEN = [[0, '#000'], [.2, '#000'], [.14, '#fff'], [.28, '#000']].map(([k, x]) => new THREE.Color(S.plants || '#3fae62').lerp(new THREE.Color(x), k));
      for (const n of plats) {
        const around = (l, k, off, f) => { const a0 = rnd() * 6; for (let i = 0; i < k; i++) { const a = a0 + (i + rnd() * .5) / k * Math.PI * 2, d = n.r + off + rnd() * .6; l.push({ n, x: Math.cos(a) * d, z: Math.sin(a) * d, ...f() }); } };
        if (ST === 'trees') { around(A, Math.min(5, 2 + Math.floor(n.r / 6)), 4, () => { const h = 17 + rnd() * 7; return { y: -12, w: h * .46, h, c: any(GREEN) }; }); around(B, Math.min(22, Math.round(n.r * 1.5) + 3), .6, () => { const h = 3.6 + rnd() * 2.4; return { y: -h - .9, w: h * 1.35, h, c: any(GREEN) }; }); }
        else if (ST === 'neon') { around(A, Math.min(5, 1 + Math.floor(n.r / 5)), 1.6, () => ({ y: -1.5, w: 3, h: 7 + rnd() * 5, c: any(PAL) })); B.push({ n, x: 0, z: 0, y: -4.4, w: 2 * n.r + 4.5, h: 2 * n.r + 4.5, flat: true, c: n.color }); }
        else { around(A, Math.min(9, 3 + Math.floor(n.r / 3)), .5, () => ({ y: 0, w: 1.7, h: 2.2, c: any(GREEN) })); around(B, 2, .4, () => ({ y: 0, w: 2, h: 1.1, c: '#ffffff' })); }
      }
      put('a', A); put('b', B);
    }

    /* people and the trains that take them along the connections */
    const K = Math.min(1.6, Math.sqrt(SC)) * Math.sqrt(big), how = S.npcs === 'off' ? 0 : Math.max(0, Math.min(120, Math.round(S.npcCount ?? 30))), trains = [], folk = [];
    const turn = (d, q) => q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(d.z, 0, -d.x).normalize(), V(0, 1, 0), V(d.x, 0, d.z).normalize()));
    const line = (curve, from, to, lift, color, n) => {
      let a = 0, b = 1; const P = [], far = (p, q) => !q || Math.hypot(p.x - q.pos.x, p.z - q.pos.z) > q.r + RIM + 1.5 * K; for (let i = 0; i <= 60; i++) P.push(curve.getPointAt(i / 60));
      while (a < 1 && !far(P[Math.round(a * 60)], from)) a += 1 / 60; while (b > 0 && !far(P[Math.round(b * 60)], to)) b -= 1 / 60; const len = curve.getLength() * (b - a); if (b - a < .12 || len < 9 * K) return;
      trains.push({ curve, from, to, a, b, lift, color, n, half: 2.6 * K / curve.getLength(), dur: Math.max(2, len / (17 * K)), off: rnd() * 40, seats: [null, null, null, null], cars: [0, 1].map(() => ({ pos: V(0, 0, 0), q: new THREE.Quaternion() })) });
    };
    if (S.trains !== false) {
      for (const n of dirs) if (n.parent) line(n.curve, n.parent, n, Math.min(.6 + Math.sqrt(n.all) * .09, 1.8) * Math.sqrt(SC), n.color, n);
      const lift = Math.min(5.8 * SC, Math.max(RING * step * .72, 1.5 * SC)) / 2; strands.slice(0, 6).forEach((s, k) => line(s.curve, null, k ? null : root, lift, s.color));
    }
    for (const n of dirs) n.stops = trains.filter(t => t.n && (t.from === n || t.to === n));
    const cast = S.npcs === 'vars' && crew.length ? crew : null, homes = plats.length ? plats : [root], seats = trains.filter(t => !t.n).flatMap(t => [[t, 0], [t, 3]]);
    for (let i = 0; i < how; i++) {
      const who = cast && cast[i % cast.length], f = who && D.files.find(f => f.p === who.path); if (cast && i >= cast.length) break;
      const p = { name: who ? who.name : any(NAMES[kindFor('folk')]), file: f, seed: rnd(), lane: rnd(), n: f ? f.dir : homes[Math.floor(rnd() * homes.length)], a: rnd() * 6.28, to: 0, mode: 'idle', until: rnd() * 6, jump: -9, pos: V(0, 0, 0), q: new THREE.Quaternion(), show: 0 };
      p.speed = 3 + p.seed * 2.5; if (!f && seats.length && i % 4 === 3) { const [t, j] = seats.shift(); p.mode = 'ride'; p.train = t; p.seat = j; p.t0 = -9; p.fixed = true; t.seats[j] = p; } folk.push(p);
    }
    const npcs = inst(SHAPES[kindFor('folk')].npc(), folk.length), cars = inst(SHAPES[kindFor('cars')].train(), trains.length * 2); folk.forEach((p, i) => npcs.tint(i, p.file ? p.file.dir.color : PAL[Math.floor(rnd() * PAL.length)])); trains.forEach((t, i) => { cars.tint(i * 2, t.color); cars.tint(i * 2 + 1, t.color); });

    /* labels */
    const mk = (txt, cls, col) => { const e = document.createElement('div'); e.className = 'tag ' + cls; e.textContent = txt; if (col) { e.style.background = col; e.style.color = onColor(col); } tags.append(e); els.push(e); return e; };
    const front = n => { const a = Math.atan2(cam.position.x - n.pos.x, cam.position.z - n.pos.z); return V(n.pos.x + Math.sin(a) * n.r, n.pos.y - 2, n.pos.z + Math.cos(a) * n.r); }, labels = [];
    for (const n of dirs.slice().sort((a, b) => (a.depth > 1) - (b.depth > 1) || b.all - a.all)) labels.push({ e: mk(n.name, n.depth > 1 ? 'sub' : '', n.depth === 1 ? n.color : ''), n, p: () => front(n) });
    for (const s of strands.filter(s => s.name).slice(0, 12).reverse()) labels.unshift({ e: mk(s.name, 'br', s.color), p: () => s.raw[Math.floor((s.raw.length - 1) * (s === strands[0] ? 1 : .5))].clone().add(V(0, 9, 0)), last: s.list[0] });
    for (const b of same.slice(0, 6)) labels.push({ e: mk(b.name, 'br', '#ffffff'), p: () => D.commits[idx.get(b.tip)].pos.clone().add(V(0, 9, 0)), last: idx.get(b.tip) });

    if (cast) for (const p of folk.slice(0, 14)) labels.push({ e: mk(p.name, 'sub npc'), p: () => p.pos.clone().add(V(0, 4 * K, 0)), last: -1, who: p });

    return { deco, folk, trains, npcs, cars, K, RIM, turn, D, N, scene, dirs, root, MID, RING, OUT, SC, step, strands, taken, idx, route, meshes, plats, knots, pads, rock, balls, stops, sparks, pins, PMAX, labels, files: new Map(D.files.map(f => [f.p, f])),
      dispose() { geos.forEach(g => g.dispose()); own.forEach(m => m.dispose()); els.forEach(e => e.remove()); } };
  }

  /* ---- people and trains ---- */
  let crew = [], DWELL = 2.6;
  const spot = (p, a = p.a, o = p.pos) => { const n = p.n, r = n.files.length ? n.r + C.RIM - .9 - p.lane * Math.max(0, n.r - n.core) * .8 : 0; return o.set(n.pos.x + Math.cos(a) * r, n.pos.y + (n.files.length ? 0 : 2.6), n.pos.z + Math.sin(a) * r); };
  const door = (n, t) => { const p = t.curve.getPointAt(t.from === n ? t.a : t.b); return Math.atan2(p.z - n.pos.z, p.x - n.pos.x); };
  /** Trains go back and forth and wait at both ends. */
  function runTrain(t) {
    const s = calm ? 0 : (now + t.off) % (2 * (t.dur + DWELL)), out = s < DWELL + t.dur, x = out ? Math.max(0, s - DWELL) / t.dur : 1 - Math.max(0, s - 2 * DWELL - t.dur) / t.dur;
    t.at = s < DWELL ? 'from' : s >= DWELL + t.dur && s < 2 * DWELL + t.dur ? 'to' : null; t.on = !t.n || t.n.g > .99; const u = t.a + (t.b - t.a) * x * x * (3 - 2 * x);
    t.cars.forEach((c, i) => { const v = Math.max(0, Math.min(1, u + (i ? 1 : -1) * t.half * .54)); t.curve.getPointAt(v, c.pos); const d = t.curve.getTangentAt(v); c.pos.y += t.lift; C.turn(d, c.q); });
  }
  const seatAt = (t, j, o) => { const c = t.cars[j >> 1]; return o.set(0, 1.1 * C.K, (j % 2 ? 1.05 : -1.05) * C.K).applyQuaternion(c.q).add(c.pos); };
  const A1 = new THREE.Vector3(), Q1 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
  function runPerson(p, dt) {
    const face = a => p.q.slerp(Q1.setFromAxisAngle(UP, a), calm ? 1 : Math.min(1, dt * 9)), n = p.n; p.bob = 0; p.show = p.mode === 'ride' ? +p.train.on : n.g > .98 ? 1 : 0;
    if (p.mode === 'ride') {
      const t = p.train, u = Math.min(1, (now - p.t0) / .55); seatAt(t, p.seat, A1); if (u < 1) { p.pos.lerpVectors(p.was, A1, u); p.pos.y += Math.sin(u * Math.PI) * 3; } else p.pos.copy(A1); p.q.copy(t.cars[p.seat >> 1].q);
      if (!p.fixed && t.at === p.goal && u === 1) { t.seats[p.seat] = null; p.n = t[p.goal]; p.a = p.to = door(p.n, t); p.was = p.pos.clone(); p.mode = 'land'; p.t0 = now; } return;
    }
    if (!p.show || calm) { spot(p); face(Math.PI / 2 - p.a); return; }
    if (p.mode === 'land') { const u = Math.min(1, (now - p.t0) / .55); spot(p, p.a, A1); p.pos.lerpVectors(p.was, A1, u); p.pos.y += Math.sin(u * Math.PI) * 3; if (u === 1) { p.mode = 'idle'; p.until = now + .3; } return; }
    if (p.mode === 'idle' && now > p.until) { p.goTo = n.stops.length && Math.random() < .6 ? n.stops[Math.floor(Math.random() * n.stops.length)] : null; p.to = p.goTo ? door(n, p.goTo) : p.a + (Math.random() - .5) * 4; p.mode = 'walk'; }
    if (p.mode === 'walk') {
      const d = Math.atan2(Math.sin(p.to - p.a), Math.cos(p.to - p.a)), s = p.speed * dt / Math.max(2, n.r); if (Math.abs(d) <= s || !n.files.length) { p.a = p.to; p.mode = p.goTo ? 'wait' : 'idle'; p.until = now + 1 + Math.random() * 4; } else p.a += Math.sign(d) * s;
      p.bob = 1; face(-p.a + (d > 0 ? 0 : Math.PI));
    }
    if (p.mode === 'wait') { const t = p.goTo, j = t.seats.indexOf(null); face(Math.PI / 2 - p.a); if (t.on && j >= 0 && t.at && t[t.at] === n) { t.seats[j] = p; p.train = t; p.seat = j; p.goal = t.at === 'from' ? 'to' : 'from'; p.was = p.pos.clone(); p.t0 = now; p.mode = 'ride'; return; } }
    spot(p); p.pos.y += p.bob * Math.abs(Math.sin(now * 9 + p.seed * 9)) * .45;
  }
  function life(dt) {
    const f = hs ? .6 : 0, k = C.K, L = 2.6 * k;
    C.trains.forEach((t, i) => { runTrain(t); t.cars.forEach((c, j) => { const s = t.on ? 1 : 0; C.cars.pose(i * 2 + j, c.pos, c.q, 2.5 * k * s, 2.4 * k * Math.max(s, .001), L * s * .97); C.cars.inf(i * 2 + j, 0, 0, f, 0); }); }); C.cars.sync();
    const z = 3.3 * k * STYLES[kindFor('folk')].tall * (+S.npcSize || 1); C.folk.forEach((p, i) => { runPerson(p, dt); const hop = now - p.jump < .6 ? Math.sin((now - p.jump) / .6 * Math.PI) * 2.5 : 0, s = z * p.show; p.pos.y += hop; C.npcs.pose(i, p.pos, p.q, s, Math.max(s, .001), s); C.npcs.inf(i, p.seed, 0, f, 0); }); C.npcs.sync();
    for (const m of C.deco) { m.items.forEach((o, i) => { const g = o.n.g < .02 ? 0 : o.n.g; m.put(i, o.n.pos.x + o.x * g, o.n.pos.y + (o.flat ? o.y - o.h * g / 2 : o.y), o.n.pos.z + o.z * g, o.w * g, Math.max(.001, o.h * g), o.w * g); m.inf(i, 0, 0, f, 0); }); m.sync(); }
  }

  /* ---- signals and time ---- */
  let pulses = [], T = 0, playing = false, nextAt = 0, idle = 3, saying = null, hush = 0, hs = null, hk = null;
  const has = (f, i) => f.c.includes(i);
  /** quick: true for a short signal, or the seconds one step of the replay takes. */
  function fire(i, quick) {
    const c = C.D.commits[i]; if (!c || !C.taken.has(c.h)) return; const film = typeof quick === 'number' ? quick : 0, dur = film ? Math.min(1.3, film * .5) : quick ? .55 : .85, hit = now + dur, done = new Set(); c.jump = now;
    pulses.push({ path: C.route(i), t0: now, dur, size: 4.2 });
    for (const f of C.D.files) { if (!has(f, i)) continue; const chain = []; for (let n = f.dir; n.parent; n = n.parent) chain.unshift(n); let t = hit; for (const n of chain) { const d = film ? Math.min(.4, film * .16) : quick ? .16 : .26; if (!done.has(n)) { done.add(n); if (pulses.length < C.PMAX - 1) pulses.push({ path: n.wire, t0: t, dur: d, size: 2.6 }); } t += d; } f.jump = t + Math.random() * (film * .45 || .15); f.lit = 1; }
  }
  const speak = (i, secs) => { saying = i; hush = secs ? now + secs : 0; say.hidden = i === null; if (i !== null) { const c = C.D.commits[i]; say.children[0].textContent = c.s; say.children[1].textContent = `${plural(c.n, 'file')}, ${day(c.d)}`; } };
  const setT = (v, keep) => { T = v; if (!keep) for (const f of C.D.files) f.wait = 0; onTime({ t: T, n: C.N, date: C.D.commits[T - 1]?.d, text: C.D.commits[T - 1]?.s, playing, files: C.D.files.reduce((s, f) => s + (f.birth < T), 0), done: !!ending }); };
  /* The replay: slow enough to follow, but a long history still ends within a few minutes. */
  let ending = 0, began = 0; const beat = () => Math.max(.7, Math.min(2.8, 170 / C.N)) / (+S.pace || 1);
  const stop = () => { if (playing) { playing = false; ending = 0; speak(null); setT(T, true); } };
  function playFire(i) {
    fire(i, beat()); const hit = C.D.files.filter(f => has(f, i)); for (const f of C.D.files) if (f.birth === i) f.wait = f.jump;
    if (calm || lastTouch > began) return; // the camera leans towards the work, until someone takes over
    goal.at.copy(C.MID); goal.dist = home * .82; if (hit.length) { const m = V(0, 0, 0); for (const f of hit) m.add(f.dir.pos); goal.at.lerp(m.divideScalar(hit.length), .6); goal.dist = home * .6; }
  }
  /** The last scene: the whole city, a wave through all buildings and fireworks. */
  function finale() {
    ending = now + 6; speak(null); setT(T, true); if (lastTouch <= began) back(); if (calm) return;
    for (const f of C.D.files) f.jump = now + 1 + Math.hypot(f.dir.pos.x + f.x, f.dir.pos.z + f.y) / C.RING * 1.4; for (const p of C.folk) p.jump = now + 1 + Math.random() * 3.5;
    const at = C.plats.length ? C.plats : [C.root]; for (let i = 0; i < 70; i++) { const n = at[i % at.length], a = Math.random() * 6.3, h = (22 + Math.random() * 26) * C.SC, w = (6 + Math.random() * 16) * C.SC, path = []; for (let j = 0; j <= 14; j++) { const u = j / 14; path.push(V(n.pos.x + Math.cos(a) * w * u, n.pos.y + 6 + h * 4 * u * (1 - u * .8), n.pos.z + Math.sin(a) * w * u)); } pulses.push({ path, t0: now + 1 + Math.floor(i / 10) * .55 + Math.random() * .2, dur: 1.5, size: 3 }); }
  }
  function play() { if (!C || !C.N) return; if (playing) return stop(); select(null); playing = true; ending = 0; began = lastTouch = now; if (T >= C.N) { setT(1); for (const f of C.D.files) if (f.birth >= 0) f.g = 0; for (const n of C.dirs) if (n !== C.root && n.birth >= 0) n.g = 0; playFire(0); } else setT(T, true); nextAt = now + beat(); }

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
  const lift = e => { if (!ptr.has(e.pointerId)) return; const one = ptr.size === 1; ptr.delete(e.pointerId); gap = 0; if (!ptr.size) canvas.classList.remove('drag'); if (e.type === 'pointerup' && one && moved < 7) { const h = pick(...local(e)); if (h?.npc) { h.npc.jump = now; hov = -1; hover(...local(e)); if (h.npc.file) onSelect({ file: h.npc.file.p }); return; } select(h, true); onSelect(h && plain(h)); } };
  canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('wheel', e => { e.preventDefault(); lastTouch = now; zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * .0014)); }, { passive: false });

  const ray = new THREE.Raycaster(), tip = document.createElement('div'); tip.className = 'tag tip'; tip.hidden = true; tags.append(tip); let hov = 0;
  function pick(x, y) {
    if (!C) return null; ray.setFromCamera({ x: x / W * 2 - 1, y: 1 - y / H * 2 }, cam); const h = ray.intersectObjects([...Object.values(C.meshes), C.pads, C.balls, C.stops, C.npcs].filter(m => m.count))[0]; if (!h) return null; const i = h.instanceId; if (h.object === C.npcs) return { npc: C.folk[i] };
    if (h.object === C.stops) return i < T ? { commit: i } : null; if (h.object === C.pads) return { dir: C.plats[i] }; if (h.object === C.balls) return { dir: C.knots[i] }; return { file: h.object.items[i] };
  }
  const plain = o => o.file ? { file: o.file.p, more: o.file.more } : o.dir ? { dir: o.dir.path } : { commit: C.D.commits[o.commit].h };
  const WORD = { A: 'new', '?': 'new', M: 'changed', D: 'deleted', R: 'renamed', C: 'copied', T: 'changed', U: 'conflict' };
  function hover(x, y) { if (now - hov < .04) return; hov = now; const h = pick(x, y); canvas.classList.toggle('hit', !!h); tip.hidden = !h; if (!h) return; const f = h.file, st = f && status.get(f.p); tip.textContent = h.npc ? h.npc.name + (h.npc.file ? ', from ' + h.npc.file.name : '') : f ? `${f.name}, ${kb(f.z)}, ${plural(f.c.length, 'commit')}${st ? ', ' + WORD[st] : ''}` : h.dir ? `${h.dir.path || C.D.name}, ${plural(h.dir.all, 'file')}` : C.D.commits[h.commit].s; tip.style.transform = `translate(${Math.max(4, Math.min(x + 14, W - tip.offsetWidth - 8))}px,${Math.max(4, y - 34)}px)`; }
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
    const L = inset.l, E = W - inset.r, used = [[0, H - 92, W, H], [0, 0, W, 72]]; // the bottom bar and the theme bar
    if (saying !== null) { const [x, y] = proj(C.D.commits[saying].pos.clone().add(V(0, 5, 0))), w = say.offsetWidth, h = say.offsetHeight, X = Math.max(L + 8, Math.min(E - w - 8, x - 28)), Y = Math.max(10, Math.min(H - h - 110, y - h - 16)); say.style.transform = `translate(${X}px,${Y}px)`; used.push([X, Y, X + w, Y + h]); }
    for (const l of C.labels) {
      let b, ok = false; if (S.labels !== false) { const [x, y, z] = proj(l.p()); l.w = l.w || l.e.offsetWidth;
        if (z < 1 && (l.n ? l.n.g > .6 : l.who ? l.who.show : l.last < T)) for (const o of [l.side || 0, 0, .45, -.45]) { const c = x + o * l.w; b = l.n ? [c - l.w / 2, y + 3, c + l.w / 2, y + 27] : [c - l.w / 2, y - 26, c + l.w / 2, y]; ok = b[0] > L + 2 && b[2] < E - 2 && b[1] > 2 && !used.some(u => b[0] < u[2] + 3 && b[2] > u[0] - 3 && b[1] < u[3] + 2 && b[3] > u[1] - 2); if (ok) { l.side = o; break; } } }
      l.e.style.visibility = ok ? 'visible' : 'hidden'; if (ok) { used.push(b); l.e.style.transform = `translate(${b[0]}px,${b[1]}px)`; }
    }
  }
  const lit = () => { if (!sel) return null; const s = new Set(); for (const f of C.D.files) if (sel.file ? f === sel.file : sel.dir ? (() => { for (let n = f.dir; n; n = n.parent) if (n === sel.dir) return true; })() : has(f, sel.commit)) s.add(f); return s; };
  const bounce = t => t < 0 || t > .9 || calm ? 0 : Math.sin(t * 15) * Math.exp(-t * 5) * .45;
  let prev = performance.now();
  function frame(ms) {
    requestAnimationFrame(frame); const dt = Math.min(.05, Math.max(0, (ms - prev) / 1000)); prev = ms; now += dt; if (!C || !W) return;
    if (playing && now >= (ending || nextAt)) { if (ending) stop(); else if (T >= C.N) finale(); else { setT(T + 1, true); playFire(T - 1); nextAt = now + beat() + (T >= C.N ? .8 : 0); } }
    if (hush && now > hush) speak(null);
    if (!calm && S.signals !== false && !playing && !sel && T && now > idle) { idle = now + 5 + Math.random() * 3; fire(Math.max(0, T - 1 - Math.floor(Math.random() * Math.min(12, T)))); }
    if (!calm && S.spin !== false && (playing && lastTouch <= began || now - lastTouch > 4) && !sel) goal.yaw += dt * (playing ? .07 : .045);
    const k = calm ? 1 : 1 - Math.exp(-dt * (playing && lastTouch <= began ? 1.3 : 7)); cur.yaw += (goal.yaw - cur.yaw) * k; cur.pitch += (goal.pitch - cur.pitch) * k; cur.dist += (goal.dist - cur.dist) * k; at.lerp(goal.at, k);
    const cp = Math.cos(cur.pitch); cam.position.set(at.x + Math.sin(cur.yaw) * cp * cur.dist, at.y + Math.sin(cur.pitch) * cur.dist, at.z + Math.cos(cur.yaw) * cp * cur.dist); cam.lookAt(at); cam.updateMatrixWorld();
    U.line.value = Math.min(.9, Math.max(.1, cur.dist * .00052)) * (S.outline ?? 1);
    if (sel !== hk) { hk = sel; hs = lit(); }
    const grow = (g, on) => calm ? +on : g + ((on ? 1 : 0) - g) * (1 - Math.exp(-dt * (on ? playing ? 4 : 9 : 14)));
    for (const n of C.dirs) { n.g = grow(n.g, n === C.root || n.birth < T && (!playing || n.g > .5 || n.files.concat(n.kids.flatMap(q => q.files)).some(f => f.birth < T && now > (f.wait || 0) - .3))); if (n.grow) n.grow(n.g > .99 ? 1 : n.g); }
    let pc = 0; const look = STYLES[style()].look; life(dt);
    for (const key in C.meshes) {
      const m = C.meshes[key]; m.items.forEach((f, i) => {
        f.g = grow(f.g, f.birth < T && now >= (f.wait || 0)); if (f.lit && now > f.jump) { f.heat = 1; f.lit = 0; }
        f.heat *= Math.exp(-dt * (sel ? .35 : 1.1)); f.dim += ((hs && !hs.has(f) ? 1 : 0) - f.dim) * (1 - Math.exp(-dt * 8)); const b = bounce(now - f.jump), g = Math.min(f.g, f.dir.g), s = g < .02 ? 0 : 1, n = f.dir, w = f.w * (1 - b * .4) * s, st = T >= C.N && status.get(f.p);
        m.put(i, n.pos.x + f.x, n.pos.y, n.pos.z + f.y, w, Math.max(.001, f.h * g * (1 + b)), w); m.inf(i, f.seed, Math.max(f.heat, st ? .45 : 0), f.dim, key === 'cyl' || key === 'box' && look === 1 ? 2 : key === 'box' || look > 1 ? 1 : 0);
        if (st) { const z = 3.4 * C.SC; C.pins.put(pc, n.pos.x + f.x, n.pos.y + f.h + 1.4 + (calm ? 0 : Math.sin(now * 3 + f.seed * 9) * .5), n.pos.z + f.y, z, z * 1.5, z); C.pins.tint(pc, st === 'A' || st === '?' ? '#2fd07a' : st === 'D' || st === 'U' ? '#ff3b30' : '#ffb020'); C.pins.inf(pc++, 0, 0, f.dim, 0); }
      }); m.sync();
    }
    C.pins.size(pc); C.pins.sync();
    C.plats.forEach((n, i) => { const g = n.g < .02 ? 0 : n.g, d = (n.r + C.RIM) * 2 * g, t = look === 1 ? 24 + n.r * .5 : look === 3 ? 12 : 4 + n.r * .35, q = hs && sel.dir !== n && !n.files.some(f => hs.has(f)) ? .8 : 0; C.pads.put(i, n.pos.x, n.pos.y - 1.6, n.pos.z, d, 1.6 * Math.max(g, .001), d); C.rock.put(i, n.pos.x, n.pos.y - 1.6 - t * g, n.pos.z, d, t * Math.max(g, .001), d); C.pads.inf(i, 0, 0, q, 0); C.rock.inf(i, 0, 0, q, 0); }); C.pads.sync(); C.rock.sync();
    C.knots.forEach((n, i) => { const d = 5.2 * (n.g < .02 ? 0 : n.g); C.balls.put(i, n.pos.x, n.pos.y - d / 2, n.pos.z, d, Math.max(d, .001), d); }); C.balls.sync();
    C.D.commits.forEach((c, i) => { const on = i < T, d = (on ? Math.min(5.8 * C.SC, Math.max(C.RING * C.step * .72, 1.5 * C.SC)) : 1.5 * C.SC) * (1 + bounce(now - c.jump)) * (sel && sel.commit === i ? 1.5 : 1); C.stops.put(i, c.pos.x, c.pos.y - d / 2, c.pos.z, d, d, d); C.stops.inf(i, 0, now - c.jump < 1 ? .8 : 0, on ? 0 : .6, 0); }); C.stops.sync();
    let c = 0; for (let i = pulses.length - 1; i >= 0; i--) { const p = pulses[i], u = (now - p.t0) / p.dur; if (u > 1.15) { pulses.splice(i, 1); continue; } if (u < 0) continue; for (let j = 0; j < 3 && c < C.PMAX; j++) { const v = u - j * .05; if (v < 0 || v > 1) continue; const x = v * (p.path.length - 1), a = Math.floor(x), A = p.path[a], B = p.path[Math.min(a + 1, p.path.length - 1)], f = x - a, s = p.size * C.SC * (1 - j * .25); C.sparks.put(c, A.x + (B.x - A.x) * f, A.y + (B.y - A.y) * f - s / 2, A.z + (B.z - A.z) * f, s, s, s); C.sparks.inf(c, 0, 1, 0, 0); c++; } } C.sparks.size(c); C.sparks.sync();
    R.render(C.scene, cam); drawLabels();
  }
  requestAnimationFrame(frame);
  document.fonts?.ready.then(() => C?.labels.forEach(l => l.w = 0));
  new ResizeObserver(size).observe(canvas.parentElement);

  const colors = () => { U.ink.value.set(S.ink); U.lit.value.set(S.lit); U.fade.value.set(S.sky).lerp(new THREE.Color('#ffffff'), .25); U.dots.value = S.halftone === false ? 0 : 1; const t = STYLES[style()]; U.look.value = t.look; U.wood.value.set(t.wood); const f = STYLES[kindFor('folk')]; U.skinA.value.set(f.skin[0]); U.skinB.value.set(f.skin[1]); };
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
    /** The people named after things in the code: [{ name, path }] */
    people(l) { crew = l; if (C && S.npcs === 'vars') this.settings(S); },
    status(m) { status = m; }, focus, play, pace(v) { S = { ...S, pace: v }; }, reset() { select(null); if (C) back(); },
    seek(t) { stop(); select(null); setT(t); speak(t - 1); fire(t - 1, true); },
    step(d) { if (!C?.N) return null; const i = Math.max(0, Math.min(C.N - 1, (sel?.commit ?? (d > 0 ? T - 1 : T)) + d)); select({ commit: i }); return C.D.commits[i].h; },
    inset(l, r) { if (inset.l === l && inset.r === r) return; inset = { l, r }; size(); },
  };
}
