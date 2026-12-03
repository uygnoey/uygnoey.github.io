/* The 3D world behind the page: one continuous space. The page scroll moves the camera through it. */

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 4);
const rng = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/* ---------------------------------------------------------------- shader chunks */
const G_COMMON = /* glsl */`
uniform float uTime; uniform vec3 uFogColor; uniform float uFogDensity; uniform vec3 uPL; uniform vec3 uPLCol;
float ss(float a, float b, float x){ float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
float fogAmt(float d, float k){ float f = uFogDensity * d * k; return 1.0 - exp(-f * f); }
float hash11(float n){ return fract(sin(n * 127.1) * 43758.5453123); }
float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 hash31(float n){ return fract(sin(vec3(n * 12.9898, n * 78.233, n * 37.719)) * 43758.5453); }
mat3 rotAxis(vec3 a, float t){ float c = cos(t), s = sin(t), o = 1.0 - c; a = normalize(a + 1e-4);
  return mat3(o*a.x*a.x + c, o*a.x*a.y + a.z*s, o*a.z*a.x - a.y*s, o*a.x*a.y - a.z*s, o*a.y*a.y + c, o*a.y*a.z + a.x*s, o*a.z*a.x + a.y*s, o*a.y*a.z - a.x*s, o*a.z*a.z + c); }
const vec3 LIME = vec3(0.78, 1.0, 0.24); const vec3 MINT = vec3(0.37, 0.95, 0.75);
`;
const G_NOISE = /* glsl */`
vec3 mod289(vec3 x){ return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x){ return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x){ return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r){ return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v){
  const vec2 C = vec2(1.0/6.0, 1.0/3.0); const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy)); vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz); vec3 l = 1.0 - g; vec3 i1 = min(g.xyz, l.zxy); vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx; vec3 x2 = x0 - i2 + C.yyy; vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857; vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z); vec4 x_ = floor(j * ns.z); vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy; vec4 y = y_ * ns.x + ns.yyyy; vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy); vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0; vec4 s1 = floor(b1) * 2.0 + 1.0; vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy; vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x); vec3 p1 = vec3(a0.zw, h.y); vec3 p2 = vec3(a1.xy, h.z); vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0); m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm2(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(17.1, 3.7); a *= 0.5; } return s; }
`;
/* a small studio environment computed in the shader: one key softbox, a lime rim, a mint fill, a horizon band */
const G_LIGHT = /* glsl */`
vec3 envColor(vec3 d, float rough){
  float w = mix(90.0, 2.5, rough);
  vec3 c = vec3(0.010, 0.012, 0.016) * (0.7 + 0.3 * d.y);
  c += vec3(0.10, 0.17, 0.11) * exp(-abs(d.y) * mix(16.0, 3.0, rough)) * 0.55;
  c += vec3(1.0, 0.98, 0.93) * pow(max(dot(d, normalize(vec3(0.38, 0.78, 0.5))), 0.0), w) * mix(2.4, 0.5, rough);
  c += LIME * pow(max(dot(d, normalize(vec3(-0.72, 0.22, -0.66))), 0.0), w * 0.5) * mix(1.9, 0.45, rough);
  c += MINT * pow(max(dot(d, normalize(vec3(0.82, -0.06, -0.3))), 0.0), w * 0.4) * mix(1.0, 0.3, rough);
  c *= mix(0.3, 1.0, ss(-0.7, 0.15, d.y));
  return c;
}
vec3 shade(vec3 P, vec3 N, vec3 albedo, float rough, float metal){
  vec3 V = normalize(cameraPosition - P);
  float NoV = clamp(dot(N, V), 0.0, 1.0);
  vec3 F0 = mix(vec3(0.04), albedo, metal);
  vec3 F = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - NoV, 5.0);
  vec3 c = envColor(reflect(-V, N), rough) * F + envColor(N, 1.0) * albedo * (1.0 - metal) * 1.3;
  vec3 L = uPL - P; float d2 = dot(L, L); L *= inversesqrt(d2 + 1e-4);
  float att = 1.0 / (1.0 + d2 * 0.05); float nl = max(dot(N, L), 0.0);
  vec3 H = normalize(L + V); float sp = pow(max(dot(N, H), 0.0), mix(120.0, 6.0, rough));
  c += uPLCol * att * nl * (albedo * (1.0 - metal) + F0 * sp * mix(6.0, 1.0, rough));
  return c;
}
`;
const VS_LIT = /* glsl */`
varying vec3 vW; varying vec3 vO; varying vec3 vNw;
void main(){
  vec4 p = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
  #endif
  vec4 w = modelMatrix * p; vW = w.xyz; vO = position;
  vNw = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FS_LIT = /* glsl */`
uniform vec3 uAlbedo; uniform float uRough; uniform float uMetal; uniform vec3 uEmis;
varying vec3 vW; varying vec3 vO; varying vec3 vNw;
void main(){
  #ifdef SMOOTH
    vec3 N = normalize(vNw); if (!gl_FrontFacing) N = -N;
  #else
    vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
  #endif
  vec3 c = shade(vW, N, uAlbedo, uRough, uMetal) + uEmis;
  c = mix(c, uFogColor, fogAmt(length(vW - cameraPosition), 1.0));
  gl_FragColor = vec4(c, 1.0);
}`;
const FS_NEON = /* glsl */`
uniform vec3 uColor; uniform float uGain;
varying vec3 vW;
void main(){
  vec3 c = uColor * uGain;
  c = mix(c, uFogColor, fogAmt(length(vW - cameraPosition), 0.55));
  gl_FragColor = vec4(c, 1.0);
}`;
const VS_FS = /* glsl */`varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/* ---------------------------------------------------------------- the path */
const LEN = [32, 96, 0, 320, 300, 140, 130, 70, 60];           // world length of each section along -z
const GATE_GAP = 24;
/* camera keys: [u, x, y, lookDx, lookDy, lensShiftX, fov]  (u = section index + progress inside the section) */
const KEYS = [
  [0.00, 0.0, 4.2, 0.0, 0.0, 0.44, 40],
  [0.30, 0.0, 4.2, 0.0, 0.0, 0.32, 42],
  [0.55, 0.0, 4.2, 0.0, 0.0, 0.00, 50],
  [1.00, 0.0, 7.5, 0.0, -1.6, 0.00, 52],
  [1.35, 0.0, 12.0, 0.0, -4.2, 0.00, 54],
  [1.80, 0.0, 10.5, 0.0, -3.4, -0.10, 52],
  [2.05, 0.0, 5.2, 0.0, -0.2, -0.32, 48],
  [2.20, 0.0, 4.2, 0.0, 0.7, -0.36, 46],
  [2.92, 0.0, 4.2, 0.0, 0.7, -0.36, 46],
  [3.06, 0.0, 6.6, 0.0, -1.6, 0.00, 50],
  [3.90, 0.0, 7.4, 0.0, -2.1, 0.00, 48],
  [4.05, 0.0, 5.8, 0.0, -0.6, 0.00, 48],
  [4.90, 0.0, 5.8, 0.0, -0.6, 0.00, 48],
  [5.10, 0.0, 6.4, 0.0, -0.4, 0.00, 46],
  [5.90, 0.0, 6.8, 0.0, 0.2, 0.00, 46],
  [6.10, 0.0, 5.2, 0.0, 0.0, 0.40, 52],
  [6.90, 0.0, 5.2, 0.0, 0.0, 0.40, 52],
  [7.10, 0.0, 6.2, 0.0, -1.0, 0.00, 48],
  [7.90, 0.0, 6.0, 0.0, -0.8, 0.00, 46],
  [8.10, 0.0, 5.4, 0.0, 0.2, 0.00, 42],
  [9.00, 0.0, 5.4, 0.0, 0.6, 0.00, 38]
];
function sampleKeys(u, out) {
  const K = KEYS, n = K.length;
  if (u <= K[0][0]) { for (let c = 1; c < 7; c++) out[c] = K[0][c]; return out; }
  if (u >= K[n - 1][0]) { for (let c = 1; c < 7; c++) out[c] = K[n - 1][c]; return out; }
  let i = 0; while (i < n - 2 && u > K[i + 1][0]) i++;
  const a = K[i], b = K[i + 1], p = K[Math.max(0, i - 1)], q = K[Math.min(n - 1, i + 2)];
  const h = b[0] - a[0], t = (u - a[0]) / h, t2 = t * t, t3 = t2 * t;
  for (let c = 1; c < 7; c++) {
    // cubic Hermite with finite-difference tangents (non-uniform Catmull-Rom); flat where a neighbour repeats the value
    const m0 = i === 0 ? 0 : ((b[c] - a[c]) / h + (a[c] - p[c]) / (a[0] - p[0])) * 0.5 * h;
    const m1 = i + 2 > n - 1 ? 0 : ((q[c] - b[c]) / (q[0] - b[0]) + (b[c] - a[c]) / h) * 0.5 * h;
    out[c] = (2 * t3 - 3 * t2 + 1) * a[c] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * b[c] + (t3 - t2) * m1;
  }
  return out;
}

/* ---------------------------------------------------------------- helpers that need THREE */
function mergeGeos(THREE, geos) {
  let n = 0;
  const parts = geos.map((g) => { const ng = g.index ? g.toNonIndexed() : g; n += ng.attributes.position.count; return ng; });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  for (const g of parts) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}
function instanced(THREE, base, count, attrs) {
  const g = new THREE.InstancedBufferGeometry();
  if (base.index) g.setIndex(base.index);
  for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k]);
  for (const k of Object.keys(attrs)) g.setAttribute(k, attrs[k].isBufferAttribute ? attrs[k] : new THREE.InstancedBufferAttribute(attrs[k].array, attrs[k].size));
  g.instanceCount = count;
  return g;
}
function textAtlas(THREE, rows, { font, rowH = 128, width = 1024, pad = 18, spacing = 0, maxAniso = 8 }) {
  const c = document.createElement('canvas'); c.width = width; c.height = rowH * rows.length;
  const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.font = font;
  if (spacing && 'letterSpacing' in x) x.letterSpacing = spacing + 'px';
  const room = width - pad * 2;
  const out = rows.map((txt, i) => {
    const m = x.measureText(txt).width, w = Math.min(room, m), y = (i + 0.5) * rowH;
    x.save(); x.translate(pad, y);
    if (m > room) x.scale(room / m, 1);
    x.fillText(txt, 0, rowH * 0.04); x.restore();
    return { u1: (w + pad * 2) / width, v0: 1 - (i + 1) / rows.length, v1: 1 - i / rows.length, aspect: (w + pad * 2) / rowH };
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = maxAniso; tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  return { tex, rows: out };
}
const VS_LABEL = /* glsl */`
attribute vec3 aPos; attribute vec2 aSize; attribute vec3 aUv; attribute float aIdx;
varying vec2 vUv; varying vec3 vW; varying float vIdx;
void main(){
  vec3 p = position * vec3(aSize, 1.0);
  #ifdef FLAT
    p = vec3(p.x, 0.0, -p.y);
  #endif
  vec4 w = modelMatrix * vec4(p + aPos, 1.0); vW = w.xyz; vIdx = aIdx;
  vUv = vec2(uv.x * aUv.x, mix(aUv.y, aUv.z, uv.y));
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FS_LABEL = /* glsl */`
uniform sampler2D tMap; uniform vec3 uColor; uniform float uGain; uniform float uActive; uniform float uSharp;
varying vec2 vUv; varying vec3 vW; varying float vIdx;
void main(){
  float a = texture2D(tMap, vUv).r;
  float on = exp(-pow(vIdx - uActive, 2.0) * uSharp);
  vec3 c = uColor * a * uGain * (0.28 + on * 1.0);
  c *= 1.0 - fogAmt(length(vW - cameraPosition), 0.7);
  gl_FragColor = vec4(c, 1.0);
}`;

/* ================================================================== */
export async function createWorld(opts) {
  const { THREE, canvas } = opts;
  const D = opts.data || {};
  const mobile = !!opts.mobile;
  let tier = opts.tier || 'high';
  const Q = { high: { dpr: 2, px: 3.4e6, samples: 4, dust: 2600, floor: [150, 230], pipe: 2600, belt: 620, mips: 5, ca: true },
              mid: { dpr: 1.6, px: 2.0e6, samples: 2, dust: 1500, floor: [110, 170], pipe: 1500, belt: 380, mips: 4, ca: false },
              low: { dpr: 1.25, px: 1.2e6, samples: 0, dust: 800, floor: [80, 120], pipe: 800, belt: 220, mips: 0, ca: false } };
  let q = Q[tier];

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
  const gl = renderer.getContext();
  if (!renderer.capabilities.isWebGL2) throw new Error('WebGL2 required');
  renderer.toneMapping = THREE.NoToneMapping;   // tone mapping and the sRGB transfer happen once, in the last pass
  renderer.autoClear = false;
  renderer.setClearColor(0x000000, 1);
  const halfFloat = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  const RT_TYPE = halfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  try { if (document.fonts && document.fonts.load) await Promise.race([Promise.all([document.fonts.load('900 64px Archivo'), document.fonts.load('700 32px "JetBrains Mono"')]), new Promise((r) => setTimeout(r, 1200))]); } catch (e) { /* labels fall back to a system font */ }

  /* ------------------------------------------------------------ layout along the path */
  const exp = D.experience || [];
  const NG = Math.max(1, exp.length);
  LEN[2] = NG * GATE_GAP + 34;
  const Z0 = 16, zS = [Z0];
  for (let i = 0; i < LEN.length; i++) zS.push(zS[i] - LEN[i]);
  const NSEC = LEN.length;
  const camZ = (u) => { const i = clamp(Math.floor(u), 0, NSEC - 1); return zS[i] - clamp(u - i, 0, 1) * LEN[i]; };
  const CORE = new THREE.Vector3(0, 4.2, 0);

  /* ------------------------------------------------------------ shared uniforms */
  const SH = {
    uTime: { value: 0 }, uFogColor: { value: new THREE.Color(0.0062, 0.0085, 0.0105) }, uFogDensity: { value: 0.0078 },
    uPL: { value: CORE.clone() }, uPLCol: { value: new THREE.Color(1.6, 2.4, 0.7) }
  };
  const mat = (o) => {
    const { vs, fs, uniforms = {}, noise = false, light = false, defines, ...rest } = o;
    return new THREE.ShaderMaterial(Object.assign({
      uniforms: Object.assign({}, SH, uniforms), defines: defines || {},
      vertexShader: G_COMMON + (noise ? G_NOISE : '') + vs,
      fragmentShader: G_COMMON + (noise ? G_NOISE : '') + (light ? G_LIGHT : '') + fs
    }, rest));
  };
  const addOpts = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 900);
  const groups = [];                                  // { obj, u0, u1 } : shown only while the camera is in range
  const track = (obj, u0, u1) => { obj.frustumCulled = false; scene.add(obj); groups.push({ obj, u0, u1 }); return obj; };

  /* ------------------------------------------------------------ sky */
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), mat({
    side: THREE.BackSide, depthTest: false, depthWrite: false,
    vs: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fs: `varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir); float h = d.y;
  vec3 col = mix(uFogColor, vec3(0.0022, 0.0028, 0.0055), ss(-0.02, 0.62, h));
  float az = max(dot(normalize(d.xz + 1e-5), vec2(0.0, -1.0)), 0.0);
  col += vec3(0.20, 0.36, 0.10) * pow(az, 6.0) * exp(-abs(h) * 8.0) * 0.5;
  col += vec3(0.05, 0.22, 0.17) * pow(az, 1.6) * exp(-abs(h) * 24.0) * 0.3;
  vec2 sp = vec2(atan(d.z, d.x) * 40.0, h * 64.0); vec2 id = floor(sp); vec2 f = fract(sp) - 0.5;
  float r = hash21(id);
  float star = (1.0 - ss(0.0, 0.085, length(f + (vec2(hash21(id + 3.1), hash21(id + 7.7)) - 0.5) * 0.6))) * step(0.94, r);
  col += vec3(0.75, 0.85, 0.95) * star * ss(0.03, 0.3, h) * (0.45 + 0.55 * sin(uTime * 1.4 + r * 40.0)) * 0.7;
  gl_FragColor = vec4(col, 1.0);
}`
  }));
  sky.renderOrder = -100; sky.frustumCulled = false; scene.add(sky);

  /* ------------------------------------------------------------ floor: grid, valley, rails, thresholds */
  const FW = 280, FD = 440, cellZ = FD / q.floor[1];
  const floorGeo = new THREE.PlaneGeometry(FW, FD, q.floor[0], q.floor[1]); floorGeo.rotateX(-Math.PI / 2);
  const secZ = new Float32Array(10); for (let i = 0; i < 10; i++) secZ[i] = zS[Math.min(i, zS.length - 1)];
  const gateZ = new Float32Array(12).fill(9999);
  const UF = { uSecZ: { value: secZ }, uGateZ: { value: gateZ }, uAbout: { value: new THREE.Vector2(zS[1], zS[2]) }, uPointer: { value: new THREE.Vector4(0, 0, 0, 0) },
    uCore: { value: new THREE.Vector4(CORE.x, CORE.z, 1, 0) }, uPipe: { value: new THREE.Vector3(zS[3], zS[4], 0) } };
  const FLOOR_FN = `
uniform vec2 uAbout;
float terrain(vec2 p, out float amp){
  float ax = abs(p.x);
  float side = ss(12.0, 56.0, ax);
  float ab = ss(uAbout.x - 16.0, uAbout.x - 46.0, p.y) * ss(uAbout.y - 4.0, uAbout.y + 30.0, p.y);
  float mid = ab * (0.3 + 0.7 * ss(0.0, 18.0, ax));
  amp = side * 34.0 + mid * 7.5;
  float n = fbm2(p * 0.034 + 3.0);
  float r = 1.0 - abs(2.0 * vnoise(p * 0.019 + 9.0) - 1.0);
  return amp * (n * 0.78 + r * r * 0.5 - 0.14);
}`;
  const floor = new THREE.Mesh(floorGeo, mat({
    noise: true, uniforms: UF, defines: tier === 'low' ? {} : { HQ: 1 },
    vs: FLOOR_FN + `
varying vec3 vW; varying float vAmp;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  float amp; w.y += terrain(w.xz, amp); vAmp = amp; vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fs: `
uniform float uSecZ[10]; uniform float uGateZ[12]; uniform vec4 uPointer; uniform vec4 uCore; uniform vec3 uPipe;
varying vec3 vW; varying float vAmp;
float gridLine(vec2 uv, float lw){
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  vec2 dv = vec2(length(vec2(dx.x, dy.x)), length(vec2(dx.y, dy.y)));
  vec2 dw = clamp(vec2(lw), dv, vec2(0.5));
  vec2 aa = dv * 1.5;
  vec2 g = 1.0 - abs(fract(uv) * 2.0 - 1.0);
  vec2 l = vec2(1.0 - ss(dw.x - aa.x, dw.x + aa.x, g.x), 1.0 - ss(dw.y - aa.y, dw.y + aa.y, g.y));
  l *= clamp(vec2(lw) / dw, 0.0, 1.0);
  l = mix(l, vec2(lw), clamp(dv * 2.0 - 1.0, 0.0, 1.0));
  return mix(l.x, 1.0, l.y);
}
void main(){
  vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
  float dist = length(vW - cameraPosition);
  float ax = abs(vW.x), hgt = max(vW.y, 0.0);
  float flt = 1.0 - ss(0.3, 2.0, vAmp);
  float lit = max(dot(N, normalize(vec3(0.35, 0.85, 0.4))), 0.0);
  vec3 col = vec3(0.0042, 0.0048, 0.0062) * (0.35 + lit * 1.5);
  col += LIME * 0.012 * pow(1.0 - max(N.y, 0.0), 2.0) * ss(0.0, 14.0, hgt);
  float nearK = exp(-dist * 0.028);
  vec3 lc = mix(MINT, LIME, clamp(hgt * 0.07, 0.0, 1.0));
  col += lc * (gridLine(vW.xz / 4.0, 0.014) * 0.20 + gridLine(vW.xz, 0.011) * 0.07 * nearK) * (1.0 + hgt * 0.13);
  // twin rails with pulses that run forward
  float fwx = fwidth(vW.x) + 1e-4;
  float rail = 1.0 - ss(0.025, 0.025 + fwx * 1.5, abs(ax - 1.7));
  float head = pow(fract(vW.z * 0.03 + uTime * 0.3), 16.0);
  col += LIME * rail * (0.22 + head * 4.0) * flt;
  float fwz = fwidth(vW.z) + 1e-4;
  for (int i = 1; i < 10; i++) {
    float dz = abs(vW.z - uSecZ[i]);
    float ln = 1.0 - ss(0.04, 0.04 + fwz * 1.5, dz);
    float w = 1.0 - ss(9.0, 15.0, ax);
    col += LIME * (ln * 1.1 + exp(-dz * 0.4) * 0.03) * w * flt;
  }
  #ifdef HQ
  for (int i = 0; i < 12; i++) {
    float dz = abs(vW.z - uGateZ[i]);
    col += LIME * exp(-dz * 0.9) * 0.10 * (1.0 - ss(6.0, 8.5, ax)) * ss(5.0, 6.6, ax);
    col += MINT * exp(-dz * 0.5) * 0.012 * (1.0 - ss(0.0, 7.0, ax));
  }
  #endif
  // light pools: under the core, along the data stream
  float cd = length(vW.xz - uCore.xy);
  col += LIME * exp(-cd * cd * 0.045) * 0.11 * uCore.z;
  float inPipe = ss(uPipe.y - 10.0, uPipe.y + 6.0, vW.z) * (1.0 - ss(uPipe.x - 14.0, uPipe.x + 2.0, vW.z));
  col += mix(MINT, LIME, 0.5) * exp(-ax * ax * 0.03) * 0.05 * inPipe;
  // ripple where the pointer meets the ground
  float pd = length(vW.xz - uPointer.xy);
  col += MINT * (sin(pd * 1.5 - uTime * 4.5) * 0.5 + 0.5) * exp(-pd * 0.2) * 0.07 * uPointer.w * flt;
  col = mix(col, uFogColor, fogAmt(dist, 1.0));
  gl_FragColor = vec4(col, 1.0);
}`
  }));
  floor.frustumCulled = false; scene.add(floor);

  /* ------------------------------------------------------------ dust: near parallax */
  {
    const n = q.dust, seed = new Float32Array(n * 3), size = new Float32Array(n), r = rng(11);
    for (let i = 0; i < n; i++) { seed[i * 3] = r(); seed[i * 3 + 1] = r(); seed[i * 3 + 2] = r(); size[i] = 0.035 + Math.pow(r(), 3) * 0.13; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    var dustU = { uBox: { value: new THREE.Vector3(70, 30, 110) }, uPx: { value: 800 } };
    const dust = new THREE.Points(g, mat(Object.assign({
      uniforms: dustU,
      vs: `attribute vec3 aSeed; attribute float aSize; uniform vec3 uBox; uniform float uPx; varying float vA; varying float vT;
void main(){
  vec3 p = mod(aSeed * uBox - cameraPosition, uBox) - uBox * 0.5;
  vec3 w = cameraPosition + p;
  vec4 mv = viewMatrix * vec4(w, 1.0);
  gl_Position = projectionMatrix * mv;
  float d = -mv.z;
  gl_PointSize = min(aSize * uPx / max(d, 0.6), 22.0);
  vT = aSeed.x;
  vA = ss(0.8, 4.0, d) * (1.0 - fogAmt(d, 1.3)) * step(0.1, w.y) * (0.4 + 0.6 * sin(uTime * (0.5 + aSeed.x * 1.3) + aSeed.y * 40.0));
}`,
      fs: `varying float vA; varying float vT;
void main(){ float r = length(gl_PointCoord - 0.5); float a = 1.0 - ss(0.05, 0.5, r);
  gl_FragColor = vec4(mix(vec3(0.85, 0.9, 0.82), LIME, step(0.82, vT)) * a * vA * 0.55, 1.0); }`
    }, addOpts)));
    dust.frustumCulled = false; scene.add(dust);
  }

  /* ------------------------------------------------------------ S0 · the core gate  < • > */
  const core = new THREE.Group(); core.position.copy(CORE); core.scale.setScalar(mobile ? 0.62 : 0.9); scene.add(core); groups.push({ obj: core, u0: -1, u1: 1.25 });
  const coreU = { uOpen: { value: 0 }, uIntro: { value: 0 }, uPointerK: { value: 0 } };
  const chev = (w, h, a) => new THREE.Shape([[w, h], [0, 0], [w, -h], [w + a, -h], [a, 0], [w + a, h]].map((p) => new THREE.Vector2(p[0], p[1])));
  const BW = 2.3, BH = 3.1, BA = 1.0, BD = 1.0;
  const brGeo = new THREE.ExtrudeGeometry(chev(BW, BH, BA), { depth: BD, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.12, bevelSegments: 2, curveSegments: 1 });
  brGeo.translate(-(BW + BA) / 2, 0, -BD / 2);
  const neGeo = new THREE.ExtrudeGeometry(chev(BW, BH, 0.11), { depth: 0.16, bevelEnabled: false });
  neGeo.translate(-(BW + BA) / 2 + BA + 0.2, 0, -0.08);
  const metalMat = (albedo, rough, metal, extra = {}) => mat(Object.assign({ light: true, vs: VS_LIT, fs: FS_LIT,
    uniforms: { uAlbedo: { value: new THREE.Color(...albedo) }, uRough: { value: rough }, uMetal: { value: metal }, uEmis: { value: new THREE.Color(0, 0, 0) } } }, extra));
  const neonMat = (color, gain, extra = {}) => mat(Object.assign({ vs: VS_LIT, fs: FS_NEON, uniforms: { uColor: { value: new THREE.Color(...color) }, uGain: { value: gain } } }, extra));
  const brMat = metalMat([0.55, 0.57, 0.6], 0.3, 1.0);
  const neMat = neonMat([0.78, 1.0, 0.24], 3.2);
  const brackets = [-1, 1].map((sgn) => {
    const g = new THREE.Group();
    const m = new THREE.Mesh(brGeo, brMat), n = new THREE.Mesh(neGeo, neMat);
    m.frustumCulled = n.frustumCulled = false;
    g.add(m, n); g.scale.x = -sgn; core.add(g);
    return g;
  });
  const orbU = { uAmp: { value: 1 }, uHeat: { value: 1 } };
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2, tier === 'low' ? 10 : 22), mat({
    noise: true, uniforms: orbU,
    vs: `uniform float uAmp; varying vec3 vW; varying vec3 vO; varying float vD;
void main(){
  vec3 n = normalize(position);
  float d = snoise(n * 1.35 + vec3(0.0, uTime * 0.32, uTime * 0.11)) * 0.24 + snoise(n * 3.2 - vec3(uTime * 0.4)) * 0.075;
  vD = d; vO = n;
  vec4 w = modelMatrix * vec4(position + n * d * uAmp, 1.0); vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fs: `uniform float uHeat; varying vec3 vW; varying vec3 vO; varying float vD;
void main(){
  vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
  vec3 V = normalize(cameraPosition - vW);
  float fr = pow(1.0 - max(dot(N, V), 0.0), 2.2);
  float veins = ss(0.02, 0.0, abs(snoise(vO * 2.6 + vec3(uTime * 0.2)) ) );
  vec3 c = mix(vec3(0.02, 0.07, 0.02), LIME * 0.75, ss(-0.18, 0.3, vD));
  c += LIME * veins * 1.1 + vec3(1.0, 1.0, 0.85) * fr * 1.3;
  c *= uHeat;
  gl_FragColor = vec4(c, 1.0);
}`
  }));
  orb.frustumCulled = false; core.add(orb);
  const rings = [[1.95, 0.022, [1.2, 0.3, 0.1], [0.37, 0.95, 0.75]], [2.35, 0.016, [0.5, 1.1, 0.4], [0.78, 1.0, 0.24]], [2.8, 0.012, [1.5, -0.4, 0.9], [0.9, 0.95, 0.9]]].map(([r, t, rot, colr], i) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, t, 6, 160), neonMat(colr, 2.4));
    m.rotation.set(rot[0], rot[1], rot[2]); m.userData = { rot, sp: 0.25 + i * 0.13 }; m.frustumCulled = false; core.add(m);
    return m;
  });
  {
    const n = q.belt, A = new Float32Array(n * 4), B = new Float32Array(n * 4), r = rng(7);
    for (let i = 0; i < n; i++) {
      const rad = 4.4 + Math.pow(r(), 1.6) * 8.5;
      A.set([rad, r() * TAU, (r() - 0.5) * (0.5 + rad * 0.09), (0.05 + r() * 0.12) * (5 / rad)], i * 4);
      const s = 0.07 + Math.pow(r(), 2.4) * 0.42;
      B.set([s * (0.5 + r()), s * (0.3 + r() * 0.9), s * (0.5 + r()), r()], i * 4);
    }
    const g = instanced(THREE, new THREE.BoxGeometry(1, 1, 1), n, { aA: { array: A, size: 4 }, aB: { array: B, size: 4 } });
    const belt = new THREE.Mesh(g, mat({
      light: true, uniforms: coreU,
      vs: `attribute vec4 aA; attribute vec4 aB; uniform float uOpen; uniform float uIntro; varying vec3 vW; varying float vSeed;
void main(){
  float ang = aA.y + uTime * aA.w;
  float rad = aA.x * (1.0 + uOpen * 1.1) * mix(2.4, 1.0, uIntro);
  vec3 c = vec3(cos(ang) * rad, aA.z + sin(uTime * 0.7 + aB.w * 30.0) * 0.14, sin(ang) * rad);
  mat3 R = rotAxis(hash31(aB.w) * 2.0 - 1.0, uTime * (0.25 + aB.w) + aB.w * 20.0);
  float nf = ss(2.5, 7.0, distance((modelMatrix * vec4(c, 1.0)).xyz, cameraPosition));
  vec4 w = modelMatrix * vec4(R * (position * aB.xyz) * ss(0.0, 0.7, uIntro) * nf + c, 1.0);
  vW = w.xyz; vSeed = aB.w;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
      fs: `varying vec3 vW; varying float vSeed;
void main(){
  vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
  vec3 c = shade(vW, N, vec3(0.5, 0.52, 0.55), 0.36, 1.0);
  c += LIME * step(0.9, vSeed) * 1.3 + MINT * step(vSeed, 0.05) * 1.0;
  c = mix(c, uFogColor, fogAmt(length(vW - cameraPosition), 1.0));
  gl_FragColor = vec4(c, 1.0);
}`
    }));
    belt.rotation.set(0.32, 0, 0.1); belt.frustumCulled = false; core.add(belt);
  }

  /* ------------------------------------------------------------ section thresholds: floor signs and light pillars */
  const secs = D.sections || [];
  {
    const names = secs.slice(1).map((s) => s.label);
    if (names.length) {
      const at = textAtlas(THREE, names, { font: '900 92px Archivo, "Noto Sans KR", sans-serif', rowH: 128, width: 2048, spacing: 4, maxAniso });
      const n = names.length, P = new Float32Array(n * 3), S = new Float32Array(n * 2), UV = new Float32Array(n * 3), I = new Float32Array(n);
      names.forEach((_, i) => { const h = 2.3, w = h * at.rows[i].aspect; P.set([-w / 2 + 0.2, 0.05, zS[i + 1] - 5.5], i * 3); S.set([w, h], i * 2); UV.set([at.rows[i].u1, at.rows[i].v0, at.rows[i].v1], i * 3); I[i] = i + 1; });
      const base = new THREE.PlaneGeometry(1, 1); base.translate(0.5, 0.5, 0);
      const g = instanced(THREE, base, n, { aPos: { array: P, size: 3 }, aSize: { array: S, size: 2 }, aUv: { array: UV, size: 3 }, aIdx: { array: I, size: 1 } });
      var signU = { tMap: { value: at.tex }, uColor: { value: new THREE.Color(0.78, 1.0, 0.24) }, uGain: { value: 1.5 }, uActive: { value: 0 }, uSharp: { value: 0.9 } };
      const signs = new THREE.Mesh(g, mat(Object.assign({ vs: VS_LABEL, fs: FS_LABEL, uniforms: signU, defines: { FLAT: 1 }, side: THREE.DoubleSide }, addOpts)));
      signs.frustumCulled = false; scene.add(signs);
    }
    const n = (NSEC - 1) * 2, P = new Float32Array(n * 3);
    for (let i = 1; i < NSEC; i++) { P.set([-13.5, 0, zS[i]], (i - 1) * 6); P.set([13.5, 0, zS[i]], (i - 1) * 6 + 3); }
    const base = new THREE.BoxGeometry(0.22, 90, 0.22); base.translate(0, 45, 0);
    const g = instanced(THREE, base, n, { aPos: { array: P, size: 3 } });
    const pillars = new THREE.Mesh(g, mat(Object.assign({
      vs: `attribute vec3 aPos; varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position + aPos, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fs: `varying vec3 vW; void main(){ float d = length(vW - cameraPosition);
  vec3 c = LIME * (exp(-vW.y * 0.09) * 1.5 + 0.06) * (1.0 - fogAmt(d, 0.5)); gl_FragColor = vec4(c, 1.0); }`
    }, addOpts)));
    pillars.frustumCulled = false; scene.add(pillars);
  }

  /* ------------------------------------------------------------ S2 · career gates */
  const gateP = new Float32Array(NG * 3), gateI = new Float32Array(NG);
  for (let k = 0; k < NG; k++) { gateP.set([0, 0, zS[2] - 30 - k * GATE_GAP], k * 3); gateI[k] = k; }
  const expU = { uActive: { value: 0 } };
  let gateAttr = null, gateLabelAttr = null;
  {
    const GW = 7.2, GH = 7.8, TH = 0.75, DP = 1.1;
    const box = (w, h, d, x, y, z) => { const b = new THREE.BoxGeometry(w, h, d); b.translate(x, y, z); return b; };
    const frame = mergeGeos(THREE, [box(TH, GH, DP, -GW, GH / 2, 0), box(TH, GH, DP, GW, GH / 2, 0), box(GW * 2 + TH, TH, DP, 0, GH + TH / 2, 0),
      box(2.2, 0.3, 2.4, -GW, 0.15, 0), box(2.2, 0.3, 2.4, GW, 0.15, 0), box(GW * 2 + TH + 1.6, 0.18, DP + 0.5, 0, GH + TH + 0.09, 0)]);
    const NT = 0.09, inner = GW - TH / 2;
    const neon = mergeGeos(THREE, [box(NT, GH - 0.3, NT, -inner + 0.02, GH / 2 + 0.1, DP / 2), box(NT, GH - 0.3, NT, inner - 0.02, GH / 2 + 0.1, DP / 2), box(inner * 2, NT, NT, 0, GH - 0.02, DP / 2),
      box(NT, GH - 0.3, NT, -inner + 0.02, GH / 2 + 0.1, -DP / 2), box(NT, GH - 0.3, NT, inner - 0.02, GH / 2 + 0.1, -DP / 2), box(inner * 2, NT, NT, 0, GH - 0.02, -DP / 2)]);
    const fg = instanced(THREE, frame, NG, { aPos: { array: gateP, size: 3 }, aIdx: { array: gateI, size: 1 } });
    gateAttr = fg.attributes.aPos;
    const VS_G = `attribute vec3 aPos; attribute float aIdx; varying vec3 vW; varying float vIdx; varying vec3 vO;
void main(){ vec4 w = modelMatrix * vec4(position + aPos, 1.0); vW = w.xyz; vIdx = aIdx; vO = position; gl_Position = projectionMatrix * viewMatrix * w; }`;
    const gates = new THREE.Mesh(fg, mat({ light: true, uniforms: expU, vs: VS_G,
      fs: `uniform float uActive; varying vec3 vW; varying float vIdx; varying vec3 vO;
void main(){
  vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
  float on = exp(-pow(vIdx - uActive, 2.0) * 1.4);
  vec3 c = shade(vW, N, vec3(0.5, 0.52, 0.56), 0.34, 1.0);
  c += LIME * on * 0.05 * (1.0 + sin(vO.y * 6.0 - uTime * 3.0) * 0.5);
  c = mix(c, uFogColor, fogAmt(length(vW - cameraPosition), 1.0));
  gl_FragColor = vec4(c, 1.0);
}` }));
    const ng = instanced(THREE, neon, NG, { aPos: gateAttr, aIdx: { array: gateI, size: 1 } });
    const gneon = new THREE.Mesh(ng, mat({ uniforms: expU, vs: VS_G,
      fs: `uniform float uActive; varying vec3 vW; varying float vIdx; varying vec3 vO;
void main(){
  float on = exp(-pow(vIdx - uActive, 2.0) * 1.6);
  float passed = step(vIdx, uActive - 0.5);
  vec3 col = mix(mix(MINT * 0.9, LIME * 0.5, 1.0 - passed), LIME, on);
  float run = 0.75 + 0.25 * sin(vO.y * 2.4 - uTime * 2.6 + vIdx);
  vec3 c = col * (0.5 + on * 3.4) * run;
  c = mix(c, uFogColor, fogAmt(length(vW - cameraPosition), 0.55));
  gl_FragColor = vec4(c, 1.0);
}` }));
    track(gates, 1.0, 3.6); track(gneon, 1.0, 3.6);
    // year plates above each gate, and the company name under it
    const rows = [];
    exp.forEach((e) => { rows.push(String(e.year || '')); });
    exp.forEach((e) => { rows.push(String(e.name || '').toUpperCase()); });
    if (rows.length) {
      const at = textAtlas(THREE, rows, { font: '900 96px Archivo, "Noto Sans KR", sans-serif', rowH: 128, width: 1024, spacing: 2, maxAniso });
      const n = NG * 2, P = new Float32Array(n * 3), S = new Float32Array(n * 2), UV = new Float32Array(n * 3), I = new Float32Array(n);
      for (let k = 0; k < NG; k++) for (let j = 0; j < 2; j++) {
        const row = at.rows[j * NG + k], h = j === 0 ? 1.8 : 0.6, w = h * row.aspect, o = k * 2 + j;
        S.set([w, h], o * 2); UV.set([row.u1, row.v0, row.v1], o * 3); I[o] = k;
      }
      const base = new THREE.PlaneGeometry(1, 1); base.translate(0.5, 0.5, 0);
      const g = instanced(THREE, base, n, { aPos: { array: P, size: 3 }, aSize: { array: S, size: 2 }, aUv: { array: UV, size: 3 }, aIdx: { array: I, size: 1 } });
      gateLabelAttr = { attr: g.attributes.aPos, size: S, gh: GH + TH };
      var gateLabelU = { tMap: { value: at.tex }, uColor: { value: new THREE.Color(0.86, 1.0, 0.5) }, uGain: { value: 2.0 }, uActive: expU.uActive, uSharp: { value: 1.6 } };
      const labels = new THREE.Mesh(g, mat(Object.assign({ vs: VS_LABEL, fs: FS_LABEL, uniforms: gateLabelU, side: THREE.DoubleSide }, addOpts)));
      track(labels, 1.0, 3.6);
    }
  }
  const placeGates = (us) => {
    for (let k = 0; k < NG; k++) {
      const z = us && us[k] != null ? camZ(us[k]) - 15 : zS[2] - 30 - k * GATE_GAP;
      gateP[k * 3 + 2] = z; gateZ[k] = z;
    }
    for (let k = NG; k < 12; k++) gateZ[k] = 9999;
    gateAttr.needsUpdate = true;
    if (gateLabelAttr) {
      const a = gateLabelAttr.attr.array, S = gateLabelAttr.size;
      for (let k = 0; k < NG; k++) {
        const z = gateP[k * 3 + 2] + 0.62;
        a.set([-S[k * 4] / 2, gateLabelAttr.gh + 0.4, z], k * 6);
        a.set([-S[k * 4 + 2] / 2, gateLabelAttr.gh - 0.72, z], k * 6 + 3);
      }
      gateLabelAttr.attr.needsUpdate = true;
    }
  };
  placeGates(null);
  let expEnds = null;

  /* ------------------------------------------------------------ S3 · the data pipeline (source → de-identify → clean → standardize → export) */
  const PIPE_Y = 3.4, PIPE_R = 6.2;
  const pipeStops = new Float32Array([0.1, 0.3, 0.5, 0.7, 0.9]), ringZ = new Float32Array(5);
  const pipeU = { uPipe: { value: new THREE.Vector2(zS[3], LEN[3]) }, uStops: { value: pipeStops }, uFlow: { value: 0 } };
  const pipeLabelU = { tMap: { value: null }, uColor: { value: new THREE.Color(0.8, 1.0, 0.6) }, uGain: { value: 1.8 }, uActive: { value: 0 }, uSharp: { value: 2.0 } };
  let pipeRange = null, placePipe = () => {};
  {
    const n = q.pipe, seed = new Float32Array(n * 4), r = rng(23);
    for (let i = 0; i < n * 4; i++) seed[i] = r();
    const g = instanced(THREE, new THREE.BoxGeometry(1, 1, 1), n, { aS: { array: seed, size: 4 } });
    const stream = new THREE.Mesh(g, mat({
      light: true, uniforms: pipeU,
      vs: `attribute vec4 aS; uniform vec2 uPipe; uniform float uStops[5]; varying vec3 vW; varying vec3 vO; varying vec4 vK; varying float vDom;
void main(){
  float t = fract(aS.x + uTime * (0.014 + aS.w * 0.006));
  float z = uPipe.x - t * uPipe.y;
  float k1 = ss(uStops[1] - 0.004, uStops[1] + 0.012, t), k2 = ss(uStops[2] - 0.004, uStops[2] + 0.02, t);
  float k3 = ss(uStops[3] - 0.004, uStops[3] + 0.02, t), k4 = ss(uStops[4] - 0.004, uStops[4] + 0.03, t);
  float a = aS.y * 6.2832, rr = 1.0 + sqrt(aS.z) * 4.4;
  vec3 chaos = vec3(cos(a) * rr, 3.1 + sin(a) * rr * 0.3 + sin(uTime * 0.8 + aS.x * 50.0) * 0.22, 0.0);   // source files: every shape, no order
  vec2 lane = vec2(floor(aS.y * 8.0) - 3.5, floor(aS.z * 4.0) - 1.5) * vec2(1.0, 0.6);                     // cleaned: rows in lanes
  float dom = floor(aS.y * 6.0);
  vec3 lat = vec3((dom - 2.5) * 1.5, 1.1 + floor(aS.z * 4.0) * 0.7, 0.0);                                  // standardized: six domains
  vec3 c = mix(mix(chaos, vec3(lane.x, 3.1 + lane.y, 0.0), k2), lat, k3);
  float v = uPipe.y * 0.017, cell = 0.9;
  c.z = mix(z, floor((z + v * uTime) / cell + 0.5) * cell - v * uTime, k3);
  c.x *= 1.0 + k4 * 0.45;
  vec3 s = mix(mix(vec3(0.16 + aS.x * 0.5, 0.08 + aS.z * 0.3, 0.14 + aS.w * 0.42), vec3(0.7, 0.09, 0.34), k2), vec3(0.44), k3);
  s *= ss(0.0, 0.02, t) * (1.0 - ss(0.97, 1.0, t));
  s *= ss(1.4, 4.4, distance(c, cameraPosition));                                                        // nothing sits on the lens
  mat3 R = rotAxis(hash31(aS.w) * 2.0 - 1.0, (uTime * (0.5 + aS.x) + aS.y * 30.0) * (1.0 - k2));
  vec4 w = modelMatrix * vec4(R * (position * s) + c, 1.0);
  vW = w.xyz; vO = position; vK = vec4(k1, k2, k3, k4); vDom = dom;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
      fs: `varying vec3 vW; varying vec3 vO; varying vec4 vK; varying float vDom;
void main(){
  vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
  vec3 raw = mix(vec3(0.36, 0.31, 0.27), vec3(0.28, 0.27, 0.34), fract(vDom * 0.31));
  vec3 alb = mix(raw, vec3(0.42, 0.48, 0.5), vK.x);
  vec3 c = shade(vW, N, alb, mix(0.8, 0.34, vK.y), mix(0.1, 0.9, vK.y));
  float bar = step(abs(vO.x + 0.12), 0.2) * vK.x * (1.0 - vK.z);          // the identifier is blacked out after de-identification
  c = mix(c, vec3(0.0), bar * 0.9);
  c += MINT * vK.x * (1.0 - vK.z) * 0.10;
  vec3 q = abs(vO);
  float mid = q.x + q.y + q.z - max(q.x, max(q.y, q.z)) - min(q.x, min(q.y, q.z));
  vec3 dcol = mix(LIME, MINT, fract(vDom * 0.37));
  c += dcol * vK.z * (0.10 + ss(0.40, 0.48, mid) * 1.7) * (1.0 + vK.w * 1.2);
  c = mix(c, uFogColor, fogAmt(length(vW - cameraPosition), 1.0));
  gl_FragColor = vec4(c, 1.0);
}`
    }));
    track(stream, 2.6, 4.4);
    const P = new Float32Array(15), I = new Float32Array([0, 1, 2, 3, 4]);
    const VS_R = `attribute vec3 aPos; attribute float aIdx; varying vec3 vW; varying float vIdx; varying vec3 vO;
void main(){ vec4 w = modelMatrix * vec4(position + aPos, 1.0); vW = w.xyz; vIdx = aIdx; vO = position; gl_Position = projectionMatrix * viewMatrix * w; }`;
    const rg = instanced(THREE, new THREE.TorusGeometry(PIPE_R, 0.07, 6, 120), 5, { aPos: { array: P, size: 3 }, aIdx: { array: I, size: 1 } });
    const ringAttr = rg.attributes.aPos;
    track(new THREE.Mesh(rg, mat({ uniforms: pipeU, vs: VS_R,
      fs: `uniform float uFlow; varying vec3 vW; varying float vIdx; varying vec3 vO;
void main(){
  float on = exp(-pow(vIdx - uFlow, 2.0) * 2.2);
  float seg = 0.6 + 0.4 * step(0.5, fract(atan(vO.y, vO.x) * 3.82 + uTime * 0.2 * (1.0 + vIdx)));
  vec3 c = mix(MINT, LIME, on) * (0.7 + on * 3.0) * seg;
  c = mix(c, uFogColor, fogAmt(length(vW - cameraPosition), 0.55));
  gl_FragColor = vec4(c, 1.0);
}` })), 2.6, 4.4);
    const cg = instanced(THREE, new THREE.CircleGeometry(PIPE_R, 64), 5, { aPos: ringAttr, aIdx: rg.attributes.aIdx });
    track(new THREE.Mesh(cg, mat(Object.assign({ uniforms: pipeU, vs: VS_R, side: THREE.DoubleSide,
      fs: `uniform float uFlow; varying vec3 vW; varying float vIdx; varying vec3 vO;
void main(){
  float on = exp(-pow(vIdx - uFlow, 2.0) * 2.2);
  float r = length(vO.xy) / 6.2;
  float scan = pow(0.5 + 0.5 * sin(vO.y * 5.0 - uTime * 3.0 - vIdx * 2.0), 8.0);
  float sweep = exp(-pow(vO.y - sin(uTime * 0.9 + vIdx) * 5.0, 2.0) * 1.5);
  vec3 c = mix(MINT, LIME, on) * (scan * 0.04 + sweep * 0.16 + pow(r, 6.0) * 0.10) * (0.3 + on);
  c *= 1.0 - fogAmt(length(vW - cameraPosition), 0.7);
  gl_FragColor = vec4(c, 1.0);
}` }, addOpts))), 2.6, 4.4);
    const names = ['IN · SOURCE', 'L1 · DE-IDENTIFY', 'L2 · CLEAN', 'L3 · SDTM', 'OUT · EXPORT'];
    const at = textAtlas(THREE, names, { font: '700 72px "JetBrains Mono", ui-monospace, monospace', rowH: 128, width: 1024, spacing: 6, maxAniso });
    pipeLabelU.tMap.value = at.tex;
    const LP = new Float32Array(15), LS = new Float32Array(10), LUV = new Float32Array(15);
    for (let k = 0; k < 5; k++) { const h = 0.8, w = h * at.rows[k].aspect; LS.set([w, h], k * 2); LUV.set([at.rows[k].u1, at.rows[k].v0, at.rows[k].v1], k * 3); }
    const base = new THREE.PlaneGeometry(1, 1); base.translate(0.5, 0.5, 0);
    const lg = instanced(THREE, base, 5, { aPos: { array: LP, size: 3 }, aSize: { array: LS, size: 2 }, aUv: { array: LUV, size: 3 }, aIdx: rg.attributes.aIdx });
    const labelAttr = lg.attributes.aPos;
    if (!mobile) track(new THREE.Mesh(lg, mat(Object.assign({ vs: VS_LABEL, fs: FS_LABEL, uniforms: pipeLabelU, side: THREE.DoubleSide }, addOpts))), 2.6, 4.4);
    // u0..u1 is the stretch of the path the page gives to the pipeline; the five rings are spread over it
    placePipe = (u0, u1) => {
      const zA = camZ(u0) - 14, zB = Math.min(zA - 24, camZ(u1) + 4);
      const start = zA + 30, len = Math.max(60, start - (zS[4] + 12));
      for (let k = 0; k < 5; k++) {
        const z = zA + (zB - zA) * (k / 4);
        ringZ[k] = z; pipeStops[k] = (start - z) / len;
        P.set([0, PIPE_Y, z], k * 3); LP.set([-LS[k * 2] / 2, PIPE_Y + PIPE_R - 2.0, z], k * 3);
      }
      pipeU.uPipe.value.set(start, len);
      ringAttr.needsUpdate = true; labelAttr.needsUpdate = true;
    };
    placePipe(3.12, 3.62);
  }

  /* ------------------------------------------------------------ S4 · one sculpture per project, on the side the card leaves free */
  const modules = [];
  let placeModules = () => {}, modK = 1;
  {
    const mSmooth = metalMat([0.6, 0.62, 0.66], 0.24, 1.0, { defines: { SMOOTH: 1 } });
    const mFacet = metalMat([0.58, 0.6, 0.64], 0.28, 1.0);
    const mDark = metalMat([0.15, 0.16, 0.18], 0.46, 0.9);
    const nLime = neonMat([0.78, 1.0, 0.24], 2.6), nMint = neonMat([0.37, 0.95, 0.75], 2.2);
    const mk = (geo, m) => { const o = new THREE.Mesh(geo, m); o.frustumCulled = false; return o; };
    const box = (w, h, d, x = 0, y = 0, z = 0) => { const b = new THREE.BoxGeometry(w, h, d); b.translate(x, y, z); return b; };
    const build = {
      compress(g) {                                    // a stack that keeps squeezing: the same data in less space
        const plates = [];
        for (let i = 0; i < 7; i++) {
          const rad = 2.3 - Math.abs(i - 3) * 0.12, pl = mk(new THREE.CylinderGeometry(rad, rad, 0.2, 6), i % 2 ? mDark : mFacet);
          const rim = mk(new THREE.TorusGeometry(rad + 0.02, 0.022, 4, 6), i % 2 ? nMint : nLime); rim.rotation.set(Math.PI / 2, 0, Math.PI / 6); pl.add(rim);
          g.add(pl); plates.push(pl);
        }
        const band = mk(new THREE.TorusGeometry(2.75, 0.03, 6, 6), nLime); band.rotation.x = Math.PI / 2; g.add(band);
        return (t) => { const gap = 0.3 + 0.42 * (0.5 + 0.5 * Math.sin(t * 0.9)); plates.forEach((pl, i) => { pl.position.y = (i - 3) * gap; pl.rotation.y = t * 0.2 * (i % 2 ? 1 : -1); }); band.rotation.z = t * 0.3; g.rotation.set(0.35, t * 0.15, 0); };
      },
      strand(g) {                                      // a double helix
        const beads = [], rungs = [], N = 22;
        for (let i = 0; i < N; i++) {
          const a = i * 0.52, y = (i - (N - 1) / 2) * 0.3;
          for (const o of [0, Math.PI]) { const b = new THREE.IcosahedronGeometry(0.2, 1); b.translate(Math.cos(a + o) * 1.25, y, Math.sin(a + o) * 1.25); beads.push(b); }
          if (i % 2 === 0) { const c = new THREE.CylinderGeometry(0.035, 0.035, 2.5, 5); c.rotateZ(Math.PI / 2); c.rotateY(-a); c.translate(0, y, 0); rungs.push(c); }
        }
        g.add(mk(mergeGeos(THREE, beads), mSmooth), mk(mergeGeos(THREE, rungs), nMint));
        return (t) => { g.rotation.set(0, t * 0.5, 0.3); };
      },
      lock(g) {                                        // files that only the owner can open
        const shackle = new THREE.TorusGeometry(0.95, 0.2, 10, 28, Math.PI); shackle.translate(0, 0.4, 0);
        const hole = new THREE.CylinderGeometry(0.26, 0.26, 0.08, 20); hole.rotateX(Math.PI / 2); hole.translate(0, -0.55, 0.57);
        const sh = mk(shackle, mSmooth);
        g.add(mk(box(3.0, 2.3, 1.1, 0, -0.75, 0), mDark), sh, mk(mergeGeos(THREE, [hole, box(0.2, 0.6, 0.08, 0, -0.98, 0.57), box(3.06, 0.05, 1.16, 0, 0.36, 0)]), nLime));
        return (t) => { g.rotation.set(0.1, Math.sin(t * 0.5) * 0.7, 0); sh.position.y = 0.1 + 0.1 * Math.sin(t * 1.3); };
      },
      timer(g) {                                       // response time: the hand that got faster
        const ticks = [];
        for (let i = 0; i < 12; i++) { const big = i % 3 === 0; const b = box(0.09, big ? 0.5 : 0.26, 0.09, 0, 2.05 - (big ? 0.25 : 0.13), 0); b.rotateZ((i * Math.PI) / 6); ticks.push(b); }
        const hub = new THREE.CylinderGeometry(0.22, 0.22, 0.3, 16); hub.rotateX(Math.PI / 2);
        const h1 = mk(box(0.1, 1.9, 0.1, 0, 0.95, 0), nLime), h2 = mk(box(0.14, 1.2, 0.14, 0, 0.6, 0), mFacet);
        g.add(mk(new THREE.TorusGeometry(2.4, 0.14, 10, 64), mSmooth), mk(mergeGeos(THREE, ticks), nMint), h1, h2, mk(hub, mSmooth));
        return (t) => { h1.rotation.z = -t * 2.4; h2.rotation.z = -t * 0.2; g.rotation.set(0, Math.sin(t * 0.4) * 0.7, 0); };
      },
      code(g) {                                        // < / >
        const cg = new THREE.ExtrudeGeometry(chev(1.0, 1.5, 0.5), { depth: 0.6, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 1 }); cg.translate(-0.75, 0, -0.3);
        const l = mk(cg, mFacet), r2 = mk(cg, mFacet), slash = box(0.34, 3.4, 0.5); slash.rotateZ(-0.38);
        r2.scale.x = -1; g.add(l, r2, mk(slash, nLime));
        return (t) => { const o = 1.9 + 0.15 * Math.sin(t * 1.4); l.position.x = -o; r2.position.x = o; g.rotation.set(0, Math.sin(t * 0.5) * 0.8, 0); };
      },
      ring2(g) {                                       // a gyroscope: three services turning around one core
        const rs = [2.5, 2.0, 1.5].map((rad, i) => { const m = mk(new THREE.TorusGeometry(rad, 0.16 - i * 0.02, 10, 72), i === 1 ? mDark : mSmooth); g.add(m); return m; });
        const trace = mk(new THREE.TorusGeometry(2.18, 0.03, 6, 72), nLime); rs[1].add(trace);
        g.add(mk(new THREE.IcosahedronGeometry(0.55, 2), nMint));
        return (t) => { rs[0].rotation.set(t * 0.4, t * 0.25, 0); rs[1].rotation.set(0.5, t * 0.6, t * 0.2); rs[2].rotation.set(t * 0.8, 0.3, t * 0.5); };
      }
    };
    const list = D.work && D.work.length ? D.work : ['compress', 'strand', 'lock', 'timer', 'code', 'ring2'];
    list.forEach((v, k) => {
      const grp = new THREE.Group(), inner = new THREE.Group();
      const upd = (build[v] || build.ring2)(inner);
      const ped = mk(new THREE.TorusGeometry(3.4, 0.035, 6, 96), k % 2 ? nMint : nLime); ped.rotation.x = Math.PI / 2; ped.position.y = 0.08;
      const ped2 = mk(new THREE.TorusGeometry(4.6, 0.02, 6, 96), k % 2 ? nMint : nLime); ped2.rotation.x = Math.PI / 2; ped2.position.y = 0.08;
      grp.add(inner, ped, ped2);
      grp.userData = { inner, ped, ped2, upd, k };
      scene.add(grp); groups.push({ obj: grp, u0: 3.5, u1: 5.5 }); modules.push(grp);
    });
    placeModules = (us) => modules.forEach((m, k) => {
      const z = us && us[k] != null ? camZ(us[k]) - 17 : zS[4] - 34 - k * ((LEN[4] - 50) / modules.length);
      // the free side of the card is centred near 77% (or 23%) of the width; 17 is the distance at which the card is centred
      const asp = (canvas.clientWidth || innerWidth) / Math.max(1, canvas.clientHeight || innerHeight);
      modK = mobile ? 1 : clamp(asp / 1.6, 0.74, 1);
      m.position.set((k % 2 ? -1 : 1) * (mobile ? 0 : clamp(4.3 * asp, 4.6, 7.6)), 0, z); m.scale.setScalar(modK);
    });
    placeModules(null);
  }

  /* ------------------------------------------------------------ S5 · lab: one satellite per project along the aisle, inside a wider constellation */
  let placeLab = null;
  const labU = { uLab: { value: -1 }, uLabK: { value: 0 } };
  {
    const r = rng(41), n = 120, main = Math.min(16, Math.max(1, (D.lab || []).length || 9));
    const P = [], cz = zS[5] - LEN[5] * 0.5;
    for (let i = 0; i < n; i++) {
      const a = r() * TAU, rad = 7 + r() * 19;
      P.push(i < main
        ? [(i % 2 ? 0.85 : -0.85), i % 2 ? 4.7 + r() * 0.5 : 8.1 + r() * 0.5, zS[5] - 20 - (i / main) * (LEN[5] - 40), 0.44 + r() * 0.16]
        : [Math.cos(a) * rad * 1.15, 7.5 + (r() - 0.5) * 15, cz + (r() - 0.5) * (LEN[5] - 30), 0.07 + r() * 0.12]);
    }
    const A = new Float32Array(n * 4), I = new Float32Array(n);
    P.forEach((p, i) => { A.set(p, i * 4); I[i] = i < main ? i : -9; });
    const g = instanced(THREE, new THREE.IcosahedronGeometry(1, 3), n, { aN: { array: A, size: 4 }, aI: { array: I, size: 1 } });
    const nodes = new THREE.Mesh(g, mat({ light: true, uniforms: labU,
      vs: `attribute vec4 aN; attribute float aI; uniform float uLab; uniform float uLabK;
varying vec3 vW; varying float vS; varying vec3 vNo; varying float vOn;
void main(){
  vOn = exp(-pow(aI - uLab, 2.0) * 6.0) * uLabK;
  float s = aN.w * (1.0 + 0.08 * sin(uTime * 1.3 + aN.x) + vOn * 0.4);
  vec4 w = modelMatrix * vec4(position * s + aN.xyz, 1.0); vW = w.xyz; vS = aN.w; vNo = position;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
      fs: `varying vec3 vW; varying float vS; varying vec3 vNo; varying float vOn;
void main(){ vec3 N = normalize(vNo); vec3 V = normalize(cameraPosition - vW);
  float fr = pow(1.0 - max(dot(N, V), 0.0), 2.0);
  vec3 c = shade(vW, N, vec3(0.5, 0.55, 0.5), 0.25, 1.0) + mix(MINT, LIME, max(step(0.3, vS), vOn)) * (fr * (1.5 + vOn * 3.2) + step(vS, 0.2) * 1.2 + vOn * 0.45);
  c = mix(c, uFogColor, fogAmt(length(vW - cameraPosition), 1.0)); gl_FragColor = vec4(c, 1.0); }` }));
    track(nodes, 4.5, 6.5);
    // every node is tied to its nearest neighbours; the ties are redrawn when the page moves the satellites
    const ties = P.map((_, i) => (i < main ? 4 : 1)), seg = new Float32Array(ties.reduce((a, b) => a + b, 0) * 6);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(seg, 3));
    const tie = () => {
      let o = 0;
      for (let i = 0; i < n; i++) {
        const near = P.map((p, j) => [Math.hypot(p[0] - P[i][0], p[1] - P[i][1], p[2] - P[i][2]), j]).filter((x) => x[1] !== i).sort((a, b) => a[0] - b[0]).slice(0, ties[i]);
        near.forEach(([, j]) => { seg.set([P[i][0], P[i][1], P[i][2], P[j][0], P[j][1], P[j][2]], o); o += 6; });
      }
      lg.attributes.position.needsUpdate = true;
    };
    tie();
    const lines = new THREE.LineSegments(lg, mat(Object.assign({
      vs: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fs: `varying vec3 vW; void main(){ float d = length(vW - cameraPosition);
  float run = 0.5 + 0.5 * sin(vW.z * 0.6 + vW.y * 0.4 - uTime * 2.0);
  gl_FragColor = vec4(mix(MINT, LIME, run) * (0.07 + run * 0.16) * (1.0 - fogAmt(d, 0.8)), 1.0); }` }, addOpts)));
    track(lines, 4.5, 6.5);
    // list: [u, side] per card. A satellite hangs just off the flight line, on the side of its card
    placeLab = (list) => {
      for (let k = 0; k < Math.min(main, list.length); k++) {
        const side = list[k][1] || (k % 2 ? 1 : -1);
        P[k][0] = side * 0.85; P[k][1] = side > 0 ? 4.8 : 8.2; P[k][2] = camZ(list[k][0]) - 15;
        A.set(P[k], k * 4);
      }
      g.attributes.aN.needsUpdate = true; tie();
    };
  }

  /* ------------------------------------------------------------ S6 · archive: a tunnel of records */
  const arcN = Math.max(1, D.projects || 31);
  const arcU = { uActive: { value: -1 }, uOpen: { value: -1 }, uOpenK: { value: 0 }, uOpenAt: { value: new THREE.Vector3(mobile ? 0 : 1.0, 0.1, 8.6) },
    uCamR: { value: new THREE.Vector3(1, 0, 0) }, uCamU: { value: new THREE.Vector3(0, 1, 0) }, uCamF: { value: new THREE.Vector3(0, 0, -1) }, tArc: { value: null } };
  {
    const periods = D.periods || [];
    const rowH = Math.max(32, Math.min(64, Math.floor(4096 / arcN)));
    const at = textAtlas(THREE, Array.from({ length: arcN }, (_, i) => String(i + 1).padStart(2, '0') + '  ' + String(periods[i] || '')),
      { font: `700 ${Math.round(rowH * 0.56)}px "JetBrains Mono", Archivo, monospace`, rowH, width: 640, pad: 10, maxAniso });
    arcU.tArc.value = at.tex;
    const A = new Float32Array(arcN * 4), I = new Float32Array(arcN), UV = new Float32Array(arcN * 4);
    for (let i = 0; i < arcN; i++) {
      A.set([(i / arcN) * TAU * 3.25, 9.2, zS[6] - 16 - (i / arcN) * (LEN[6] - 30), 0], i * 4); I[i] = i;
      UV.set([at.rows[i].u1, at.rows[i].v0, at.rows[i].v1, at.rows[i].aspect], i * 4);
    }
    const g = instanced(THREE, new THREE.BoxGeometry(3.3, 4.5, 0.12), arcN, { aA: { array: A, size: 4 }, aIdx: { array: I, size: 1 }, aUv: { array: UV, size: 4 } });
    const slabs = new THREE.Mesh(g, mat({ light: true, uniforms: arcU,
      vs: `attribute vec4 aA; attribute float aIdx; attribute vec4 aUv;
uniform float uOpen; uniform float uOpenK; uniform vec3 uOpenAt; uniform vec3 uCamR; uniform vec3 uCamU; uniform vec3 uCamF;
varying vec3 vW; varying vec3 vO; varying float vIdx; varying vec4 vUvR; varying float vSel;
void main(){
  float a = aA.x + uTime * 0.04;
  vec3 c = vec3(cos(a) * aA.y, 5.6 + sin(a) * aA.y * 0.62, aA.z);
  mat3 R = rotAxis(vec3(0.0, 0.0, 1.0), a + 1.5708) * rotAxis(vec3(1.0, 0.0, 0.0), 0.25 * sin(uTime * 0.5 + aIdx));
  // the record that is open in the list leaves the tunnel and turns to face the reader
  float sel = (1.0 - step(0.5, abs(aIdx - uOpen))) * uOpenK;
  float e = sel * sel * (3.0 - 2.0 * sel);
  mat3 Rc = mat3(uCamR, uCamU, -uCamF) * rotAxis(vec3(0.0, 1.0, 0.0), -0.36 + 0.1 * sin(uTime * 0.7));
  vec3 held = cameraPosition + uCamR * uOpenAt.x + uCamU * uOpenAt.y + uCamF * uOpenAt.z;
  vec4 w = modelMatrix * vec4(mix(R * position, Rc * position, e) + mix(c, held, e), 1.0);
  vW = w.xyz; vO = position; vIdx = aIdx; vUvR = aUv; vSel = e;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
      fs: `uniform float uActive; uniform sampler2D tArc; varying vec3 vW; varying vec3 vO; varying float vIdx; varying vec4 vUvR; varying float vSel;
void main(){
  vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
  vec3 c = shade(vW, N, vec3(0.42, 0.44, 0.48), 0.4, 0.9);
  float rowL = step(0.72, fract(vO.y * 2.6 + 0.2)) * step(abs(vO.x), 1.25) * step(-1.9, vO.y) * step(vO.y, 0.95);
  float edge = step(1.56, abs(vO.x)) + step(2.16, abs(vO.y));
  float on = max(exp(-pow(vIdx - uActive, 2.0) * 0.6), vSel * 0.36);
  // the record's number and period, on the front face
  vec2 tp = vec2((vO.x + 1.3) / (0.34 * vUvR.w), (vO.y - 1.4) / 0.34);
  float inside = step(0.0, tp.x) * step(tp.x, 1.0) * step(0.0, tp.y) * step(tp.y, 1.0) * step(0.05, vO.z);
  float ink = texture2D(tArc, vec2(clamp(tp.x, 0.0, 1.0) * vUvR.x, mix(vUvR.y, vUvR.z, clamp(tp.y, 0.0, 1.0)))).r * inside;
  c += mix(MINT, LIME, on) * (rowL * 0.2 + edge * 0.8 + ink * 1.5) * (0.42 + on * 2.6);
  c = mix(c, uFogColor, fogAmt(length(vW - cameraPosition), 1.0));
  gl_FragColor = vec4(c, 1.0);
}` }));
    track(slabs, 5.5, 7.6);
  }

  /* ------------------------------------------------------------ S8 · the exit portal */
  const portal = new THREE.Group(); portal.position.set(0, 6.2, zS[9] - 30); scene.add(portal); groups.push({ obj: portal, u0: 6.8, u1: 10 });
  {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(9.5, 0.32, 10, 160), metalMat([0.55, 0.57, 0.6], 0.3, 1.0));
    const nring = new THREE.Mesh(new THREE.TorusGeometry(9.05, 0.07, 6, 200), neonMat([0.78, 1.0, 0.24], 2.6));
    const disc = new THREE.Mesh(new THREE.CircleGeometry(9.0, 96), mat(Object.assign({ noise: true, side: THREE.DoubleSide,
      vs: `varying vec3 vW; varying vec2 vP; void main(){ vP = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      uniforms: { uDim: { value: 1 } },
      fs: `uniform float uDim; varying vec3 vW; varying vec2 vP;
void main(){
  float r = length(vP) / 9.0, a = atan(vP.y, vP.x);
  float sw = snoise(vec3(cos(a) * 1.6 + r * 3.0, sin(a) * 1.6, r * 5.0 - uTime * 0.55));
  float spokes = pow(0.5 + 0.5 * sin(a * 24.0 + r * 9.0 - uTime * 1.4), 6.0);
  vec3 c = mix(MINT, LIME, 0.5 + 0.5 * sw) * (pow(r, 6.0) * 0.55 * (0.6 + 0.6 * sw) + spokes * 0.05 * r * r);
  c *= (1.0 - fogAmt(length(vW - cameraPosition), 0.5)) * uDim;
  gl_FragColor = vec4(c, 1.0);
}` }, addOpts)));
    [ring, nring, disc].forEach((o) => { o.frustumCulled = false; portal.add(o); });
    portal.userData = { ring, nring, disc };
  }

  /* ------------------------------------------------------------ S7 · stack: the page runs the physics, the chips are drawn here.
     They have a layer and a camera of their own, in which 100 CSS px is one unit, so a chip sits exactly where the page says it is. */
  const CHIP_FOV = 40, CHIP_PX = 100;
  const chipScene = new THREE.Scene(), chipCam = new THREE.PerspectiveCamera(CHIP_FOV, 1, 1, 100);
  const chipU = { uPit: { value: new THREE.Vector4(0, 0, 1 / CHIP_PX, 0) }, tMap: { value: null },
    uPL: { value: new THREE.Vector3(0, 0, 3) }, uPLCol: { value: new THREE.Color(0.8, 1.1, 0.45) } };
  const stk = { n: 0, on: false, fresh: true, feed: null, buf: null, prev: null, rest: null, A: null, T: null, rect: [0, 0, 1, 1], frame: [] };
  const buildStack = (items, feed) => {
    if (stk.n) return stk.buf;
    if (!items || !items.length || typeof feed !== 'function') return null;
    const n = items.length, seg = tier === 'low' ? 7 : 12;
    // a stadium outline, extruded with a chamfer. Every vertex is stored relative to the centre of its own end cap, so one mesh fits any length
    const ring = [];
    for (let h = 0; h < 2; h++) for (let i = 0; i <= seg; i++) { const a = (h ? 0.5 : -0.5) * Math.PI + (i / seg) * Math.PI; ring.push([Math.cos(a), Math.sin(a), h ? -1 : 1]); }
    const R = ring.length, pos = [], side = [], idx = [];
    [[1, 0.84], [0.68, 1], [-0.68, 1], [-1, 0.84]].forEach(([z, k]) => ring.forEach(([x, y, sd]) => { pos.push(x * k, y * k, z); side.push(sd); }));
    for (let l = 0; l < 3; l++) for (let j = 0; j < R; j++) { const a = l * R + j, b = l * R + ((j + 1) % R), c = a + R, d = b + R; idx.push(a, c, b, b, c, d); }
    const cf = pos.length / 3; pos.push(0, 0, 1, 0, 0, -1); side.push(1, 1);
    for (let j = 0; j < R; j++) { const j1 = (j + 1) % R; idx.push(cf, j, j1, cf + 1, 3 * R + j1, 3 * R + j); }
    const base = new THREE.BufferGeometry();
    base.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    base.setAttribute('aSide', new THREE.BufferAttribute(new Float32Array(side), 1));
    base.setIndex(idx);
    const rowH = Math.max(40, Math.min(96, Math.floor(4096 / n))), fpx = Math.round(rowH * 0.62);
    const at = textAtlas(THREE, items.map((it) => String(it.text)), { font: `700 ${fpx}px Archivo, "Noto Sans KR", sans-serif`, rowH, width: 1024, pad: 12, maxAniso });
    chipU.tMap.value = at.tex;
    const A = new Float32Array(n * 4), T = new Float32Array(n * 4), UV = new Float32Array(n * 3), LS = new Float32Array(n * 2), rr = rng(77);
    stk.rest = new Float32Array(n * 2);
    items.forEach((it, i) => {
      A.set([0, -9999, 0, it.lv === 1 ? 1 : it.lv === 2 ? 2 : 0], i * 4);
      stk.rest[i * 2] = (rr() - 0.5) * 0.16; stk.rest[i * 2 + 1] = (rr() - 0.5) * 0.2;
      T.set([it.w / 2, it.h / 2, stk.rest[i * 2], stk.rest[i * 2 + 1]], i * 4);
      const row = at.rows[i], lh = (it.fs || it.h * 0.45) * (rowH / fpx);
      UV.set([row.u1, row.v0, row.v1], i * 3);
      LS.set([Math.min(lh * row.aspect * 0.5, it.w / 2 - it.h * 0.1), lh * 0.5], i * 2);
    });
    stk.A = new THREE.InstancedBufferAttribute(A, 4); stk.T = new THREE.InstancedBufferAttribute(T, 4);
    stk.A.setUsage(THREE.DynamicDrawUsage); stk.T.setUsage(THREE.DynamicDrawUsage);
    const PLACE = `
  p = rotAxis(vec3(0.0, 0.0, 1.0), -aChip.z) * (rotAxis(vec3(1.0, 0.0, 0.0), aDim.z) * (rotAxis(vec3(0.0, 1.0, 0.0), aDim.w) * p));
  vec3 w = (vec3(uPit.x + aChip.x, uPit.y - aChip.y, 0.0) + p) * uPit.z;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);`;
    const body = new THREE.Mesh(instanced(THREE, base, n, { aChip: stk.A, aDim: stk.T }), mat({ light: true, uniforms: chipU,
      vs: `attribute float aSide; attribute vec4 aChip; attribute vec4 aDim; uniform vec4 uPit; varying vec3 vW; varying float vLv; varying float vZ;
void main(){
  float r = aDim.y;
  vec3 p = vec3(aSide * (aDim.x - r) + position.x * r, position.y * r, position.z * r * 0.5);${PLACE}
  vW = w; vLv = aChip.w; vZ = position.z;
}`,
      fs: `varying vec3 vW; varying float vLv; varying float vZ;
void main(){
  vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
  float l1 = step(0.5, vLv) * step(vLv, 1.5), l2 = step(1.5, vLv);
  vec3 alb = mix(mix(vec3(0.085, 0.092, 0.105), vec3(0.86, 0.85, 0.8), l2), LIME * 0.92, l1);
  vec3 c = shade(vW, N, alb, mix(0.3, 0.42, max(l1, l2)), mix(0.7, 0.0, max(l1, l2)));
  c += alb * (l1 * 0.46 + l2 * 0.5);                                   // the two bright levels carry some light of their own
  float rim = pow(1.0 - max(dot(N, normalize(cameraPosition - vW)), 0.0), 3.0);
  c += mix(MINT, LIME, l1) * rim * (0.08 + 0.3 * (1.0 - max(l1, l2)));
  float bevel = step(0.7, abs(vZ)) * step(abs(vZ), 0.995);               // the chamfer is the outline: it is what makes a dark chip read as a body
  c += mix(mix(vec3(0.42, 0.56, 0.5), vec3(0.5), l2), LIME * 0.5, l1) * bevel;
  gl_FragColor = vec4(c, 1.0);
}` }));
    const text = new THREE.Mesh(instanced(THREE, new THREE.PlaneGeometry(2, 2), n, { aChip: stk.A, aDim: stk.T, aUv: { array: UV, size: 3 }, aLs: { array: LS, size: 2 } }), mat({ uniforms: chipU, transparent: true, depthWrite: false,
      vs: `attribute vec4 aChip; attribute vec4 aDim; attribute vec3 aUv; attribute vec2 aLs; uniform vec4 uPit; varying vec2 vUv; varying float vLv;
void main(){
  vec3 p = vec3(position.xy * aLs, aDim.y * 0.5 + 0.9);${PLACE}
  vUv = vec2(uv.x * aUv.x, mix(aUv.y, aUv.z, uv.y)); vLv = aChip.w;
}`,
      fs: `uniform sampler2D tMap; varying vec2 vUv; varying float vLv;
void main(){
  float a = texture2D(tMap, vUv).r;
  gl_FragColor = vec4(mix(vec3(0.9, 0.93, 0.88), vec3(0.012, 0.014, 0.016), step(0.5, vLv)), a);
}` }));
    text.renderOrder = 2;
    // the pit: a floor with a lit front edge and two faint posts
    const unit = () => new THREE.BoxGeometry(1, 1, 1);
    stk.frame = [new THREE.Mesh(unit(), metalMat([0.3, 0.31, 0.34], 0.3, 1.0)), new THREE.Mesh(unit(), neonMat([0.78, 1.0, 0.24], 1.7)),
      new THREE.Mesh(unit(), neonMat([0.37, 0.95, 0.75], 0.32)), new THREE.Mesh(unit(), neonMat([0.37, 0.95, 0.75], 0.32))];
    [body, text, ...stk.frame].forEach((m) => { m.frustumCulled = false; chipScene.add(m); });
    stk.n = n; stk.feed = feed; stk.buf = new Float32Array(n * 3); stk.prev = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) stk.buf[i * 3 + 1] = -9999;
    try { renderer.setRenderTarget(sceneRT); renderer.compile(chipScene, chipCam); renderer.setRenderTarget(null); } catch (e) { /* compiled on first use */ }
    return stk.buf;
  };
  const drawStack = (dt) => {
    if (!stk.on || !stk.n) return;
    stk.feed(stk.buf, stk.rect);
    const left = stk.rect[0], top = stk.rect[1], pw = stk.rect[2], ph = stk.rect[3];
    if (top > H + 300 || top + ph < -300) return;
    const A = stk.A.array, T = stk.T.array, b = stk.buf, kk = 1 - Math.exp(-dt * 9), inv = stk.fresh ? 0 : 1 / Math.max(dt, 1 / 240);
    for (let i = 0; i < stk.n; i++) {
      const x = b[i * 3], y = b[i * 3 + 1];
      const vx = clamp((x - stk.prev[i * 2]) * inv, -1500, 1500), vy = clamp((y - stk.prev[i * 2 + 1]) * inv, -1500, 1500);
      stk.prev[i * 2] = x; stk.prev[i * 2 + 1] = y;
      A[i * 4] = x; A[i * 4 + 1] = y; A[i * 4 + 2] = b[i * 3 + 2];
      T[i * 4 + 2] += (stk.rest[i * 2] + vy * 0.0004 - T[i * 4 + 2]) * kk;           // a falling chip leans into its fall
      T[i * 4 + 3] += (stk.rest[i * 2 + 1] + vx * 0.0004 - T[i * 4 + 3]) * kk;
    }
    stk.fresh = false; stk.A.needsUpdate = true; stk.T.needsUpdate = true;
    const half = Math.tan((CHIP_FOV * Math.PI) / 360), dist = H / (2 * CHIP_PX * half), hh = dist * half, hw = hh * (W / H);
    const ox = -S.pxS * 1.5, oy = -S.pyS * 0.9;
    chipCam.aspect = W / H; chipCam.near = dist * 0.2; chipCam.far = dist * 4;
    chipCam.position.set(ox, oy, dist); chipCam.updateProjectionMatrix();
    chipCam.projectionMatrix.elements[8] = -ox / hw; chipCam.projectionMatrix.elements[9] = -oy / hh;   // off-axis: the plane of the chips stays put, the depth shifts
    chipCam.updateMatrixWorld();
    const x0 = (left - W / 2) / CHIP_PX, y0 = (H / 2 - top) / CHIP_PX, w = pw / CHIP_PX, h = ph / CHIP_PX;
    chipU.uPit.value.set(left - W / 2, H / 2 - top, 1 / CHIP_PX, 0);
    chipU.uPL.value.set(S.pxS * hw, S.pyS * hh, 2.4);
    const [fl, ed, pl, pr] = stk.frame;
    fl.position.set(x0 + w / 2, y0 - h - 0.08, 0); fl.scale.set(w + 0.4, 0.16, 2.4);
    ed.position.set(x0 + w / 2, y0 - h + 0.012, 1.2); ed.scale.set(w + 0.4, 0.024, 0.024);
    pl.position.set(x0 - 0.2, y0 - h / 2, 0); pl.scale.set(0.016, h, 0.016);
    pr.position.set(x0 + w + 0.2, y0 - h / 2, 0); pr.scale.set(0.016, h, 0.016);
    renderer.autoClear = false; renderer.clearDepth(); renderer.render(chipScene, chipCam); renderer.autoClear = true;
  };

  /* ------------------------------------------------------------ post: bloom mip chain + one composite pass */
  const fsGeo = new THREE.BufferGeometry();
  fsGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const fsMesh = new THREE.Mesh(fsGeo, null); fsMesh.frustumCulled = false;
  const fsScene = new THREE.Scene(); fsScene.add(fsMesh);
  const fsCam = new THREE.Camera();
  const rtOpts = (depth, samples) => ({ type: RT_TYPE, format: THREE.RGBAFormat, depthBuffer: depth, stencilBuffer: false, samples, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  const sceneRT = new THREE.WebGLRenderTarget(4, 4, rtOpts(true, q.samples));
  const mips = []; for (let i = 0; i < q.mips; i++) mips.push(new THREE.WebGLRenderTarget(2, 2, rtOpts(false, 0)));
  const fsMat = (fs, uniforms, extra = {}) => new THREE.ShaderMaterial(Object.assign({ vertexShader: VS_FS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false }, extra));
  const preU = { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 0.95 }, uKnee: { value: 0.55 } };
  const preMat = fsMat(`uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThreshold; uniform float uKnee; varying vec2 vUv;
vec3 pre(vec3 c){ float br = max(c.r, max(c.g, c.b)); float s = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee); s = s * s / (4.0 * uKnee + 1e-4);
  return c * max(s, br - uThreshold) / max(br, 1e-4); }
void main(){
  vec3 a = texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb, b = texture2D(tSrc, vUv + uTexel * vec2(1.0, -1.0)).rgb;
  vec3 c = texture2D(tSrc, vUv + uTexel * vec2(-1.0, 1.0)).rgb, d = texture2D(tSrc, vUv + uTexel * vec2(1.0, 1.0)).rgb;
  vec4 w = 1.0 / (1.0 + vec4(max(a.r, max(a.g, a.b)), max(b.r, max(b.g, b.b)), max(c.r, max(c.g, c.b)), max(d.r, max(d.g, d.b))));
  vec3 avg = (a * w.x + b * w.y + c * w.z + d * w.w) / (w.x + w.y + w.z + w.w);
  gl_FragColor = vec4(min(pre(avg), vec3(24.0)), 1.0);
}`, preU);
  const downU = { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } };
  const downMat = fsMat(`uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
void main(){
  vec3 s = texture2D(tSrc, vUv).rgb * 4.0;
  s += texture2D(tSrc, vUv - uTexel).rgb + texture2D(tSrc, vUv + uTexel).rgb;
  s += texture2D(tSrc, vUv + vec2(uTexel.x, -uTexel.y)).rgb + texture2D(tSrc, vUv - vec2(uTexel.x, -uTexel.y)).rgb;
  gl_FragColor = vec4(s / 8.0, 1.0);
}`, downU);
  const upU = { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uGain: { value: 1 } };
  const upMat = fsMat(`uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uGain; varying vec2 vUv;
void main(){
  vec2 h = uTexel * 0.5;
  vec3 s = texture2D(tSrc, vUv + vec2(-h.x * 2.0, 0.0)).rgb + texture2D(tSrc, vUv + vec2(h.x * 2.0, 0.0)).rgb + texture2D(tSrc, vUv + vec2(0.0, h.y * 2.0)).rgb + texture2D(tSrc, vUv + vec2(0.0, -h.y * 2.0)).rgb;
  s += (texture2D(tSrc, vUv + vec2(-h.x, h.y)).rgb + texture2D(tSrc, vUv + vec2(h.x, h.y)).rgb + texture2D(tSrc, vUv + vec2(h.x, -h.y)).rgb + texture2D(tSrc, vUv + vec2(-h.x, -h.y)).rgb) * 2.0;
  gl_FragColor = vec4(s / 12.0 * uGain, 1.0);
}`, upU, { transparent: true, blending: THREE.AdditiveBlending });
  const outU = { tScene: { value: null }, tBloom: { value: null }, uBloom: { value: q.mips ? 0.85 : 0 }, uVig: { value: 1.25 }, uCA: { value: 0.012 }, uExposure: { value: 1.1 }, uFlash: { value: 0 }, uFade: { value: 0 }, uT: { value: 0 }, uScrim: { value: new THREE.Vector4(0, 0, 0, 0) } };
  const outMat = fsMat(`uniform sampler2D tScene; uniform sampler2D tBloom; uniform float uBloom; uniform float uVig; uniform float uCA; uniform float uExposure; uniform float uFlash; uniform float uFade; uniform float uT; uniform vec4 uScrim;
varying vec2 vUv;
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main(){
  vec2 cc = vUv - 0.5; float r2 = dot(cc, cc);
  #ifdef CA
    vec2 off = cc * r2 * uCA;
    vec3 col = vec3(texture2D(tScene, vUv + off).r, texture2D(tScene, vUv).g, texture2D(tScene, vUv - off).b);
  #else
    vec3 col = texture2D(tScene, vUv).rgb;
  #endif
  #ifdef BLOOM
    col += texture2D(tBloom, vUv).rgb * uBloom;
  #endif
  col += vec3(0.78, 1.0, 0.24) * uFlash;
  col *= 1.0 - clamp(r2 * uVig, 0.0, 0.8);
  // a soft scrim on the side where the page puts its text column
  float sx = uScrim.x > 0.0 ? vUv.x : 1.0 - vUv.x;
  col *= 1.0 - abs(uScrim.x) * (1.0 - smoothstep(0.25, 0.75, sx)) * 0.55;
  col *= uFade;
  col = aces(col * uExposure);
  col = mix(col * 12.92, 1.055 * pow(col, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), col));
  col += (h21(gl_FragCoord.xy + uT) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`, outU, { defines: Object.assign({}, q.ca ? { CA: 1 } : {}, q.mips ? { BLOOM: 1 } : {}) });
  const pass = (m, target) => { fsMesh.material = m; renderer.setRenderTarget(target); renderer.render(fsScene, fsCam); };

  /* ------------------------------------------------------------ size */
  let W = 2, H = 2, PR = 1;
  const resize = () => {
    const cw = Math.max(2, canvas.clientWidth || innerWidth), ch = Math.max(2, canvas.clientHeight || innerHeight);
    let pr = Math.min(window.devicePixelRatio || 1, q.dpr);
    if (cw * ch * pr * pr > q.px) pr = Math.sqrt(q.px / (cw * ch));
    PR = pr; W = cw; H = ch;
    renderer.setPixelRatio(pr); renderer.setSize(cw, ch, false);
    const bw = Math.max(2, Math.round(cw * pr)), bh = Math.max(2, Math.round(ch * pr));
    sceneRT.setSize(bw, bh);
    let mw = bw, mh = bh;
    for (const m of mips) { mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1); m.setSize(mw, mh); }
    camera.aspect = cw / ch;
  };
  resize();

  /* ------------------------------------------------------------ state + frame */
  const S = { u: 0, uS: 0, px: 0, py: 0, pxS: 0, pyS: 0, pk: 0, intro: 0, introT: -1, speed: 0, alive: true, lost: false, act: 0, work: -1, arc: -1, lab: -1, arcOpen: -1 };
  const key = new Float32Array(7), tgt = new THREE.Vector3(), ray = new THREE.Vector3();
  const info = { tier, z: 0, dpr: PR, calls: 0, tris: 0 };
  let last = 0, slow = 0, frames = 0, guardOn = false, arcSel = -1, warming = false;
  const onLost = (e) => { e.preventDefault(); S.lost = true; document.documentElement.classList.remove('gl-on'); };
  const onRestored = () => { S.lost = false; resize(); document.documentElement.classList.add('gl-on'); };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  const degrade = () => {
    // one direction only: first resolution, then the glow
    if (q.dpr > 1.05) { q = Object.assign({}, q, { dpr: Math.max(1, q.dpr * 0.8), px: q.px * 0.7 }); resize(); info.dpr = PR; return; }
    if (outU.uBloom.value > 0) { outU.uBloom.value = 0; mips.length = 0; info.tier = 'low'; }
  };

  function frame(dt) {
    if (!S.alive || S.lost || document.hidden) return;
    dt = Math.min(dt, 0.05);
    const t = (SH.uTime.value += dt);
    if (guardOn && S.intro >= 1) {                   // quality guard: only after the intro, only while visible
      frames++; if (dt > 0.028) slow++;
      if (frames >= 90) { if (slow / frames > 0.25) degrade(); frames = 0; slow = 0; }
    }
    if (S.introT >= 0) { S.introT += dt; S.intro = clamp(S.introT / 2.8, 0, 1); }
    const e = easeOut(S.intro);
    const k = 1 - Math.exp(-dt * 6.5);
    const prev = S.uS; S.uS += (S.u - S.uS) * k; if (Math.abs(S.u - S.uS) < 1e-5) S.uS = S.u;
    S.speed += (Math.abs(S.uS - prev) / Math.max(dt, 1e-3) - S.speed) * 0.1;
    S.pxS += (S.px - S.pxS) * (1 - Math.exp(-dt * 4)); S.pyS += (S.py - S.pyS) * (1 - Math.exp(-dt * 4));
    S.pk += ((S.pointerOn ? 1 : 0) - S.pk) * (1 - Math.exp(-dt * 3));
    const u = S.uS;

    /* camera */
    sampleKeys(u, key);
    if (pipeRange) {                                   // inside the pinned pipeline stage the camera flies low along the stream
      const pw = sstep(pipeRange[0] - 0.05, pipeRange[0] + 0.015, u) * (1 - sstep(pipeRange[1] - 0.01, pipeRange[1] + 0.07, u));
      key[2] = lerp(key[2], 6.2, pw); key[4] = lerp(key[4], -2.6, pw); key[5] = lerp(key[5], 0, pw); key[6] = lerp(key[6], 54, pw);
    }
    const cz = camZ(u) + (1 - e) * 22;
    const lens = mobile ? 0 : key[5];
    const fov = key[6] + (mobile ? 14 : 0) + (1 - e) * 16 + Math.min(S.speed * 2.2, 5);
    camera.position.set(key[1] + S.pxS * 0.9, key[2] + S.pyS * 0.45 + (1 - e) * 3.5, cz);
    tgt.set(key[1] + key[3] - S.pxS * 0.6, key[2] + key[4] - S.pyS * 0.3, cz - 22);
    camera.lookAt(tgt);
    camera.rotation.z += -S.pxS * 0.012;
    if (Math.abs(camera.fov - fov) > 1e-3) camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8] = -lens;                       // lens shift: the vanishing point moves off centre, the flight stays straight
    camera.projectionMatrix.elements[9] = 0;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
    outU.uScrim.value.x += ((mobile ? 0 : clamp(lens * 2.2, -1, 1)) - outU.uScrim.value.x) * k;
    sky.position.copy(camera.position);
    floor.position.set(0, 0, Math.round((cz - 150) / cellZ) * cellZ);
    info.z = cz;

    /* pointer on the ground */
    ray.set(S.pxS, S.pyS, 0.5).unproject(camera).sub(camera.position).normalize();
    if (ray.y < -0.02) { const d = -camera.position.y / ray.y; UF.uPointer.value.set(camera.position.x + ray.x * d, camera.position.z + ray.z * d, 0, S.pk * (d < 90 ? 1 : 0)); } else UF.uPointer.value.w = 0;

    /* visibility by range */
    for (const g of groups) g.obj.visible = warming || (u >= g.u0 && u <= g.u1);

    /* S0 core */
    if (core.visible) {
      const hp = clamp(u, 0, 1), open = sstep(0.1, 0.5, hp);
      coreU.uOpen.value = open; coreU.uIntro.value = e;
      brackets.forEach((b, i) => {
        const sgn = i ? 1 : -1;
        b.position.x = sgn * (3.15 + open * 6.5 + (1 - e) * 26);
        b.rotation.y = sgn * (open * 1.0 + (1 - e) * 1.6) + S.pxS * 0.1;
        b.rotation.x = -S.pyS * 0.06; b.position.y = Math.sin(t * 0.7 + i) * 0.08;
      });
      const os = e * (1 - sstep(0.16, 0.5, hp) * 0.82);
      orb.scale.setScalar(Math.max(os, 0.001)); orbU.uAmp.value = 1 + S.pk * 0.5 + S.speed * 0.6; orbU.uHeat.value = 0.6 + e * 0.4 + open * 0.6;
      orb.rotation.y = t * 0.2;
      const rs = e * (1 + sstep(0.12, 0.5, hp) * 2.1);
      rings.forEach((r, i) => { r.scale.setScalar(Math.max(rs, 0.001)); r.rotation.set(r.userData.rot[0] + t * r.userData.sp, r.userData.rot[1] + t * r.userData.sp * 0.7, r.userData.rot[2] + S.pxS * 0.3); });
      core.rotation.y = S.pxS * 0.12; core.rotation.x = -S.pyS * 0.06;
      UF.uCore.value.z = e * (1 - open * 0.6);
      SH.uPLCol.value.setRGB(1.6 * e, 2.4 * e, 0.7 * e);
    }
    SH.uPL.value.copy(CORE);
    if (u > 1.2) { SH.uPL.value.set(camera.position.x, camera.position.y + 1.5, cz - 14); SH.uPLCol.value.setRGB(0.5, 0.75, 0.35); }

    /* S2 gates: the gate ahead of the camera is the active one */
    let act = NG - 1;
    if (expEnds) { for (let i = 0; i < expEnds.length; i++) if (S.u < expEnds[i]) { act = i; break; } }
    else for (let i = 0; i < NG; i++) if (gateP[i * 3 + 2] < cz - 0.5) { act = i; break; }
    S.act += (act - S.act) * (1 - Math.exp(-dt * 7));
    expU.uActive.value = S.act;
    if (typeof signU !== 'undefined') signU.uActive.value = u;

    /* S3 pipeline: the ring the camera is about to pass lights up */
    pipeU.uFlow.value += (clamp(((ringZ[0] - cz) / Math.max(1, ringZ[0] - ringZ[4])) * 4 + 0.45, -1, 5) - pipeU.uFlow.value) * k;
    pipeLabelU.uActive.value = pipeU.uFlow.value;

    /* S4 sculptures */
    for (const m of modules) {
      if (!m.visible) continue;
      const d = m.userData, near = Math.exp(-Math.pow((m.position.z - (cz - 17)) / 22, 2));
      // the pointer reaches the sculpture itself: its side of the screen has no text over it
      ray.set(m.position.x, 5.7 * modK, m.position.z).project(camera);
      const hov = S.pointerOn && ray.z < 1 ? Math.exp(-(Math.pow((ray.x - S.px) * (W / H), 2) + Math.pow(ray.y - S.py, 2)) * 7) : 0;
      d.hov = (d.hov || 0) + (Math.max(hov, d.k === S.work ? 1 : 0) - (d.hov || 0)) * k;
      const on = d.hov;
      d.upd(t + d.k * 3.1);
      d.inner.position.y = 5.7 + Math.sin(t * 0.8 + d.k) * 0.3;
      d.inner.scale.setScalar(0.85 + near * 0.3 + on * 0.16); d.inner.rotation.y += on * dt * 0.9;
      d.ped.scale.setScalar(1 + 0.04 * Math.sin(t * 2 + d.k) + on * 0.1); d.ped2.rotation.z = t * 0.1;
    }

    /* S6 archive, S8 portal */
    arcU.uActive.value += (S.arc - arcU.uActive.value) * k;
    if (S.arcOpen !== arcSel) {                         // put the old record back before the next one comes out
      arcU.uOpenK.value -= arcU.uOpenK.value * Math.min(1, dt * 10);
      if (arcU.uOpenK.value < 0.04) { arcSel = S.arcOpen; arcU.uOpen.value = arcSel; }
    } else arcU.uOpenK.value += ((arcSel >= 0 ? 1 : 0) - arcU.uOpenK.value) * (1 - Math.exp(-dt * 4.5));
    { const m = camera.matrixWorld.elements; arcU.uCamR.value.set(m[0], m[1], m[2]); arcU.uCamU.value.set(m[4], m[5], m[6]); arcU.uCamF.value.set(-m[8], -m[9], -m[10]); }
    if (S.lab >= 0) labU.uLab.value = S.lab;
    labU.uLabK.value += ((S.lab >= 0 ? 1 : 0) - labU.uLabK.value) * k;
    if (portal.visible) {
      const pd = portal.userData, arrive = sstep(7.7, 8.5, u);
      pd.nring.rotation.z = t * 0.15; pd.ring.rotation.z = -t * 0.05;
      pd.nring.material.uniforms.uGain.value = lerp(2.6, 1.05, arrive); pd.disc.material.uniforms.uDim.value = lerp(1, 0.4, arrive);
    }

    dustU.uPx.value = (H * PR * 0.5) / Math.tan((camera.fov * Math.PI) / 360);
    outU.uFade.value = clamp(S.intro * 2.2, 0, 1);
    outU.uExposure.value = 1.1 * (mobile ? lerp(1, 0.58, sstep(0.45, 1.0, u) * (1 - sstep(6.85, 7.15, u))) : 1);
    outU.uFlash.value = Math.max(0, 0.16 * Math.exp(-Math.pow((u - 0.52) / 0.07, 2)) * e);
    outU.uT.value = (t * 60) % 512;
    outU.uCA.value = 0.012 + Math.min(S.speed * 0.02, 0.03);

    /* render: scene (linear HDR) → bloom chain → composite with tone mapping and the sRGB transfer */
    renderer.setRenderTarget(sceneRT); renderer.clear(); renderer.render(scene, camera);
    info.calls = renderer.info.render.calls; info.tris = renderer.info.render.triangles;
    drawStack(dt);
    if (mips.length && outU.uBloom.value > 0) {
      preU.tSrc.value = sceneRT.texture; preU.uTexel.value.set(0.5 / sceneRT.width, 0.5 / sceneRT.height);
      pass(preMat, mips[0]);
      for (let i = 1; i < mips.length; i++) { downU.tSrc.value = mips[i - 1].texture; downU.uTexel.value.set(1 / mips[i - 1].width, 1 / mips[i - 1].height); pass(downMat, mips[i]); }
      for (let i = mips.length - 2; i >= 0; i--) { upU.tSrc.value = mips[i + 1].texture; upU.uTexel.value.set(1 / mips[i + 1].width, 1 / mips[i + 1].height); upU.uGain.value = 0.92; pass(upMat, mips[i]); }
      outU.tBloom.value = mips[0].texture;
    }
    outU.tScene.value = sceneRT.texture;
    pass(outMat, null);
  }

  /* compile and upload everything up front, against the target the scene is really drawn into. The program key includes the
     output colour space, so compiling against the canvas would only compile each shader a second time on first sight. */
  const warm = async () => {
    for (const g of groups) g.obj.visible = true;
    renderer.setRenderTarget(sceneRT);
    try {
      if (renderer.compileAsync) await Promise.race([renderer.compileAsync(scene, camera), new Promise((r) => setTimeout(r, 2500))]);
      else renderer.compile(scene, camera);
    } catch (e) { /* the first frames compile on demand instead */ }
    renderer.setRenderTarget(null);
    // one throw-away frame of the whole world: buffers and textures reach the GPU now, not at the first sight of each station
    const t0 = performance.now();
    const culled = [];
    scene.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
    warming = true;
    try { frame(1 / 60); } catch (e) { /* the stations upload as they come into view instead */ }
    warming = false;
    for (const o of culled) o.frustumCulled = true;
    info.warm = Math.round(performance.now() - t0);
  };
  await warm();

  return {
    info,
    state: S,
    frame,
    resize: () => { resize(); info.dpr = PR; },
    setAnchors(a) {
      if (a.exp && a.exp.length) { expEnds = a.exp.slice(0, NG); placeGates(expEnds); }
      if (a.pipe) { pipeRange = a.pipeSticky ? a.pipe : null; placePipe(a.pipe[0], a.pipe[1]); }
      if (a.work && a.work.length) placeModules(a.work);
      if (a.lab && a.lab.length && placeLab) placeLab(a.lab);
    },
    pointer(x, y, on) { S.px = clamp(x, -1, 1); S.py = clamp(y, -1, 1); S.pointerOn = on !== false; },
    intro() { if (S.introT < 0) S.introT = 0; },
    skipIntro() { S.introT = 99; S.intro = 1; },
    guard(on) { guardOn = !!on; },
    stack: { init: buildStack, show(on) { on = !!on; if (on && !stk.on) stk.fresh = true; stk.on = on; } },
    dispose() {
      S.alive = false;
      canvas.removeEventListener('webglcontextlost', onLost); canvas.removeEventListener('webglcontextrestored', onRestored);
      [scene, chipScene].forEach((sc) => sc.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        const m = o.material;
        if (m) { for (const u of Object.values(m.uniforms || {})) if (u && u.value && u.value.isTexture) u.value.dispose(); m.dispose(); }
      }));
      sceneRT.dispose(); mips.forEach((m) => m.dispose()); renderer.dispose();
    }
  };
}
