/* The stage of yeongyu.me.
   One instanced field of cubes, one cube for every day since the first job began. The same cubes re-form at every stop of
   the page: a block, a skyline of employers, a data pipeline, the figures of a project. The page owns the words; this
   file owns the cubes, the camera and the labels that stand in the scene. */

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

// Pads a shape to exactly N cubes. The cubes a shape does not use become the plinth it stands on, so every day stays on stage.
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
      // the stepped plinth: search tiers, width and depth for the footprint nearest the shape's own that leaves the fewest cubes over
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
    // a handful of cubes left over would only look like a stray mark: they wait inside the shape
    if (rem > 0 && rem < 12 && M > rem) { tuck = base.length / 3; for (let k = 0; k < rem; k++) { const p = Math.floor(((k + 0.5) * M) / rem) * STRIDE; base.push(a[p], a[p + 1] + lift, a[p + 2]); } rem = 0; }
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
    c, r: o.r || 0.5 * Math.hypot(x1 - x0 + 1, y1 - y0 + 1, z1 - z0 + 1), lift, anchors,
    spin: o.spin || 0, axis: o.axis || 'y', pivot: o.pivot ? [o.pivot[0], o.pivot[1] + lift, o.pivot[2]] : c,
    altFn: o.altFn || null, altScl: o.altScl || 0, ang: 0, easeIn: 0, hover: -1, sel: null, pick: !!o.pick, push: o.push == null ? 0.9 : o.push,
    dim: !!o.dim, solo: !!o.solo, used: M, spare: extras,
  };
}

// hero: every day so far, stacked into one block. The newest days hover before they land.
function fBlock(N) {
  const b = builder(), S = 15, h = (S - 1) / 2;
  for (let i = 0, y = 0; i < N; y++) for (let z = 0; z < S && i < N; z++) for (let x = 0; x < S && i < N; x++, i++) {
    const fl = i >= N - 9 ? (i - (N - 10)) * 0.55 : 0;
    b.add(x - h, y + 0.5 + fl, z - h, BASE, 0);
  }
  return finish(b, N, { sort: 'none', spin: 0.12, pick: true, push: 1.7 });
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

// experience: one tower for each employer, in order of time, as tall as the days spent there
function fSkyline(N, exp, mobile) {
  const b = builder(), n = exp.length, gap = 10, anchors = {}, tw = [];
  const used = exp.reduce((s, e) => s + e.days, 0), marker = exp.some((e) => !e.days) ? 27 : 0;
  const spare = Math.max(0, N - used - marker), xa = -((n - 1) / 2) * gap, xb = -xa;
  // the days between jobs lie on the ground, a line that runs past every tower
  for (let k = 0; k < spare; k++) { const per = Math.max(2, Math.min(spare, 130)), row = Math.floor(k / per), c = k % per; b.add(xa - 3 + (c / (per - 1)) * (xb - xa + 6), 0.5, 5 + row * 1.3, PLINTH, -1, 0.6); }
  for (let j = 0; j < n; j++) {
    const e = n - 1 - j, d = exp[e].days, cx = xa + j * gap;
    let hgt = 0;
    if (d > 0) {
      for (let k = 0, y = 0; k < d; y++) for (let z = 0; z < 5 && k < d; z++) for (let x = 0; x < 5 && k < d; x++, k++) { b.add(cx + x - 2, y + 0.5, z - 2, BASE, e); hgt = y + 1; }
    } else {
      // a job with no days on the counter yet stands as a marker
      for (let y = 0; y < 3; y++) for (let z = 0; z < 3; z++) for (let x = 0; x < 3; x++) b.add(cx + x - 1, y + 3.5, z - 1, ACCENT, e, 1, 1, 0.1);
      hgt = 6.4;
    }
    tw[e] = { x: cx, h: hgt };
    anchors['sky.' + e] = { p: [cx, hgt + 1.4, 0], size: mobile ? 1.7 : 2.3, grp: e };
  }
  return Object.assign(finish(b, N, { sort: 'none', anchors, pick: true, push: 0.5, solo: true }), { tw });
}

// most recent work: raw data comes in as a cloud, passes the de-identification gate, is arranged, split into six standard domains and leaves as one block
function fPipeline(N, mobile) {
  const b = builder(), R = mulberry(7), anchors = {}, q = (f) => Math.floor(N * f);
  for (let x = -46; x <= 46; x++) for (let z = -2; z <= 2; z++) b.add(x, 0.5, z, PLINTH, -1, 0.95);
  for (let y = 1; y <= 11; y++) for (const z of [-7, -6, 6, 7]) for (const x of [-19, -18]) b.add(x, y + 0.5, z, PLINTH, 1);
  for (let z = -7; z <= 7; z++) for (const x of [-19, -18]) for (const y of [12, 13]) b.add(x, y + 0.5, z, PLINTH, 1);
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
    let top = 1;
    for (let k = 0, y = 1; k < c3; y++) for (let z = 0; z < 4 && k < c3; z++) for (let x = 0; x < 4 && k < c3; x++, k++) { b.add(cx + x - 1.5, y + 0.5, cz + z - 1.5, BASE, 3); top = y + 1; }
    if (!mobile) anchors['dom.' + d] = { p: [cx, top + 0.7, cz], size: 1.0 };
  }
  const c4 = q(0.13);
  for (let k = 0, y = 1; k < c4; y++) for (let z = -4; z < 4 && k < c4; z++) for (let x = 0; x < 8 && k < c4; x++, k++) b.add(33.5 + x, y + 0.5, z + 0.5, ACCENT, 4);
  const left = N - b.count;
  for (let k = 0; k < left; k++) {
    const th = R() * TAU, ph = Math.acos(2 * R() - 1), rr = Math.cbrt(R());
    b.add(-37 + 7.5 * rr * Math.sin(ph) * Math.cos(th), 9.5 + 6 * rr * Math.cos(ph), 6.5 * rr * Math.sin(ph) * Math.sin(th), BASE, 0, 0.45 + R() * 0.85, 1, 0.3 + R() * 0.55);
  }
  const ls = mobile ? 2.6 : 2.0;
  anchors['pipe.0'] = { p: [-37, 18.6, 0], size: ls };
  anchors['pipe.1'] = { p: [-18.5, 16, 0], size: ls };
  anchors['pipe.2'] = { p: [0, 8.6, 0], size: ls };
  anchors['pipe.3'] = { p: [18.5, 14.4, 0], size: ls };
  anchors['pipe.4'] = { p: [37, 12.4, 0], size: ls };
  return finish(b, N, { anchors, c: [0, 6, 0], r: 46 });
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

// query times before and after, to scale: every bar holds the same number of cubes for a second
function fPerf(N, rows, after) {
  const b = builder(), anchors = {}, sum = rows.reduce((s, r) => s + r[0], 0), per = Math.min(16, Math.floor((N * 0.975) / sum)), gap = 12, span = (rows.length - 1) * gap + 8;
  const bars = [];
  rows.forEach((r, j) => {
    const cnt = Math.max(1, Math.round((after ? r[1] : r[0]) * per)), cx = (j - (rows.length - 1) / 2) * gap, side = cnt < 64 ? Math.ceil(Math.sqrt(cnt)) : 8;
    let top = 0;
    for (let k = 0, y = 0; k < cnt; y++) for (let z = 0; z < side && k < cnt; z++) for (let x = 0; x < side && k < cnt; x++, k++) { bars.push([cx + x - (side - 1) / 2, y + 0.5, z - (side - 1) / 2, j]); top = y + 1; }
    anchors[(after ? 'perfB.' : 'perfA.') + j] = { p: [cx, top + 1.2, 0], size: 1.9, grp: j, lean: true };
  });
  // what the bars no longer need becomes the floor they stand on
  const left = N - bars.length, W = span, D = Math.max(1, Math.min(26, Math.floor(left / W / 3))), layers = D > 0 ? Math.floor(left / (W * D)) : 0;
  let lift = 0;
  if (after && layers > 0) {
    for (let y = 0; y < layers; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) b.add(x - (W - 1) / 2, y + 0.5, z - (D - 1) / 2, PLINTH, -1, 0.95);
    lift = layers;
    for (const k in anchors) anchors[k].p[1] += lift;
  }
  for (const p of bars) b.add(p[0], p[1] + lift, p[2], after ? ACCENT : BASE, p[3]);
  return finish(b, N, { anchors, strip: true });
}

// how the work is run: instruction, build, independent check, end-to-end test, with a person at the centre who decides
function fLoop(N) {
  const b = builder(), anchors = {}, R0 = 17, steps = 108;
  for (let k = 0; k < steps; k++) { const a = (k / steps) * TAU; for (let r = -1.5; r <= 1.5; r++) for (let y = 0; y < 3; y++) b.add(Math.cos(a) * (R0 + r), 3.5 + y, Math.sin(a) * (R0 + r), SOFT, -1, 0.72, 1); }
  for (let j = 0; j < 4; j++) {
    const a = rad(-135 + 90 * j), cx = Math.round(Math.cos(a) * R0), cz = Math.round(Math.sin(a) * R0);
    for (let y = 0; y < 6; y++) for (let z = 0; z < 6; z++) for (let x = 0; x < 6; x++) b.add(cx + x - 2.5, y + 1.5, cz + z - 2.5, BASE, j, 1, 0);
    anchors['loop.' + j] = { p: [cx, 8.6, cz], size: 1.6, grp: j };
  }
  for (let y = 0; y < 5; y++) for (let z = 0; z < 5; z++) for (let x = 0; x < 5; x++) b.add(x - 2, y + 1.5, z - 2, ACCENT, 9, 1, 0);
  anchors['loop.c'] = { p: [0, 7.6, 0], size: 1.35, grp: 9 };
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
  return finish(b, N, { aspect: 1, altScl: 1, altFn: (t) => { const u = (t % 7.6) / 7.6; return smooth(0.16, 0.34, u) - smooth(0.74, 0.92, u); } });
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
  const b = builder(), anchors = {}, icons = ICONS.slice(0, count), cell = 18;
  const total = icons.reduce((s, ic) => s + ic.join('').replace(/\./g, '').length, 0), T = clamp(Math.floor((N * 0.9) / total), 1, 3);
  const rows = Math.ceil(icons.length / 3);
  icons.forEach((ic, k) => {
    const ox = ((k % 3) - 1) * cell, oy = (rows - 1 - Math.floor(k / 3)) * cell + 3;
    ic.forEach((line, r) => { for (let c = 0; c < line.length; c++) if (line[c] === '#') for (let z = 0; z < T; z++) b.add(ox + c - 6, oy + (ic.length - 1 - r) + 0.5, z - (T - 1) / 2, BASE, k); });
    anchors['lab.' + k] = { p: [ox, oy - 1.6, 1.5], size: 1.5, grp: k, top: true };
  });
  // the days left over become the shelves
  let left = N - b.count;
  for (let d = 0; left > 0 && d < 40; d++) for (let row = 0; row < rows && left > 0; row++) for (let x = -25; x <= 25 && left > 0; x++, left--) b.add(x, row * cell + 2.5 - Math.floor(d / 4), (d % 4) - 1.5, PLINTH, -1, 0.95);
  return finish(b, N, { anchors, sort: 'none', pick: true, push: 0.6, solo: !!mobile, c: [0, rows * cell * 0.5 + 1, 0], r: Math.hypot(27, rows * cell * 0.5 + 2) });
}

// every project as a bar on a calendar: one row for each year, twelve months across
function fArchive(N, arc, years) {
  const b = builder(), anchors = {}, cells = arc.reduce((s, p) => s + p.cells.length, 0), per = Math.floor((N * 0.985) / Math.max(1, cells));
  const sec = per >= 24 ? [4, 3, 2] : per >= 16 ? [4, 2, 2] : per >= 12 ? [4, 3, 1] : per >= 8 ? [4, 2, 1] : [4, 1, 1];
  const occ = new Map(), rowZ = (y) => (y - (years - 1) / 2) * 5;
  arc.forEach((p, g) => {
    let lvl = 0;
    while (p.cells.some(([y, m]) => (occ.get(y * 12 + m) || 0) & (1 << lvl))) lvl++;
    for (const [y, m] of p.cells) {
      occ.set(y * 12 + m, (occ.get(y * 12 + m) || 0) | (1 << lvl));
      for (let xl = 0; xl < sec[0]; xl++) for (let zw = 0; zw < sec[1]; zw++) for (let h = 0; h < sec[2]; h++) b.add((m - 5.5) * 4 + xl - 1.5, lvl * (sec[2] + 0.4) + h + 0.5, rowZ(y) + zw - (sec[1] - 1) / 2, p.pl ? ACCENT : BASE, g);
    }
  });
  for (let y = 0; y < years; y++) anchors['arc.' + y] = { p: [-26.6, 0.4, rowZ(y)], size: 1.3, align: 'right', wide: 6 };
  return finish(b, N, { anchors, pick: true, push: 0.4, dim: true, strip: true });
}

// stack: a keyboard. The two keys used most are the largest; what is left of the days is the space bar.
function fKeys(N, chips, mobile) {
  const b = builder(), anchors = {}, cols = mobile ? 4 : 8, keys = [];
  let z = 0;
  const place = (list, perRow, w, d, h, tag) => {
    for (let i = 0; i < list.length; i += perRow) {
      const row = list.slice(i, i + perRow), rw = row.length * (w + 1) - 1;
      row.forEach((c, j) => keys.push({ g: c[2], cx: -rw / 2 + j * (w + 1) + w / 2, cz: z + d / 2, w, d, h, tag }));
      z += d + 1;
    }
  };
  const tiered = chips.map((c, i) => [c[0], c[1], i]);
  place(tiered.filter((c) => c[1] === 1), 2, mobile ? 15 : 19, 6, 3, ACCENT);
  place(tiered.filter((c) => c[1] === 2), cols, 7, 5, 2, BASE);
  place(tiered.filter((c) => c[1] > 2), cols, 7, 4, 1, BASE);
  const W = cols * 8 - 1, bd = mobile ? 9 : 6, D = z + bd;
  for (const k of keys) {
    for (let y = 0; y < k.h; y++) for (let zz = 0; zz < k.d; zz++) for (let x = 0; x < k.w; x++) b.add(k.cx - (k.w - 1) / 2 + x, y + 0.5, k.cz - D / 2 - (k.d - 1) / 2 + zz, k.tag, k.g);
    anchors['key.' + k.g] = { p: [k.cx, k.h + 0.04, k.cz - D / 2], kind: 'decal', w: k.w - 1.1, hgt: k.d - 1.3, grp: k.g };
  }
  const left = N - b.count, bh = Math.max(1, Math.floor(left / (W * bd)));
  for (let y = 0, n = 0; y < bh; y++) for (let zz = 0; zz < bd; zz++) for (let x = 0; x < W && n < left; x++, n++) b.add(x - (W - 1) / 2, y + 0.5, z - D / 2 + zz + 0.5, PLINTH, -1, 0.95);
  return finish(b, N, { anchors, strip: true, pick: true, push: 0.35, c: [0, 1, 0.5], r: 0.5 * Math.hypot(W, D) + 1 });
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
    flow: { form: 'pipeline', theme: 'pine', lay: 'F', az: -7, el: 14, hide: 'pipe.', m: { az: -62, el: 22 } },
    zero: { form: 'zero', theme: 'pine', az: 24, el: 9 },
    'perf-a': { form: 'perfA', theme: 'pine', az: -20, el: 11, m: { az: -58, el: 12 } },
    'perf-b': { form: 'perfB', fitAs: 'perfA', theme: 'pine', az: -20, el: 11, m: { az: -58, el: 12, hide: 'perfB.' } },
    loop: { form: 'loop', theme: 'pine', az: -24, el: 34 },
    lab: { form: 'lab', theme: 'pine', az: -12, el: 4 },
    archive: { form: 'archive', theme: 'ivory', az: -28, el: 44 },
    stack: { form: 'keys', theme: 'pine', az: 0, el: 52, m: { el: 60 } },
    contact: { form: 'at', theme: 'ember', az: -22, el: 8 },
  };
  if (fixed[id]) return fixed[id];
  if (id.startsWith('exp-')) { const k = +id.slice(4); return { form: 'skyline', theme: 'ivory', lay: 'S', az: 27 - k * 1.9, el: 11, focus: k, tower: k, m: { az: -30, el: 14 } }; }
  if (id.startsWith('work-')) { const k = +id.slice(5); return { form: WORK[k % WORK.length], theme: 'ivory', az: k % 2 ? 24 : -24, el: 9 }; }
  return fixed.hero;
}

const THEMES = {
  pine: { bg: 0x0d3b32, shade: 0.36, pal: [0xf3ecdd, 0x1f5c4e, 0xff6a2b, 0x06231d, 0xa9c9ba], ink: 0xf3ecdd, deco: 0x0b2a24 },
  ivory: { bg: 0xeee8da, shade: 0.2, pal: [0x0f4439, 0xd5ccb6, 0xff6a2b, 0x0a1f1a, 0x5f8f7f], ink: 0x0b2a24, deco: 0xf3ecdd },
  ember: { bg: 0xff6a2b, shade: 0.22, pal: [0xf9f2e3, 0xe9541a, 0x0b2a24, 0x6b2507, 0xffd2b5], ink: 0x0b2a24, deco: 0x0b2a24 },
};
// the part of the screen each layout leaves to the shape, as fractions of the viewport
const LAYOUT = {
  R: { cx: 0.715, cy: 0.53, w: 0.46, h: 0.72 },
  L: { cx: 0.285, cy: 0.53, w: 0.46, h: 0.72 },
  T: { cx: 0.5, cy: 0.67, w: 0.86, h: 0.5 },
  S: { cx: 0.485, cy: 0.625, w: 0.86, h: 0.57 },
  F: { cx: 0.5, cy: 0.62, w: 0.86, h: 0.5 },
  M: { cx: 0.5, cy: 0.315, w: 0.9, h: 0.43 },
};

export async function createWorld({ THREE, canvas, tier = 'mid', mobile = false, data, stops: stopIds, probe = '', onHover = null }) {
  const N = data.n, rnd = mulberry(20161201);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  let shadowsOn = tier !== 'low' && probe !== 'noshadow';
  renderer.shadowMap.enabled = shadowsOn;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), FOV = 26;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 3000);
  scene.fog = new THREE.Fog(0x0d3b32, 100, 400);
  scene.background = new THREE.Color(0x0d3b32);

  // themes in the renderer's working colour space
  const TH = {};
  for (const k in THEMES) {
    const t = THEMES[k], pal = new Float32Array(18), c = new THREE.Color();
    t.pal.forEach((hex, i) => { c.set(hex); pal[i * 3] = c.r; pal[i * 3 + 1] = c.g; pal[i * 3 + 2] = c.b; });
    for (let j = 0; j < 3; j++) pal[HOVER * 3 + j] = pal[BASE * 3 + j] * 0.45 + pal[ACCENT * 3 + j] * 0.55;
    TH[k] = { name: k, bg: new THREE.Color(t.bg), shade: t.shade, ink: new THREE.Color(t.ink), deco: new THREE.Color(t.deco), pal };
  }

  // a small studio to light the cubes from, rendered once into an environment map
  {
    const env = new THREE.Scene(), box = new THREE.BoxGeometry(1, 1, 1);
    const panel = (hex, k, sx, sy, sz, x, y, z) => { const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), toneMapped: false })); m.scale.set(sx, sy, sz); m.position.set(x, y, z); env.add(m); };
    env.add(new THREE.Mesh(new THREE.BoxGeometry(44, 30, 44), new THREE.MeshBasicMaterial({ color: 0x1c1c1c, side: THREE.BackSide, toneMapped: false })));
    panel(0xffffff, 8, 18, 0.3, 12, 0, 14.5, 0);
    panel(0xfff0dc, 5, 0.3, 10, 16, -21, 4, 0);
    panel(0xe0eaff, 2.6, 0.3, 8, 12, 21, 2, 4);
    panel(0xffffff, 1.6, 16, 8, 0.3, 0, 2, -21);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(env, 0.04).texture;
    scene.environmentIntensity = 0.5;
    pm.dispose();
  }
  const hemi = new THREE.HemisphereLight(0xffffff, 0x0d3b32, 0.9);
  const key = new THREE.DirectionalLight(0xfff3e4, 2.6);
  key.castShadow = shadowsOn;
  key.shadow.mapSize.setScalar(tier === 'high' ? 2048 : 1024);
  key.shadow.bias = -0.0006; key.shadow.normalBias = 0.05;
  scene.add(hemi, key, key.target);
  // the ground is the backdrop itself: it shows nothing but the shadows that fall on it
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.3 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  scene.add(floor);

  // the cube: a box with rounded edges, or a plain box on weak devices
  function cubeGeometry() {
    if (tier === 'low') return new THREE.BoxGeometry(1, 1, 1);
    const g = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3), p = g.attributes.position, n = g.attributes.normal, r = 0.085, h = 0.5 - r;
    for (let i = 0; i < p.count; i++) {
      const v = [p.getX(i), p.getY(i), p.getZ(i)].map((c) => (Math.abs(c) < 0.4 ? Math.sign(c) * h : c)), q = v.map((c) => clamp(c, -h, h));
      let dx = v[0] - q[0], dy = v[1] - q[1], dz = v[2] - q[2];
      const l = Math.hypot(dx, dy, dz) || 1;
      dx /= l; dy /= l; dz /= l;
      p.setXYZ(i, q[0] + dx * r, q[1] + dy * r, q[2] + dz * r); n.setXYZ(i, dx, dy, dz);
    }
    return g;
  }
  const geo = cubeGeometry(), glow = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
  geo.setAttribute('aGlow', glow);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow;\nvarying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow;');
  };
  const cubes = new THREE.InstancedMesh(geo, mat, N);
  cubes.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
  cubes.frustumCulled = false; cubes.castShadow = true; cubes.receiveShadow = true;
  scene.add(cubes);
  const M4 = cubes.instanceMatrix.array, COL = cubes.instanceColor.array, GLOW = glow.array;

  // today's cube carries a light
  const halo = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const g = cv.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.25, 'rgba(255,255,255,.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, opacity: 0.55, fog: false }));
    s.scale.setScalar(6.5); s.renderOrder = 5;
    scene.add(s);
    return s;
  })();

  /* per-cube constants */
  const dl = new Float32Array(N), arc = new Float32Array(N), sway = new Float32Array(N), ph = new Float32Array(N), tax = new Float32Array(N * 3), tam = new Float32Array(N), sc0 = new Float32Array(N * 3), off = new Float32Array(N * 3), bk = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    dl[i] = (i / N) * 0.26 + rnd() * 0.14; arc[i] = 2 + rnd() * 6; sway[i] = (rnd() - 0.5) * 5; ph[i] = rnd() * TAU; tam[i] = (rnd() - 0.5) * 5; bk[i] = 0.35 + rnd() * 0.9;
    const th = rnd() * TAU, u = rnd() * 2 - 1, q = Math.sqrt(1 - u * u);
    tax[i * 3] = q * Math.cos(th); tax[i * 3 + 1] = u; tax[i * 3 + 2] = q * Math.sin(th);
    const th2 = rnd() * TAU, rr = 40 + rnd() * 70;
    sc0[i * 3] = Math.cos(th2) * rr; sc0[i * 3 + 1] = 20 + rnd() * 70; sc0[i * 3 + 2] = Math.sin(th2) * rr - 20;
  }
  const cur = new Float32Array(N * 3);

  /* formations and stops */
  let forms = {}, S = [];
  function buildForms() {
    forms = {
      block: fBlock(N), strata: fStrata(N), skyline: fSkyline(N, data.exp, mobile), pipeline: fPipeline(N, mobile), zero: fZero(N),
      perfA: fPerf(N, data.perf, false), perfB: fPerf(N, data.perf, true), loop: fLoop(N),
      compress: fCompress(N), helix: fHelix(N), lock: fLock(N), clock: fClock(N), code: fCode(N), sun: fSun(N),
      lab: fLab(N, data.lab, mobile), archive: fArchive(N, data.arc, data.years), keys: fKeys(N, data.chips, mobile), at: fAt(N),
    };
    for (const k in forms) forms[k].key = k;
    S = stopIds.map((st) => {
      const id = st.id || st, d = Object.assign({}, defOf(id));
      if (mobile && d.m) Object.assign(d, d.m);
      return { id, form: forms[d.form], fitForm: forms[d.fitAs || d.form], theme: TH[d.theme], focus: d.focus == null ? -1 : d.focus, tower: d.tower == null ? -1 : d.tower, lay: mobile ? 'M' : d.lay || st.lay || 'R', az: rad(d.az), el: rad(d.el), fit: d.fit || 1, hide: d.hide || '' };
    });
  }
  buildForms();

  /* labels that stand in the scene */
  const labelRoot = new THREE.Group();
  scene.add(labelRoot);
  const slots = new Map(), aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()), FONT = { main: '"Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", sans-serif', num: 'Unbounded, "Pretendard Variable", sans-serif', mono: '"DM Mono", ui-monospace, Menlo, monospace' };
  // A label that floats in the scene is a small dark plate with light text, so it reads over the cubes and over any background. A decal is text only and takes the colour of the theme.
  function drawText(lines, align, plate) {
    const cv = document.createElement('canvas'), g = cv.getContext('2d'), ms = [], px = plate ? 26 : 8, py = plate ? 14 : 5;
    let w = 0, h = 0;
    for (const ln of lines) { g.font = ln.font; const lw = Math.ceil(g.measureText(ln.text).width), lh = Math.ceil(ln.px * 1.24); ms.push([lw, lh]); w = Math.max(w, lw); h += lh; }
    cv.width = Math.max(8, w + px * 2); cv.height = Math.max(8, h + py * 2);
    if (plate) { g.fillStyle = 'rgba(7,33,28,.9)'; g.beginPath(); if (g.roundRect) g.roundRect(0, 0, cv.width, cv.height, 20); else g.rect(0, 0, cv.width, cv.height); g.fill(); }
    g.fillStyle = plate ? '#f6efe0' : '#fff'; g.textBaseline = 'top';
    let y = py;
    lines.forEach((ln, i) => { g.font = ln.font; g.globalAlpha = ln.alpha == null ? 1 : ln.alpha; g.fillText(ln.text, align === 'left' ? px : align === 'right' ? cv.width - px - ms[i][0] : (cv.width - ms[i][0]) / 2, y + ln.px * 0.13); y += ms[i][1]; });
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = aniso;
    return { tex, w: cv.width, h: cv.height };
  }
  function setLabels(texts) {
    for (const s of slots.values()) { labelRoot.remove(s.obj); s.obj.material.map.dispose(); s.obj.material.dispose(); if (s.kind === 'decal') s.obj.geometry.dispose(); }
    slots.clear();
    const k = mobile ? 1.35 : 1;
    for (const fk in forms) {
      const F = forms[fk];
      for (const id in F.anchors) {
        const an = F.anchors[id], tx = texts[id], decal = an.kind === 'decal';
        if (!tx || !tx.t) continue;
        const lines = [{ text: String(tx.t), font: `${tx.num ? 700 : 800} 64px ${tx.num ? FONT.num : FONT.main}`, px: 64 }];
        if (tx.s && !(mobile && an.lean)) for (const part of String(tx.s).split('\n')) lines.push({ text: part, font: `600 36px ${FONT.main}`, px: 36, alpha: 0.78 });
        const d = drawText(lines, 'center', !decal);
        let obj;
        if (decal) {
          const sc = Math.min(an.w / d.w, an.hgt / d.h);
          obj = new THREE.Mesh(new THREE.PlaneGeometry(d.w * sc, d.h * sc), new THREE.MeshBasicMaterial({ map: d.tex, transparent: true, depthWrite: false, opacity: 0 }));
          obj.rotation.x = -Math.PI / 2; obj.position.set(an.p[0], an.p[1], an.p[2]);
        } else {
          const sc = (an.size * k * (tx.scale || 1)) / 64;
          obj = new THREE.Sprite(new THREE.SpriteMaterial({ map: d.tex, transparent: true, depthTest: false, depthWrite: false, opacity: 0, fog: false }));
          obj.scale.set(d.w * sc, d.h * sc, 1);
          obj.center.set(an.align === 'left' ? 0 : an.align === 'right' ? 1 : 0.5, an.top ? 1 : an.align ? 0.5 : 0);
          obj.position.set(an.p[0], an.p[1], an.p[2]); obj.renderOrder = 10;
        }
        obj.visible = false;
        labelRoot.add(obj);
        slots.set(id, { obj, form: F, kind: decal ? 'decal' : 'sprite', grp: an.grp == null ? -1 : an.grp, op: 0 });
      }
    }
  }

  /* camera */
  let W = 2, H = 2, aspect = 1, dprScale = 1, force = true;
  const tanF = Math.tan(rad(FOV) / 2), poses = [];
  // Solves the camera for a stop: the shape is projected on the camera plane, and the distance and the target are chosen so that its outline fills the frame of the layout.
  function pose(s) {
    const Lf = LAYOUT[s.lay], ce = Math.cos(s.el), se = Math.sin(s.el), sa = Math.sin(s.az), ca = Math.cos(s.az), F = s.fitForm;
    if (s.tower >= 0 && mobile) {
      // on a narrow screen one employer fills the frame; every one is seen at the same scale, so the heights of the towers can be compared while the camera moves along them
      const tall = F.tw.reduce((m, w) => Math.max(m, w.h), 0), hh = (tall + 10) / 2, t = F.tw[s.tower];
      return { tx: t.x, ty: hh * 0.86 + F.lift, tz: 0, az: s.az, el: s.el, d: Math.max(hh / (tanF * Lf.h), 11 / (tanF * aspect * Lf.w)) * 1.06, cx: Lf.cx, cy: Lf.cy, r: hh * 1.6 };
    }
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9, w0 = 1e9, w1 = -1e9;
    const eat = (x, y, z, pad) => {
      const u = x * ca - z * sa, v = -x * se * sa + y * ce - z * se * ca, w = x * ce * sa + y * se + z * ce * ca;
      if (u - pad < u0) u0 = u - pad; if (u + pad > u1) u1 = u + pad; if (v - pad < v0) v0 = v - pad; if (v + pad > v1) v1 = v + pad; if (w < w0) w0 = w; if (w > w1) w1 = w;
    };
    const P = F.pos;
    for (let i = 0; i < N; i++) eat(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], 0.7);
    if (F.alt) for (let i = 0; i < N; i++) eat(F.alt[i * 3], F.alt[i * 3 + 1], F.alt[i * 3 + 2], 0.7);
    for (const id in F.anchors) {
      const a = F.anchors[id];
      if (a.kind === 'decal') continue;
      eat(a.p[0], a.p[1] + (a.top ? -1 : a.align ? 0 : 1.4), a.p[2], 2.4);
      if (a.wide) { const u = a.p[0] * ca - a.p[2] * sa; if (a.align === 'left') u1 = Math.max(u1, u + a.wide); else u0 = Math.min(u0, u - a.wide); }
    }
    const hw = (u1 - u0) / 2, hh = (v1 - v0) / 2, hd = (w1 - w0) / 2, uc = (u0 + u1) / 2, vc = (v0 + v1) / 2, wc = (w0 + w1) / 2;
    const d = Math.max(hh / (tanF * Lf.h), hw / (tanF * aspect * Lf.w)) * s.fit + hd * 0.6;
    return { tx: ca * uc - se * sa * vc + ce * sa * wc, ty: ce * vc + se * wc, tz: -sa * uc - se * ca * vc + ce * ca * wc, az: s.az, el: s.el, d, cx: Lf.cx, cy: Lf.cy, r: Math.hypot(hw, hh, hd) };
  }
  function resize() {
    const w = Math.max(2, canvas.clientWidth), h = Math.max(2, canvas.clientHeight);
    const cap = tier === 'high' ? 2 : tier === 'mid' ? 1.5 : 1.25, budget = tier === 'high' ? 6.4e6 : tier === 'mid' ? 4.2e6 : 2.6e6;
    let dpr = Math.min(window.devicePixelRatio || 1, cap) * dprScale;
    if (w * h * dpr * dpr > budget) dpr = Math.sqrt(budget / (w * h));
    renderer.setPixelRatio(Math.max(0.75, dpr));
    renderer.setSize(w, h, false);
    W = w; H = h; aspect = w / h;
    camera.aspect = aspect;
    poses.length = 0;
    for (const s of S) poses.push(pose(s));
    force = true;
  }
  resize();

  /* state */
  let warp = null;
  let pT = 0, pS = 0, time = 0, last = performance.now(), running = true, intro = 0, raf = 0, frames = 0, emaMs = 16, slow = 0, lastHoverKey = '', lastHoverGrp = -1;
  const ptr = { x: 0, y: 0, on: false, px: 0, py: 0 }, burst = { p: 0, v: 0 }, ro = new THREE.Vector3(), rdv = new THREE.Vector3(), tmpC = new THREE.Color(), tmpC2 = new THREE.Color(), todayPos = [0, 0, 0];
  const api = { bg: '#0d3b32', theme: 'pine' };
  let bgKey = -1;

  function spinOf(F, settled, dt) {
    if (!F.spin) return 0;
    if (settled) { F.easeIn = Math.min(1, F.easeIn + dt / 0.8); F.ang += F.spin * dt * F.easeIn; } else F.easeIn = 0;
    return F.ang;
  }
  const tagOf = (F, focus, i) => {
    const g = F.grp[i];
    let t = F.tag[i];
    if (g >= 0) { if (F.dim) { if (g === F.hover) t = HOVER; else if (F.sel && !F.sel.has(g)) t = PLINTH; } else if (g === focus || (F.sel && F.sel.has(g))) t = ACCENT; else if (g === F.hover) t = HOVER; }
    return t;
  };

  function startWarp(p) {
    if (warp || Math.abs(p - pS) <= 1.6) return;
    const from = clamp(Math.round(pS), 0, S.length - 1), to = clamp(Math.round(p), 0, S.length - 1);
    if (from !== to) warp = { from, to, t: 0 };
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!running && !force) { last = now; return; }
    force = false;
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now; time += dt; frames++;
    emaMs += (dt * 1000 - emaMs) * 0.05;
    if (intro < 1) intro = Math.min(1, intro + dt / 2.6);
    let k, k2, f;
    if (warp) {
      // a long jump: one move from the stop that was on screen to the stop at the end
      warp.t = Math.min(1, warp.t + dt / 1.25);
      k = warp.from; k2 = warp.to; f = warp.t;
      if (warp.t >= 1) { pS = warp.to; warp = null; startWarp(pT); }
    } else {
      pS += (pT - pS) * (1 - Math.exp(-dt * 7.5));
      if (Math.abs(pT - pS) < 0.0004) pS = pT;
      k = clamp(Math.floor(pS), 0, S.length - 1); k2 = Math.min(S.length - 1, k + 1); f = clamp(pS - k, 0, 1);
    }
    const warping = k2 !== k + 1 && k2 !== k;
    const SA = S[k], SB = S[k2], A = SA.form, B = SB.form, same = A === B;
    const m = same ? 0 : smooth(0.2, 0.8, f), mc = smooth(0.03, 0.97, f), mcol = smooth(0.4, 0.6, f);

    /* camera */
    const pa = poses[k], pb = poses[k2], lerpN = (a, b) => a + (b - a) * mc;
    ptr.px += ((ptr.on ? ptr.x : 0) - ptr.px) * 0.06; ptr.py += ((ptr.on ? ptr.y : 0) - ptr.py) * 0.06;
    const tx = lerpN(pa.tx, pb.tx), ty = lerpN(pa.ty, pb.ty), tz = lerpN(pa.tz, pb.tz), d = Math.exp(lerpN(Math.log(pa.d), Math.log(pb.d))), rr = lerpN(pa.r, pb.r);
    const az = lerpN(pa.az, pb.az) + ptr.px * 0.07 + Math.sin(time * 0.17) * 0.03, el = clamp(lerpN(pa.el, pb.el) - ptr.py * 0.04, 0.03, 1.4);
    const ce = Math.cos(el);
    camera.position.set(tx + d * ce * Math.sin(az), ty + d * Math.sin(el), tz + d * ce * Math.cos(az));
    camera.lookAt(tx, ty, tz);
    camera.near = Math.max(1, d - rr * 4); camera.far = d * 6 + 400;
    camera.setViewOffset(W, H, -(lerpN(pa.cx, pb.cx) - 0.5) * W, -(lerpN(pa.cy, pb.cy) - 0.5) * H, W, H);
    camera.updateMatrixWorld();
    scene.fog.near = d + rr * 1.3; scene.fog.far = d * 3 + rr * 5;
    const la = az - 0.95;
    key.position.set(tx + Math.sin(la) * 90, ty + 120, tz + Math.cos(la) * 90);
    key.target.position.set(tx, ty, tz);
    if (shadowsOn) { const sc = key.shadow.camera, e = rr * 1.5; sc.left = -e; sc.right = e; sc.top = e; sc.bottom = -e; sc.near = 20; sc.far = 320; sc.updateProjectionMatrix(); }

    /* theme */
    const ta = SA.theme, tb = SB.theme, sameTheme = ta === tb;
    tmpC.copy(ta.bg); if (!sameTheme) tmpC.lerp(tb.bg, mcol);
    scene.background.copy(tmpC); scene.fog.color.copy(tmpC); hemi.groundColor.copy(tmpC);
    floor.material.opacity = sameTheme ? ta.shade : ta.shade + (tb.shade - ta.shade) * mcol;
    const key2 = (warping ? 1e7 + k2 * 1e5 : 0) + (sameTheme ? k * 1000 : Math.round((k + mcol) * 1000));
    if (key2 !== bgKey) { bgKey = key2; api.bg = '#' + tmpC.getHexString(); }
    api.theme = (mcol < 0.5 ? ta : tb).name;
    const inkA = ta.ink, inkB = tb.ink;

    /* cubes */
    const wA = same ? 1 : 1 - m, wB = same ? 1 : m;
    const angA = spinOf(A, same || m === 0, dt), angB = same ? angA : spinOf(B, m === 1, dt);
    const kA = wA * wA, kB = wB * wB, a1A = wrapPi(angA) * kA, a1B = wrapPi(angB) * kB, cA = Math.cos(a1A), sA = Math.sin(a1A), cB = Math.cos(a1B), sB = Math.sin(a1B);
    const altA = A.alt ? A.altFn(time) * wA : 0, altB = !same && B.alt ? B.altFn(time) * wB : 0;
    const palA = ta.pal, palB = tb.pal, inv = 1 / 0.6, kc = 1 - Math.exp(-dt * 9), kOff = 1 - Math.exp(-dt * 10);
    const pickF = m < 0.5 ? A : B, canPick = ptr.on && pickF.pick && (m < 0.12 || m > 0.88), pushAmp = (m < 0.5 ? A.push : B.push);
    if (ptr.on) { ro.copy(camera.position); rdv.set(ptr.x, -ptr.y, 0.5).unproject(camera).sub(ro).normalize(); }
    const rox = ro.x, roy = ro.y, roz = ro.z, rdx = rdv.x, rdy = rdv.y, rdz = rdv.z, PR = 3.4, PR2 = PR * PR;
    burst.v += (-burst.p * 60 - burst.v * 9) * dt; burst.p += burst.v * dt;
    const bcx = (m < 0.5 ? A : B).c[0], bcy = (m < 0.5 ? A : B).c[1], bcz = (m < 0.5 ? A : B).c[2], bp = burst.p;
    let best = -1, bestT = 1e9;
    const Ap = A.pos, Bp = B.pos, Aalt = A.alt, Balt = B.alt, Amul = A.mul, Bmul = B.mul, Apx = A.pivot, Bpx = B.pivot, Ay = A.axis === 'y', By = B.axis === 'y';
    const fA = SA.focus, fB = SB.focus, introOn = intro < 1;
    for (let i = 0; i < N; i++) {
      const i3 = i * 3;
      let mi = (m - dl[i]) * inv;
      mi = mi <= 0 ? 0 : mi >= 1 ? 1 : mi * mi * (3 - 2 * mi);
      let x = 0, y = 0, z = 0, sc = 1, ry = 0, rz = 0, jt = 0;
      if (mi < 1) {
        let ax = Ap[i3], ay = Ap[i3 + 1], az2 = Ap[i3 + 2], s = A.scl[i];
        if (altA > 0) { ax += (Aalt[i3] - ax) * altA; ay += (Aalt[i3 + 1] - ay) * altA; az2 += (Aalt[i3 + 2] - az2) * altA; if (A.altScl) s += (A.altScl - s) * altA; }
        if (A.spin) {
          const mu = Amul ? Amul[i] : 1;
          if (mu !== 0) {
            let c = cA, sn = sA, a = a1A;
            if (mu !== 1) { a = wrapPi(angA * mu) * kA; c = Math.cos(a); sn = Math.sin(a); }
            if (Ay) { const dx = ax - Apx[0], dz = az2 - Apx[2]; ax = Apx[0] + dx * c + dz * sn; az2 = Apx[2] - dx * sn + dz * c; ry += a * (1 - mi); } else { const dx = ax - Apx[0], dy = ay - Apx[1]; ax = Apx[0] + dx * c - dy * sn; ay = Apx[1] + dx * sn + dy * c; rz += a * (1 - mi); }
          }
        }
        x = ax; y = ay; z = az2; sc = s; jt = A.jit[i];
      }
      if (mi > 0) {
        let bx = Bp[i3], by = Bp[i3 + 1], bz = Bp[i3 + 2], s = B.scl[i];
        if (altB > 0) { bx += (Balt[i3] - bx) * altB; by += (Balt[i3 + 1] - by) * altB; bz += (Balt[i3 + 2] - bz) * altB; if (B.altScl) s += (B.altScl - s) * altB; }
        if (B.spin) {
          const mu = Bmul ? Bmul[i] : 1;
          if (mu !== 0) {
            let c = cB, sn = sB, a = a1B;
            if (mu !== 1) { a = wrapPi(angB * mu) * kB; c = Math.cos(a); sn = Math.sin(a); }
            if (By) { const dx = bx - Bpx[0], dz = bz - Bpx[2]; bx = Bpx[0] + dx * c + dz * sn; bz = Bpx[2] - dx * sn + dz * c; ry += a * mi; } else { const dx = bx - Bpx[0], dy = by - Bpx[1]; bx = Bpx[0] + dx * c - dy * sn; by = Bpx[1] + dx * sn + dy * c; rz += a * mi; }
          }
        }
        if (mi >= 1) { x = bx; y = by; z = bz; sc = s; jt = B.jit[i]; } else { x += (bx - x) * mi; y += (by - y) * mi; z += (bz - z) * mi; sc += (s - sc) * mi; jt += (B.jit[i] - jt) * mi; }
      }
      let fly = 0;
      if (mi > 0 && mi < 1) { fly = Math.sin(mi * Math.PI); y += fly * arc[i]; x += fly * sway[i]; sc *= 1 - fly * 0.12; }
      const bob = Math.sin(time * 1.15 + ph[i]);
      y += bob * (0.03 + jt);
      if (jt > 0.1) { x += Math.cos(time * 0.7 + ph[i] * 1.7) * jt * 0.7; z += Math.sin(time * 0.6 + ph[i] * 2.3) * jt * 0.7; }
      if (bp > 0.002 || bp < -0.002) { const e = bp * bk[i]; x += (x - bcx) * e; y += (y - bcy) * e * 0.7; z += (z - bcz) * e; }
      let itro = 1;
      if (introOn) { let e = (intro - dl[i] * 1.6) / 0.36; e = e <= 0 ? 0 : e >= 1 ? 1 : 1 - (1 - e) * (1 - e) * (1 - e); itro = e; x = sc0[i3] + (x - sc0[i3]) * e; y = sc0[i3 + 1] + (y - sc0[i3 + 1]) * e; z = sc0[i3 + 2] + (z - sc0[i3 + 2]) * e; sc *= 0.3 + 0.7 * e; fly = Math.max(fly, 1 - e); }
      // the pointer pushes the cubes it passes over, and the nearest one under it is the one picked
      let ox = 0, oy = 0, oz = 0;
      if (ptr.on) {
        const vx = x - rox, vy = y - roy, vz = z - roz, t = vx * rdx + vy * rdy + vz * rdz;
        if (t > 0) {
          const qx = vx - rdx * t, qy = vy - rdy * t, qz = vz - rdz * t, d2 = qx * qx + qy * qy + qz * qz;
          if (d2 < PR2) { const dd = Math.sqrt(d2) || 0.001, fo = 1 - dd / PR, am = fo * fo * pushAmp / dd; ox = qx * am; oy = qy * am; oz = qz * am; }
          if (canPick && d2 < 0.42 && t < bestT && pickF.grp[i] >= 0) { bestT = t; best = i; }
        }
      }
      off[i3] += (ox - off[i3]) * kOff; off[i3 + 1] += (oy - off[i3 + 1]) * kOff; off[i3 + 2] += (oz - off[i3 + 2]) * kOff;
      x += off[i3]; y += off[i3 + 1]; z += off[i3 + 2];
      if (i === N - 1) { todayPos[0] = x; todayPos[1] = y; todayPos[2] = z; sc *= 1.12 + bob * 0.05; }
      // matrix: rotation about y and z from the formations, plus a tumble while a cube is in flight
      const o = i * 16, s = sc * 0.9;
      if (fly < 0.002 && ry === 0 && rz === 0) {
        M4[o] = s; M4[o + 1] = 0; M4[o + 2] = 0; M4[o + 4] = 0; M4[o + 5] = s; M4[o + 6] = 0; M4[o + 8] = 0; M4[o + 9] = 0; M4[o + 10] = s;
      } else {
        const hy = ry * 0.5, hz = rz * 0.5, sy = Math.sin(hy), cy = Math.cos(hy), sz = Math.sin(hz), cz = Math.cos(hz);
        let qx = sy * sz, qy = sy * cz, qz = cy * sz, qw = cy * cz;
        if (fly >= 0.002) {
          const ha = fly * tam[i] * 0.5, sh = Math.sin(ha), tw = Math.cos(ha), ux = tax[i3] * sh, uy = tax[i3 + 1] * sh, uz = tax[i3 + 2] * sh;
          const nx = qw * ux + qx * tw + qy * uz - qz * uy, ny = qw * uy - qx * uz + qy * tw + qz * ux, nz = qw * uz + qx * uy - qy * ux + qz * tw, nw = qw * tw - qx * ux - qy * uy - qz * uz;
          qx = nx; qy = ny; qz = nz; qw = nw;
        }
        const x2 = qx + qx, y2 = qy + qy, z2 = qz + qz, xx = qx * x2, xy = qx * y2, xz = qx * z2, yy = qy * y2, yz = qy * z2, zz = qz * z2, wx = qw * x2, wy = qw * y2, wz = qw * z2;
        M4[o] = (1 - (yy + zz)) * s; M4[o + 1] = (xy + wz) * s; M4[o + 2] = (xz - wy) * s;
        M4[o + 4] = (xy - wz) * s; M4[o + 5] = (1 - (xx + zz)) * s; M4[o + 6] = (yz + wx) * s;
        M4[o + 8] = (xz + wy) * s; M4[o + 9] = (yz - wx) * s; M4[o + 10] = (1 - (xx + yy)) * s;
      }
      M4[o + 3] = 0; M4[o + 7] = 0; M4[o + 11] = 0; M4[o + 12] = x; M4[o + 13] = y; M4[o + 14] = z; M4[o + 15] = 1;
      // colour
      let tA = tagOf(A, fA, i), tB = same ? (fA === fB ? tA : tagOf(B, fB, i)) : tagOf(B, fB, i);
      if (i === N - 1) { tA = ACCENT; tB = ACCENT; }
      const cm = same ? (fA === fB ? 0 : mcol) : mi, a3 = tA * 3, b3 = tB * 3;
      const r = palA[a3] + (palB[b3] - palA[a3]) * cm, g = palA[a3 + 1] + (palB[b3 + 1] - palA[a3 + 1]) * cm, bl = palA[a3 + 2] + (palB[b3 + 2] - palA[a3 + 2]) * cm;
      cur[i3] += (r - cur[i3]) * kc; cur[i3 + 1] += (g - cur[i3 + 1]) * kc; cur[i3 + 2] += (bl - cur[i3 + 2]) * kc;
      COL[i3] = cur[i3]; COL[i3 + 1] = cur[i3 + 1]; COL[i3 + 2] = cur[i3 + 2];
      const tg = cm < 0.5 ? tA : tB, gt = (i === N - 1 ? 1.25 : tg === ACCENT ? 0.5 : tg === HOVER ? 0.2 : 0) * itro;
      GLOW[i] += (gt - GLOW[i]) * kc;
    }
    cubes.instanceMatrix.needsUpdate = true; cubes.instanceColor.needsUpdate = true; glow.needsUpdate = true;
    halo.position.set(todayPos[0], todayPos[1], todayPos[2]);
    const thNow = mcol < 0.5 ? ta : tb;
    halo.material.color.copy(thNow.name === 'ember' ? thNow.ink : tmpC.setRGB(1, 0.5, 0.2));
    halo.material.opacity = (0.42 + Math.sin(time * 2.2) * 0.12) * Math.min(1, intro * 1.4);
    halo.scale.setScalar(6 + Math.sin(time * 2.2) * 0.7);

    /* hover */
    const hg = best >= 0 ? pickF.grp[best] : -1;
    if (pickF.hover !== hg) pickF.hover = hg;
    for (const fk in forms) if (forms[fk] !== pickF && forms[fk].hover !== -1) forms[fk].hover = -1;
    const hk = hg >= 0 || (canPick && pickF.key === 'block' && best >= 0) ? pickF.key : '';
    if (onHover && (hk !== lastHoverKey || hg !== lastHoverGrp)) { lastHoverKey = hk; lastHoverGrp = hg; onHover(hk, hg); }

    /* labels */
    for (const [lid, s] of slots) {
      const w = s.form === A ? (same ? 1 : 1 - m) : s.form === B ? m : 0, st = same ? (f < 0.5 ? SA : SB) : s.form === A ? SA : SB;
      let target = w > 0.7 ? 1 : 0;
      if (target && st.hide && lid.startsWith(st.hide)) target = 0;
      if (target && s.grp >= 0 && s.kind !== 'decal') {
        const focus = st.form === s.form ? st.focus : -1, hot = s.form.hover, sel = s.form.sel;
        if (focus >= 0 || (sel && sel.size)) target = s.grp === focus || s.grp === hot || (sel && sel.has(s.grp)) ? 1 : s.form.solo ? 0 : 0.78;
      }
      s.op += (target - s.op) * (1 - Math.exp(-dt * 8));
      const vis = s.op > 0.015;
      s.obj.visible = vis;
      if (vis) { s.obj.material.opacity = s.op; if (s.kind === 'decal') s.obj.material.color.copy(thNow.deco); }
    }

    renderer.render(scene, camera);

    /* keep the frame rate: first fewer pixels, then no shadows */
    if (frames > 120 && emaMs > 24) { if (++slow > 90) { slow = 0; if (dprScale > 0.62) { dprScale *= 0.84; resize(); } else if (shadowsOn) { shadowsOn = false; renderer.shadowMap.enabled = false; key.castShadow = false; mat.needsUpdate = true; floor.material.needsUpdate = true; } } } else slow = 0;
  }

  // draw once so every program and texture is ready before the page shows
  renderer.compile(scene, camera);
  raf = requestAnimationFrame(frame);

  const onVis = () => { running = !document.hidden && api.active; last = performance.now(); };
  document.addEventListener('visibilitychange', onVis);

  return Object.assign(api, {
    active: true, n: N, tier,
    setProgress(p) { pT = clamp(p, 0, S.length - 1); startWarp(pT); },
    jump(p) { warp = null; pT = pS = clamp(p, 0, S.length - 1); },
    pointer(x, y, on) { ptr.x = x; ptr.y = y; ptr.on = on; },
    select(key, set) { if (forms[key]) forms[key].sel = set && set.size ? set : null; },
    hovered() { return lastHoverKey ? { key: lastHoverKey, grp: lastHoverGrp } : null; },
    burst() { burst.v += 5.5; },
    setLabels,
    relayout(m) { if (m === mobile) return false; mobile = m; buildForms(); resize(); return true; },
    resize,
    setActive(on) { api.active = on; onVis(); },
    stats() { const i = renderer.info, f = {}; for (const k in forms) f[k] = [forms[k].used, forms[k].spare, forms[k].lift]; return { ms: emaMs, calls: i.render.calls, tris: i.render.triangles, dpr: renderer.getPixelRatio(), w: W, h: H, shadows: shadowsOn, p: pS, frames, forms: f }; },
    dispose() { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', onVis); renderer.dispose(); },
  });
}
