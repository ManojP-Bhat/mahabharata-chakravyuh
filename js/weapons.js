/* ============================================================
   WEAPONS: modular arrow definitions, projectile physics,
   elemental astras (Agni / Varuna / Vayu), Sudarshana Chakra,
   damage & area resolution.
   ============================================================ */
'use strict';
const ARROWS = {
  normal: { key: 1, id: 'normal', name: 'Bana', label: 'Normal Arrow', color: 0xd8c8a0, dmg: 34, speed: 92, grav: 7 },
  agni:   { key: 2, id: 'agni', name: 'Agni Astra', label: 'Fire Arrow', color: 0xff6a1a, dmg: 38, speed: 80, grav: 6, max: 3, regen: 7, area: 4.8, areaDmg: 34 },
  varuna: { key: 3, id: 'varuna', name: 'Varuna Astra', label: 'Water Arrow', color: 0x3aa8ff, dmg: 24, speed: 80, grav: 6, max: 3, regen: 7, area: 6, areaDmg: 16 },
  vayu:   { key: 4, id: 'vayu', name: 'Vayu Astra', label: 'Wind Arrow', color: 0xd8f6ff, dmg: 20, speed: 100, grav: 3, max: 2, regen: 9, area: 7.5, areaDmg: 14 },
  chakra: { key: 5, id: 'chakra', name: 'Sudarshana Chakra', label: 'Divine Discus', color: 0xffc040, cd: 16, dmg: 170 }
};
const ARROW_ORDER = ['normal', 'agni', 'varuna', 'vayu', 'chakra'];

class Projectile {
  constructor(o) {
    Object.assign(this, o);
    this.prev = this.pos.clone(); this.life = 6; this.stuck = false; this.alive = true;
    this.mesh = o.kind === 'spear' ? Weapons.spearMesh() : Chars.arrowMesh(o.def ? o.def.color : 0x998866, o.def && o.def.id !== 'normal');
    if (o.def && o.def.id !== 'normal') {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: FX.softTex, color: o.def.color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      s.scale.set(1.2, 1.2, 1); s.position.z = 0.85; this.mesh.add(s);
      this.tip = Weapons.tipFX(o.def.id); this.mesh.add(this.tip); this.mesh.scale.setScalar(1.6);
    }
    this.mesh.position.copy(this.pos);
    G.scene.add(this.mesh);
    G.projectiles.push(this);
  }
  update(dt) {
    if (this.stuck) { this.life -= dt; if (this.life <= 0) this.remove(); return; }
    this.life -= dt; if (this.life <= 0) return this.remove();
    this.prev.copy(this.pos);
    this.vel.y -= this.grav * dt;
    this.pos.addScaledVector(this.vel, dt);
    this.mesh.position.copy(this.pos);
    this.mesh.lookAt(_v1.copy(this.pos).add(this.vel));
    if (this.tip) Weapons.animTip(this.tip, G.time);
    const tp = this._tp || (this._tp = new THREE.Vector3()); tp.copy(this.vel).normalize().multiplyScalar(1.45).add(this.pos);
    // trails
    const id = this.def ? this.def.id : 'enemy';
    if (id === 'agni') { FX.emit('fire', tp, 4, { spd: 0.5, scale: 0.75 }); FX.emit('fire', this.pos, 2, { spd: 0.3, scale: 0.5 }); FX.emit('ember', tp, 1, { spd: 1 }); }
    else if (id === 'varuna') { FX.emit('mist', tp, 2, { spd: 0.3, scale: 0.55 }); FX.emit('water', tp, 2, { spd: 0.6, scale: 0.6 }); }
    else if (id === 'vayu') { for (let i = 0; i < 3; i++) { const a = G.time * 30 + i * 2.1; FX.emit('wind', { x: tp.x + Math.cos(a) * 0.3, y: tp.y + Math.sin(a) * 0.3, z: tp.z }, 1, { spd: 0.2, scale: 0.45 }); } }
    else if (id === 'normal') FX.emit('trail', this.pos, 1, { spd: 0 });
    // entity hits
    let best = null, bt = 2, head = false;
    const d = _v2.subVectors(this.pos, this.prev);
    const a = d.dot(d);
    for (const e of G.entities) {
      if (!e.alive || e === this.owner || e.team === this.team) continue;
      if (e.team === 'dummy' && this.team !== 'pandava') continue;
      if (e.wounded > 0 || (e === G.player && G.player.iframes > 0)) continue;
      for (const s of e.hitSpheres()) {
        const f = _v3.subVectors(this.prev, s.c);
        const b = 2 * f.dot(d), c = f.dot(f) - s.r * s.r;
        const disc = b * b - 4 * a * c; if (disc < 0) continue;
        let t = c < 0 ? 0 : (-b - Math.sqrt(disc)) / (2 * a);
        if (t >= 0 && t <= 1 && (t < bt || (t === bt && s.head))) { bt = t; best = e; head = !!s.head; }
      }
    }
    if (best) {
      const hp = this.prev.clone().addScaledVector(d, bt);
      return this.impact(hp, best, head);
    }
    // dodge feedback: enemy arrow narrowly missed the rolling player
    const solid = World.solidAt(this.pos);
    if (solid) {
      // step back to surface
      for (let i = 0; i < 6; i++) { const m = _v3.lerpVectors(this.prev, this.pos, 0.5); if (World.solidAt(m)) this.pos.copy(m); else this.prev.copy(m); }
      return this.impact(this.pos.clone(), null, false, solid);
    }
  }
  impact(p, ent, head, surface) {
    const def = this.def, id = def ? def.id : 'enemy';
    const dir = this.vel.clone().normalize();
    if (this.team === 'pandava') {
      if (ent) {
        G.stats.hits++;
        let dmg = def.dmg * this.power * (head ? 2.2 : 1);
        Combat.damage(ent, dmg, { byPlayer: true, head, dir, pos: p, type: id, source: G.player, knock: id === 'normal' ? 1.5 : 0 });
        if (ent.isStructure) Sfx.hitWood(p); else { Sfx.hitFlesh(p); FX.emit('blood', p, 6, { spd: 2 }); }
        if (head && !ent.isStructure) { Sfx.headshot(); UI.popText('HEADSHOT', p, '#ffd040', true); }
        else Sfx.hitmark();
        UI.hitMarker(head);
      } else {
        if (surface === 'wall' || surface === 'gate' || surface === 'stone') { Sfx.hitMetal(p); FX.hitSpark(p); }
        else { Sfx.hitWood(p); FX.emit('dust', p, 5, { spd: 1.5, scale: 0.6 }); }
      }
      if (id === 'agni') Weapons.agniBurst(p);
      else if (id === 'varuna') Weapons.varunaBurst(p);
      else if (id === 'vayu') Weapons.vayuBurst(p);
    } else {
      if (ent) {
        Combat.damage(ent, this.dmg, { source: this.owner, dir, pos: p, ranged: true, knock: this.kind === 'spear' ? 5 : 1 });
        if (ent !== G.player) Sfx.hitFlesh(p);
      } else { FX.emit('dust', p, 4, { spd: 1, scale: 0.5 }); }
    }
    // stick the arrow
    if (id === 'normal' || id === 'enemy') {
      this.stuck = true; this.life = ent ? 5 : 8;
      this.mesh.position.copy(p).addScaledVector(dir, 0.25);
      if (ent && ent.rig && ent !== G.player) ent.rig.root.attach(this.mesh);
      else if (ent && ent.mesh) ent.mesh.attach(this.mesh);
      else if (ent === G.player) { this.remove(); }
    } else this.remove();
  }
  remove() {
    this.alive = false;
    if (this.mesh.parent) this.mesh.parent.remove(this.mesh);
    const i = G.projectiles.indexOf(this); if (i >= 0) G.projectiles.splice(i, 1);
  }
}

/* ---------------- Sudarshana Chakra ---------------- */
class Chakra {
  constructor(owner) {
    this.owner = owner; this.alive = true; this.state = 'rise'; this.t = 0; this.life = 10;
    this.pos = owner.rig.root.position.clone().add(U.v3(0, 2.7, 0));
    this.vel = new THREE.Vector3(); this.hit = new Set(); this.targets = []; this.spinSnd = 0;
    this.mesh = Weapons.chakraMesh();
    this.mesh.position.copy(this.pos); this.mesh.scale.setScalar(0.01);
    G.scene.add(this.mesh);
    G.projectiles.push(this);
    Sfx.chakraSummon();
    FX.emit('gold', this.pos, 60, { spd: 3, scale: 1.2 });
    FX.light(this.pos, 0xffc040, 20, 1.2, 20);
  }
  pickTargets() {
    const P = G.player, fwd = P.camForward();
    const list = G.units.filter(u => u.alive && u.team === 'kaurava' && !u.invuln && u.pos.distanceTo(P.pos) < 42).map(u => {
      const to = _v1.subVectors(u.pos, P.pos); const dist = to.length(); to.normalize();
      return { u, score: dist - to.dot(fwd) * 25, dot: to.dot(fwd) };
    }).filter(x => x.dot > -0.1 || x.u.pos.distanceTo(P.pos) < 8).sort((a, b) => a.score - b.score).slice(0, 7);
    this.targets = list.map(x => x.u);
    this.forward = fwd.clone();
  }
  update(dt) {
    this.t += dt; this.life -= dt;
    const spin = this.state === 'rise' ? 18 : 30;
    this.mesh.rotation.y += spin * dt;
    this.mesh.children[1].material.rotation += dt * 2;
    if (Math.random() < 0.8) FX.emit('gold', this.pos, 2, { spd: 0.6, scale: 0.8 });
    if (this.state !== 'rise') {
      for (let i = 0; i < 2; i++) { const a = Math.random() * TAU; FX.emit('spark', { x: this.pos.x + Math.cos(a) * 0.7, y: this.pos.y, z: this.pos.z + Math.sin(a) * 0.7 }, 1, { spd: 2, c1: 0xffa000 }); }
    }
    this.spinSnd -= dt; if (this.spinSnd <= 0) { this.spinSnd = 0.22; Sfx.chakraSpin(this.pos); }
    const P = G.player;
    if (this.state === 'rise') {
      this.pos.copy(P.rig.root.position).add(U.v3(Math.sin(P.bodyYaw) * 0.3, 2.7, Math.cos(P.bodyYaw) * 0.3));
      this.mesh.scale.setScalar(Math.min(1, this.t / 0.45));
      if (this.t > 0.55) { this.state = 'seek'; this.pickTargets(); this.t = 0; G.slowmo(0.35, 0.35); FX.ring(P.pos, 0xffc040, 7, 0.6); }
    } else if (this.state === 'seek') {
      let tgt = this.targets.find(u => u.alive && !this.hit.has(u));
      let goal;
      if (tgt) goal = _v1.copy(tgt.pos).setY(tgt.pos.y + 1.1 * tgt.scale);
      else if (this.t < 1.0 && this.hit.size === 0) goal = _v1.copy(P.pos).addScaledVector(this.forward, 40).setY(P.pos.y + 1.6);
      else { this.state = 'return'; goal = P.pos; }
      const desired = _v2.subVectors(goal, this.pos).normalize().multiplyScalar(36);
      this.vel.lerp(desired, 1 - Math.exp(-9 * dt));
      this.pos.addScaledVector(this.vel, dt);
      // cut through anything along the way
      for (const u of G.units) {
        if (!u.alive || u.team !== 'kaurava' || this.hit.has(u)) continue;
        const c = _v3.copy(u.pos).setY(u.pos.y + 1.1 * u.scale);
        if (c.distanceTo(this.pos) < 1.3 * u.scale) {
          this.hit.add(u);
          const dmg = u.isBoss ? 220 : ARROWS.chakra.dmg;
          Combat.damage(u, dmg, { byPlayer: true, dir: this.vel.clone().normalize(), pos: c.clone(), type: 'chakra', source: P, knock: 6 });
          FX.emit('gold', c, 40, { spd: 6, scale: 1.2 }); FX.emit('spark', c, 25, { spd: 10 }); FX.ring(c, 0xffd060, 3, 0.35);
          Sfx.chakraHit(c); FX.shake(0.15);
        }
      }
      for (const e of G.entities) if (e.isStructure && e.alive && e.team === 'kaurava' && !this.hit.has(e) && e.pos.distanceTo(this.pos) < 2) { this.hit.add(e); e.takeDamage(200, { pos: this.pos }); }
      if (this.life < 5) this.state = 'return';
    } else {
      const goal = _v1.copy(P.rig.root.position).setY(P.rig.root.position.y + 1.4);
      const desired = _v2.subVectors(goal, this.pos).normalize().multiplyScalar(42);
      this.vel.lerp(desired, 1 - Math.exp(-10 * dt));
      this.pos.addScaledVector(this.vel, dt);
      if (this.pos.distanceTo(goal) < 1.4 || this.life <= 0) {
        FX.emit('gold', this.pos, 50, { spd: 4 }); Sfx.pickup();
        return this.remove();
      }
    }
    this.mesh.position.copy(this.pos);
    // tilt to direction
    this.mesh.rotation.x = U.damp(this.mesh.rotation.x, this.state === 'rise' ? 0 : 0.25, 5, dt);
  }
  remove() {
    this.alive = false; G.scene.remove(this.mesh);
    const i = G.projectiles.indexOf(this); if (i >= 0) G.projectiles.splice(i, 1);
    if (G.player) G.player.chakraOut = null;
  }
}

const Weapons = {
  // element made visible at the arrowhead: flames, a water orb, spinning wind rings
  tipFX(id) {
    const g = new THREE.Group(); g.position.z = 0.93; g.userData = { id, parts: [] };
    const hdr = (hex, k) => { const c = new THREE.Color(hex); if (Post.enabled) c.multiplyScalar(k); return c; };
    const mb = (hex, k, op) => new THREE.MeshBasicMaterial({ color: hdr(hex, k), transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
    const glow = (hex, k, sc) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: FX.softTex, color: hdr(hex, k), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); s.scale.set(sc, sc, 1); g.add(s); return s; };
    if (id === 'agni') {
      const outer = new THREE.Mesh(this._fo || (this._fo = new THREE.ConeGeometry(0.1, 0.6, 12, 1, true).rotateX(-PI / 2).translate(0, 0, -0.18)), mb(0xff4a08, 3.2, 0.8));
      const mid = new THREE.Mesh(this._fm || (this._fm = new THREE.ConeGeometry(0.07, 0.42, 10, 1, true).rotateX(-PI / 2).translate(0, 0, -0.12)), mb(0xff9a20, 3.6, 0.85));
      const core = new THREE.Mesh(this._fc || (this._fc = new THREE.ConeGeometry(0.04, 0.26, 8, 1, true).rotateX(-PI / 2).translate(0, 0, -0.06)), mb(0xfff0a0, 4, 0.95));
      g.add(outer, mid, core); g.userData.parts = [outer, mid, core];
      glow(0xff7a20, 3, 0.9);
    } else if (id === 'varuna') {
      const orb = new THREE.Mesh(this._wo || (this._wo = new THREE.SphereGeometry(0.085, 16, 12)), mb(0x4ab8ff, 2.6, 0.75));
      const r1 = new THREE.Mesh(this._wr || (this._wr = new THREE.TorusGeometry(0.15, 0.014, 6, 28)), mb(0x9fe0ff, 3, 0.85));
      const r2 = new THREE.Mesh(this._wr, mb(0x2a8aff, 2.6, 0.7)); r2.rotation.x = PI / 2;
      g.add(orb, r1, r2); g.userData.parts = [orb, r1, r2];
      for (let i = 0; i < 4; i++) { const d = new THREE.Mesh(this._wd || (this._wd = new THREE.SphereGeometry(0.025, 8, 6)), mb(0xd8f4ff, 3, 0.9)); d.userData.a = i * PI / 2; g.add(d); g.userData.parts.push(d); }
      glow(0x3aa8ff, 2.6, 0.85);
    } else if (id === 'vayu') {
      for (let i = 0; i < 3; i++) {
        const r = new THREE.Mesh(this._ar || (this._ar = new THREE.TorusGeometry(1, 0.08, 6, 30)), mb(0xe8fbff, 2.6, 0.75 - i * 0.15));
        const s = 0.1 + i * 0.055; r.scale.set(s, s, s); r.position.z = -i * 0.16; g.add(r); g.userData.parts.push(r);
      }
      glow(0xdff8ff, 2.2, 0.75);
    }
    return g;
  },
  animTip(g, t) {
    const u = g.userData, p = u.parts;
    if (u.id === 'agni') p.forEach((m, i) => { const f = 0.8 + Math.random() * 0.5; m.scale.set(1 + Math.sin(t * 30 + i) * 0.12, 1 + Math.cos(t * 26 + i) * 0.12, f); });
    else if (u.id === 'varuna') { p[1].rotation.z = t * 5; p[2].rotation.y = t * 4; p[0].scale.setScalar(1 + Math.sin(t * 9) * 0.12); for (let i = 3; i < p.length; i++) { const a = p[i].userData.a + t * 7; p[i].position.set(Math.cos(a) * 0.15, Math.sin(a) * 0.15, -0.04); } }
    else if (u.id === 'vayu') p.forEach((r, i) => { r.rotation.z = t * (12 + i * 5) * (i % 2 ? -1 : 1); r.rotation.x = Math.sin(t * 6 + i) * 0.3; });
  },
  chakraMesh() {
    const g = new THREE.Group();
    const shape = new THREE.Shape();
    const teeth = 36, R = 0.62, r = 0.5;
    for (let i = 0; i <= teeth * 2; i++) {
      const a = i / (teeth * 2) * TAU, rr = i % 2 ? r : R;
      const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
      i ? shape.lineTo(x, y) : shape.moveTo(x, y);
    }
    const hole = new THREE.Path(); hole.absarc(0, 0, 0.16, 0, TAU, true); shape.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 1, curveSegments: 6 });
    geo.translate(0, 0, -0.02); geo.rotateX(-PI / 2);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffcc50, emissive: 0xffa020, emissiveIntensity: 1.6, metalness: 1, roughness: 0.25 });
    const disc = new THREE.Mesh(geo, mat); g.add(disc);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: FX.softTex, color: 0xffb030, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.9 }));
    glow.scale.set(3.2, 3.2, 1); g.add(glow);
    // inner spokes & ring
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.025, 6, 32), mat); ring.rotation.x = PI / 2; g.add(ring);
    for (let i = 0; i < 8; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.03, 0.36), mat); sp.rotation.y = i * PI / 8 * 2; sp.position.set(Math.sin(i * PI / 4) * 0.25, 0, Math.cos(i * PI / 4) * 0.25); g.add(sp); }
    const outer = new THREE.Mesh(new THREE.RingGeometry(0.62, 1.0, 48), new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
    outer.rotation.x = -PI / 2; g.add(outer);
    g.scale.setScalar(1.15);
    return g;
  },
  spearMesh() {
    const g = new THREE.Group();
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 5).rotateX(PI / 2).translate(0, 0, -0.2), M('shaft', 0x5a3e24)); g.add(s);
    const h = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.4, 5).rotateX(PI / 2).translate(0, 0, 1.0), M('steel', 0xc8ccd4, { metalness: 0.95, roughness: 0.2 })); g.add(h);
    return g;
  },

  playerShoot(type, power, origin, dir) {
    const def = ARROWS[type];
    const speed = def.speed * (0.45 + 0.55 * power);
    new Projectile({ pos: origin.clone(), vel: dir.clone().multiplyScalar(speed), grav: def.grav, def, power: 0.4 + 0.6 * power, owner: G.player, team: 'pandava' });
    G.stats.shots++;
    Sfx.bowRelease(power);
    if (type === 'agni') Sfx.fireLaunch(); else if (type === 'varuna') Sfx.waterLaunch(); else if (type === 'vayu') Sfx.windLaunch();
    if (type !== 'normal') { G.stats.astras++; FX.emit(type === 'agni' ? 'fire' : type === 'varuna' ? 'mist' : 'wind', origin, 20, { spd: 2 }); }
    G.emit('noise', { pos: origin, r: 16 });
  },
  enemyArrow(from, to, speed, dmg, owner, kind) {
    const dir = _v1.subVectors(to, from); const dist = dir.length(); dir.normalize();
    const grav = kind === 'spear' ? 8 : 5;
    // lob compensation
    const tt = dist / speed; const vel = dir.multiplyScalar(speed); vel.y += grav * tt * 0.5;
    new Projectile({ pos: from.clone(), vel: vel.clone(), grav, dmg, owner, team: owner.team, kind });
    Sfx.bowRelease(0.4);
  },

  agniBurst(p) {
    FX.fireExplosion(p, 1); Sfx.fireBoom(p);
    Combat.area(p, ARROWS.agni.area, ARROWS.agni.areaDmg, { type: 'agni', burn: 4.5 });
    G.hazards.push({ type: 'fire', pos: p.clone(), r: 3.2, t: 6, dps: 14 });
    // a fire arrow can't pass the barricade but makes it worse
  },
  varunaBurst(p) {
    FX.waterBurst(p); Sfx.splash(p);
    Combat.area(p, ARROWS.varuna.area, ARROWS.varuna.areaDmg, { type: 'varuna', slow: 5.5, knock: 3 });
    // extinguish
    for (const h of G.hazards) if (h.type === 'fire' && h.pos.distanceTo(p) < 7) { h.t = 0; FX.emit('smoke', h.pos, 8, { c0: 0xdddddd, c1: 0x999999, up: 2 }); }
    for (const u of G.units) if (u.burnT > 0 && u.pos.distanceTo(p) < 7) u.burnT = 0;
    if (World.barricade.burning && World.barricade.pos.distanceTo(p) < 9) { if (World.quenchBarricade()) G.emit('barricadeQuenched'); }
  },
  vayuBurst(p) {
    FX.windBlast(p); Sfx.windBlast(p);
    Combat.area(p, ARROWS.vayu.area, ARROWS.vayu.areaDmg, { type: 'vayu', knock: 17, stagger: 1.6, lift: 6 });
    // blow away enemy projectiles
    for (const pr of G.projectiles) if (pr.team === 'kaurava' && !pr.stuck && pr.pos && pr.pos.distanceTo(p) < 9) { pr.vel.multiplyScalar(-0.6); pr.vel.y += 6; pr.team = 'none'; }
    for (const h of G.hazards) if (h.pos.distanceTo(p) < 8) h.t = Math.min(h.t, 1);
  }
};

/* ---------------- damage resolution ---------------- */
const Combat = {
  damage(t, amt, info = {}) {
    if (!t || t.alive === false) return 0;
    if (t === G.player) return t.takeDamage(amt, info);
    const wasAlive = t.alive;
    const r = t.takeDamage(amt, info);
    if (r === -1) { if (info.byPlayer) UI.popText('IMMUNE', info.pos || t.pos, '#ffd060'); return 0; }
    if (info.byPlayer && r > 0) {
      G.stats.dmgDealt += r;
      if (!t.isStructure) UI.popText(Math.round(r) + '', info.pos || _v1.copy(t.pos).setY(t.pos.y + 2), info.head ? '#ffd040' : info.type === 'agni' ? '#ff8a30' : info.type === 'varuna' ? '#6cc8ff' : info.type === 'vayu' ? '#e8ffff' : info.type === 'chakra' ? '#ffe070' : '#ffffff');
    }
    if (t.isStructure) return r;
    if (wasAlive && t.knock && info.knock && info.dir) {
      const k = info.knock * (t.isBoss ? 0.15 : 1) * (t.cfg && t.cfg.shield && info.type !== 'vayu' ? 0.5 : 1);
      t.knock.x += info.dir.x * k; t.knock.z += info.dir.z * k;
      if (info.lift && !t.isBoss && !t.tower) { t.vy = info.lift; t.lift = Math.max(t.lift, 0.01); }
    }
    if (info.stagger && !t.isBoss) t.staggerT = info.stagger, t.atk = null, t.drawT = 0;
    if (info.burn && t.alive) t.burnT = Math.max(t.burnT || 0, info.burn);
    if (info.slow && t.alive) t.slowT = Math.max(t.slowT || 0, info.slow);
    if (t.tower && info.type === 'vayu' && t.alive) { const h = t.tower; t.tower = 0; t.vy = 3; t.lift = h; t.home.y = World.heightAt(t.pos.x, t.pos.z); setTimeout(() => t.alive && Combat.damage(t, 35, { byPlayer: true, type: 'vayu', source: G.player }), 600); }
    return r;
  },
  area(p, radius, dmg, info) {
    let n = 0;
    for (const e of [...G.entities]) {
      if (!e.alive || e === G.player || e.team === 'pandava') continue;
      const d = _v1.copy(e.pos).setY(e.pos.y + 1).distanceTo(p);
      if (d > radius) continue;
      const dir = _v2.subVectors(e.pos, p).setY(0); if (dir.lengthSq() < 1e-4) dir.set(Math.random() - 0.5, 0, Math.random() - 0.5); dir.normalize();
      Combat.damage(e, dmg * (1 - 0.5 * d / radius), Object.assign({ byPlayer: true, area: true, dir: dir.clone(), pos: e.pos.clone().setY(e.pos.y + 1.2), source: G.player }, info));
      n++;
    }
    return n;
  },
  updateHazards(dt) {
    for (let i = G.hazards.length - 1; i >= 0; i--) {
      const h = G.hazards[i]; h.t -= dt;
      if (h.t <= 0) { G.hazards.splice(i, 1); continue; }
      if (Math.random() < 0.9) for (let k = 0; k < 2; k++) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * h.r; FX.emit('fire', { x: h.pos.x + Math.cos(a) * r, y: World.heightAt(h.pos.x + Math.cos(a) * r, h.pos.z + Math.sin(a) * r) + 0.2, z: h.pos.z + Math.sin(a) * r }, 1, { spd: 0.4, up: 1.5, scale: 0.9 }); }
      if (Math.random() < 0.08) FX.emit('smoke', h.pos, 1, { up: 1.5, scale: 1.2 });
      for (const u of G.units) if (u.alive && u.team === 'kaurava' && !u.isStructure && U.dist2D(u.pos, h.pos) < h.r) { u.burnT = Math.max(u.burnT, 1.5); }
    }
  }
};
