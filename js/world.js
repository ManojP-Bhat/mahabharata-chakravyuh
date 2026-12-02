/* ============================================================
   WORLD: Kurukshetra terrain, Chakravyuha rings of warriors,
   gates, camps, chariots, banners, sky & dynamic weather.
   ============================================================ */
'use strict';
const World = {
  SIZE: 640, SEG: 220,
  // ring index 0 = outer. gate = angle (atan2(x,z)) of the opening
  RINGS: [
    { R: 95, gate: 0.0, name: 'Outer Ring' },
    { R: 68, gate: 2.2, name: 'Defensive Ring' },
    { R: 44, gate: -2.0, name: 'Inner Formation' },
    { R: 22, gate: 0.7, name: 'The Core' }
  ],
  WALL_T: 2.0, GATE_HW: 3.6, WALL_H: 3.4,
  obstacles: [], gates: [], flags: [], torches: [], heights: null,
  campPos: new THREE.Vector3(0, 0, 150),

  posAt(ang, r, out = new THREE.Vector3()) { out.set(Math.sin(ang) * r, 0, Math.cos(ang) * r); out.y = this.heightAt(out.x, out.z); return out; },
  angleOf(p) { return Math.atan2(p.x, p.z); },
  bandOf(p) { const r = Math.hypot(p.x, p.z); for (let i = 0; i < 4; i++) if (r > this.RINGS[i].R) return i; return 4; },

  rawHeight(x, z) {
    const r = Math.hypot(x, z);
    let h = (U.fbm(x * 0.05 + 10, z * 0.05 + 10, 3) - 0.5) * 0.7;
    const hill = U.smooth(U.clamp((r - 135) / 160, 0, 1));
    h += hill * (U.fbm(x * 0.012, z * 0.012, 4) * 34 - 4);
    if (r < 12) h += 0.7 * U.smooth(U.clamp((12 - r) / 1.5, 0, 1)); // core dais
    const lf = Valley.lakeFactor(x, z);
    if (lf < 2.2) { const k = U.smooth(U.clamp((2.2 - lf) / 1.3, 0, 1)); h = U.lerp(h, -2.6, k); }
    if (Valley.inCampZone(x, z)) h *= 0.5;
    return h;
  },
  heightAt(x, z) {
    if (!this.heights) return this.rawHeight(x, z);
    const n = this.SEG, s = this.SIZE;
    const gx = (x / s + 0.5) * n, gz = (z / s + 0.5) * n;
    const ix = U.clamp(Math.floor(gx), 0, n - 1), iz = U.clamp(Math.floor(gz), 0, n - 1);
    const fx = U.clamp(gx - ix, 0, 1), fz = U.clamp(gz - iz, 0, 1), H = this.heights, w = n + 1;
    const a = H[iz * w + ix], b = H[iz * w + ix + 1], c = H[(iz + 1) * w + ix], d = H[(iz + 1) * w + ix + 1];
    return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  },

  gateOpenAt(i) { return this.gates[i] ? this.gates[i].open : true; },
  // push a circle at pos out of walls/obstacles
  collide(pos, rad) {
    const d = Math.hypot(pos.x, pos.z);
    for (let i = 0; i < 4; i++) {
      const R = this.RINGS[i].R, ht = this.WALL_T / 2 + rad;
      if (Math.abs(d - R) < ht) {
        const ang = Math.atan2(pos.x, pos.z);
        const off = Math.abs(U.angDiff(ang, this.RINGS[i].gate)) * R;
        if (this.gateOpenAt(i) && off < this.GATE_HW - rad) continue;
        const nr = d > R ? R + ht : R - ht;
        pos.x *= nr / d; pos.z *= nr / d;
      }
    }
    for (const o of this.obstacles) {
      if (o.off) continue;
      const dx = pos.x - o.x, dz = pos.z - o.z, dd = Math.hypot(dx, dz), m = o.r + rad;
      if (dd < m && dd > 1e-4) { pos.x = o.x + dx / dd * m; pos.z = o.z + dz / dd * m; }
    }
    const rr = Math.hypot(pos.x, pos.z);
    if (rr > 235) { pos.x *= 235 / rr; pos.z *= 235 / rr; }
  },
  // is this point inside solid geometry? (projectiles / camera)
  solidAt(p) {
    const gh = this.heightAt(p.x, p.z);
    if (p.y < gh) return 'ground';
    const d = Math.hypot(p.x, p.z);
    if (p.y < gh + this.WALL_H) for (let i = 0; i < 4; i++) {
      const R = this.RINGS[i].R;
      if (Math.abs(d - R) < this.WALL_T / 2) {
        const off = Math.abs(U.angDiff(Math.atan2(p.x, p.z), this.RINGS[i].gate)) * R;
        if (this.gateOpenAt(i) && off < this.GATE_HW) continue;
        return off < this.GATE_HW ? 'gate' : 'wall';
      }
    }
    for (const o of this.obstacles) {
      if (o.off) continue;
      if (p.y < gh + o.h && (p.x - o.x) ** 2 + (p.z - o.z) ** 2 < o.r * o.r) return o.mat || 'wood';
    }
    return null;
  },

  /* ---------------------------------------------------------- */
  build(scene) {
    this.scene = scene;
    this.buildSky(scene);
    this.buildLights(scene);
    this.buildTerrain(scene);
    this.buildRings(scene);
    this.buildGates(scene);
    this.buildCamp(scene);
    this.buildCore(scene);
    this.buildProps(scene);
    Valley.build(scene);
    this.buildDistant(scene);
    this.buildBarricade(scene);
    Weather.init();
  },

  buildSky(scene) {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        top: { value: new THREE.Vector3(.2, .3, .5) }, hor: { value: new THREE.Vector3(.9, .6, .4) }, bot: { value: new THREE.Vector3(.5, .4, .3) },
        sunDir: { value: new THREE.Vector3(0.5, 0.2, -0.8).normalize() }, sunCol: { value: new THREE.Vector3(1, .8, .5) },
        cloud: { value: 0.4 }, cloudCol: { value: new THREE.Vector3(.6, .5, .45) }, time: { value: 0 }, flash: { value: 0 }, sunVis: { value: 1 }, lin: { value: Post.enabled ? 1 : 0 }
      },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }`,
      fragmentShader: `varying vec3 vDir; uniform vec3 top,hor,bot,sunDir,sunCol,cloudCol; uniform float cloud,time,flash,sunVis,lin;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*n(p); p*=2.03; a*=.5; } return s; }
        void main(){
          vec3 d = normalize(vDir); float y = d.y;
          vec3 c = y > 0. ? mix(hor, top, pow(clamp(y,0.,1.), 0.55)) : mix(hor, bot, clamp(-y*4.,0.,1.));
          float sd = max(dot(d, sunDir), 0.);
          c += sunCol * (pow(sd, 900.) * 6. * sunVis + pow(sd, 40.) * .35 * sunVis + pow(sd, 6.) * .18);
          if (y > 0.) {
            vec2 uv = d.xz / (y + .12) * 1.6 + vec2(time*.004, time*.002);
            float cl = smoothstep(.5 - cloud*.3, .85, fbm(uv)) * (.75 + .25 * fbm(uv * 3.1 + 7.));
            vec3 cc = cloudCol * (.75 + .5*pow(sd,4.)) + sunCol*pow(sd,8.)*.5*sunVis;
            c = mix(c, cc, cl * cloud * smoothstep(0.,.25,y));
          }
          c += vec3(.8,.85,1.) * flash * smoothstep(-.1,.4,y);
          if (lin > .5) { c = pow(max(c, vec3(0.)), vec3(2.2)); c += sunCol * pow(sd, 1400.) * 14. * sunVis; }
          gl_FragColor = vec4(c, 1.);
        }`
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), mat);
    this.sky.frustumCulled = false; this.sky.renderOrder = -1;
    scene.add(this.sky);
    scene.fog = new THREE.FogExp2(0xc09070, 0.006);
  },

  buildLights(scene) {
    this.hemi = new THREE.HemisphereLight(0xffe2c0, 0x5a4030, 0.7); scene.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight(0xffd8a8, 2.4);
    sun.castShadow = G.settings.quality !== 'low';
    sun.shadow.mapSize.set(G.mobile ? 1024 : 2048, G.mobile ? 1024 : 2048);
    const sc = sun.shadow.camera; sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 1; sc.far = 260;
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
    scene.add(sun, sun.target);
    this.amb = new THREE.AmbientLight(0x404050, 0.25); scene.add(this.amb);
  },

  buildTerrain(scene) {
    const n = this.SEG, s = this.SIZE;
    const geo = new THREE.PlaneGeometry(s, s, n, n); geo.rotateX(-PI / 2);
    const pos = geo.attributes.position, cnt = pos.count;
    this.heights = null;
    const H = new Float32Array(cnt);
    // spiral path through the vyuha
    const path = [];
    for (let z = 175; z >= 95; z -= 2) path.push([0, z]);
    const arc = (r, a0, a1) => { const steps = Math.ceil(Math.abs(a1 - a0) * r / 2); for (let i = 0; i <= steps; i++) { const a = a0 + (a1 - a0) * i / steps; path.push([Math.sin(a) * r, Math.cos(a) * r]); } };
    const rad = (r0, r1, a) => { for (let r = r0; r >= r1; r -= 2) path.push([Math.sin(a) * r, Math.cos(a) * r]); };
    rad(95, 81, 0); arc(81, 0, 2.2); rad(81, 56, 2.2); arc(56, 2.2, 4.283); rad(56, 33, 4.283); arc(33, 4.283, 6.983); rad(33, 0, 0.7);
    this.path = path;
    const col = new Float32Array(cnt * 3), c = new THREE.Color();
    const cDust = new THREE.Color(0xa6845c), cDry = new THREE.Color(0x8c7444), cGrass = new THREE.Color(0x58802c), cLush = new THREE.Color(0x3f6e24), cSand = new THREE.Color(0xc8b48a), cPath = new THREE.Color(0x6b4d33), cRock = new THREE.Color(0x6e6258), cStone = new THREE.Color(0x8a7c6a);
    for (let i = 0; i < cnt; i++) {
      const x = pos.getX(i), z = pos.getZ(i), h = this.rawHeight(x, z);
      pos.setY(i, h); H[i] = h;
      const r = Math.hypot(x, z), nz = U.fbm(x * 0.08, z * 0.08, 3);
      c.copy(cDust).lerp(cDry, nz * 0.9);
      const gk = U.smooth(U.clamp((r - 92) / 22, 0, 1));
      if (gk > 0) { c.lerp(cGrass, gk * 0.92); c.lerp(cLush, gk * U.clamp(U.fbm(x * 0.03 + 7, z * 0.03, 3) * 1.4 - 0.3, 0, 1)); }
      else c.lerp(cGrass, U.clamp(U.fbm(x * 0.06 + 3, z * 0.06, 3) - 0.55, 0, 1) * 0.8);
      const lf = Valley.lakeFactor(x, z); if (lf < 2.4) c.lerp(cSand, U.clamp((2.4 - lf) / 1.2, 0, 1) * 0.8);
      if (h > 14) c.lerp(cRock, U.clamp((h - 14) / 14, 0, 0.6));
      if (r < 12) c.lerp(cStone, U.clamp((12 - r) / 1.2, 0, 1));
      // path
      if (r < 180) {
        let md = 99; for (let k = 0; k < path.length; k += 1) { const dx = path[k][0] - x, dz = path[k][1] - z, dd = dx * dx + dz * dz; if (dd < md) md = dd; }
        md = Math.sqrt(md); if (md < 4) c.lerp(cPath, (1 - md / 4) * 0.65);
      }
      const v = 0.85 + U.hash(i, 7) * 0.2; c.multiplyScalar(v);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    this.heights = H;
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const detail = U.canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#bbb'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) { const v = 150 + Math.random() * 105 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); }
      for (let i = 0; i < 160; i++) { g.strokeStyle = 'rgba(80,70,60,0.25)'; g.beginPath(); const x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y); g.lineTo(x + (Math.random() - .5) * 20, y + (Math.random() - .5) * 20); g.stroke(); }
    }, 90);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: detail, roughness: 0.95, metalness: 0 });
    this.terrain = new THREE.Mesh(geo, mat);
    this.terrain.receiveShadow = true;
    scene.add(this.terrain);
  },

  // instanced living wall of shield-bearing Kaurava soldiers
  soldierGeo() {
    const L = [];
    const m = (...a) => U.mat(null, ...a);
    L.push({ geo: new THREE.CylinderGeometry(0.2, 0.32, 0.7, 6), color: 0x4a0f10, matrix: m(0, 0.65, 0) });
    L.push({ geo: new THREE.BoxGeometry(0.14, 0.5, 0.14), color: 0x7a5236, matrix: m(-0.1, 0.25, 0) });
    L.push({ geo: new THREE.BoxGeometry(0.14, 0.5, 0.14), color: 0x7a5236, matrix: m(0.1, 0.25, 0) });
    L.push({ geo: new THREE.BoxGeometry(0.46, 0.58, 0.28), color: 0x4a3c2c, matrix: m(0, 1.25, 0) });
    L.push({ geo: new THREE.SphereGeometry(0.13, 7, 5), color: 0x8a5c3a, matrix: m(0, 1.68, 0) });
    L.push({ geo: new THREE.ConeGeometry(0.16, 0.3, 7), color: 0x2e2e34, matrix: m(0, 1.84, 0) });
    L.push({ geo: new THREE.CylinderGeometry(0.42, 0.42, 0.07, 10), color: 0x6a3a1c, matrix: m(0, 1.12, 0.28, PI / 2, 0, 0) });
    L.push({ geo: new THREE.CylinderGeometry(0.1, 0.1, 0.08, 8), color: 0xb08a3a, matrix: m(0, 1.12, 0.33, PI / 2, 0, 0) });
    L.push({ geo: new THREE.CylinderGeometry(0.02, 0.02, 2.6, 4), color: 0x5a4028, matrix: m(0.3, 1.3, 0.05) });
    L.push({ geo: new THREE.ConeGeometry(0.05, 0.25, 4), color: 0xc8c8d0, matrix: m(0.3, 2.7, 0.05) });
    return U.mergeColored(L);
  },
  buildRings(scene) {
    const geo = this.soldierGeo();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.15 });
    const mats = [];
    for (const ring of this.RINGS) {
      const R = ring.R, step = 1.05;
      const nOuter = Math.floor(TAU * (R + 0.5) / step), nInner = Math.floor(TAU * (R - 0.5) / step);
      for (const [n, r, face] of [[nOuter, R + 0.5, 0], [nInner, R - 0.5, PI]]) {
        for (let i = 0; i < n; i++) {
          const a = i / n * TAU;
          if (Math.abs(U.angDiff(a, ring.gate)) * R < this.GATE_HW + 1.2) continue;
          const x = Math.sin(a) * r, z = Math.cos(a) * r;
          const s = U.rand(0.93, 1.08);
          mats.push(U.mat(null, x, this.heightAt(x, z), z, 0, a + face + U.rand(-0.12, 0.12), 0, s, s, s));
        }
      }
      // sharpened stakes behind outer ring
      if (ring === this.RINGS[0]) this._stakes = R;
    }
    const im = new THREE.InstancedMesh(geo, mat, mats.length);
    mats.forEach((mm, i) => im.setMatrixAt(i, mm));
    im.castShadow = true; im.receiveShadow = true;
    scene.add(im);
    this.wallSoldiers = im;
    // stakes + banners along rings
    const stakeGeo = new THREE.ConeGeometry(0.09, 2.2, 5); stakeGeo.translate(0, 1.1, 0);
    const stakeMats = [];
    for (const ring of this.RINGS.slice(0, 3)) {
      const R = ring.R + 1.7, n = Math.floor(TAU * R / 0.8);
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU; if (Math.abs(U.angDiff(a, ring.gate)) * R < this.GATE_HW + 1.5) continue;
        const x = Math.sin(a) * R, z = Math.cos(a) * R;
        stakeMats.push(U.mat(null, x, this.heightAt(x, z) - 0.2, z, 0.55, a, 0));
      }
    }
    const sm = new THREE.InstancedMesh(stakeGeo, new THREE.MeshStandardMaterial({ color: 0x4f3a24, roughness: 1 }), stakeMats.length);
    stakeMats.forEach((mm, i) => sm.setMatrixAt(i, mm)); sm.castShadow = true; scene.add(sm);
    for (const ring of this.RINGS) {
      const n = Math.floor(TAU * ring.R / 22);
      for (let i = 0; i < n; i++) {
        const a = (i + 0.5) / n * TAU; if (Math.abs(U.angDiff(a, ring.gate)) * ring.R < 10) continue;
        this.makeFlag(scene, this.posAt(a, ring.R), 'kaurava', 6);
      }
    }
  },

  flagTex: {},
  getFlagTex(kind) {
    if (this.flagTex[kind]) return this.flagTex[kind];
    const t = U.canvasTex(128, 80, (g, w, h) => {
      if (kind === 'kaurava') {
        g.fillStyle = '#3a0608'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#c99a2e'; g.fillRect(0, 0, w, 6); g.fillRect(0, h - 6, w, 6);
        // serpent (Naga) emblem
        g.strokeStyle = '#e0b040'; g.lineWidth = 5; g.beginPath();
        for (let i = 0; i <= 40; i++) { const x = 22 + i * 2.1, y = 40 + Math.sin(i * 0.45) * 14; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
        g.fillStyle = '#e0b040'; g.beginPath(); g.ellipse(108, 40 + Math.sin(40 * 0.45) * 14, 8, 6, 0, 0, TAU); g.fill();
      } else {
        g.fillStyle = '#e07a10'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#ffd860'; g.fillRect(0, 0, w, 6); g.fillRect(0, h - 6, w, 6);
        // Hanuman / monkey emblem (stylised)
        g.fillStyle = '#7a2a08'; g.beginPath(); g.arc(64, 34, 14, 0, TAU); g.fill();
        g.beginPath(); g.ellipse(64, 58, 12, 14, 0, 0, TAU); g.fill();
        g.fillStyle = '#ffd860'; g.beginPath(); g.arc(59, 32, 3, 0, TAU); g.arc(69, 32, 3, 0, TAU); g.fill();
        g.strokeStyle = '#7a2a08'; g.lineWidth = 4; g.beginPath(); g.moveTo(76, 62); g.quadraticCurveTo(100, 60, 96, 20); g.stroke();
      }
    });
    this.flagTex[kind] = t; return t;
  },
  makeFlag(parent, pos, kind, poleH = 5, attachLocal) {
    const grp = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, poleH, 6), new THREE.MeshStandardMaterial({ color: 0x4a3420 }));
    pole.position.y = poleH / 2; pole.castShadow = true; grp.add(pole);
    const fg = new THREE.PlaneGeometry(1.8, 1.1, 10, 4); fg.translate(0.9, 0, 0);
    const flag = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ map: this.getFlagTex(kind), side: THREE.DoubleSide, roughness: 0.9 }));
    flag.position.y = poleH - 0.6; flag.castShadow = true; grp.add(flag);
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshStandardMaterial({ color: 0xd4a840, metalness: 0.8, roughness: 0.3 }));
    top.position.y = poleH; grp.add(top);
    grp.position.copy(pos); grp.rotation.y = Math.random() * TAU;
    parent.add(grp);
    flag.userData.base = fg.attributes.position.array.slice();
    this.flags.push({ mesh: flag, phase: Math.random() * 10, grp });
    return grp;
  },

  buildGates(scene) {
    const stone = new THREE.MeshStandardMaterial({ color: 0x8a7458, roughness: 0.9 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xc9a040, metalness: 0.85, roughness: 0.35 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x5a3a20, roughness: 0.85 });
    const red = new THREE.MeshStandardMaterial({ color: 0x6a0e10, roughness: 0.8 });
    this.RINGS.forEach((ring, idx) => {
      const g = new THREE.Group(); const a = ring.gate;
      const base = this.posAt(a, ring.R);
      g.position.copy(base); g.rotation.y = a; // local +z points outward
      for (const s of [-1, 1]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(1.4, 6, 1.6), stone); pil.position.set(s * (this.GATE_HW + 0.7), 3, 0); pil.castShadow = pil.receiveShadow = true; g.add(pil);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(1.0, 1.4, 4), gold); cap.position.set(s * (this.GATE_HW + 0.7), 6.7, 0); cap.rotation.y = PI / 4; g.add(cap);
        const torchP = new THREE.Vector3(s * (this.GATE_HW + 0.7), 5.4, 1.0);
        const tb = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.06, 0.5, 6), gold); tb.position.copy(torchP); g.add(tb);
        g.updateMatrixWorld(); this.torches.push({ local: torchP.clone(), grp: g });
        // collision pillar
        const wp = new THREE.Vector3(s * (this.GATE_HW + 0.7), 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), a).add(base);
        this.obstacles.push({ x: wp.x, z: wp.z, r: 1.0, h: 6, mat: 'stone' });
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(this.GATE_HW * 2 + 2.8, 0.9, 1.2), wood); beam.position.y = 6.0; beam.castShadow = true; g.add(beam);
      const ban = new THREE.Mesh(new THREE.PlaneGeometry(this.GATE_HW * 2 - 0.5, 1.3), red); ban.position.set(0, 5.0, 0.65); g.add(ban);
      const ban2 = ban.clone(); ban2.position.z = -0.65; ban2.rotation.y = PI; g.add(ban2);
      // doors hinged at pillars
      const doors = [];
      if (idx > 0) for (const s of [-1, 1]) {
        const hinge = new THREE.Group(); hinge.position.set(s * this.GATE_HW, 0, 0);
        const door = new THREE.Mesh(new THREE.BoxGeometry(this.GATE_HW, 4.6, 0.3), wood);
        door.position.set(-s * this.GATE_HW / 2, 2.3, 0); door.castShadow = true; hinge.add(door);
        for (let k = 0; k < 3; k++) { const band = new THREE.Mesh(new THREE.BoxGeometry(this.GATE_HW, 0.18, 0.36), gold); band.position.set(-s * this.GATE_HW / 2, 0.8 + k * 1.5, 0); hinge.add(band); }
        g.add(hinge); doors.push({ hinge, s });
      }
      scene.add(g);
      this.gates.push({ idx, grp: g, doors, open: idx === 0, t: idx === 0 ? 1 : 0, pos: base.clone() });
    });
  },
  setGate(i, open, instant) {
    const gt = this.gates[i]; if (!gt) return;
    if (gt.open !== open && !instant) { Sfx.gateOpen(gt.pos); FX.emit('dust', gt.pos.clone().setY(gt.pos.y + 1), 40, { spd: 4, scale: 1.5 }); FX.shake(0.3); }
    gt.open = open; if (instant) gt.t = open ? 1 : 0;
  },

  /* ----- helper builders ----- */
  tent(scene, pos, color, rot = 0, size = 1) {
    const tex = U.canvasTex(64, 64, (g) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? color : '#f0e2c0'; g.fillRect(i * 8, 0, 8, 64); } });
    const t = new THREE.Mesh(new THREE.ConeGeometry(3.2 * size, 3.6 * size, 8, 1, true), new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.9 }));
    t.position.copy(pos); t.position.y += 1.8 * size; t.rotation.y = rot; t.castShadow = t.receiveShadow = true; scene.add(t);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.2), new THREE.MeshStandardMaterial({ color: 0xc9a040, metalness: 0.7 }));
    p.position.copy(pos); p.position.y += 3.9 * size; scene.add(p);
    this.obstacles.push({ x: pos.x, z: pos.z, r: 2.6 * size, h: 3, mat: 'cloth' });
  },
  chariotModel(opts = {}) {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: opts.wood || 0x6a4424, roughness: 0.8 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xd0a040, metalness: 0.85, roughness: 0.3 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 1.8), wood); body.position.y = 1.2; body.castShadow = true; g.add(body);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.15, 1.9), gold); rail.position.y = 1.7; g.add(rail);
    const front = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 1.0, 12, 1, true, -PI / 2, PI), wood); front.position.set(0, 1.4, 0.9); front.rotation.y = 0; g.add(front);
    g.userData.wheels = [];
    for (const s of [-1, 1]) {
      const wg = new THREE.Group(); wg.position.set(s * 1.25, 0.95, -0.1);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.07, 6, 24), gold); rim.rotation.y = PI / 2; wg.add(rim);
      for (let k = 0; k < 8; k++) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.8, 4), wood); sp.rotation.x = k * PI / 8; wg.add(sp); }
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.3, 8), gold); hub.rotation.z = PI / 2; wg.add(hub);
      g.add(wg); g.userData.wheels.push(wg);
    }
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6), wood); axle.rotation.z = PI / 2; axle.position.y = 0.95; g.add(axle);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.6), wood); pole.rotation.x = PI / 2 - 0.12; pole.position.set(0, 1.0, 2.6); g.add(pole);
    if (opts.canopy) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(1.6, 0.8, 12), new THREE.MeshStandardMaterial({ color: opts.canopy, roughness: 0.8, side: THREE.DoubleSide }));
      c.position.y = 4.0; g.add(c);
      for (const [x, z] of [[-1, -0.8], [1, -0.8], [-1, 0.8], [1, 0.8]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.4), gold); p.position.set(x, 2.8, z); g.add(p); }
    }
    return g;
  },
  horseModel(color = 0xf0ece4) {
    const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color, roughness: 0.7 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 0.8 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 1.1, 4, 8), m); body.rotation.x = PI / 2; body.position.y = 1.35; body.castShadow = true; g.add(body);
    const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.6, 4, 6), m); neck.position.set(0, 1.85, 0.75); neck.rotation.x = 0.6; g.add(neck);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.6), m); head.position.set(0, 2.15, 1.05); head.rotation.x = 0.9; g.add(head);
    const mane = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.25, 0.7), dark); mane.position.set(0, 2.0, 0.65); mane.rotation.x = 0.6; g.add(mane);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.8, 5), dark); tail.position.set(0, 1.2, -0.95); tail.rotation.x = -0.5; g.add(tail);
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.3, 5), new THREE.MeshStandardMaterial({ color: 0xc02020 })); plume.position.set(0, 2.45, 0.95); g.add(plume);
    g.userData.legs = [];
    for (const [x, z] of [[-0.2, 0.55], [0.2, 0.55], [-0.2, -0.55], [0.2, -0.55]]) {
      const lg = new THREE.Group(); lg.position.set(x, 1.15, z);
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 1.1, 5), m); l.position.y = -0.55; lg.add(l);
      const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.1, 6), dark); hoof.position.y = -1.1; lg.add(hoof);
      g.add(lg); g.userData.legs.push(lg);
    }
    return g;
  },
  tree(scene, pos, s = 1) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35 * s, 0.6 * s, 4 * s, 7), new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 1 }));
    trunk.position.y = 2 * s; trunk.castShadow = true; g.add(trunk);
    const lm = new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(0.2 + Math.random() * 0.05, 0.35, 0.22), roughness: 0.9, flatShading: true });
    for (let i = 0; i < 6; i++) {
      const f = new THREE.Mesh(new THREE.IcosahedronGeometry(U.rand(1.4, 2.2) * s, 0), lm);
      f.position.set(U.rand(-1.6, 1.6) * s, U.rand(4, 5.8) * s, U.rand(-1.6, 1.6) * s); f.castShadow = true; g.add(f);
    }
    g.position.copy(pos); scene.add(g);
    this.obstacles.push({ x: pos.x, z: pos.z, r: 0.7 * s, h: 6 * s, mat: 'wood' });
  },
  rock(scene, pos, s = 1, collide = true) {
    const geo = new THREE.DodecahedronGeometry(s, 1);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 0.75 + U.hash(i, Math.floor(s * 100)) * 0.45; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.7, p.getZ(i) * k); }
    geo.computeVertexNormals();
    const r = new THREE.Mesh(geo, this._rockMat || (this._rockMat = new THREE.MeshStandardMaterial({ color: 0x7a6e62, roughness: 0.95, flatShading: true })));
    r.position.copy(pos); r.position.y += s * 0.2; r.rotation.y = Math.random() * TAU; r.castShadow = r.receiveShadow = true; scene.add(r);
    if (collide) this.obstacles.push({ x: pos.x, z: pos.z, r: s * 0.9, h: s * 1.2, mat: 'stone' });
  },

  buildCamp(scene) {
    const c = this.campPos;
    const cols = ['#c05010', '#e0a020', '#c05010', '#7a1414', '#e0a020'];
    [[-14, 10], [14, 12], [-20, -4], [20, -2], [0, 24]].forEach(([x, z], i) => this.tent(scene, U.v3(c.x + x, this.heightAt(c.x + x, c.z + z), c.z + z), cols[i], Math.random() * PI, i === 4 ? 1.4 : 1));
    for (const [x, z] of [[-6, -10], [6, -10], [-10, 2], [10, 2], [0, 14]]) this.makeFlag(scene, U.v3(c.x + x, this.heightAt(c.x + x, c.z + z), c.z + z), 'pandava', 7);
    // campfire
    const fp = U.v3(c.x - 4, this.heightAt(c.x - 4, c.z + 4), c.z + 4);
    for (let i = 0; i < 6; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.2), new THREE.MeshStandardMaterial({ color: 0x2a1a10 })); l.position.copy(fp); l.position.y += 0.15; l.rotation.z = PI / 2; l.rotation.y = i * PI / 3; scene.add(l); }
    this.torches.push({ world: fp.clone().setY(fp.y + 0.3), big: true });
    // weapon racks with spears
    for (const x of [-9, 9]) {
      const rp = U.v3(c.x + x, this.heightAt(c.x + x, c.z - 2), c.z - 2);
      const rack = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.15, 0.15), new THREE.MeshStandardMaterial({ color: 0x5a3a20 })); rack.position.copy(rp); rack.position.y += 1.3; scene.add(rack);
      for (let k = 0; k < 5; k++) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.6), new THREE.MeshStandardMaterial({ color: 0x6a4a2a })); sp.position.set(rp.x - 1 + k * 0.5, rp.y + 1.2, rp.z); sp.rotation.x = 0.15; scene.add(sp); }
    }
    // training targets positions (dummies are created as entities in missions)
    this.dummySpots = [U.v3(-8, 0, 128), U.v3(0, 0, 124), U.v3(8, 0, 128)];
    // camp war drum (training interaction)
    this.campDrumPos = U.v3(12, 0, 138); this.campDrumPos.y = this.heightAt(12, 138);
  },

  buildCore(scene) {
    const stone = new THREE.MeshStandardMaterial({ color: 0x9a8a72, roughness: 0.85 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xd4a840, metalness: 0.85, roughness: 0.3, emissive: 0x3a2000, emissiveIntensity: 0.3 });
    // ring of pillars with torches around the dais
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU + 0.2, p = this.posAt(a, 14);
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 4.5, 8), stone); pil.position.copy(p); pil.position.y += 2.25; pil.castShadow = true; scene.add(pil);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.3, 0.4, 10), gold); bowl.position.copy(p); bowl.position.y += 4.6; scene.add(bowl);
      this.torches.push({ world: p.clone().setY(p.y + 4.9), big: true });
      this.obstacles.push({ x: p.x, z: p.z, r: 0.55, h: 4.5, mat: 'stone' });
    }
    // Jayadratha's chariot at the centre
    const ch = this.chariotModel({ canopy: 0x3a0608, wood: 0x2a1a12 });
    ch.position.set(-3, this.heightAt(-3, -4), -4); ch.rotation.y = 0.5; ch.traverse(o => { if (o.isMesh) o.castShadow = true; }); scene.add(ch);
    this.makeFlag(scene, U.v3(-3.5, this.heightAt(-3.5, -5) + 1.5, -5), 'kaurava', 6);
    this.obstacles.push({ x: -3, z: -4, r: 1.7, h: 3, mat: 'wood' });
  },

  buildProps(scene) {
    // trees & rocks outside the formation
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * TAU, r = U.rand(20, 220), x = Math.sin(a) * r, z = Math.cos(a) * r;
      const band = this.bandOf({ x, z }), R = band < 4 ? this.RINGS[band].R : 0;
      if (band < 4 && Math.abs(r - R) < 4) continue;
      let onPath = false; for (const p of this.path) if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < 25) { onPath = true; break; }
      if (onPath || r < 16 || Valley.lakeFactor(x, z) < 2) continue;
      this.rock(scene, U.v3(x, this.heightAt(x, z), z), U.rand(0.5, r > 110 ? 2.6 : 1.4));
    }
    // abandoned / broken chariots and barricades inside bands
    const spots = [[0, 1.2, 83], [0, 3.3, 78], [0, 5.0, 85], [1, 0.9, 60], [1, 3.4, 52], [1, 5.6, 59], [2, 0.0, 35], [2, 2.0, 30], [2, 3.4, 36]];
    for (const [, a, r] of spots) {
      const p = this.posAt(a, r);
      if (Math.random() < 0.6) {
        const ch = this.chariotModel(); ch.position.copy(p); ch.rotation.set(0, Math.random() * TAU, U.rand(-0.35, 0.35));
        ch.traverse(o => { if (o.isMesh) o.castShadow = true; }); scene.add(ch);
        this.obstacles.push({ x: p.x, z: p.z, r: 1.6, h: 2, mat: 'wood' });
        if (Math.random() < 0.5) { const h = this.horseModel(0x6a4a30); h.position.copy(p).add(U.v3(2.5, 0.35, 1)); h.rotation.z = PI / 2; scene.add(h); }
      } else {
        // barricade: crossed logs
        const g = new THREE.Group(); g.position.copy(p); g.rotation.y = Math.atan2(p.x, p.z);
        for (let k = -2; k <= 2; k++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.4), new THREE.MeshStandardMaterial({ color: 0x5a3e22 })); l.position.set(k * 0.6, 0.9, 0); l.rotation.z = k % 2 ? 0.6 : -0.6; l.castShadow = true; g.add(l); }
        scene.add(g); this.obstacles.push({ x: p.x, z: p.z, r: 1.6, h: 1.8, mat: 'wood' });
      }
    }
    // broken spears & spent arrows stuck in the ground (instanced)
    const sg = new THREE.CylinderGeometry(0.02, 0.02, 1, 4); sg.translate(0, 0.5, 0);
    const n = 700, im = new THREE.InstancedMesh(sg, new THREE.MeshStandardMaterial({ color: 0x5a4530 }), n);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, r = U.rand(14, 130), x = Math.sin(a) * r, z = Math.cos(a) * r, L = U.rand(0.5, 2);
      im.setMatrixAt(i, U.mat(null, x, this.heightAt(x, z) - 0.1, z, U.rand(-0.6, 0.6), 0, U.rand(-0.6, 0.6), 1, L, 1));
    }
    scene.add(im);
    // dry grass tufts
    const gg = new THREE.ConeGeometry(0.025, 0.32, 3); gg.translate(0, 0.16, 0);
    const gn = G.settings.quality === 'low' ? 1200 : 3000;
    const gm = new THREE.InstancedMesh(gg, new THREE.MeshStandardMaterial({ color: 0x8a7a40, roughness: 1 }), gn);
    const col = new THREE.Color();
    for (let i = 0; i < gn; i++) {
      const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 96, x = Math.sin(a) * r, z = Math.cos(a) * r;
      gm.setMatrixAt(i, U.mat(null, x, this.heightAt(x, z), z, U.rand(-0.3, 0.3), Math.random() * TAU, U.rand(-0.3, 0.3), 1, U.rand(0.6, 1.6), 1));
      gm.setColorAt(i, col.setHSL(U.rand(0.1, 0.17), 0.4, U.rand(0.25, 0.4)));
    }
    scene.add(gm);
  },

  buildDistant(scene) {
    // distant smoke columns of the 18-day war
    this.smokeCols = [];
    const tex = U.canvasTex(128, 256, (g, w, h) => {
      for (let i = 0; i < 40; i++) { const y = h - i * 6, r = 20 + i * 1.6; const gr = g.createRadialGradient(w / 2 + Math.sin(i * 0.4) * 10, y, 0, w / 2, y, r); gr.addColorStop(0, 'rgba(60,50,45,0.16)'); gr.addColorStop(1, 'rgba(60,50,45,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
    });
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.3, fog: false }));
      const a = Math.random() * TAU, r = U.rand(130, 260);
      s.position.set(Math.sin(a) * r, 40, Math.cos(a) * r); s.scale.set(40, 90, 1); scene.add(s); this.smokeCols.push(s);
    }
  },

  // stage-3 burning barricade blocking the inner gate
  buildBarricade(scene) {
    const a = this.RINGS[2].gate, R = this.RINGS[2].R + 4.5;
    const g = new THREE.Group(); const p = this.posAt(a, R);
    g.position.copy(p); g.rotation.y = a;
    const wood = new THREE.MeshStandardMaterial({ color: 0x4a2a14, roughness: 0.9, emissive: 0x3a0a00, emissiveIntensity: 0.6 });
    this.barricadeLogs = [];
    for (let k = -4; k <= 4; k++) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.8), wood); l.position.set(k * 0.95, 1.1, 0); l.rotation.z = k % 2 ? 0.5 : -0.5; l.castShadow = true; g.add(l); this.barricadeLogs.push(l);
    }
    scene.add(g);
    this.barricade = { grp: g, pos: p, burning: true, wood, fireSpots: [] };
    for (let k = -4; k <= 4; k += 1) this.barricade.fireSpots.push(new THREE.Vector3(k * 0.95, 0.6, 0).applyAxisAngle(U.v3(0, 1, 0), a).add(p));
    this.barricade.obs = { x: p.x, z: p.z, r: 4.6, h: 2.5, mat: 'fire' };
    this.obstacles.push(this.barricade.obs);
  },
  resetBarricade() {
    const b = this.barricade; b.burning = true; b.obs.off = false; b.grp.visible = true;
    b.wood.color.setHex(0x4a2a14); b.wood.emissive.setHex(0x3a0a00);
    this.barricadeLogs.forEach((l, i) => { l.rotation.x = 0; l.position.y = 1.1; });
  },
  quenchBarricade() {
    const b = this.barricade; if (!b.burning) return false;
    b.burning = false; b.obs.off = true;
    b.wood.color.setHex(0x1a1410); b.wood.emissive.setHex(0x000000);
    this.barricadeLogs.forEach((l, i) => { l.rotation.x = (i % 2 ? 1 : -1) * 1.3; l.position.y = 0.25; });
    for (const s of b.fireSpots) FX.emit('smoke', s, 10, { spd: 1.5, up: 2, scale: 1.2, c0: 0xdddddd, c1: 0x888888 });
    Sfx.extinguish(b.pos);
    return true;
  },

  update(dt, t) {
    const cam = G.camera.position;
    // flags
    for (const f of this.flags) {
      if (f.grp.position.distanceToSquared(cam) > 140 * 140) continue;
      const arr = f.mesh.geometry.attributes.position.array, base = f.mesh.userData.base;
      const wind = 1 + (Weather.cur.dust || 0);
      for (let i = 0; i < arr.length; i += 3) {
        const x = base[i];
        arr[i + 2] = Math.sin(x * 2.2 - t * 5 * wind + f.phase) * 0.18 * x + Math.sin(base[i + 1] * 3 + t * 3) * 0.04 * x;
      }
      f.mesh.geometry.attributes.position.needsUpdate = true;
    }
    // gates
    for (const gt of this.gates) {
      gt.t = U.damp(gt.t, gt.open ? 1 : 0, 2, dt);
      for (const d of gt.doors) d.hinge.rotation.y = d.s * gt.t * 1.75;
    }
    // torches
    let n = 0;
    for (const tc of this.torches) {
      const wp = tc.world || (tc.world = tc.local.clone().applyMatrix4(tc.grp.matrixWorld));
      if (wp.distanceToSquared(cam) > 90 * 90 || n > 24) continue; n++;
      if (Math.random() < 0.9) FX.emit('fire', wp, tc.big ? 2 : 1, { spd: 0.4, up: 1.2, scale: tc.big ? 1.1 : 0.7, spread: 0.15 });
      if (Math.random() < 0.15) FX.emit('ember', wp, 1, { spd: 1, up: 2 });
    }
    // burning barricade
    const b = this.barricade;
    if (b && b.burning && b.pos.distanceToSquared(cam) < 120 * 120) {
      for (const s of b.fireSpots) { FX.emit('fire', s, 2, { spd: 0.8, up: 3, scale: 1.8, spread: 0.6 }); if (Math.random() < 0.1) FX.emit('smoke', s, 1, { up: 2, scale: 1.5 }); }
      if (Math.random() < 0.3) FX.emit('ember', b.pos, 2, { spd: 2, up: 4 });
    }
    // sun & shadow follow
    const focus = G.player ? G.player.pos : cam;
    const sd = Weather.sunDir;
    this.sun.position.set(focus.x + sd.x * 120, focus.y + sd.y * 120, focus.z + sd.z * 120);
    this.sun.target.position.copy(focus);
    this.sky.position.copy(cam);
    this.sky.material.uniforms.time.value = t;
    for (const s of this.smokeCols) s.material.rotation = Math.sin(t * 0.05 + s.position.x) * 0.05;
    Valley.update(dt, t);
  }
};

/* ============================================================
   WEATHER: dynamic sky, sun, fog, dust storms, storm & eclipse
   ============================================================ */
const Weather = {
  presets: {
    dawn:    { top: [.26, .46, .82], hor: [.98, .80, .58], bot: [.55, .5, .42], sun: [1, .82, .58], elev: 0.2, az: 2.45, fog: 0.0026, dust: 0.12, sunI: 3.2, hemi: 0.95, cloud: 0.45, cloudCol: [1, .93, .85], storm: 0, exposure: 1.05, rays: 0.7, shafts: 1 },
    day:     { top: [.22, .46, .86], hor: [.86, .88, .86], bot: [.55, .55, .48], sun: [1, .95, .84], elev: 0.6, az: 2.9, fog: 0.0022, dust: 0.08, sunI: 3.5, hemi: 1.0, cloud: 0.4, cloudCol: [1, 1, 1], storm: 0, exposure: 1.0, rays: 0.45, shafts: 0.7 },
    dust:    { top: [.42, .44, .48], hor: [.92, .74, .52], bot: [.55, .44, .32], sun: [1, .82, .58], elev: 0.42, az: 3.3, fog: 0.0055, dust: 0.9, sunI: 2.6, hemi: 0.9, cloud: 0.5, cloudCol: [.85, .72, .58], storm: 0, exposure: 1.05, rays: 0.8, shafts: 1 },
    dusk:    { top: [.2, .22, .42], hor: [1.0, .55, .3], bot: [.45, .32, .28], sun: [1, .58, .3], elev: 0.1, az: 3.9, fog: 0.0034, dust: 0.3, sunI: 2.8, hemi: 0.7, cloud: 0.55, cloudCol: [1, .62, .45], storm: 0, exposure: 1.15, rays: 0.95, shafts: 1 },
    storm:   { top: [.12, .12, .2], hor: [.62, .36, .28], bot: [.28, .22, .2], sun: [1, .52, .3], elev: 0.08, az: 4.0, fog: 0.005, dust: 0.6, sunI: 1.8, hemi: 0.55, cloud: 0.95, cloudCol: [.3, .26, .3], storm: 1, exposure: 1.2, rays: 0.9, shafts: 0.4 },
    eclipse: { top: [.02, .02, .05], hor: [.3, .08, .06], bot: [.1, .07, .07], sun: [.6, .2, .1], elev: 0.05, az: 4.0, fog: 0.006, dust: 0.25, sunI: 0.4, hemi: 0.3, cloud: 0.8, cloudCol: [.12, .08, .1], storm: 0.3, sunVis: 0, exposure: 1.6, rays: 0, shafts: 0 },
    darshan: { top: [.04, .03, .16], hor: [1.0, .72, .36], bot: [.22, .14, .16], sun: [1, .85, .55], elev: 0.3, az: 4.0, fog: 0.0018, dust: 0, sunI: 2.2, hemi: 1.15, cloud: 0.25, cloudCol: [1, .78, .45], storm: 0, sunVis: 0, exposure: 1.2, rays: 0, shafts: 0.7 },
    victory: { top: [.3, .5, .86], hor: [1.0, .82, .56], bot: [.6, .52, .42], sun: [1, .86, .6], elev: 0.14, az: 4.0, fog: 0.0024, dust: 0.1, sunI: 3.4, hemi: 1.0, cloud: 0.35, cloudCol: [1, .86, .7], storm: 0, exposure: 1.1, rays: 0.9, shafts: 1 }
  },
  cur: null, from: null, to: null, k: 1, dur: 1, sunDir: new THREE.Vector3(), flashT: 0, nextBolt: 5,
  init() { this.cur = JSON.parse(JSON.stringify(this.presets.dawn)); this.cur.sunVis = 1; G.weather = this; this.apply(); },
  set(name, dur = 6) {
    this.from = JSON.parse(JSON.stringify(this.cur)); this.to = Object.assign({ sunVis: 1 }, this.presets[name]); this.k = 0; this.dur = dur; this.name = name;
    if (dur <= 0) { this.cur = JSON.parse(JSON.stringify(this.to)); this.k = 1; this.apply(); }
  },
  update(dt) {
    if (this.k < 1) {
      this.k = Math.min(1, this.k + dt / this.dur); const t = U.smooth(this.k);
      for (const key in this.to) {
        const a = this.from[key], b = this.to[key];
        if (Array.isArray(b)) this.cur[key] = b.map((v, i) => U.lerp(a[i], v, t));
        else if (typeof b === 'number') this.cur[key] = U.lerp(a == null ? b : a, b, t);
      }
    }
    // lightning
    if (this.cur.storm > 0.5 && G.state !== 'menu') {
      this.nextBolt -= dt;
      if (this.nextBolt <= 0) { this.nextBolt = U.rand(6, 14); this.flashT = 0.35; setTimeout(() => Sfx.thunder(), U.rand(200, 1200)); }
    }
    this.flashT = Math.max(0, this.flashT - dt);
    this.apply();
    // ambient dust drifting around camera
    if (G.camera && Math.random() < this.cur.dust * 0.9) {
      const c = G.camera.position;
      FX.emit('dust', { x: c.x + U.rand(-25, 25), y: c.y + U.rand(-2, 3), z: c.z + U.rand(-25, 25) }, 1, { vel: { x: 2.5, y: 0, z: 1 }, spd: 0.5, scale: 2.2, alpha: 0.5 });
    }
  },
  apply() {
    const c = this.cur, u = World.sky.material.uniforms;
    const fl = this.flashT > 0 ? (Math.random() < 0.6 ? this.flashT * 2.5 : 0) : 0;
    u.top.value.set(...c.top); u.hor.value.set(...c.hor); u.bot.value.set(...c.bot); u.sunCol.value.set(...c.sun);
    u.cloud.value = c.cloud; u.cloudCol.value.set(...c.cloudCol); u.flash.value = fl; u.sunVis.value = c.sunVis == null ? 1 : c.sunVis;
    this.sunDir.set(Math.sin(c.az) * Math.cos(c.elev), Math.sin(c.elev), Math.cos(c.az) * Math.cos(c.elev)).normalize();
    u.sunDir.value.copy(this.sunDir);
    // fog colour = horizon (display space -> linear for fog)
    G.scene.fog.color.setRGB(c.hor[0] * 0.85 + c.bot[0] * 0.15, c.hor[1] * 0.85 + c.bot[1] * 0.15, c.hor[2] * 0.85 + c.bot[2] * 0.15).convertSRGBToLinear();
    G.scene.fog.density = c.fog;
    World.sun.color.setRGB(...c.sun).convertSRGBToLinear(); World.sun.intensity = c.sunI + fl * 3;
    World.hemi.intensity = c.hemi + fl * 2;
    World.hemi.color.setRGB(c.hor[0], c.hor[1], c.hor[2]).convertSRGBToLinear();
  }
};
