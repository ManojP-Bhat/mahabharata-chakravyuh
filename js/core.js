/* ============================================================
   MAHABHARATA: THE CHAKRAVYUH — core namespace & utilities
   ============================================================ */
'use strict';
THREE.ColorManagement.legacyMode = false;

const PI = Math.PI, TAU = Math.PI * 2;

const U = {
  clamp: (v, a, b) => v < a ? a : v > b ? b : v,
  lerp: (a, b, t) => a + (b - a) * t,
  rand: (a, b) => a + Math.random() * (b - a),
  randi: (a, b) => Math.floor(a + Math.random() * (b - a + 1)),
  pick: arr => arr[Math.floor(Math.random() * arr.length)],
  chance: p => Math.random() < p,
  damp: (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt)),
  angDiff(a, b) { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; },
  dampAngle(a, b, l, dt) { return a + U.angDiff(a, b) * (1 - Math.exp(-l * dt)); },
  smooth: t => t * t * (3 - 2 * t),
  dist2D: (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
  v3: (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  // display-space rgb triple from hex (for raw shaders)
  rgb: hex => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255],
  hash(x, y) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  },
  noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const a = U.hash(xi, yi), b = U.hash(xi + 1, yi), c = U.hash(xi, yi + 1), d = U.hash(xi + 1, yi + 1);
    const u = U.smooth(xf), v = U.smooth(yf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  },
  fbm(x, y, oct = 4) {
    let s = 0, amp = 0.5, f = 1;
    for (let i = 0; i < oct; i++) { s += amp * U.noise(x * f, y * f); f *= 2; amp *= 0.5; }
    return s;
  },
  canvasTex(w, h, draw, repeat) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
    t.anisotropy = 4;
    return t;
  },
  // Formats seconds as m:ss
  fmtTime(s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); },
  // merge simple geometries (each with a color) into one non-indexed geometry with vertex colors
  mergeColored(list) {
    let total = 0;
    const parts = list.map(({ geo, color, matrix }) => {
      let g = geo.index ? geo.toNonIndexed() : geo.clone();
      if (matrix) g.applyMatrix4(matrix);
      total += g.attributes.position.count;
      return { g, c: new THREE.Color(color) };
    });
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
    let o = 0;
    for (const { g, c } of parts) {
      const p = g.attributes.position.array, n = g.attributes.normal.array;
      pos.set(p, o * 3); nor.set(n, o * 3);
      for (let i = 0; i < g.attributes.position.count; i++) { col[(o + i) * 3] = c.r; col[(o + i) * 3 + 1] = c.g; col[(o + i) * 3 + 2] = c.b; }
      o += g.attributes.position.count;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return out;
  },
  mat(m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
    return (m || new THREE.Matrix4()).compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
  }
};

/* ---------------- global game state ---------------- */
const G = {
  scene: null, camera: null, renderer: null,
  dt: 0, time: 0, timeScale: 1, slowmoT: 0,
  state: 'loading',          // loading | menu | cinematic | playing | paused | victory | defeat
  mode: null,                // story | training | survival | boss
  player: null, chariot: null,
  units: [],                 // all characters (allies + enemies, not player)
  entities: [],              // all hittable things (units, dummies, drums, player)
  projectiles: [], pickups: [], hazards: [],
  shake: 0,
  combatHeat: 0,             // 0..1 battle intensity (drives music)
  isTouch: /touch=1/.test(location.search) || (!/touch=0/.test(location.search) && (('ontouchstart' in window) || navigator.maxTouchPoints > 0)),
  settings: { sens: 1, aimAssist: true, voice: true, quality: 'high', volume: 0.8, music: 0.6, invertY: false, subtitles: true },
  stats: null,
  _ev: {},
  on(n, f) { (this._ev[n] = this._ev[n] || []).push(f); },
  emit(n, a) { (this._ev[n] || []).forEach(f => f(a)); },
  resetStats() {
    this.stats = { kills: 0, headshots: 0, shots: 0, hits: 0, astras: 0, dmgDealt: 0, dmgTaken: 0,
      time: 0, combo: 0, maxCombo: 0, comboT: 0, score: 0, chakraKills: 0, deaths: 0, dodges: 0 };
  },
  slowmo(scale, dur) { this.timeScale = scale; this.slowmoT = dur; }
};

try { Object.assign(G.settings, JSON.parse(localStorage.getItem('chakravyuh_settings') || '{}')); } catch (e) { }
// phones & small tablets get a tuned renderer (resolution, shadows, foliage density)
G.mobile = G.isTouch && Math.min(screen.width, screen.height) <= 900;
// Auto-landscape: on a phone held upright the whole game is drawn rotated 90deg so it
// always fills the screen horizontally (no need to turn the phone).
G.rot = false;
G.viewW = () => G.rot ? innerHeight : innerWidth;
G.viewH = () => G.rot ? innerWidth : innerHeight;
G.toGame = (x, y) => G.rot ? { x: y, y: innerWidth - x } : { x, y };
G.updateRot = () => {
  const r = G.isTouch && innerHeight > innerWidth * 1.05 && !/norot=1/.test(location.search);
  G.rot = r;
  const b = document.body; b.classList.toggle('rot', r);
  b.style.width = r ? innerHeight + 'px' : ''; b.style.height = r ? innerWidth + 'px' : '';
  return r;
};
G.buzz = ms => { try { if (G.isTouch && navigator.vibrate) navigator.vibrate(ms); } catch (e) { } };
G.saveSettings = () => { try { localStorage.setItem('chakravyuh_settings', JSON.stringify(G.settings)); } catch (e) { } };

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
