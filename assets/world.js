/* The stage of yeongyu.me.
   One bead for every day since the first job began. The same beads re-form at every stop of the page: a block, a street
   of employers, a data pipeline, the figures of a project. The page owns the words; this file owns the beads, the camera
   and the labels that stand in the scene. It draws with WebGL2 and no library: a bead is a square that is shaded as a ball. */

const TAU = Math.PI * 2;
const BASE = 0, PLINTH = 1, ACCENT = 2, DARK = 3, SOFT = 4, HOVER = 5;
const STRIDE = 12; // x y z tag grp scl mul jit ax ay az hasAlt

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (t) => t * t * (3 - 2 * t);
const smooth = (a, b, v) => ease(clamp((v - a) / (b - a), 0, 1));
const rad = (d) => (d * Math.PI) / 180;
const wrapPi = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
function mulberry(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* ---------- formations ---------- */
function builder() {
  const a = [];
  return {
    a,
    add(x, y, z, tag = BASE, grp = -1, scl = 1, mul = 1, jit = 0) { a.push(x, y, z, tag, grp, scl, mul, jit, x, y, z, 0); return a.length - STRIDE; },
    alt(o, x, y, z) { a[o + 8] = x; a[o + 9] = y; a[o + 10] = z; a[o + 11] = 1; },
    get count() { return a.length / STRIDE; },
  };
}

// The six sides of a bead that touch another one, as bits: +x +y +z -x -y -z. Those sides take less light. The ground is a neighbour too.
function touch(pos, scl, N) {
  const set = new Set(), out = new Uint8Array(N), K = (x, y, z) => ((Math.round(x * 2) + 4096) * 8192 + Math.round(y * 2) + 512) * 8192 + Math.round(z * 2) + 4096;
  for (let i = 0; i < N; i++) if (!scl || scl[i] >= 0.85) set.add(K(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]));
  for (let i = 0; i < N; i++) {
    if (scl && scl[i] < 0.85) continue;
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    out[i] = (set.has(K(x + 1, y, z)) ? 1 : 0) | (set.has(K(x, y + 1, z)) ? 2 : 0) | (set.has(K(x, y, z + 1)) ? 4 : 0) | (set.has(K(x - 1, y, z)) ? 8 : 0) | (y < 0.75 || set.has(K(x, y - 1, z)) ? 16 : 0) | (set.has(K(x, y, z - 1)) ? 32 : 0);
  }
  return out;
}

// Pads a shape to exactly N beads. The beads a shape does not use become the plinth it stands on, so every day stays on stage.
function finish(b, N, o = {}) {
  const a = b.a, M = Math.min(N, a.length / STRIDE);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < M; i++) {
    const p = i * STRIDE;
    if (a[p] < x0) x0 = a[p]; if (a[p] > x1) x1 = a[p];
    if (a[p + 1] < y0) y0 = a[p + 1]; if (a[p + 1] > y1) y1 = a[p + 1];
    if (a[p + 2] < z0) z0 = a[p + 2]; if (a[p + 2] > z1) z1 = a[p + 2];
  }
  const extras = N - M, base = [];
  let lift = 0, tuck = 1e9;
  if (extras > 0) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    let rem = extras, front = z1 + 3;
    if (extras >= N * 0.05 && !o.strip) {
      // the stepped plinth: search tiers, width and depth for the footprint nearest the shape's own that leaves the fewest beads over
      const asp = o.aspect || 1.45, st = 2, sw = Math.ceil(x1 - x0 + 1), sd = Math.ceil(z1 - z0 + 1), want = o.plinthW || Math.max(sw + 5, sw * 1.2);
      const capOf = (W, D, T) => { let s = 0; for (let l = 0; l < T; l++) s += (W - 2 * st * l) * (D - 2 * st * l); return s; };
      let pick = null;
      for (let T = 1; T <= 5; T++) {
        const grow = 2 * st * (T - 1), Dmin = sd + 1 + grow;
        for (let W = sw + 1 + grow; W <= 160; W++) {
          const D0 = Math.max(Dmin, Math.round(W / asp));
          if (capOf(W, Dmin, T) > extras) break;
          for (let D = Math.max(Dmin, D0 - 6); D <= D0 + 3; D++) {
            const c = capOf(W, D, T);
            if (c > extras) break;
            const score = Math.abs(W - want) + (extras - c) * 0.2 + Math.abs(D - D0) * 0.35;
            if (!pick || score < pick.score) pick = { W, D, T, score };
          }
        }
      }
      if (pick) for (let l = 0; l < pick.T; l++) {
        const w = pick.W - 2 * st * l, d = pick.D - 2 * st * l;
        for (let r = 0; r < d; r++) for (let c = 0; c < w; c++) base.push(cx - (w - 1) / 2 + c, l + 0.5, cz - (d - 1) / 2 + r);
        rem -= w * d; lift = l + 1;
        if (l === 0) front = cz + (d - 1) / 2 + 2;
      }
    }
    // a handful of beads left over would only look like a stray mark: they wait inside the shape
    if (rem > 0 && rem < 24 && M > rem) { tuck = base.length / 3; for (let k = 0; k < rem; k++) { const p = Math.floor(((k + 0.5) * M) / rem) * STRIDE; base.push(a[p], a[p + 1] + lift, a[p + 2]); } rem = 0; }
    // whatever does not fill a tier lies in front as a baseline
    const fw = Math.max(10, Math.round(x1 - x0) + 5), rows = Math.ceil(rem / fw);
    for (let k = 0; k < rem; k++) {
      const r = Math.floor(k / fw), c = k % fw, rowN = r === rows - 1 ? rem - r * fw : fw;
      base.push(cx - (rowN - 1) / 2 + c, 0.5, front + r);
    }
  }
  const order = new Array(M);
  for (let i = 0; i < M; i++) order[i] = i;
  if (o.sort !== 'none') order.sort((p, q) => (a[p * STRIDE + 1] - a[q * STRIDE + 1]) || (a[p * STRIDE] - a[q * STRIDE]) || (a[p * STRIDE + 2] - a[q * STRIDE + 2]));
  const pos = new Float32Array(N * 3), altA = new Float32Array(N * 3), tag = new Uint8Array(N), grp = new Int16Array(N), scl = new Float32Array(N), jit = new Float32Array(N), mulA = new Float32Array(N);
  const nb = base.length / 3;
  let anyAlt = false, anyMul = nb > 0;
  for (let i = 0; i < nb; i++) {
    pos[i * 3] = altA[i * 3] = base[i * 3]; pos[i * 3 + 1] = altA[i * 3 + 1] = base[i * 3 + 1]; pos[i * 3 + 2] = altA[i * 3 + 2] = base[i * 3 + 2];
    tag[i] = PLINTH; grp[i] = -1; scl[i] = i >= tuck ? 0.4 : 0.95;
  }
  for (let j = 0; j < M; j++) {
    const p = order[j] * STRIDE, i = nb + j;
    pos[i * 3] = a[p]; pos[i * 3 + 1] = a[p + 1] + lift; pos[i * 3 + 2] = a[p + 2];
    tag[i] = a[p + 3]; grp[i] = a[p + 4]; scl[i] = a[p + 5]; mulA[i] = a[p + 6]; jit[i] = a[p + 7];
    altA[i * 3] = a[p + 8]; altA[i * 3 + 1] = a[p + 9] + lift; altA[i * 3 + 2] = a[p + 10];
    if (a[p + 11]) anyAlt = true;
    if (a[p + 6] !== 1) anyMul = true;
  }
  const c = o.c ? [o.c[0], o.c[1], o.c[2]] : [(x0 + x1) / 2, (y0 + y1) / 2 + lift, (z0 + z1) / 2];
  const anchors = o.anchors || {};
  for (const k in anchors) anchors[k].p[1] += lift;
  return {
    pos, alt: anyAlt ? altA : null, tag, grp, scl, jit, mul: o.spin && anyMul ? mulA : null,
    occ: touch(pos, scl, N), occ2: anyAlt ? touch(altA, null, N) : null,
    c, lift, anchors, marks: o.marks || [],
    spin: o.spin || 0, axis: o.axis || 'y', pivot: o.pivot ? [o.pivot[0], o.pivot[1] + lift, o.pivot[2]] : c,
    altFn: o.altFn || null, altScl: o.altScl || 0, altNow: 0, ang: 0, easeIn: 0, hover: -1, sel: null, pick: !!o.pick, push: o.push == null ? 0.9 : o.push, reach: o.reach || 3.4,
    dim: !!o.dim, solo: !!o.solo, calm: !!o.calm, used: M, spare: extras,
  };
}

// hero: every day so far, laid into one block: bead by bead, row by row, layer on layer. The bead of today is the last one laid.
function fBlock(N) {
  const b = builder(), S = 15, h = (S - 1) / 2;
  for (let i = 0, y = 0; i < N; y++) for (let z = 0; z < S && i < N; z++) for (let x = 0; x < S && i < N; x++, i++) b.add(x - h, y + 0.5, z - h, BASE, 0);
  return finish(b, N, { sort: 'none', spin: 0.12, pick: true, push: 0.65, reach: 4.8, calm: true });
}

// about: the same block pulled apart into six slabs, one for each domain
function fStrata(N) {
  const b = builder(), S = 15, h = 7, anchors = {};
  for (let i = 0, y = 0; i < N; y++) for (let z = 0; z < S && i < N; z++) for (let x = 0; x < S && i < N; x++, i++) {
    const k = Math.min(5, Math.floor(y / 3)), odd = k % 2;
    b.add(x - h + (odd ? 1.9 : -1.9), y + k * 2.9 + 0.5, z - h + (odd ? -1.5 : 1.5), BASE, k);
  }
  for (let k = 0; k < 6; k++) anchors['strata.' + k] = { p: [(k % 2 ? 1.9 : -1.9) + h + 1.6, Math.min(k * 5.9 + 1.5, (N / (S * S)) + k * 2.9 - 0.4), (k % 2 ? -1.5 : 1.5) - h - 1], size: 1.25, align: 'left', wide: 8, grp: k };
  return finish(b, N, { sort: 'none', anchors });
}

/* The places of the career, set on the lattice. y = 0 is the first layer of a place. A cell is [x, y, z, tone, size]: tone 0 is the body
   (it takes the colour of the employer on stage), tone 1 the trim. s is the size of the place: it grows with the days of the stay. */
const box = (c, x0, y0, z0, w, h, d, tone = 0) => { for (let y = 0; y < h; y++) for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) c.push([x0 + x, y0 + y, z0 + z, typeof tone === 'function' ? tone(x, y, z) : tone]); };
const disc = (c, y, r, tone = 0) => { const R = Math.ceil(r), r2 = r * r; for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) if (x * x + z * z <= r2) c.push([x, y, z, tone]); };
const PLACES = {
  // a laboratory: a flask, half full
  lab(s) {
    const c = [], Rb = 2.2 * s + 0.75, Rn = Math.max(0.5, 0.62 * s), hb = Math.max(3, Math.round(2.7 * s)), hn = Math.max(2, Math.round(1.3 * s)), fill = Math.ceil(hb * 0.5);
    for (let y = 0; y < hb; y++) disc(c, y, y === 0 && hb > 3 ? Rb - 0.45 : Rn + (Rb - Rn) * Math.pow(1 - y / hb, 0.9), y < fill ? 0 : 1);
    for (let y = 0; y < hn; y++) disc(c, hb + y, Rn, 1);
    disc(c, hb + hn, Rn + 0.55, 1);
    return c;
  },
  // an exchange: the front of a house of money
  bank(s) {
    const c = [], cw = s >= 2.4 ? 2 : 1, nc = s < 1.25 ? 4 : s < 2 ? 5 : 6, pitch = cw + (s >= 1.5 ? 2 : 1), mg = s >= 1.1 ? 1 : 0;
    const W = (nc - 1) * pitch + cw + mg * 2, Z = Math.max(2, Math.round(1.9 * s)) + cw - 1, hc = Math.max(3, Math.round(3.3 * s)), porch = Z - cw >= 2 ? 1 : 0, sl = Math.ceil(W / 8);
    box(c, 0, 0, 0, W, 1, Z + 1, 1);
    for (let j = 0; j < nc; j++) box(c, mg + j * pitch, 1, Z - cw, cw, hc, cw, 0);
    box(c, 1, 1, 0, W - 2, hc, Z - cw - porch, 1);
    box(c, 0, hc + 1, 0, W, 1, Z, 0);
    for (let l = 0, w = W - 2; w > 0; l++, w -= 2 * sl) box(c, (W - w) / 2, hc + 2 + l, 0, w, 1, Z, 0);
    return c;
  },
  // a station: a house with a mast on it, and a dome
  air(s) {
    const c = [], W = Math.round(3.6 * s) + 2, D = Math.max(2, Math.round(2.1 * s)), H = Math.max(2, Math.round(1.8 * s)), hm = Math.min(Math.round(3.4 * s) + 2, Math.round(0.9 * s) + 3), mx = Math.max(1, Math.round(W * 0.26)), mz = Math.floor(D / 2), rd = Math.max(1, Math.round(0.9 * s));
    box(c, 0, 0, 0, W, H, D, (x, y, z) => (z === D - 1 && y % 2 === 1 && x % 2 === 1 && x < W - 1 ? 1 : 0));
    box(c, mx, H, mz, 1, hm, 1, 0);
    for (let j = 0, y = H + hm - 2; j < 3 && y > H + 1; j++, y -= 2) for (let d = 1; d <= (j ? 2 : 1); d++) if (mx - d >= 0) c.push([mx - d, y, mz, 1], [mx + d, y, mz, 1]);
    const dx = Math.min(W - 1 - rd, Math.max(mx + 3 + rd, Math.round(W * 0.74)));
    if (dx - rd > mx + 1) for (let y = 0; y <= rd; y++) for (let z = -rd; z <= rd; z++) for (let x = -rd; x <= rd; x++) if (x * x + y * y + z * z <= rd * rd + 0.5 && mz + z >= 0 && mz + z < D) c.push([dx + x, H + y, mz + z, 1]);
    return c;
  },
  // a market: a counter under a striped awning
  shop(s) {
    const c = [], W = 2 * Math.max(2, Math.round(2.1 * s)) + 1, D = Math.max(2, Math.round(1.7 * s)), H = Math.max(3, Math.round(3.3 * s)), hk = Math.max(1, Math.round(H * 0.45));
    box(c, 0, 0, 0, W, H, 1, 1);
    box(c, 0, 0, D - 1, W, hk, 1, 0);
    for (let x = 1; x < W - 1; x += 2) c.push([x, hk, D - 1, 1, 0.72]);
    box(c, 0, hk, D - 1, 1, H - hk, 1, 0); box(c, W - 1, hk, D - 1, 1, H - hk, 1, 0);
    for (let z = 0; z <= D; z++) for (let x = -1; x <= W; x++) c.push([x, H + 1 - Math.round((z * 1.4) / D), z, (x + 1) % 2]);
    return c;
  },
  // a front desk: a window, a sill, and someone who answers
  desk(s) {
    const c = [], W = 2 * Math.max(2, Math.round(2.3 * s)) + 1, H = Math.max(4, Math.round(4.2 * s)), D = Math.max(2, Math.round(1.6 * s));
    const wx = Math.max(1, Math.round(W * 0.22)), ww = W - 2 * wx, wy = Math.max(1, Math.round(H * 0.34)), wh = Math.max(1, H - wy - Math.max(1, Math.round(H * 0.25)));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!(x >= wx && x < wx + ww && y >= wy && y < wy + wh)) c.push([x, y, D - 1, 0]);
    box(c, 0, 0, 0, 1, H, D - 1, 0); box(c, W - 1, 0, 0, 1, H, D - 1, 0);
    box(c, wx - 1, wy - 1, D, ww + 2, 1, 1, 1);
    box(c, 0, H, 0, W, 1, D + 1, 1);
    c.push([(W - 1) / 2, wy, D - 2, 1]);
    return c;
  },
};
// the largest place of a kind that the days of a stay can build
const PLACED = new Map();
function placeFor(cat, n) {
  const key = cat + ':' + n, make = PLACES[cat] || PLACES.desk;
  if (PLACED.has(key)) return PLACED.get(key);
  let best = [], s = 0.7;
  for (; s <= 6; s += 0.1) { const c = make(s); if (c.length > n) break; best = c; }
  for (let f = s - 0.08; f < s - 0.005; f += 0.02) { const c = make(f); if (c.length <= n && c.length >= best.length) best = c; }
  PLACED.set(key, best);
  return best;
}

// experience: a street. Every employer has a place on it, built from the days of the stay, in order of time. The days between two jobs lie on the ground between two places.
function fStreet(N, spans, mobile) {
  const b = builder(), anchors = {}, marks = [], GAP = 4, FRONT = 2, n = spans.length;
  const want = spans.map((sp) => Math.max(0, Math.round(sp.days || 0))), gaps = spans.map((sp) => Math.max(0, Math.round(sp.gap || 0)));
  const all = want.reduce((s, v) => s + v, 0) + gaps.reduce((s, v) => s + v, 0), fit = all > N ? N / all : 1;
  const P = spans.map((sp, k) => {
    const days = Math.floor(want[k] * fit), cells = !sp.lot && days >= 40 ? placeFor(sp.cat, days) : [];
    if (!cells.length) return { k, days, cells, lot: true, w: 9, d: 7, top: days ? 1 : 0, rem: 0, foot: 0, rows: 0 };
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y1 = 0;
    for (const c of cells) { if (c[0] < x0) x0 = c[0]; if (c[0] > x1) x1 = c[0]; if (c[2] < z0) z0 = c[2]; if (c[2] > z1) z1 = c[2]; if (c[1] > y1) y1 = c[1]; }
    const w = x1 - x0 + 1, d = z1 - z0 + 1;
    // what a place has no use for lies under it as a footing, and before it as a yard
    let rem = days - cells.length, foot = 0;
    while (rem >= w * d && foot < 2) { rem -= w * d; foot++; }
    cells.sort((p, q) => p[1] - q[1] || p[2] - q[2] || p[0] - q[0]);
    return { k, days, cells, lot: false, w, d, x0, z1, top: y1 + 1 + foot, rem, foot, rows: Math.ceil(rem / w) };
  });
  // the street runs from the oldest employer on the left to the newest on the right; the spans come newest first
  const yards = [];
  let x = 0;
  for (let k = n - 1; k >= 0; k--) {
    const g = Math.floor(gaps[k] * fit);
    if (g > 0) { const gw = clamp(Math.ceil(Math.sqrt(g) * 1.3), 3, 16); yards.push({ x: x + gw / 2, w: gw, n: g }); x += gw + GAP; }
    P[k].cx = x + P[k].w / 2; x += P[k].w + GAP;
  }
  const half = (x - GAP) / 2, rowsMax = P.reduce((m, p) => Math.max(m, p.rows), 0), zLine = FRONT + rowsMax + 2.4, dMax = P.reduce((m, p) => Math.max(m, p.d), 0), topMax = P.reduce((m, p) => Math.max(m, p.top), 0), wMax = P.reduce((m, p) => Math.max(m, p.w), 0);
  for (const y of yards) { const rows = Math.ceil(y.n / y.w); for (let j = 0; j < y.n; j++) { const r = Math.floor(j / y.w), c = j % y.w, rowN = r === rows - 1 ? y.n - r * y.w : y.w; b.add(y.x - half - (rowN - 1) / 2 + c, 0.28, FRONT - 3 + r - (rows - 1) / 2, PLINTH, -1, 0.55); } }
  for (let k = n - 1; k >= 0; k--) {
    const p = P[k], sp = spans[k], cx = (p.cx -= half), now = sp.kind === 'now';
    let last = -1;
    if (p.lot) {
      // no place yet: the ground is marked out, and the days so far lie in it
      const side = Math.max(1, Math.ceil(Math.sqrt(p.days)));
      for (let j = 0; j < p.days; j++) last = b.add(cx - (side - 1) / 2 + (j % side), 0.5, FRONT - 3 - (side - 1) / 2 + Math.floor(j / side), BASE, k);
      marks.push({ id: 'lot.' + k, p: [cx, 0.05, FRONT - 3], w: 9, hgt: 7, grp: k });
      anchors['sky.' + k] = { p: [cx, p.days ? 4.4 : 2.6, FRONT - 3], size: mobile ? 1.5 : 1.7, grp: k };
    } else {
      for (let l = 0; l < p.foot; l++) for (let z = 0; z < p.d; z++) for (let c = 0; c < p.w; c++) b.add(cx - (p.w - 1) / 2 + c, l + 0.5, FRONT - p.d + 1 + z, PLINTH, k, 0.95);
      for (let j = 0; j < p.rem; j++) { const r = Math.floor(j / p.w), c = j % p.w, rowN = r === p.rows - 1 ? p.rem - r * p.w : p.w; b.add(cx - (rowN - 1) / 2 + c, 0.5, FRONT + 1 + r, PLINTH, k, 0.95); }
      const ox = cx - (p.x0 + (p.w - 1) / 2), oz = FRONT - p.z1;
      for (const c of p.cells) last = b.add(ox + c[0], c[1] + p.foot + 0.5, oz + c[2], c[3] ? SOFT : BASE, k, c[4] || 1);
      anchors['sky.' + k] = { p: [cx, p.top + (now ? 3.4 : 1.5), FRONT - (p.d - 1) / 2], size: mobile ? 1.5 : 1.7, grp: k };
    }
    // the day of today is over the place it is built in
    if (now && last >= 0) { b.a[last + 1] += 1.8; b.a[last + 9] += 1.8; b.a[last + 7] = 0.09; }
    anchors['yr.' + k] = { kind: 'decal', p: [cx, 0.06, zLine], w: clamp(p.w - 1, 5, 8), hgt: 2 };
  }
  const F = finish(b, N, { sort: 'none', anchors, marks, pick: true, push: 0.45, solo: true, strip: true });
  // every stop sees the street at one scale: the window is as wide on every employer, so the places can be compared while the camera moves along them
  const win = mobile ? Math.max(9, wMax / 2 + 1.5) : 25;
  return Object.assign(F, { plots: P, half, extent(s, eat) {
    const p = P[s.focus] || { cx: 0 };
    eat(p.cx - win, 0, FRONT - dMax, 0); eat(p.cx + win, 0, FRONT - dMax, 0); eat(p.cx - win, topMax + 5.4, FRONT - dMax / 2, 0); eat(p.cx + win, topMax + 5.4, FRONT - dMax / 2, 0); eat(p.cx - win, 0, zLine + 1.4, 0); eat(p.cx + win, 0, zLine + 1.4, 0);
  } });
}

// most recent work: raw data comes in as a cloud, passes the de-identification gate, is arranged, split into six standard domains and leaves as one block
function fPipeline(N, mobile) {
  const b = builder(), R = mulberry(7), anchors = {}, q = (f) => Math.floor(N * f);
  for (let x = -46; x <= 46; x++) for (let z = -2; z <= 2; z++) b.add(x, 0.5, z, PLINTH, -1, 0.95);
  for (let y = 1; y <= 11; y++) for (const z of [-7, -6, 6, 7]) for (const x of [-19, -18]) b.add(x, y + 0.5, z, SOFT, 1);
  for (let z = -7; z <= 7; z++) for (const x of [-19, -18]) for (const y of [12, 13]) b.add(x, y + 0.5, z, SOFT, 1);
  for (let x = -27; x <= -10; x++) for (let z = -4; z <= 4; z++) for (let y = 1; y <= 3; y++) {
    if (R() < 0.5) continue;
    const before = x < -19;
    b.add(x + (before ? (R() - 0.5) * 0.5 : 0), y + 0.5 + (before ? R() * 0.9 : 0), z + (before ? (R() - 0.5) * 0.5 : 0), !before && R() < 0.36 ? DARK : BASE, 1, before ? 0.6 + R() * 0.4 : 0.92, 1, before ? 0.14 : 0.02);
  }
  const c2 = q(0.17);
  for (let k = 0, y = 1; k < c2; y++) for (let z = -5; z <= 5 && k < c2; z++) for (let x = -7; x <= 7 && k < c2; x++, k++) b.add(x, y + 0.5, z, BASE, 2);
  const c3 = Math.floor(q(0.22) / 6);
  for (let d = 0; d < 6; d++) {
    const cx = 12.5 + (d % 3) * 6, cz = d < 3 ? -4 : 4;
    for (let k = 0, y = 1; k < c3; y++) for (let z = 0; z < 4 && k < c3; z++) for (let x = 0; x < 4 && k < c3; x++, k++) b.add(cx + x - 1.5, y + 0.5, cz + z - 1.5, BASE, 3);
  }
  const c4 = q(0.13);
  for (let k = 0, y = 1; k < c4; y++) for (let z = -4; z < 4 && k < c4; z++) for (let x = 0; x < 8 && k < c4; x++, k++) b.add(33.5 + x, y + 0.5, z + 0.5, ACCENT, 4);
  const left = N - b.count;
  for (let k = 0; k < left; k++) {
    const th = R() * TAU, ph = Math.acos(2 * R() - 1), rr = Math.cbrt(R());
    b.add(-37 + 7.5 * rr * Math.sin(ph) * Math.cos(th), 9.5 + 6 * rr * Math.cos(ph), 6.5 * rr * Math.sin(ph) * Math.sin(th), BASE, 0, 0.45 + R() * 0.85, 1, 0.3 + R() * 0.55);
  }
  const ls = mobile ? 2.2 : 2.0;
  [[-37, 18.6], [-18.5, 16], [0, mobile ? 12.5 : 8.6], [18.5, 14.4], [37, 12.4]].forEach(([x, y], k) => { anchors['pipe.' + k] = { p: [x, y, 0], size: ls, lean: !!mobile }; });
  return Object.assign(finish(b, N, { anchors, c: [0, 6, 0] }), { X: [-37, -18.5, 0, 18.5, 37], colHalf: 0 });
}

// the result that matters most at the last job: zero
function fZero(N) {
  const b = builder();
  for (let z = 0; z < 5; z++) for (let y = 0; y <= 33; y++) for (let x = -12; x <= 12; x++) {
    const yy = y - 16.5, out = (x * x) / (12.6 * 12.6) + (yy * yy) / (17.2 * 17.2), inn = (x * x) / (6.4 * 6.4) + (yy * yy) / (11 * 11);
    if (out <= 1 && inn > 1) b.add(x, y + 0.5, z - 2, ACCENT, 0);
  }
  return finish(b, N);
}

// query times before and after, to scale: every bar holds the same number of beads for a second
function fPerf(N, rows, after, mobile) {
  const b = builder(), anchors = {}, sum = rows.reduce((s, r) => s + r[0], 0), per = Math.min(16, Math.floor((N * 0.975) / sum)), gap = 12, span = (rows.length - 1) * gap + 8;
  const bars = [];
  rows.forEach((r, j) => {
    const cnt = Math.max(1, Math.round((after ? r[1] : r[0]) * per)), cx = (j - (rows.length - 1) / 2) * gap, side = cnt < 64 ? Math.ceil(Math.sqrt(cnt)) : 8;
    let top = 0;
    for (let k = 0, y = 0; k < cnt; y++) for (let z = 0; z < side && k < cnt; z++) for (let x = 0; x < side && k < cnt; x++, k++) { bars.push([cx + x - (side - 1) / 2, y + 0.5, z - (side - 1) / 2, j]); top = y + 1; }
    anchors[(after ? 'perfB.' : 'perfA.') + j] = { p: [cx, top + 1.2, 0], size: 1.9, grp: j, lean: true };
  });
  // On a phone the bars are seen along their row, and a label is wider than the step from bar to bar: a label that would lie on the one before it stands above it.
  if (mobile) { let prev = -1e9; rows.forEach((r, j) => { const a = anchors[(after ? 'perfB.' : 'perfA.') + j], rise = 0.176 * a.p[0]; let sy = 0.978 * a.p[1] + rise; if (Math.abs(sy - prev) < 4.5) { sy = prev + 4.5; a.p[1] = (sy - rise) / 0.978; } prev = sy; }); }
  // what the bars no longer need becomes the floor they stand on
  const left = N - bars.length, W = span, D = Math.max(1, Math.min(26, Math.floor(left / W / 3))), layers = D > 0 ? Math.floor(left / (W * D)) : 0;
  let lift = 0;
  if (after && layers > 0) {
    for (let y = 0; y < layers; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) b.add(x - (W - 1) / 2, y + 0.5, z - (D - 1) / 2, PLINTH, -1, 0.95);
    lift = layers;
    for (const k in anchors) anchors[k].p[1] += lift;
  }
  for (const p of bars) b.add(p[0], p[1] + lift, p[2], after ? ACCENT : BASE, p[3]);
  return finish(b, N, { anchors, strip: true, pick: true, push: 0.4 });
}

// how the work is run: instruction, build, independent check, end-to-end test, with a person at the centre who decides
function fLoop(N, steps) {
  const b = builder(), anchors = {}, R0 = 17, ring = 108;
  for (let k = 0; k < ring; k++) { const a = (k / ring) * TAU; for (let r = -1.5; r <= 1.5; r++) for (let y = 0; y < 3; y++) b.add(Math.cos(a) * (R0 + r), 3.5 + y, Math.sin(a) * (R0 + r), SOFT, -1, 0.72, 1); }
  for (let j = 0; j < steps; j++) {
    const a = rad(-135 + (360 / steps) * j), cx = Math.round(Math.cos(a) * R0), cz = Math.round(Math.sin(a) * R0);
    for (let y = 0; y < 6; y++) for (let z = 0; z < 6; z++) for (let x = 0; x < 6; x++) b.add(cx + x - 2.5, y + 1.5, cz + z - 2.5, BASE, j, 1, 0);
    anchors['loop.' + j] = { p: [cx, 8.6, cz], size: 1.6, grp: j };
  }
  for (let y = 0; y < 5; y++) for (let z = 0; z < 5; z++) for (let x = 0; x < 5; x++) b.add(x - 2, y + 1.5, z - 2, ACCENT, 99, 1, 0);
  anchors['loop.c'] = { p: [0, 7.6, 0], size: 1.35, grp: 99 };
  // the days left over are the round floor it runs on
  const left = N - b.count, cells = [];
  for (let z = -30; z <= 30; z++) for (let x = -30; x <= 30; x++) cells.push([x, z, x * x + z * z]);
  cells.sort((p, q) => p[2] - q[2]);
  for (let k = 0; k < left; k++) { const c = cells[k % cells.length]; b.add(c[0], 0.5, c[1], PLINTH, -1, 0.95, 0); }
  return finish(b, N, { anchors, spin: -0.4, strip: true });
}

// selected work 1: sixty gigabytes pressed into a hundred megabytes
function fCompress(N) {
  const b = builder(), S = 13, g = 2.3, h = (S - 1) / 2;
  for (let y = 0; y < S; y++) for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) { const o = b.add((x - h) * g, y * g + 0.5, (z - h) * g, BASE, 0, 0.7, 1, 0.05); b.alt(o, x - h, y + 0.5, z - h); }
  const anchors = { 'cmp.a': { p: [0, S * g + 1.4, 0], size: 2.3 }, 'cmp.b': { p: [0, S + 1.8, 0], size: 2.3 } };
  return Object.assign(finish(b, N, { anchors, aspect: 1, altScl: 1, altFn: (t) => { const u = (t % 7.6) / 7.6; return smooth(0.16, 0.34, u) - smooth(0.74, 0.92, u); } }), { labelOn: (id, F) => (id === 'cmp.a' ? F.altNow < 0.3 : id === 'cmp.b' ? F.altNow > 0.7 : true) });
}

// selected work 2: a strand of RNA
function fHelix(N) {
  const b = builder(), R0 = 8, H = 46, turns = 2.2, steps = 110;
  for (let s = 0; s < steps; s++) {
    const t = s / (steps - 1), a = t * turns * TAU, y = 1.5 + t * H;
    for (let q = 0; q < 2; q++) for (let k = 0; k < 6; k++) { const rr = R0 + (k % 3) - 1, an = a + q * Math.PI; b.add(Math.cos(an) * rr, y + (k > 2 ? 0.5 : -0.5), Math.sin(an) * rr, q ? ACCENT : BASE, q, 0.92, 1); }
    if (s % 4 === 2) for (let k = -6; k <= 6; k++) b.add(Math.cos(a) * k, y, Math.sin(a) * k, SOFT, 2, 0.55, 1);
  }
  return finish(b, N, { spin: 0.32, aspect: 1, pivot: [0, 0, 0] });
}

// selected work 3: the open FTP door replaced by a locked web system
function fLock(N) {
  const b = builder();
  for (let z = -3; z <= 3; z++) for (let y = 0; y <= 16; y++) for (let x = -11; x <= 11; x++) {
    if (Math.abs(x) === 11 && (y === 0 || y === 16)) continue;
    const ky = y - 10;
    if (x * x + ky * ky < 7.6 || (Math.abs(x) <= 1 && y >= 3 && y < 10)) continue;
    b.add(x, y + 0.5, z, BASE, 0);
  }
  for (let z = -1; z <= 1; z++) for (let y = 17; y <= 28; y++) for (let x = -10; x <= 10; x++) { const r = Math.hypot(x, y - 17); if (r <= 9.7 && r >= 6.3) b.add(x, y + 0.5, z, ACCENT, 1); }
  return finish(b, N);
}

// selected work 4: a search that took five minutes now takes a second
function fClock(N) {
  const b = builder(), cy = 17;
  for (let y = 0; y <= 34; y++) for (let x = -17; x <= 17; x++) {
    const r = Math.hypot(x, y - cy);
    if (r <= 16.6 && r >= 13.5) for (let z = -2; z <= 1; z++) b.add(x, y + 0.5, z, BASE, 0, 1, 0);
    else if (r < 13.5) b.add(x, y + 0.5, -2, PLINTH, 0, 0.96, 0);
  }
  for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; for (const d of [10.6, 11.8]) b.add(Math.sin(a) * d, cy + 0.5 + Math.cos(a) * d, -1, SOFT, 0, 0.8, 0); }
  for (let y = 0; y <= 10; y++) for (let x = 0; x < 2; x++) for (let z = 0; z <= 1; z++) b.add(x - 0.5, cy + 0.5 + y, z, ACCENT, 1, 0.96, 1);
  for (let d = 0; d <= 7; d++) for (let z = 0; z <= 1; z++) for (let w = 0; w < 2; w++) b.add(d * 0.87 + w * 0.5, cy + 0.5 + d * 0.5 - w * 0.87, z, BASE, 2, 0.92, 1 / 12);
  for (let y = -1; y <= 0; y++) for (let x = -1; x <= 0; x++) for (let z = 0; z <= 2; z++) b.add(x + 0.5, cy + 1 + y, z, BASE, 0, 1, 0);
  return finish(b, N, { spin: -1.1, axis: 'z', pivot: [0, cy + 0.5, 0] });
}

// selected work 5: a twenty-year-old desktop system proven to run on the web
function fCode(N) {
  const b = builder();
  const seg = (px, py, ax, ay, bx, by) => { const vx = bx - ax, vy = by - ay, t = clamp(((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy), 0, 1); return Math.hypot(px - ax - vx * t, py - ay - vy * t); };
  for (let z = 0; z < 4; z++) for (let y = 0; y <= 31; y++) for (let x = -31; x <= 31; x++) {
    const ch = Math.min(seg(x, y, -14, 30, -28.5, 15.5), seg(x, y, -28.5, 15.5, -14, 1), seg(x, y, 14, 30, 28.5, 15.5), seg(x, y, 28.5, 15.5, 14, 1)), sl = seg(x, y, 6, 31, -6, 0);
    if (sl <= 2.5) b.add(x, y + 0.5, z - 1.5, ACCENT, 1); else if (ch <= 2.5) b.add(x, y + 0.5, z - 1.5, BASE, 0);
  }
  return finish(b, N, { aspect: 3 });
}

// selected work 6: funding for sun and wind
function fSun(N) {
  const b = builder(), cy = 23;
  for (let z = -2; z <= 2; z++) for (let y = -11; y <= 11; y++) for (let x = -11; x <= 11; x++) if (Math.hypot(x, y) <= 10.6) b.add(x, cy + y + 0.5, z, ACCENT, 0, 1, 0);
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * TAU, ca = Math.cos(a), sa = Math.sin(a), len = k % 2 ? 5 : 8;
    for (let d = 0; d < len; d++) for (let w = -0.5; w <= 0.5; w++) for (let z = -1; z <= 1; z++) b.add(ca * (13.5 + d) - sa * w, cy + 0.5 + sa * (13.5 + d) + ca * w, z, BASE, 1, 0.9, 1);
  }
  return finish(b, N, { spin: 0.22, axis: 'z', pivot: [0, cy + 0.5, 0] });
}

// open source: nine pictograms on three shelves
const ICONS = [
  ['.##.......##.', '.###.....###.', '.###########.', '#############', '#############', '###..###..###', '###..###..###', '#############', '######.######', '####.#.#.####', '.###########.', '..#########..', '....#####....'],
  ['.............', '.....###.....', '.....###.....', '.....###.....', '......#......', '......#......', '..#########..', '..#.......#..', '..#.......#..', '.###.....###.', '.###.....###.', '.###.....###.', '.............'],
  ['##.........##', '##.........##', '..#.......#..', '...#.....#...', '....#####....', '....#####....', '....#####....', '....#####....', '....#####....', '...#.....#...', '..#.......#..', '##.........##', '##.........##'],
  ['..########...', '..#########..', '..##########.', '..##########.', '..##......##.', '..##########.', '..##......##.', '..##########.', '..##......##.', '..##########.', '..##....####.', '..##########.', '..##########.'],
  ['...#######...', '..#.......#..', '.#.........#.', '#.........#.#', '#........##.#', '#.......##..#', '#.#....##...#', '#.##..##....#', '#..####.....#', '#...##......#', '.#.........#.', '..#.......#..', '...#######...'],
  ['########.....', '########.....', '########.....', '########.....', '########.....', '.##..########', '.#...########', '.....########', '.....########', '.....########', '.........##..', '..........#..', '.............'],
  ['#####...#####', '#####...#####', '#...#...#...#', '#...#####...#', '#...#...#...#', '#####...#####', '......#......', '......#......', '....#####....', '....#####....', '....#...#....', '....#...#....', '....#####....'],
  ['.............', '.............', '..#########..', '.###########.', '###.#####.###', '##...###.#.##', '###.#####.###', '#############', '####.....####', '###.......###', '.#.........#.', '.............', '.............'],
  ['.###########.', '#############', '###.#########', '###..########', '###...#######', '###....######', '###.....#####', '###....######', '###...#######', '###..########', '###.#########', '#############', '.###########.'],
];
function fLab(N, count, mobile) {
  const b = builder(), anchors = {}, icons = ICONS.slice(0, count), cell = 18, cellY = 21;
  const total = icons.reduce((s, ic) => s + ic.join('').replace(/\./g, '').length, 0), T = clamp(Math.floor((N * 0.9) / total), 1, 3);
  const rows = Math.ceil(icons.length / 3);
  icons.forEach((ic, k) => {
    const ox = ((k % 3) - 1) * cell, oy = (rows - 1 - Math.floor(k / 3)) * cellY + 3;
    ic.forEach((line, r) => { for (let c = 0; c < line.length; c++) if (line[c] === '#') for (let z = 0; z < T; z++) b.add(ox + c - 6, oy + (ic.length - 1 - r) + 0.5, z - (T - 1) / 2, BASE, k); });
    anchors['lab.' + k] = { p: [ox, oy - 1.6, 1.5], size: 1.5, grp: k, top: true };
  });
  // the days left over become the shelves
  let left = N - b.count;
  for (let d = 0; left > 0 && d < 40; d++) for (let row = 0; row < rows && left > 0; row++) for (let x = -25; x <= 25 && left > 0; x++, left--) b.add(x, row * cellY + 2.5 - Math.floor(d / 4), (d % 4) - 1.5, PLINTH, -1, 0.95);
  return finish(b, N, { anchors, sort: 'none', pick: true, push: 0.6, solo: !!mobile, c: [0, rows * cellY * 0.5 + 1, 0] });
}

// every project as a bar on a calendar: one row for each year, twelve months across
function fArchive(N, arc, years) {
  const b = builder(), anchors = {}, cells = arc.reduce((s, p) => s + p.cells.length, 0), room = N * 0.985, SECS = [[4, 3, 2], [4, 2, 2], [4, 3, 1], [4, 2, 1], [4, 1, 1]];
  // The days the bars do not use are the board they lie on: every month of every year has its place on it.
  const need = (s, withBoard) => cells * s[0] * s[1] * s[2] + (withBoard ? years * 12 * 4 * s[1] : 0);
  const board = SECS.some((s) => need(s, true) <= room), sec = SECS.find((s) => need(s, board) <= room) || SECS[4], up = board ? 1 : 0;
  const occ = new Map(), rowZ = (y) => (y - (years - 1) / 2) * 5;
  if (board) for (let y = 0; y < years; y++) for (let m = 0; m < 12; m++) for (let zw = 0; zw < sec[1]; zw++) for (let xl = 0; xl < 4; xl++) b.add((m - 5.5) * 4 + xl - 1.5, 0.5, rowZ(y) + zw - (sec[1] - 1) / 2, PLINTH, -1, 0.95);
  arc.forEach((p, g) => {
    let lvl = 0;
    while (p.cells.some(([y, m]) => (occ.get(y * 12 + m) || 0) & (1 << lvl))) lvl++;
    for (const [y, m] of p.cells) {
      occ.set(y * 12 + m, (occ.get(y * 12 + m) || 0) | (1 << lvl));
      for (let xl = 0; xl < sec[0]; xl++) for (let zw = 0; zw < sec[1]; zw++) for (let h = 0; h < sec[2]; h++) b.add((m - 5.5) * 4 + xl - 1.5, up + lvl * (sec[2] + 0.4) + h + 0.5, rowZ(y) + zw - (sec[1] - 1) / 2, p.pl ? ACCENT : BASE, g);
    }
  });
  for (let y = 0; y < years; y++) anchors['arc.' + y] = { p: [-26.6, 0.4 + up, rowZ(y)], size: 1.3, align: 'right', wide: 6 };
  return finish(b, N, { anchors, pick: true, push: 0.4, dim: true, strip: true });
}

// the stack: the core of the core is the dome in the middle of a round plate. Round it stand the fields, each a wedge of balls:
// one ball for a tool, the tools of the core light and nearest the middle. The days the balls do not use are the plate: rings of days that go round, the inner ones faster.
const ball = (r, half) => { const c = [], R = Math.ceil(r), r2 = r * r; for (let y = half ? 0 : -R; y <= R; y++) for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) if (x * x + y * y + z * z <= r2) c.push([x, y, z]); return c; };
function fStack(N, fields) {
  // A ball is 3 beads across. In a row the balls are 4.4 apart, the rows 4.2, and a full wedge is 2, 3, 4, 5 balls from the dome out: that leaves a lane between two wedges.
  const b = builder(), anchors = {}, DOME = ball(5, true), BALL = ball(1.5), CAPS = [2, 3, 4, 5], R1 = 9.6, ALONG = 4.4, OUT = 4.2, RIM = R1 + (CAPS.length - 1) * OUT + 2.6, IN = 6.4;
  for (const [x, y, z] of DOME) b.add(x, y + 0.5, z, ACCENT, 0, 1, 0);
  const rowsOf = (n) => { let r = 1; while (r < CAPS.length && CAPS.slice(0, r).reduce((s, v) => s + v, 0) < n) r++; return r; };
  // The places go round from the front. The longest wedges take the places at the front, where a name hangs from the rim; the others stand at the back, with their names over them.
  const n = fields.length, place = fields.map((_, i) => -Math.PI / 2 + (i * TAU) / n).sort((p, q) => Math.sin(p) - Math.sin(q) || Math.cos(q) - Math.cos(p));
  const turn = fields.map((g, k) => [rowsOf(g.length), k]).sort((p, q) => q[0] - p[0] || p[1] - q[1]);
  const first = [];
  let id = 1;
  for (const g of fields) { first.push(id); id += g.length; }
  turn.forEach(([rows, k], slot) => {
    const g = fields[k], mid = place[slot], m = g.length;
    // the rows share the balls in the proportion of their lengths
    const cap = CAPS.slice(0, rows), sum = cap.reduce((s, v) => s + v, 0), cnt = cap.map((v) => Math.floor((m * v) / sum)), rest = cap.map((v, j) => [((m * v) / sum) % 1, j]).sort((p, q) => q[0] - p[0] || p[1] - q[1]);
    for (let q = 0, need = m - cnt.reduce((s, v) => s + v, 0); q < need; q++) cnt[rest[q % rows][1]]++;
    let j = 0;
    cnt.forEach((c, row) => {
      const r = R1 + row * OUT;
      for (let i = 0; i < c; i++, j++) {
        // a ball is turned to the middle, so the balls of a wedge stand the same way to each other in every wedge
        const a = mid + ((i - (c - 1) / 2) * ALONG) / r, ux = Math.cos(a), uz = -Math.sin(a);
        for (const [x, y, z] of BALL) b.add(ux * (r + z) - uz * x, 2.9 + y, uz * (r + z) + ux * x, g[j] ? BASE : SOFT, first[k] + j, 1, 0);
      }
    });
    const cs = Math.cos(mid), sn = Math.sin(mid), ro = R1 + (rows - 1) * OUT + 2.6 * Math.abs(cs);
    anchors['stk.' + k] = sn > 0.01 ? { p: [cs * ro, 6.2, -sn * ro], size: 1.7 } : { p: [cs * (RIM + 0.8), 0.4, -sn * (RIM + 0.8)], size: 1.7, top: true };
  });
  // the plate: rings of days from the dome to the rim, as many beads as are left, shared out by the length of the rings
  const left = Math.max(0, N - b.count), pitch = Math.sqrt((Math.PI * (RIM * RIM - IN * IN)) / Math.max(1, left)), rings = Math.max(1, Math.round((RIM - IN) / pitch)), scl = clamp(pitch * 0.9, 0.3, 0.85), radOf = (q) => IN + ((q + 0.5) * (RIM - IN)) / rings;
  let used = 0, sumR = 0;
  for (let q = 0; q < rings; q++) sumR += radOf(q);
  for (let q = 0; q < rings; q++) {
    const r = radOf(q), cnt = q === rings - 1 ? left - used : Math.min(left - used, Math.round((left * r) / sumR)), speed = Math.pow(IN / r, 1.5);
    for (let i = 0; i < cnt; i++) { const a = ((i + (q % 2) * 0.5) / cnt) * TAU; b.add(Math.cos(a) * r, scl / 2, Math.sin(a) * r, PLINTH, -1, scl, speed); }
    used += cnt;
  }
  return finish(b, N, { anchors, sort: 'none', strip: true, pick: true, push: 0.35, spin: 0.2, pivot: [0, 0, 0], c: [0, 2.5, 0] });
}

// contact: the sign in the middle of the address
function glyphCells(ch, cols, rows) {
  const S = 10, cv = document.createElement('canvas');
  cv.width = cols * S; cv.height = rows * S;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.font = `900 ${rows * S * 0.8}px "Arial Black", "Helvetica Neue", Helvetica, Arial, sans-serif`;
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  const mt = g.measureText(ch), l = mt.actualBoundingBoxLeft, r = mt.actualBoundingBoxRight, as = mt.actualBoundingBoxAscent, de = mt.actualBoundingBoxDescent;
  const k = Math.min((cv.width * 0.97) / Math.max(1, l + r), (cv.height * 0.97) / Math.max(1, as + de));
  g.setTransform(k, 0, 0, k, cv.width / 2, cv.height / 2);
  g.fillText(ch, (l - r) / 2, (as - de) / 2);
  const d = g.getImageData(0, 0, cv.width, cv.height).data, out = [];
  for (let rw = 0; rw < rows; rw++) for (let c = 0; c < cols; c++) {
    let s = 0;
    for (let yy = 2; yy < S; yy += 3) for (let xx = 2; xx < S; xx += 3) s += d[((rw * S + yy) * cv.width + c * S + xx) * 4 + 3];
    if (s / 9 > 118) out.push([c, rows - 1 - rw]);
  }
  return out;
}
function fAt(N) {
  const b = builder(), cols = 33, rows = 33;
  let cells = [];
  try { cells = glyphCells('@', cols, rows); } catch (e) { cells = []; }
  if (cells.length < 90) { cells = []; for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const r = Math.hypot(x - 16, y - 16); if ((r <= 16.4 && r >= 13) || r <= 5) cells.push([x, y]); } }
  const thick = clamp(Math.floor((N * 0.8) / cells.length), 2, 6);
  for (const [c, r] of cells) for (let z = 0; z < thick; z++) b.add(c - (cols - 1) / 2, r + 0.5, z - (thick - 1) / 2, BASE, 0);
  return finish(b, N, { pick: true, push: 1.4 });
}

/* ---------- stops ---------- */
// where the camera stands at each stop. The distance is not here: it is solved from the shape, so the shape fills its frame on any screen.
const WORK = ['compress', 'helix', 'lock', 'clock', 'code', 'sun'];
function defOf(id) {
  const fixed = {
    hero: { form: 'block', theme: 'pine', az: -35, el: 20 },
    about: { form: 'strata', theme: 'pine', az: 32, el: 12 },
    now: { form: 'pipeline', theme: 'pine', az: -18, el: 19, m: { az: -47, el: 30 } },
    flow: { form: 'pipeline', theme: 'pine', lay: 'F', az: 0, el: 15, hide: 'pipe.', cols: true, m: { az: -68, el: 30, hide: '' } },
    zero: { form: 'zero', theme: 'pine', az: 24, el: 9 },
    'perf-a': { form: 'perfA', theme: 'pine', az: -20, el: 11, m: { az: -58, el: 12 } },
    'perf-b': { form: 'perfB', fitAs: 'perfA', theme: 'pine', az: -20, el: 11, m: { az: -58, el: 12, hide: 'perfB.' } },
    loop: { form: 'loop', theme: 'pine', az: -24, el: 34 },
    lab: { form: 'lab', theme: 'pine', az: -12, el: 4 },
    archive: { form: 'archive', theme: 'ivory', az: -28, el: 44 },
    stack: { form: 'stack', theme: 'pine', az: 0, el: 31, m: { el: 42 } },
    contact: { form: 'at', theme: 'ember', az: -22, el: 8 },
  };
  if (fixed[id]) return fixed[id];
  if (id.startsWith('exp-')) return { form: 'street', theme: 'ivory', lay: 'S', az: -13, el: 12, m: { az: -22, el: 14 } };
  if (id.startsWith('work-')) { const k = +id.slice(5); return { form: WORK[k % WORK.length], theme: 'ivory', az: k % 2 ? 24 : -24, el: 9 }; }
  return fixed.hero;
}

// pal: the colours of a bead by what it is — body, plinth, accent, dark, soft
const THEMES = {
  pine: { bg: 0x0d3b32, shade: 0.4, pal: [0xf3ecdd, 0x1f5c4e, 0xff6a2b, 0x06231d, 0xa9c9ba], deco: 0xa9c9ba },
  ivory: { bg: 0xeee8da, shade: 0.24, pal: [0x0f4439, 0xd5ccb6, 0xff6a2b, 0x0a1f1a, 0x5f8f7f], deco: 0x0b2a24 },
  ember: { bg: 0xff6a2b, shade: 0.26, pal: [0xf9f2e3, 0xe9541a, 0x0b2a24, 0x6b2507, 0xffd2b5], deco: 0x0b2a24 },
};
// the part of the screen each layout leaves to the shape, as fractions of the viewport
const LAYOUT = {
  R: { cx: 0.715, cy: 0.53, w: 0.46, h: 0.72 },
  L: { cx: 0.285, cy: 0.53, w: 0.46, h: 0.72 },
  T: { cx: 0.5, cy: 0.68, w: 0.84, h: 0.48 },
  S: { cx: 0.5, cy: 0.66, w: 0.9, h: 0.46 },
  F: { cx: 0.5, cy: 0.66, w: 0.86, h: 0.44 },
  M: { cx: 0.5, cy: 0.315, w: 0.88, h: 0.42 },
};

/* ---------- drawing ---------- */
// A bead is a square that faces the camera. Its normal is found again in every pixel, so it is lit as a ball: no mesh, and round at any size.
const VS_BEAD = `#version 300 es
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 aP;
layout(location=2) in vec4 aC;
layout(location=3) in vec4 aM;
uniform mat4 uVP;
uniform vec3 uR, uU;
out vec2 vQ;
flat out vec4 vP;
flat out vec4 vC;
flat out vec3 vOp;
flat out vec3 vOn;
flat out vec4 vK;
void main(){
  vQ = aQ * 1.06; vP = aP; vC = aC;
  int m = int(aM.x + 0.5);
  vOp = vec3(float(m & 1), float((m >> 1) & 1), float((m >> 2) & 1));
  vOn = vec3(float((m >> 3) & 1), float((m >> 4) & 1), float((m >> 5) & 1));
  vK = vec4(aM.y, cos(aM.z), sin(aM.z), aM.w);
  gl_Position = uVP * vec4(aP.xyz + (uR * vQ.x + uU * vQ.y) * aP.w, 1.0);
}`;
const SHADOW_GLSL = `
uniform vec3 uSc, uSr, uSu, uSd;
uniform highp sampler2DShadow uSh;
vec3 inLight(vec3 p){ vec3 q = p - uSc; return vec3(dot(q, uSr) * 0.5 + 0.5, dot(q, uSu) * 0.5 + 0.5, 0.5 - 0.5 * dot(q, uSd)); }`;
const FS_BEAD = `#version 300 es
precision highp float;
in vec2 vQ;
flat in vec4 vP;
flat in vec4 vC;
flat in vec3 vOp;
flat in vec3 vOn;
flat in vec4 vK;
uniform vec3 uR, uU, uB, uEye, uL, uBg, uLo, uHi;
uniform vec4 uSet;
${SHADOW_GLSL}
out vec4 oC;
void main(){
  float d = length(vQ), a = 1.0;
  // the rim of the ball: by coverage where the picture has samples for it, by a cut where it has not
  if (uSet.y > 0.5) { a = clamp((1.0 - d) / max(fwidth(d), 1e-4) + 0.5, 0.0, 1.0); if (a <= 0.0) discard; }
  else if (d > 1.0) discard;
  vec2 q = vQ / max(d, 1.0);
  vec3 n = uR * q.x + uU * q.y + uB * sqrt(max(0.0, 1.0 - dot(q, q)));
  vec3 p = vP.xyz + n * vP.w, v = normalize(uEye - p);
  // where a bead touches another bead or the ground, less light gets in: the six sides it touches are known from the shape
  vec3 nl = vec3(n.x * vK.y - n.z * vK.z, n.y, n.x * vK.z + n.z * vK.y), up = max(nl, 0.0), dn = max(-nl, 0.0);
  float ao = 1.0 - vK.x * min(dot(vOp, up * up * up) + dot(vOn, dn * dn * dn), 1.0);
  float ndl = max(dot(n, uL), 0.0), sh = 1.0;
  if (uSet.x > 0.5 && ndl > 0.0) { vec3 c = inLight(p + n * 0.09 + uL * 0.06); if (c.x > 0.0 && c.x < 1.0 && c.y > 0.0 && c.y < 1.0) sh = texture(uSh, vec3(c.xy, c.z - 0.0012)); }
  vec3 amb = mix(uLo, uHi, n.y * 0.5 + 0.5);
  vec3 col = vC.rgb * (amb * (0.44 * ao) + vec3(1.0, 0.985, 0.95) * (0.64 * ndl * sh * mix(1.0, ao, 0.4)));
  float sp = pow(max(dot(n, normalize(uL + v)), 0.0), 56.0) * sh, fr = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  col += uHi * (sp * 0.4 + fr * 0.085 * ao) * vK.w;
  col += vC.rgb * vC.a;
  col = mix(col, uBg, clamp((distance(p, uEye) - uSet.z) * uSet.w, 0.0, 1.0) * 0.36);
  oC = vec4(pow(max(col, 0.0), vec3(1.0 / 2.2)), a);
}`;
// what a bead is to the lamp: a disc
const VS_CAST = `#version 300 es
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 aP;
uniform vec3 uSc, uSr, uSu, uSd;
uniform float uRad;
out vec2 vQ;
void main(){ vQ = aQ; vec3 q = aP.xyz - uSc; gl_Position = vec4(vec2(dot(q, uSr), dot(q, uSu)) + aQ * aP.w * uRad, -dot(q, uSd), 1.0); }`;
const FS_CAST = `#version 300 es
precision mediump float;
in vec2 vQ;
void main(){ if (dot(vQ, vQ) > 1.0) discard; }`;
// the ground: the colour of the page, and the shadows of the beads on it
const VS_FLOOR = `#version 300 es
layout(location=0) in vec2 aQ;
out vec2 vN;
void main(){ vN = aQ; gl_Position = vec4(aQ, 0.0, 1.0); }`;
const FS_FLOOR = `#version 300 es
precision highp float;
in vec2 vN;
uniform vec3 uEye, uF, uRt, uUt, uBg;
uniform vec2 uOff;
uniform vec4 uSet;
${SHADOW_GLSL}
out vec4 oC;
void main(){
  vec3 col = uBg, dir = uF + uRt * (vN.x - uOff.x) + uUt * (vN.y - uOff.y);
  if (uSet.x > 0.5 && dir.y < -1e-4) {
    vec3 c = inLight(uEye + dir * (-uEye.y / dir.y));
    float e = min(min(c.x, 1.0 - c.x), min(c.y, 1.0 - c.y));
    if (e > 0.0) {
      float t = uSet.z, z = c.z - 0.0016, k = texture(uSh, vec3(c.xy, z)) * 2.0;
      k += texture(uSh, vec3(c.xy + vec2(t, t * 0.4), z)) + texture(uSh, vec3(c.xy + vec2(-t * 0.4, t), z)) + texture(uSh, vec3(c.xy + vec2(-t, -t * 0.4), z)) + texture(uSh, vec3(c.xy + vec2(t * 0.4, -t), z));
      if (uSet.w > 0.5) { float w = t * 2.1; k += texture(uSh, vec3(c.xy + vec2(w, -w * 0.3), z)) + texture(uSh, vec3(c.xy + vec2(w * 0.3, w), z)) + texture(uSh, vec3(c.xy + vec2(-w, w * 0.3), z)) + texture(uSh, vec3(c.xy + vec2(-w * 0.3, -w), z)); k /= 10.0; } else k /= 6.0;
      col *= 1.0 - uSet.y * (1.0 - k) * smoothstep(0.0, 0.05, e);
    }
  }
  oC = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}`;
// the light around the bead of today
const VS_GLOW = `#version 300 es
layout(location=0) in vec2 aQ;
uniform mat4 uVP;
uniform vec3 uC, uR, uU;
uniform float uS;
out vec2 vQ;
void main(){ vQ = aQ; gl_Position = uVP * vec4(uC + (uR * aQ.x + uU * aQ.y) * uS, 1.0); }`;
const FS_GLOW = `#version 300 es
precision mediump float;
in vec2 vQ;
uniform vec4 uCol;
out vec4 oC;
void main(){ float r = length(vQ), a = (exp(-r * r * 5.2) - 0.006) * smoothstep(0.1, 0.24, r) * uCol.a; if (a <= 0.0) discard; oC = vec4(uCol.rgb * a, a); }`;
const VS_TAG = `#version 300 es
layout(location=0) in vec2 aQ;
uniform mat4 uVP;
uniform vec3 uC, uAx, uAy;
uniform vec2 uOrg;
out vec2 vUv;
void main(){ vec2 q = aQ - uOrg; vUv = vec2(aQ.x, 1.0 - aQ.y); gl_Position = uVP * vec4(uC + uAx * q.x + uAy * q.y, 1.0); }`;
const FS_TAG = `#version 300 es
precision mediump float;
uniform sampler2D uT;
uniform vec4 uTint;
in vec2 vUv;
out vec4 oC;
void main(){ vec4 t = texture(uT, vUv); oC = vec4(t.rgb * uTint.rgb, t.a) * uTint.a; }`;

function program(gl, vs, fs) {
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { const log = gl.getShaderInfoLog(s); gl.deleteShader(s); throw new Error('shader: ' + log); } return s; };
  const p = gl.createProgram(), a = sh(gl.VERTEX_SHADER, vs), b = sh(gl.FRAGMENT_SHADER, fs);
  gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p); gl.deleteShader(a); gl.deleteShader(b);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('program: ' + gl.getProgramInfoLog(p));
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const inf = gl.getActiveUniform(p, i); u[inf.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(p, inf.name); }
  return { p, u };
}
const lin = (hex) => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255].map((c) => Math.pow(c, 2.2));
const srgb = (hex) => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];

export async function createWorld({ canvas, tier = 'mid', mobile = false, data, stops: stopIds, probe = '', onHover = null, onTheme = null }) {
  const N = clamp(Math.round(data.n || 3600), 1200, 9000), FOV = 26, tanF = Math.tan(rad(FOV) / 2), TODAY = N - 1;
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: tier !== 'low', depth: true, stencil: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('no webgl2');
  const bead = program(gl, VS_BEAD, FS_BEAD), cast = program(gl, VS_CAST, FS_CAST), floor = program(gl, VS_FLOOR, FS_FLOOR), glow = program(gl, VS_GLOW, FS_GLOW), tag = program(gl, VS_TAG, FS_TAG);
  const SAMPLES = gl.getParameter(gl.SAMPLES) | 0;
  const buf = (arr) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW); return b; };
  const corners = buf([-1, -1, 1, -1, -1, 1, 1, 1]), unit = buf([0, 0, 1, 0, 0, 1, 1, 1]), big = buf([-1, -1, 3, -1, -1, 3]);
  const one = (b) => { const va = gl.createVertexArray(); gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null); return va; };
  const vaQuad = one(corners), vaUnit = one(unit), vaBig = one(big);
  // every bead, every frame: place and size, colour and light of its own, the sides it touches, the turn of its shape, its gloss
  const INST = new Float32Array(N * 12), ibuf = gl.createBuffer(), vaBead = gl.createVertexArray();
  gl.bindVertexArray(vaBead);
  gl.bindBuffer(gl.ARRAY_BUFFER, corners); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, ibuf); gl.bufferData(gl.ARRAY_BUFFER, INST.byteLength, gl.DYNAMIC_DRAW);
  for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(1 + k); gl.vertexAttribPointer(1 + k, 4, gl.FLOAT, false, 48, k * 16); gl.vertexAttribDivisor(1 + k, 1); }
  gl.bindVertexArray(null);
  // the picture the lamp sees: how far the first bead is, for every direction of its light
  // Without shadows it is one cell, so the beads always have a picture to look into.
  let shadowsOn = tier !== 'low' && probe !== 'noshadow';
  const SHN = !shadowsOn ? 1 : tier === 'high' ? 2048 : 1024, shTex = gl.createTexture(), shFb = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, shTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SHN, SHN, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  gl.bindFramebuffer(gl.FRAMEBUFFER, shFb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shTex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) shadowsOn = false;
  else { gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const anisoExt = gl.getExtension('EXT_texture_filter_anisotropic'), aniso = anisoExt ? Math.min(8, gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 0;

  // themes, in the working colour space of the picture. A sixth colour is for the bead under the pointer.
  const TS = {}, TN = Object.keys(THEMES);
  for (const k of TN) { const t = THEMES[k], pal = t.pal.map(lin); pal.push(pal[BASE].map((c, j) => c * 0.45 + pal[ACCENT][j] * 0.55)); TS[k] = { name: k, bg: lin(t.bg), pal, deco: srgb(t.deco), shade: t.shade, w: k === 'pine' ? 1 : 0, vel: { w: 0 } }; }

  /* shapes and stops */
  let forms = {}, S = [];
  function buildForms() {
    const old = forms, years = Math.max(1, data.years || 11);
    forms = {
      block: fBlock(N), strata: fStrata(N), street: fStreet(N, data.spans, mobile), pipeline: fPipeline(N, mobile), zero: fZero(N),
      perfA: fPerf(N, data.perf, false, mobile), perfB: fPerf(N, data.perf, true, mobile), loop: fLoop(N, data.loop || 4),
      compress: fCompress(N), helix: fHelix(N), lock: fLock(N), clock: fClock(N), code: fCode(N), sun: fSun(N),
      lab: fLab(N, data.lab, mobile), archive: fArchive(N, data.arc, years), stack: fStack(N, data.stack), at: fAt(N),
    };
    for (const k in forms) { forms[k].key = k; if (old[k]) { forms[k].sel = old[k].sel; forms[k].ang = old[k].ang; } }
    S = stopIds.map((st) => {
      const id = st.id || st, d = Object.assign({}, defOf(id)), was = S.find((x) => x.id === id) || {};
      if (mobile && d.m) Object.assign(d, d.m);
      const s = { id, form: forms[d.form], fitForm: forms[d.fitAs || d.form], theme: TS[d.theme], lay: mobile ? 'M' : d.lay || st.lay || 'R', az: rad(d.az), el: rad(d.el), fit: d.fit || 1, hide: d.hide || '', cols: !!d.cols, ax: was.ax || null, box: was.box || null, focus: -1 };
      const k = data.spans.findIndex((x) => x.id === id);
      if (k >= 0) { s.focus = k; s.az += (forms.street.plots[k].cx / Math.max(1, forms.street.half)) * -0.09; }
      return s;
    });
    // Two stops that show one thing before and after a change stand in one frame, at one scale: each is fitted as both.
    for (const s of S) s.mates = S.some((t) => t.fitForm === s.fitForm && t.form !== t.fitForm) ? S.filter((t) => t.fitForm === s.fitForm) : [s];
  }
  buildForms();

  /* labels that stand in the scene */
  const slots = new Map(), FONT = { main: '"Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", sans-serif', num: 'Unbounded, "Pretendard Variable", sans-serif' };
  const texOf = (cv) => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, aniso);
    return tex;
  };
  // A label that floats in the scene is a small dark plate with light text, so it reads over the beads and over any backdrop. A decal is text only and takes the colour of the theme.
  function drawText(lines, plate) {
    const cv = document.createElement('canvas'), g = cv.getContext('2d'), ms = [], px = plate ? 26 : 8, py = plate ? 14 : 5;
    let w = 0, h = 0;
    for (const ln of lines) { g.font = ln.font; const lw = Math.ceil(g.measureText(ln.text).width), lh = Math.ceil(ln.px * 1.24); ms.push([lw, lh]); w = Math.max(w, lw); h += lh; }
    cv.width = Math.max(8, w + px * 2); cv.height = Math.max(8, h + py * 2);
    if (plate) { g.fillStyle = 'rgba(7,33,28,.92)'; g.beginPath(); if (g.roundRect) g.roundRect(0, 0, cv.width, cv.height, 20); else g.rect(0, 0, cv.width, cv.height); g.fill(); }
    g.fillStyle = plate ? '#f6efe0' : '#fff'; g.textBaseline = 'top';
    let y = py;
    lines.forEach((ln, i) => { g.font = ln.font; g.globalAlpha = ln.alpha == null ? 1 : ln.alpha; g.fillText(ln.text, (cv.width - ms[i][0]) / 2, y + ln.px * 0.13); y += ms[i][1]; });
    return { tex: texOf(cv), w: cv.width, h: cv.height };
  }
  // ground that is marked out for a place that is not built yet
  function drawLot(w, h) {
    const U = 40, cv = document.createElement('canvas'), g = cv.getContext('2d');
    cv.width = Math.round(w * U); cv.height = Math.round(h * U);
    g.strokeStyle = '#fff'; g.lineWidth = 5; g.lineCap = 'round'; g.setLineDash([U * 0.42, U * 0.4]);
    g.beginPath(); if (g.roundRect) g.roundRect(6, 6, cv.width - 12, cv.height - 12, U * 0.7); else g.rect(6, 6, cv.width - 12, cv.height - 12); g.stroke();
    return { tex: texOf(cv), w: cv.width, h: cv.height };
  }
  function clearLabels() { for (const s of slots.values()) gl.deleteTexture(s.tex); slots.clear(); }
  function setLabels(texts) {
    clearLabels();
    const k = mobile ? 1.3 : 1, list = [];
    for (const fk in forms) {
      const F = forms[fk];
      for (const id in F.anchors) {
        const an = F.anchors[id], tx = texts[id], decal = an.kind === 'decal';
        if (!tx || !tx.t) continue;
        const lines = String(tx.t).split('\n').map((text) => ({ text, font: `${tx.num ? 700 : 800} 64px ${tx.num ? FONT.num : FONT.main}`, px: 64 }));
        if (tx.s && !(mobile && an.lean)) for (const part of String(tx.s).split('\n')) lines.push({ text: part, font: `600 36px ${FONT.main}`, px: 36, alpha: 0.8 });
        const d = drawText(lines, !decal), sc = decal ? Math.min(an.w / d.w, an.hgt / d.h) : (an.size * k) / 64;
        if (!decal) { an.lw = d.w * sc; an.lh = d.h * sc; }
        list.push([id, { id, tex: d.tex, form: F, an, kind: decal ? 'decal' : 'sprite', grp: an.grp == null ? -1 : an.grp, op: 0, w: d.w * sc, h: d.h * sc, ox: decal ? 0.5 : an.align === 'left' ? 0 : an.align === 'right' ? 1 : 0.5, oy: decal ? 0.5 : an.top ? 1 : an.align ? 0.5 : 0 }]);
      }
      for (const mk of F.marks) { const d = drawLot(mk.w, mk.hgt); list.push([mk.id, { id: mk.id, tex: d.tex, form: F, an: { p: mk.p, kind: 'decal' }, kind: 'decal', grp: -1, op: 0, w: mk.w, h: mk.hgt, ox: 0.5, oy: 0.5 }]); }
    }
    // the text on the ground is drawn first, the plates over it
    list.sort((a, b) => (a[1].kind === 'decal' ? 0 : 1) - (b[1].kind === 'decal' ? 0 : 1));
    for (const [id, s] of list) slots.set(id, s);
    for (let i = 0; i < S.length; i++) poses[i] = pose(S[i]);
    force = true; warm = 2;
  }

  /* camera */
  // seen: how much of the height of the canvas is on the screen. The canvas is as high as the screen is with the bars of the browser away; with the bars out, only its top part is seen.
  let VW = 2, VH = 2, CW = 2, CH = 2, aspect = 1, seen = 1, force = true, dprK = 1, warm = 0;
  // DRIFT: how far the eye sways by itself at rest, to each side
  const DRIFT = 0.02;
  const poses = [], RING = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [Math.cos((k * TAU) / 8), Math.sin((k * TAU) / 8)]);
  // everything a shape can reach: where it stands, where it turns to, where it opens to. A bead adrift reaches up as far as it drifts (when that is much);
  // how far it drifts is given with it, as the fifth value, for the one who must know how far it comes to the sides.
  function outline(F, s, eat) {
    if (F.extent) { F.extent(s, eat); return; }
    const P = F.pos, piv = F.pivot, turnY = F.spin && F.axis === 'y', turnZ = F.spin && F.axis === 'z';
    for (let i = 0; i < N; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], r = 0.5 * F.scl[i], m = F.mul ? F.mul[i] : 1;
      if (turnY && m) { const q = Math.hypot(x - piv[0], z - piv[2]); for (const c of RING) eat(piv[0] + q * c[0], y, piv[2] + q * c[1], r); }
      else if (turnZ && m) { const q = Math.hypot(x - piv[0], y - piv[1]); for (const c of RING) eat(piv[0] + q * c[0], piv[1] + q * c[1], z, r); }
      else eat(x, y + (F.jit[i] > 0.2 ? F.jit[i] : 0), z, r, F.jit[i]);
      if (F.alt) eat(F.alt[i * 3], F.alt[i * 3 + 1], F.alt[i * 3 + 2], 0.5);
    }
  }
  // Solves the camera for a stop: the shape is projected on the camera plane, and the distance and the target are chosen so that its outline fills the frame of the layout.
  function solve(s, hide) {
    // a frame is a part of what is seen of the canvas: its middle and its height are counted from the top of the canvas, over the part that is seen
    const L0 = LAYOUT[s.lay], Lb = s.box ? { cx: s.box.cx, cy: s.box.cy, w: s.box.w || L0.w, h: s.box.h } : L0, Lf = { cx: Lb.cx, cy: Lb.cy * seen, w: Lb.w, h: Lb.h * seen }, ce = Math.cos(s.el), se = Math.sin(s.el), sa = Math.sin(s.az), ca = Math.cos(s.az), F = s.fitForm;
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9, w0 = 1e9, w1 = -1e9;
    const eat = (x, y, z, pad) => {
      const u = x * ca - z * sa, v = -x * se * sa + y * ce - z * se * ca, w = x * ce * sa + y * se + z * ce * ca;
      if (u - pad < u0) u0 = u - pad; if (u + pad > u1) u1 = u + pad; if (v - pad < v0) v0 = v - pad; if (v + pad > v1) v1 = v + pad; if (w - pad < w0) w0 = w - pad; if (w + pad > w1) w1 = w + pad;
    };
    outline(F, s, eat);
    for (const id in F.anchors) {
      const a = F.anchors[id];
      if (a.kind === 'decal' || (hide && id.startsWith(hide))) continue;
      // where one name shows at a time, the name of the stop counts; a stop with no part of its own can show any of them, and all count
      if (a.grp != null && F.solo && s.focus >= 0 && s.focus !== a.grp) continue;
      // a label is part of the outline, with the size its plate was drawn at
      const lw = a.lw || a.wide || 5.2, lh = a.lh || 3.2, y = a.p[1], u = a.p[0] * ca - a.p[2] * sa, v = -a.p[0] * se * sa + y * ce - a.p[2] * se * ca, w = a.p[0] * ce * sa + y * se + a.p[2] * ce * ca;
      const ua = a.align === 'left' ? u : a.align === 'right' ? u - lw : u - lw / 2, va = a.top ? v - lh : a.align ? v - lh / 2 : v;
      u0 = Math.min(u0, ua - 0.8); u1 = Math.max(u1, ua + lw + 0.8); v0 = Math.min(v0, va - 0.6); v1 = Math.max(v1, va + lh + 0.6); w0 = Math.min(w0, w); w1 = Math.max(w1, w);
    }
    const hw = (u1 - u0) / 2, hh = (v1 - v0) / 2, hd = (w1 - w0) / 2, uc = (u0 + u1) / 2, vc = (v0 + v1) / 2, wc = (w0 + w1) / 2;
    let d = Math.max(hh / (tanF * Lf.h), hw / (tanF * aspect * Lf.w)) * s.fit + hd * (F.extent ? 0.3 : 0.6), lined = false;
    let tx = ca * uc - se * sa * vc + ce * sa * wc, ty = ce * vc + se * wc, tz = -sa * uc - se * ca * vc + ce * ca * wc;
    // The columns of text above this shape are measured by the page. The first and the last column of beads are put under the first and the last column of text.
    if (s.ax && s.cols && F.X && !mobile && Math.abs(s.az) < 1e-4) {
      const X = F.X, px = (s.ax[1] - s.ax[0]) / (X[X.length - 1] - X[0]);
      const dc = px > 0.5 ? VH / (2 * px * tanF) : 0;
      // text that starts at the left of its column has the beads start there too
      if (dc >= (hh / (tanF * Lf.h)) * 0.9) { d = dc; tx = X[0] - (s.ax[2] ? F.colHalf || 0 : 0) - (s.ax[0] - Lf.cx * VW) / px; tz = 0; ty = vc / ce; lined = true; }
    }
    return { tx, ty, tz, az: s.az, el: s.el, d, cx: Lf.cx, cy: Lf.cy, r: Math.hypot(hw, hh, hd), lined };
  }
  // What the eye sees of a pose: the box of the shape and of its names on the canvas, as parts of its width and of its height.
  // The outline of solve() is flat. Here a bead near the eye is larger than a far one, as it is drawn.
  function sight(s, p, hide) {
    const ce = Math.cos(p.el), se = Math.sin(p.el), sa = Math.sin(p.az), ca = Math.cos(p.az), k = 1 / (2 * tanF), ex = p.tx + p.d * ce * sa, ey = p.ty + p.d * se, ez = p.tz + p.d * ce * ca, q = [1e9, 1e9, -1e9, -1e9];
    const eat = (x, y, z, r) => {
      const ax = x - ex, ay = y - ey, az = z - ez, dep = -(ax * ce * sa + ay * se + az * ce * ca);
      if (dep < 0.1) return;
      const X = p.cx + ((ax * ca - az * sa) * k) / (aspect * dep), Y = p.cy - ((-ax * sa * se + ay * ce - az * ca * se) * k) / dep, ry = (r * k) / dep, rw = ry / aspect;
      if (X - rw < q[0]) q[0] = X - rw; if (Y - ry < q[1]) q[1] = Y - ry; if (X + rw > q[2]) q[2] = X + rw; if (Y + ry > q[3]) q[3] = Y + ry;
    };
    for (const t of s.mates || [s]) {
      const G = t.form, off = t === s ? hide : t.loose ? '' : t.hide;
      outline(G, t, eat);
      // a shape that reaches under the words of its scene has no names on it
      if (s.bare) continue;
      for (const id in G.anchors) {
        const a = G.anchors[id];
        if (a.kind === 'decal' || (off && id.startsWith(off))) continue;
        if (a.grp != null && G.solo && t.focus >= 0 && t.focus !== a.grp) continue;
        // a name is a plate that faces the eye: its four corners
        const lw = a.lw || a.wide || 5.2, lh = a.lh || 3.2, ox = a.align === 'left' ? 0 : a.align === 'right' ? 1 : 0.5, oy = a.top ? 1 : a.align ? 0.5 : 0;
        for (const qx of [-ox, 1 - ox]) for (const qy of [-oy, 1 - oy]) eat(a.p[0] + ca * lw * qx - se * sa * lh * qy, a.p[1] + ce * lh * qy, a.p[2] - sa * lw * qx - se * ca * lh * qy, 0);
      }
    }
    return q;
  }
  // A frame that the page measured is filled as the eye sees it: the camera comes as near as the frame lets it, and what is seen stands in the middle of the frame.
  function fill(s, p, hide) {
    const b = s.box, cy = b.cy * seen, h = b.h * seen;
    for (let i = 0; i < 6; i++) {
      const q = sight(s, p, hide), k = Math.max((q[2] - q[0]) / b.w, (q[3] - q[1]) / h);
      if (!(k > 0) || !isFinite(k)) return p;
      p.d *= k;
      if (Math.abs(k - 1) < 0.002) break;
    }
    const q = sight(s, p, hide);
    if (q[0] <= q[2]) { p.cx += b.cx - (q[0] + q[2]) / 2; p.cy += cy - (q[1] + q[3]) / 2; }
    return p;
  }
  // A shape that stands under columns of text has no names on it: the text names its columns. Where it cannot be put under them, it has its names.
  function pose(s) {
    let p = solve(s, s.hide);
    s.loose = !!(s.cols && s.hide && !p.lined);
    if (s.loose) p = solve(s, '');
    if (s.box && s.box.fit && !p.lined && !s.fitForm.extent) fill(s, p, s.loose ? '' : s.hide);
    // where the shape may stand while the eye is turned is found when the stop comes on stage
    s.lim = undefined;
    return keep(s, p);
  }
  // The beads of a shape that can stand at the edge of what is seen of it, from whatever side the eye looks: in a row of beads of one size,
  // only the two at its ends. What outline() gives is taken, each place once, and the rows are looked for along the three axes.
  // A bead adrift stands in no row: each one is kept, with how far it drifts. Five values for a bead: its place, its size, its drift.
  function rim(F, s) {
    if (F.rim) return F.rim;
    const once = new Set(), q = (v) => Math.round(v * 16) + 4096, adrift = [];
    let live = [];
    outline(F, s, (x, y, z, r, j) => {
      if (j > 0.05) { adrift.push([x, y, z, r, j]); return; }
      const key = ((q(x) * 8192 + q(y)) * 8192 + q(z)) * 128 + Math.round(r * 40);
      if (!once.has(key)) { once.add(key); live.push([x, y, z, r, 0]); }
    });
    for (const [a, b, c] of [[0, 1, 2], [2, 0, 1], [1, 0, 2]]) {
      const rows = new Map();
      for (const p of live) {
        const key = (q(p[b]) * 8192 + q(p[c])) * 128 + Math.round(p[3] * 40), row = rows.get(key);
        if (!row) rows.set(key, [p, p]); else if (p[a] < row[0][a]) row[0] = p; else if (p[a] > row[1][a]) row[1] = p;
      }
      live = [];
      for (const row of rows.values()) { live.push(row[0]); if (row[1] !== row[0]) live.push(row[1]); }
    }
    live = live.concat(adrift);
    const out = new Float32Array(live.length * 5);
    live.forEach((p, i) => out.set(p, i * 5));
    return (F.rim = out);
  }
  // What the eye sees from a camera of all that a stop can show: its box on the canvas, as parts of the width and of the height.
  // It is sight() over the beads that can stand at an edge, so it can be asked on every frame. Of a street, what stands between the two sides counts.
  // p.lx, p.lz: how far the beads lean with the device for each unit of height, as the frame draws them. p.nx, p.nz: the same for the names, where it is not the same.
  // A bead adrift counts with all the room it drifts in to the left and to the right, so that the box holds it at whatever moment it is drawn:
  // as far as it is adrift along each of the two axes of the ground, and as far as it leans more or less than its place in the outline says,
  // for it stands up to 0.8 of its drift higher or lower than its place (and the outline has it a whole drift higher when that is much).
  function seenBox(s, p) {
    const ce = Math.cos(p.el), se = Math.sin(p.el), sa = Math.sin(p.az), ca = Math.cos(p.az), k = 1 / (2 * tanF), ex = p.tx + p.d * ce * sa, ey = p.ty + p.d * se, ez = p.tz + p.d * ce * ca, q = [1e9, 1e9, -1e9, -1e9], street = !!s.form.extent;
    const lx = p.lx || 0, lz = p.lz || 0, nx = p.nx == null ? lx : p.nx, nz = p.nz == null ? lz : p.nz, up = (y) => (y > 0.5 ? y - 0.5 : 0);
    // across the eye: what a unit of drift along the ground gives, and what a unit of height gives by the lean (to the right if more than 0)
    const side = Math.abs(ca) + Math.abs(sa), ln = lx * ca - lz * sa, hiL = side + 1.8 * Math.max(0, ln), hiR = side + 1.8 * Math.max(0, -ln), lo = side + 0.8 * Math.abs(ln);
    const eat = (x, y, z, r, j) => {
      const ax = x - ex, ay = y - ey, az = z - ez, dep = -(ax * ce * sa + ay * se + az * ce * ca);
      if (dep < 0.1) return;
      const X = p.cx + ((ax * ca - az * sa) * k) / (aspect * dep);
      if (street && (X < 0 || X > 1)) return;
      const Y = p.cy - ((-ax * sa * se + ay * ce - az * ca * se) * k) / dep, ry = (r * k) / dep, rw = ry / aspect, jw = j ? (j * k) / (dep * aspect) : 0;
      const x0 = X - rw - jw * (j > 0.2 ? hiL : lo), x1 = X + rw + jw * (j > 0.2 ? hiR : lo);
      if (x0 < q[0]) q[0] = x0; if (Y - ry < q[1]) q[1] = Y - ry; if (x1 > q[2]) q[2] = x1; if (Y + ry > q[3]) q[3] = Y + ry;
    };
    for (const t of s.mates || [s]) {
      const G = t.form, off = t.loose ? '' : t.hide;
      if (G.extent) { const P = G.pos; for (let i = 0; i < N; i++) if (G.scl[i] > 0.05) { const h = up(P[i * 3 + 1]); eat(P[i * 3] + lx * h, P[i * 3 + 1], P[i * 3 + 2] + lz * h, 0.5 * G.scl[i]); } }
      else { const R = rim(G, t); for (let i = 0; i < R.length; i += 5) { const h = up(R[i + 1]); eat(R[i] + lx * h, R[i + 1], R[i + 2] + lz * h, R[i + 3], R[i + 4]); } }
      if (s.bare) continue;
      for (const id in G.anchors) {
        const a = G.anchors[id];
        if (a.kind === 'decal' || (off && id.startsWith(off))) continue;
        if (a.grp != null && G.solo && t.focus >= 0 && t.focus !== a.grp) continue;
        // a name leans with the device at once; the beads come after it on their springs
        const lw = a.lw || a.wide || 5.2, lh = a.lh || 3.2, ox = a.align === 'left' ? 0 : a.align === 'right' ? 1 : 0.5, oy = a.top ? 1 : a.align ? 0.5 : 0, h = up(a.p[1]), px = a.p[0] + nx * h, pz = a.p[2] + nz * h;
        for (const qx of [-ox, 1 - ox]) for (const qy of [-oy, 1 - oy]) eat(px + ca * lw * qx - se * sa * lh * qy, a.p[1] + ce * lh * qy, pz - sa * lw * qx - se * ca * lh * qy, 0);
      }
    }
    return q;
  }
  // The place a stop keeps its shape in while the hand or the device turns the eye: the place that the page gave it, and where the shape stands at rest.
  // At rest the eye sways a little by itself: where the shape stands at the two ends of that sway is its place too, so a shape that nobody turns is not held.
  function limits(s, p) {
    const b = s.box;
    if (!b) return null;
    // A band has no sides of its own: its shape keeps 8px from the edges of the screen. room: the height of the band, which the shape fills to nine tenths at rest.
    const w = b.w || 1, pad = b.w ? 0 : 8 / VW, hh = b.room || b.h, L = [b.cx - w / 2 + pad, (b.cy - hh / 2) * seen, b.cx + w / 2 - pad, (b.cy + hh / 2) * seen], el = clamp(p.el, 0.03, 1.4);
    for (const d of [0, -DRIFT, DRIFT]) {
      const q = seenBox(s, { tx: p.tx, ty: p.ty, tz: p.tz, az: p.az + d, el, d: p.d, cx: p.cx, cy: p.cy });
      if (q[1] > q[3]) return null;
      L[0] = Math.min(L[0], q[0]); L[1] = Math.min(L[1], q[1]); L[2] = Math.max(L[2], q[2]); L[3] = Math.max(L[3], q[3]);
    }
    return L;
  }
  // The outline of a shape is flat: it does not know that a bead near the eye is drawn lower than a far one. Here the beads are seen from where the eye stands.
  // A shape that would go past the bottom or the top of what is seen of the canvas is moved back, 6px inside. A street is longer than the screen: its part between the two sides counts.
  function keep(s, p) {
    const F = s.form, ce = Math.cos(p.el), se = Math.sin(p.el), sa = Math.sin(p.az), ca = Math.cos(p.az), k = 1 / (2 * tanF), ex = p.tx + p.d * ce * sa, ey = p.ty + p.d * se, ez = p.tz + p.d * ce * ca;
    let y0 = 1e9, y1 = -1e9;
    const eat = (x, y, z, r) => {
      const ax = x - ex, ay = y - ey, az = z - ez, dep = -(ax * ce * sa + ay * se + az * ce * ca);
      if (dep < 0.1) return;
      const X = p.cx + ((ax * ca - az * sa) * k) / (aspect * dep);
      if (X < 0 || X > 1) return;
      const Y = p.cy - ((-ax * sa * se + ay * ce - az * ca * se) * k) / dep, rr = (r * k) / dep;
      if (Y - rr < y0) y0 = Y - rr; if (Y + rr > y1) y1 = Y + rr;
    };
    if (F.extent) { const P = F.pos; for (let i = 0; i < N; i++) if (F.scl[i] > 0.05) eat(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], 0.5 * F.scl[i]); }
    else outline(F, s, eat);
    if (y0 > y1) return p;
    const top = 6 / VH, bot = seen - 6 / VH;
    if (y1 > bot && y0 > top) p.cy -= Math.min(y1 - bot, y0 - top);
    else if (y0 < top && y1 < bot) p.cy += Math.min(top - y0, bot - y1);
    // Nor does a shape go past the left or the right edge of the screen at rest. There the eye sways a little by itself, and a bead adrift drifts:
    // with all of that the shape stays 2px inside, moved back as far as the other side leaves room. Columns of beads stay under their columns of text.
    if (!F.extent && !p.lined) {
      let x0 = 1e9, x1 = -1e9;
      for (const d of [0, -DRIFT, DRIFT]) { const q = seenBox(s, { tx: p.tx, ty: p.ty, tz: p.tz, az: p.az + d, el: clamp(p.el, 0.03, 1.4), d: p.d, cx: p.cx, cy: p.cy }); if (q[0] < x0) x0 = q[0]; if (q[2] > x1) x1 = q[2]; }
      const lft = 2 / VW, rgt = 1 - 2 / VW;
      if (x0 < lft && x1 < rgt) p.cx += Math.min(lft - x0, rgt - x1);
      else if (x1 > rgt && x0 > lft) p.cx -= Math.min(x1 - rgt, x0 - lft);
    }
    return p;
  }
  function resize() {
    const w = Math.max(2, canvas.clientWidth), h = Math.max(2, canvas.clientHeight), cap = (tier === 'high' ? 2 : tier === 'mid' ? 1.5 : 1.25) * dprK, budget = tier === 'high' ? 6.4e6 : tier === 'mid' ? 4.2e6 : 2.6e6;
    let dpr = Math.max(0.75, Math.min(window.devicePixelRatio || 1, cap));
    if (w * h * dpr * dpr > budget) dpr = Math.sqrt(budget / (w * h));
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    CW = cw; CH = ch; VW = w; VH = h; aspect = w / h; seen = clamp((window.innerHeight || h) / h, 0.4, 1);
    poses.length = 0;
    for (const s of S) poses.push(pose(s));
    force = true;
  }
  resize();

  /* state: where every bead is, where it left from, how it is pushed off its place, what colour and size it has now */
  const f3 = () => new Float32Array(N * 3), f1 = () => new Float32Array(N);
  const NOWP = f3(), FROM = f3(), OFF = f3(), OFV = f3(), COL = f3(), SZ = f1(), DL = f1(), ARC = f1(), SWAY = f1(), PH = f1(), RN = f1(), TG = new Uint8Array(N);
  { const R = mulberry(20161201); for (let i = 0; i < N; i++) { DL[i] = (i / N) * 0.26 + R() * 0.14; SWAY[i] = (R() - 0.5) * 5; PH[i] = R() * TAU; RN[i] = R(); } }
  let cur = 0, frac = 0, retAt = -9, flyT = 1.2, time = 0, last = performance.now(), running = true, raf = 0, frames = 0, emaMs = 16, slow = 0, lastHoverKey = '', lastHoverGrp = -1, started = false, moving = 1, arrived = false, first = true, snapNow = false;
  const mot = { x: 0, y: 0, z: 0, s: 0, r: 0, at: -9 }, shk = { x: 0, y: 0, z: 0, s: 0, r: 0, px: 0, py: 0, pz: 0, ps: 0, pr: 0, hit: -9 };
  const ptr = { x: 0, y: 0, on: false, pick: false }, par = { x: 0, y: 0 }, parV = { x: 0, y: 0 }, tilt = { x: 0, y: 0, on: false, sx: 0, sy: 0 }, tiltV = { sx: 0, sy: 0 };
  const cam = { tx: 0, ty: 0, tz: 0, ld: 5, az: 0, el: 0.2, cx: 0.5, cy: 0.5, r: 60 }, camV = { tx: 0, ty: 0, tz: 0, ld: 0, az: 0, el: 0, cx: 0, cy: 0, r: 0 };
  // hold: how far the eye steps back (k, a logarithm) and how far the picture is moved (x, y) to keep a turned shape in its place. turn: how far the eye is turned.
  // holdFrom, holdMix, holdAt: when another stop comes on stage, the hold goes over from the one of the stop before.
  // LEAN: how far the body leans with the device for each unit of height, across and to the eye, at the end of the tilt.
  const hold = { k: 0, x: 0, y: 0 }, holdFrom = { k: 0, x: 0, y: 0 }, turn = [0, 0], LEAN = [0.2, 0.15];
  // altAt: the one of its two shapes at which a form that goes between two is kept (0, 1); null: it goes between them
  let altAt = null, holdMix = 1, holdAt = -1;
  // LEANS: the lean that the beads have now. Each bead comes to the lean of the device on a spring of its own; the softest and the stiffest
  // of those springs are followed here (for each: across, to the eye, and the two speeds), and the others lie between them.
  const LEANS = new Float32Array(8);
  // BAS: the right and the up of the camera, and the lean of the body, as in the last frame
  const VP = new Float32Array(16), BAS = new Float32Array(7), api = { bg: '#0d3b32', theme: 'pine' }, T3 = [0, 0, 0];
  // where a bead belongs in a shape at this moment: its place, opened or closed, turned with the shape, and adrift if it is loose
  function home(F, i, t, out) {
    let x = F.pos[i * 3], y = F.pos[i * 3 + 1], z = F.pos[i * 3 + 2];
    if (F.alt) { const a = F.altNow; x += (F.alt[i * 3] - x) * a; y += (F.alt[i * 3 + 1] - y) * a; z += (F.alt[i * 3 + 2] - z) * a; }
    const j = F.jit[i];
    if (j) { const p = PH[i]; x += Math.sin(t * 0.9 + p) * j; y += Math.sin(t * 0.7 + p * 1.7) * j * 0.8; z += Math.cos(t * 0.8 + p * 1.3) * j; }
    if (F.ang) {
      const m = F.mul ? F.mul[i] : 1;
      if (m) {
        const a = F.ang * m, c = Math.cos(a), s = Math.sin(a), pv = F.pivot;
        if (F.axis === 'y') { const dx = x - pv[0], dz = z - pv[2]; x = pv[0] + dx * c + dz * s; z = pv[2] - dx * s + dz * c; }
        else { const dx = x - pv[0], dy = y - pv[1]; x = pv[0] + dx * c + dy * s; y = pv[1] - dx * s + dy * c; }
      }
    }
    out[0] = x; out[1] = y; out[2] = z;
  }
  // The beads leave for the shape of a stop: each from where it is now, in its own time, on an arc as high as its way is long.
  function launch(dur) {
    const F = S[cur].form, low = /^[STF]$/.test(S[cur].lay) ? 0.4 : 1;
    for (let i = 0; i < N; i++) {
      const i3 = i * 3;
      FROM[i3] = NOWP[i3]; FROM[i3 + 1] = NOWP[i3 + 1]; FROM[i3 + 2] = NOWP[i3 + 2];
      OFF[i3] = OFF[i3 + 1] = OFF[i3 + 2] = 0; OFV[i3] = OFV[i3 + 1] = OFV[i3 + 2] = 0;
      home(F, i, time, T3);
      const dist = Math.hypot(T3[0] - FROM[i3], T3[1] - FROM[i3 + 1], T3[2] - FROM[i3 + 2]);
      ARC[i] = dist < 0.6 ? 0 : Math.min(15, 1.5 + dist * 0.16) * (0.55 + RN[i] * 0.9) * low;
    }
    retAt = time; flyT = dur; arrived = false; F.easeIn = 0;
  }
  function go(k) {
    k = clamp(Math.round(k), 0, S.length - 1);
    if (k === cur && started) return;
    const same = started && S[k].form === S[cur].form;
    cur = k; started = true;
    if (!same) launch(1.3);
  }
  // the first shape: the beads come in from all around and far away
  function begin(k, quiet) {
    cur = clamp(Math.round(k), 0, S.length - 1); started = true;
    const p = poses[cur], F = S[cur].form, R = mulberry(7);
    for (const j of ['tx', 'ty', 'tz', 'az', 'el', 'cx', 'cy', 'r']) { cam[j] = p[j]; camV[j] = 0; }
    cam.ld = Math.log(p.d * 1.22); camV.ld = 0;
    for (let i = 0; i < N; i++) {
      const a = R() * TAU, q = 46 + R() * 80, i3 = i * 3;
      NOWP[i3] = F.c[0] + Math.cos(a) * q; NOWP[i3 + 1] = 6 + R() * 62; NOWP[i3 + 2] = F.c[2] + Math.sin(a) * q;
      SZ[i] = 0; TG[i] = F.tag[i];
      const c = S[cur].theme.pal[F.tag[i]]; COL[i3] = c[0]; COL[i3 + 1] = c[1]; COL[i3 + 2] = c[2];
    }
    for (const n of TN) { TS[n].w = n === S[cur].theme.name ? 1 : 0; TS[n].vel.w = 0; }
    launch(quiet ? 0.05 : first ? 2.4 : 1.3);
    if (!quiet) first = false;
  }
  // what a bead is at a stop: a part that is picked out is the accent, the part under the pointer is lit, and what is not chosen steps back
  function tagOf(F, St, i) {
    if (i === TODAY) return ACCENT;
    const t = F.tag[i], g = F.grp[i];
    if (g < 0) return t;
    if (St.focus >= 0 && F.solo) { if (g === St.focus) return t === BASE ? ACCENT : t; return F.hover === g && t === BASE ? HOVER : t; }
    const sel = F.sel;
    if (sel && sel.size) { if (F.dim) return sel.has(g) ? t : t === PLINTH ? t : PLINTH; if (sel.has(g)) return t === BASE || t === SOFT ? ACCENT : t; }
    if (F.hover === g && !F.calm && (t === BASE || t === SOFT)) return HOVER;
    return t;
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!running && !force) { last = now; return; }
    force = false;
    const snapped = snapNow; snapNow = false;
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now; time += dt; frames++;
    emaMs += (dt * 1000 - emaMs) * 0.05;
    const St = S[cur], F = St.form, dampO = (O, V, k, goal, o) => { const x = o * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), ch = O[k] - goal, tmp = (V[k] + o * ch) * dt; V[k] = (V[k] - o * tmp) * e; O[k] = goal + (ch + tmp) * e; };

    /* what the hand and the device say */
    dampO(par, parV, 'x', ptr.on ? ptr.x : 0, 9); dampO(par, parV, 'y', ptr.on ? ptr.y : 0, 9);
    dampO(tilt, tiltV, 'sx', tilt.on ? tilt.x : 0, 11); dampO(tilt, tiltV, 'sy', tilt.on ? tilt.y : 0, 11);

    /* camera: eases to the pose of the stop, leans a little to the next one as the page moves */
    const pa = poses[cur], nb = poses[clamp(cur + (frac > 0 ? 1 : -1), 0, S.length - 1)], lean = smooth(0.12, 0.5, Math.abs(frac)) * 0.16, mixP = (a, b) => a + (b - a) * lean, oc = 5;
    dampO(cam, camV, 'tx', mixP(pa.tx, nb.tx), oc); dampO(cam, camV, 'ty', mixP(pa.ty, nb.ty), oc); dampO(cam, camV, 'tz', mixP(pa.tz, nb.tz), oc);
    dampO(cam, camV, 'ld', Math.log(pa.d), oc); dampO(cam, camV, 'az', mixP(pa.az, nb.az), oc); dampO(cam, camV, 'el', mixP(pa.el, nb.el), oc);
    dampO(cam, camV, 'cx', pa.cx, oc); dampO(cam, camV, 'cy', pa.cy, oc); dampO(cam, camV, 'r', pa.r, oc);
    const az = cam.az + par.x * 0.1 + tilt.sx * 0.24 + Math.sin(time * 0.17) * DRIFT, el = clamp(cam.el - par.y * 0.05 - tilt.sy * 0.1, 0.03, 1.4), ce = Math.cos(el), se = Math.sin(el), sa = Math.sin(az), ca = Math.cos(az), rr = cam.r;
    // The hand and the device turn the eye about the shape. What is seen of the shape stays in the place that the page gave it:
    // the eye steps back as far as it must, and the picture is moved back into the place. It is worked out for the stop as it stands at rest, so a flight is not held back.
    turn[0] = az - cam.az; turn[1] = el - cam.el;
    let holdK = 0, holdX = 0, holdY = 0;
    // the lean of the device, and how far the two springs have come to it (the beads take the same step below)
    const leanX = ca * tilt.sx * LEAN[0] + sa * tilt.sy * LEAN[1], leanZ = -sa * tilt.sx * LEAN[0] + ca * tilt.sy * LEAN[1];
    for (let j = 0; j < 2; j++) {
      const o = j * 4, ks = 52 + j * 22, kd = 7.5 + j * 3;
      if (snapped) { LEANS[o] = leanX; LEANS[o + 1] = leanZ; LEANS[o + 2] = LEANS[o + 3] = 0; continue; }
      LEANS[o + 2] += ((leanX - LEANS[o]) * ks - LEANS[o + 2] * kd) * dt; LEANS[o + 3] += ((leanZ - LEANS[o + 1]) * ks - LEANS[o + 3] * kd) * dt;
      LEANS[o] += LEANS[o + 2] * dt; LEANS[o + 1] += LEANS[o + 3] * dt;
    }
    if (St.lim === undefined) St.lim = limits(St, pa);
    if (St.lim) {
      const Lm = St.lim, street = !!F.extent, hp = { tx: pa.tx, ty: pa.ty, tz: pa.tz, az: pa.az + turn[0], el: clamp(pa.el + turn[1], 0.03, 1.4), d: pa.d, cx: pa.cx, cy: pa.cy };
      // the body leans with the device, as it is drawn below: the names at once, the beads as far as their springs have come
      hp.nx = leanX; hp.nz = leanZ;
      const two = Math.abs(LEANS[4] - LEANS[0]) + Math.abs(LEANS[5] - LEANS[1]) > 1e-4;
      const box = () => {
        hp.lx = LEANS[0]; hp.lz = LEANS[1];
        const q = seenBox(St, hp);
        if (two) { hp.lx = LEANS[4]; hp.lz = LEANS[5]; const o = seenBox(St, hp); q[0] = Math.min(q[0], o[0]); q[1] = Math.min(q[1], o[1]); q[2] = Math.max(q[2], o[2]); q[3] = Math.max(q[3], o[3]); }
        return q;
      };
      for (let i = 0; i < 3; i++) {
        const q = box();
        if (q[1] > q[3]) break;
        const k = Math.max(street ? 0 : (q[2] - q[0]) / (Lm[2] - Lm[0]), (q[3] - q[1]) / (Lm[3] - Lm[1]));
        if (k > 1.0005 && i < 2) { hp.d *= k; holdK += Math.log(k); continue; }
        if (!street) holdX = q[0] < Lm[0] ? Lm[0] - q[0] : q[2] > Lm[2] ? Lm[2] - q[2] : 0;
        holdY = q[1] < Lm[1] ? Lm[1] - q[1] : q[3] > Lm[3] ? Lm[3] - q[3] : 0;
        break;
      }
    }
    // The hold follows the turn frame by frame: a shape that is turned fast does not leave its place for a moment.
    // Only when another stop comes on stage does it go over from the hold of the stop before, as the flight starts.
    if (snapped || holdAt < 0) holdMix = 1;
    else if (holdAt !== cur) { holdFrom.k = hold.k; holdFrom.x = hold.x; holdFrom.y = hold.y; holdMix = 0; }
    holdAt = cur;
    if (holdMix < 1) holdMix = Math.min(1, holdMix + dt / 0.4);
    { const u = ease(holdMix); hold.k = holdFrom.k + (holdK - holdFrom.k) * u; hold.x = holdFrom.x + (holdX - holdFrom.x) * u; hold.y = holdFrom.y + (holdY - holdFrom.y) * u; }
    const dist = Math.exp(cam.ld + hold.k);
    const ex = cam.tx + dist * ce * sa, ey = cam.ty + dist * se, ez = cam.tz + dist * ce * ca, fx = -ce * sa, fy = -se, fz = -ce * ca, ux = -sa * se, uy = ce, uz = -ca * se, offX = 2 * (cam.cx + hold.x - 0.5), offY = -2 * (cam.cy + hold.y - 0.5);
    const rx = ca, rz = -sa, bx = sa, bz = ca;
    // the lamp stands to the left of the camera and above it; the hand and the device move it, and the shadows with it
    const la = az - 0.95 + par.x * 0.3 + tilt.sx * 0.5, lh = 1.25 - par.y * 0.22 - tilt.sy * 0.3, ll = Math.hypot(1, lh), Lx = Math.sin(la) / ll, Ly = lh / ll, Lz = Math.cos(la) / ll;

    /* theme: the backdrop turns in its own time, however fast the page moves */
    let ws = 0;
    for (const n of TN) { dampO(TS[n], TS[n].vel, 'w', n === St.theme.name ? 1 : 0, 5.4); ws += Math.max(0, TS[n].w); }
    const bg = [0, 0, 0], deco = [0, 0, 0], PAL = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
    let shadeK = 0;
    for (const n of TN) { const t = TS[n], k = Math.max(0, t.w) / (ws || 1); for (let j = 0; j < 3; j++) { bg[j] += t.bg[j] * k; deco[j] += t.deco[j] * k; for (let c = 0; c < 6; c++) PAL[c][j] += t.pal[c][j] * k; } shadeK += t.shade * k; }
    const hexOf = (v) => '#' + v.map((c) => Math.round(Math.pow(c, 1 / 2.2) * 255).toString(16).padStart(2, '0')).join('');
    // end: the colour the backdrop is turning to. The page takes it at once, for what the browser tints around the page.
    const hex = hexOf(bg), name = TS[St.theme.name].w > 0.34 ? St.theme.name : api.theme, end = hexOf(St.theme.bg);
    if (hex !== api.bg || name !== api.theme || end !== api.end) { api.bg = hex; api.theme = name; api.end = end; if (onTheme) onTheme(hex, name, end); }

    /* The device is thrown or turned: the beads stay behind, the more the higher they stand. A quick hand on the pointer stirs them the same way. */
    if (time - mot.at > 0.25) mot.x = mot.y = mot.z = mot.s = mot.r = 0;
    const kS = 1 - Math.exp(-dt * 30), thrown = Math.hypot(mot.x, mot.y, mot.z);
    shk.x += (-mot.x + parV.x * 0.35 - shk.x) * kS; shk.y += (-mot.y - parV.y * 0.25 - shk.y) * kS; shk.z += (-mot.z - shk.z) * kS; shk.s += (-mot.s - shk.s) * kS; shk.r += (-mot.r - shk.r) * kS;
    const jx = clamp((shk.x - shk.px) * 12, -50, 50), jy = clamp((shk.y - shk.py) * 7, -30, 30), jz = clamp((shk.z - shk.pz) * 12, -50, 50), js = clamp((shk.s - shk.ps) * 0.014, -1.6, 1.6), jr = clamp((shk.r - shk.pr) * 0.014, -1.6, 1.6);
    shk.px = shk.x; shk.py = shk.y; shk.pz = shk.z; shk.ps = shk.s; shk.pr = shk.r;
    const kxw = rx * jx + bx * jz, kzw = rz * jx + bz * jz, jolt = Math.abs(jx) + Math.abs(jy) + Math.abs(jz) + Math.abs(js) + Math.abs(jr) > 0.02;
    let pop = 0;
    if (thrown > 15 && time - shk.hit > 0.7) { shk.hit = time; pop = 5; }
    if (api.pop) { pop = Math.max(pop, api.pop); api.pop = 0; }

    /* the shape of the stop: it opens and closes, and it turns once the beads are in it */
    const m = clamp((time - retAt) / flyT, 0, 1), flying = m < 1;
    if (!flying && !arrived) arrived = true;
    if (arrived) F.easeIn = Math.min(1, F.easeIn + dt / 0.8);
    if (F.spin) F.ang += F.spin * dt * ease(F.easeIn);
    if (F.altFn) F.altNow = altAt == null ? F.altFn(Math.max(0, time - retAt - flyT)) : altAt;
    // the whole body leans with the device, more the higher a bead is
    const lx = leanX, lz = leanZ;
    BAS[0] = rx; BAS[1] = rz; BAS[2] = ux; BAS[3] = uy; BAS[4] = uz; BAS[5] = lx; BAS[6] = lz;
    // the pointer: a line from the eye into the scene. The beads near it step aside; the nearest one on it is the one that is meant.
    const pdx = fx + rx * (ptr.x - offX) * tanF * aspect + ux * (-ptr.y - offY) * tanF, pdy = fy + uy * (-ptr.y - offY) * tanF, pdz = fz + rz * (ptr.x - offX) * tanF * aspect + uz * (-ptr.y - offY) * tanF, pl = Math.hypot(pdx, pdy, pdz), dx0 = pdx / pl, dy0 = pdy / pl, dz0 = pdz / pl;
    const pushOn = ptr.on && arrived && F.push > 0, PR = F.reach, pick = ptr.on && ptr.pick && arrived && F.pick;
    let hitT = 1e9, hit = -1, speed = 0;
    const kc = 1 - Math.exp(-dt * 9), kz = snapped ? 1 : 1 - Math.exp(-dt * 7), altK = F.alt ? Math.abs(1 - 2 * F.altNow) : 1, aoAll = arrived ? Math.min(1, (time - retAt - flyT) / 0.5) : 0;
    const occ = F.alt && F.altNow > 0.5 ? F.occ2 : F.occ, sclAlt = F.altScl ? F.altNow : 0, turnsY = F.axis === 'y';
    for (let i = 0; i < N; i++) {
      const i3 = i * 3, o = i * 12;
      home(F, i, time, T3);
      let x = T3[0], y = T3[1], z = T3[2], inPlace = 1;
      if (flying) {
        const mi = ease(clamp((m - DL[i]) / 0.6, 0, 1)), fl = Math.sin(mi * Math.PI);
        x = FROM[i3] + (x - FROM[i3]) * mi + SWAY[i] * fl * (ARC[i] > 0 ? 0.5 : 0);
        y = FROM[i3 + 1] + (y - FROM[i3 + 1]) * mi + ARC[i] * fl;
        z = FROM[i3 + 2] + (z - FROM[i3 + 2]) * mi;
        inPlace = mi >= 1 ? 1 : 0;
      }
      // off its place: pushed by the pointer, leaning with the device, thrown by a shake; a spring takes it back
      let gx = lx * Math.max(0, y - 0.5), gz = lz * Math.max(0, y - 0.5), gy = 0;
      // the pointer is measured against the place of a bead: a bead that steps aside is still the one that is meant
      const wx = x - ex, wy = y - ey, wz = z - ez, tt = wx * dx0 + wy * dy0 + wz * dz0, qx = wx - dx0 * tt, qy = wy - dy0 * tt, qz = wz - dz0 * tt, d2 = qx * qx + qy * qy + qz * qz;
      if (pushOn && d2 < PR * PR) { const dd = Math.sqrt(d2) || 1e-3, fo = 1 - dd / PR, amp = (fo * fo * F.push) / dd; gx += qx * amp; gy += qy * amp; gz += qz * amp; }
      if (pick && F.grp[i] >= 0 && d2 < 0.42 && tt < hitT) { hitT = tt; hit = i; }
      if (jolt) { const hw = (0.3 + Math.min(1, y / 14)) * (0.6 + RN[i] * 0.8); OFV[i3] += (kxw + js * (z - cam.tz) * 0.5) * hw; OFV[i3 + 1] += (jy + jr * (x - cam.tx) * 0.2) * hw; OFV[i3 + 2] += (kzw - js * (x - cam.tx) * 0.5) * hw; }
      if (pop) { const cx0 = x - F.c[0], cy0 = y - F.c[1] * 0.4, cz0 = z - F.c[2], cl = Math.hypot(cx0, cy0, cz0) || 1, pw = pop * (0.5 + RN[i] * 1.3); OFV[i3] += (cx0 / cl) * pw; OFV[i3 + 1] += (cy0 / cl) * pw + pop * 0.5; OFV[i3 + 2] += (cz0 / cl) * pw; }
      const ks = 52 + RN[i] * 22, kd = 7.5 + RN[i] * 3;
      // shown at once (for the tests): the bead stands where its spring comes to rest
      if (snapped) { OFF[i3] = gx; OFF[i3 + 1] = gy; OFF[i3 + 2] = gz; OFV[i3] = OFV[i3 + 1] = OFV[i3 + 2] = 0; }
      OFV[i3] += ((gx - OFF[i3]) * ks - OFV[i3] * kd) * dt; OFV[i3 + 1] += ((gy - OFF[i3 + 1]) * ks - OFV[i3 + 1] * kd) * dt; OFV[i3 + 2] += ((gz - OFF[i3 + 2]) * ks - OFV[i3 + 2] * kd) * dt;
      OFF[i3] += OFV[i3] * dt; OFF[i3 + 1] += OFV[i3 + 1] * dt; OFF[i3 + 2] += OFV[i3 + 2] * dt;
      const rad0 = 0.493 * (F.scl[i] + (F.altScl - F.scl[i]) * sclAlt);
      SZ[i] += (rad0 - SZ[i]) * kz;
      // nothing goes into the ground
      if (y + OFF[i3 + 1] < SZ[i]) { OFF[i3 + 1] = SZ[i] - y; if (OFV[i3 + 1] < 0) OFV[i3 + 1] *= -0.42; }
      x += OFF[i3]; y += OFF[i3 + 1]; z += OFF[i3 + 2];
      const sv = Math.abs(OFV[i3]) + Math.abs(OFV[i3 + 1]) + Math.abs(OFV[i3 + 2]);
      if (sv > speed) speed = sv;
      NOWP[i3] = x; NOWP[i3 + 1] = y; NOWP[i3 + 2] = z;
      const tg = tagOf(F, St, i), c = PAL[tg];
      TG[i] = tg;
      COL[i3] += (c[0] - COL[i3]) * kc; COL[i3 + 1] += (c[1] - COL[i3 + 1]) * kc; COL[i3 + 2] += (c[2] - COL[i3 + 2]) * kc;
      const tone = 0.93 + RN[i] * 0.14, loose = Math.abs(OFF[i3]) + Math.abs(OFF[i3 + 1]) + Math.abs(OFF[i3 + 2]) > 0.3 ? 0 : 1, mu = F.mul ? F.mul[i] : 1;
      INST[o] = x; INST[o + 1] = y; INST[o + 2] = z; INST[o + 3] = SZ[i];
      INST[o + 4] = COL[i3] * tone; INST[o + 5] = COL[i3 + 1] * tone; INST[o + 6] = COL[i3 + 2] * tone; INST[o + 7] = i === TODAY ? 0.85 : tg === ACCENT ? 0.2 : tg === HOVER ? 0.12 : 0;
      INST[o + 8] = occ[i]; INST[o + 9] = 0.62 * aoAll * inPlace * loose * altK * (F.ang && mu && !turnsY ? 0 : 1); INST[o + 10] = F.ang && turnsY ? F.ang * mu : 0; INST[o + 11] = tg === PLINTH ? 0.3 : 1;
    }
    moving = flying ? 1 : Math.min(1, speed / 2.5);
    // the part under the pointer
    const hk = hit >= 0 ? F.key : '', hg = hit >= 0 ? F.grp[hit] : -1;
    for (const k in forms) forms[k].hover = forms[k] === F ? hg : -1;
    if (hk !== lastHoverKey || hg !== lastHoverGrp) { lastHoverKey = hk; lastHoverGrp = hg; if (onHover) onHover(hk || null, hg); }

    /* draw: what the lamp sees, the ground with its shadows, the words on the ground, the beads, the light of today, the names */
    gl.bindBuffer(gl.ARRAY_BUFFER, ibuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, INST);
    const near = Math.max(1, dist - rr * 4), farZ = dist * 6 + 400, px = 1 / (tanF * aspect), py = 1 / tanF, dot3 = rx * ex + rz * ez, dotU = ux * ex + uy * ey + uz * ez, dotF = fx * ex + fy * ey + fz * ez, A = -(farZ + near) / (farZ - near), B = (-2 * farZ * near) / (farZ - near);
    {
      // projection times view, written out: the middle of the view is moved to where the layout wants the shape
      const V = [[rx, 0, rz, -dot3], [ux, uy, uz, -dotU], [-fx, -fy, -fz, dotF]];
      for (let c = 0; c < 4; c++) { VP[c * 4] = px * V[0][c] - offX * V[2][c]; VP[c * 4 + 1] = py * V[1][c] - offY * V[2][c]; VP[c * 4 + 2] = A * V[2][c] + (c === 3 ? B : 0); VP[c * 4 + 3] = -V[2][c]; }
    }
    // the lamp looks at the middle of the view, at a square as large as the shape; the square moves in whole steps of its grain, so the shadows do not crawl
    const SR = clamp(Math.max(rr * 1.2, dist * tanF * aspect * 1.06), 12, 96), SD = SR * 3, l1 = Math.hypot(Lz, Lx) || 1, lrx = Lz / l1, lrz = -Lx / l1, lux = Ly * lrz, luy = Lz * lrx - Lx * lrz, luz = -Ly * lrx, grain = (2 * SR) / SHN;
    const cu = Math.round((cam.tx * lrx + cam.tz * lrz) / grain) * grain, cv = Math.round((cam.tx * lux + cam.ty * luy + cam.tz * luz) / grain) * grain, cw = cam.tx * Lx + cam.ty * Ly + cam.tz * Lz;
    const scx = lrx * cu + lux * cv + Lx * cw, scy = luy * cv + Ly * cw, scz = lrz * cu + luz * cv + Lz * cw;
    const lamp = (u) => { gl.uniform3f(u.uSc, scx, scy, scz); gl.uniform3f(u.uSr, lrx / SR, 0, lrz / SR); gl.uniform3f(u.uSu, lux / SR, luy / SR, luz / SR); gl.uniform3f(u.uSd, Lx / SD, Ly / SD, Lz / SD); };
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true);
    if (shadowsOn) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, shFb); gl.viewport(0, 0, SHN, SHN); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(cast.p); lamp(cast.u); gl.uniform1f(cast.u.uRad, 1 / SR);
      gl.bindVertexArray(vaBead); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, N);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.viewport(0, 0, CW, CH); gl.clearColor(Math.pow(bg[0], 1 / 2.2), Math.pow(bg[1], 1 / 2.2), Math.pow(bg[2], 1 / 2.2), 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, shTex);
    if (shadowsOn) {
      gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
      gl.useProgram(floor.p); lamp(floor.u); gl.uniform1i(floor.u.uSh, 0);
      gl.uniform3f(floor.u.uEye, ex, ey, ez); gl.uniform3f(floor.u.uF, fx, fy, fz); gl.uniform3f(floor.u.uRt, rx * tanF * aspect, 0, rz * tanF * aspect); gl.uniform3f(floor.u.uUt, ux * tanF, uy * tanF, uz * tanF); gl.uniform2f(floor.u.uOff, offX, offY);
      gl.uniform3f(floor.u.uBg, bg[0], bg[1], bg[2]); gl.uniform4f(floor.u.uSet, 1, shadeK, 1.25 / SHN, tier === 'high' ? 1 : 0);
      gl.bindVertexArray(vaBig); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    // labels: they come when the beads are in place, and go at once when the stop changes
    const kl = snapped ? 1 : 1 - Math.exp(-dt * 8);
    let tagOn = false;
    const drawSlots = (kind) => {
      for (const s of slots.values()) {
        if (s.kind !== kind) continue;
        let target = s.form === F && (arrived || m > 0.78) ? 1 : 0;
        if (target && St.hide && !St.loose && s.id.startsWith(St.hide)) target = 0;
        if (target && F.labelOn && !F.labelOn(s.id, F)) target = 0;
        // a shape that reaches under the words of its scene has no names on it: a name would stand on a line of text
        if (target && St.bare && kind === 'sprite') target = 0;
        if (target && s.grp >= 0) { const on = s.grp === St.focus || s.grp === F.hover || (F.sel && F.sel.has(s.grp)); target = on ? 1 : F.solo ? 0 : F.sel && F.sel.size ? 0.62 : 0.9; }
        s.goal = target;
        s.op += (target - s.op) * (s.op > target ? Math.min(1, kl * 2.4) : kl);
        if (s.op <= 0.015 && !warm) continue;
        if (!tagOn) { tagOn = true; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.useProgram(tag.p); gl.bindVertexArray(vaUnit); gl.uniformMatrix4fv(tag.u.uVP, false, VP); gl.uniform1i(tag.u.uT, 0); }
        const an = s.an;
        gl.bindTexture(gl.TEXTURE_2D, s.tex);
        gl.uniform2f(tag.u.uOrg, s.ox, s.oy);
        if (kind === 'decal') { gl.uniform3f(tag.u.uC, an.p[0], an.p[1], an.p[2]); gl.uniform3f(tag.u.uAx, s.w, 0, 0); gl.uniform3f(tag.u.uAy, 0, 0, -s.h); gl.uniform4f(tag.u.uTint, deco[0], deco[1], deco[2], s.op * 0.82); }
        else { const hl = Math.max(0, an.p[1] - 0.5); gl.uniform3f(tag.u.uC, an.p[0] + lx * hl, an.p[1], an.p[2] + lz * hl); gl.uniform3f(tag.u.uAx, rx * s.w, 0, rz * s.w); gl.uniform3f(tag.u.uAy, ux * s.h, uy * s.h, uz * s.h); gl.uniform4f(tag.u.uTint, 1, 1, 1, s.op); }
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    };
    drawSlots('decal');
    tagOn = false;
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    gl.bindTexture(gl.TEXTURE_2D, shTex);
    gl.useProgram(bead.p); lamp(bead.u); gl.uniform1i(bead.u.uSh, 0);
    gl.uniformMatrix4fv(bead.u.uVP, false, VP); gl.uniform3f(bead.u.uR, rx, 0, rz); gl.uniform3f(bead.u.uU, ux, uy, uz); gl.uniform3f(bead.u.uB, -fx, -fy, -fz); gl.uniform3f(bead.u.uEye, ex, ey, ez); gl.uniform3f(bead.u.uL, Lx, Ly, Lz);
    gl.uniform3f(bead.u.uBg, bg[0], bg[1], bg[2]); gl.uniform3f(bead.u.uHi, bg[0] * 0.2 + 0.8, bg[1] * 0.2 + 0.8, bg[2] * 0.2 + 0.8);
    gl.uniform3f(bead.u.uLo, bg[0] * 0.82 + 0.144, bg[1] * 0.82 + 0.144, bg[2] * 0.82 + 0.144);
    gl.uniform4f(bead.u.uSet, shadowsOn ? 1 : 0, SAMPLES > 1 ? 1 : 0, dist + rr * 0.2, 1 / Math.max(20, rr * 2.6));
    if (SAMPLES > 1) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.bindVertexArray(vaBead); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, N);
    if (SAMPLES > 1) gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    // the bead of today has a light around it
    {
      const o = TODAY * 12, acc = PAL[ACCENT], pulse = 0.62 + 0.16 * Math.sin(time * 2.1);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.useProgram(glow.p); gl.uniformMatrix4fv(glow.u.uVP, false, VP); gl.uniform3f(glow.u.uR, rx, 0, rz); gl.uniform3f(glow.u.uU, ux, uy, uz);
      gl.uniform3f(glow.u.uC, INST[o] - fx * 0.7, INST[o + 1] - fy * 0.7, INST[o + 2] - fz * 0.7); gl.uniform1f(glow.u.uS, 3.3 * (INST[o + 3] / 0.493));
      gl.uniform4f(glow.u.uCol, Math.pow(acc[0], 1 / 2.2), Math.pow(acc[1], 1 / 2.2), Math.pow(acc[2], 1 / 2.2), pulse);
      gl.bindVertexArray(vaQuad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    drawSlots('sprite');
    if (warm) warm--;
    gl.bindVertexArray(null); gl.depthMask(true); gl.disable(gl.BLEND);

    /* keep the frame rate: first a less dense picture, then no shadows */
    if (frames > 120 && emaMs > 24) {
      if (++slow > 90) { slow = 0; if (dprK > 0.62) { dprK *= 0.84; resize(); } else if (shadowsOn) shadowsOn = false; }
    } else slow = 0;
  }

  begin(0, true);
  raf = requestAnimationFrame(frame);
  const onVis = () => { running = !document.hidden && api.active; last = performance.now(); };
  document.addEventListener('visibilitychange', onVis);

  return Object.assign(api, {
    active: true, n: N, tier, pop: 0,
    go(k) { go(k); },
    drift(f) { frac = clamp(f, -0.5, 0.5); },
    jump(k) { begin(k); },
    pointer(x, y, onNow, pick) { ptr.x = x; ptr.y = y; ptr.on = !!onNow; ptr.pick = !!pick; },
    tilt(x, y, onNow) { tilt.x = clamp(x, -1, 1); tilt.y = clamp(y, -1, 1); tilt.on = !!onNow; },
    // For the tests: a form that goes between two shapes is kept at the first (0) or at the second (1), until it is let go (null).
    alt(v) { altAt = v == null ? null : clamp(+v, 0, 1); },
    // what the device does: how it is thrown along the screen (m/s²: x to the right, y up, z out of the screen), and how fast it turns (degrees a second) about its upright axis and about the line of sight
    shake(x, y, z, spin, roll) { mot.x = clamp(x || 0, -30, 30); mot.y = clamp(y || 0, -30, 30); mot.z = clamp(z || 0, -30, 30); mot.s = clamp(spin || 0, -400, 400); mot.r = clamp(roll || 0, -400, 400); mot.at = time; },
    select(k, set) { if (forms[k]) forms[k].sel = set && set.size ? set : null; },
    hovered() { return lastHoverKey ? { key: lastHoverKey, grp: lastHoverGrp } : null; },
    burst() { api.pop = 13; },
    setLabels,
    // the page tells where the first and the last column of text stand, in CSS pixels; left: the text starts at the left of its column
    align(id, x0, x1, left) { const k = S.findIndex((s) => s.id === id); if (k < 0) return; S[k].ax = x1 > x0 ? [x0, x1, !!left] : null; poses[k] = pose(S[k]); },
    // the page tells which part of the screen the words of a stop leave to its shape, as fractions of the viewport
    frame(id, box) { const k = S.findIndex((s) => s.id === id); if (k < 0) return; S[k].box = box || null; S[k].bare = !!(box && box.bare); poses[k] = pose(S[k]); },
    // The width of a shape over its height, as the eye sees it at its stop with its names on: the page looks for a place of that form.
    // 0: the shape has no form of its own to place (a street runs past both sides of the screen; columns of beads stand under the columns of their text).
    // bare: the form of the shape without its names, for a place where it reaches under the words.
    aspect(id, bare) {
      const s = S.find((x) => x.id === id);
      if (!s || s.fitForm.extent || (s.cols && s.ax && !mobile)) return 0;
      const was = s.bare;
      s.bare = !!bare;
      const hide = s.loose ? '' : s.hide, q = sight(s, solve(s, hide), hide), w = (q[2] - q[0]) * VW, h = (q[3] - q[1]) * VH;
      s.bare = was;
      return w > 0 && h > 0 ? w / h : 0;
    },
    // For the tests: the stop on stage is shown as it stands at the end of its flight, with no flight, and the eye is turned at once as far as the hand and the device say:
    // the body leans as far as it comes to lean, and the beads that the pointer pushes stand where it pushes them to. The next frame draws it so.
    snap() {
      const p = poses[cur], F = S[cur].form;
      for (const j of ['tx', 'ty', 'tz', 'az', 'el', 'cx', 'cy', 'r']) { cam[j] = p[j]; camV[j] = 0; }
      cam.ld = Math.log(p.d); camV.ld = 0;
      par.x = ptr.on ? ptr.x : 0; par.y = ptr.on ? ptr.y : 0; parV.x = parV.y = 0;
      tilt.sx = tilt.on ? tilt.x : 0; tilt.sy = tilt.on ? tilt.y : 0; tiltV.sx = tiltV.sy = 0;
      OFF.fill(0); OFV.fill(0);
      retAt = time - flyT - 1; arrived = true; F.easeIn = 1; snapNow = true; force = true;
    },
    // For the tests: where the beads and the names of the stop on stage stand on the screen as they were last drawn, in CSS pixels from the top left of the canvas.
    // tags: the names that can show at the stop; on: the ones that are shown now. beads: all of them. mid: the ones that stand between the left and the right edge of the canvas (a street is longer than the screen). rest: the camera has come to the stop. alt: the form goes between two shapes.
    bounds() {
      const k = VH / (2 * tanF), p = [0, 0, 0], b = [1e9, 1e9, -1e9, -1e9], c = [1e9, 1e9, -1e9, -1e9], tags = [], St = S[cur], F = St.form, rx = BAS[0], rz = BAS[1], ux = BAS[2], uy = BAS[3], uz = BAS[4], lx = BAS[5], lz = BAS[6];
      const at = (x, y, z) => { const w = VP[3] * x + VP[7] * y + VP[11] * z + VP[15]; p[0] = ((VP[0] * x + VP[4] * y + VP[8] * z + VP[12]) / w + 1) * 0.5 * VW; p[1] = (1 - (VP[1] * x + VP[5] * y + VP[9] * z + VP[13]) / w) * 0.5 * VH; p[2] = w; };
      const r1 = (v) => Math.round(v * 10) / 10;
      for (let i = 0; i < N; i++) {
        const o = i * 12, r0 = INST[o + 3];
        if (r0 < 0.03) continue;
        at(INST[o], INST[o + 1], INST[o + 2]);
        if (p[2] <= 0) continue;
        const r = (r0 * k) / p[2];
        if (p[0] - r < b[0]) b[0] = p[0] - r; if (p[1] - r < b[1]) b[1] = p[1] - r; if (p[0] + r > b[2]) b[2] = p[0] + r; if (p[1] + r > b[3]) b[3] = p[1] + r;
        if (p[0] < 0 || p[0] > VW) continue;
        if (p[0] - r < c[0]) c[0] = p[0] - r; if (p[1] - r < c[1]) c[1] = p[1] - r; if (p[0] + r > c[2]) c[2] = p[0] + r; if (p[1] + r > c[3]) c[3] = p[1] + r;
      }
      for (const s of slots.values()) {
        if (s.kind !== 'sprite' || s.form !== F || St.bare || (St.hide && !St.loose && s.id.startsWith(St.hide)) || (F.labelOn && !F.labelOn(s.id, F))) continue;
        const a = s.an, hl = Math.max(0, a.p[1] - 0.5), cx = a.p[0] + lx * hl, cy = a.p[1], cz = a.p[2] + lz * hl, q = [1e9, 1e9, -1e9, -1e9];
        for (const qx of [-s.ox, 1 - s.ox]) for (const qy of [-s.oy, 1 - s.oy]) { at(cx + rx * s.w * qx + ux * s.h * qy, cy + uy * s.h * qy, cz + rz * s.w * qx + uz * s.h * qy); if (p[0] < q[0]) q[0] = p[0]; if (p[1] < q[1]) q[1] = p[1]; if (p[0] > q[2]) q[2] = p[0]; if (p[1] > q[3]) q[3] = p[1]; }
        tags.push({ id: s.id, box: q.map(r1), on: (s.goal || 0) >= 0.5 });
      }
      const rest = Math.abs(camV.tx) + Math.abs(camV.ty) + Math.abs(camV.tz) < 0.05 && Math.abs(camV.ld) < 0.002 && Math.abs(camV.cx) + Math.abs(camV.cy) < 0.001 && Math.abs(camV.az) + Math.abs(camV.el) < 0.002;
      return { stop: S[cur].id, form: F.key, as: St.fitForm !== F ? St.fitForm.key : '', alt: !!F.altFn, beads: b.map(r1), mid: c.map(r1), tags, w: VW, h: VH, seen, rest };
    },
    relayout(m) { if (m === mobile) return false; mobile = m; buildForms(); resize(); launch(1); return true; },
    resize,
    setActive(v) { api.active = v; onVis(); },
    stats() { const f = {}; for (const k in forms) f[k] = [forms[k].used, forms[k].spare]; return { turn: turn.slice(), hold: [Math.exp(hold.k), hold.x, hold.y], ms: emaMs, dpr: CW / VW, w: VW, h: VH, beads: N, samples: SAMPLES, shadows: shadowsOn, stop: cur, moving, settled: arrived && time - retAt > flyT + 0.5 && moving < 0.5, forms: f, loose: S[cur].loose, px: VH / (2 * Math.exp(cam.ld) * tanF), street: forms.street.plots.map((q) => [q.days, q.w, q.d, q.top]) }; },
    dispose() {
      cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', onVis);
      clearLabels();
      for (const p of [bead, cast, floor, glow, tag]) gl.deleteProgram(p.p);
      for (const b of [corners, unit, big, ibuf]) gl.deleteBuffer(b);
      for (const v of [vaQuad, vaUnit, vaBig, vaBead]) gl.deleteVertexArray(v);
      gl.deleteFramebuffer(shFb); gl.deleteTexture(shTex);
    },
  });
}
