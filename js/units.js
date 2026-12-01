/* ============================================================
   UNITS & AI: Kaurava warriors (formation / patrol / alert /
   chase / attack / retreat), Pandava allies, war drums,
   training dummies and the Jayadratha boss.
   ============================================================ */
'use strict';
const ETYPES = {
  infantry: { hp: 70, speed: 3.4, reach: 1.8, dmg: 9, cd: 1.7, atk: 'swing', detect: 26, score: 100, name: 'Kaurava Infantry' },
  archer:   { hp: 50, speed: 3.0, reach: 0, dmg: 7, cd: 2.8, detect: 36, score: 120, ranged: [13, 30], name: 'Kaurava Archer' },
  shield:   { hp: 110, speed: 2.5, reach: 2.4, dmg: 10, cd: 2.0, atk: 'thrust', detect: 24, score: 150, shield: true, name: 'Shield Warrior' },
  spear:    { hp: 80, speed: 3.2, reach: 2.5, dmg: 11, cd: 1.8, atk: 'thrust', detect: 28, score: 120, name: 'Formation Guard' },
  elite:    { hp: 190, speed: 4.6, reach: 1.9, dmg: 14, cd: 1.25, atk: 'swing', detect: 34, score: 350, shield: true, dodge: true, name: 'Kaurava Maharathi' },
  trainee:  { hp: 40, speed: 2.6, reach: 1.7, dmg: 3, cd: 2.4, atk: 'swing', detect: 60, score: 20, name: 'Sparring Warrior' },
  boss:     { hp: 2200, speed: 3.6, reach: 3.0, dmg: 20, cd: 1.6, atk: 'slam', detect: 60, score: 3000, name: 'Jayadratha, King of Sindhu' }
};
const ATYPES = {
  bhima:  { rig: 'BHIMA', hp: 500, speed: 4.8, reach: 2.6, dmg: 45, cd: 1.5, atk: 'slam', name: 'Bhima' },
  nakula: { rig: 'NAKULA', hp: 260, speed: 5.2, reach: 1.9, dmg: 24, cd: 1.1, atk: 'swing', name: 'Nakula' },
  sahadeva:{ rig: 'SAHADEVA', hp: 260, speed: 5.2, reach: 1.9, dmg: 24, cd: 1.1, atk: 'swing', name: 'Sahadeva' },
  yudhi:  { rig: 'YUDHI', hp: 300, speed: 4.0, reach: 2.5, dmg: 20, cd: 1.6, atk: 'thrust', name: 'Yudhishthira' }
};

// floating overhead markers
const Marks = {
  tex: {},
  get(ch, color) {
    const k = ch + color; if (this.tex[k]) return this.tex[k];
    return this.tex[k] = U.canvasTex(64, 64, (g) => { g.font = 'bold 52px Georgia'; g.textAlign = 'center'; g.fillStyle = '#000'; g.fillText(ch, 34, 52); g.fillStyle = color; g.fillText(ch, 32, 50); });
  }
};

class Unit {
  constructor() { this.alive = true; this.pos = new THREE.Vector3(); this.knock = new THREE.Vector3(); this.yaw = 0; this.y0 = 0; this.vy = 0; this.lift = 0; }
  hitSpheres() {
    const s = this.scale || 1, p = this.pos, low = this.crouch ? 0.7 : 1;
    this._hs = this._hs || [{ c: new THREE.Vector3(), r: 0.45 * s }, { c: new THREE.Vector3(), r: 0.21 * s, head: true }];
    this._hs[0].c.set(p.x, p.y + 1.0 * s * low, p.z); this._hs[1].c.set(p.x, p.y + 1.63 * s * low, p.z);
    return this._hs;
  }
}

class Warrior extends Unit {
  constructor(kind, team, pos, opts = {}) {
    super();
    this.kind = kind; this.team = team;
    this.cfg = Object.assign({}, team === 'kaurava' ? ETYPES[kind] : ATYPES[kind]);
    if (opts.hpMul) this.cfg.hp *= opts.hpMul;
    this.hp = this.maxHp = this.cfg.hp;
    this.name = opts.name || this.cfg.name;
    const preset = team === 'kaurava' ? Chars.KAURAVA[kind] : Chars[this.cfg.rig];
    this.rig = Chars.build(preset);
    this.scale = preset.scale || 1;
    this.pos.copy(pos); this.pos.y = World.heightAt(pos.x, pos.z);
    this.home = this.pos.clone(); this.yaw = opts.yaw != null ? opts.yaw : Math.random() * TAU;
    this.state = opts.state || 'idle'; this.alert = 0; this.target = null; this.lastSeen = new THREE.Vector3();
    this.cdT = U.rand(0.5, 1.5); this.atk = null; this.hitT = 0; this.staggerT = 0; this.burnT = 0; this.slowT = 0; this.deadT = 0;
    this.patrol = opts.patrol || null; this.patrolIdx = 0; this.waitT = 0;
    this.tower = opts.tower || 0; // platform height
    this.band = World.bandOf(this.pos);
    this.slot = Math.random() * TAU; this.dodgeCd = 0; this.retreatT = 0; this.lostT = 0; this.drawT = 0; this.shotAt = null;
    this.leader = opts.leader || null; this.offset = opts.offset || null;
    this.anchor = opts.anchor || null; this.followPlayer = !!opts.follow; this.trailIdx = -1;
    this.wounded = 0; this.tag = opts.tag || null; this.speedMul = opts.speedMul || 1;
    this.kills = 0;
    this.stationary = !!opts.stationary;
    G.scene.add(this.rig.root);
    // overhead UI
    const mk = new THREE.Sprite(new THREE.SpriteMaterial({ map: Marks.get('!', '#ff3a20'), depthTest: false, transparent: true }));
    mk.scale.set(0.5, 0.5, 1); mk.position.y = 2.35 * this.scale; mk.visible = false; mk.renderOrder = 10;
    this.rig.root.add(mk); this.mark = mk;
    if (team === 'kaurava') {
      const hb = new THREE.Group(); hb.position.y = 2.1 * this.scale;
      const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.08), new THREE.MeshBasicMaterial({ color: 0x220000, depthTest: false, transparent: true, opacity: 0.7 }));
      const fg = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.06), new THREE.MeshBasicMaterial({ color: 0xd02a1a, depthTest: false }));
      fg.geometry.translate(0.44, 0, 0); fg.position.x = -0.44; fg.position.z = 0.001;
      bg.renderOrder = 10; fg.renderOrder = 11; hb.add(bg, fg); hb.visible = false; this.rig.root.add(hb);
      this.hbar = { grp: hb, fg, t: 0 };
    } else if (team === 'pandava') {
      // ally name tag
      const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: U.canvasTex(256, 48, (g) => { g.font = 'bold 30px Georgia'; g.textAlign = 'center'; g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillText(this.name, 130, 36); g.fillStyle = '#7fc8ff'; g.fillText(this.name, 128, 34); }), depthTest: false, transparent: true }));
      tag.scale.set(1.6, 0.3, 1); tag.position.y = 2.3 * this.scale; tag.renderOrder = 10; this.rig.root.add(tag); this.tagSprite = tag;
    }
    this.rig.root.position.copy(this.pos);
    G.units.push(this); G.entities.push(this);
  }

  get isEnemy() { return this.team === 'kaurava'; }

  takeDamage(amt, info = {}) {
    if (!this.alive || this.wounded > 0) return 0;
    if (this.invuln) { if (info.pos) FX.hitSpark(info.pos, 0xffe080); Sfx.hitMetal(this.pos); return -1; }
    // shield block from the front (normal arrows / melee)
    if (this.cfg.shield && info.dir && !info.area && this.staggerT <= 0 && this.state === 'combat' && info.type !== 'chakra') {
      const fwdX = Math.sin(this.yaw), fwdZ = Math.cos(this.yaw);
      const dot = -(info.dir.x * fwdX + info.dir.z * fwdZ) / (Math.hypot(info.dir.x, info.dir.z) || 1);
      if (dot > 0.45 && !info.head) {
        amt *= info.type === 'agni' ? 0.6 : 0.12;
        Sfx.hitMetal(this.pos); if (info.pos) FX.hitSpark(info.pos);
        if (info.byPlayer) { UI.popText('BLOCKED', info.pos || this.pos, '#c8c8c8'); G.emit('blocked', this); }
        this.alert = 1; this.enterCombat(info.source);
        this.hp -= amt; if (this.hp <= 0) this.die(info); else this.showBar();
        return amt;
      }
    }
    this.hp -= amt; this.hitT = 0.3;
    this.showBar();
    if (this.team === 'kaurava') { this.alert = 1; this.enterCombat(info.source); }
    if (this.hp <= 0) {
      if (this.team === 'pandava') { this.wounded = 10; this.hp = 0; UI.feed(`${this.name} is wounded!`, '#ff9a60'); G.emit('allyWounded', this); return amt; }
      this.die(info);
    } else if (this.team === 'kaurava' && !this.isBoss && this.hp < this.maxHp * 0.22 && this.kind !== 'elite' && Math.random() < 0.4 && this.retreatT <= 0) {
      this.retreatT = U.rand(2.5, 4); Sfx.shout(this.pos, 1.3);
      this.alertOthers(28);
    }
    return amt;
  }
  showBar() { if (this.hbar) { this.hbar.t = 4; this.hbar.fg.scale.x = Math.max(0.001, this.hp / this.maxHp); } }
  die(info = {}) {
    if (!this.alive) return;
    this.alive = false; this.hp = 0; this.deadT = 0; this.atk = null;
    this.deadDir = info.dir ? (Math.sin(this.yaw) * info.dir.x + Math.cos(this.yaw) * info.dir.z > 0 ? -1 : 1) : 1;
    this.mark.visible = false; if (this.hbar) this.hbar.grp.visible = false;
    Sfx.dying(this.pos);
    FX.emit('dust', this.pos.clone().setY(this.pos.y + 0.4), 12, { spd: 2, scale: 1.2 });
    G.emit('kill', { unit: this, info });
  }
  enterCombat(src) {
    if (this.team !== 'kaurava') return;
    if (this.state !== 'combat' && this.state !== 'retreat') {
      this.state = 'combat'; this.markT = 1.5; this.mark.material.map = Marks.get('!', '#ff3a20'); this.mark.visible = true;
      if (Math.random() < 0.6) Sfx.shout(this.pos, U.rand(0.8, 1.2));
      this.alertOthers(22);
    }
    if (src && src.alive !== false && src.team && src.team !== this.team) this.target = src;
  }
  alertOthers(r) {
    for (const u of G.units) if (u !== this && u.alive && u.enterCombat && u.team === 'kaurava' && u.state !== 'combat' && u.pos.distanceTo(this.pos) < r && (u.band === this.band || u.pos.distanceTo(this.pos) < 8)) {
      u.alert = 1; setTimeout(() => u.alive && u.enterCombat(this.target), 200 + Math.random() * 500);
    }
  }

  // candidate hostile targets
  foes() {
    if (this.team === 'kaurava') {
      const l = [];
      if (G.player && G.player.alive) l.push(G.player);
      for (const u of G.units) if (u.team === 'pandava' && u.alive && u.wounded <= 0) l.push(u);
      return l;
    }
    return G.units.filter(u => u.team === 'kaurava' && u.alive && !u.isStructure);
  }
  canSee(t, range) {
    const d = this.pos.distanceTo(t.pos);
    if (d > range) return false;
    const tb = World.bandOf(t.pos);
    if (tb !== this.band && d > 7 && !this.tower) return false;
    return true;
  }

  update(dt) {
    const rig = this.rig;
    if (!this.alive) {
      this.deadT += dt;
      Chars.animate(rig, { dead: true, deadT: this.deadT, deadDir: this.deadDir }, dt);
      if (this.burnT > 0) { this.burnT -= dt; if (Math.random() < 0.5) FX.emit('fire', this.pos.clone().setY(this.pos.y + 0.3), 1, { scale: 0.8 }); }
      if (this.deadT > 7) rig.root.position.y -= dt * 0.25;
      if (this.deadT > 11) this.remove();
      return;
    }
    // statuses
    let spdMul = this.speedMul;
    if (this.burnT > 0) {
      this.burnT -= dt; this.hp -= 9 * dt; this.showBar();
      if (Math.random() < 0.7) FX.emit('fire', this.pos.clone().setY(this.pos.y + U.rand(0.5, 1.7) * this.scale), 1, { scale: 0.7, up: 1 });
      if (this.hp <= 0) { this.die({ type: 'agni', byPlayer: true }); return; }
    }
    if (this.slowT > 0) { this.slowT -= dt; spdMul *= 0.45; if (Math.random() < 0.3) FX.emit('mist', this.pos.clone().setY(this.pos.y + 1), 1, { scale: 0.5 }); }
    Chars.setTint(rig, this.burnT > 0 ? 0xff4a00 : this.slowT > 0 ? 0x2060ff : 0xff0000, this.burnT > 0 ? 0.6 : this.slowT > 0 ? 0.5 : this.hitT > 0.15 ? 0.6 : 0);
    this.hitT = Math.max(0, this.hitT - dt);
    this.staggerT = Math.max(0, this.staggerT - dt);
    this.cdT -= dt; this.dodgeCd -= dt;
    if (this.wounded > 0) {
      this.wounded -= dt;
      if (this.wounded <= 0) { this.hp = this.maxHp * 0.6; UI.feed(`${this.name} rises again!`, '#7fc8ff'); }
      Chars.animate(rig, { kneel: true }, dt); this.place(dt); return;
    }
    if (this.tagSprite) this.tagSprite.visible = this.pos.distanceTo(G.camera.position) > 7;
    if (this.team === 'pandava' && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + 4 * dt);
    // knockback physics
    const kn = this.knock.lengthSq() > 0.01;
    if (kn) {
      this.pos.addScaledVector(this.knock, dt); this.knock.multiplyScalar(Math.exp(-4 * dt));
    }
    if (this.lift > 0 || this.vy !== 0) { this.vy -= 22 * dt; this.lift += this.vy * dt; if (this.lift <= 0) { this.lift = 0; this.vy = 0; } }

    let move = new THREE.Vector3(), speed = 0, faceTo = null, block = false;
    if (this.staggerT <= 0) {
      if (this.ai) this.ai(dt);
      else if (this.team === 'kaurava') this.thinkEnemy(dt);
      else this.thinkAlly(dt);
      if (this.wantMove) { move.copy(this.wantMove); speed = this.wantSpeed * spdMul; }
      faceTo = this.wantFace; block = this.wantBlock;
    }
    // attack timeline
    let attackAnim = null;
    if (this.atk) {
      this.atk.t += dt / this.atk.dur * (this.slowT > 0 ? 0.6 : 1);
      if (!this.atk.hit && this.atk.t >= this.atk.strike) { this.atk.hit = true; this.strike(); }
      if (this.atk.t >= 1) this.atk = null; else attackAnim = { t: this.atk.t, type: this.atk.type };
      speed *= 0.2;
    }
    // separation
    if (speed > 0 || kn) {
      for (const u of G.units) {
        if (u === this || !u.alive) continue;
        const dx = this.pos.x - u.pos.x, dz = this.pos.z - u.pos.z, d2 = dx * dx + dz * dz, m = 0.9 * (this.scale + u.scale) / 2;
        if (d2 < m * m && d2 > 1e-4) { const d = Math.sqrt(d2); move.x += dx / d * 1.2; move.z += dz / d * 1.2; }
      }
    }
    if (move.lengthSq() > 1e-4 && speed > 0) {
      move.y = 0; move.normalize();
      this.pos.addScaledVector(move, speed * dt);
      if (!faceTo) this.yaw = U.dampAngle(this.yaw, Math.atan2(move.x, move.z), 8, dt);
    }
    if (faceTo) this.yaw = U.dampAngle(this.yaw, Math.atan2(faceTo.x - this.pos.x, faceTo.z - this.pos.z), 7, dt);
    if (!this.tower) World.collide(this.pos, 0.4 * this.scale);
    // nobody stands inside Arjuna's chariot
    const PL = G.player;
    if (PL && PL.mounted && !this.tower) {
      const dx = this.pos.x - PL.pos.x, dz = this.pos.z - PL.pos.z, dd = Math.hypot(dx, dz), mm = PL.bodyR + 0.4 * this.scale;
      if (dd < mm && dd > 1e-3) { this.pos.x = PL.pos.x + dx / dd * mm; this.pos.z = PL.pos.z + dz / dd * mm; }
    }
    this.place(dt);
    // footsteps
    if (speed > 2.5 && Math.random() < dt * 3 && this.pos.distanceToSquared(G.camera.position) < 400) Sfx.step(this.pos, true);
    // distance culling: far warriors are hidden and not animated
    const cd2 = this.pos.distanceToSquared(G.camera.position), far = G.mobile ? 62 : 110;
    rig.root.visible = cd2 < far * far || this.isBoss;
    if (!rig.root.visible) { if (this.rollT > 0) this.rollT -= dt; return; }
    // animation
    Chars.animate(rig, {
      speed: speed > 0.1 ? speed : 0, attack: attackAnim, block, hit: this.hitT, stagger: this.staggerT > 0 ? 1 : 0,
      aim: this.drawT > 0 ? 1 : 0, draw: this.drawT > 0 ? U.clamp(this.drawT / 1.1, 0, 1) : 0, pitch: 0, nocked: this.drawT > 0,
      roll: this.rollT > 0 ? 1 - this.rollT / 0.5 : 0, talk: this.talkT > 0
    }, dt);
    if (this.rollT > 0) this.rollT -= dt;
    if (this.talkT > 0) this.talkT -= dt;
    // overhead ui
    if (this.markT > 0) { this.markT -= dt; if (this.markT <= 0) this.mark.visible = false; }
    if (this.hbar) {
      this.hbar.t -= dt; this.hbar.grp.visible = this.hbar.t > 0;
      if (this.hbar.grp.visible) this.hbar.grp.quaternion.copy(G.camera.quaternion).premultiply(_q.copy(rig.root.quaternion).invert());
    }
  }
  place(dt) {
    const gy = this.tower ? this.home.y : World.heightAt(this.pos.x, this.pos.z);
    this.pos.y = gy + this.lift;
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.yaw;
    this.band = World.bandOf(this.pos);
  }

  startAttack() {
    const type = this.cfg.atk || 'swing';
    const dur = type === 'slam' ? 1.25 : type === 'thrust' ? 1.0 : 0.95;
    this.atk = { t: 0, dur: dur, strike: type === 'slam' ? 0.55 : 0.48, type, hit: false };
    this.cdT = this.cfg.cd * U.rand(0.85, 1.3);
    if (this.team === 'kaurava' && this.target === G.player) this.telegraph = 0.4;
  }
  strike() {
    const t = this.target; if (!t || t.alive === false) return;
    Sfx.swordSwing(this.pos);
    if (this.cfg.atk === 'slam') {
      const p = this.pos.clone(); p.x += Math.sin(this.yaw) * 1.5; p.z += Math.cos(this.yaw) * 1.5;
      FX.emit('dust', p, 25, { spd: 5, scale: 1.4 }); FX.ring(p, 0xd0a060, 4, 0.4, 0.6); FX.shake(this.team === 'pandava' ? 0.1 : 0.3);
      Sfx.drum(p, true);
      for (const f of this.foes()) {
        const d = f.pos.distanceTo(p);
        if (d < this.cfg.reach + 1.2) Combat.damage(f, this.cfg.dmg, { source: this, dir: _v1.subVectors(f.pos, this.pos).normalize().clone(), knock: 7, melee: true });
      }
      return;
    }
    const d = this.pos.distanceTo(t.pos);
    const ang = Math.abs(U.angDiff(this.yaw, Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z)));
    if (d < this.cfg.reach + (t.bodyR || 0) + 0.6 && ang < 1.1) {
      Combat.damage(t, this.cfg.dmg, { source: this, dir: _v1.subVectors(t.pos, this.pos).normalize().clone(), melee: true, knock: 2.5 });
    }
  }

  /* -------- Kaurava brain -------- */
  thinkEnemy(dt) {
    this.wantMove = null; this.wantSpeed = 0; this.wantFace = null; this.wantBlock = false;
    const P = G.player;
    // perception
    if (this.state !== 'combat' && this.state !== 'retreat') {
      let best = null, bd = 1e9;
      for (const f of this.foes()) {
        let range = this.cfg.detect;
        if (f === P && P.crouch) range *= 0.45;
        if (!this.canSee(f, range)) continue;
        const d = this.pos.distanceTo(f.pos);
        const ang = Math.abs(U.angDiff(this.yaw, Math.atan2(f.pos.x - this.pos.x, f.pos.z - this.pos.z)));
        if (ang > 1.1 && d > 7) continue;
        const dw = d - (f === P ? 6 : 0);
        if (dw < bd) { bd = dw; best = f; }
      }
      if (best) { bd = Math.max(0, bd);
        this.alert += dt * (1.8 * (1 - bd / (this.cfg.detect + 1)) + 0.35);
        this.lastSeen.copy(best.pos);
        if (this.alert > 0.3 && this.state !== 'suspicious') { this.state = 'suspicious'; this.mark.material.map = Marks.get('?', '#ffd040'); this.mark.visible = true; this.markT = 99; }
        if (this.alert >= 1) { this.target = best; this.enterCombat(best); }
      } else { this.alert = Math.max(0, this.alert - dt * 0.25); if (this.state === 'suspicious' && this.alert < 0.2) { this.state = 'idle'; this.mark.visible = false; } }
    }
    if (this.state === 'suspicious') { this.wantFace = this.lastSeen; if (this.alert > 0.6 && !this.stationary) { this.wantMove = _v2.subVectors(this.lastSeen, this.pos); this.wantSpeed = this.cfg.speed * 0.4; } return; }
    if (this.state === 'idle') return this.doPatrol(dt);
    if (this.state === 'return') {
      const d = this.pos.distanceTo(this.home);
      if (d < 1.5) { this.state = 'idle'; return; }
      this.wantMove = _v2.subVectors(this.home, this.pos); this.wantSpeed = this.cfg.speed * 0.6; return;
    }
    // combat: validate target
    let t = this.target;
    if (!t || t.alive === false || t.wounded > 0) {
      t = null; let bd = 1e9;
      for (const f of this.foes()) { const d = this.pos.distanceTo(f.pos) - (f === P ? 4 : 0); if (d < bd && this.canSee(f, this.cfg.detect * 1.6)) { bd = d; t = f; } }
      this.target = t;
    }
    if (!t) { this.lostT += dt; if (this.lostT > 3) { this.state = 'return'; this.lostT = 0; } return; }
    const d = this.pos.distanceTo(t.pos);
    if (!this.canSee(t, this.cfg.detect * 2.2)) { this.lostT += dt; if (this.lostT > 4) { this.state = 'return'; this.target = null; this.lostT = 0; } } else this.lostT = 0;
    this.lastSeen.copy(t.pos);
    // retreat
    if (this.retreatT > 0) {
      this.retreatT -= dt;
      this.wantMove = _v2.subVectors(this.pos, t.pos); this.wantSpeed = this.cfg.speed * 1.1;
      if (this.retreatT <= 0) this.state = 'combat';
      return;
    }
    // shield raise when player aims at me
    if (this.cfg.shield && t === P && P.aiming && d < 40) this.wantBlock = true;
    // elite: dodge incoming aimed shot
    if (this.cfg.dodge && this.dodgeCd <= 0 && P.drawing && P.aimTarget === this && d > 5 && Math.random() < dt * 1.2) {
      this.dodgeCd = 3.5; this.rollT = 0.5;
      const s = Math.random() < 0.5 ? 1 : -1;
      this.knock.set(Math.cos(this.yaw) * 9 * s, 0, -Math.sin(this.yaw) * 9 * s);
      Sfx.roll();
    }
    if (this.cfg.ranged) return this.archerCombat(dt, t, d);
    this.wantFace = t.pos;
    if (this.atk) return;
    // surround slots so they don't stack
    const reach = this.cfg.reach + (t.bodyR || 0);
    if (d > reach * 0.9) {
      const ring = Math.min(d, reach * 0.85);
      const goal = _v3.set(t.pos.x + Math.sin(this.slot) * ring, 0, t.pos.z + Math.cos(this.slot) * ring);
      if (d > 6) goal.copy(t.pos);
      this.wantMove = _v2.subVectors(goal, this.pos); this.wantSpeed = this.stationary ? 0 : this.cfg.speed * (d > 8 ? 1.25 : 1);
    }
    if (d < reach + 0.3 && this.cdT <= 0) {
      // limit simultaneous attackers on the player (fairness)
      const busy = G.units.filter(u => u.alive && u.atk && u.target === t).length;
      if (busy < 2 || t !== P) this.startAttack(); else this.cdT = 0.4;
    }
  }
  archerCombat(dt, t, d) {
    this.wantFace = t.pos;
    const [mn, mx] = this.cfg.ranged;
    if (this.drawT > 0) {
      this.drawT += dt;
      if (this.drawT > 1.1) {
        this.drawT = 0; this.cdT = this.cfg.cd * U.rand(0.8, 1.4);
        const from = this.pos.clone(); from.y += 1.5 * this.scale; from.x += Math.sin(this.yaw) * 0.5; from.z += Math.cos(this.yaw) * 0.5;
        const aimP = t.pos.clone(); aimP.y += 1.1 + (t.deckH || 0);
        if (t.vel) aimP.addScaledVector(t.vel, d / 42 * 0.7);
        const spread = 1.3 + d * 0.05; aimP.x += U.rand(-spread, spread) * 0.6; aimP.z += U.rand(-spread, spread) * 0.6; aimP.y += U.rand(-0.4, 0.6);
        Weapons.enemyArrow(from, aimP, 42, this.cfg.dmg, this);
      }
      return;
    }
    if (!this.stationary && !this.tower) {
      if (d < mn) { this.wantMove = _v2.subVectors(this.pos, t.pos); this.wantSpeed = this.cfg.speed; }
      else if (d > mx) { this.wantMove = _v2.subVectors(t.pos, this.pos); this.wantSpeed = this.cfg.speed; }
      else { // strafe
        this.strafeT = (this.strafeT || 0) - dt; if (this.strafeT <= 0) { this.strafeT = U.rand(1.5, 3); this.strafeDir = Math.random() < 0.5 ? 1 : -1; }
        const dx = t.pos.x - this.pos.x, dz = t.pos.z - this.pos.z;
        this.wantMove = _v2.set(-dz * this.strafeDir, 0, dx * this.strafeDir); this.wantSpeed = this.cfg.speed * 0.5;
      }
    }
    if (this.cdT <= 0 && d < mx * 1.3) { this.drawT = 0.01; if (t === G.player) this.telegraph = 1.1; }
  }
  doPatrol(dt) {
    // formation follower
    if (this.leader && this.leader.alive && this.leader.state === 'idle') {
      const L = this.leader, o = this.offset;
      const goal = _v3.set(L.pos.x + Math.cos(L.yaw) * o.x + Math.sin(L.yaw) * o.z, 0, L.pos.z - Math.sin(L.yaw) * o.x + Math.cos(L.yaw) * o.z);
      const d = U.dist2D(goal, this.pos);
      if (d > 0.4) { this.wantMove = _v2.subVectors(goal, this.pos); this.wantSpeed = Math.min(this.cfg.speed, d * 1.5 + 0.5); }
      else this.yaw = U.dampAngle(this.yaw, L.yaw, 3, dt);
      return;
    }
    if (!this.patrol || this.stationary) { if (this.post != null) this.yaw = U.dampAngle(this.yaw, this.post, 2, dt); return; }
    if (this.waitT > 0) { this.waitT -= dt; return; }
    const goal = this.patrol[this.patrolIdx];
    if (U.dist2D(goal, this.pos) < 1) { this.patrolIdx = (this.patrolIdx + 1) % this.patrol.length; this.waitT = U.rand(1, 3); return; }
    this.wantMove = _v2.subVectors(goal, this.pos); this.wantSpeed = this.cfg.speed * 0.42;
  }

  /* -------- Pandava ally brain -------- */
  thinkAlly(dt) {
    this.wantMove = null; this.wantSpeed = 0; this.wantFace = null;
    const P = G.player;
    const anchor = this.followPlayer ? P.pos : this.anchor;
    // engage nearest foe near my anchor
    let t = this.target;
    if (!t || !t.alive || t.pos.distanceTo(anchor) > 30) {
      t = null; let bd = 16;
      for (const f of this.foes()) { const d = f.pos.distanceTo(this.pos); if (d < bd && (World.bandOf(f.pos) === this.band || d < 6) && f.pos.distanceTo(anchor) < 26) { bd = d; t = f; } }
      this.target = t;
    }
    if (t) {
      const d = this.pos.distanceTo(t.pos);
      this.wantFace = t.pos;
      if (!this.atk) {
        if (d > this.cfg.reach * 0.85) { this.wantMove = _v2.subVectors(t.pos, this.pos); this.wantSpeed = this.cfg.speed; }
        else if (this.cdT <= 0) this.startAttack();
      }
      return;
    }
    // follow / hold position
    if (this.followPlayer) {
      const goal = Nav.followGoal(this, 6 + (this.kind === 'sahadeva' ? 2 : 0));
      const d = U.dist2D(goal, this.pos);
      if (d > 1.2) { this.wantMove = _v2.subVectors(goal, this.pos); this.wantSpeed = Math.min(this.cfg.speed * 1.15, 1.5 + d); }
      if (this.pos.distanceTo(P.pos) > 60) Nav.teleportNear(this, 6);
    } else if (anchor) {
      const d = U.dist2D(anchor, this.pos);
      if (d > 2) { this.wantMove = _v2.subVectors(anchor, this.pos); this.wantSpeed = this.cfg.speed * 0.6; }
      else if (this.lookAt) this.wantFace = this.lookAt;
    }
  }

  remove() {
    this.alive = false; this.removed = true;
    G.scene.remove(this.rig.root);
    G.units.splice(G.units.indexOf(this), 1);
    const i = G.entities.indexOf(this); if (i >= 0) G.entities.splice(i, 1);
  }
}
const _q = new THREE.Quaternion();

/* ---------------- navigation helpers ---------------- */
const Nav = {
  // goal for a follower: direct if same band, else walk the player's breadcrumb trail
  followGoal(u, keep) {
    const P = G.player, trail = P.trail;
    if (World.bandOf(u.pos) === World.bandOf(P.pos) && u.pos.distanceTo(P.pos) < 30) {
      u.trailIdx = -1;
      const back = _v3.set(P.pos.x - Math.sin(P.yaw + (u.side || 0.6)) * keep, 0, P.pos.z - Math.cos(P.yaw + (u.side || 0.6)) * keep);
      return back;
    }
    if (u.trailIdx < P.trailBase || u.trailIdx >= P.trailBase + trail.length) {
      let bi = 0, bd = 1e9;
      trail.forEach((p, i) => { const d = U.dist2D(p, u.pos); if (d < bd) { bd = d; bi = i; } });
      u.trailIdx = P.trailBase + bi;
    }
    let p = trail[u.trailIdx - P.trailBase];
    if (!p) return P.pos;
    if (U.dist2D(p, u.pos) < 1.8 && u.trailIdx < P.trailBase + trail.length - 1) { u.trailIdx++; p = trail[u.trailIdx - P.trailBase]; }
    return p;
  },
  teleportNear(u, dist) {
    const P = G.player;
    const a = P.yaw + PI + U.rand(-0.8, 0.8);
    const p = U.v3(P.pos.x + Math.sin(a) * dist, 0, P.pos.z + Math.cos(a) * dist);
    World.collide(p, 1);
    if (World.bandOf(p) !== World.bandOf(P.pos)) p.copy(P.pos).add(U.v3(1.5, 0, 1.5));
    FX.emit('gold', u.pos.clone().setY(u.pos.y + 1), 30, { spd: 2, scale: 1.3 });
    u.pos.copy(p); u.trailIdx = -1;
    FX.emit('gold', u.pos.clone().setY(u.pos.y + 1), 40, { spd: 2.5, scale: 1.4 });
  }
};

/* ---------------- structures ---------------- */
class Dummy extends Unit {
  constructor(pos) {
    super();
    this.team = 'dummy'; this.isStructure = true; this.hp = 1; this.scale = 1;
    this.pos.copy(pos); this.pos.y = World.heightAt(pos.x, pos.z);
    const g = this.mesh = new THREE.Group();
    const straw = M('straw', 0xc8a860, { roughness: 1 }), wood = M('dwood', 0x5a3a20);
    mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.0), wood, g, 0, 0.5, 0);
    const body = new THREE.Group(); body.position.y = 1.0; g.add(body); this.body = body;
    mesh(new THREE.CylinderGeometry(0.25, 0.3, 0.8, 8), straw, body, 0, 0.1, 0);
    mesh(new THREE.SphereGeometry(0.2, 10, 8), straw, body, 0, 0.68, 0);
    mesh(new THREE.BoxGeometry(1.0, 0.1, 0.1), wood, body, 0, 0.35, 0);
    const tgt = U.canvasTex(64, 64, (c) => { ['#c02020', '#f0e0c0', '#c02020', '#f0e0c0', '#c02020'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(32, 32, 30 - i * 6, 0, TAU); c.fill(); }); });
    mesh(new THREE.CircleGeometry(0.24, 16), new THREE.MeshStandardMaterial({ map: tgt }), body, 0, 0.1, 0.31);
    g.position.copy(this.pos); g.rotation.y = PI; G.scene.add(g);
    this.alive = true; this.spin = 0; this.respawnT = 0; this.hits = 0;
    G.entities.push(this);
  }
  hitSpheres() { this._hs = this._hs || [{ c: new THREE.Vector3(), r: 0.38 }, { c: new THREE.Vector3(), r: 0.22, head: true }]; this._hs[0].c.set(this.pos.x, this.pos.y + 1.1, this.pos.z); this._hs[1].c.set(this.pos.x, this.pos.y + 1.68, this.pos.z); return this._hs; }
  takeDamage(amt, info) {
    if (!this.alive) return 0;
    this.spin = 12; this.hits++; Sfx.hitWood(this.pos);
    FX.emit('chips', this.pos.clone().setY(this.pos.y + 1.1), 10, { c0: 0xd8b870, c1: 0xa08040 });
    this.alive = false; this.respawnT = 3;
    G.emit('dummyHit', this);
    return amt;
  }
  update(dt) {
    this.spin = U.damp(this.spin, 0, 2, dt); this.body.rotation.y += this.spin * dt;
    this.body.rotation.x = U.damp(this.body.rotation.x, this.alive ? 0 : -1.2, 6, dt);
    if (!this.alive) { this.respawnT -= dt; if (this.respawnT <= 0) this.alive = true; }
  }
  remove() { G.scene.remove(this.mesh); const i = G.entities.indexOf(this); if (i >= 0) G.entities.splice(i, 1); this.removed = true; }
}

class WarDrum extends Unit {
  constructor(pos, opts = {}) {
    super();
    this.team = 'kaurava'; this.isStructure = true; this.hp = this.maxHp = opts.hp || 60; this.scale = 1.2; this.name = 'War Drum';
    this.pos.copy(pos); this.pos.y = World.heightAt(pos.x, pos.z); this.tag = opts.tag;
    const g = this.mesh = new THREE.Group();
    const wood = M('drumwood', 0x6a2a10), skinM = M('drumskin', 0xe0d0b0, { roughness: 0.9 });
    for (const a of [0, 2.1, 4.2]) mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.3), wood, g, Math.sin(a) * 0.7, 0.6, Math.cos(a) * 0.7, Math.cos(a) * 0.2, 0, -Math.sin(a) * 0.2);
    this.drum = mesh(new THREE.SphereGeometry(0.95, 16, 10, 0, TAU, 0, PI / 2), wood, g, 0, 1.15, 0, PI, 0, 0);
    mesh(new THREE.CircleGeometry(0.95, 20), skinM, g, 0, 1.16, 0, -PI / 2);
    mesh(new THREE.TorusGeometry(0.95, 0.04, 5, 24), GOLD(), g, 0, 1.15, 0, PI / 2);
    this.makeFlag = World.makeFlag(g, U.v3(0.9, 0, -0.6).add(new THREE.Vector3()), 'kaurava', 3.5);
    g.position.copy(this.pos); G.scene.add(g);
    this.alive = true; this.beatT = Math.random();
    this.silent = !!opts.silent;
    G.entities.push(this); G.units.push(this);
    this.knock = new THREE.Vector3();
  }
  hitSpheres() { this._hs = this._hs || [{ c: new THREE.Vector3(), r: 1.1 }]; this._hs[0].c.set(this.pos.x, this.pos.y + 1.0, this.pos.z); return this._hs; }
  takeDamage(amt, info) {
    if (!this.alive) return 0;
    this.hp -= amt; Sfx.hitWood(this.pos); FX.emit('chips', this.pos.clone().setY(this.pos.y + 1.2), 8);
    UI.popText(Math.max(0, Math.ceil(this.hp)) + '', info && info.pos || this.pos, '#ffcc66');
    if (this.hp <= 0) {
      this.alive = false; Sfx.woodBreak(this.pos);
      FX.emit('chips', this.pos.clone().setY(this.pos.y + 1), 60, { spd: 9 }); FX.emit('dust', this.pos.clone().setY(this.pos.y + 0.5), 30, { spd: 4, scale: 2 });
      FX.shake(0.3);
      this.drum.visible = false; this.mesh.rotation.z = 0.5; this.mesh.position.y -= 0.4;
      G.emit('drumDestroyed', this);
    }
    return amt;
  }
  update(dt) {
    if (!this.alive || this.silent) return;
    this.beatT -= dt;
    if (this.beatT <= 0) { this.beatT = 0.75; Sfx.drum(this.pos, true); this.drum.scale.y = 1.06; }
    this.drum.scale.y = U.damp(this.drum.scale.y, 1, 10, dt);
  }
  remove() { this.removed = true; this.alive = false; G.scene.remove(this.mesh); let i = G.entities.indexOf(this); if (i >= 0) G.entities.splice(i, 1); i = G.units.indexOf(this); if (i >= 0) G.units.splice(i, 1); }
}

/* ---------------- Jayadratha (boss) ---------------- */
class Boss extends Warrior {
  constructor(pos) {
    super('boss', 'kaurava', pos, { name: 'Jayadratha' });
    this.isBoss = true; this.phase = 1; this.state = 'idle'; this.special = 4; this.volleyT = 6;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(3.4, 32, 20), new THREE.MeshStandardMaterial({ color: 0xffc040, emissive: 0xff9a20, emissiveIntensity: 1.2, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
    dome.visible = false; G.scene.add(dome); this.dome = dome;
  }
  setDome(on) {
    this.invuln = on; this.dome.visible = on;
    if (on) { FX.emit('gold', this.pos.clone().setY(this.pos.y + 1.5), 80, { spd: 6, scale: 1.4 }); Sfx.chakraSummon(); }
    else { FX.emit('gold', this.pos.clone().setY(this.pos.y + 1.5), 120, { spd: 10, scale: 1.6 }); FX.ring(this.pos, 0xffc040, 10, 0.8); Sfx.hitMetal(this.pos); FX.shake(0.4); }
  }
  ai(dt) {
    this.wantMove = null; this.wantSpeed = 0; this.wantFace = null;
    const P = G.player; if (!P.alive) return;
    this.target = P; this.state = 'combat';
    const d = this.pos.distanceTo(P.pos);
    this.wantFace = P.pos;
    if (this.dome.visible) {
      this.dome.position.copy(this.pos).setY(this.pos.y + 1);
      this.dome.rotation.y += dt * 0.6;
      this.dome.material.opacity = 0.22 + Math.sin(G.time * 4) * 0.06;
      // retreat to centre
      if (this.pos.length() > 2) { this.wantMove = _v2.set(-this.pos.x, 0, -this.pos.z); this.wantSpeed = this.cfg.speed; }
      return;
    }
    const enraged = this.phase >= 3;
    const spd = this.cfg.speed * (enraged ? 1.35 : 1);
    this.volleyT -= dt;
    if (this.atk) return;
    // spear volley when far
    if (d > 11 && this.volleyT <= 0) {
      this.volleyT = enraged ? 4 : 6.5;
      this.startAttack(); this.atk.type = 'thrust'; this.atk.volley = true;
      const n = enraged ? 5 : 3;
      for (let i = 0; i < n; i++) setTimeout(() => {
        if (!this.alive) return;
        const from = this.pos.clone(); from.y += 2;
        const aimP = P.pos.clone(); aimP.y += 1 + (P.deckH || 0); aimP.x += (i - (n - 1) / 2) * 2.2;
        Weapons.enemyArrow(from, aimP, 38, 12, this, 'spear');
      }, 400 + i * 120);
      return;
    }
    const bR = this.cfg.reach + (P.bodyR || 0);
    if (d > bR * 0.9) { this.wantMove = _v2.subVectors(P.pos, this.pos); this.wantSpeed = spd * (d > 15 ? 1.4 : 1); }
    if (d < bR + 0.8 && this.cdT <= 0) { this.startAttack(); this.cdT *= enraged ? 0.6 : 1; }
  }
  strike() {
    if (this.atk && this.atk.volley) return;
    // ground slam shockwave
    const p = this.pos.clone(); p.x += Math.sin(this.yaw) * 2; p.z += Math.cos(this.yaw) * 2;
    FX.emit('dust', p, 50, { spd: 8, scale: 2 }); FX.ring(p, 0xffb040, 8, 0.6, 0.9); FX.emit('ember', p, 30, { spd: 8, up: 4 });
    FX.shake(0.7); Sfx.fireBoom(p);
    const P = G.player;
    const dd = P.pos.distanceTo(p);
    if (dd < 5.5 + (P.bodyR || 0)) Combat.damage(P, this.cfg.dmg * (dd < 3 ? 1 : 0.6) * (this.phase >= 3 ? 1.25 : 1), { source: this, dir: _v1.subVectors(P.pos, this.pos).normalize().clone(), knock: 10, melee: true });
    for (const u of G.units) if (u.team === 'pandava' && u.alive && u.pos.distanceTo(p) < 5) Combat.damage(u, 30, { source: this, knock: 10, dir: _v1.subVectors(u.pos, p).normalize().clone() });
  }
  takeDamage(amt, info) {
    const r = super.takeDamage(this.phase === 3 ? amt : amt, info);
    if (this.alive && this.phase === 1 && this.hp < this.maxHp * 0.6) { this.phase = 2; G.emit('bossPhase', 2); }
    return r;
  }
  die(info) { super.die(info); this.dome.visible = false; G.emit('bossDead', this); }
  remove() { G.scene.remove(this.dome); super.remove(); }
}
