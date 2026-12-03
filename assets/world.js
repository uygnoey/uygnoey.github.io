/* yeongyu.me — the stage.
   One sheet for every month of the career. The same sheets are stacked again into a new shape at every stop.
   The page names a stop; the stage goes there in its own time, from wherever the sheets are. */
const TAU = Math.PI * 2;
const BASE = 0, PLINTH = 1, ACCENT = 2, DARK = 3, SOFT = 4, HOVER = 5;
const TH = 0.86; // thickness of a sheet; the sheets of a pile are one unit apart
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rad = (d) => (d * Math.PI) / 180;
function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* ---------- turning ---------- */
// A sheet lies flat by default: its length along x, its thickness along y, its width along z.
const qAxis = (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
const qMul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const QI = [0, 0, 0, 1], qY = (a) => qAxis(0, 1, 0, a), qZ = (a) => qAxis(0, 0, 1, a);
const QWX = qAxis(0, 0, 1, -Math.PI / 2); // stands up, faces along x: length is height
const QWZ = qAxis(1, 0, 0, Math.PI / 2); // stands up, faces the viewer: width is height
// turns sheet i of a working shape about a vertical line
function turnY(W, i, a, cx = 0, cz = 0) {
  const c = Math.cos(a), s = Math.sin(a), i3 = i * 3, i4 = i * 4, P = W.P, Q = W.Q, x = P[i3] - cx, z = P[i3 + 2] - cz;
  P[i3] = cx + x * c + z * s; P[i3 + 2] = cz - x * s + z * c;
  const sy = Math.sin(a / 2), cy = Math.cos(a / 2), qx = Q[i4], qy = Q[i4 + 1], qz = Q[i4 + 2], qw = Q[i4 + 3];
  Q[i4] = cy * qx + sy * qz; Q[i4 + 1] = cy * qy + sy * qw; Q[i4 + 2] = cy * qz - sy * qx; Q[i4 + 3] = cy * qw - sy * qy;
}
const setQ = (W, i, q) => { const i4 = i * 4; W.Q[i4] = q[0]; W.Q[i4 + 1] = q[1]; W.Q[i4 + 2] = q[2]; W.Q[i4 + 3] = q[3]; };

/* ---------- shapes ----------
   A shape is a list of sheets: p (centre), z (length, thickness, width), q (turn), tag (colour role), grp (what it stands for), pile (sheets that move together under the pointer).
   The list is in the order the sheets sit in space, so the same sheet goes to a near place in the next shape. */
function finish(list, M, o = {}) {
  const n = Math.min(list.length, M);
  if (list.length > M) console.warn('stage: a shape asks for more sheets than there are', list.length, M);
  const P = new Float32Array(M * 3), Z = new Float32Array(M * 3), Q = new Float32Array(M * 4), TAG = new Uint8Array(M), GRP = new Int16Array(M).fill(-1), PILE = new Int16Array(M), OUT = new Float32Array(M * 3), AMP = new Float32Array(M), HID = new Uint8Array(M);
  const out = Array.isArray(o.out) ? o.out : [0, 0, 0];
  for (let i = 0; i < M; i++) {
    const hidden = i >= n, s = hidden ? list[n ? Math.floor((i * 0.618034 * n) % n) : 0] : list[i], q = (s && s.q) || QI, i3 = i * 3;
    if (!s) continue;
    P[i3] = s.p[0]; P[i3 + 1] = s.p[1]; P[i3 + 2] = s.p[2];
    // a sheet the shape has no place for shrinks to nothing inside another one
    Z[i3] = hidden ? 0.0006 : s.z[0] / 2; Z[i3 + 1] = hidden ? 0.0006 : s.z[1] / 2; Z[i3 + 2] = hidden ? 0.0006 : s.z[2] / 2;
    Q[i * 4] = q[0]; Q[i * 4 + 1] = q[1]; Q[i * 4 + 2] = q[2]; Q[i * 4 + 3] = q[3];
    TAG[i] = s.tag == null ? BASE : s.tag; HID[i] = hidden ? 1 : 0;
    if (!hidden) { GRP[i] = s.grp == null ? -1 : s.grp; PILE[i] = s.pile == null ? 0 : s.pile; AMP[i] = s.amp == null ? 1 : s.amp; }
    const d = s.out || out; OUT[i3] = d[0]; OUT[i3 + 1] = d[1]; OUT[i3 + 2] = d[2];
  }
  return Object.assign({ P, Z, Q, TAG, GRP, PILE, OUT, AMP, HID, used: n, anchors: {}, pick: false, riffle: 2.5, sigma: 3, outCam: o.out === 'cam', sel: null, hover: -1, dim: false, solo: false, spin: 0, ang: 0 }, o);
}

// the tower: one sheet a month, the newest on top
function fMono(M) {
  const r = mulberry(11), L = [];
  for (let i = 0; i < M; i++) {
    const jan = i % 12 === 1, w = 52 + (jan ? 3.4 : 0) - r() * 1.6, d = 52 + (jan ? 3.4 : 0) - r() * 1.6;
    L.push({ p: [(r() - 0.5) * 0.8, i + 0.5, (r() - 0.5) * 0.8], z: [w, TH, d], q: qY((r() - 0.5) * 0.06), tag: i === M - 1 ? ACCENT : BASE, grp: i });
  }
  return finish(L, M, { pick: true, out: 'cam', riffle: 6.5, sigma: 4.2, spin: 0.06,
    anim(t, W, F, env) {
      for (let i = 0; i < M; i++) turnY(W, i, 0.09 * Math.sin(t * 0.5 - i * 0.055) + env.twist * (i / M - 0.3) * 0.9 + env.burst * (i / M - 0.5) * 2.8);
      W.P[(M - 1) * 3 + 1] += 1 + Math.sin(t * 1.5) * 0.28;
    } });
}
// six fields: the tower comes apart into six blocks
function fStrata(M, az) {
  const r = mulberry(23), L = [], G = 6, per = Math.floor(M / G), pitch = 0.62, gap = 5.6, anchors = {}, rx = Math.cos(az), rz = -Math.sin(az);
  let i = 0;
  for (let g = 0; g < G; g++) {
    const n = g === G - 1 ? M - i : per, sx = (g % 2 ? 1 : -1) * 6.5, sz = (g % 2 ? -1 : 1) * 3.5, yaw = (g % 2 ? 1 : -1) * 0.13, y0 = g * (per * pitch + gap);
    for (let j = 0; j < n; j++, i++) L.push({ p: [sx + (r() - 0.5) * 0.7, y0 + (j + 0.5) * pitch, sz + (r() - 0.5) * 0.7], z: [44 - r() * 1.2, pitch * 0.82, 44 - r() * 1.2], q: qY(yaw + (r() - 0.5) * 0.05), tag: i === M - 1 ? ACCENT : BASE, pile: g });
    anchors['strata.' + g] = { p: [sx + rx * 33, y0 + (n * pitch) / 2, sz + rz * 33], size: 3.1, align: 'left', wide: 19 };
  }
  return finish(L, M, { anchors, out: 'cam', riffle: 4, sigma: 3.2, anim(t, W) { for (let k = 0; k < M; k++) W.P[k * 3 + 1] += Math.sin(t * 0.8 + Math.min(G - 1, Math.floor(k / per)) * 1.3) * 0.55; } });
}
// the line of time: the same sheets on their edge, the oldest on the left. Only the months of the employer on stage rise.
function fShelf(M, spans, mobile) {
  const L = [], anchors = {}, H = 7.5, D = 13, UP = 14.5, x0 = -(M - 1) / 2;
  for (let i = 0; i < M; i++) { const jan = i % 12 === 1; L.push({ p: [x0 + i, H / 2, jan ? 0.8 : 0], z: [H, TH, D + (jan ? 1.6 : 0)], q: QWX, tag: BASE, grp: i }); }
  spans.forEach((s, k) => { anchors['sky.' + k] = { p: [x0 + (s.a + s.b) / 2, UP + 1.6, 1.6], size: mobile ? 1.5 : 1.7, grp: k }; });
  for (let i = 1, y = 0; i + 5 < M; i += 12, y++) anchors['yr.' + y] = { kind: 'decal', p: [x0 + i + 5.5, 0.06, D / 2 + 3.2], w: 8.5, hgt: 2.4 };
  return finish(L, M, { anchors, pick: true, riffle: 2.4, sigma: 2.2, out: [0, 1, 0], solo: true, x0,
    focus(W, f) { for (let i = f.a; i <= f.b; i++) { W.Z[i * 3] = UP / 2; W.P[i * 3 + 1] = UP / 2; W.P[i * 3 + 2] += 1.6; W.TAG[i] = ACCENT; } } });
}
// five steps, from a heap of raw files to one standard pile. The sheet of this month travels the line.
function fPipe(M, mobile) {
  const r = mulberry(41), L = [], anchors = {}, per = Math.floor((M - 1) / 5), X = [-40, -20, 0, 20, 40];
  for (let k = 0; k < 5; k++) {
    const n = k === 4 ? M - 1 - per * 4 : per;
    for (let j = 0; j < n; j++) {
      const y = j + 0.5, x = X[k];
      if (k === 0) L.push({ p: [x + (r() - 0.5) * 4.6, y * 1.04, (r() - 0.5) * 4.6], z: [9 + r() * 7, TH, 9 + r() * 7], q: qMul(qY((r() - 0.5) * 1.5), qAxis(1, 0, 0, (r() - 0.5) * 0.16)), tag: r() < 0.3 ? SOFT : BASE, pile: k });
      else if (k === 1) { const bar = j % 3 === 1; L.push({ p: [x + (bar ? -2.2 : 0), y, 0], z: [bar ? 8.6 : 13, TH, 13], q: QI, tag: bar ? DARK : BASE, pile: k }); }
      else if (k === 2) { const w = 15.5 - (j / Math.max(1, n - 1)) * 8; L.push({ p: [x, y, 0], z: [w, TH, w], q: QI, tag: BASE, pile: k }); }
      else L.push({ p: [x, y, 0], z: [12.5, TH, 12.5], q: QI, tag: k === 4 && j >= n - 2 ? SOFT : BASE, pile: k });
    }
    anchors['pipe.' + k] = { p: [X[k], -1.6, 9.5], size: mobile ? 2.1 : 2.3, top: true, lean: true };
  }
  const tv = L.length;
  L.push({ p: [X[0], per + 3, 0], z: [10.5, TH, 10.5], q: QI, tag: ACCENT, pile: 9, amp: 0 });
  return finish(L, M, { anchors, X, out: [0, 0, 1], riffle: 2.6, sigma: 2.6,
    anim(t, W) {
      const u = ((t % 10) / 10) * 5, k = Math.min(4, Math.floor(u)), f = u - k, i3 = tv * 3, hop = smooth(0.3, 1, f);
      let x = X[k] + (X[Math.min(4, k + 1)] - X[k]) * hop, y = per + 2.4 + Math.sin(hop * Math.PI) * 7.5, s = 1;
      if (k === 4) { const go = smooth(0.45, 1, f); x = X[4] + go * 13; y = per + 2.4 - go * 2; s = 1 - go; } else if (k === 0) s = smooth(0, 0.22, f);
      W.P[i3] = x; W.P[i3 + 1] = y; W.Z[i3] *= s; W.Z[i3 + 2] *= s; W.Z[i3 + 1] *= Math.max(0.02, s);
    } });
}
// zero: the sheets stand in a ring
function fZero(M) {
  const L = [], RX = 19, RY = 29, CY = 36, N = 720, pts = [], acc = [0];
  for (let k = 0; k <= N; k++) { const a = Math.PI / 2 - (k / N) * TAU; pts.push([RX * Math.cos(a), RY * Math.sin(a), a]); if (k) acc.push(acc[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1])); }
  // a place on the outline by its share of the length, and the way the outline faces there
  const at = (s) => {
    const want = (((s % 1) + 1) % 1) * acc[N];
    let lo = 0, hi = N;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (acc[mid] <= want) lo = mid; else hi = mid; }
    const a = pts[lo][2] + (pts[hi][2] - pts[lo][2]) * ((want - acc[lo]) / (acc[hi] - acc[lo] || 1));
    return [RX * Math.cos(a), RY * Math.sin(a), Math.atan2(Math.sin(a) / RY, Math.cos(a) / RX)];
  };
  for (let i = 0; i < M; i++) { const [x, y, n] = at(i / M); L.push({ p: [x, CY + y, 0], z: [11, TH, 9], q: qZ(n), tag: BASE }); }
  return finish(L, M, { out: [0, 0, 1], riffle: 3.4, sigma: 3.4,
    anim(t, W) {
      for (let i = 0; i < M; i++) {
        const [x, y, n] = at(i / M + t * 0.006), i3 = i * 3, i4 = i * 4;
        W.P[i3] = x; W.P[i3 + 1] = CY + y; W.Z[i3] = 5.5 + 1.25 * Math.sin((i / M) * TAU * 3 - t * 1.3);
        W.Q[i4] = 0; W.Q[i4 + 1] = 0; W.Q[i4 + 2] = Math.sin(n / 2); W.Q[i4 + 3] = Math.cos(n / 2);
      }
      W.TAG[Math.floor(t * 9) % M] = ACCENT;
    } });
}
// query times: a pile for each query, as tall as its seconds. After the fix each pile is pressed down to its new time.
function fPerf(M, rows, after) {
  const L = [], anchors = {}, n = rows.length, sum = rows.reduce((a, r) => a + r[0], 0), unit = sum / M, cnt = rows.map((r) => Math.max(1, Math.floor(r[0] / unit)));
  let left = M - cnt.reduce((a, b) => a + b, 0);
  const order = rows.map((r, j) => [r[0] / unit - Math.floor(r[0] / unit), j]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; left > 0; k = (k + 1) % n, left--) cnt[order[k][1]]++;
  while (left < 0) { cnt[cnt.indexOf(Math.max(...cnt))]--; left++; }
  rows.forEach((r, j) => {
    const x = (j - (n - 1) / 2) * 13, h = after ? Math.max(0.22, r[1] / unit) : cnt[j], th = h / cnt[j];
    for (let k = 0; k < cnt[j]; k++) L.push({ p: [x, (k + 0.5) * th, 0], z: [9.4, after ? th : TH, 9.4], q: QI, tag: after ? ACCENT : BASE, grp: j, pile: j });
    anchors[(after ? 'perfB.' : 'perfA.') + j] = { p: [x, h + 1.6 + (after && j % 2 ? 6.6 : 0), 0], size: 2.9 };
  });
  return finish(L, M, { anchors, pick: true, out: [0, 0, 1], riffle: after ? 0.001 : 2.6, sigma: 2.4 });
}
// the loop: four piles in a ring, sheets passing from one to the next, and one pile in the middle that decides
function fLoop(M, steps) {
  const L = [], anchors = {}, R = 25, per = Math.floor((M * 0.64) / steps), mid = Math.floor(M * 0.2), ang = (k) => Math.PI * 0.75 - k * (TAU / steps);
  for (let k = 0; k < steps; k++) {
    const a = ang(k), x = Math.cos(a) * R, z = Math.sin(a) * R;
    for (let j = 0; j < per; j++) L.push({ p: [x, j + 0.5, z], z: [11.5, TH, 11.5], q: qY(Math.PI / 4 - a), tag: BASE, pile: k });
    anchors['loop.' + k] = { p: [x, per + 10.5, z], size: 2.25 };
  }
  for (let j = 0; j < mid; j++) L.push({ p: [0, j + 0.5, 0], z: [13, TH, 13], q: QI, tag: j === mid - 1 ? ACCENT : SOFT, pile: steps });
  anchors['loop.c'] = { p: [0, mid + 2.6, 0], size: 2.25 };
  const first = L.length, tr = M - first;
  for (let j = 0; j < tr; j++) L.push({ p: [R, per + 4, 0], z: [6.6, TH, 6.6], q: QI, tag: SOFT, pile: steps + 1 + j, amp: 0 });
  return finish(L, M, { anchors, out: [0, 1, 0], riffle: 2.4, sigma: 2.6,
    anim(t, W) {
      for (let j = 0; j < tr; j++) {
        const s = (t * 0.03 + j / tr) % 1, a = ang(0) - s * TAU, i = first + j;
        W.P[i * 3] = Math.cos(a) * R; W.P[i * 3 + 2] = Math.sin(a) * R; W.P[i * 3 + 1] = per + 1.3 + Math.abs(Math.sin(s * Math.PI * steps)) * 6;
        setQ(W, i, qY(Math.PI / 4 - a));
      }
    } });
}
// 60 GB in, 100 MB out: the pile is pressed flat inside the frame of its first size
function fCompress(M) {
  const L = [], n = M - 4, Wd = 26, pitch = 0.5, tall = n * pitch, flat = pitch / 600;
  for (let i = 0; i < n; i++) L.push({ p: [0, (i + 0.5) * pitch, 0], z: [Wd, pitch * 0.8, Wd], q: QI, tag: BASE });
  for (let c = 0; c < 4; c++) L.push({ p: [(c & 1 ? 1 : -1) * (Wd / 2 + 0.9), tall / 2, (c & 2 ? 1 : -1) * (Wd / 2 + 0.9)], z: [tall, 0.7, 0.7], q: QWX, tag: PLINTH, amp: 0 });
  const anchors = { 'cmp.a': { p: [Wd / 2 + 3, tall - 1.4, Wd / 2 + 1], size: 2.7, align: 'left', wide: 11 }, 'cmp.b': { p: [Wd / 2 + 3, 1.6, Wd / 2 + 1], size: 2.7, align: 'left', wide: 12 } };
  return finish(L, M, { anchors, out: 'cam', riffle: 3, sigma: 5,
    anim(t, W, F, env) {
      // the scene opens on the full pile; it is pressed a moment later
      const u = (env.since % 10) / 10, e = smooth(0.26, 0.38, u) - smooth(0.84, 0.96, u), p = pitch + (flat - pitch) * e;
      for (let i = 0; i < n; i++) { W.P[i * 3 + 1] = (i + 0.5) * p; W.Z[i * 3 + 1] = p * 0.4; if (e > 0.5) W.TAG[i] = ACCENT; }
    } });
}
// a strand: every sheet is a rung, turned a little more than the one below
function fHelix(M) {
  const L = [];
  for (let i = 0; i < M; i++) L.push({ p: [0, i * 0.62 + 0.4, 0], z: [27, 0.56, 4.6], q: qY(i * 0.2), tag: i % 10 === 5 ? ACCENT : BASE });
  return finish(L, M, { out: 'cam', riffle: 3.2, sigma: 4, spin: 0.26 });
}
// a lock that opens
function fLock(M) {
  const L = [], body = 38, legs = 15, BW = 40, BD = 15, RO = 15.5, RI = 9.5, cy = body + legs, lx = (RO + RI) / 2;
  for (let j = 0; j < body; j++) L.push({ p: [0, j + 0.5, 0], z: [BW - (j === 0 || j === body - 1 ? 1.4 : 0), TH, BD], q: QI, tag: BASE, pile: 0 });
  const s0 = L.length;
  for (let j = 0; j < legs; j++) for (const s of [-1, 1]) L.push({ p: [s * lx, body + j + 0.5, 0], z: [RO - RI, TH, 6], q: QI, tag: SOFT, pile: 1 });
  for (let j = 0; j < Math.ceil(RO); j++) {
    const dy = j + 0.5, xo = Math.sqrt(Math.max(0, RO * RO - dy * dy)), xi = dy < RI ? Math.sqrt(RI * RI - dy * dy) : 0;
    if (xo < 1.2) continue;
    if (xi > 1) for (const s of [-1, 1]) L.push({ p: [s * (xo + xi) / 2, cy + dy, 0], z: [xo - xi, TH, 6], q: QI, tag: SOFT, pile: 1 });
    else L.push({ p: [0, cy + dy, 0], z: [xo * 2, TH, 6], q: QI, tag: SOFT, pile: 1 });
  }
  const s1 = L.length;
  L.push({ p: [0, body * 0.58, BD / 2 + 0.25], z: [5.6, 0.6, 5.6], q: qMul(qZ(Math.PI / 4), QWZ), tag: ACCENT, pile: 2, amp: 0 });
  L.push({ p: [0, body * 0.58 - 5.2, BD / 2 + 0.25], z: [2.6, 0.6, 7], q: QWZ, tag: ACCENT, pile: 2, amp: 0 });
  return finish(L, M, { out: [0, 0, 1], riffle: 2.6, sigma: 3,
    anim(t, W) {
      const u = (t % 7.5) / 7.5, e = smooth(0.46, 0.56, u) - smooth(0.86, 0.97, u);
      if (e <= 0) return;
      for (let i = s0; i < s1; i++) { W.P[i * 3 + 1] += 3.4 * e; turnY(W, i, -0.95 * e, -lx, 0); }
    } });
}
// under a second: a dial of sixty marks and a hand that does not wait
function fClock(M) {
  const L = [], R = 26, CY = 30, RD = 19.5, dial = clamp(M - 63, 12, 44);
  for (let k = 0; k < 60; k++) { const a = Math.PI / 2 - (k / 60) * TAU, big = k % 5 === 0, len = big ? 6.6 : 3.4, rr = R - len / 2; L.push({ p: [Math.cos(a) * rr, CY + Math.sin(a) * rr, 0], z: [len, big ? 1.15 : 0.7, 3.2], q: qZ(a), tag: big ? BASE : SOFT, pile: 0 }); }
  for (let j = 0; j < dial; j++) { const y = -RD + ((j + 0.5) / dial) * RD * 2; L.push({ p: [0, CY + y, -2.6], z: [2 * Math.sqrt(Math.max(0.2, RD * RD - y * y)), ((RD * 2) / dial) * 0.86, 2], q: QI, tag: PLINTH, pile: 1 }); }
  const h0 = L.length;
  L.push({ p: [0, CY, 1.2], z: [13, 1.5, 1.4], q: QI, tag: BASE, pile: 2, amp: 0 }, { p: [0, CY, 2.7], z: [19, 0.9, 1.2], q: QI, tag: ACCENT, pile: 3, amp: 0 }, { p: [0, CY, 2.2], z: [3, 3, 3.6], q: QI, tag: DARK, pile: 4, amp: 0 });
  const hand = (W, i, len, a) => { W.P[i * 3] = Math.cos(a) * (len / 2 - 2); W.P[i * 3 + 1] = CY + Math.sin(a) * (len / 2 - 2); setQ(W, i, qZ(a)); };
  return finish(L, M, { out: [0, 0, 1], riffle: 2.2, sigma: 2.4, anim(t, W) { hand(W, h0, 13, Math.PI / 2 - t * 0.2); hand(W, h0 + 1, 19, Math.PI / 2 - t * 2.4); } });
}
// < / > : three leaning piles and a cursor
function fCode(M) {
  const L = [], n = Math.floor((M - 1) / 3), mid = (n - 1) / 2, k = 0.62;
  for (let j = 0; j < n; j++) L.push({ p: [-33 + Math.abs(j - mid) * k, j + 0.5, 0], z: [7.5, TH, 9], q: QI, tag: BASE, pile: 0 });
  for (let j = 0; j < n; j++) L.push({ p: [(j - mid) * 0.36, j + 0.5, 0], z: [6.5, TH, 9], q: QI, tag: SOFT, pile: 1 });
  for (let j = 0; j < n; j++) L.push({ p: [33 - Math.abs(j - mid) * k, j + 0.5, 0], z: [7.5, TH, 9], q: QI, tag: BASE, pile: 2 });
  const cur = L.length;
  L.push({ p: [46, 1.2, 0], z: [9.5, 2.2, 5], q: QI, tag: ACCENT, pile: 3, amp: 0 });
  return finish(L, M, { out: [0, 0, 1], riffle: 3, sigma: 3.2, anim(t, W) { if (t % 1.15 > 0.62) { W.Z[cur * 3 + 1] = 0.02; W.P[cur * 3 + 1] = 0.05; } } });
}
// the sun over a field of panels
function fSun(M) {
  const L = [], CY = 41, RC = 13, core = 26, rays = 22, ZB = -9;
  for (let j = 0; j < core; j++) { const y = -RC + ((j + 0.5) / core) * RC * 2; L.push({ p: [0, CY + y, ZB], z: [2 * Math.sqrt(Math.max(0.3, RC * RC - y * y)), TH, 5], q: QI, tag: ACCENT, pile: 0 }); }
  const r0 = L.length;
  for (let k = 0; k < rays * 2; k++) L.push({ p: [0, CY, ZB], z: [k % 2 ? 5 : 9, 1.3, 2.6], q: QI, tag: ACCENT, pile: 1, amp: 0 });
  const p0 = L.length, cols = 7, rows = Math.max(1, Math.floor((M - p0) / cols));
  for (let rz = 0; rz < rows; rz++) for (let c = 0; c < cols; c++) L.push({ p: [(c - (cols - 1) / 2) * 8.6, 2.3, 3 + rz * 5.6], z: [7.6, 0.5, 4.6], q: qAxis(1, 0, 0, -0.62), tag: BASE, pile: 2 + rz * cols + c });
  return finish(L, M, { out: [0, 1, 0], riffle: 1.6, sigma: 0.8,
    anim(t, W) {
      for (let k = 0; k < rays * 2; k++) {
        const i = r0 + k, a = (k / (rays * 2)) * TAU + t * 0.1, len = (k % 2 ? 5 : 9) + Math.sin(t * 1.5 + k * 0.9) * 1.3, rr = RC + 3.4 + len / 2;
        W.P[i * 3] = Math.cos(a) * rr; W.P[i * 3 + 1] = CY + Math.sin(a) * rr; W.Z[i * 3] = len / 2; setQ(W, i, qZ(a));
      }
    } });
}
// nine open-source projects: nine piles; the one chosen lifts and fans
function fLab(M, count) {
  const L = [], anchors = {}, cols = 3, per = Math.floor(M / count), gap = 23, rows = Math.ceil(count / cols);
  for (let g = 0; g < count; g++) {
    const cx = ((g % cols) - (cols - 1) / 2) * gap, cz = (Math.floor(g / cols) - (rows - 1) / 2) * gap;
    for (let j = 0; j < per; j++) L.push({ p: [cx, j + 0.5, cz], z: [15, TH, 15], q: QI, tag: BASE, grp: g, pile: g });
    anchors['lab.' + g] = { p: [cx, per + 7.6, cz], size: 2.3, grp: g, rise: 4.6 };
  }
  return finish(L, M, { anchors, pick: true, out: [0, 1, 0], riffle: 1.6, sigma: 5, per,
    anim(t, W, F) {
      if (!F.sel) return;
      for (let i = 0; i < F.used; i++) if (F.sel.has(F.GRP[i])) { const j = i % per; W.P[i * 3 + 1] += 4.6 + Math.sin(t * 1.3) * 0.3; turnY(W, i, (j - (per - 1) / 2) * 0.085, W.P[i * 3], W.P[i * 3 + 2]); }
    } });
}
// every project on the line of time: a card that stands on its months, as wide as the project was long. The board under the cards is a slab for each year.
function fArchive(M, arc) {
  const order = arc.map((p, k) => k).sort((a, b) => arc[a].m0 - arc[b].m0 || arc[b].len - arc[a].len), ends = [], lane = [];
  for (const k of order) { let l = ends.findIndex((e) => e <= arc[k].m0); if (l < 0) { l = ends.length; ends.push(0); } ends[l] = arc[k].m0 + arc[k].len + 0.3; lane[k] = l; }
  const lanes = Math.max(1, ends.length), LZ = 3.6, depth = lanes * LZ + 2.6, x0 = -M / 2, items = [], anchors = {};
  const years = Math.ceil((M - 1) / 12) + 1, per = clamp(Math.floor((M - arc.length) / years), 1, 6), pitch = 0.42, top = per * pitch;
  for (let y = 0, a = 0; a < M; y++) {
    const b = Math.min(M, y === 0 ? 1 : a + 12), w = b - a; // the first sheet is December of the year before
    for (let j = 0; j < per; j++) items.push({ x: x0 + (a + b) / 2 - 0.001, s: { p: [x0 + (a + b) / 2, (j + 0.5) * pitch, 0], z: [w - 0.3, pitch * 0.84, depth - (y % 2 ? 1.2 : 0)], q: QI, tag: PLINTH, amp: 0 } });
    if (w >= 6) anchors['arc.' + y] = { kind: 'decal', p: [x0 + (a + b) / 2, 0.05, depth / 2 + 3], w: 8.5, hgt: 2.4 };
    a = b;
  }
  // the rows behind are taller, so every card shows over the one in front of it
  arc.forEach((p, k) => { const h = 6.4 + lane[k] * 2.5; items.push({ x: x0 + p.m0 + p.len / 2, s: { p: [x0 + p.m0 + p.len / 2, top + h / 2, ((lanes - 1) / 2 - lane[k]) * LZ], z: [Math.max(0.8, p.len - 0.3), 0.8, h], q: QWZ, tag: p.pl ? ACCENT : BASE, grp: k, pile: 10 + k } }); });
  items.sort((a, b) => a.x - b.x);
  return finish(items.map((it) => it.s), M, { anchors, pick: true, dim: true, out: [0, 1, 0], riffle: 2.4, sigma: 0.7 });
}
// the stack, as a stack: a sheet for every tool, the thick ones are the core
function fStack(M, groups, mobile) {
  // a wide screen has the piles in one row, under their columns of text; a narrow one has two rows
  const L = [], anchors = {}, n = groups.length, gap = 19, per = mobile ? Math.ceil(n / 2) : n, X = groups.map((_, gi) => ((gi % per) - (per - 1) / 2) * gap), ZR = groups.map((_, gi) => (mobile ? (Math.floor(gi / per) - 0.5) * (gap + 7) : 0));
  let id = 0;
  groups.forEach((g, gi) => {
    let y = 0;
    g.forEach((w) => { const th = w ? 3.2 : 1.8, s = 14 - (w ? 0 : 1.8); L.push({ p: [X[gi], y + th / 2, ZR[gi]], z: [s, th * 0.87, s], q: QI, tag: w === 2 ? ACCENT : w === 1 ? BASE : SOFT, grp: id++, pile: gi * 100 + id }); y += th; });
    anchors['stk.' + gi] = { p: [X[gi], y + 1.8, ZR[gi]], size: mobile ? 1.6 : 2 };
  });
  return finish(L, M, { anchors, X, pick: true, out: [0, 0, 1], riffle: 3.6, sigma: 0.7 });
}
// @: cut into layers
function fAt(M) {
  const inside = (x, y) => {
    const r = Math.hypot(x, y), a = Math.atan2(y, x), rb = Math.hypot(x + 1.2, y);
    if (r >= 18.4 && r <= 24 && !(a > -1.48 && a < -0.49)) return true; // the outer turn, open at the lower right
    if (rb >= 5.4 && rb <= 11) return true; // the bowl of the a
    if (x >= 9.2 && x <= 14.6 && y >= -12.5 && y <= 11.5) return true; // its stem
    return y >= -12.5 && y <= -7 && x >= 9.2 && r <= 24; // the foot that runs into the outer turn
  };
  let L = [];
  for (let layers = 44; layers >= 16; layers -= 2) {
    L = [];
    const h = 48 / layers;
    for (let j = 0; j < layers; j++) {
      const y = -24 + (j + 0.5) * h;
      let a = null;
      for (let x = -24.6; x <= 24.61; x += 0.05) {
        const inn = inside(x, y);
        if (inn && a == null) a = x;
        if (!inn && a != null) { if (x - a > 0.7) L.push({ p: [(a + x) / 2, 25 + y, 0], z: [x - a, h * 0.86, 9], q: QI, tag: Math.hypot((a + x) / 2 + 1.2, y) < 11.5 || ((a + x) / 2 > 9 && (a + x) / 2 < 15 && y < 12) ? ACCENT : BASE, grp: 0, pile: 0 }); a = null; }
      }
    }
    if (L.length <= M) break;
  }
  return finish(L, M, { pick: true, out: [0, 0, 1], riffle: 3.4, sigma: 2.6, sway: 0.2 });
}

/* ---------- stops ---------- */
// where the camera stands at each stop. The distance is not here: it is solved from the shape, so the shape fills its frame on any screen.
const WORK = ['compress', 'helix', 'lock', 'clock', 'code', 'sun'], AZ_ABOUT = 30;
function defOf(id) {
  const fixed = {
    hero: { form: 'mono', theme: 'pine', az: -32, el: 15 },
    about: { form: 'strata', theme: 'pine', az: AZ_ABOUT, el: 12 },
    now: { form: 'pipe', theme: 'pine', az: -20, el: 20, m: { az: -52, el: 24 } },
    flow: { form: 'pipe', theme: 'pine', lay: 'F', az: 0, el: 13, hide: 'pipe.', cols: true, m: { az: -58, el: 22, hide: '' } },
    zero: { form: 'zero', theme: 'pine', az: 24, el: 5 },
    'perf-a': { form: 'perfA', theme: 'pine', az: -27, el: 11, m: { az: -34, el: 12, hide: 'perf' } },
    'perf-b': { form: 'perfB', fitAs: 'perfA', theme: 'pine', az: -27, el: 11, m: { az: -34, el: 12, hide: 'perf' } },
    loop: { form: 'loop', theme: 'pine', az: -22, el: 30 },
    lab: { form: 'lab', theme: 'pine', az: -30, el: 36 },
    archive: { form: 'archive', theme: 'ivory', lay: 'S', az: -15, el: 27, m: { az: -62, el: 30 } },
    stack: { form: 'stack', theme: 'pine', az: 0, el: 15, hide: 'stk.', cols: true, m: { az: -24, el: 31, hide: '' } },
    contact: { form: 'at', theme: 'ember', az: -22, el: 6 },
  };
  if (fixed[id]) return fixed[id];
  if (id.startsWith('exp-')) return { form: 'shelf', theme: 'ivory', lay: 'S', az: -9, el: 21, m: { az: -24, el: 22 } };
  if (id.startsWith('work-')) { const k = +id.slice(5); return { form: WORK[k % WORK.length], theme: 'ivory', az: k % 2 ? 22 : -22, el: 9 }; }
  return fixed.hero;
}

const THEMES = {
  pine: { bg: 0x0d3b32, shade: 0.36, glow: 0.42, pal: [0xf3ecdd, 0x1f5c4e, 0xff6a2b, 0x06231d, 0xa9c9ba], deco: 0xa9c9ba },
  ivory: { bg: 0xeee8da, shade: 0.2, glow: 0.3, pal: [0x0f4439, 0xd5ccb6, 0xff6a2b, 0x0a1f1a, 0x5f8f7f], deco: 0x0b2a24 },
  ember: { bg: 0xff6a2b, shade: 0.22, glow: 0, pal: [0xf9f2e3, 0xe9541a, 0x0b2a24, 0x6b2507, 0xffd2b5], deco: 0x0b2a24 },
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

export async function createWorld({ THREE, canvas, tier = 'mid', mobile = false, data, stops: stopIds, probe = '', onHover = null, onTheme = null }) {
  const M = data.m;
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
  const trash = []; // everything that holds memory on the graphics card

  // themes in the renderer's working colour space
  const TS = {}, TN = Object.keys(THEMES);
  for (const k of TN) {
    const t = THEMES[k], pal = new Float32Array(18), c = new THREE.Color();
    t.pal.forEach((hex, i) => { c.set(hex); pal[i * 3] = c.r; pal[i * 3 + 1] = c.g; pal[i * 3 + 2] = c.b; });
    for (let j = 0; j < 3; j++) pal[HOVER * 3 + j] = pal[BASE * 3 + j] * 0.5 + pal[ACCENT * 3 + j] * 0.5;
    TS[k] = { name: k, bg: new THREE.Color(t.bg), shade: t.shade, glow: t.glow, deco: new THREE.Color(t.deco), pal, w: k === 'pine' ? 1 : 0, vel: { w: 0 } };
  }

  // a small studio to light the sheets from, rendered once into an environment map
  {
    const env = new THREE.Scene(), box = new THREE.BoxGeometry(1, 1, 1), mats = [];
    const panel = (hex, k, sx, sy, sz, x, y, z) => { const mt = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), toneMapped: false }), m = new THREE.Mesh(box, mt); mats.push(mt); m.scale.set(sx, sy, sz); m.position.set(x, y, z); env.add(m); };
    const room = new THREE.BoxGeometry(44, 30, 44), roomMat = new THREE.MeshBasicMaterial({ color: 0x1c1c1c, side: THREE.BackSide, toneMapped: false });
    env.add(new THREE.Mesh(room, roomMat));
    panel(0xffffff, 8, 18, 0.3, 12, 0, 14.5, 0);
    panel(0xfff0dc, 5, 0.3, 10, 16, -21, 4, 0);
    panel(0xe0eaff, 2.6, 0.3, 8, 12, 21, 2, 4);
    panel(0xffffff, 1.6, 16, 8, 0.3, 0, 2, -21);
    const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(env, 0.04);
    scene.environment = rt.texture;
    scene.environmentIntensity = 0.5;
    pm.dispose(); box.dispose(); room.dispose(); roomMat.dispose(); mats.forEach((m) => m.dispose());
    trash.push(rt);
  }
  const hemi = new THREE.HemisphereLight(0xffffff, 0x0d3b32, 0.9);
  const key = new THREE.DirectionalLight(0xfff3e4, 2.6);
  key.castShadow = shadowsOn;
  key.shadow.mapSize.setScalar(tier === 'high' ? 2048 : 1024);
  key.shadow.bias = -0.0005; key.shadow.normalBias = 0.06;
  scene.add(hemi, key, key.target);
  // the ground is the backdrop itself: it shows nothing but the shadows that fall on it
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.3 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  scene.add(floor);
  trash.push(floor.geometry, floor.material);

  /* the sheet: a box whose edges are rounded by the same radius whatever its size.
     Every vertex is a corner of the box plus a direction on the rounded edge; the shader puts the corner where the size of each sheet says. */
  const geo = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3);
  {
    const p = geo.attributes.position, n = geo.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const v = [p.getX(i), p.getY(i), p.getZ(i)], q = v.map((c) => Math.sign(c) * 0.25), d = v.map((c) => (Math.abs(c) < 0.4 ? 0 : Math.sign(c)));
      const l = Math.hypot(d[0], d[1], d[2]) || 1;
      p.setXYZ(i, q[0], q[1], q[2]); n.setXYZ(i, d[0] / l, d[1] / l, d[2] / l);
    }
  }
  const aHalf = new THREE.InstancedBufferAttribute(new Float32Array(M * 3), 3), aGlow = new THREE.InstancedBufferAttribute(new Float32Array(M), 1);
  geo.setAttribute('aHalf', aHalf); geo.setAttribute('aGlow', aGlow);
  const EDGE = { value: tier === 'low' ? 0.08 : 0.15 };
  const shape = (sh) => {
    sh.uniforms.uEdge = EDGE;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aHalf;\nattribute float aGlow;\nuniform float uEdge;\nvarying float vGlow;')
      .replace('#include <begin_vertex>', 'float er = min(uEdge, min(aHalf.x, min(aHalf.y, aHalf.z)));\nvec3 transformed = sign(position) * (aHalf - er) + normal * er;\nvGlow = aGlow;');
  };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    shape(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow;');
  };
  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depthMat.onBeforeCompile = shape;
  const sheets = new THREE.InstancedMesh(geo, mat, M);
  sheets.customDepthMaterial = depthMat;
  sheets.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(M * 3), 3);
  sheets.frustumCulled = false; sheets.castShadow = true; sheets.receiveShadow = true;
  scene.add(sheets);
  trash.push(geo, mat, depthMat, sheets);
  const M4 = sheets.instanceMatrix.array, COL = sheets.instanceColor.array, HALF = aHalf.array, GLOW = aGlow.array;

  /* shapes and stops */
  let forms = {}, S = [];
  function buildForms() {
    const old = forms;
    forms = {
      mono: fMono(M), strata: fStrata(M, rad(AZ_ABOUT)), shelf: fShelf(M, data.spans, mobile), pipe: fPipe(M, mobile), zero: fZero(M),
      perfA: fPerf(M, data.perf, false), perfB: fPerf(M, data.perf, true), loop: fLoop(M, data.loop || 4),
      compress: fCompress(M), helix: fHelix(M), lock: fLock(M), clock: fClock(M), code: fCode(M), sun: fSun(M),
      lab: fLab(M, data.lab), archive: fArchive(M, data.arc), stack: fStack(M, data.stack, mobile), at: fAt(M),
    };
    for (const k in forms) { forms[k].key = k; if (old[k]) { forms[k].sel = old[k].sel; forms[k].ang = old[k].ang; } }
    S = stopIds.map((st) => {
      const id = st.id || st, d = Object.assign({}, defOf(id)), was = S.find((x) => x.id === id) || {}, ax = was.ax || null;
      if (mobile && d.m) Object.assign(d, d.m);
      const s = { id, form: forms[d.form], fitForm: forms[d.fitAs || d.form], theme: TS[d.theme], lay: mobile ? 'M' : d.lay || st.lay || 'R', az: rad(d.az), el: rad(d.el), fit: d.fit || 1, hide: d.hide || '', cols: !!d.cols, ax, box: was.box || null, focus: null, range: null };
      const k = data.spans.findIndex((x) => x.id === id);
      if (k >= 0) {
        const sp = data.spans[k], pad = mobile ? 20 : 36, c = (sp.a + sp.b) / 2;
        let lo = Math.round(Math.min(sp.a - 6, c - pad)), hi = Math.round(Math.max(sp.b + 6, c + pad));
        if (hi > M - 1) { lo -= hi - (M - 1); hi = M - 1; }
        if (lo < 0) { hi = Math.min(M - 1, hi - lo); lo = 0; }
        s.focus = { a: sp.a, b: sp.b, k };
        s.range = [lo, hi];
        s.az += ((c / M) - 0.5) * -0.2;
      }
      return s;
    });
  }
  buildForms();

  /* labels that stand in the scene */
  const labelRoot = new THREE.Group();
  scene.add(labelRoot);
  const slots = new Map(), aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()), FONT = { main: '"Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", sans-serif', num: 'Unbounded, "Pretendard Variable", sans-serif' };
  // A label that floats in the scene is a small dark plate with light text, so it reads over the sheets and over any background. A decal is text only and takes the colour of the theme.
  function drawText(lines, plate) {
    const cv = document.createElement('canvas'), g = cv.getContext('2d'), ms = [], px = plate ? 26 : 8, py = plate ? 14 : 5;
    let w = 0, h = 0;
    for (const ln of lines) { g.font = ln.font; const lw = Math.ceil(g.measureText(ln.text).width), lh = Math.ceil(ln.px * 1.24); ms.push([lw, lh]); w = Math.max(w, lw); h += lh; }
    cv.width = Math.max(8, w + px * 2); cv.height = Math.max(8, h + py * 2);
    if (plate) { g.fillStyle = 'rgba(7,33,28,.92)'; g.beginPath(); if (g.roundRect) g.roundRect(0, 0, cv.width, cv.height, 20); else g.rect(0, 0, cv.width, cv.height); g.fill(); }
    g.fillStyle = plate ? '#f6efe0' : '#fff'; g.textBaseline = 'top';
    let y = py;
    lines.forEach((ln, i) => { g.font = ln.font; g.globalAlpha = ln.alpha == null ? 1 : ln.alpha; g.fillText(ln.text, (cv.width - ms[i][0]) / 2, y + ln.px * 0.13); y += ms[i][1]; });
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = aniso;
    return { tex, w: cv.width, h: cv.height };
  }
  function clearLabels() {
    for (const s of slots.values()) { labelRoot.remove(s.obj); s.obj.material.map.dispose(); s.obj.material.dispose(); if (s.kind === 'decal') s.obj.geometry.dispose(); }
    slots.clear();
  }
  let lastTexts = null;
  function setLabels(texts) {
    clearLabels();
    lastTexts = texts;
    const k = mobile ? 1.3 : 1;
    for (const fk in forms) {
      const F = forms[fk];
      for (const id in F.anchors) {
        const an = F.anchors[id], tx = texts[id], decal = an.kind === 'decal';
        if (!tx || !tx.t) continue;
        const lines = String(tx.t).split('\n').map((text) => ({ text, font: `${tx.num ? 700 : 800} 64px ${tx.num ? FONT.num : FONT.main}`, px: 64 }));
        if (tx.s && !(mobile && an.lean)) for (const part of String(tx.s).split('\n')) lines.push({ text: part, font: `600 36px ${FONT.main}`, px: 36, alpha: 0.8 });
        const d = drawText(lines, !decal);
        let obj;
        if (decal) {
          const sc = Math.min(an.w / d.w, an.hgt / d.h);
          obj = new THREE.Mesh(new THREE.PlaneGeometry(d.w * sc, d.h * sc), new THREE.MeshBasicMaterial({ map: d.tex, transparent: true, depthWrite: false, opacity: 0 }));
          obj.rotation.x = -Math.PI / 2; obj.position.set(an.p[0], an.p[1], an.p[2]);
        } else {
          const sc = (an.size * k) / 64;
          an.lw = d.w * sc; an.lh = d.h * sc;
          obj = new THREE.Sprite(new THREE.SpriteMaterial({ map: d.tex, transparent: true, depthTest: false, depthWrite: false, opacity: 0, fog: false }));
          obj.scale.set(d.w * sc, d.h * sc, 1);
          obj.center.set(an.align === 'left' ? 0 : an.align === 'right' ? 1 : 0.5, an.top ? 1 : an.align ? 0.5 : 0);
          obj.position.set(an.p[0], an.p[1], an.p[2]); obj.renderOrder = 10;
        }
        obj.visible = false;
        labelRoot.add(obj);
        slots.set(id, { obj, form: F, kind: decal ? 'decal' : 'sprite', grp: an.grp == null ? -1 : an.grp, op: 0, y: an.p[1], x: an.p[0], z: an.p[2] });
      }
    }
    for (let i = 0; i < S.length; i++) poses[i] = pose(S[i]);
    force = true;
  }

  /* camera */
  let W = 2, H = 2, aspect = 1, dprScale = 1, force = true;
  const tanF = Math.tan(rad(FOV) / 2), poses = [];
  const mk = (n) => new Float32Array(M * n);
  const WK = { P: mk(3), Z: mk(3), Q: mk(4), TAG: new Uint8Array(M) }, PW = { P: mk(3), Z: mk(3), Q: mk(4), TAG: new Uint8Array(M) };
  // Solves the camera for a stop: the shape is projected on the camera plane, and the distance and the target are chosen so that its outline fills the frame of the layout.
  function pose(s) {
    const L0 = LAYOUT[s.lay], Lf = s.box ? { cx: s.box.cx, cy: s.box.cy, w: s.box.w || L0.w, h: s.box.h } : L0, ce = Math.cos(s.el), se = Math.sin(s.el), sa = Math.sin(s.az), ca = Math.cos(s.az), F = s.fitForm;
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9, w0 = 1e9, w1 = -1e9;
    const eat = (x, y, z, pad) => {
      const u = x * ca - z * sa, v = -x * se * sa + y * ce - z * se * ca, w = x * ce * sa + y * se + z * ce * ca;
      if (u - pad < u0) u0 = u - pad; if (u + pad > u1) u1 = u + pad; if (v - pad < v0) v0 = v - pad; if (v + pad > v1) v1 = v + pad; if (w < w0) w0 = w; if (w > w1) w1 = w;
    };
    PW.P.set(F.P); PW.Z.set(F.Z); PW.Q.set(F.Q);
    if (s.focus && F.focus) F.focus(PW, s.focus);
    const [i0, i1] = s.range || [0, M - 1];
    for (let i = i0; i <= i1; i++) {
      if (F.HID[i]) continue;
      const i3 = i * 3, i4 = i * 4, x = PW.Q[i4], y = PW.Q[i4 + 1], z = PW.Q[i4 + 2], w = PW.Q[i4 + 3], hx = PW.Z[i3], hy = PW.Z[i3 + 1], hz = PW.Z[i3 + 2];
      const ax = [(1 - 2 * (y * y + z * z)) * hx, 2 * (x * y + w * z) * hx, 2 * (x * z - w * y) * hx], ay = [2 * (x * y - w * z) * hy, (1 - 2 * (x * x + z * z)) * hy, 2 * (y * z + w * x) * hy], az = [2 * (x * z + w * y) * hz, 2 * (y * z - w * x) * hz, (1 - 2 * (x * x + y * y)) * hz];
      for (let c = 0; c < 8; c++) { const a = c & 1 ? 1 : -1, b = c & 2 ? 1 : -1, d = c & 4 ? 1 : -1; eat(PW.P[i3] + a * ax[0] + b * ay[0] + d * az[0], PW.P[i3 + 1] + a * ax[1] + b * ay[1] + d * az[1], PW.P[i3 + 2] + a * ax[2] + b * ay[2] + d * az[2], 0.4); }
    }
    for (const id in F.anchors) {
      const a = F.anchors[id];
      if (a.kind === 'decal' || (s.hide && id.startsWith(s.hide))) continue;
      if (a.grp != null && F.solo && !(s.focus && s.focus.k === a.grp)) continue;
      // a label is part of the outline, with the size its plate was drawn at
      const lw = a.lw || a.wide || 5.2, lh = a.lh || 3.2, y = a.p[1] + (a.rise || 0), u = a.p[0] * ca - a.p[2] * sa, v = -a.p[0] * se * sa + y * ce - a.p[2] * se * ca, w = a.p[0] * ce * sa + y * se + a.p[2] * ce * ca;
      const ua = a.align === 'left' ? u : a.align === 'right' ? u - lw : u - lw / 2, va = a.top ? v - lh : a.align ? v - lh / 2 : v;
      u0 = Math.min(u0, ua - 0.8); u1 = Math.max(u1, ua + lw + 0.8); v0 = Math.min(v0, va - 0.6); v1 = Math.max(v1, va + lh + 0.6); w0 = Math.min(w0, w); w1 = Math.max(w1, w);
    }
    const hw = (u1 - u0) / 2, hh = (v1 - v0) / 2, hd = (w1 - w0) / 2, uc = (u0 + u1) / 2, vc = (v0 + v1) / 2, wc = (w0 + w1) / 2;
    let d = Math.max(hh / (tanF * Lf.h), hw / (tanF * aspect * Lf.w)) * s.fit + hd * 0.6;
    let tx = ca * uc - se * sa * vc + ce * sa * wc, ty = ce * vc + se * wc, tz = -sa * uc - se * ca * vc + ce * ca * wc;
    // The columns of text above this shape are measured by the page. The first and the last pile are put under the first and the last column.
    if (s.ax && s.cols && F.X && !mobile && Math.abs(s.az) < 1e-4) {
      const X = F.X, px = (s.ax[1] - s.ax[0]) / (X[X.length - 1] - X[0]);
      const dc = px > 0.5 ? H / (2 * px * tanF) : 0;
      if (dc >= (hh / (tanF * Lf.h)) * 0.94) { d = dc; tx = X[0] - (s.ax[0] - Lf.cx * W) / px; tz = 0; ty = vc / ce; }
    }
    return { tx, ty, tz, az: s.az, el: s.el, d, cx: Lf.cx, cy: Lf.cy, r: Math.hypot(hw, hh, hd) };
  }
  function resize() {
    const w = Math.max(2, canvas.clientWidth), h = Math.max(2, canvas.clientHeight);
    const cap = tier === 'high' ? 2 : tier === 'mid' ? 2 : 1.5, budget = tier === 'high' ? 8.4e6 : tier === 'mid' ? 5.2e6 : 2.8e6;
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
  const HP = mk(3), HZ = mk(3), HQ = mk(4), HTAG = new Uint8Array(M); // where a sheet waits before it leaves
  const TP = mk(3), TZ = mk(3), TQ = mk(4), TTAG = new Uint8Array(M); // where it is going
  const SP = mk(3), SV = mk(3), SZ = mk(3), SZV = mk(3), SQ = mk(4), D0 = mk(1), RP = mk(3), OFF = mk(3), OFV = mk(3), CUR = mk(3), om = mk(1), tone = mk(1), wob = mk(1);
  const at = new Float64Array(M), on = new Uint8Array(M), flip = new Uint8Array(M);
  const rnd = mulberry(20161201);
  for (let i = 0; i < M; i++) { om[i] = 2 / (0.3 + rnd() * 0.08); tone[i] = 0.955 + rnd() * 0.075; wob[i] = rnd(); }
  let cur = 0, frac = 0, retAt = -9, spread = 0.5, time = 0, last = performance.now(), running = true, raf = 0, frames = 0, emaMs = 16, slow = 0, lastHoverKey = '', lastHoverGrp = -1, hov = -1, started = false, moving = 1;
  const ptr = { x: 0, y: 0, on: false, pick: false }, par = { x: 0, y: 0 }, parV = { x: 0, y: 0 }, tilt = { x: 0, y: 0, on: false, sx: 0, sy: 0 }, tiltV = { sx: 0, sy: 0 }, env = { twist: 0, burst: 0, since: 0 }, burst = { p: 0, v: 0 };
  const cam = { tx: 0, ty: 0, tz: 0, ld: 5, az: 0, el: 0.2, cx: 0.5, cy: 0.5, r: 60 }, camV = { tx: 0, ty: 0, tz: 0, ld: 0, az: 0, el: 0, cx: 0, cy: 0, r: 0 };
  const ro = new THREE.Vector3(), rdv = new THREE.Vector3(), bgC = new THREE.Color(), decoC = new THREE.Color();
  const api = { bg: '#0d3b32', theme: 'pine' };
  // critically damped: reaches the goal without passing it, at any frame time
  const dampA = (X, V, j, goal, o, dt) => { const x = o * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), ch = X[j] - goal, tmp = (V[j] + o * ch) * dt; V[j] = (V[j] - o * tmp) * e; X[j] = goal + (ch + tmp) * e; };
  const dampO = (O, V, k, goal, o, dt) => { const x = o * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), ch = O[k] - goal, tmp = (V[k] + o * ch) * dt; V[k] = (V[k] - o * tmp) * e; O[k] = goal + (ch + tmp) * e; };

  // the shape of a stop at this moment: its sheets, what moves in it, what is picked out
  function shapeNow(s, Wk, dt) {
    const F = s.form;
    Wk.P.set(F.P); Wk.Z.set(F.Z); Wk.Q.set(F.Q); Wk.TAG.set(F.TAG);
    if (F.anim) F.anim(time, Wk, F, env);
    if (F.spin) { F.ang += F.spin * dt; for (let i = 0; i < M; i++) turnY(Wk, i, F.ang); }
    if (F.sway) { const a = Math.sin(time * 0.5) * F.sway; for (let i = 0; i < M; i++) turnY(Wk, i, a); }
    if (s.focus && F.focus) F.focus(Wk, s.focus);
    const sel = F.sel, hv = F.hover, G = F.GRP, T = Wk.TAG;
    if (sel || hv >= 0) for (let i = 0; i < M; i++) {
      const g = G[i];
      if (g < 0) continue;
      if (F.dim) { if (g === hv) T[i] = HOVER; else if (sel && !sel.has(g)) T[i] = PLINTH; } else if (sel && sel.has(g)) T[i] = ACCENT; else if (g === hv && T[i] !== ACCENT) T[i] = HOVER;
    }
  }
  // Sends the sheets to a stop. A sheet that has not left yet goes straight to the new one; a sheet on its way turns from where it is.
  function go(k, cut) {
    k = clamp(Math.round(k), 0, S.length - 1);
    if (k === cur && started) return;
    const dir = k >= cur ? 1 : -1, same = started && S[k].form === S[cur].form;
    spread = cut ? 0 : same ? 0.2 : 0.52;
    for (let i = 0; i < M; i++) {
      const i3 = i * 3, i4 = i * 4, due = time + ((dir > 0 ? i : M - 1 - i) / M) * spread + wob[i] * 0.05 * (spread > 0 ? 1 : 0);
      if (on[i]) { HP[i3] = TP[i3]; HP[i3 + 1] = TP[i3 + 1]; HP[i3 + 2] = TP[i3 + 2]; HZ[i3] = TZ[i3]; HZ[i3 + 1] = TZ[i3 + 1]; HZ[i3 + 2] = TZ[i3 + 2]; HQ[i4] = TQ[i4]; HQ[i4 + 1] = TQ[i4 + 1]; HQ[i4 + 2] = TQ[i4 + 2]; HQ[i4 + 3] = TQ[i4 + 3]; HTAG[i] = TTAG[i]; on[i] = 0; at[i] = due; } else at[i] = Math.min(at[i], due);
    }
    cur = k; retAt = time; hov = -1; started = true;
  }
  // the first sheets fall into place one after another
  function begin(k) {
    cur = clamp(Math.round(k), 0, S.length - 1);
    shapeNow(S[cur], WK, 0);
    const p = poses[cur];
    Object.assign(cam, { tx: p.tx, ty: p.ty, tz: p.tz, ld: Math.log(p.d * 1.16), az: p.az - 0.3, el: p.el + 0.08, cx: p.cx, cy: p.cy, r: p.r });
    for (let i = 0; i < M; i++) {
      const i3 = i * 3, i4 = i * 4, up = 30;
      HP[i3] = WK.P[i3]; HP[i3 + 1] = WK.P[i3 + 1] + up; HP[i3 + 2] = WK.P[i3 + 2];
      for (let j = 0; j < 3; j++) { HZ[i3 + j] = 0.001; SP[i3 + j] = HP[i3 + j]; SZ[i3 + j] = 0.001; SV[i3 + j] = 0; SZV[i3 + j] = 0; }
      for (let j = 0; j < 4; j++) { HQ[i4 + j] = WK.Q[i4 + j]; SQ[i4 + j] = WK.Q[i4 + j]; }
      HTAG[i] = WK.TAG[i]; on[i] = 0; at[i] = time + 0.3 + i * 0.011;
      const pal = S[cur].theme.pal, t3 = HTAG[i] * 3;
      CUR[i3] = pal[t3]; CUR[i3 + 1] = pal[t3 + 1]; CUR[i3 + 2] = pal[t3 + 2];
    }
    for (const n of TN) { TS[n].w = n === S[cur].theme.name ? 1 : 0; TS[n].vel.w = 0; }
    retAt = time; spread = 0.3 + M * 0.011; started = true; force = true;
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!running && !force) { last = now; return; }
    force = false;
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now; time += dt; frames++;
    emaMs += (dt * 1000 - emaMs) * 0.05;
    const St = S[cur], F = St.form;

    /* what the hand and the device say */
    dampO(par, parV, 'x', ptr.on ? ptr.x : 0, 9, dt);
    dampO(par, parV, 'y', ptr.on ? ptr.y : 0, 9, dt);
    dampO(tilt, tiltV, 'sx', tilt.on ? tilt.x : 0, 11, dt);
    dampO(tilt, tiltV, 'sy', tilt.on ? tilt.y : 0, 11, dt);
    burst.v += (-burst.p * 60 - burst.v * 9) * dt; burst.p += burst.v * dt;
    env.twist = par.x + tilt.sx * 1.4; env.burst = burst.p; env.since = time - retAt;

    /* camera: eases to the pose of the stop, leans a little to the next one as the page moves */
    const pa = poses[cur], nb = poses[clamp(cur + (frac > 0 ? 1 : -1), 0, S.length - 1)], lean = smooth(0.12, 0.5, Math.abs(frac)) * 0.16, mixP = (a, b) => a + (b - a) * lean, oc = 4.6;
    dampO(cam, camV, 'tx', mixP(pa.tx, nb.tx), oc, dt); dampO(cam, camV, 'ty', mixP(pa.ty, nb.ty), oc, dt); dampO(cam, camV, 'tz', mixP(pa.tz, nb.tz), oc, dt);
    dampO(cam, camV, 'ld', Math.log(pa.d), oc, dt); dampO(cam, camV, 'az', mixP(pa.az, nb.az), oc, dt); dampO(cam, camV, 'el', mixP(pa.el, nb.el), oc, dt);
    dampO(cam, camV, 'cx', pa.cx, oc, dt); dampO(cam, camV, 'cy', pa.cy, oc, dt); dampO(cam, camV, 'r', pa.r, oc, dt);
    const d = Math.exp(cam.ld), az = cam.az + par.x * 0.1 + tilt.sx * 0.24 + Math.sin(time * 0.17) * 0.02, el = clamp(cam.el - par.y * 0.05 - tilt.sy * 0.1, 0.03, 1.4), ce = Math.cos(el), rr = cam.r;
    camera.position.set(cam.tx + d * ce * Math.sin(az), cam.ty + d * Math.sin(el), cam.tz + d * ce * Math.cos(az));
    camera.lookAt(cam.tx, cam.ty, cam.tz);
    camera.near = Math.max(1, d - rr * 4); camera.far = d * 6 + 400;
    camera.setViewOffset(W, H, -(cam.cx - 0.5) * W, -(cam.cy - 0.5) * H, W, H);
    camera.updateMatrixWorld();
    scene.fog.near = d + rr * 1.3; scene.fog.far = d * 3 + rr * 5;
    const la = az - 0.95 + par.x * 0.3 + tilt.sx * 0.5, lh = 120 - par.y * 22 - tilt.sy * 30;
    key.position.set(cam.tx + Math.sin(la) * 90, cam.ty + lh, cam.tz + Math.cos(la) * 90);
    key.target.position.set(cam.tx, cam.ty, cam.tz);
    if (shadowsOn) { const sc = key.shadow.camera, e = rr * 1.5; if (Math.abs(sc.right - e) > 0.5) { sc.left = -e; sc.right = e; sc.top = e; sc.bottom = -e; sc.near = 20; sc.far = 340; sc.updateProjectionMatrix(); } }
    const rx = Math.cos(az), rz = -Math.sin(az), bx = Math.sin(az), bz = Math.cos(az);

    /* theme: the backdrop turns in its own time, however fast the page moves */
    let ws = 0;
    for (const n of TN) { dampO(TS[n], TS[n].vel, 'w', n === St.theme.name ? 1 : 0, 5.4, dt); ws += Math.max(0, TS[n].w); }
    bgC.setRGB(0, 0, 0); decoC.setRGB(0, 0, 0);
    let shade = 0, glowK = 0;
    for (const n of TN) { const t = TS[n], k = Math.max(0, t.w) / (ws || 1); bgC.r += t.bg.r * k; bgC.g += t.bg.g * k; bgC.b += t.bg.b * k; decoC.r += t.deco.r * k; decoC.g += t.deco.g * k; decoC.b += t.deco.b * k; shade += t.shade * k; glowK += t.glow * k; }
    scene.background.copy(bgC); scene.fog.color.copy(bgC); hemi.groundColor.copy(bgC);
    floor.material.opacity = shade;
    const hex = '#' + bgC.getHexString(), name = TS[St.theme.name].w > 0.34 ? St.theme.name : api.theme;
    if (hex !== api.bg || name !== api.theme) { api.bg = hex; api.theme = name; if (onTheme) onTheme(hex, name); }

    /* sheets */
    shapeNow(St, WK, dt);
    const pal = St.theme.pal, kq = 1 - Math.exp(-dt * 6.4), kc = 1 - Math.exp(-dt * 6), leanX = tilt.sx * 0.085 + par.x * 0.014, leanY = tilt.sy * 0.05, outCam = F.outCam, hp = hov >= 0 ? F.PILE[hov] : -9;
    let far = 0;
    for (let i = 0; i < M; i++) {
      const i3 = i * 3, i4 = i * 4;
      if (!on[i] && time >= at[i]) {
        on[i] = 1;
        D0[i] = Math.hypot(WK.P[i3] - SP[i3], WK.P[i3 + 1] - SP[i3 + 1], WK.P[i3 + 2] - SP[i3 + 2]);
        // a sheet looks the same turned half round on any of its axes: it takes the nearest of the four
        const x = WK.Q[i4], y = WK.Q[i4 + 1], z = WK.Q[i4 + 2], w = WK.Q[i4 + 3], a = SQ[i4], b = SQ[i4 + 1], c = SQ[i4 + 2], e = SQ[i4 + 3];
        const d0 = Math.abs(x * a + y * b + z * c + w * e), d1 = Math.abs(w * a + z * b - y * c - x * e), d2 = Math.abs(-z * a + w * b + x * c - y * e), d3 = Math.abs(y * a - x * b + w * c - z * e);
        flip[i] = d0 >= d1 && d0 >= d2 && d0 >= d3 ? 0 : d1 >= d2 && d1 >= d3 ? 1 : d2 >= d3 ? 2 : 3;
      }
      let px, py, pz, hx, hy, hz, qx, qy, qz, qw, tag;
      if (on[i]) {
        px = WK.P[i3]; py = WK.P[i3 + 1]; pz = WK.P[i3 + 2]; hx = WK.Z[i3]; hy = WK.Z[i3 + 1]; hz = WK.Z[i3 + 2]; tag = WK.TAG[i];
        const x = WK.Q[i4], y = WK.Q[i4 + 1], z = WK.Q[i4 + 2], w = WK.Q[i4 + 3], f = flip[i];
        if (f === 0) { qx = x; qy = y; qz = z; qw = w; } else if (f === 1) { qx = w; qy = z; qz = -y; qw = -x; } else if (f === 2) { qx = -z; qy = w; qz = x; qw = -y; } else { qx = y; qy = -x; qz = w; qw = -z; }
        TP[i3] = px; TP[i3 + 1] = py; TP[i3 + 2] = pz; TZ[i3] = hx; TZ[i3 + 1] = hy; TZ[i3 + 2] = hz; TQ[i4] = qx; TQ[i4 + 1] = qy; TQ[i4 + 2] = qz; TQ[i4 + 3] = qw; TTAG[i] = tag;
      } else { px = HP[i3]; py = HP[i3 + 1]; pz = HP[i3 + 2]; hx = HZ[i3]; hy = HZ[i3 + 1]; hz = HZ[i3 + 2]; qx = HQ[i4]; qy = HQ[i4 + 1]; qz = HQ[i4 + 2]; qw = HQ[i4 + 3]; tag = HTAG[i]; }
      const o = om[i];
      dampA(SP, SV, i3, px, o, dt); dampA(SP, SV, i3 + 1, py, o, dt); dampA(SP, SV, i3 + 2, pz, o, dt);
      dampA(SZ, SZV, i3, hx, o, dt); dampA(SZ, SZV, i3 + 1, hy, o, dt); dampA(SZ, SZV, i3 + 2, hz, o, dt);
      const sg = SQ[i4] * qx + SQ[i4 + 1] * qy + SQ[i4 + 2] * qz + SQ[i4 + 3] * qw < 0 ? -1 : 1;
      let ax = SQ[i4] + (qx * sg - SQ[i4]) * kq, ay = SQ[i4 + 1] + (qy * sg - SQ[i4 + 1]) * kq, az2 = SQ[i4 + 2] + (qz * sg - SQ[i4 + 2]) * kq, aw = SQ[i4 + 3] + (qw * sg - SQ[i4 + 3]) * kq;
      const ql = 1 / (Math.hypot(ax, ay, az2, aw) || 1);
      ax *= ql; ay *= ql; az2 *= ql; aw *= ql;
      SQ[i4] = ax; SQ[i4 + 1] = ay; SQ[i4 + 2] = az2; SQ[i4 + 3] = aw;
      // a sheet that goes far rises on the way, so it passes over the others and not through them
      const rem = Math.hypot(px - SP[i3], py - SP[i3 + 1], pz - SP[i3 + 2]);
      let lift = 0;
      if (on[i] && D0[i] > 5) { const u = (time - at[i]) / 0.8; if (u < 1) lift = Math.sin(u * Math.PI) * Math.min(13, D0[i] * 0.2); }
      if (rem > far && !F.HID[i]) far = rem;
      // the pile under the pointer opens: the sheet under it most, its neighbours less
      let ox = 0, oy = 0, oz = 0;
      if (hp !== -9 && F.PILE[i] === hp && on[i]) { const dd = (i - hov) / F.sigma, r = Math.exp(-dd * dd) * F.riffle * F.AMP[i]; if (outCam) { ox = rx * r; oz = rz * r; } else { ox = F.OUT[i3] * r; oy = F.OUT[i3 + 1] * r; oz = F.OUT[i3 + 2] * r; } }
      dampA(OFF, OFV, i3, ox, 15, dt); dampA(OFF, OFV, i3 + 1, oy, 15, dt); dampA(OFF, OFV, i3 + 2, oz, 15, dt);
      // the whole shape leans with the device, more the higher a sheet is
      const hgt = SP[i3 + 1], x = SP[i3] + OFF[i3] + (rx * leanX + bx * leanY) * hgt, y = SP[i3 + 1] + lift + OFF[i3 + 1], z = SP[i3 + 2] + OFF[i3 + 2] + (rz * leanX + bz * leanY) * hgt;
      RP[i3] = x; RP[i3 + 1] = y; RP[i3 + 2] = z;
      const m = i * 16, x2 = ax + ax, y2 = ay + ay, z2 = az2 + az2, xx = ax * x2, xy = ax * y2, xz = ax * z2, yy = ay * y2, yz = ay * z2, zz = az2 * z2, wx = aw * x2, wy = aw * y2, wz = aw * z2;
      M4[m] = 1 - (yy + zz); M4[m + 1] = xy + wz; M4[m + 2] = xz - wy; M4[m + 3] = 0;
      M4[m + 4] = xy - wz; M4[m + 5] = 1 - (xx + zz); M4[m + 6] = yz + wx; M4[m + 7] = 0;
      M4[m + 8] = xz + wy; M4[m + 9] = yz - wx; M4[m + 10] = 1 - (xx + yy); M4[m + 11] = 0;
      M4[m + 12] = x; M4[m + 13] = y; M4[m + 14] = z; M4[m + 15] = 1;
      HALF[i3] = Math.max(0.0005, SZ[i3]); HALF[i3 + 1] = Math.max(0.0005, SZ[i3 + 1]); HALF[i3 + 2] = Math.max(0.0005, SZ[i3 + 2]);
      const t3 = tag * 3, tn = tag === ACCENT || tag === DARK ? 1 : tone[i];
      CUR[i3] += (pal[t3] * tn - CUR[i3]) * kc; CUR[i3 + 1] += (pal[t3 + 1] * tn - CUR[i3 + 1]) * kc; CUR[i3 + 2] += (pal[t3 + 2] * tn - CUR[i3 + 2]) * kc;
      COL[i3] = CUR[i3]; COL[i3 + 1] = CUR[i3 + 1]; COL[i3 + 2] = CUR[i3 + 2];
      GLOW[i] += ((tag === ACCENT ? glowK : tag === HOVER ? 0.16 : 0) - GLOW[i]) * kc;
    }
    sheets.instanceMatrix.needsUpdate = true; sheets.instanceColor.needsUpdate = true; aHalf.needsUpdate = true; aGlow.needsUpdate = true;
    moving = far;
    const arrived = time - retAt > spread + 0.36;

    /* the sheet under the pointer */
    let best = -1, bestT = 1e9;
    if (ptr.pick && arrived && F.riffle > 0) {
      ro.copy(camera.position); rdv.set(ptr.x, -ptr.y, 0.5).unproject(camera).sub(ro).normalize();
      for (let i = 0; i < M; i++) {
        if (F.HID[i] || !on[i] || F.AMP[i] === 0) continue;
        const i3 = i * 3, m = i * 16, vx = ro.x - RP[i3], vy = ro.y - RP[i3 + 1], vz = ro.z - RP[i3 + 2];
        let t0 = -1e9, t1 = 1e9, hit = true;
        for (let a = 0; a < 3 && hit; a++) {
          const c = m + a * 4, l = vx * M4[c] + vy * M4[c + 1] + vz * M4[c + 2], dd = rdv.x * M4[c] + rdv.y * M4[c + 1] + rdv.z * M4[c + 2], h = HALF[i3 + a] + 0.12;
          if (Math.abs(dd) < 1e-6) { if (Math.abs(l) > h) hit = false; } else { let a0 = (-h - l) / dd, a1 = (h - l) / dd; if (a0 > a1) { const s = a0; a0 = a1; a1 = s; } if (a0 > t0) t0 = a0; if (a1 < t1) t1 = a1; if (t0 > t1) hit = false; }
        }
        if (hit && t1 > 0 && t0 < bestT) { bestT = t0; best = i; }
      }
    }
    hov = best;
    const hg = best >= 0 && F.pick ? F.GRP[best] : -1;
    F.hover = hg;
    for (const fk in forms) if (forms[fk] !== F && forms[fk].hover !== -1) forms[fk].hover = -1;
    const hk = hg >= 0 ? F.key : '';
    if (onHover && (hk !== lastHoverKey || hg !== lastHoverGrp)) { lastHoverKey = hk; lastHoverGrp = hg; onHover(hk, hg); }

    /* labels: they come when the sheets are in place, and go at once when the stop changes */
    const kl = 1 - Math.exp(-dt * 8);
    for (const [lid, s] of slots) {
      let target = s.form === F && arrived ? 1 : 0;
      if (target && St.hide && lid.startsWith(St.hide)) target = 0;
      if (target && s.grp >= 0) {
        const sel = F.sel, fk = St.focus ? St.focus.k : -1;
        if (F.solo) target = s.grp === fk ? 1 : 0;
        else if (sel && sel.size) target = sel.has(s.grp) || s.grp === F.hover ? 1 : 0;
      }
      s.op += (target - s.op) * (s.op > target ? Math.min(1, kl * 2.4) : kl);
      const vis = s.op > 0.015;
      s.obj.visible = vis;
      if (!vis) continue;
      s.obj.material.opacity = s.op;
      if (s.kind === 'decal') s.obj.material.color.copy(decoC);
      else { let ly = s.y; if (s.grp >= 0 && F.sel && F.sel.has(s.grp) && F.key === 'lab') ly += 4.6; s.obj.position.set(s.x + (rx * leanX + bx * leanY) * ly, ly, s.z + (rz * leanX + bz * leanY) * ly); }
    }

    renderer.render(scene, camera);

    /* keep the frame rate: first fewer pixels, then no shadows */
    if (frames > 120 && emaMs > 24) { if (++slow > 90) { slow = 0; if (dprScale > 0.62) { dprScale *= 0.84; resize(); } else if (shadowsOn) { shadowsOn = false; renderer.shadowMap.enabled = false; key.castShadow = false; mat.needsUpdate = true; floor.material.needsUpdate = true; } } } else slow = 0;
  }

  begin(0);
  // draw once so every program and texture is ready before the page shows
  renderer.compile(scene, camera);
  raf = requestAnimationFrame(frame);

  const onVis = () => { running = !document.hidden && api.active; last = performance.now(); };
  document.addEventListener('visibilitychange', onVis);

  return Object.assign(api, {
    active: true, m: M, tier,
    go(k, cut) { go(k, cut); },
    drift(f) { frac = clamp(f, -0.5, 0.5); },
    jump(k) { begin(k); },
    pointer(x, y, onNow, pick) { ptr.x = x; ptr.y = y; ptr.on = !!onNow; ptr.pick = !!pick; },
    tilt(x, y, onNow) { tilt.x = clamp(x, -1, 1); tilt.y = clamp(y, -1, 1); tilt.on = !!onNow; },
    select(k, set) { if (forms[k]) forms[k].sel = set && set.size ? set : null; },
    hovered() { return lastHoverKey ? { key: lastHoverKey, grp: lastHoverGrp } : null; },
    burst() { burst.v += 5.5; },
    setLabels,
    // the page tells where the first and the last column of text stand, in CSS pixels
    align(id, x0, x1) { const k = S.findIndex((s) => s.id === id); if (k < 0) return; S[k].ax = x1 > x0 ? [x0, x1] : null; poses[k] = pose(S[k]); },
    // the page tells which part of the screen the words of a stop leave to its shape, as fractions of the viewport
    frame(id, box) { const k = S.findIndex((s) => s.id === id); if (k < 0) return; S[k].box = box || null; poses[k] = pose(S[k]); },
    relayout(m) { if (m === mobile) return false; mobile = m; buildForms(); resize(); return true; },
    resize,
    setActive(v) { api.active = v; onVis(); },
    stats() { const i = renderer.info, f = {}; for (const k in forms) f[k] = forms[k].used; return { ms: emaMs, calls: i.render.calls, tris: i.render.triangles, dpr: renderer.getPixelRatio(), w: W, h: H, shadows: shadowsOn, stop: cur, moving, settled: time - retAt > spread + 0.36 && moving < 0.4, sheets: M, forms: f }; },
    dispose() {
      cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', onVis);
      clearLabels();
      for (const t of trash) if (t && t.dispose) t.dispose();
      if (key.shadow && key.shadow.dispose) key.shadow.dispose();
      renderer.dispose();
    },
  });
}
