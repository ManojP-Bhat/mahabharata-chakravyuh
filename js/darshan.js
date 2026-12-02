/* ============================================================
   VISHVARUPA DARSHAN: after the Chakravyuha falls, Krishna
   reveals his universal form to Arjuna (Bhagavad Gita, ch. 11):
   a towering radiant form with many arms bearing the chakra,
   conch, mace and lotus, many faces, a turning cosmic mandala
   and a sky of countless stars.
   ============================================================ */
'use strict';
const Darshan = {
  active: false, t: 0, S: 21,

  /* ---------- the universal form ---------- */
  build() {
    const root = new THREE.Group();
    const body = new THREE.Group(); root.add(body);
    const rig = Chars.build(Chars.KRISHNA);
    body.add(rig.root);
    this.rig = rig;
    // divine radiance: every material glows from within
    rig.root.traverse(o => {
      if (!o.isMesh || !o.material || !o.material.isMeshStandardMaterial) return;
      const m = o.material.clone();
      m.emissive = m.color.clone().multiplyScalar(0.35).add(new THREE.Color(0x3a2600));
      m.emissiveIntensity = 1.0;
      o.material = rimify(m); o.castShadow = false;
    });
    const J = rig.J;
    const skin = rimify(new THREE.MeshStandardMaterial({ color: 0x3d6cc4, emissive: 0x1a2c5a, emissiveIntensity: 1, roughness: 0.5 }));
    const gold = rimify(new THREE.MeshStandardMaterial({ color: 0xffd060, emissive: 0x8a5a10, emissiveIntensity: 1.2, metalness: 0.9, roughness: 0.25 }));
    const pearl = rimify(new THREE.MeshStandardMaterial({ color: 0xfff6ea, emissive: 0x6a5a48, emissiveIntensity: 1, roughness: 0.3 }));
    const pink = rimify(new THREE.MeshStandardMaterial({ color: 0xff8fb8, emissive: 0x6a1a3a, emissiveIntensity: 1, roughness: 0.5, side: THREE.DoubleSide }));
    // ---- the items held in the divine hands ----
    const items = {
      chakra: () => { const c = Weapons.chakraMesh(); c.scale.setScalar(0.32); c.rotation.x = PI / 2; c.userData.spin = true; return c; },
      conch: () => { const g = new THREE.Group(); const c = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 12), pearl); c.rotation.z = PI / 2; g.add(c);
        const sp = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.018, 6, 16), pearl); sp.position.x = -0.06; sp.rotation.y = PI / 2; g.add(sp); return g; },
      gada: () => { const g = new THREE.Group(); const h = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.55, 8), gold); h.position.y = 0.2; g.add(h);
        const k = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), gold); k.position.y = 0.5; g.add(k); return g; },
      lotus: () => { const g = new THREE.Group();
        for (let i = 0; i < 10; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), pink); p.scale.set(0.45, 1.2, 0.25); const a = i / 10 * TAU; p.position.set(Math.cos(a) * 0.05, 0.06, Math.sin(a) * 0.05); p.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); g.add(p); }
        const c = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), gold); c.position.y = 0.05; g.add(c); return g; },
      bow: () => { const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12 * 2 - 1; pts.push(U.v3(0, t * 0.32, -0.08 * (1 - t * t))); }
        return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.012, 5), gold); },
      abhaya: () => new THREE.Group() // open palm of fearlessness
    };
    // ---- many arms fanned out on each side ----
    this.arms = [];
    const arm = (side, ang, lift, item) => {
      const g = new THREE.Group(); g.position.set(side * 0.19, 0.16, -0.05); g.rotation.set(-lift, 0, side * ang); J.chest.add(g);
      const ua = new THREE.Mesh(lathe('uarm', [[0, .02], [.05, .01], [.06, -.06], [.058, -.16], [.046, -.27], [.042, -.3], [0, -.31]], 14), skin); g.add(ua);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.012, 6, 16), gold); band.position.y = -0.09; band.rotation.x = PI / 2; g.add(band);
      const el = new THREE.Group(); el.position.y = -0.3; el.rotation.x = -0.75; g.add(el);
      el.add(new THREE.Mesh(lathe('farm', [[0, .01], [.042, 0], [.05, -.06], [.042, -.18], [.031, -.26], [0, -.27]], 14), skin));
      const br = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.012, 6, 16), gold); br.position.y = -0.22; br.rotation.x = PI / 2; el.add(br);
      const hand = new THREE.Group(); hand.position.y = -0.29; el.add(hand);
      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), skin); palm.scale.set(0.8, 1.15, 0.6); hand.add(palm);
      const it = items[item](); it.position.y = -0.06; hand.add(it);
      this.arms.push({ g, base: g.rotation.clone(), ph: Math.random() * TAU, item: it });
    };
    arm(-1, 0.55, 2.55, 'chakra'); arm(1, 0.55, 2.55, 'conch');
    arm(-1, 1.05, 2.0, 'lotus');   arm(1, 1.05, 2.0, 'gada');
    arm(-1, 1.5, 1.3, 'abhaya');  arm(1, 1.5, 1.3, 'bow');
    arm(-1, 1.9, 0.7, 'gada');    arm(1, 1.9, 0.7, 'lotus');
    // ---- many faces ----
    const faceMat = rimify(new THREE.MeshStandardMaterial({ color: 0x3d6cc4, emissive: 0x24408a, emissiveIntensity: 1.1, roughness: 0.5 }));
    const head = (x, y, z, s, ghost) => {
      const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s); J.head.add(g);
      const m = ghost ? new THREE.MeshBasicMaterial({ color: Post.enabled ? new THREE.Color(1.6, 1.2, 0.5) : 0xffd070, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }) : faceMat;
      const sk = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 14), m); sk.scale.set(0.9, 1.08, 1); g.add(sk);
      if (!ghost) for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff6d0 })); e.position.set(sx * 0.036, 0.02, 0.095); g.add(e); }
      const cr = new THREE.Mesh(lathe('kiritS', [[.07, .05], [.06, .09], [.035, .13], [0, .15]], 16), ghost ? m : gold); cr.position.y = 0.08; g.add(cr);
      return g;
    };
    head(-0.19, -0.02, -0.06, 0.88); head(0.19, -0.02, -0.06, 0.88);
    head(-0.33, 0.06, -0.14, 0.74); head(0.33, 0.06, -0.14, 0.74);
    for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.42; head(Math.sin(a) * 0.36, 0.3 + Math.cos(a) * 0.1, -0.22, 0.68, true); }
    // ---- cosmic mandala behind the form ----
    const halo = new THREE.Group(); halo.position.set(0, 1.55, -0.55); root.add(halo); this.halo = halo;
    const hb = (hex, k, op) => new THREE.MeshBasicMaterial({ color: Post.enabled ? new THREE.Color(hex).multiplyScalar(k) : hex, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    for (const [r, t, k] of [[1.4, 0.022, 3], [1.15, 0.014, 2.4], [0.78, 0.02, 3], [0.5, 0.012, 2]]) halo.add(new THREE.Mesh(new THREE.TorusGeometry(r, t, 8, 96), hb(0xffc850, k, 0.9)));
    const rayGeo = new THREE.PlaneGeometry(0.03, 1); rayGeo.translate(0, 0.5, 0);
    for (let i = 0; i < 72; i++) {
      const r = new THREE.Mesh(rayGeo, hb(i % 2 ? 0xffe8a0 : 0xffa830, 2.2, 0.55));
      const len = i % 3 === 0 ? 1.4 : i % 3 === 1 ? 0.95 : 0.7;
      r.scale.y = len; r.position.set(0, 0, 0); r.rotation.z = i / 72 * TAU; r.translateY(0.52); halo.add(r);
    }
    this.miniChakras = [];
    for (let i = 0; i < 12; i++) {
      const c = Weapons.chakraMesh(); c.scale.setScalar(0.11); c.rotation.x = PI / 2;
      const a = i / 12 * TAU; c.position.set(Math.cos(a) * 1.28, Math.sin(a) * 1.28, 0.02); halo.add(c); this.miniChakras.push(c);
    }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: FX.softTex, color: Post.enabled ? new THREE.Color(2.2, 1.6, 0.7) : 0xffd890, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.85, fog: false }));
    glow.scale.set(4.4, 4.4, 1); halo.add(glow);
    const bodyGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: FX.softTex, color: Post.enabled ? new THREE.Color(0.8, 1.1, 2.2) : 0x9fc0ff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.5, fog: false }));
    bodyGlow.scale.set(2.4, 3.6, 1); bodyGlow.position.y = 1.0; root.add(bodyGlow);
    // lotus pedestal of light
    const ped = new THREE.Group(); root.add(ped);
    for (let i = 0; i < 16; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), hb(0xff9ac0, 1.8, 0.55)); p.scale.set(0.5, 0.25, 1.4); const a = i / 16 * TAU; p.position.set(Math.sin(a) * 0.42, 0.02, Math.cos(a) * 0.42); p.rotation.y = a; ped.add(p); }
    return root;
  },

  starField() {
    const n = 2600, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * TAU, v = Math.random() * 0.95 + 0.05, r = 700;
      pos[i * 3] = Math.cos(u) * Math.sqrt(1 - v * v) * r; pos[i * 3 + 1] = v * r; pos[i * 3 + 2] = Math.sin(u) * Math.sqrt(1 - v * v) * r;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ color: Post.enabled ? new THREE.Color(2, 1.9, 1.6) : 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
    const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = -0.5;
    return p;
  },

  /* ---------- the darshan sequence ---------- */
  begin(done) {
    const P = G.player;
    this.active = true; this.t = 0;
    const A = P.rig.root.position.clone();
    let D = U.v3(-P.pos.x, 0, -P.pos.z);
    if (D.length() < 4) D.set(Math.sin(P.chYaw), 0, Math.cos(P.chYaw));
    D.normalize();
    const at = P.pos.clone().addScaledVector(D, 58); at.y = World.heightAt(at.x, at.z);
    this.at = at; this.D = D; this.A = A;
    const form = this.form = this.build();
    form.position.copy(at); form.position.y -= 40; form.rotation.y = Math.atan2(-D.x, -D.z);
    form.scale.setScalar(this.S * 0.4);
    G.scene.add(form);
    this.stars = this.starField(); G.scene.add(this.stars);
    // Krishna leaves the reins: he IS the form now
    const K = G.chariot; K.krishna.root.visible = false; K.aura.visible = false; K.halo.visible = false;
    P.victory = false; P.pranam = true; P.locked = true; P.drawing = false;
    P.bodyYaw = Math.atan2(D.x, D.z);
    for (const u of G.units) if (u.team === 'kaurava' && u.alive && !u.isStructure) { u.retreatT = 99; u.state = 'retreat'; }
    Weather.set('darshan', 4);
    FX.flash('#fff2c8', 0.9); Sfx.conch(); Sfx.bless(); setTimeout(() => Sfx.chakraSummon(), 900);
    const S = this.S, H = 1.8 * S;
    const side = U.v3(D.z, 0, -D.x);
    const pt = (v, ...k) => { const r = v.clone(); for (let i = 0; i < k.length; i += 2) r.addScaledVector(k[i], k[i + 1]); return r; };
    const UP = U.v3(0, 1, 0);
    const arr = v => [v.x, v.y, v.z];
    const G0 = at.clone();
    const shots = [
      { dur: 6, fov: 60, from: { p: arr(pt(A, D, -5, UP, 1.4, side, 1)), l: arr(pt(A, D, 10, UP, 5)) }, to: { p: arr(pt(A, D, -6.5, UP, 2.2, side, 1.6)), l: arr(pt(G0, UP, H * 0.8)) },
        lines: [['Narrator', 'The Chakravyuha lay broken. Then, on the field of Kurukshetra, Krishna revealed to Arjuna his universal form.']] },
      { dur: 9, fov: 62, from: { p: arr(pt(A, side, 16, UP, 1.2, D, 4)), l: arr(pt(G0, UP, H * 0.55)) }, to: { p: arr(pt(A, side, 22, UP, 4, D, -2)), l: arr(pt(G0, UP, H * 0.75)) },
        lines: [['Krishna', 'Behold, Partha, my forms by the hundreds and the thousands, divine, of many colours and many shapes.'],
                ['Krishna', 'See the whole universe, all that moves and all that stands still, gathered here in my body.']] },
      { dur: 7, fov: 50, from: { p: arr(pt(A, D, 3.2, UP, 1.9, side, 1)), l: arr(pt(A, UP, 1.5)) }, to: { p: arr(pt(A, D, 2.4, UP, 1.7, side, 0.4)), l: arr(pt(A, UP, 1.55)) },
        lines: [['Arjuna', 'O Lord, in your body I see all the gods and every kind of being. I see no end, no middle, and no beginning to you.']] },
      { dur: 9, fov: 58, from: { p: arr(pt(A, D, -2, UP, 3)), l: arr(pt(G0, UP, H * 0.9)) }, to: { p: arr(pt(G0, D, -30, UP, H * 0.85)), l: arr(pt(G0, UP, H * 0.92)) },
        lines: [['Krishna', 'I am Time, the mighty destroyer of worlds. Even without you, these warriors would not have stood.'],
                ['Krishna', 'Therefore rise, Dhananjaya. You were only the instrument. Win glory, and walk the path of dharma.']] },
      { dur: 6, fov: 60, from: { p: arr(pt(G0, D, -30, UP, H * 0.85)), l: arr(pt(G0, UP, H * 0.85)) }, to: { p: arr(pt(A, D, -18, UP, 12, side, 6)), l: arr(pt(G0, UP, H * 0.55)) },
        lines: [['Arjuna', 'My delusion is gone, Keshava. By your grace I remember who I am. I will do as you say.']] }
    ];
    Cine.play(shots, () => { this.end(); done && done(); });
  },
  update(dt) {
    if (!this.active || !this.form) return;
    this.t += dt;
    const f = this.form, k = U.smooth(U.clamp(this.t / 3.2, 0, 1));
    f.position.y = this.at.y - 40 * (1 - k);
    f.scale.setScalar(this.S * (0.4 + 0.6 * k));
    this.halo.rotation.z += dt * 0.12;
    for (const c of this.miniChakras) c.rotation.y += dt * 4;
    for (const a of this.arms) {
      a.g.rotation.x = a.base.x + Math.sin(G.time * 0.6 + a.ph) * 0.07;
      a.g.rotation.z = a.base.z + Math.sin(G.time * 0.45 + a.ph) * 0.05;
      if (a.item.userData.spin) a.item.rotation.z += dt * 6;
    }
    // divine posture: right palm raised in blessing, the gaze over Arjuna
    Chars.animate(this.rig, { speed: 0 }, dt);
    const J = this.rig.J;
    J.shoulderR.rotation.set(-1.25, 0, -0.25); J.elbowR.rotation.set(-1.25, 0, 0);
    J.shoulderL.rotation.set(-0.5, 0, 0.2); J.elbowL.rotation.set(-0.9, 0, 0);
    J.head.rotation.x = 0.22;
    // stars and golden light
    this.stars.position.copy(G.camera.position);
    this.stars.material.opacity = Math.min(1, this.t / 4);
    if (Math.random() < 0.9) {
      const r = this.S * U.rand(0.5, 1.6), a = Math.random() * TAU;
      FX.emit('gold', { x: this.at.x + Math.cos(a) * r, y: this.at.y + U.rand(0, this.S * 2.2), z: this.at.z + Math.sin(a) * r }, 2, { spd: 1.5, up: 2, scale: 3.5 });
    }
    if (this.t < 3.5 && Math.random() < 0.6) FX.emit('gold', this.at, 6, { spd: 10, up: 8, scale: 4 });
  },
  end() {
    if (!this.active) return;
    this.active = false;
    if (this.form) G.scene.remove(this.form);
    if (this.stars) G.scene.remove(this.stars);
    this.form = this.stars = null;
    const K = G.chariot; K.krishna.root.visible = true; K.aura.visible = true; K.halo.visible = true;
    const P = G.player; P.pranam = false; P.victory = true;
    Weather.set('victory', 2);
    FX.flash('#fff6e0', 0.7);
  }
};
