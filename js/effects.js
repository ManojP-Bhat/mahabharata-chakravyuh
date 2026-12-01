/* ============================================================
   VFX: GPU particle systems, shockwave rings, flash lights,
   scorch decals, camera shake. Fire / water / wind / divine.
   ============================================================ */
'use strict';
class ParticleSystem {
  constructor(max, additive) {
    this.max = max; this.count = 0;
    const f = n => new Float32Array(max * n);
    this.P = { px: f(1), py: f(1), pz: f(1), vx: f(1), vy: f(1), vz: f(1), life: f(1), ml: f(1), s0: f(1), s1: f(1),
      a0: f(1), a1: f(1), r0: f(1), g0: f(1), b0: f(1), r1: f(1), g1: f(1), b1: f(1), grav: f(1), drag: f(1) };
    const geo = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(f(3), 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(f(3), 3).setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.BufferAttribute(f(1), 1).setUsage(THREE.DynamicDrawUsage);
    this.aAlpha = new THREE.BufferAttribute(f(1), 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.aPos); geo.setAttribute('pcolor', this.aCol);
    geo.setAttribute('size', this.aSize); geo.setAttribute('alpha', this.aAlpha);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: FX.softTex }, scale: { value: 500 }, lin: { value: Post.enabled ? 1 : 0 }, boost: { value: additive && Post.enabled ? 1.35 : 1 } },
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 pcolor;
        uniform float scale; varying vec3 vC; varying float vA;
        void main(){ vC=pcolor; vA=alpha; vec4 mv=modelViewMatrix*vec4(position,1.0);
          gl_PointSize = min(size*scale/max(-mv.z,0.1), 400.0); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D map; uniform float lin, boost; varying vec3 vC; varying float vA;
        void main(){ vec4 t=texture2D(map, gl_PointCoord); vec3 c = lin > .5 ? pow(vC, vec3(2.2)) * boost : vC; gl_FragColor=vec4(c, vA*t.a); if(gl_FragColor.a<0.004) discard; }`,
      transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 3 : 2;
    geo.setDrawRange(0, 0);
  }
  spawn(x, y, z, vx, vy, vz, life, s0, s1, a0, a1, c0, c1, grav, drag) {
    let i = this.count;
    if (i >= this.max) i = Math.floor(Math.random() * this.max); else this.count++;
    const P = this.P;
    P.px[i] = x; P.py[i] = y; P.pz[i] = z; P.vx[i] = vx; P.vy[i] = vy; P.vz[i] = vz;
    P.life[i] = life; P.ml[i] = life; P.s0[i] = s0; P.s1[i] = s1; P.a0[i] = a0; P.a1[i] = a1;
    P.r0[i] = c0[0]; P.g0[i] = c0[1]; P.b0[i] = c0[2]; P.r1[i] = c1[0]; P.g1[i] = c1[1]; P.b1[i] = c1[2];
    P.grav[i] = grav; P.drag[i] = drag;
  }
  update(dt) {
    const P = this.P, pos = this.aPos.array, col = this.aCol.array, sz = this.aSize.array, al = this.aAlpha.array;
    const keys = Object.keys(P);
    for (let i = 0; i < this.count; i++) {
      P.life[i] -= dt;
      if (P.life[i] <= 0) {
        const j = --this.count;
        if (i !== j) for (const k of keys) P[k][i] = P[k][j];
        i--; continue;
      }
      const d = Math.exp(-P.drag[i] * dt);
      P.vx[i] *= d; P.vz[i] *= d; P.vy[i] = P.vy[i] * d - P.grav[i] * dt;
      P.px[i] += P.vx[i] * dt; P.py[i] += P.vy[i] * dt; P.pz[i] += P.vz[i] * dt;
      const t = 1 - P.life[i] / P.ml[i];
      pos[i * 3] = P.px[i]; pos[i * 3 + 1] = P.py[i]; pos[i * 3 + 2] = P.pz[i];
      col[i * 3] = P.r0[i] + (P.r1[i] - P.r0[i]) * t; col[i * 3 + 1] = P.g0[i] + (P.g1[i] - P.g0[i]) * t; col[i * 3 + 2] = P.b0[i] + (P.b1[i] - P.b0[i]) * t;
      sz[i] = P.s0[i] + (P.s1[i] - P.s0[i]) * t;
      const fade = t < 0.1 ? t / 0.1 : 1;
      al[i] = (P.a0[i] + (P.a1[i] - P.a0[i]) * t) * fade;
    }
    this.points.geometry.setDrawRange(0, this.count);
    this.aPos.needsUpdate = this.aCol.needsUpdate = this.aSize.needsUpdate = this.aAlpha.needsUpdate = true;
  }
}

const FX = {
  softTex: null, add: null, norm: null, lights: [], rings: [], decals: [], waves: [],
  presets: {
    fire:  { add: 1, life: [0.4, 0.8], s: [1.1, 0.2], a: [0.9, 0], c0: 0xffd27a, c1: 0xc22a05, grav: -3, drag: 1.5, spd: 1.5 },
    ember: { add: 1, life: [0.8, 1.8], s: [0.12, 0.05], a: [1, 0], c0: 0xffb040, c1: 0xff3000, grav: -1.2, drag: 0.8, spd: 4 },
    smoke: { add: 0, life: [1.6, 3.2], s: [1.2, 4.5], a: [0.45, 0], c0: 0x3a322c, c1: 0x6b625a, grav: -0.9, drag: 1.2, spd: 1 },
    dust:  { add: 0, life: [0.9, 1.8], s: [0.8, 2.6], a: [0.35, 0], c0: 0xa88a62, c1: 0xc2a47e, grav: -0.3, drag: 2, spd: 2 },
    water: { add: 0, life: [0.5, 1.0], s: [0.35, 0.15], a: [0.9, 0], c0: 0xcfeeff, c1: 0x2a8ce8, grav: 12, drag: 0.6, spd: 6 },
    mist:  { add: 1, life: [0.6, 1.3], s: [0.8, 2.8], a: [0.35, 0], c0: 0x9fdcff, c1: 0x1a5fb0, grav: -0.5, drag: 2, spd: 2 },
    wind:  { add: 1, life: [0.4, 0.9], s: [0.4, 1.4], a: [0.4, 0], c0: 0xeaffff, c1: 0x9fd6e8, grav: 0, drag: 1, spd: 6 },
    spark: { add: 1, life: [0.15, 0.4], s: [0.25, 0.02], a: [1, 0], c0: 0xffffff, c1: 0xffb040, grav: 9, drag: 1, spd: 7 },
    gold:  { add: 1, life: [0.4, 0.9], s: [0.6, 0.05], a: [1, 0], c0: 0xfff2b0, c1: 0xffa000, grav: -0.5, drag: 1.5, spd: 2 },
    blood: { add: 0, life: [0.4, 0.8], s: [0.18, 0.1], a: [0.9, 0], c0: 0x6a0a0a, c1: 0x3a0505, grav: 12, drag: 0.5, spd: 3 },
    chips: { add: 0, life: [0.8, 1.4], s: [0.22, 0.18], a: [1, 0.6], c0: 0x6b4a2a, c1: 0x4a3018, grav: 14, drag: 0.3, spd: 7 },
    heal:  { add: 1, life: [0.8, 1.5], s: [0.4, 0.05], a: [1, 0], c0: 0xb8ffb0, c1: 0x2cc84c, grav: -2, drag: 1, spd: 1 },
    mote:  { add: 1, life: [2.5, 4.5], s: [0.07, 0.04], a: [0.9, 0], c0: 0xfff0b0, c1: 0xffc860, grav: -0.05, drag: 0.4, spd: 0.25 },
    trail: { add: 1, life: [0.15, 0.3], s: [0.25, 0.05], a: [0.6, 0], c0: 0xfff0d0, c1: 0x806040, grav: 0, drag: 0, spd: 0 }
  },

  init(scene) {
    this.softTex = U.canvasTex(64, 64, (g, w, h) => {
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    const hi = G.settings.quality !== 'low';
    this.add = new ParticleSystem(hi && !G.mobile ? 7000 : 3500, true);
    this.norm = new ParticleSystem(hi && !G.mobile ? 4000 : 2000, false);
    scene.add(this.add.points, this.norm.points);
    // fixed pool of point lights (never added/removed to avoid shader recompiles)
    for (let i = 0; i < 5; i++) { const l = new THREE.PointLight(0xff8800, 0, 18, 2); l.userData = { t: 0, d: 1, i: 0 }; scene.add(l); this.lights.push(l); }
    // ring meshes
    const rg = new THREE.RingGeometry(0.85, 1, 64); rg.rotateX(-PI / 2);
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      m.visible = false; m.userData = { t: 0 }; scene.add(m); this.rings.push(m);
    }
    // wave spheres (wind / water dome)
    const sg = new THREE.SphereGeometry(1, 24, 12, 0, TAU, 0, PI / 2);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, wireframe: false }));
      m.visible = false; m.userData = { t: 0 }; scene.add(m); this.waves.push(m);
    }
    // scorch decals
    const scorchTex = U.canvasTex(128, 128, (g) => {
      const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
      gr.addColorStop(0, 'rgba(10,6,4,0.95)'); gr.addColorStop(0.6, 'rgba(25,15,10,0.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    });
    const dg = new THREE.PlaneGeometry(1, 1); dg.rotateX(-PI / 2);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(dg, new THREE.MeshBasicMaterial({ map: scorchTex, transparent: true, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2 }));
      m.visible = false; m.userData = { t: 0 }; scene.add(m); this.decals.push(m);
    }
    this._di = 0;
  },

  emit(type, pos, n = 1, o = {}) {
    const p = this.presets[type]; if (!p) return;
    if (G.settings.quality === 'low') n = Math.ceil(n * 0.5);
    const sys = p.add ? this.add : this.norm;
    const c0 = U.rgb(o.c0 || p.c0), c1 = U.rgb(o.c1 || p.c1);
    const spd = o.spd != null ? o.spd : p.spd, sc = o.scale || 1, sp = o.spread != null ? o.spread : 0.2;
    for (let i = 0; i < n; i++) {
      let vx = (Math.random() - 0.5) * 2 * spd, vy = (Math.random() - 0.3) * spd, vz = (Math.random() - 0.5) * 2 * spd;
      if (o.vel) { vx += o.vel.x; vy += o.vel.y; vz += o.vel.z; }
      if (o.up) vy += o.up;
      sys.spawn(pos.x + (Math.random() - 0.5) * sp * 2, pos.y + (Math.random() - 0.5) * sp * 2, pos.z + (Math.random() - 0.5) * sp * 2,
        vx, vy, vz, U.rand(p.life[0], p.life[1]) * (o.life || 1), p.s[0] * sc, p.s[1] * sc, p.a[0] * (o.alpha || 1), p.a[1], c0, c1,
        o.grav != null ? o.grav : p.grav, p.drag);
    }
  },
  light(pos, color, intensity, dur, dist = 20) {
    let l = this.lights.find(x => x.userData.t <= 0) || this.lights.reduce((a, b) => a.userData.t < b.userData.t ? a : b);
    l.position.copy(pos); l.position.y += 1; l.color.setHex(color); l.distance = dist;
    l.userData = { t: dur, d: dur, i: intensity * (Post.enabled ? 0.22 : 0.6) };
  },
  ring(pos, color, radius, dur, opacity = 0.9, y = 0.15) {
    const m = this.rings.find(x => !x.visible) || this.rings[0];
    m.visible = true; m.position.set(pos.x, (pos.y || 0) + y, pos.z); m.material.color.setHex(color);
    m.userData = { t: 0, d: dur, r: radius, o: opacity };
  },
  wave(pos, color, radius, dur, opacity = 0.35) {
    const m = this.waves.find(x => !x.visible) || this.waves[0];
    m.visible = true; m.position.copy(pos); m.material.color.setHex(color);
    m.userData = { t: 0, d: dur, r: radius, o: opacity };
  },
  scorch(pos, size) {
    const m = this.decals[this._di++ % this.decals.length];
    m.visible = true; m.position.set(pos.x, World.heightAt(pos.x, pos.z) + 0.04, pos.z);
    m.scale.set(size, 1, size); m.rotation.y = Math.random() * TAU; m.material.opacity = 0.9; m.userData = { t: 14 };
  },
  shake(a) { G.shake = Math.min(1.5, G.shake + a); },
  flash(color, a = 0.5) { UI.flash(color, a); },

  /* composite effects */
  fireExplosion(p, big = 1) {
    this.emit('fire', p, 60 * big, { spd: 5 * big, scale: 1.6 * big, up: 2 });
    this.emit('ember', p, 50 * big, { spd: 9 * big, up: 4 });
    this.emit('smoke', p, 20 * big, { spd: 2, up: 1.5, scale: 1.3 });
    this.emit('spark', p, 25, { spd: 12 });
    this.light(p, 0xff7a20, 25 * big, 0.7, 26);
    this.ring(p, 0xff6a10, 6 * big, 0.5);
    this.scorch(p, 5 * big);
    this.shake(0.5 * big);
  },
  waterBurst(p) {
    this.emit('water', p, 90, { spd: 7, up: 7, scale: 1.3 });
    this.emit('mist', p, 40, { spd: 4, up: 1 });
    this.light(p, 0x3aa0ff, 14, 0.6, 22);
    this.ring(p, 0x6cc8ff, 7, 0.8, 0.8);
    this.ring(p, 0x2a7ad8, 4.5, 1.0, 0.6, 0.25);
    this.wave(p, 0x2a7ad8, 5, 0.7, 0.16);
    this.shake(0.3);
  },
  windBlast(p) {
    for (let i = 0; i < 80; i++) {
      const a = Math.random() * TAU, s = U.rand(8, 16);
      this.add.spawn(p.x, p.y + U.rand(0.2, 2.2), p.z, Math.cos(a) * s, U.rand(0, 3), Math.sin(a) * s, U.rand(0.4, 0.8), 0.5, 1.8, 0.5, 0, U.rgb(0xf2ffff), U.rgb(0x8fd0e8), 0, 1.4);
    }
    this.emit('dust', p, 30, { spd: 7, scale: 1.4 });
    this.wave(p, 0xbfe8ff, 7.5, 0.55, 0.14);
    this.ring(p, 0xffffff, 8, 0.5, 0.7);
    this.light(p, 0xbfeaff, 10, 0.4, 20);
    this.shake(0.45);
  },
  hitSpark(p, color = 0xffd080) { this.emit('spark', p, 10, { spd: 5, c0: 0xffffff, c1: color }); },

  update(dt) {
    this.add.update(dt); this.norm.update(dt);
    const h = window.innerHeight * G.renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(G.camera.fov) / 2));
    this.add.mat.uniforms.scale.value = this.norm.mat.uniforms.scale.value = h;
    for (const l of this.lights) {
      const u = l.userData;
      if (u.t > 0) { u.t -= dt; l.intensity = Math.max(0, u.i * (u.t / u.d)) * (0.8 + Math.random() * 0.4); } else l.intensity = 0;
    }
    for (const m of this.rings) if (m.visible) {
      const u = m.userData; u.t += dt; const k = u.t / u.d;
      if (k >= 1) { m.visible = false; continue; }
      const s = u.r * (0.15 + 0.85 * Math.sqrt(k)); m.scale.set(s, 1, s); m.material.opacity = u.o * (1 - k);
    }
    for (const m of this.waves) if (m.visible) {
      const u = m.userData; u.t += dt; const k = u.t / u.d;
      if (k >= 1) { m.visible = false; continue; }
      const s = u.r * Math.sqrt(k); m.scale.set(s, s * 0.6, s); m.material.opacity = u.o * (1 - k);
    }
    for (const m of this.decals) if (m.visible) {
      m.userData.t -= dt; if (m.userData.t <= 0) m.visible = false; else m.material.opacity = Math.min(0.9, m.userData.t / 3);
    }
  }
};
