// The page as a wall.
// The canvas rides inside the document and is registered to it: one world unit is 100 CSS px on the wall plane
// (z = 0), x runs right, y runs up from the top of the page. Type, cards and exhibits stand out of that wall with
// real perspective, light and shadow, while every word stays HTML. The camera never turns: it slides with the
// scroll and with the pointer under an off-axis projection, so the wall plane stays locked to the layout.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (c, to, k, dt) => c + (to - c) * (1 - Math.exp(-k * dt));
const backOut = (t) => { const c = 1.7; t = clamp(t, 0, 1) - 1; return 1 + (c + 1) * t * t * t + c * t * t; };
const expoOut = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp(t, 0, 1)));
const rnd = (seed) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const PX = 100, FOV = (40 * Math.PI) / 180, PLATE = 0.1;
const FONT = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/fonts/helvetiker_bold.typeface.json';
const KERN = { YA: -90, AY: -90, AV: -80, VA: -80, AT: -90, TA: -90, LT: -90, LY: -110, LV: -110, AW: -60, WA: -60, PA: -100, FA: -80, YO: -70, OY: -70, TO: -40, OT: -40, RY: -40, RT: -20, AC: -30, AG: -30, AO: -30, AU: -30 };

export async function createWorld({ THREE, canvas, tier = 'mid', mobile = false, data = {}, probe = '' }) {
  const low = tier === 'low', high = tier === 'high';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, stencil: false, powerPreference: 'high-performance' });
  const ctx = renderer.getContext();
  if (!ctx || ctx.isContextLost()) throw new Error('webgl unavailable');
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = probe !== 'noshadow';
  renderer.shadowMap.type = low ? THREE.PCFSoftShadowMap : THREE.VSMShadowMap;
  renderer.setClearColor(0xe9e7e2, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.4, 80);

  // a small photo studio for the reflections: one large soft box up left, a cool strip on the right, a floor bounce
  const studio = () => {
    const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene();
    es.add(new THREE.Mesh(new THREE.SphereGeometry(30, 24, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 0.78, 0.75), side: THREE.BackSide })));
    const soft = (w, h, c, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m); };
    soft(16, 9, new THREE.Color(7, 6.9, 6.7), -10, 12, 12);
    soft(7, 16, new THREE.Color(1.5, 1.8, 2.6), 15, 1, 6);
    soft(24, 5, new THREE.Color(0.9, 0.86, 0.8), 0, -13, 8);
    if (scene.environment) scene.environment.dispose();
    scene.environment = pm.fromScene(es, 0.02).texture;
    scene.environmentIntensity = 0.34;
    es.traverse((o) => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } });
    pm.dispose();
  };
  studio();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd4d1cb, 0.95));
  const key = new THREE.DirectionalLight(0xffffff, 2.25);
  const SM = high ? 2048 : 1024;
  key.castShadow = true;
  key.shadow.mapSize.set(SM, SM);
  key.shadow.radius = low ? 1 : high ? 6 : 4;
  key.shadow.blurSamples = high ? 14 : 8;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.03;
  scene.add(key, key.target);

  // the wall shows nothing but the shadows that fall on it; its colour is the page's own
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ color: 0x1d2440, opacity: 0.21 }));
  wall.receiveShadow = true;
  scene.add(wall);

  const Phys = low ? THREE.MeshStandardMaterial : THREE.MeshPhysicalMaterial;
  const M = {
    clay: new THREE.MeshStandardMaterial({ color: 0xf3f1ec, roughness: 0.86 }),
    card: new THREE.MeshStandardMaterial({ color: 0xfbfaf8, roughness: 0.95, toneMapped: false }),   // cards are white paper: left out of the tone curve so they stay white
    stone: new THREE.MeshStandardMaterial({ color: 0xa3a5ad, roughness: 0.7 }),
    rim: new THREE.MeshStandardMaterial({ color: 0x17181d, roughness: 0.6 }),
    chip: new THREE.MeshStandardMaterial({ color: 0xf6f4ef, roughness: 0.46 }),
    ink: new THREE.MeshStandardMaterial({ color: 0x17181d, roughness: 0.46 }),
    blue: new Phys(Object.assign({ color: 0x1638e0, roughness: 0.34 }, low ? {} : { clearcoat: 0.55, clearcoatRoughness: 0.28 })),
    red: new THREE.MeshStandardMaterial({ color: 0xff4f24, roughness: 0.5 }),
    steel: new THREE.MeshStandardMaterial({ color: 0xd8dade, roughness: 0.22, metalness: 1 }),
  };
  const mesh = (geo, mat, cast = true, recv = false) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = recv; return m; };
  const rrect = (w, h, r) => {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2; r = clamp(r, 0.002, Math.min(w, h) / 2);
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
    s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
    s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
    s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
    return s;
  };
  // a box with rounded corners and a soft edge, centred on its origin
  const rbox = (w, h, d, r = 0.06, b = 0.025) => {
    b = Math.min(b, d / 2 - 0.001, r);
    const g = new THREE.ExtrudeGeometry(rrect(w, h, r), { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 2, curveSegments: 6 });
    g.translate(0, 0, b - d / 2);
    return g;
  };

  // ---- type: glyph outlines from a typeface file, extruded ----
  let font = null;
  try {
    const r = await Promise.race([fetch(FONT).then((x) => (x.ok ? x.json() : null)), new Promise((res) => setTimeout(() => res(null), 3500))]);
    font = r && r.glyphs && r.resolution ? r : null;
  } catch (e) { font = null; }
  const text3 = (str, mat, { size = 1, depth = 0.2, bevel = size * 0.012, each = false, track = 0 } = {}) => {
    const g = new THREE.Group(), s = size / font.resolution, box = new THREE.Box3(), all = [];
    const opt = { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: low ? 3 : 5 };
    let pen = 0;
    const chars = Array.from(str);
    for (let ci = 0; ci < chars.length; ci++) {
      const ch = chars[ci], gy = font.glyphs[ch] || font.glyphs['?'];
      if (!gy) continue;
      if (gy.o) {
        const o = gy._o || (gy._o = gy.o.split(' ')), p = new THREE.ShapePath();
        for (let i = 0; i < o.length;) {
          const a = o[i++];
          if (a === 'm') { const x = o[i++] * s + pen, y = o[i++] * s; p.moveTo(x, y); }
          else if (a === 'l') { const x = o[i++] * s + pen, y = o[i++] * s; p.lineTo(x, y); }
          else if (a === 'q') { const x = o[i++] * s + pen, y = o[i++] * s, cx = o[i++] * s + pen, cy = o[i++] * s; p.quadraticCurveTo(cx, cy, x, y); }
          else if (a === 'b') { const x = o[i++] * s + pen, y = o[i++] * s, ax = o[i++] * s + pen, ay = o[i++] * s, bx = o[i++] * s + pen, by = o[i++] * s; p.bezierCurveTo(ax, ay, bx, by, x, y); }
        }
        const sh = p.toShapes();
        if (each) {
          const m = mesh(new THREE.ExtrudeGeometry(sh, opt), mat, true, true);
          m.geometry.computeBoundingBox();
          const b = m.geometry.boundingBox;
          m.userData.cx = (b.min.x + b.max.x) / 2; m.userData.cy = (b.min.y + b.max.y) / 2;
          box.union(b); g.add(m);
        } else all.push(...sh);
      }
      pen += gy.ha * s + track * size + (KERN[ch + (chars[ci + 1] || '')] || 0) * 1.389 * s;
    }
    if (!each && all.length) { const m = mesh(new THREE.ExtrudeGeometry(all, opt), mat, true, true); m.geometry.computeBoundingBox(); box.copy(m.geometry.boundingBox); g.add(m); }
    if (box.isEmpty()) box.set(new THREE.Vector3(), new THREE.Vector3());
    return { g, x0: box.min.x, y0: box.min.y, w: box.max.x - box.min.x, h: box.max.y - box.min.y, adv: pen };
  };

  const S = { px: 0, py: 0, pxS: 0, pyS: 0, pointerOn: false, introT: -1, exp: 0, work: -1, lab: -1, arc: -1, arcOpen: -1, atY: 0, alive: true, lost: false };
  const info = { tier, dpr: 1, calls: 0, tris: 0, font: !!font, nameAR: 0 };
  let W = 2, H = 2, Hc = 2, D = 12, top = 0, off = 0, lastTop = NaN, t = 0, pwx = 0, pwy = 0, sy = 0;

  // ---- exhibits: each has a design box (w × h, d deep) that is fitted into a slot of the layout ----
  const X = {};
  const def = (name, w, h, d, o) => { const g = new THREE.Group(); g.visible = false; scene.add(g); return (X[name] = Object.assign({ g, w, h, d, rect: null, s: 1, k: 0, v: 0, cy: 0, hh: 0, hov: 0, comp: 0.6, tw: 0, tv: 0, pa: 9 }, o)); };
  const put = (x, rect) => {
    x.rect = rect || null;
    if (!rect) { x.g.visible = false; return; }
    const [rx, ry, rw, rh] = rect;
    const s0 = Math.min(rw / x.w, rh / x.h) / PX, zf = x.d * s0;
    const fw = x.w * s0 * PX, ax = x.align === 'left' ? rx + fw / 2 : rx + rw / 2, ay = ry + rh / 2, camx = W / 2 / PX;
    // what stands nearer looks larger and drifts off the axis: give both back, so its front lands on the slot
    x.s = (s0 * (D - zf)) / D;
    x.g.position.set(camx + ((ax / PX - camx) * (D - zf * x.comp)) / D, -ay / PX, 0);
    x.cy = ay; x.hh = (x.h * s0 * PX) / 2;
  };

  // hero: the name stands out of the wall, letter by letter
  if (font) {
    const r1 = text3('YEONGYU', M.blue, { depth: 0.34, each: true, track: 0.014 }), r2 = text3('YANG', M.ink, { depth: 0.24, each: true, track: 0.014 });
    const gap = 0.17, w = Math.max(r1.w, r2.w + 0.42), h = r1.h + r2.h + gap;
    const x = def('name', w, h, 0.36, { align: 'left', comp: 1, grow: false });
    r1.g.position.set(-w / 2 - r1.x0, h / 2 - r1.h - r1.y0, 0);
    r2.g.position.set(-w / 2 - r2.x0, -h / 2 - r2.y0, 0);
    const dot = mesh(new THREE.SphereGeometry(0.135, 36, 22), M.red);
    dot.position.set(-w / 2 + r2.w + 0.24, -h / 2 + 0.135, 0.16);
    x.g.add(r1.g, r2.g, dot);
    const letters = [];
    [r1, r2].forEach((r) => r.g.children.forEach((m) => { m.userData.cx += r.g.position.x; m.userData.cy += r.g.position.y; m.userData.p = 0; letters.push(m); }));
    info.nameAR = w / h;
    x.tick = (tt, dt) => {
      const it = S.introT, lx = (pwx - x.g.position.x) / x.s, ly = (pwy - x.g.position.y) / x.s;
      letters.forEach((m, i) => {
        const a = it < 0 ? 0 : backOut((it - 0.1 - i * 0.06) / 0.85), u = m.userData, dx = lx - u.cx, dy = ly - u.cy;
        u.p = damp(u.p, S.pointerOn ? Math.exp(-(dx * dx + dy * dy) / 0.5) : 0, 7, dt);
        m.visible = a > 0.002;
        m.scale.z = Math.max(0.002, a * (1 + u.p * 0.75));
      });
      const a = it < 0 ? 0 : backOut((it - 0.95) / 0.7);
      dot.visible = a > 0.002;
      dot.scale.setScalar(Math.max(0.002, a * (1 + 0.07 * Math.sin(tt * 3))));
    };
  }

  // about: full stack, taken literally. It settles as it comes up the page and loosens under the pointer
  {
    const x = def('totem', 3.2, 4.7, 1.7);
    const led = mesh(rbox(3.0, 0.14, 1.7, 0.05), M.clay, true, true); led.position.set(0, -2.25, 0.85); x.g.add(led);
    const ring = mesh(new THREE.TorusGeometry(0.5, 0.17, 20, 56), M.steel); ring.rotation.x = Math.PI / 2;
    const P = [[mesh(rbox(2.3, 0.42, 1.25, 0.08), M.clay, true, true), 0.42], [mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.8, 56), M.ink), 0.8], [mesh(rbox(1.3, 0.78, 1.0, 0.1), M.blue), 0.78], [ring, 0.34], [mesh(new THREE.SphereGeometry(0.42, 44, 28), M.red), 0.84]];
    let y = -2.18;
    P.forEach((p) => { p[2] = y + p[1] / 2; y += p[1]; p[0].position.set(0, p[2], 0.9); x.g.add(p[0]); });
    x.tick = (tt) => {
      const e = 1 - sstep(0.06, 0.48, x.v) + x.hov * 0.3;
      P.forEach((p, i) => { p[0].position.y = p[2] + e * (0.12 + i * 0.36); });
      P[2][0].rotation.y = Math.sin(tt * 0.5) * 0.45 + e * 1.4;
      P[3][0].rotation.z = tt * 0.5;
      P[4][0].position.x = Math.sin(tt * 0.9) * 0.04 * (1 + e * 4);
    };
  }

  // recent: source files go in as they come, pass three machines, and leave as one standard
  {
    const GX = mobile ? 1.55 : 2.4, L = GX * 5, N = mobile ? 14 : 24;
    const x = def('pipe', L, 1.9, 1.1), root = new THREE.Group();
    root.position.y = 0.26; x.g.add(root); info.pipeAR = L / 1.9;
    const belt = mesh(rbox(L + 0.2, 0.12, 1.0, 0.05), M.clay, true, true); belt.position.set(0, -1.1, 0.5); root.add(belt);
    [-1, 0, 1].forEach((k, i) => {
      const m = mesh(rbox(0.92, 1.3, 1.06, 0.13, 0.04), M.ink, true, true); m.position.set(k * GX, -0.39, 0.54); root.add(m);
      if (font) { const tx = text3('L' + (i + 1), M.clay, { size: 0.36, depth: 0.05, bevel: 0.006 }); tx.g.position.set(k * GX - tx.x0 - tx.w / 2, -0.39 - tx.y0 - tx.h / 2, 1.07); root.add(tx.g); }
    });
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 }), N);
    im.castShadow = true; im.frustumCulled = false; root.add(im);
    const R = rnd(7), B = [], o = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0; i < N; i++) B.push({ ph: (i + R() * 0.5) / N, w: 0.2 + R() * 0.3, h: 0.16 + R() * 0.3, d: 0.2 + R() * 0.3, rx: (R() - 0.5) * 1.2, rz: (R() - 0.5) * 1.4, c: R() < 0.34 ? 2 : R() < 0.5 ? 1 : 0, z: 0.22 + R() * 0.56, hop: R() * 6.28 });
    const cols = [new THREE.Color(0xf3f1ec), new THREE.Color(0x2a2b31), new THREE.Color(0xff4f24)], cBlue = new THREE.Color(0x1638e0);
    x.tick = (tt) => {
      for (let i = 0; i < N; i++) {
        const b = B[i], u = (tt * 0.032 + b.ph) % 1, px = (u - 0.5) * L, st = px < -GX ? 0 : px < 0 ? 1 : px < GX ? 2 : 3;
        const raw = st < 2, uni = st === 3, w = uni ? 0.3 : b.w, h = uni ? 0.3 : b.h, d = uni ? 0.3 : b.d;
        const f = sstep(0, 0.035, u) * (1 - sstep(0.965, 1, u)) + 1e-4;
        o.position.set(px, -1.04 + h / 2 + (raw ? 0.07 + Math.abs(Math.sin(tt * 2.1 + b.hop)) * 0.13 : 0), raw ? b.z : 0.5);
        o.rotation.set(raw ? b.rx + Math.sin(tt * 1.3 + b.hop) * 0.25 : 0, 0, raw ? b.rz : 0);
        o.scale.set(w * f, h * f, d * f); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
        im.setColorAt(i, c.copy(uni ? cBlue : st >= 1 && b.c === 2 ? cols[0] : cols[b.c]));
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    };
  }

  // selected work: one object per project, on a ledge above its card
  const SC = {
    compress(g, x) {                                       // monthly throughput, one to ten
      const cg = new THREE.CylinderGeometry(0.4, 0.4, 0.2, 44), one = mesh(cg, M.clay); one.position.set(-0.78, 0.1, 0); g.add(one);
      const many = []; for (let k = 0; k < 10; k++) { const m = mesh(cg, M.blue); m.position.x = 0.5; g.add(m); many.push(m); }
      return () => { const n = sstep(0.08, 0.5, x.v) * 10; many.forEach((m, k) => { const a = clamp(n - k, 0, 1); m.visible = a > 0.01; m.scale.setScalar(Math.max(0.01, backOut(a))); m.position.y = 0.1 + k * 0.245 + (1 - a) * 0.6; }); };
    },
    strand(g) {                                            // a double helix
      const h = new THREE.Group(); h.position.y = 1.36; g.add(h);
      const sg = new THREE.SphereGeometry(0.115, 22, 14), rg = new THREE.CylinderGeometry(0.026, 0.026, 1.04, 8);
      for (let k = 0; k < 13; k++) {
        const a = k * 0.62, yy = (k - 6) * 0.2, s1 = mesh(sg, M.blue), s2 = mesh(sg, M.clay), r = mesh(rg, M.steel);
        s1.position.set(Math.cos(a) * 0.52, yy, Math.sin(a) * 0.52); s2.position.set(-Math.cos(a) * 0.52, yy, -Math.sin(a) * 0.52);
        r.position.y = yy; r.rotation.set(0, -a, Math.PI / 2); h.add(s1, s2, r);
      }
      return (tt) => { h.rotation.y = tt * 0.6; };
    },
    lock(g, x) {                                           // access control
      const body = mesh(rbox(1.5, 1.15, 0.64, 0.17, 0.05), M.ink, true, true); body.position.y = 0.58; g.add(body);
      const sh = new THREE.Group(), lg = new THREE.CylinderGeometry(0.105, 0.105, 0.6, 18);
      const arc = mesh(new THREE.TorusGeometry(0.42, 0.105, 18, 44, Math.PI), M.steel); arc.position.y = 0.3;
      const l1 = mesh(lg, M.steel), l2 = mesh(lg, M.steel); l1.position.x = -0.42; l2.position.x = 0.42; sh.add(arc, l1, l2); g.add(sh);
      const kh = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 24), M.clay, false); kh.rotation.x = Math.PI / 2; kh.position.set(0, 0.68, 0.33);
      const kb = mesh(new THREE.BoxGeometry(0.1, 0.3, 0.06), M.clay, false); kb.position.set(0, 0.5, 0.33); g.add(kh, kb);
      return () => { sh.position.y = 1.2 + 0.34 * (1 - backOut(sstep(0.1, 0.5, x.v))) + x.hov * 0.14; };
    },
    timer(g) {                                             // response time
      const dial = new THREE.Group(); dial.position.y = 1.28; g.add(dial);
      const face = mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.24, 72), M.clay, true, true); face.rotation.x = Math.PI / 2; dial.add(face);
      const rim = mesh(new THREE.TorusGeometry(1.1, 0.07, 14, 72), M.steel); rim.position.z = 0.12; dial.add(rim);
      for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2, tk = mesh(new THREE.BoxGeometry(0.05, k % 3 ? 0.12 : 0.24, 0.03), M.ink, false); tk.position.set(Math.sin(a) * 0.88, Math.cos(a) * 0.88, 0.135); tk.rotation.z = -a; dial.add(tk); }
      const hg = rbox(0.1, 0.86, 0.06, 0.04, 0.015); hg.translate(0, 0.33, 0);
      const hand = mesh(hg, M.blue); hand.position.z = 0.2; dial.add(hand);
      const hub = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.14, 22), M.ink); hub.rotation.x = Math.PI / 2; hub.position.z = 0.2; dial.add(hub);
      const crown = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.22, 22), M.steel); crown.position.y = 2.5; g.add(crown);
      return (tt) => { hand.rotation.z = -tt * 2.4; };
    },
    code(g) {                                              // generated code
      if (!font) return SC.ring2(g);
      const p = new THREE.Group(); p.position.y = 1.2; g.add(p);
      const tx = text3('</>', M.blue, { size: 1.5, depth: 0.5, bevel: 0.02 }); tx.g.position.set(-tx.x0 - tx.w / 2, -tx.y0 - tx.h / 2, -0.25); p.add(tx.g);
      return (tt) => { p.rotation.y = Math.sin(tt * 0.7) * 0.42; };
    },
    ring2(g) {                                             // two parties, linked
      const p = new THREE.Group(); p.position.y = 1.2; p.scale.setScalar(0.92); g.add(p);
      const tg = new THREE.TorusGeometry(0.72, 0.15, 22, 60), a = mesh(tg, M.blue), b = mesh(tg, M.steel);
      a.position.x = -0.42; b.position.x = 0.42; b.rotation.x = Math.PI / 2; p.add(a, b);
      return (tt) => { p.rotation.y = Math.sin(tt * 0.5) * 0.36; p.rotation.z = Math.sin(tt * 0.37) * 0.1; };
    },
  };
  (data.work || []).forEach((viz, i) => {
    const x = def('work' + i, 3.4, 3.2, 1.5), led = mesh(rbox(3.0, 0.12, 1.2, 0.05), M.clay, true, true), inner = new THREE.Group();
    led.position.set(0, -1.5, 0.6); inner.position.set(0, -1.44, 0.75); x.g.add(led, inner);
    x.tick = (SC[viz] || SC.ring2)(inner, x);
  });

  // lab: small projects in orbit, one body each
  {
    const n = (data.lab || []).length || 9, x = def('orrery', 3.7, 2.5, 2.3), p = new THREE.Group(), RR = [0.9, 1.25, 1.6], SP = [0.5, 0.34, 0.23];
    p.position.z = 1.42; x.g.add(p);
    const stem = mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.42, 10), M.steel); stem.rotation.x = Math.PI / 2; stem.position.z = 0.71; x.g.add(stem);
    p.add(mesh(new THREE.SphereGeometry(0.46, 44, 28), M.ink));
    RR.forEach((r) => p.add(mesh(new THREE.TorusGeometry(r, 0.012, 6, 110), M.steel, false)));
    const sats = [];
    for (let i = 0; i < n; i++) { const m = mesh(new THREE.SphereGeometry(0.125, 26, 16), M.clay); p.add(m); sats.push({ m, r: RR[i % 3], a: i * 2.4, sp: SP[i % 3], on: 0 }); }
    x.tick = (tt, dt) => {
      sats.forEach((s, i) => { const a = s.a + tt * s.sp; s.m.position.set(Math.cos(a) * s.r, Math.sin(a) * s.r, 0); s.on = damp(s.on, S.lab === i ? 1 : 0, 8, dt); s.m.scale.setScalar(1 + s.on * 1.2); s.m.material = s.on > 0.4 ? M.blue : M.clay; });
      p.rotation.set(-1.02 + S.pyS * 0.16, S.pxS * 0.22, tt * 0.04);
    };
  }

  // contact: the at sign is the one character of the address that left the wall; its box is the glyph itself
  if (font) {
    const tx = text3('@', M.blue, { size: 1, depth: 0.2, bevel: 0.012 }), p = new THREE.Group();
    const x = def('at', tx.w, tx.h, 0.42, { comp: 1 });
    tx.g.position.set(-tx.x0 - tx.w / 2, -tx.y0 - tx.h / 2, -0.1); p.position.z = 0.3; p.add(tx.g); x.g.add(p);
    x.tick = (tt) => { x.g.position.y = -(x.cy + (S.atY || 0)) / PX; p.position.z = 0.3 + x.hov * 0.16; p.rotation.set(-S.pyS * 0.1, Math.sin(tt * 0.6) * 0.13 + S.pxS * 0.13 + x.hov * 0.16, 0); };
  }

  // ---- section titles: the same type, at the size and place of the HTML heading ----
  const titles = [];
  const setTitles = (list) => {
    if (!font) return;
    list.forEach((tt, i) => {
      const src = (data.titles || [])[i];
      let T = titles[i];
      if (!tt || !src || !src.length) { if (T) { T.g.visible = false; T.rect = null; } return; }
      const hl = Math.max(1, Math.round(tt.rect[3] / ((tt.lh || 0.88) * tt.fs))), key = Math.round(tt.fs) + '/' + Math.round(tt.rect[2]) + '/' + hl;
      if (!T || T.key !== key) {
        if (T) { scene.remove(T.g); T.g.traverse((q) => q.geometry && q.geometry.dispose()); }
        const g = new THREE.Group(), size = (tt.fs * (tt.cap || 0.72)) / PX, maxW = tt.rect[2] / PX, rows = [];
        const build = (segs) => { const lg = new THREE.Group(); let pen = 0; segs.forEach(([str, dim]) => { const tx = text3(str, dim ? M.stone : M.ink, { size, depth: size * (dim ? 0.12 : 0.2) }); tx.g.position.x = pen; pen += tx.adv; lg.add(tx.g); }); lg.userData.w = pen; return lg; };
        src.forEach((segs) => {
          const lg = build(segs);
          if ((lg.userData.w > maxW || hl > src.length) && segs.length > 1) { lg.traverse((q) => q.geometry && q.geometry.dispose()); segs.forEach((sg) => rows.push(build([sg]))); }
          else rows.push(lg);
        });
        let wMax = 0.01;
        rows.forEach((lg, r) => { lg.position.y = (-((tt.base || 0.8) + r * (tt.lh || 0.88)) * tt.fs) / PX; wMax = Math.max(wMax, lg.userData.w); g.add(lg); });
        T = titles[i] = { g, key, k: 0, f: Math.min(1, maxW / wMax) };
        scene.add(g);
      }
      T.rect = tt.rect;
      T.g.position.set(tt.rect[0] / PX, -tt.rect[1] / PX, 0);
    });
  };

  // ---- plates: the cards of the page, standing 10 px off the wall ----
  const plates = [];
  const setPlates = (list) => {
    list.forEach((p, i) => {
      let m = plates[i];
      if (!m) { m = plates[i] = mesh(new THREE.BufferGeometry(), M.card, true, true); scene.add(m); }
      const [x, y, w, h, r] = p, sz = Math.round(w) + 'x' + Math.round(h) + 'r' + Math.round(r);
      if (m.userData.sz !== sz) { m.geometry.dispose(); m.geometry = rbox(w / PX, h / PX, PLATE, Math.max(0.02, r / PX), 0.02); m.userData.sz = sz; }
      m.position.set((x + w / 2) / PX, -(y + h / 2) / PX, PLATE / 2);
      m.userData.y = y; m.userData.h = h; m.userData.on = true;
    });
    for (let i = list.length; i < plates.length; i++) { plates[i].userData.on = false; plates[i].visible = false; }
  };

  // ---- experience: a rail down the list, a year at every stop, and a bead that follows the reader ----
  const rail = { g: new THREE.Group(), n: (data.experience || []).length, items: [], nodes: null, x: 0, size: 0, by: NaN };
  rail.g.visible = false; scene.add(rail.g);
  rail.rod = mesh(new THREE.CylinderGeometry(0.028, 0.028, 1, 12), M.steel); rail.g.add(rail.rod);
  rail.ball = mesh(new THREE.SphereGeometry(0.17, 36, 22), M.blue); rail.g.add(rail.ball);
  for (let i = 0; i < rail.n; i++) {
    const peg = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.5, 20), M.clay); peg.rotation.x = Math.PI / 2;
    const yr = font ? text3(String(data.experience[i].label || data.experience[i].year || ''), M.clay, { depth: 0.14 }) : null;
    rail.g.add(peg); if (yr) rail.g.add(yr.g);
    rail.items.push({ peg, yr, a: 0, small: !!data.experience[i].small });
  }
  const setRail = (r) => {
    rail.nodes = r && r.nodes && r.nodes.length === rail.n && rail.n > 1 ? r.nodes : null;
    if (!rail.nodes) { rail.g.visible = false; return; }
    const x = r.nodes[0][0] / PX, y0 = -r.nodes[0][1] / PX, y1 = -r.nodes[rail.n - 1][1] / PX, room = r.room / PX;
    rail.x = x; rail.size = room > 1.7 ? Math.min(1.05, (room - 0.7) / 2.6) : 0;
    rail.rod.scale.y = Math.abs(y1 - y0) + 0.7; rail.rod.position.set(x, (y0 + y1) / 2, 0.42);
    rail.items.forEach((it, i) => {
      const y = -r.nodes[i][1] / PX, s = rail.size * (it.small ? 0.58 : 1);
      it.peg.position.set(x, y, 0.25);
      if (it.yr) { it.yr.g.visible = s > 0; it.yr.g.scale.set(s, s, 1); it.yr.g.position.set(x - 0.46 - (it.yr.x0 + it.yr.w) * s, y - (it.yr.y0 + it.yr.h / 2) * s, 0); }
    });
  };

  // ---- archive: a timeline beside the list. Each project is a bar at its own months ----
  const arc = { g: new THREE.Group(), items: [], rows: null, ticks: [] };
  arc.g.visible = false; scene.add(arc.g);
  {
    const n = data.projects || 0, per = data.periods || [], R = rnd(31), geo = rbox(1, 1, 1, 0.07, 0.03);
    const mon = (q, end) => { const m = /(\d{4})(?:\.(\d{1,2}))?/.exec(q); return m ? +m[1] * 12 + (m[2] ? +m[2] - 1 : end ? 11 : 0) : 0; };
    const T = Array.from({ length: n }, (_, i) => { const q = String(per[i] || '').match(/\d{4}(?:\.\d{1,2})?/g); return q ? [mon(q[0], false), mon(q[q.length > 1 ? 1 : 0], true) + 1] : null; });
    const known = T.filter(Boolean), t0 = known.length ? Math.min(...known.map((q) => q[0])) : 0, t1 = known.length ? Math.max(...known.map((q) => q[1])) : 1, len = Math.max(1, t1 - t0);
    for (let i = 0; i < n; i++) {
      const m = mesh(geo, M.clay, true, true); arc.g.add(m);
      arc.items.push({ m, u0: T[i] ? (T[i][0] - t0) / len : 0, u1: T[i] ? (T[i][1] - t0) / len : 0.04, d: 0.26 + R() * 0.3, pl: (data.pl || [])[i] ? 1 : 0, a: 0, vis: 0, y: 0, h: 0, hh: 0, on: 0 });
    }
    // a thin line for every January, a taller one where the label stands
    const y0 = Math.ceil(t0 / 12), y1 = Math.floor(t1 / 12);
    for (let y = y0; y <= y1; y++) {
      const major = (y - y0) % 3 === 0;
      const line = mesh(new THREE.BoxGeometry(1, 1, 1), major ? M.stone : M.clay, false); arc.g.add(line);
      let lab = null;
      if (font && major) { lab = text3(String(y), M.stone, { size: 0.15, depth: 0.03, bevel: 0.003 }); arc.g.add(lab.g); }
      arc.ticks.push({ line, lab, u: (y * 12 - t0) / len, major });
    }
  }
  const setArc = (a) => {
    arc.rows = a && a.rows && a.rows.length === arc.items.length && a.w > 110 ? a : null;
    arc.g.visible = !!arc.rows;
    if (!arc.rows) return;
    arc.items.forEach((it, i) => { it.y = a.rows[i][0]; it.h = a.rows[i][1]; it.on = a.rows[i][2]; it.hh = a.rows[i][3] || a.rows[i][1]; });
    const top = a.top, bot = a.bottom;
    arc.ticks.forEach((tk) => {
      const x = (a.x + tk.u * a.w) / PX;
      tk.line.scale.set(tk.major ? 0.014 : 0.01, (bot - top) / PX + (tk.major ? 0.3 : 0), 0.012);
      tk.line.position.set(x, -(top + bot) / 2 / PX + (tk.major ? 0.15 : 0), 0.006);
      if (tk.lab) tk.lab.g.position.set(x - tk.lab.x0 - tk.lab.w / 2, -top / PX + 0.4, 0);
    });
  };

  // ---- stack: the page runs the physics, the chips are bodies on the wall ----
  const stk = { g: new THREE.Group(), tray: new THREE.Group(), items: null, feed: null, buf: null, rect: [0, 0, 0, 0], chips: [], on: false };
  stk.g.visible = stk.tray.visible = false; scene.add(stk.g, stk.tray);
  const buildStack = (items, feed) => {
    if (stk.items) return true;
    try {
      const K = 2, cv = document.createElement('canvas'), c2 = cv.getContext('2d');
      const fnt = (it) => (it.fw || 600) + ' ' + (it.fs || 14) * K + 'px ' + (it.ff || 'sans-serif');
      const setFont = (it) => { c2.font = fnt(it); if ('fontStretch' in c2) c2.fontStretch = 'semi-expanded'; };
      const tw = items.map((it) => { setFont(it); return Math.ceil(c2.measureText(it.text).width) + 8; });
      const rh = items.map((it) => Math.ceil((it.fs || 14) * K * 1.5)), ry = []; let yy = 0;
      rh.forEach((h) => { ry.push(yy); yy += h; });
      cv.width = Math.min(4096, Math.max(8, ...tw)); cv.height = Math.min(8192, yy);
      c2.textBaseline = 'middle'; c2.fillStyle = '#fff';
      items.forEach((it, i) => { setFont(it); c2.fillText(it.text, 4, ry[i] + rh[i] / 2 + 1); });
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const lm = (col) => new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, color: col, toneMapped: false });
      const dark = lm(0x17181d), light = lm(0xffffff), dep = 0.15, b = 0.035;
      const pill = (w, h) => { const r = h / 2, sh = new THREE.Shape(); sh.moveTo(-w / 2 + r, -h / 2); sh.lineTo(w / 2 - r, -h / 2); sh.absarc(w / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2, false); sh.lineTo(-w / 2 + r, h / 2); sh.absarc(-w / 2 + r, 0, r, Math.PI / 2, Math.PI * 1.5, false); return sh; };
      const ex = (d, bv) => ({ depth: d, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelOffset: -bv, bevelSegments: 3, curveSegments: 8 });
      stk.chips = items.map((it, i) => {
        const w = it.w / PX, h = it.h / PX, plain = it.lv !== 1 && it.lv !== 2, g = new THREE.Group();
        if (plain) { g.add(mesh(new THREE.ExtrudeGeometry(pill(w, h), ex(0.05, 0.012)), M.rim)); const top = mesh(new THREE.ExtrudeGeometry(pill(w - 0.045, h - 0.045), ex(dep, b)), M.card); g.add(top); }
        else g.add(mesh(new THREE.ExtrudeGeometry(pill(w, h), ex(dep, b)), it.lv === 1 ? M.blue : M.ink));
        const pg = new THREE.PlaneGeometry(tw[i] / K / PX, rh[i] / K / PX), uv = pg.attributes.uv, u1 = tw[i] / cv.width, v1 = 1 - ry[i] / cv.height, v0 = 1 - (ry[i] + rh[i]) / cv.height;
        uv.setXY(0, 0, v1); uv.setXY(1, u1, v1); uv.setXY(2, 0, v0); uv.setXY(3, u1, v0);
        const label = new THREE.Mesh(pg, plain ? dark : light); label.position.z = dep + b + 0.004;
        g.add(label); stk.g.add(g);
        return g;
      });
      const tm = () => mesh(new THREE.BoxGeometry(1, 1, 1), M.clay, true, true);
      stk.tb = tm(); stk.tl = tm(); stk.tr = tm(); stk.tray.add(stk.tb, stk.tl, stk.tr);
      stk.items = items; stk.feed = feed; stk.buf = new Float32Array(items.length * 3);
      return true;
    } catch (e) { console.warn('[gl] stack', e); return false; }
  };

  let slots = null, warm = false, warmed = false;
  const setSlots = (A) => {
    slots = A;
    for (const k in X) put(X[k], A[k] || null);
    setTitles(A.titles || []); setPlates(A.plates || []); setRail(A.rail || null); setArc(A.arc || null);
    if (!warmed) warm = warmed = true;          // the first frame draws everything once, so nothing compiles mid-scroll
  };

  // ---- size ----
  let q = 1, ext = 9, texel = 0.01;
  const cap = low ? 1.25 : high ? 2 : 1.5, budget = low ? 2.6e6 : high ? 6.4e6 : 4.2e6;
  const resize = () => {
    W = canvas.clientWidth || innerWidth; Hc = canvas.clientHeight || innerHeight; H = window.innerHeight || Hc;
    let dpr = clamp(window.devicePixelRatio || 1, 1, cap) * q;
    dpr = Math.min(dpr, Math.sqrt(budget / (W * Hc)));
    info.dpr = dpr;
    renderer.setPixelRatio(dpr); renderer.setSize(W, Hc, false);
    D = H / 2 / PX / Math.tan(FOV / 2);
    const p = canvas.parentElement;
    off = p && p !== document.body ? p.getBoundingClientRect().top + (window.scrollY || 0) : 0;
    ext = Math.max(W, Hc) / 2 / PX + 2.2; texel = (2 * ext) / SM;
    const sc = key.shadow.camera;
    sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 14; sc.far = 46; sc.updateProjectionMatrix();
    lastTop = NaN;
    if (slots) setSlots(slots);
  };

  // ---- frame ----
  const Ld = new THREE.Vector3(), rt = new THREE.Vector3(), up = new THREE.Vector3(), tg = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  let slow = 0, frames = 0, guardOn = false;
  const frame = (dt) => {
    if (!S.alive || S.lost) return;
    const raw = dt || 0.016;
    dt = clamp(raw, 0.001, 0.05); t += dt;
    if (S.introT >= 0) S.introT += dt;
    sy = window.scrollY || 0;
    top = Math.round(sy - (Hc - H) / 2);
    if (top !== lastTop) { canvas.style.transform = 'translate3d(0,' + (top - off) + 'px,0)'; lastTop = top; }

    S.pxS = damp(S.pxS, S.pointerOn ? S.px : 0, 3.2, dt); S.pyS = damp(S.pyS, S.pointerOn ? S.py : 0, 3.2, dt);
    const drift = S.pointerOn ? 0 : Math.sin(t * 0.33) * 0.2;
    const ik = S.introT < 0 ? 0 : expoOut(S.introT / 2.6), dist = D * lerp(0.52, 1, ik);
    const cx = W / 2 / PX, cyc = -(top + Hc / 2) / PX, ex = cx + (S.pxS + drift) * (mobile ? 0.7 : 1.5), ey = cyc + S.pyS * 0.9, n = 0.4;
    camera.position.set(ex, ey, dist);
    camera.projectionMatrix.makePerspective(((0 - ex) * n) / dist, ((W / PX - ex) * n) / dist, ((-top / PX - ey) * n) / dist, ((-(top + Hc) / PX - ey) * n) / dist, n, dist + 30);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

    // key light from the upper left; the shadow frame follows the view in whole texels so still shadows do not shimmer
    Ld.set(-0.52 + S.pxS * 0.2, 0.8 + S.pyS * 0.08, 1).normalize();
    rt.crossVectors(UP, Ld).normalize(); up.crossVectors(Ld, rt);
    tg.set(cx, cyc, 0);
    const a = Math.round(tg.dot(rt) / texel) * texel, b = Math.round(tg.dot(up) / texel) * texel, c = tg.dot(Ld);
    tg.set(0, 0, 0).addScaledVector(rt, a).addScaledVector(up, b).addScaledVector(Ld, c);
    key.target.position.copy(tg); key.position.copy(tg).addScaledVector(Ld, 30);
    wall.position.set(cx, cyc, 0); wall.scale.set(W / PX + 8, Hc / PX + 8, 1);

    const y0 = top - 280, y1 = top + Hc + 280;
    pwx = (W / 2 + (S.px * W) / 2) / PX; pwy = -(sy + H / 2 - (S.py * H) / 2) / PX;
    for (const k in X) {
      const x = X[k];
      if (!x.rect) continue;
      const vis = warm || (x.cy + x.hh > y0 && x.cy - x.hh < y1);
      x.g.visible = vis;
      if (!vis) continue;
      x.v = 1 - (x.cy - sy) / H;
      const inV = x.v > -0.04 && x.v < 1.1;
      x.k = damp(x.k, inV ? 1 : 0, inV ? 3 : 7, dt);
      const hov = S.pointerOn && Math.abs(pwx * PX - (x.rect[0] + x.rect[2] / 2)) < x.rect[2] / 2 + 30 && Math.abs(-pwy * PX - x.cy) < x.hh + 30;
      x.hov = damp(x.hov, hov ? 1 : 0, 6, dt);
      // a poke: the exhibit swells and tilts once, and its own motion runs ahead of the clock for a moment
      if (x.tv > 0.002) { x.tw += x.tv * dt; x.tv = damp(x.tv, 0, 2, dt); }
      x.pa += dt;
      const pq = x.pa < 2 ? Math.exp(-5.5 * x.pa) * Math.sin(13 * x.pa) : 0, ps = x.s * (1 + pq * 0.16);
      x.g.rotation.z = pq * 0.09;
      x.g.scale.set(ps, ps, x.s * (1 + pq * 0.3) * (x.grow === false ? 1 : Math.max(0.002, expoOut(x.k))));
      if (x.tick) x.tick(t + x.tw, dt);
    }
    for (const T of titles) {
      if (!T || !T.rect) continue;
      const ty = T.rect[1], vis = warm || (ty + T.rect[3] > y0 && ty < y1);
      T.g.visible = vis;
      if (!vis) continue;
      const inV = ty < sy + H * 0.94 && ty + T.rect[3] > sy - H * 0.1;
      T.k = damp(T.k, inV ? 1 : 0, inV ? 2.6 : 7, dt);
      T.g.scale.set(T.f, T.f, Math.max(0.002, expoOut(T.k)));
    }
    for (const m of plates) m.visible = !!m.userData.on && (warm || (m.userData.y + m.userData.h > y0 && m.userData.y < y1));
    if (rail.nodes) {
      const r0 = rail.nodes[0][1], r1 = rail.nodes[rail.n - 1][1];
      rail.g.visible = warm || (r1 > y0 && r0 < y1);
      if (rail.g.visible) {
        const fy = clamp(sy + H * 0.62, r0, r1);
        rail.by = Number.isNaN(rail.by) ? fy : damp(rail.by, fy, 9, dt);
        rail.ball.position.set(rail.x, -rail.by / PX, 0.42);
        rail.items.forEach((it, i) => {
          it.a = damp(it.a, i === S.exp ? 1 : 0, 6, dt);
          it.peg.scale.y = 1 + it.a * 0.7; it.peg.material = it.a > 0.5 ? M.blue : M.clay;
          if (it.yr && it.yr.g.children[0]) { it.yr.g.children[0].material = it.a > 0.5 ? M.blue : M.clay; it.yr.g.scale.z = 1 + it.a * 1.7; }
        });
      }
    }
    if (arc.rows) {
      const A = arc.rows;
      arc.items.forEach((it, i) => {
        it.vis = damp(it.vis, it.on ? 1 : 0, 10, dt);
        it.a = damp(it.a, i === S.arc || i === S.arcOpen ? 1 : 0, 9, dt);
        const show = warm || (it.vis > 0.02 && it.y + it.h > y0 && it.y < y1);
        it.m.visible = show;
        if (!show) return;
        const w = Math.max(0.14, ((it.u1 - it.u0) * A.w) / PX), h = clamp(it.hh * 0.36, 12, 24) / PX, d = Math.max(0.02, (it.d + it.a * 0.5) * it.vis);
        it.m.scale.set(w, h, d); it.m.position.set((A.x + it.u0 * A.w) / PX + w / 2, -(it.y + it.hh / 2) / PX, d / 2);
        it.m.material = it.a > 0.4 ? M.ink : it.pl ? M.blue : M.clay;
      });
    }
    if (stk.items) {
      stk.g.visible = stk.tray.visible = stk.on || warm;
      if (stk.on) {
        stk.feed(stk.buf, stk.rect);
        const [px, py, pw, ph] = stk.rect;
        for (let i = 0; i < stk.chips.length; i++) {
          // a chip the page has not released yet stays in the wall; a released one grows out of it
          const g = stk.chips[i], yb = stk.buf[i * 3 + 1], live = yb > -5e5, k = (g.userData.k = damp(g.userData.k || 0, live ? 1 : 0, 12, dt));
          g.visible = live;
          if (!live) continue;
          g.position.set((px + stk.buf[i * 3]) / PX, -(py + yb) / PX, 0.045); g.rotation.z = -stk.buf[i * 3 + 2];
          g.scale.set(0.6 + 0.4 * k, 0.6 + 0.4 * k, Math.max(0.02, k));
        }
        const bx = (px + pw / 2) / PX, by = -(py + ph) / PX;
        stk.tb.scale.set(pw / PX + 0.4, 0.14, 0.72); stk.tb.position.set(bx, by - 0.07, 0.36);
        stk.tl.scale.set(0.14, ph / PX * 0.42, 0.72); stk.tl.position.set(px / PX - 0.13, by + ph / PX * 0.21, 0.36);
        stk.tr.scale.copy(stk.tl.scale); stk.tr.position.set((px + pw) / PX + 0.13, by + ph / PX * 0.21, 0.36);
      }
    }
    if (warm) {
      const culled = [];
      scene.traverse((o) => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
      try { renderer.render(scene, camera); } finally { for (const o of culled) o.frustumCulled = true; warm = false; }
    } else renderer.render(scene, camera);
    info.calls = renderer.info.render.calls; info.tris = renderer.info.render.triangles;

    // a device that cannot hold the frame rate gets fewer pixels, never fewer objects
    if (guardOn && q > 0.6) {
      frames++; if (raw > 0.024) slow++;
      if (frames >= 90) { if (slow > 40) { q = Math.max(0.6, q * 0.82); resize(); } frames = 0; slow = 0; }
    }
  };

  const onLost = (e) => { e.preventDefault(); S.lost = true; };
  const onBack = () => { S.lost = false; lastTop = NaN; try { studio(); } catch (e) { /* lit by the lamps alone */ } };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onBack);

  resize();
  try { await Promise.race([renderer.compileAsync(scene, camera), new Promise((res) => setTimeout(res, 2500))]); } catch (e) { /* compiled on first use instead */ }

  return {
    info, state: S, frame, resize, setSlots,
    pointer(x, y, on) { S.px = x; S.py = y; S.pointerOn = !!on; },
    poke(name) { const x = X[name]; if (x && x.rect) { x.tv = 12; x.pa = 0; } },
    intro() { if (S.introT < 0) S.introT = 0; },
    skipIntro() { S.introT = 99; },
    guard(on) { guardOn = !!on; frames = 0; slow = 0; },
    stack: { init: buildStack, show(on) { stk.on = !!on; } },
    dispose() {
      S.alive = false;
      canvas.removeEventListener('webglcontextlost', onLost); canvas.removeEventListener('webglcontextrestored', onBack);
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); const m = o.material; if (m) { if (m.map) m.map.dispose(); m.dispose(); } });
      if (scene.environment) scene.environment.dispose();
      renderer.dispose();
      try { renderer.forceContextLoss(); } catch (e) { /* already gone */ }
    },
  };
}
