/* yeongyu.me — the stage.
   One body of liquid. Nothing here is a mesh: every pixel sends a ray into a field of distances, and the field is a few round solids that run into one another.
   The page names a stop; the liquid flows there in its own time, from wherever it is. */
const TAU = Math.PI * 2, K = 36, FINGER = K - 1, NC = 16;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rad = (d) => (d * Math.PI) / 180;

/* ---------- turning ---------- */
const qAxis = (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
const qMul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const QI = [0, 0, 0, 1], qY = (a) => qAxis(0, 1, 0, a);
const QFACE = qAxis(1, 0, 0, Math.PI / 2); // a coin or a hoop lies flat; this stands it up to face the viewer
// the turn that takes "up" to a direction
const qTo = (dx, dy, dz) => {
  const l = Math.hypot(dx, dy, dz);
  if (l < 1e-6) return QI;
  dx /= l; dy /= l; dz /= l;
  if (dy < -0.9999) return [1, 0, 0, 0];
  const w = 1 + dy, n = 1 / Math.hypot(dz, dx, w);
  return [dz * n, 0, -dx * n, w * n];
};

/* ---------- drops ----------
   The liquid is a list of drops. A drop is a core with a skin of even thickness r round it: a point (a ball), a line (a rod), a box (a slab), a disc (a coin) or a circle (a hoop).
   a is its colour: 0 the liquid, 1 the accent, below 0 the soft tone. g is what it stands for under the pointer. kx is how readily it runs into its neighbours. */
const newSet = () => ({ P: new Float32Array(K * 3), H: new Float32Array(K * 3), Q: new Float32Array(K * 4), R: new Float32Array(K), T: new Float32Array(K), A: new Float32Array(K), KX: new Float32Array(K), G: new Int16Array(K), TG: new Int16Array(K), FAST: new Uint8Array(K), n: 0 });
// TINT: when it is set, every drop that follows has that colour.
// OX, OS: where the drops that follow stand and how large they are. TAG: what they belong to; a drop whose tag changes does not fly to its new place, it goes into the ground and comes out there. GDEF: what they stand for under the pointer.
let Wc = null, OX = 0, OS = 1, TAG = 0, GDEF = -1, TINT = null;
function put(x, y, z, hx, hy, hz, r, type, q, a, g, kx, fast) {
  const W = Wc, i = W.n;
  if (i >= FINGER) return -1;
  const i3 = i * 3, i4 = i * 4;
  q = q || QI;
  W.P[i3] = OX + x * OS; W.P[i3 + 1] = y * OS; W.P[i3 + 2] = z * OS; W.H[i3] = hx * OS; W.H[i3 + 1] = hy * OS; W.H[i3 + 2] = hz * OS;
  W.Q[i4] = q[0]; W.Q[i4 + 1] = q[1]; W.Q[i4 + 2] = q[2]; W.Q[i4 + 3] = q[3];
  W.R[i] = r * OS; W.T[i] = type; W.A[i] = TINT == null ? a || 0 : TINT; W.G[i] = g == null ? GDEF : g; W.TG[i] = TAG; W.KX[i] = kx || 1; W.FAST[i] = fast ? 1 : 0;
  W.n = i + 1;
  return i;
}
const ball = (x, y, z, r, a, g, kx, fast) => put(x, y, z, 0, 0, 0, r, 0, QI, a, g, kx, fast);
const rod = (x0, y0, z0, x1, y1, z1, r, a, g, kx, fast) => put((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2, 0, r, 0, qTo(x1 - x0, y1 - y0, z1 - z0), a, g, kx, fast);
const slab = (x, y, z, hx, hy, hz, r, q, a, g, kx) => put(x, y, z, hx, hy, hz, r, 0, q, a, g, kx);
const coin = (x, y, z, R, hy, r, q, a, g, kx) => put(x, y, z, R, hy, R, r, 1, q, a, g, kx);
const hoop = (x, y, z, R, r, q, a, g, kx, fast) => put(x, y, z, R, 0, R, r, 2, q, a, g, kx, fast);
// turns every drop of a shape about the vertical line through the middle
function turnAll(W, a) {
  const c = Math.cos(a), s = Math.sin(a), sy = Math.sin(a / 2), cy = Math.cos(a / 2);
  for (let i = 0; i < W.n; i++) {
    const i3 = i * 3, i4 = i * 4, x = W.P[i3], z = W.P[i3 + 2], qx = W.Q[i4], qy = W.Q[i4 + 1], qz = W.Q[i4 + 2], qw = W.Q[i4 + 3];
    W.P[i3] = x * c + z * s; W.P[i3 + 2] = -x * s + z * c;
    W.Q[i4] = cy * qx + sy * qz; W.Q[i4 + 1] = cy * qy + sy * qw; W.Q[i4 + 2] = cy * qz - sy * qx; W.Q[i4 + 3] = cy * qw - sy * qy;
  }
}

/* ---------- shapes ----------
   A shape draws itself again every frame, so anything in it can move. The same drop number goes to a near place in the next shape. */
const form = (o) => Object.assign({ anchors: {}, pick: false, solo: false, dim: false, k: 2, wob: 0.4, jit: 0.1, spin: 0, sway: 0, ang: 0, sel: null, hover: -1, used: 0 }, o);

// ten years in one body. It never holds still. The month that is running is the orange in it.
function fMono() {
  return form({ pick: true, k: 3.4, wob: 0.9, jit: 0.3,
    make(t, env) {
      const tw = env.twist * 4, b = env.burst, CY = 28;
      ball(tw * 0.4, CY, 0, 12.4, 0, 0);
      // the lobes go round in it, each in its own time
      for (let j = 0; j < 4; j++) {
        const a = t * (0.23 + j * 0.05) + j * 1.9, e = t * (0.17 + j * 0.04) + j * 2.6, rr = 9.6 + 2.6 * Math.sin(t * 0.31 + j * 1.3) + b * 16, ce = Math.cos(e);
        ball(Math.cos(a) * ce * rr + tw, CY + Math.sin(e) * rr * 0.9, Math.sin(a) * ce * rr * 0.8, 8.7 - j * 0.9, 0, 0);
      }
      // this month
      const o = t * 0.5;
      ball(Math.cos(o) * 11 + tw, CY + 6 + Math.sin(t * 0.83) * 5 + b * 8, Math.sin(o) * 9 + 3, 5.3, 1, 1);
      // two drops leave the body and come back to it
      for (let j = 0; j < 2; j++) { const o2 = t * (0.19 + j * 0.07) + j * 2.6, out = 20 + Math.sin(t * 0.43 + j * 2.2) * 8 + b * 14; ball(Math.cos(o2) * out, CY + Math.sin(o2 * 1.3 + j) * 9, Math.sin(o2) * out * 0.6, 3.4 + j * 0.9, 0, 0); }
      // it runs down into the pool under it in one thin thread, and now and then a drop goes down the thread
      const sx = tw * 0.4 + Math.sin(t * 0.37) * 2.2, lx = sx * 0.3 + Math.sin(t * 0.61) * 0.8, u = (t % 5.2) / 5.2, fall = smooth(0.45, 0.85, u);
      rod(sx, CY - 10, 0, lx, 1.5, 0, 0.42 + 0.1 * Math.sin(t * 1.3), 0, 0, 1.5);
      ball(sx + (lx - sx) * fall, CY - 12.5 - fall * (CY - 15), 0, 2.2 * (1 - smooth(0.82, 1, u)) * smooth(0, 0.45, u), 0, 0, 0.8);
      // where the drop lands, a ring runs out over the pool
      const w = (u + 0.17) % 1, rr = 1.5 + w * 9.5, amp = (1 - w) * smooth(0, 0.1, w);
      hoop(lx, Math.sqrt(27.3 * 27.3 - rr * rr) - 24 - 1.3 * (1 - amp), 0, rr, 0.45 * amp, QI, 0, 0, 0.3);
      // the pool: the top of a great drop that lies in the ground
      ball(0, -24, 0, 27.3, 0, 0);
    } });
}
// six fields: one stream with six swells in it
function fStrata(az) {
  const anchors = {}, G = 6, rx = Math.cos(az), rz = -Math.sin(az), C = [];
  for (let g = 0; g < G; g++) { const x = (g % 2 ? 1 : -1) * 7, y = 8 + g * 11.2, z = (g % 2 ? -1 : 1) * 3; C.push([x, y, z]); anchors['strata.' + g] = { p: [x + rx * 11, y, z + rz * 11], size: 3.1, align: 'left', wide: 19, bob: g }; }
  return form({ anchors, k: 3, wob: 0.6, jit: 0.2, bobOf: (t, g) => Math.sin(t * 0.8 + g * 1.3) * 0.8,
    make(t, env, s, F) {
      for (let g = 0; g < G; g++) ball(C[g][0], C[g][1] + F.bobOf(t, g), C[g][2], 6.5 - (g % 3) * 0.4);
      for (let g = 0; g < G - 1; g++) { const a = C[g], b = C[g + 1]; rod(a[0], a[1] + F.bobOf(t, g), a[2], b[0], b[1] + F.bobOf(t, g + 1), b[2], 3.2); }
      // it comes out of the ground, and the newest of it is orange
      rod(C[0][0], C[0][1] + F.bobOf(t, 0), C[0][2], 0, -1, 0, 3.2); ball(0, -9, 0, 12.6);
      ball(C[G - 1][0] + 3.6, C[G - 1][1] + 8.6 + Math.sin(t * 1.5) * 0.7, C[G - 1][2] + 2, 3.1, 1);
    } });
}
/* The places of the career. A place is drawn at the origin, about twenty units high; put() moves it to its pond and makes it the size of the stay. */
const QAWN = qAxis(1, 0, 0, 0.46), SOON = -0.7; // SOON: the colour of a place that is not begun yet
const PLACES = {
  // a laboratory: a flask, half full, and a drop that comes down into it
  lab: { top: 25, make(t) {
    const u = (t % 3.4) / 3.4;
    ball(0, 6.6, 0, 6.3); ball(0, 4.8, 0, 6.5, 1);
    rod(0, 11.6, 0, 0, 18.4, 0, 2.1); hoop(0, 19, 0, 2.5, 0.85);
    ball(0, 24.6 - smooth(0.25, 0.85, u) * 6, 0, 1.4 * smooth(0, 0.25, u), 1, null, 1, 1);
  } },
  // an exchange: the front of a house of money
  bank: { top: 22.6, make() {
    slab(0, 1.2, 0, 9, 0.3, 3.2, 0.9);
    for (let j = 0; j < 4; j++) rod(-6.3 + j * 4.2, 2.4, 0, -6.3 + j * 4.2, 12.4, 0, 1.25);
    rod(-8.4, 14, 0, 8.4, 14, 0, 1.35);
    rod(-8.8, 15.2, 0, 0, 20.4, 0, 1.3); rod(0, 20.4, 0, 8.8, 15.2, 0, 1.3);
    coin(0, 16.5, 0.4, 1.5, 0.2, 0.8, QFACE, 1);
  } },
  // a station: a mast, and what it sends goes out in rings
  air: { top: 22.4, make(t) {
    rod(-4.6, 0.6, 0, 0, 16.4, 0, 1.3); rod(4.6, 0.6, 0, 0, 16.4, 0, 1.3); rod(-2.5, 7.6, 0, 2.5, 7.6, 0, 0.95);
    ball(0, 18.4, 0, 2.3, 1);
    for (let j = 0; j < 2; j++) { const u = (t * 0.3 + j * 0.5) % 1; hoop(0, 18.4, 0, 3.6 + u * 5.6, 0.85 * Math.sin(Math.PI * u) ** 0.7, null, 1 - u, null, 0.4, 1); }
  } },
  // a market: a counter under a striped awning
  shop: { top: 19.8, make() {
    slab(0, 3.2, 0, 7.4, 2, 2.3, 1.1);
    rod(-7.4, 5.4, 0, -7.4, 14, 0, 0.9); rod(7.4, 5.4, 0, 7.4, 14, 0, 0.9);
    for (let j = 0; j < 4; j++) slab(-6.9 + j * 4.6, 15.4, 1.5, 2.15, 0.3, 3.5, 0.85, QAWN, j % 2 ? 0 : 1, null, 0.5);
  } },
  // a front desk: a window on a screen, and someone answers
  desk: { top: 23.4, make(t) {
    const bob = Math.sin(t * 1.3) * 0.4;
    rod(-8.5, 2.2, 0, 8.5, 2.2, 0, 1.1); rod(-8.5, 2.2, 0, -8.5, 13.4, 0, 1.1); rod(8.5, 2.2, 0, 8.5, 13.4, 0, 1.1); rod(-8.5, 13.6, 0, 8.5, 13.6, 0, 1.75);
    rod(-5.2, 9.4, 0, 0.6, 9.4, 0, 0.75); rod(-5.2, 6.2, 0, 3.4, 6.2, 0, 0.75);
    slab(5.4, 18.9 + bob, 1.2, 4.1, 1.9, 0.5, 1.7, null, 1); rod(3.4, 16 + bob, 1.2, 2.3, 13.4, 1.2, 0.85, 1);
  } },
};
// The line of time is a stream, the oldest month on the left. Every employer is a pond on it, as long as the stay was. The employer on stage has its place standing in its pond.
function fShelf(M, spans, mobile) {
  const anchors = {}, x0 = -(M - 1) / 2, GR = 0.785;
  // a pond is the top of a long drop that lies in the ground: R its radius, GR * R its half-width where it meets the ground
  const P = spans.map((sp, k) => {
    // soon: the employer that is not begun yet. Its pond lies past the end of the stream, and the stream has not come to it.
    const soon = sp.kind === 'next', open = soon || sp.kind === 'now', ahead = open && sp.a > M - 1, len = sp.b - sp.a + 1, pl = PLACES[sp.cat] || PLACES.desk, sc = sp.kind === 'long' ? 1 : sp.kind === 'now' ? 0.88 : soon ? 0.8 : 0.64;
    const R = ahead ? 4.6 : Math.max(open ? 2.8 : 0, Math.min(sp.kind === 'short' ? 3.6 : 5.8, (len / 2 - 0.25) / GR)), half = ahead ? 0 : Math.max(0, len / 2 - 0.3 - R * GR), cx = ahead ? x0 + M + (soon ? 2.8 : 0.4) + R * GR : x0 + (sp.a + sp.b) / 2;
    anchors['sky.' + k] = { p: [cx, pl.top * sc + 1.4, 0], size: mobile ? 1.5 : 1.7, grp: k };
    // the year that is past the end of the stream has its mark under the pond that lies there
    if (ahead) anchors['yr.' + (Math.floor((M + 11) / 12) - 1)] = { kind: 'decal', p: [cx, 0.06, 9.8], w: 8.5, hgt: 2.4 };
    return { cx, R, half, pl, sc, soon, m: cx - x0 };
  });
  for (let i = 1, y = 0; i + 5 < M; i += 12, y++) anchors['yr.' + y] = { kind: 'decal', p: [x0 + i + 5.5, 0.06, 9.8], w: 8.5, hgt: 2.4 };
  const last = Math.max(M - 1, ...P.map((p) => p.m + p.half + p.R * GR)), reach = Math.max(M - 1, ...P.filter((p) => !p.soon).map((p) => p.m + p.half + p.R * GR));
  return form({ anchors, pick: true, solo: true, x0, P, last, k: 1.5, wob: 0.32, jit: 0.05,
    extent(s, eat) { const r = s.range || [0, M - 1]; eat(x0 + r[0], 0, -5, 0); eat(x0 + r[1], 27.5, 5, 0); eat(x0 + r[0], 0, 11.4, 0); eat(x0 + r[1], 0, 11.4, 0); },
    make(t, env, s) {
      const f = s && s.focus ? s.focus.k : -1;
      rod(x0 - 2.5, -0.55, 0, x0 + reach + 0.6, -0.55, 0, 1.1, 0, -1, 1);
      for (let k = 0; k < P.length; k++) { const p = P[k], on = k === f, R = p.R * (on ? 1.14 : 1); rod(p.cx - p.half, -R * 0.62, 0, p.cx + p.half, -R * 0.62, 0, R, on ? (p.soon ? SOON : 1) : 0, k, 0.8); }
      // time goes on: a swell runs down the stream
      ball(x0 - 4 + ((t * 3.1) % (reach + 5.4)), -0.5, 0, 1.75, 0, -1, 1, 1);
      if (f >= 0) { const p = P[f]; OX = p.cx; OS = p.sc; TAG = 10 + f; GDEF = f; TINT = p.soon ? SOON : null; p.pl.make(t); OX = 0; OS = 1; TAG = 0; GDEF = -1; TINT = null; }
    } });
}
// five steps, from a heap of raw files to one standard body. The drop of this month goes down the line.
function fPipe(mobile) {
  const anchors = {}, X = [-40, -20, 0, 20, 40];
  for (let k = 0; k < 5; k++) anchors['pipe.' + k] = { p: [X[k], -1.6, 9.5], size: mobile ? 2.1 : 2.3, top: true, lean: true };
  return form({ anchors, X, colHalf: 6, k: 1.8, wob: 0.42, jit: 0.1,
    make(t) {
      let x = X[0];
      ball(x - 2.6, 4.6, 0.6, 4.8); ball(x + 3.2, 3.5, -1.4, 3.7); ball(x + 0.6, 9.6, 0.8, 3.4); ball(x - 1.6, 13.4, -0.3, 2.3);
      x = X[1]; hoop(x, 6.5, 0, 4.7, 1.8, QFACE);
      x = X[2]; for (let j = -1; j < 2; j++) rod(x + j * 4.3, 1.4, 0, x + j * 4.3, 9.4, 0, 1.8, 0, -1, 0.5);
      x = X[3]; slab(x, 5.4, 0, 3.7, 3.7, 3.7, 1.7);
      x = X[4]; ball(x - 1.5, 5.3, 0, 5.3); rod(x + 5.6, 5.3, 0, x + 12.4, 5.3, 0, 1.2, 1); rod(x + 12.8, 5.3, 0, x + 9.8, 8.2, 0, 1.2, 1); rod(x + 12.8, 5.3, 0, x + 9.8, 2.4, 0, 1.2, 1);
      rod(X[0] - 7, -1.15, 0, X[4] + 7, -1.15, 0, 2);
      const u = ((t % 10) / 10) * 5, k = Math.min(4, Math.floor(u)), f = u - k, hop = smooth(0.3, 1, f);
      let tx = X[k] + (X[Math.min(4, k + 1)] - X[k]) * hop, ty = 16.5 + Math.sin(hop * Math.PI) * 6, sc = 1;
      if (k === 4) { const go = smooth(0.45, 1, f); tx = X[4] + go * 5; ty = 16.5 - go * 11; sc = 1 - go * 0.5; } else if (k === 0) sc = smooth(0, 0.22, f);
      ball(tx, ty, 0, 2.4 * sc, 1, -1, 1, 1);
    } });
}
// zero: the liquid closes into a ring, and a swell goes round it
function fZero() {
  const N = 14, RX = 14, RY = 21, CY = 26.5;
  return form({ k: 2.4, wob: 0.5, jit: 0.12,
    make(t) {
      for (let j = 0; j < N; j++) { const a0 = (j / N) * TAU, a1 = ((j + 1) / N) * TAU; rod(Math.cos(a0) * RX, CY + Math.sin(a0) * RY, 0, Math.cos(a1) * RX, CY + Math.sin(a1) * RY, 0, 3.6 + 0.7 * Math.sin(a0 * 3 - t * 1.3)); }
      const o = Math.PI / 2 - t * 0.9;
      ball(Math.cos(o) * RX, CY + Math.sin(o) * RY, 0, 5.3, 1, -1, 1, 1);
      ball(0, -15, 0, 17.2);
    } });
}
// query times: a column of liquid for each query, as tall as its seconds. After the fix each column has run down to its new time.
function fPerf(M, rows, after) {
  const anchors = {}, n = rows.length, sum = rows.reduce((a, r) => a + r[0], 0), unit = sum / M, RC = 4.7;
  const hs = rows.map((r) => Math.max(1.3, (after ? r[1] : r[0]) / unit)), xs = rows.map((r, j) => (j - (n - 1) / 2) * 13);
  rows.forEach((r, j) => { anchors[(after ? 'perfB.' : 'perfA.') + j] = { p: [xs[j], hs[j] + 1.9 + (after && j % 2 ? 6.6 : 0), 0], size: 2.9 }; });
  return form({ anchors, pick: true, k: 1.7, wob: 0.3, jit: 0.06,
    make(t, env, s, F) {
      for (let j = 0; j < n; j++) {
        const hv = !env.rest && F.hover === j, on = !env.rest && !!F.sel && F.sel.has(j), h = hs[j] + (hv || on ? 0.9 : 0), rho = Math.min(RC * 0.92, h / 2);
        coin(xs[j], h / 2, 0, RC - rho + (on || hv ? 0.45 : 0), Math.max(0, h / 2 - rho), rho, null, after || on ? 1 : hv ? 0.55 : 0, j);
      }
      // they stand in one long pool
      rod(-xs[n - 1] - 5, -7.4, 0, xs[n - 1] + 5, -7.4, 0, 9.6);
    } });
}
// the loop: the work goes round four places; the one in the middle decides when it is done
function fLoop(steps) {
  const anchors = {}, R = 25, ang = (k) => Math.PI * 0.75 - k * (TAU / steps), tr = 1;
  for (let k = 0; k < steps; k++) { const a = ang(k); anchors['loop.' + k] = { p: [Math.cos(a) * (R + 7), 13.5, Math.sin(a) * (R + 7)], size: 2.25 }; }
  anchors['loop.c'] = { p: [0, 24, 0], size: 2.25 };
  return form({ anchors, k: 2.2, wob: 0.42, jit: 0.1,
    make(t) {
      hoop(0, 1.4, 0, R, 1.4);
      for (let k = 0; k < steps; k++) { const a = ang(k); ball(Math.cos(a) * R, 5.2, Math.sin(a) * R, 6); }
      coin(0, 7.6, 0, 2.6, 5, 3.4); ball(0, 17, 0, 3.9, 1);
      for (let j = 0; j < tr; j++) { const sg = (t * 0.045 + j / tr) % 1, a = ang(0) - sg * TAU; ball(Math.cos(a) * R, 4 + Math.abs(Math.sin(sg * Math.PI * steps)) * 8.5, Math.sin(a) * R, 2.7, 1, -1, 1, 1); }
    } });
}
// 60 GB in, 100 MB out: the body draws itself into one small bead; a thin ring keeps its first size
function fCompress() {
  const R = 15, CY = 17.4;
  const anchors = { 'cmp.a': { p: [R + 3.6, CY + R - 4, 0], size: 2.7, align: 'left', wide: 11 }, 'cmp.b': { p: [8.2, 3.4, 0], size: 2.7, align: 'left', wide: 12, late: true } };
  const press = (env) => { if (env.rest) return 0; const u = (env.since % 10) / 10; return smooth(0.26, 0.4, u) - smooth(0.84, 0.96, u); };
  return form({ anchors, k: 2.2, wob: 0.6, jit: 0.15,
    labelOn: (id, env) => id !== 'cmp.b' || press(env) > 0.55,
    make(t, env) {
      const e = press(env), r = R + (3 - R) * e;
      ball(0, r + 2.4 * (1 - e) + 0.4, 0, r, e);
      hoop(0, CY, 0, R, 0.36 * smooth(0.25, 0.8, e), qMul(qY(env.az), QFACE), 0, -1, 0.25);
      ball(0, -14 + 2 * e, 0, 15.6);
    } });
}
// two strands and the rungs between them
function fHelix() {
  const N = 10, RH = 9.5, HT = 60, TURN = 1.45 * TAU;
  return form({ k: 1.5, wob: 0.28, jit: 0.04, spin: 0.26,
    make() {
      for (let s = 0; s < 2; s++) for (let j = 0; j < N; j++) {
        const u0 = j / N, u1 = (j + 1) / N, a0 = u0 * TURN + s * Math.PI, a1 = u1 * TURN + s * Math.PI;
        rod(Math.cos(a0) * RH, 2.6 + u0 * HT, Math.sin(a0) * RH, Math.cos(a1) * RH, 2.6 + u1 * HT, Math.sin(a1) * RH, 2.15);
      }
      for (let j = 0; j < 9; j++) { const u = (j + 0.5) / 9, a = u * TURN; rod(Math.cos(a) * RH, 2.6 + u * HT, Math.sin(a) * RH, -Math.cos(a) * RH, 2.6 + u * HT, -Math.sin(a) * RH, 1.15, j % 3 === 1 ? 1 : 0, -1, 0.6); }
    } });
}
// a lock that opens
function fLock() {
  return form({ k: 2.2, wob: 0.32, jit: 0.05,
    make(t, env) {
      const u = env.rest ? 0 : (t % 7.5) / 7.5, e = smooth(0.46, 0.56, u) - smooth(0.86, 0.97, u), a = -0.95 * e, x = 11.5;
      slab(0, 17.5, 0, 16, 13, 5, 4.5);
      // the shackle lifts and turns about its left leg
      hoop(-x + x * Math.cos(a), 37 + 6.5 * e, -x * Math.sin(a), x, 3.7, qMul(qY(a), QFACE));
      ball(0, 20.5, 9.3, 3.1, 1); rod(0, 20, 9.5, 0, 12.5, 9.5, 1.6, 1);
    } });
}
// under a second: a dial and a hand that does not wait
function fClock() {
  const CY = 27, R = 22;
  return form({ k: 1.5, wob: 0.26, jit: 0.04,
    make(t) {
      coin(0, CY, 0, R - 2.4, 1, 2.4, QFACE);
      for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU, c = Math.cos(a), sn = Math.sin(a); rod(c * 14.6, CY + sn * 14.6, 3.2, c * 18.2, CY + sn * 18.2, 3.2, 1.1, 0, -1, 0.5); }
      const h = Math.PI / 2 - t * 0.2, m = Math.PI / 2 - t * 2.4;
      rod(0, CY, 4, Math.cos(h) * 9.5, CY + Math.sin(h) * 9.5, 4, 1.7, 0, -1, 0.5, 1);
      rod(0, CY, 5, Math.cos(m) * 15.5, CY + Math.sin(m) * 15.5, 5, 1.15, 1, -1, 0.5, 1);
      ball(0, CY, 4.6, 2.7, 1, -1, 0.5);
    } });
}
// < / > and a cursor
function fCode() {
  return form({ k: 2.4, wob: 0.38, jit: 0.08,
    make(t) {
      rod(-22, 36, 0, -36, 20, 0, 4); rod(-36, 20, 0, -22, 4.2, 0, 4);
      rod(-7, 4.2, 0, 7, 36, 0, 4, 1);
      rod(22, 36, 0, 36, 20, 0, 4); rod(36, 20, 0, 22, 4.2, 0, 4);
      slab(47.5, 2.2, 0, 3.6, 0.5, 1.6, t % 1.15 < 0.62 ? 1.6 : 0.04, null, 1);
    } });
}
// the sun over a field of panels
function fSun() {
  const CY = 45, RC = 10.5, rays = 12, ZB = -8, QP = qAxis(1, 0, 0, 0.62);
  return form({ k: 1.7, wob: 0.32, jit: 0.05,
    make(t) {
      ball(0, CY, ZB, RC, 1);
      for (let k = 0; k < rays; k++) { const a = (k / rays) * TAU + t * 0.1, len = (k % 2 ? 4.5 : 8) + Math.sin(t * 1.5 + k * 0.9) * 1.4, r0 = RC + 4.4, c = Math.cos(a), s = Math.sin(a); rod(c * r0, CY + s * r0, ZB, c * (r0 + len), CY + s * (r0 + len), ZB, 1.5, 1, -1, 0.5, 1); }
      for (let rz = 0; rz < 2; rz++) for (let c = 0; c < 3; c++) slab((c - 1) * 21, 5 + (1 - rz) * 7.2, 1 + rz * 10.2, 8.6, 0.35, 5, 1.1, QP, 0, -1, 0.35);
    } });
}
// nine open-source projects: nine arms of one body. The one chosen stands up.
function fLab(count) {
  const anchors = {}, C = [], RA = 21.5;
  for (let g = 0; g < count; g++) { const a = Math.PI / 2 - (g / count) * TAU, c = Math.cos(a), sn = Math.sin(a); C.push([c * RA, sn * RA]); anchors['lab.' + g] = { p: [c * (RA + 0.6), 7.6, sn * (RA + 0.6)], size: 2.2, grp: g, rise: 10.6 }; }
  return form({ anchors, pick: true, k: 2.3, wob: 0.45, jit: 0.08,
    make(t, env, s, F) {
      const sel = env.rest ? null : F.sel;
      ball(0, -9, 0, 15.4);
      for (let g = 0; g < count; g++) {
        const c = C[g], on = !!sel && sel.has(g), hv = !env.rest && F.hover === g, sw = Math.sin(t * 1.1 + g * 0.9) * 0.3;
        rod(c[0] * 0.3, 0.9, c[1] * 0.3, c[0] * 0.94, on ? 1.8 : 0.7, c[1] * 0.94, on ? 2.3 : 1.75, on ? 1 : hv ? 0.55 : 0, g);
        if (on) rod(c[0], 3, c[1], c[0], 13.4 + sw, c[1], 3.7, 1, g);
        else rod(c[0], 1.4, c[1], c[0], 2.1 + sw, c[1], 3.8 + (hv ? 0.7 : 0), hv ? 0.55 : 0, g);
      }
    } });
}
// every project: one long drop for each, as long as the project ran, on a lake that is wide where many of them ran at one time
function fArchive(M, arc) {
  const order = arc.map((p, k) => k).sort((a, b) => arc[a].m0 - arc[b].m0 || arc[b].len - arc[a].len), ends = [], lane = [];
  for (const k of order) { let l = ends.findIndex((e) => e <= arc[k].m0); if (l < 0) { l = ends.length; ends.push(0); } ends[l] = arc[k].m0 + arc[k].len + 0.3; lane[k] = l; }
  const lanes = Math.max(1, ends.length), LZ = 3.9, depth = lanes * LZ + 1.4, x0 = -M / 2, anchors = {}, RP = 1.55, TOP = 1.25, n = Math.min(arc.length, FINGER - 4), zOf = (l) => ((lanes - 1) / 2 - l) * LZ;
  if (arc.length > n) console.warn('stage: more projects than the liquid has drops for', arc.length);
  for (let y = 0, a = 0; a < M; y++) { const b = Math.min(M, y === 0 ? 1 : a + 12); if (b - a >= 6) anchors['arc.' + y] = { kind: 'decal', p: [x0 + (a + b) / 2, 0.05, depth / 2 + 4.8], w: 8.5, hgt: 2.4 }; a = b; }
  // the lake: one bank for every two lanes, from the first of their projects to the last. It is the top of a long drop that lies in the ground.
  const banks = [], high = [];
  for (let l0 = 0; l0 < lanes && banks.length < 4; l0 += 2) {
    const l1 = banks.length === 3 ? lanes - 1 : Math.min(lanes - 1, l0 + 1), mine = arc.map((p, k) => k).filter((k) => k < n && lane[k] >= l0 && lane[k] <= l1);
    if (!mine.length) continue;
    const hw = ((l1 - l0) / 2 + 0.5) * LZ + 1.3, R = (hw * hw + TOP * TOP) / (2 * TOP), z = (zOf(l0) + zOf(l1)) / 2;
    let xa = x0 + Math.min(...mine.map((k) => arc[k].m0)) - 1.6 + hw, xb = x0 + Math.max(...mine.map((k) => arc[k].m0 + arc[k].len)) + 1.6 - hw;
    if (xa > xb) xa = xb = (xa + xb) / 2;
    banks.push({ xa, xb, z, R, c: R - TOP });
    for (let l = l0; l <= l1; l++) high[l] = Math.sqrt(R * R - (zOf(l) - z) ** 2) - (R - TOP);
  }
  return form({ anchors, pick: true, dim: true, k: 1.5, wob: 0.3, jit: 0.03,
    make(t, env, s, F) {
      const sel = env.rest ? null : F.sel;
      for (let k = 0; k < n; k++) {
        // a project that is filtered out goes back into the lake
        const p = arc[k], z = zOf(lane[k]), off = !!sel && !sel.has(k), hv = !env.rest && F.hover === k, r = off ? 0.5 : RP + (hv ? 0.4 : 0), half = Math.max(0.5, p.len / 2 - 0.1 - RP), cx = x0 + p.m0 + p.len / 2, y = (high[lane[k]] || TOP) + (off ? -0.3 : r * 0.42);
        rod(cx - half, y, z, cx + half, y, z, r, off ? -0.7 : p.pl ? 1 : hv ? 0.55 : 0, k, 0.6);
      }
      for (const b of banks) { if (b.xa === b.xb) ball(b.xa, -b.c, b.z, b.R, -0.7, -1, 1); else rod(b.xa, -b.c, b.z, b.xb, -b.c, b.z, b.R, -0.7, -1, 1); }
    } });
}
// the stack: a column of liquid for each field, in layers that do not mix. The rest at the bottom, the core over it, the core of the core on top.
function fStack(groups, mobile, perRow) {
  const anchors = {}, n = groups.length, gap = 19, per = perRow > 0 && perRow < n ? perRow : mobile ? Math.ceil(n / 2) : n, rowsN = Math.ceil(n / per), RC = 4.7;
  const X = groups.map((_, gi) => ((gi % per) - (per - 1) / 2) * gap), ZR = groups.map((_, gi) => (rowsN > 1 ? (Math.floor(gi / per) - (rowsN - 1) / 2) * (gap + 7) : 0)), cols = [];
  let id = 0;
  groups.forEach((g, gi) => {
    const runs = [], marks = [];
    let y = 0;
    g.forEach((w) => { const th = w ? 3.1 : 1.75, last = runs[runs.length - 1]; if (last && last.w === w) last.h += th; else runs.push({ w, y, h: th }); marks.push([y + th, id++]); y += th; });
    cols.push({ runs, marks });
    anchors['stk.' + gi] = { p: [X[gi], y + RC + 2, ZR[gi]], size: mobile ? 1.6 : 2 };
  });
  return form({ anchors, X: X.slice(0, per), rows: rowsN, colHalf: RC, pick: true, k: 1.5, wob: 0.28, jit: 0.04,
    grpAt(i, x, y, z, g) { const c = cols[g]; if (!c) return -1; for (const m of c.marks) if (y < m[0]) return m[1]; return c.marks[c.marks.length - 1][1]; },
    make() {
      // a layer is a rod that ends where the next begins: the column has one smooth side, and the colours meet softly
      cols.forEach((c, gi) => c.runs.forEach((r) => rod(X[gi], r.y, ZR[gi], X[gi], r.y + r.h, ZR[gi], RC, r.w === 2 ? 1 : r.w === 1 ? 0 : -0.85, gi, 0.9)));
      for (let rw = 0; rw < rowsN; rw++) { const z = rowsN > 1 ? (rw - (rowsN - 1) / 2) * (gap + 7) : 0, w = ((per - 1) / 2) * gap + 4; rod(-w, -7.8, z, w, -7.8, z, 10, -0.85); }
    } });
}
// @, in one stroke of liquid
function fAt() {
  const CY = 25, RO = 21.2, N = 11, A0 = -0.49, SW = TAU - (1.48 - 0.49); // the outer turn is open at the lower right
  return form({ pick: true, k: 2, wob: 0.36, jit: 0.06, sway: 0.2,
    make() {
      for (let j = 0; j < N; j++) { const a0 = A0 + (j / N) * SW, a1 = A0 + ((j + 1) / N) * SW; rod(Math.cos(a0) * RO, CY + Math.sin(a0) * RO, 0, Math.cos(a1) * RO, CY + Math.sin(a1) * RO, 0, 2.9, 0, 0); }
      hoop(-1.6, CY, 0, 7.6, 2.8, QFACE, 1, 0, 0.5);
      rod(11.2, CY + 6.4, 0, 11.2, CY - 9.6, 0, 2.7, 1, 0, 0.5);
      rod(11.2, CY - 9.6, 0, Math.cos(A0) * RO, CY + Math.sin(A0) * RO, 0, 2.7, 0.5, 0);
    } });
}

/* ---------- stops ---------- */
// where the camera stands at each stop. The distance is not here: it is solved from the shape, so the shape fills its frame on any screen.
const WORK = ['compress', 'helix', 'lock', 'clock', 'code', 'sun'], AZ_ABOUT = 30;
function defOf(id) {
  const fixed = {
    hero: { form: 'mono', theme: 'pine', az: -24, el: 10 },
    about: { form: 'strata', theme: 'pine', az: AZ_ABOUT, el: 9 },
    now: { form: 'pipe', theme: 'pine', az: -20, el: 20, m: { az: -52, el: 24 } },
    flow: { form: 'pipe', theme: 'pine', lay: 'F', az: 0, el: 13, hide: 'pipe.', cols: true, m: { az: -58, el: 22, hide: '' } },
    zero: { form: 'zero', theme: 'pine', az: 24, el: 5 },
    'perf-a': { form: 'perfA', theme: 'pine', az: -27, el: 11, m: { az: -34, el: 12, hide: 'perf' } },
    'perf-b': { form: 'perfB', fitAs: 'perfA', theme: 'pine', az: -27, el: 11, m: { az: -34, el: 12, hide: 'perf' } },
    loop: { form: 'loop', theme: 'pine', az: -22, el: 30 },
    lab: { form: 'lab', theme: 'pine', az: -30, el: 36 },
    archive: { form: 'archive', theme: 'ivory', lay: 'S', az: -12, el: 43, m: { az: -58, el: 40 } },
    stack: { form: 'stack', theme: 'pine', az: 0, el: 15, hide: 'stk.', cols: true, m: { az: -24, el: 31, hide: '' } },
    contact: { form: 'at', theme: 'ember', az: -22, el: 6 },
  };
  if (fixed[id]) return fixed[id];
  if (id.startsWith('exp-')) return { form: 'shelf', theme: 'ivory', lay: 'S', az: -9, el: 21, m: { az: -24, el: 22 } };
  if (id.startsWith('work-')) { const k = +id.slice(5); return { form: WORK[k % WORK.length], theme: 'ivory', az: k % 2 ? 22 : -22, el: 9 }; }
  return fixed.hero;
}

const THEMES = {
  pine: { bg: 0x0d3b32, base: 0xf3ecdd, acc: 0xff6a2b, soft: 0x9fc4b3, deco: 0xa9c9ba, shade: 0.42, glow: 0.16 },
  ivory: { bg: 0xeee8da, base: 0x0f4439, acc: 0xff6a2b, soft: 0x6f9f8e, deco: 0x0b2a24, shade: 0.2, glow: 0.1 },
  ember: { bg: 0xff6a2b, base: 0xf9f2e3, acc: 0x0b2a24, soft: 0xffd2b5, deco: 0x0b2a24, shade: 0.24, glow: 0 },
};
// how the liquid takes the light: sheen, mirror at a straight look, metal
const MATS = { paint: [1, 0.055, 0], chrome: [1, 0.7, 1], clay: [0.1, 0.03, 0] };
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
const VS_RAY = `#version 300 es
layout(location=0) in vec2 aP;
uniform vec3 uFwd, uRight, uUp;
uniform vec2 uOff;
out vec3 vRd;
void main(){ vec2 n = aP - uOff; vRd = uFwd + uRight*n.x + uUp*n.y; gl_Position = vec4(aP, 0.0, 1.0); }`;
const FS_RAY = `#version 300 es
precision highp float;
precision highp int;
#define K ${K}
#define NC ${NC}
uniform vec4 uP[K];
uniform vec4 uQ[K];
uniform vec4 uH[K];
uniform vec4 uX[K];
uniform vec3 uCam, uBMin, uBMax, uBase, uAcc, uSoft, uBg, uL, uEnvLo, uEnvHi;
uniform vec4 uMat;
uniform vec4 uGo;
uniform float uGlow;
uniform int uSteps;
in vec3 vRd;
out vec4 oC;
int cand[NC];
int nc;
bool full;
float gA;
vec3 unturn(vec4 q, vec3 v){ vec3 u = -q.xyz; return v + 2.0*cross(u, cross(u, v) + q.w*v); }
// the distance to one drop: a box, a disc or a circle, with a skin of thickness w round it
float one(int i, vec3 p){
  vec4 P = uP[i], H = uH[i];
  vec3 l = unturn(uQ[i], p - P.xyz);
  float t = H.w, d;
  vec2 c = vec2(length(l.xz) - H.x, abs(l.y) - H.y);
  if (t < 1.0){
    vec3 q = abs(l) - H.xyz;
    d = length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
    if (t > 0.0) d = mix(d, length(max(c, 0.0)) + min(max(c.x, c.y), 0.0), t);
  } else {
    d = length(max(c, 0.0)) + min(max(c.x, c.y), 0.0);
    if (t > 1.0) d = mix(d, length(vec2(c.x, l.y)), t - 1.0);
  }
  return d - P.w;
}
// the drops a ray can come near: the others are left out of every step along it
bool gather(vec3 ro, vec3 rd, float extra, out float t0, out float t1){
  nc = 0; full = false; t0 = 1e9; t1 = -1e9;
  for (int i = 0; i < K; i++){
    float br = uX[i].z;
    if (br <= 0.0) continue;
    float m = br + uGo.x*uX[i].x + extra;
    vec3 oc = uP[i].xyz - ro;
    float tc = dot(oc, rd), d2 = dot(oc, oc) - tc*tc;
    if (d2 < m*m){
      float hw = sqrt(m*m - d2);
      if (tc + hw > 0.0){ t0 = min(t0, tc - hw); t1 = max(t1, tc + hw); if (nc < NC) cand[nc] = i; nc++; }
    }
  }
  if (nc > NC){ full = true; nc = NC; }
  return nc > 0;
}
// the liquid: the drops run into one another, and the whole of it sways
float map(vec3 p){
  p += uGo.y*(sin(p.yzx*0.17 + uGo.z*vec3(0.9, 1.15, 0.7)) + 0.4*sin(p.zxy*0.41 - uGo.z*vec3(1.3, 0.8, 1.1)));
  float d = 1e3, a = 0.0;
  int n = full ? K : nc;
  for (int j = 0; j < n; j++){
    int i = j;
    if (!full) i = cand[j];
    vec4 X = uX[i];
    if (X.z <= 0.0) continue;
    float di = one(i, p), k = uGo.x*X.x, h = clamp(0.5 + 0.5*(d - di)/k, 0.0, 1.0);
    d = mix(d, di, h) - k*h*(1.0 - h);
    a = mix(a, X.y, h);
  }
  gA = a;
  return d;
}
// the room the liquid mirrors: the backdrop, and three soft lamps
vec3 studio(vec3 r){
  vec3 c = mix(uEnvLo, uEnvHi, smoothstep(-0.4, 0.8, r.y));
  if (r.y > 0.05){ vec2 q = abs(r.xz/r.y - vec2(-0.2, 0.3)) - vec2(0.95, 0.34); c += vec3(1.0, 0.98, 0.95)*5.0*(1.0 - smoothstep(-0.1, 0.1, max(q.x, q.y))); }
  if (r.x > 0.05){ vec2 q = abs(r.yz/r.x - vec2(0.45, 0.2)) - vec2(1.1, 0.13); c += vec3(0.9, 0.95, 1.0)*2.2*(1.0 - smoothstep(-0.06, 0.06, max(q.x, q.y))); }
  if (r.x < -0.05){ vec2 q = abs(r.yz/(-r.x) - vec2(0.3, -0.1)) - vec2(0.7, 0.3); c += vec3(1.0, 0.94, 0.86)*1.4*(1.0 - smoothstep(-0.12, 0.12, max(q.x, q.y))); }
  return c;
}
// how much of the lamp reaches a point: three looks along the way to it
float lamp(vec3 o){
  float a0, a1;
  if (!gather(o, uL, 7.6, a0, a1)) return 1.0;
  float s = min(min(clamp(map(o + uL*2.5), 0.0, 1.0), clamp(map(o + uL*7.0)/2.8, 0.0, 1.0)), clamp(map(o + uL*18.0)/7.2, 0.0, 1.0));
  return s*s*(3.0 - 2.0*s);
}
vec3 shade(vec3 p, vec3 rd, float t){
  float e = max(0.05, uGo.w*t);
  const vec2 k = vec2(1.0, -1.0);
  vec3 n = normalize(k.xyy*map(p + k.xyy*e) + k.yyx*map(p + k.yyx*e) + k.yxy*map(p + k.yxy*e) + k.xxx*map(p + k.xxx*e));
  map(p);
  float acc = gA;
  float ao = clamp(0.5*map(p + n*0.8)/0.8 + 0.5*map(p + n*2.0)/2.0, 0.0, 1.0);
  vec3 alb = acc >= 0.0 ? mix(uBase, uAcc, min(acc, 1.0)) : mix(uBase, uSoft, min(-acc, 1.0));
  float sh = uMat.w > 0.0 ? lamp(p + n*0.25) : 1.0;
  float dif = smoothstep(-0.3, 1.0, dot(n, uL))*mix(1.0, sh, 0.9);
  vec3 amb = mix(uEnvLo*1.4 + 0.05, uEnvHi, 0.5 + 0.5*n.y)*0.5;
  vec3 c = alb*(amb*(0.35 + 0.65*ao) + vec3(1.0, 0.97, 0.92)*0.72*dif);
  float nv = clamp(dot(n, -rd), 0.0, 1.0), fr = uMat.y + (1.0 - uMat.y)*pow(1.0 - nv, 5.0);
  vec3 mir = studio(reflect(rd, n))*(0.45 + 0.55*ao)*mix(vec3(1.0), alb*1.15, uMat.z);
  c = mix(c*(1.0 - 0.88*uMat.z), mir, clamp(fr*uMat.x, 0.0, 1.0));
  c += pow(max(dot(n, normalize(uL - rd)), 0.0), 160.0)*0.7*uMat.x*sh;
  c += alb*max(acc, 0.0)*uGlow;
  return min(c, vec3(0.82)) + 0.18*(1.0 - exp(-max(c - 0.82, 0.0)*5.5));
}
// the backdrop, and on it the shadow of the liquid that stands there
vec3 ground(vec3 ro, vec3 rd){
  vec3 c = uBg;
  if (uMat.w > 0.0 && rd.y < -0.02){
    vec3 f = ro - rd*(ro.y/rd.y);
    float reach = uBMax.y*0.8 + 6.0;
    vec2 q = max(uBMin.xz - f.xz, f.xz - uBMax.xz);
    float far = max(q.x, q.y);
    if (far < reach){
      // the liquid hides the lamp; and where the liquid stands up from the ground, the ground at its foot is dim. A flat pool does not dim the ground round it.
      float s = lamp(f + vec3(0.0, 0.05, 0.0));
      float o1 = clamp(1.0 - map(f + vec3(0.0, 0.7, 0.0))/0.7, 0.0, 1.0), o2 = clamp(1.0 - map(f + vec3(0.0, 2.4, 0.0))/2.4, 0.0, 1.0);
      s = min(s, 1.0 - 0.8*max(o1, 0.5*o2));
      c *= 1.0 - uMat.w*(1.0 - s)*(1.0 - smoothstep(reach*0.4, reach, far));
    }
  }
  return c;
}
void main(){
  vec3 rd = normalize(vRd), ro = uCam, liq = vec3(0.0);
  float cov = 0.0, t0, t1;
  vec3 inv = 1.0/rd, a = (uBMin - ro)*inv, b = (uBMax - ro)*inv, lo = min(a, b), hi = max(a, b);
  float tn = max(max(lo.x, lo.y), lo.z), tf = min(min(hi.x, hi.y), hi.z);
  if (tf > max(tn, 0.0) && gather(ro, rd, 4.4 + uGo.y*2.0, t0, t1)){
    float t = max(max(t0, tn), 0.0), best = 1e9, tb = t, end = min(t1, tf);
    bool hit = false;
    for (int s = 0; s < uSteps; s++){
      float d = map(ro + rd*t), r = d/(uGo.w*t);
      if (r < best){ best = r; tb = t; }
      if (r < 0.4){ hit = true; break; }
      t += d*0.8;
      if (t > end){
        // the last look is where the ray ends: on the ground, or at the far side of the liquid
        d = map(ro + rd*end); r = d/(uGo.w*end);
        if (r < best){ best = r; tb = end; }
        hit = r < 0.4;
        break;
      }
    }
    cov = hit ? 1.0 : clamp(1.4 - best, 0.0, 1.0);
    if (cov > 0.0) liq = shade(ro + rd*tb, rd, tb);
  }
  vec3 col = cov < 1.0 ? mix(ground(ro, rd), liq, cov) : liq;
  col = pow(max(col, 0.0), vec3(0.4545));
  col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)))*43758.5453) - 0.5)/255.0;
  oC = vec4(col, 1.0);
}`;
const VS_COPY = `#version 300 es
layout(location=0) in vec2 aP;
out vec2 vUv;
void main(){ vUv = aP*0.5 + 0.5; gl_Position = vec4(aP, 0.0, 1.0); }`;
const FS_COPY = `#version 300 es
precision mediump float;
uniform sampler2D uT;
in vec2 vUv;
out vec4 oC;
void main(){ oC = vec4(texture(uT, vUv).rgb, 1.0); }`;
const VS_TAG = `#version 300 es
layout(location=0) in vec2 aQ;
uniform mat4 uVP;
uniform vec3 uC, uAx, uAy;
uniform vec2 uOrg;
out vec2 vUv;
void main(){ vec2 q = aQ - uOrg; vUv = vec2(aQ.x, 1.0 - aQ.y); gl_Position = uVP*vec4(uC + uAx*q.x + uAy*q.y, 1.0); }`;
const FS_TAG = `#version 300 es
precision mediump float;
uniform sampler2D uT;
uniform vec4 uTint;
in vec2 vUv;
out vec4 oC;
void main(){ vec4 t = texture(uT, vUv); oC = vec4(t.rgb*uTint.rgb, t.a)*uTint.a; }`;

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

export async function createWorld({ canvas, tier = 'mid', mobile = false, data, stops: stopIds, probe = '', mat = '', per = 0, onHover = null, onTheme = null }) {
  const M = data.m, FOV = 26, tanF = Math.tan(rad(FOV) / 2);
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('no webgl2');
  const ray = program(gl, VS_RAY, FS_RAY), copy = program(gl, VS_COPY, FS_COPY), tag = program(gl, VS_TAG, FS_TAG);
  const vbuf = (arr) => { const va = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null); return { va, b }; };
  const tri = vbuf([-1, -1, 3, -1, -1, 3]), quad = vbuf([0, 0, 1, 0, 0, 1, 1, 1]);
  // the liquid is drawn into a smaller picture and stretched: its surface is smooth, and a ray for every pixel of a dense screen is spent on nothing
  const rtTex = gl.createTexture(), rtFb = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, rtTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 2, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, rtFb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, rtTex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const anisoExt = gl.getExtension('EXT_texture_filter_anisotropic'), aniso = anisoExt ? Math.min(8, gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 0;
  let shadowsOn = tier !== 'low' && probe !== 'noshadow', steps = tier === 'high' ? 56 : tier === 'mid' ? 46 : 36, liqScale = 1, RW = 2, RH = 2, CW = 2, CH = 2;
  const MAT = MATS[mat] || MATS.paint;

  // themes, in the working colour space of the picture
  const TS = {}, TN = Object.keys(THEMES);
  for (const k of TN) { const t = THEMES[k]; TS[k] = { name: k, bg: lin(t.bg), base: lin(t.base), acc: lin(t.acc), soft: lin(t.soft), deco: srgb(t.deco), shade: t.shade, glow: t.glow, w: k === 'pine' ? 1 : 0, vel: { w: 0 } }; }

  /* shapes and stops */
  let forms = {}, S = [];
  function buildForms() {
    const old = forms;
    forms = {
      mono: fMono(), strata: fStrata(rad(AZ_ABOUT)), shelf: fShelf(M, data.spans, mobile), pipe: fPipe(mobile), zero: fZero(),
      perfA: fPerf(M, data.perf, false), perfB: fPerf(M, data.perf, true), loop: fLoop(data.loop || 4),
      compress: fCompress(), helix: fHelix(), lock: fLock(), clock: fClock(), code: fCode(), sun: fSun(),
      lab: fLab(data.lab), archive: fArchive(M, data.arc), stack: fStack(data.stack, mobile, per), at: fAt(),
    };
    for (const k in forms) { forms[k].key = k; if (old[k]) { forms[k].sel = old[k].sel; forms[k].ang = old[k].ang; } }
    S = stopIds.map((st) => {
      const id = st.id || st, d = Object.assign({}, defOf(id)), was = S.find((x) => x.id === id) || {}, ax = was.ax || null;
      // Columns of liquid in two rows cannot stand under the columns of text. They are seen from the side then, with their names on them, as on a phone.
      if ((mobile || (d.form === 'stack' && forms.stack.rows > 1)) && d.m) Object.assign(d, d.m);
      const s = { id, form: forms[d.form], fitForm: forms[d.fitAs || d.form], theme: TS[d.theme], lay: mobile ? 'M' : d.lay || st.lay || 'R', az: rad(d.az), el: rad(d.el), fit: d.fit || 1, hide: d.hide || '', cols: !!d.cols, ax, box: was.box || null, focus: null, range: null };
      const k = data.spans.findIndex((x) => x.id === id);
      if (k >= 0) {
        // the window on the stream: the pond of the employer in the middle, the whole pond in it, and no more of the empty ends than a place needs to stand in
        const sp = data.spans[k], R = forms.shelf, pad = mobile ? 19 : 33, c = R.P[k].m, top = R.last + 9;
        let lo = Math.min(sp.a - 5, c - pad), hi = Math.max(Math.min(sp.b, M - 1) + 5, c + pad);
        if (hi > top) { lo -= hi - top; hi = top; }
        if (lo < -10) { hi = Math.min(top, hi - lo - 10); lo = -10; }
        s.focus = { a: sp.a, b: sp.b, k };
        s.range = [lo, hi];
        s.az += ((c / M) - 0.5) * -0.2;
      }
      return s;
    });
  }
  buildForms();

  /* labels that stand in the scene */
  const slots = new Map(), FONT = { main: '"Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", sans-serif', num: 'Unbounded, "Pretendard Variable", sans-serif' };
  // A label that floats in the scene is a small dark plate with light text, so it reads over the liquid and over any backdrop. A decal is text only and takes the colour of the theme.
  function drawText(lines, plate) {
    const cv = document.createElement('canvas'), g = cv.getContext('2d'), ms = [], px = plate ? 26 : 8, py = plate ? 14 : 5;
    let w = 0, h = 0;
    for (const ln of lines) { g.font = ln.font; const lw = Math.ceil(g.measureText(ln.text).width), lh = Math.ceil(ln.px * 1.24); ms.push([lw, lh]); w = Math.max(w, lw); h += lh; }
    cv.width = Math.max(8, w + px * 2); cv.height = Math.max(8, h + py * 2);
    if (plate) { g.fillStyle = 'rgba(7,33,28,.92)'; g.beginPath(); if (g.roundRect) g.roundRect(0, 0, cv.width, cv.height, 20); else g.rect(0, 0, cv.width, cv.height); g.fill(); }
    g.fillStyle = plate ? '#f6efe0' : '#fff'; g.textBaseline = 'top';
    let y = py;
    lines.forEach((ln, i) => { g.font = ln.font; g.globalAlpha = ln.alpha == null ? 1 : ln.alpha; g.fillText(ln.text, (cv.width - ms[i][0]) / 2, y + ln.px * 0.13); y += ms[i][1]; });
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, aniso);
    return { tex, w: cv.width, h: cv.height };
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
    }
    // the text on the ground is drawn first, the plates over it
    list.sort((a, b) => (a[1].kind === 'decal' ? 0 : 1) - (b[1].kind === 'decal' ? 0 : 1));
    for (const [id, s] of list) slots.set(id, s);
    for (let i = 0; i < S.length; i++) poses[i] = pose(S[i]);
    force = true;
  }

  /* camera */
  let VW = 2, VH = 2, aspect = 1, force = true;
  const poses = [], WK = newSet(), PW = newSet(), NX = newSet(), ENV0 = { twist: 0, burst: 0, since: 0, az: 0, rest: true };
  // the shape of a stop at a moment: its drops, what moves in it, what is picked out
  function shapeOf(F, s, W, t, e, dt) {
    Wc = W; W.n = 0;
    F.make(t, e, s, F);
    F.used = W.n;
    if (F.spin && !e.rest) { F.ang += F.spin * dt; turnAll(W, F.ang); }
    if (F.sway && !e.rest) turnAll(W, Math.sin(t * 0.5) * F.sway);
    // a drop the shape has no use for is nothing, inside another one
    for (let i = W.n; i < FINGER; i++) { const j = W.n ? (i * 7) % W.n : 0, i3 = i * 3, j3 = j * 3; W.P[i3] = W.P[j3]; W.P[i3 + 1] = W.P[j3 + 1]; W.P[i3 + 2] = W.P[j3 + 2]; W.H[i3] = W.H[i3 + 1] = W.H[i3 + 2] = 0; W.R[i] = 0; W.T[i] = 0; W.A[i] = W.A[j]; W.KX[i] = 1; W.G[i] = -1; W.FAST[i] = 0; W.Q[i * 4] = 0; W.Q[i * 4 + 1] = 0; W.Q[i * 4 + 2] = 0; W.Q[i * 4 + 3] = 1; }
  }
  // Solves the camera for a stop: the shape is projected on the camera plane, and the distance and the target are chosen so that its outline fills the frame of the layout.
  function pose(s) {
    const L0 = LAYOUT[s.lay], Lf = s.box ? { cx: s.box.cx, cy: s.box.cy, w: s.box.w || L0.w, h: s.box.h } : L0, ce = Math.cos(s.el), se = Math.sin(s.el), sa = Math.sin(s.az), ca = Math.cos(s.az), F = s.fitForm;
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9, w0 = 1e9, w1 = -1e9;
    const eat = (x, y, z, pad) => {
      const u = x * ca - z * sa, v = -x * se * sa + y * ce - z * se * ca, w = x * ce * sa + y * se + z * ce * ca;
      if (u - pad < u0) u0 = u - pad; if (u + pad > u1) u1 = u + pad; if (v - pad < v0) v0 = v - pad; if (v + pad > v1) v1 = v + pad; if (w - pad < w0) w0 = w - pad; if (w + pad > w1) w1 = w + pad;
    };
    ENV0.az = s.az;
    shapeOf(F, s, PW, 0, ENV0, 0);
    if (F.extent) F.extent(s, eat);
    else for (let i = 0; i < PW.n; i++) {
      const r = PW.R[i];
      if (r <= 0.02) continue;
      const i3 = i * 3, i4 = i * 4, x = PW.Q[i4], y = PW.Q[i4 + 1], z = PW.Q[i4 + 2], w = PW.Q[i4 + 3], t = PW.T[i], hx = PW.H[i3], hy = t > 1.5 ? 0 : PW.H[i3 + 1], hz = t > 0.5 ? PW.H[i3] : PW.H[i3 + 2], yc = PW.P[i3 + 1];
      if (yc < 0 && t < 0.5) {
        // a drop that lies in the ground: only its top is seen, and it is as wide as where it meets the ground
        if (yc + r <= 0) continue;
        const re = Math.sqrt(r * r - yc * yc), ax0 = 2 * (x * y - w * z) * hy, az0 = 2 * (y * z + w * x) * hy;
        eat(PW.P[i3] - ax0, 0, PW.P[i3 + 2] - az0, re); eat(PW.P[i3] + ax0, 0, PW.P[i3 + 2] + az0, re); eat(PW.P[i3], yc + r, PW.P[i3 + 2], 0);
        continue;
      }
      const ax = [(1 - 2 * (y * y + z * z)) * hx, 2 * (x * y + w * z) * hx, 2 * (x * z - w * y) * hx], ay = [2 * (x * y - w * z) * hy, (1 - 2 * (x * x + z * z)) * hy, 2 * (y * z + w * x) * hy], az = [2 * (x * z + w * y) * hz, 2 * (y * z - w * x) * hz, (1 - 2 * (x * x + y * y)) * hz];
      for (let c = 0; c < 8; c++) { const a = c & 1 ? 1 : -1, b = c & 2 ? 1 : -1, d = c & 4 ? 1 : -1; eat(PW.P[i3] + a * ax[0] + b * ay[0] + d * az[0], PW.P[i3 + 1] + a * ax[1] + b * ay[1] + d * az[1], PW.P[i3 + 2] + a * ax[2] + b * ay[2] + d * az[2], r + 0.3); }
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
    // The columns of text above this shape are measured by the page. The first and the last column of liquid are put under the first and the last column of text.
    if (s.ax && s.cols && F.X && !mobile && Math.abs(s.az) < 1e-4) {
      const X = F.X, px = (s.ax[1] - s.ax[0]) / (X[X.length - 1] - X[0]);
      const dc = px > 0.5 ? VH / (2 * px * tanF) : 0;
      // text that starts at the left of its column has the liquid start there too
      if (dc >= (hh / (tanF * Lf.h)) * 0.94) { d = dc; tx = X[0] - (s.ax[2] ? F.colHalf || 0 : 0) - (s.ax[0] - Lf.cx * VW) / px; tz = 0; ty = vc / ce; }
    }
    return { tx, ty, tz, az: s.az, el: s.el, d, cx: Lf.cx, cy: Lf.cy, r: Math.hypot(hw, hh, hd) };
  }
  function resize() {
    const w = Math.max(2, canvas.clientWidth), h = Math.max(2, canvas.clientHeight), dpr = Math.min(window.devicePixelRatio || 1, tier === 'low' ? 1.5 : 2);
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    const dens = (tier === 'high' ? 1.5 : tier === 'mid' ? 1.25 : 0.9) * liqScale, budget = (tier === 'high' ? 2.6e6 : tier === 'mid' ? 1.5e6 : 0.8e6) * liqScale * liqScale;
    let sc = Math.min(1, dens / dpr);
    if (cw * ch * sc * sc > budget) sc = Math.sqrt(budget / (cw * ch));
    const rw = Math.max(2, Math.round(cw * sc)), rh = Math.max(2, Math.round(ch * sc));
    if (rw !== RW || rh !== RH) { RW = rw; RH = rh; gl.bindTexture(gl.TEXTURE_2D, rtTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, rw, rh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); }
    CW = cw; CH = ch; VW = w; VH = h; aspect = w / h;
    poses.length = 0;
    for (const s of S) poses.push(pose(s));
    force = true;
  }
  resize();

  /* state */
  const f3 = () => new Float32Array(K * 3), f1 = () => new Float32Array(K), f4 = () => new Float32Array(K * 4);
  const SP = f3(), SV = f3(), SH = f3(), SHV = f3(), SR = f1(), SRV = f1(), ST = f1(), SA = f1(), SK = f1(), SQ = f4(), RP = f3(), RQ = f4(), BR = f1(), om = f1(), mode = new Uint8Array(K), STG = new Int16Array(K);
  const UP = f4(), UQ = f4(), UH = f4(), UX = f4();
  for (let i = 0; i < K; i++) { om[i] = 6.2 + ((i * 37) % 11) * 0.11; SQ[i * 4 + 3] = 1; RQ[i * 4 + 3] = 1; SK[i] = 1; }
  let cur = 0, frac = 0, retAt = -9, time = 0, last = performance.now(), running = true, raf = 0, frames = 0, emaMs = 16, slow = 0, lastHoverKey = '', lastHoverGrp = -1, started = false, moving = 1, goo = 0, kNow = 2, wobNow = 0.4, trMin = 1e9, trT = 0, trI = -1, fI = -1;
  const mot = { x: 0, y: 0, z: 0, s: 0, r: 0, at: -9 }, shk = { x: 0, y: 0, z: 0, s: 0, r: 0, px: 0, py: 0, pz: 0, ps: 0, pr: 0, hit: -9 };
  const ptr = { x: 0, y: 0, on: false, pick: false }, par = { x: 0, y: 0 }, parV = { x: 0, y: 0 }, tilt = { x: 0, y: 0, on: false, sx: 0, sy: 0 }, tiltV = { sx: 0, sy: 0 }, env = { twist: 0, burst: 0, since: 0, az: 0, rest: false }, burst = { p: 0, v: 0 };
  const cam = { tx: 0, ty: 0, tz: 0, ld: 5, az: 0, el: 0.2, cx: 0.5, cy: 0.5, r: 60 }, camV = { tx: 0, ty: 0, tz: 0, ld: 0, az: 0, el: 0, cx: 0, cy: 0, r: 0 };
  const fine = matchMedia('(pointer:fine)').matches, VP = new Float32Array(16), api = { bg: '#0d3b32', theme: 'pine' };
  // critically damped: reaches the goal without passing it, at any frame time
  const dampA = (X, V, j, goal, o, dt) => { const x = o * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), ch = X[j] - goal, tmp = (V[j] + o * ch) * dt; V[j] = (V[j] - o * tmp) * e; X[j] = goal + (ch + tmp) * e; };
  const sizeOf = (R, Hh, i) => R[i] + 0.5 * Math.hypot(Hh[i * 3], Hh[i * 3 + 1], Hh[i * 3 + 2]);
  const snap = (i) => { const i3 = i * 3, i4 = i * 4; for (let j = 0; j < 3; j++) { SP[i3 + j] = WK.P[i3 + j]; SV[i3 + j] = 0; SH[i3 + j] = 0; SHV[i3 + j] = 0; } for (let j = 0; j < 4; j++) SQ[i4 + j] = WK.Q[i4 + j]; SR[i] = 0; SRV[i] = 0; ST[i] = WK.T[i]; SA[i] = WK.A[i]; SK[i] = WK.KX[i]; mode[i] = 0; STG[i] = WK.TG[i]; };

  /* Sends the liquid to a stop. A large drop flows there. A small one that would have far to go is taken back into the body where it is and let out again where it is wanted: nothing small flies across the picture. */
  function go(k) {
    k = clamp(Math.round(k), 0, S.length - 1);
    if (k === cur && started) return;
    const same = started && S[k].form === S[cur].form;
    cur = k; retAt = time; started = true; goo = Math.max(goo, same ? 0.25 : 1);
    env.since = 0; env.rest = false; env.az = poses[k].az;
    shapeOf(S[k].form, S[k], NX, time, env, 0);
    for (let i = 0; i < FINGER; i++) {
      const i3 = i * 3, size = sizeOf(SR, SH, i), next = sizeOf(NX.R, NX.H, i), dist = Math.hypot(NX.P[i3] - SP[i3], NX.P[i3 + 1] - SP[i3 + 1], NX.P[i3 + 2] - SP[i3 + 2]);
      mode[i] = size < 0.08 ? 3 : next < 0.05 ? 1 : NX.TG[i] !== STG[i] || (!same && dist > Math.max(8, size * 2.6) && size < 6) ? 1 : 0;
    }
  }
  // the first liquid comes down from above the picture
  function begin(k) {
    cur = clamp(Math.round(k), 0, S.length - 1);
    env.since = 0; env.rest = false; env.az = poses[cur].az;
    shapeOf(S[cur].form, S[cur], WK, time, env, 0);
    const p = poses[cur];
    Object.assign(cam, { tx: p.tx, ty: p.ty, tz: p.tz, ld: Math.log(p.d * 1.14), az: p.az - 0.26, el: p.el + 0.07, cx: p.cx, cy: p.cy, r: p.r });
    for (const k2 in camV) camV[k2] = 0;
    for (let i = 0; i < FINGER; i++) { snap(i); SP[i * 3 + 1] += 26 + (i % 5) * 3; SR[i] = WK.R[i] * 0.4; }
    for (const n of TN) { TS[n].w = n === S[cur].theme.name ? 1 : 0; TS[n].vel.w = 0; }
    retAt = time; started = true; force = true; goo = 1;
  }

  /* the same field on the processor, for the pointer: which drop is under it, and where */
  function sdCpu(i, x, y, z) {
    const i3 = i * 3, i4 = i * 4, vx = x - RP[i3], vy = y - RP[i3 + 1], vz = z - RP[i3 + 2], qx = -RQ[i4], qy = -RQ[i4 + 1], qz = -RQ[i4 + 2], qw = RQ[i4 + 3];
    const cx = qy * vz - qz * vy + qw * vx, cy = qz * vx - qx * vz + qw * vy, cz = qx * vy - qy * vx + qw * vz;
    const lx = vx + 2 * (qy * cz - qz * cy), ly = vy + 2 * (qz * cx - qx * cz), lz = vz + 2 * (qx * cy - qy * cx), hx = SH[i3], hy = SH[i3 + 1], hz = SH[i3 + 2], t = ST[i];
    const c0 = Math.hypot(lx, lz) - hx, c1 = Math.abs(ly) - hy, disc = Math.hypot(Math.max(c0, 0), Math.max(c1, 0)) + Math.min(Math.max(c0, c1), 0);
    let d;
    if (t < 1) { const a = Math.abs(lx) - hx, b = Math.abs(ly) - hy, c = Math.abs(lz) - hz; d = Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0); if (t > 0) d += (disc - d) * t; } else { d = disc; if (t > 1) d += (Math.hypot(c0, ly) - d) * (t - 1); }
    return d - SR[i];
  }
  function field(x, y, z) {
    let d = 1e3, best = 1e9;
    fI = -1;
    for (let i = 0; i < FINGER; i++) {
      if (BR[i] <= 0) continue;
      const di = sdCpu(i, x, y, z), k = kNow * SK[i], h = clamp(0.5 + (0.5 * (d - di)) / k, 0, 1);
      if (di < best) { best = di; fI = i; }
      d = d + (di - d) * h - k * h * (1 - h);
    }
    return Math.max(d, -y);
  }
  function trace(ox, oy, oz, dx, dy, dz, t0, t1) {
    let t = t0;
    trMin = 1e9; trT = t0; trI = -1;
    for (let s = 0; s < 44; s++) {
      const d = field(ox + dx * t, oy + dy * t, oz + dz * t);
      if (d < trMin) { trMin = d; trT = t; trI = fI; }
      if (d < 0.07) return t;
      t += d * 0.9;
      if (t > t1) break;
    }
    return -1;
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!running && !force) { last = now; return; }
    force = false;
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now; time += dt; frames++;
    emaMs += (dt * 1000 - emaMs) * 0.05;
    const St = S[cur], F = St.form, dampO = (O, V, k, goal, o) => { const x = o * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), ch = O[k] - goal, tmp = (V[k] + o * ch) * dt; V[k] = (V[k] - o * tmp) * e; O[k] = goal + (ch + tmp) * e; };

    /* what the hand and the device say */
    dampO(par, parV, 'x', ptr.on ? ptr.x : 0, 9); dampO(par, parV, 'y', ptr.on ? ptr.y : 0, 9);
    dampO(tilt, tiltV, 'sx', tilt.on ? tilt.x : 0, 11); dampO(tilt, tiltV, 'sy', tilt.on ? tilt.y : 0, 11);
    burst.v += (-burst.p * 60 - burst.v * 9) * dt; burst.p += burst.v * dt;
    goo *= Math.exp(-dt * 2.8);
    env.twist = par.x + tilt.sx * 1.4; env.burst = burst.p; env.since = time - retAt; env.rest = false;

    /* camera: eases to the pose of the stop, leans a little to the next one as the page moves */
    const pa = poses[cur], nb = poses[clamp(cur + (frac > 0 ? 1 : -1), 0, S.length - 1)], lean = smooth(0.12, 0.5, Math.abs(frac)) * 0.16, mixP = (a, b) => a + (b - a) * lean, oc = 5;
    dampO(cam, camV, 'tx', mixP(pa.tx, nb.tx), oc); dampO(cam, camV, 'ty', mixP(pa.ty, nb.ty), oc); dampO(cam, camV, 'tz', mixP(pa.tz, nb.tz), oc);
    dampO(cam, camV, 'ld', Math.log(pa.d), oc); dampO(cam, camV, 'az', mixP(pa.az, nb.az), oc); dampO(cam, camV, 'el', mixP(pa.el, nb.el), oc);
    dampO(cam, camV, 'cx', pa.cx, oc); dampO(cam, camV, 'cy', pa.cy, oc); dampO(cam, camV, 'r', pa.r, oc);
    const dist = Math.exp(cam.ld), az = cam.az + par.x * 0.1 + tilt.sx * 0.24 + Math.sin(time * 0.17) * 0.02, el = clamp(cam.el - par.y * 0.05 - tilt.sy * 0.1, 0.03, 1.4), ce = Math.cos(el), se = Math.sin(el), sa = Math.sin(az), ca = Math.cos(az), rr = cam.r;
    const ex = cam.tx + dist * ce * sa, ey = cam.ty + dist * se, ez = cam.tz + dist * ce * ca, fx = -ce * sa, fy = -se, fz = -ce * ca, ux = -sa * se, uy = ce, uz = -ca * se, offX = 2 * (cam.cx - 0.5), offY = -2 * (cam.cy - 0.5);
    env.az = az;
    const rx = ca, rz = -sa, bx = sa, bz = ca;
    // the lamp stands to the left of the camera and above it; the hand and the device move it
    const la = az - 0.95 + par.x * 0.3 + tilt.sx * 0.5, lh = 1.25 - par.y * 0.22 - tilt.sy * 0.3, ll = Math.hypot(1, lh), Lx = Math.sin(la) / ll, Ly = lh / ll, Lz = Math.cos(la) / ll;

    /* theme: the backdrop turns in its own time, however fast the page moves */
    let ws = 0;
    for (const n of TN) { dampO(TS[n], TS[n].vel, 'w', n === St.theme.name ? 1 : 0, 5.4); ws += Math.max(0, TS[n].w); }
    const bg = [0, 0, 0], base = [0, 0, 0], accC = [0, 0, 0], soft = [0, 0, 0], deco = [0, 0, 0];
    let shadeK = 0, glowK = 0;
    for (const n of TN) { const t = TS[n], k = Math.max(0, t.w) / (ws || 1); for (let j = 0; j < 3; j++) { bg[j] += t.bg[j] * k; base[j] += t.base[j] * k; accC[j] += t.acc[j] * k; soft[j] += t.soft[j] * k; deco[j] += t.deco[j] * k; } shadeK += t.shade * k; glowK += t.glow * k; }
    const hex = '#' + bg.map((c) => Math.round(Math.pow(c, 1 / 2.2) * 255).toString(16).padStart(2, '0')).join(''), name = TS[St.theme.name].w > 0.34 ? St.theme.name : api.theme;
    if (hex !== api.bg || name !== api.theme) { api.bg = hex; api.theme = name; if (onTheme) onTheme(hex, name); }

    /* The device is thrown or turned: the liquid stays behind, the more the higher it stands. A quick hand on the pointer stirs it the same way. */
    if (time - mot.at > 0.25) mot.x = mot.y = mot.z = mot.s = mot.r = 0;
    const kS = 1 - Math.exp(-dt * 30), thrown = Math.hypot(mot.x, mot.y, mot.z);
    shk.x += (-mot.x + parV.x * 0.35 - shk.x) * kS; shk.y += (-mot.y - parV.y * 0.25 - shk.y) * kS; shk.z += (-mot.z - shk.z) * kS; shk.s += (-mot.s - shk.s) * kS; shk.r += (-mot.r - shk.r) * kS;
    const jx = clamp((shk.x - shk.px) * 12, -50, 50), jy = clamp((shk.y - shk.py) * 7, -30, 30), jz = clamp((shk.z - shk.pz) * 12, -50, 50), js = clamp((shk.s - shk.ps) * 0.014, -1.6, 1.6), jr = clamp((shk.r - shk.pr) * 0.014, -1.6, 1.6);
    shk.px = shk.x; shk.py = shk.y; shk.pz = shk.z; shk.ps = shk.s; shk.pr = shk.r;
    const kxw = rx * jx + bx * jz, kzw = rz * jx + bz * jz;
    if (thrown > 5) goo = Math.max(goo, Math.min(1, thrown / 16));
    if (thrown > 15 && time - shk.hit > 0.7) { shk.hit = time; burst.v += 4; }

    /* the liquid */
    shapeOf(F, St, WK, time, env, dt);
    const arrived = time - retAt > 0.62, kc = 1 - Math.exp(-dt * 7), kq = 1 - Math.exp(-dt * 9), kqf = 1 - Math.exp(-dt * 26), jit = F.jit;
    kNow += (F.k * (1 + goo * 1.5) - kNow) * (1 - Math.exp(-dt * 6)); wobNow += (F.wob * (1 + goo * 1.3) - wobNow) * (1 - Math.exp(-dt * 6));
    let far = 0;
    for (let i = 0; i < FINGER; i++) {
      const i3 = i * 3, i4 = i * 4, fastI = WK.FAST[i] === 1;
      if (mode[i]) {
        // taken back in, or nothing yet: it starts again where the shape wants it
        if (mode[i] === 3 || sizeOf(SR, SH, i) < 0.07) snap(i);
        else { SV[i3] = SV[i3 + 1] = SV[i3 + 2] = 0; dampA(SH, SHV, i3, 0, 17, dt); dampA(SH, SHV, i3 + 1, 0, 17, dt); dampA(SH, SHV, i3 + 2, 0, 17, dt); dampA(SR, SRV, i, 0, 17, dt); if (SR[i] < 0) SR[i] = 0; }
      }
      if (!mode[i]) {
        let gx = WK.P[i3], gy = WK.P[i3 + 1], gz = WK.P[i3 + 2];
        if (i < WK.n && !fastI) { gx += Math.sin(time * 0.83 + i * 1.7) * jit; gy += Math.sin(time * 1.07 + i * 2.3) * jit; gz += Math.cos(time * 0.71 + i * 0.9) * jit; }
        // a spring a little short of critical: the liquid passes its place by a hair and comes back
        const o = om[i], o2 = o * o, zo = 2 * 0.76 * o;
        if (fastI && arrived) { dampA(SP, SV, i3, gx, 20, dt); dampA(SP, SV, i3 + 1, gy, 20, dt); dampA(SP, SV, i3 + 2, gz, 20, dt); }
        else {
          const wgt = SP[i3 + 1] < 0 ? 0.12 : 0.35 + Math.min(1, SP[i3 + 1] / 30) * 0.65;
          // a turn about the upright axis carries it round that axis; a turn about the line of sight carries it round in the plane of the screen
          const du = (SP[i3] - cam.tx) * rx + (SP[i3 + 2] - cam.tz) * rz, dv = SP[i3 + 1] - cam.ty;
          SV[i3] += (kxw - (SP[i3 + 2] - cam.tz) * js - rx * dv * jr) * wgt; SV[i3 + 1] += (jy + du * jr) * wgt; SV[i3 + 2] += (kzw + (SP[i3] - cam.tx) * js - rz * dv * jr) * wgt;
          SV[i3] += (-(SP[i3] - gx) * o2 - SV[i3] * zo) * dt; SP[i3] += SV[i3] * dt;
          SV[i3 + 1] += (-(SP[i3 + 1] - gy) * o2 - SV[i3 + 1] * zo) * dt; SP[i3 + 1] += SV[i3 + 1] * dt;
          SV[i3 + 2] += (-(SP[i3 + 2] - gz) * o2 - SV[i3 + 2] * zo) * dt; SP[i3 + 2] += SV[i3 + 2] * dt;
        }
        const os = o * 1.15, core = Math.hypot(SH[i3], SH[i3 + 1], SH[i3 + 2]);
        dampA(SH, SHV, i3, WK.H[i3], os, dt); dampA(SH, SHV, i3 + 1, WK.H[i3 + 1], os, dt); dampA(SH, SHV, i3 + 2, WK.H[i3 + 2], os, dt); dampA(SR, SRV, i, WK.R[i], os, dt);
        if (SR[i] < 0) SR[i] = 0;
        ST[i] += (WK.T[i] - ST[i]) * kc; if (Math.abs(WK.T[i] - ST[i]) < 0.01) ST[i] = WK.T[i];
        SA[i] += (WK.A[i] - SA[i]) * kc; SK[i] += (WK.KX[i] - SK[i]) * kc;
        // a ball has no direction: it takes the turn of what it becomes at once
        const kk = core < 0.12 ? 1 : fastI ? kqf : kq, sg = SQ[i4] * WK.Q[i4] + SQ[i4 + 1] * WK.Q[i4 + 1] + SQ[i4 + 2] * WK.Q[i4 + 2] + SQ[i4 + 3] * WK.Q[i4 + 3] < 0 ? -1 : 1;
        let qa = SQ[i4] + (WK.Q[i4] * sg - SQ[i4]) * kk, qb = SQ[i4 + 1] + (WK.Q[i4 + 1] * sg - SQ[i4 + 1]) * kk, qc = SQ[i4 + 2] + (WK.Q[i4 + 2] * sg - SQ[i4 + 2]) * kk, qd = SQ[i4 + 3] + (WK.Q[i4 + 3] * sg - SQ[i4 + 3]) * kk;
        const ql = 1 / (Math.hypot(qa, qb, qc, qd) || 1);
        SQ[i4] = qa * ql; SQ[i4 + 1] = qb * ql; SQ[i4 + 2] = qc * ql; SQ[i4 + 3] = qd * ql;
        if (i < WK.n) { const rem = Math.hypot(WK.P[i3] - SP[i3], WK.P[i3 + 1] - SP[i3 + 1], WK.P[i3 + 2] - SP[i3 + 2]); if (rem > far) far = rem; }
      } else far = Math.max(far, 1);
    }
    moving = far;

    /* the whole body leans with the device, more the higher a drop is */
    const leanX = tilt.sx * 0.15 + par.x * 0.02, leanY = tilt.sy * 0.085, lx = rx * leanX + bx * leanY, lz = rz * leanX + bz * leanY, qL = qTo(lx, 1, lz);
    let b0x = 1e9, b0y = 1e9, b0z = 1e9, b1x = -1e9, b1y = -1e9, b1z = -1e9;
    const pack = (i, plain) => {
      const i3 = i * 3, i4 = i * 4, hgt = plain ? 0 : Math.max(0, SP[i3 + 1]), x = SP[i3] + lx * hgt, y = SP[i3 + 1], z = SP[i3 + 2] + lz * hgt, a = SQ[i4], b = SQ[i4 + 1], c = SQ[i4 + 2], d = SQ[i4 + 3];
      RP[i3] = x; RP[i3 + 1] = y; RP[i3 + 2] = z;
      RQ[i4] = qL[3] * a + qL[0] * d + qL[1] * c - qL[2] * b; RQ[i4 + 1] = qL[3] * b - qL[0] * c + qL[1] * d + qL[2] * a; RQ[i4 + 2] = qL[3] * c + qL[0] * b - qL[1] * a + qL[2] * d; RQ[i4 + 3] = qL[3] * d - qL[0] * a - qL[1] * b - qL[2] * c;
      const hx = SH[i3], hy = SH[i3 + 1], hz = SH[i3 + 2], t = ST[i], r = SR[i], br = r > 0.03 ? (t < 1 ? Math.hypot(hx, hy, hz) : Math.hypot(hx, hy)) + r : 0;
      BR[i] = br;
      UP[i4] = x; UP[i4 + 1] = y; UP[i4 + 2] = z; UP[i4 + 3] = r;
      UQ[i4] = RQ[i4]; UQ[i4 + 1] = RQ[i4 + 1]; UQ[i4 + 2] = RQ[i4 + 2]; UQ[i4 + 3] = RQ[i4 + 3];
      UH[i4] = hx; UH[i4 + 1] = hy; UH[i4 + 2] = hz; UH[i4 + 3] = t;
      UX[i4] = Math.max(0.08, SK[i]); UX[i4 + 1] = SA[i]; UX[i4 + 2] = br; UX[i4 + 3] = 0;
      if (br > 0) { if (x - br < b0x) b0x = x - br; if (y - br < b0y) b0y = y - br; if (z - br < b0z) b0z = z - br; if (x + br > b1x) b1x = x + br; if (y + br > b1y) b1y = y + br; if (z + br > b1z) b1z = z + br; }
    };
    for (let i = 0; i < FINGER; i++) pack(i);

    /* the pointer: the drop under it, and a little of the liquid that comes out to meet it */
    let hg = -1, fr = 0, fgx = SP[FINGER * 3], fgy = SP[FINGER * 3 + 1], fgz = SP[FINGER * 3 + 2];
    if (ptr.on && (ptr.pick || fine) && b1x > b0x) {
      const nx = (ptr.x - offX) * tanF * aspect, ny = (-ptr.y - offY) * tanF;
      let dx = fx + rx * nx + ux * ny, dy = fy + uy * ny, dz = fz + rz * nx + uz * ny;
      const dl = 1 / Math.hypot(dx, dy, dz);
      dx *= dl; dy *= dl; dz *= dl;
      const th = trace(ex, ey, ez, dx, dy, dz, Math.max(0, dist - rr * 2.2), dist + rr * 2.2), size = clamp(rr * 0.045, 1.2, 3.2), reach = rr * 0.16, near = trI, gap = trMin, tm = trT;
      if (th > 0) {
        if (ptr.pick && arrived && F.pick && near >= 0) { const g = WK.G[near]; if (g >= 0) hg = F.grpAt ? F.grpAt(near, ex + dx * th, ey + dy * th, ez + dz * th, g) : g; }
        if (ptr.pick && fine) { fr = size; fgx = ex + dx * (th - size * 0.35); fgy = ey + dy * (th - size * 0.35); fgz = ez + dz * (th - size * 0.35); }
      } else if (ptr.pick && fine && gap < reach) {
        // The pointer goes by: the liquid comes out to it, and stays one body. The swell stands on the surface, on the side of the pointer.
        const px0 = ex + dx * tm, py0 = ey + dy * tm, pz0 = ez + dz * tm, e = 0.3, d0 = field(px0, py0, pz0);
        let nx2 = field(px0 + e, py0, pz0) - d0, ny2 = field(px0, py0 + e, pz0) - d0, nz2 = field(px0, py0, pz0 + e) - d0;
        const nl = Math.hypot(nx2, ny2, nz2) || 1, q = 1 - gap / reach;
        nx2 /= nl; ny2 /= nl; nz2 /= nl;
        fr = size * q * Math.sqrt(q);
        const out = Math.min(gap, fr * 0.7) - gap;
        fgx = px0 + nx2 * out; fgy = py0 + ny2 * out; fgz = pz0 + nz2 * out;
      }
      if (near >= 0) SA[FINGER] += (SA[near] - SA[FINGER]) * kc;
    }
    {
      const i3 = FINGER * 3;
      if (SR[FINGER] < 0.05 && fr > 0) { SP[i3] = fgx; SP[i3 + 1] = fgy; SP[i3 + 2] = fgz; }
      else if (fr > 0) { const kf = 1 - Math.exp(-dt * 16); SP[i3] += (fgx - SP[i3]) * kf; SP[i3 + 1] += (fgy - SP[i3 + 1]) * kf; SP[i3 + 2] += (fgz - SP[i3 + 2]) * kf; }
      dampA(SR, SRV, FINGER, fr, 11, dt);
      if (SR[FINGER] < 0) SR[FINGER] = 0;
      SK[FINGER] = 1.7; ST[FINGER] = 0;
      pack(FINGER, true);
    }
    F.hover = hg;
    for (const fk in forms) if (forms[fk] !== F && forms[fk].hover !== -1) forms[fk].hover = -1;
    const hk = hg >= 0 ? F.key : '';
    if (onHover && (hk !== lastHoverKey || hg !== lastHoverGrp)) { lastHoverKey = hk; lastHoverGrp = hg; onHover(hk, hg); }

    /* draw: the liquid into its small picture, the picture on the screen, the labels over it at full sharpness */
    const pad = kNow * 1.8 + wobNow * 2 + 1, u = ray.u;
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, rtFb); gl.viewport(0, 0, RW, RH);
    gl.useProgram(ray.p); gl.bindVertexArray(tri.va);
    gl.uniform4fv(u.uP, UP); gl.uniform4fv(u.uQ, UQ); gl.uniform4fv(u.uH, UH); gl.uniform4fv(u.uX, UX);
    gl.uniform3f(u.uCam, ex, ey, ez); gl.uniform3f(u.uFwd, fx, fy, fz); gl.uniform3f(u.uRight, rx * tanF * aspect, 0, rz * tanF * aspect); gl.uniform3f(u.uUp, ux * tanF, uy * tanF, uz * tanF); gl.uniform2f(u.uOff, offX, offY);
    gl.uniform3f(u.uBMin, b0x - pad, 0, b0z - pad); gl.uniform3f(u.uBMax, b1x + pad, b1y + pad, b1z + pad);
    gl.uniform3f(u.uBase, base[0], base[1], base[2]); gl.uniform3f(u.uAcc, accC[0], accC[1], accC[2]); gl.uniform3f(u.uSoft, soft[0], soft[1], soft[2]); gl.uniform3f(u.uBg, bg[0], bg[1], bg[2]);
    gl.uniform3f(u.uEnvLo, bg[0] * 0.5 + 0.004, bg[1] * 0.5 + 0.004, bg[2] * 0.5 + 0.004); gl.uniform3f(u.uEnvHi, bg[0] * 0.2 + 0.8, bg[1] * 0.2 + 0.8, bg[2] * 0.2 + 0.8);
    gl.uniform3f(u.uL, Lx, Ly, Lz);
    gl.uniform4f(u.uMat, MAT[0], MAT[1], MAT[2], shadowsOn ? shadeK : 0);
    gl.uniform4f(u.uGo, kNow, wobNow, time, (2 * tanF) / RH);
    gl.uniform1f(u.uGlow, glowK); gl.uniform1i(u.uSteps, steps);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, CW, CH);
    gl.useProgram(copy.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, rtTex); gl.uniform1i(copy.u.uT, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    /* labels: they come when the liquid is in place, and go at once when the stop changes */
    const kl = 1 - Math.exp(-dt * 8), near = Math.max(1, dist - rr * 4), farZ = dist * 6 + 400, px = 1 / (tanF * aspect), py = 1 / tanF, dot3 = rx * ex + rz * ez, dotU = ux * ex + uy * ey + uz * ez, dotF = fx * ex + fy * ey + fz * ez, A = -(farZ + near) / (farZ - near), B = (-2 * farZ * near) / (farZ - near);
    // projection times view, written out: the middle of the view is moved to where the layout wants the shape
    {
      // view rows: right (rx,0,rz,-dot3), up (ux,uy,uz,-dotU), back (-fx,-fy,-fz,dotF)
      const V = [[rx, 0, rz, -dot3], [ux, uy, uz, -dotU], [-fx, -fy, -fz, dotF]];
      for (let c = 0; c < 4; c++) {
        VP[c * 4] = px * V[0][c] - offX * V[2][c];
        VP[c * 4 + 1] = py * V[1][c] - offY * V[2][c];
        VP[c * 4 + 2] = A * V[2][c] + (c === 3 ? B : 0);
        VP[c * 4 + 3] = -V[2][c];
      }
    }
    let any = false;
    for (const s of slots.values()) {
      let target = s.form === F && arrived ? 1 : 0;
      if (target && St.hide && s.id.startsWith(St.hide)) target = 0;
      if (target && F.labelOn && !F.labelOn(s.id, env)) target = 0;
      if (target && s.grp >= 0) {
        const sel = F.sel, fk = St.focus ? St.focus.k : -1;
        if (F.solo) target = s.grp === fk ? 1 : 0;
        else if (sel && sel.size) target = sel.has(s.grp) || s.grp === F.hover ? 1 : 0;
      }
      s.op += (target - s.op) * (s.op > target ? Math.min(1, kl * 2.4) : kl);
      if (s.op <= 0.015) continue;
      if (!any) { any = true; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(tag.p); gl.bindVertexArray(quad.va); gl.uniformMatrix4fv(tag.u.uVP, false, VP); gl.uniform1i(tag.u.uT, 0); }
      const an = s.an;
      gl.bindTexture(gl.TEXTURE_2D, s.tex);
      gl.uniform2f(tag.u.uOrg, s.ox, s.oy);
      if (s.kind === 'decal') { gl.uniform3f(tag.u.uC, an.p[0], an.p[1], an.p[2]); gl.uniform3f(tag.u.uAx, s.w, 0, 0); gl.uniform3f(tag.u.uAy, 0, 0, -s.h); gl.uniform4f(tag.u.uTint, deco[0], deco[1], deco[2], s.op); }
      else {
        let ly = an.p[1];
        if (s.grp >= 0 && an.rise && F.sel && F.sel.has(s.grp)) ly += an.rise;
        if (an.bob != null && F.bobOf) ly += F.bobOf(time, an.bob);
        const hl = Math.max(0, ly);
        gl.uniform3f(tag.u.uC, an.p[0] + lx * hl, ly, an.p[2] + lz * hl); gl.uniform3f(tag.u.uAx, rx * s.w, 0, rz * s.w); gl.uniform3f(tag.u.uAy, ux * s.h, uy * s.h, uz * s.h); gl.uniform4f(tag.u.uTint, 1, 1, 1, s.op);
      }
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.bindVertexArray(null);

    /* keep the frame rate: first a smaller picture, then no shadows, then shorter rays */
    // When frames come late for a while, sharpness goes first, but not under two thirds of a CSS pixel; then the shadows; then the care of each ray; and only then more sharpness.
    if (frames > 120 && emaMs > 21) {
      if (++slow > 90) {
        slow = 0;
        const dens = (tier === 'high' ? 1.5 : tier === 'mid' ? 1.25 : 0.9) * liqScale * 0.85;
        if (dens >= 0.65) { liqScale *= 0.85; resize(); } else if (shadowsOn) shadowsOn = false; else if (steps > 30) steps -= 6; else if (dens >= 0.45) { liqScale *= 0.85; resize(); }
      }
    } else slow = 0;
  }

  begin(0);
  raf = requestAnimationFrame(frame);
  const onVis = () => { running = !document.hidden && api.active; last = performance.now(); };
  document.addEventListener('visibilitychange', onVis);

  return Object.assign(api, {
    active: true, m: M, tier,
    go(k) { go(k); },
    drift(f) { frac = clamp(f, -0.5, 0.5); },
    jump(k) { begin(k); },
    pointer(x, y, onNow, pick) { ptr.x = x; ptr.y = y; ptr.on = !!onNow; ptr.pick = !!pick; },
    tilt(x, y, onNow) { tilt.x = clamp(x, -1, 1); tilt.y = clamp(y, -1, 1); tilt.on = !!onNow; },
    // what the device does: how it is thrown along the screen (m/s²: x to the right, y up, z out of the screen), and how fast it turns (degrees a second) about its upright axis and about the line of sight
    shake(x, y, z, spin, roll) { mot.x = clamp(x || 0, -30, 30); mot.y = clamp(y || 0, -30, 30); mot.z = clamp(z || 0, -30, 30); mot.s = clamp(spin || 0, -400, 400); mot.r = clamp(roll || 0, -400, 400); mot.at = time; },
    select(k, set) { if (forms[k]) forms[k].sel = set && set.size ? set : null; },
    hovered() { return lastHoverKey ? { key: lastHoverKey, grp: lastHoverGrp } : null; },
    burst() { burst.v += 5.5; goo = Math.max(goo, 0.5); },
    setLabels,
    // the page tells where the first and the last column of text stand, in CSS pixels; left: the text starts at the left of its column
    align(id, x0, x1, left) { const k = S.findIndex((s) => s.id === id); if (k < 0) return; S[k].ax = x1 > x0 ? [x0, x1, !!left] : null; poses[k] = pose(S[k]); },
    // the page tells which part of the screen the words of a stop leave to its shape, as fractions of the viewport
    frame(id, box) { const k = S.findIndex((s) => s.id === id); if (k < 0) return; S[k].box = box || null; poses[k] = pose(S[k]); },
    relayout(m, perRow = 0) { if (m === mobile && perRow === per) return false; mobile = m; per = perRow; buildForms(); resize(); return true; },
    resize,
    setActive(v) { api.active = v; onVis(); },
    stats() { const f = {}; for (const k in forms) f[k] = forms[k].used; return { ms: emaMs, dpr: CW / VW, w: VW, h: VH, liquid: [RW, RH], steps, shadows: shadowsOn, stop: cur, moving, settled: time - retAt > 0.9 && moving < 0.5, drops: S[cur].form.used, k: kNow, forms: f }; },
    dispose() {
      cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', onVis);
      clearLabels();
      for (const p of [ray, copy, tag]) gl.deleteProgram(p.p);
      for (const v of [tri, quad]) { gl.deleteBuffer(v.b); gl.deleteVertexArray(v.va); }
      gl.deleteFramebuffer(rtFb); gl.deleteTexture(rtTex);
    },
  });
}
