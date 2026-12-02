/* ============================================================
   KRISHNA — divine charioteer & guide. Chariot with four white
   horses follows Arjuna (breadcrumb navigation), offers
   blessings (heal + astra refill) and watches the battlefield.
   ============================================================ */
'use strict';
class KrishnaChariot {
  constructor() {
    const g = this.grp = new THREE.Group();
    this.chariot = World.chariotModel({ wood: 0x7a4a20 });
    this.chariot.traverse(o => { if (o.isMesh) o.castShadow = true; });
    g.add(this.chariot);
    // Hanuman banner (Kapidhvaja)
    this.flagGrp = World.makeFlag(this.chariot, U.v3(-1.2, 1.0, -0.9), 'pandava', 3.0);
    // horses
    this.horses = [];
    [[-1.1, 3.6], [-0.37, 3.6], [0.37, 3.6], [1.1, 3.6]].forEach(([x, z]) => {
      const h = World.horseModel(0xf4f0e8); h.position.set(x, 0, z); h.scale.setScalar(0.9);
      h.traverse(o => { if (o.isMesh) o.castShadow = true; }); g.add(h); this.horses.push(h);
    });
    // reins
    const rg = new THREE.BufferGeometry().setFromPoints([U.v3(0, 1.6, 1.0), U.v3(-0.8, 2.0, 3.4), U.v3(0, 1.6, 1.0), U.v3(0.8, 2.0, 3.4)]);
    g.add(new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0x3a2010 })));
    // Krishna, seated at the front holding the reins
    this.krishna = Chars.build(Chars.KRISHNA);
    this.krishna.root.position.set(0, 0.95, 0.55);
    this.chariot.add(this.krishna.root);
    // divine aura
    const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: FX.softTex, color: 0x7ab0ff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.35 }));
    aura.scale.set(2.2, 2.2, 1); aura.position.set(0, 2.6, 0.55); this.chariot.add(aura); this.aura = aura;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.02, 6, 32), new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending }));
    halo.position.set(0, 2.66, 0.38); this.chariot.add(halo); this.halo = halo;
    G.scene.add(g);
    this.pos = new THREE.Vector3(); this.yaw = 0; this.speed = 0; this.trailIdx = -1; this.blessCd = 0; this.side = -1.2;
    this.talkT = 0; this.stuckT = 0; this.mode = 'follow'; this.hold = null;
    this.place(World.campPos.clone().add(U.v3(-6, 0, 6)), PI);
  }
  place(p, yaw) { this.pos.copy(p); this.pos.y = World.heightAt(p.x, p.z); this.yaw = yaw; this.trailIdx = -1; this.sync(0); }
  pushOut(p, r) {
    // chariot footprint approximated by two circles (body + horses)
    const pts = [[0, 0, 1.6], [0, 3.4, 1.4]];
    for (const [ox, oz, cr] of pts) {
      const cx = this.pos.x + Math.sin(this.yaw) * oz, cz = this.pos.z + Math.cos(this.yaw) * oz;
      const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz), m = cr + r;
      if (d < m && d > 1e-3) { p.x = cx + dx / d * m; p.z = cz + dz / d * m; }
    }
  }
  update(dt) {
    const P = G.player;
    this.blessCd = Math.max(0, this.blessCd - dt);
    this.talkT = Math.max(0, this.talkT - dt);
    if (P && P.mounted) {
      // Arjuna's war chariot: Krishna drives wherever Partha wills
      this.pos.copy(P.pos); this.yaw = P.chYaw; this.speed = P.speed || 0;
      this.sync(dt, this.speed);
      if (Math.abs(this.speed) > 4 && Math.random() < 0.6) FX.emit('dust', this.pos.clone().add(_v1.set(-Math.sin(this.yaw) * 1.2, 0.2, -Math.cos(this.yaw) * 1.2)), 2, { spd: 1.2, scale: 1.4 });
      return;
    }
    let goal = null;
    if (this.mode === 'hold' && this.hold) goal = this.hold;
    else if (P && P.alive) goal = Nav.followGoal(this, 9);
    let spd = 0;
    if (goal) {
      const d = U.dist2D(goal, this.pos);
      const want = d > 3 ? Math.min(11, 2 + d * 0.9) : 0;
      this.speed = U.damp(this.speed, want, 2.5, dt);
      if (this.speed > 0.2) {
        const ty = Math.atan2(goal.x - this.pos.x, goal.z - this.pos.z);
        this.yaw = U.dampAngle(this.yaw, ty, 2.2, dt);
        const before = this.pos.clone();
        this.pos.x += Math.sin(this.yaw) * this.speed * dt; this.pos.z += Math.cos(this.yaw) * this.speed * dt;
        World.collide(this.pos, 1.5);
        const moved = U.dist2D(before, this.pos);
        if (moved < this.speed * dt * 0.3) this.stuckT += dt; else this.stuckT = Math.max(0, this.stuckT - dt);
      }
      spd = this.speed;
      if (P && (this.pos.distanceTo(P.pos) > 55 || this.stuckT > 3) && this.mode === 'follow') { this.divineArrive(); }
    }
    this.sync(dt, spd);
    // dust from wheels
    if (spd > 3 && Math.random() < 0.5) FX.emit('dust', this.pos.clone(), 2, { spd: 1, scale: 1.2 });
  }
  divineArrive() {
    const P = G.player;
    if (P && P.mounted) { FX.emit('gold', this.pos.clone().setY(this.pos.y + 1.5), 60, { spd: 3, scale: 1.4 }); return; }
    FX.emit('gold', this.pos.clone().setY(this.pos.y + 1.5), 50, { spd: 3, scale: 1.4 });
    const a = P.camYaw + PI + 0.7;
    const p = U.v3(P.pos.x + Math.sin(a) * 9, 0, P.pos.z + Math.cos(a) * 9);
    World.collide(p, 2);
    if (World.bandOf(p) !== World.bandOf(P.pos)) { p.set(P.pos.x - Math.sin(P.camYaw) * 6, 0, P.pos.z - Math.cos(P.camYaw) * 6); World.collide(p, 2); }
    this.place(p, P.camYaw); this.stuckT = 0; this.speed = 0;
    FX.emit('gold', this.pos.clone().setY(this.pos.y + 1.5), 80, { spd: 4, scale: 1.6 });
    FX.light(this.pos, 0xffd070, 12, 1, 20);
  }
  sync(dt, spd = 0) {
    this.grp.position.copy(this.pos); this.grp.rotation.y = this.yaw;
    const ahead = World.heightAt(this.pos.x + Math.sin(this.yaw) * 3, this.pos.z + Math.cos(this.yaw) * 3);
    this.grp.rotation.x = U.clamp(-(ahead - this.pos.y) / 3, -0.3, 0.3) * 0.5;
    for (const w of this.chariot.userData.wheels) w.rotation.x += spd * dt / 0.9;
    const t = G.time;
    this.horses.forEach((h, i) => {
      const gal = U.clamp(spd / 6, 0, 1);
      h.userData.legs.forEach((l, k) => { l.rotation.x = Math.sin(t * (4 + gal * 8) + k * 1.6 + i) * (0.08 + gal * 0.6); });
      h.position.y = Math.abs(Math.sin(t * 10 + i)) * 0.12 * gal;
    });
    Chars.animate(this.krishna, { seated: true, talk: this.talkT > 0, point: this.pointT > 0 }, dt || 0.016);
    this.krishna.J.shoulderL.rotation.x = this.krishna.J.shoulderR.rotation.x = -0.9 + Math.sin(G.time * 6) * 0.06 * Math.min(1, Math.abs(spd) / 6);
    if (this.pointT > 0) this.pointT -= dt;
    // the Hanuman banner steps aside when the camera rides close to it
    if (this.flagGrp && G.camera) { const fp = this.flagGrp.getWorldPosition(_v2); fp.y += 2; this.flagGrp.visible = G.state === 'menu' || fp.distanceTo(G.camera.position) > 4.2; }
    this.aura.material.opacity = 0.28 + Math.sin(t * 2) * 0.08;
    this.halo.rotation.z = t * 0.5;
  }
  talk(dur) { this.talkT = dur; }
  bless() {
    const P = G.player;
    if (this.blessCd > 0) { UI.toast(`Krishna's blessing returns in ${Math.ceil(this.blessCd)}s`); return; }
    this.blessCd = 45;
    P.hp = P.maxHp; P.stamina = 100; P.refill();
    Sfx.bless(); FX.emit('heal', P.pos.clone().setY(P.pos.y + 1), 70, { spd: 2 }); FX.emit('gold', P.pos.clone().setY(P.pos.y + 1.5), 50, { spd: 3 });
    FX.ring(P.pos, 0xffd060, 4, 0.8);
    Story.say('Krishna', U.pick(['Rise, Partha. My strength flows in you.', 'Take heart, Dhananjaya. The quiver of the gods is full again.', 'Fear is the only enemy that can enter your chariot. Cast it out.', 'Remember: you are only the instrument. Act without hesitation.']));
    G.emit('blessed');
  }
}
