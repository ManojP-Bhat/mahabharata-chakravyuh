/* ============================================================
   PLAYER: Arjuna controller (move / sprint / jump / crouch /
   roll / aim / draw / shoot / weapon switching / chakra) and
   the third-person over-the-shoulder camera.
   ============================================================ */
'use strict';
class Player extends Unit {
  constructor() {
    super();
    this.team = 'pandava'; this.name = 'Arjuna'; this.scale = 1;
    this.rig = Chars.build(Chars.ARJUNA);
    G.scene.add(this.rig.root);
    this.vel = new THREE.Vector3();
    this.camYaw = PI; this.camPitch = -0.08;
    this.aimPoint = new THREE.Vector3(); this.trail = []; this.trailBase = 0;
    this.reset(World.campPos.clone());
    G.entities.push(this);
  }
  reset(pos, yaw = PI) {
    this.pos.copy(pos); this.pos.y = World.heightAt(pos.x, pos.z);
    this.vel.set(0, 0, 0); this.yaw = yaw; this.camYaw = yaw; this.camPitch = -0.08;
    this.alive = true; this.hp = this.maxHp = 100; this.stamina = 100; this.stamDelay = 0;
    this.onGround = true; this.crouch = false; this.aiming = false; this.drawing = false; this.draw = 0; this.aimAmt = 0;
    this.rollT = 0; this.rollDir = new THREE.Vector3(); this.iframes = 0; this.shotCd = 0; this.castT = 0;
    this.weapon = 'normal'; this.chakraCd = 0; this.chakraOut = null; this.lastHurt = 99; this.hitT = 0; this.deadT = 0;
    this.astra = {
      agni: { charges: ARROWS.agni.max, t: 0, unlocked: false },
      varuna: { charges: ARROWS.varuna.max, t: 0, unlocked: false },
      vayu: { charges: ARROWS.vayu.max, t: 0, unlocked: false },
      chakra: { unlocked: false }
    };
    this.trail = [this.pos.clone()]; this.trailBase = 0;
    this.locked = false; this.victory = false;
    this.rig.root.position.copy(this.pos);
  }
  unlock(id, silent) {
    const a = this.astra[id]; if (!a || a.unlocked) return;
    a.unlocked = true;
    if (!silent) { UI.unlockBanner(ARROWS[id]); this.weapon = id; Sfx.bless(); FX.emit('gold', this.pos.clone().setY(this.pos.y + 1.2), 60, { spd: 3 }); }
    UI.refreshWeapons();
  }
  unlockAll() { for (const k of ['agni', 'varuna', 'vayu', 'chakra']) this.unlock(k, true); }
  camForward(out = new THREE.Vector3()) {
    return out.set(Math.sin(this.camYaw) * Math.cos(this.camPitch), Math.sin(this.camPitch), Math.cos(this.camYaw) * Math.cos(this.camPitch));
  }
  hitSpheres() {
    const low = this.crouch ? 0.72 : 1, p = this.pos;
    this._hs = this._hs || [{ c: new THREE.Vector3(), r: 0.42 }, { c: new THREE.Vector3(), r: 0.2, head: true }];
    this._hs[0].c.set(p.x, p.y + 1.0 * low, p.z); this._hs[1].c.set(p.x, p.y + 1.62 * low, p.z);
    return this._hs;
  }
  selectWeapon(id) {
    if (id === this.weapon) return;
    if (id !== 'normal' && !this.astra[id].unlocked) { UI.toast(`${ARROWS[id].name} has not yet been granted by Krishna`); return; }
    this.weapon = id; this.drawing = false; this.draw = 0;
    Sfx.ui(); UI.refreshWeapons();
  }
  canFire(id) {
    if (id === 'normal') return true;
    if (id === 'chakra') return this.astra.chakra.unlocked && this.chakraCd <= 0 && !this.chakraOut;
    return this.astra[id].unlocked && this.astra[id].charges >= 1;
  }
  refill() {
    for (const k of ['agni', 'varuna', 'vayu']) this.astra[k].charges = ARROWS[k].max;
    this.chakraCd = 0; UI.refreshWeapons();
  }

  takeDamage(amt, info = {}) {
    if (!this.alive || G.state !== 'playing') return 0;
    if (this.iframes > 0) { UI.popText('DODGED', _v1.copy(this.pos).setY(this.pos.y + 2), '#9fe8ff'); G.stats.dodges++; return 0; }
    const diff = G.difficulty || 1;
    amt *= diff * (this.crouch && info.ranged ? 0.8 : 1);
    this.hp -= amt; this.lastHurt = 0; this.hitT = 0.3;
    G.stats.dmgTaken += amt;
    Sfx.hurt(); FX.shake(info.melee ? 0.3 : 0.18); G.buzz(info.melee ? 45 : 25);
    UI.hurt(amt, info.source ? info.source.pos : null);
    if (info.knock && info.dir) { this.vel.x += info.dir.x * info.knock; this.vel.z += info.dir.z * info.knock; }
    if (info.knock > 6) { this.drawing = false; this.draw = 0; }
    G.emit('playerHurt', amt);
    if (this.hp <= 0) { this.hp = 0; this.die(); }
    return amt;
  }
  die() {
    this.alive = false; this.deadT = 0; this.drawing = false;
    G.stats.deaths++;
    Sfx.defeat(); FX.flash('#400000', 0.7);
    G.emit('playerDead');
  }

  // ray from camera through crosshair
  updateAim() {
    const cam = G.camera, o = cam.position, dir = _v1.set(0, 0, -1).applyQuaternion(cam.quaternion);
    let tBest = 160, ent = null, assist = null, assistAng = G.settings.aimAssist ? (G.isTouch ? 0.085 : 0.04) : 0;
    let bestAng = assistAng;
    for (const e of G.entities) {
      if (e === this || !e.alive || e.team === 'pandava') continue;
      for (const s of e.hitSpheres()) {
        const L = _v2.subVectors(s.c, o), tca = L.dot(dir);
        if (tca < 0) continue;
        const d2 = L.dot(L) - tca * tca, r2 = s.r * s.r;
        if (d2 <= r2) { const t = tca - Math.sqrt(r2 - d2); if (t < tBest) { tBest = t; ent = e; } }
        else if (assistAng > 0 && tca < 70 && e.team === 'kaurava') {
          const ang = Math.atan2(Math.sqrt(d2), tca);
          if (ang < bestAng) { bestAng = ang; assist = { e, c: s.c.clone() }; }
        }
      }
    }
    // world march
    const p = _v3.copy(o);
    for (let t = 1.5; t < tBest; t += 0.8) {
      p.copy(o).addScaledVector(dir, t);
      if (World.solidAt(p)) { tBest = t; ent = null; break; }
    }
    this.aimTarget = ent;
    this.aimPoint.copy(o).addScaledVector(dir, tBest);
    if (!ent && assist && (this.drawing || this.aiming)) { this.aimPoint.copy(assist.c); this.aimTarget = assist.e; this.assisted = true; } else this.assisted = false;
  }

  update(dt) {
    const I = Input.s;
    if (!this.alive) {
      this.deadT += dt;
      Chars.animate(this.rig, { dead: true, deadT: this.deadT }, dt);
      return;
    }
    const ctl = !this.locked && G.state === 'playing';
    // camera look
    if (ctl) {
      const sens = 0.0022 * G.settings.sens * (this.aiming ? 0.6 : 1);
      this.camYaw -= I.lookX * sens;
      this.camPitch = U.clamp(this.camPitch - I.lookY * sens * (G.settings.invertY ? -1 : 1), -0.95, 0.75);
    }
    Input.consumeLook();
    // timers
    this.iframes = Math.max(0, this.iframes - dt); this.shotCd -= dt; this.hitT = Math.max(0, this.hitT - dt);
    this.lastHurt += dt; this.stamDelay -= dt; this.castT = Math.max(0, this.castT - dt);
    if (this.chakraCd > 0 && !this.chakraOut) this.chakraCd -= dt;
    for (const k of ['agni', 'varuna', 'vayu']) {
      const a = this.astra[k], def = ARROWS[k];
      if (a.charges < def.max) { a.t += dt; if (a.t >= def.regen) { a.t = 0; a.charges++; } } else a.t = 0;
    }
    if (this.lastHurt > 6 && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + 4 * dt);
    // movement input
    const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw);
    let mx = ctl ? I.moveX : 0, my = ctl ? I.moveY : 0;
    const wish = _v2.set(fx * my - fz * mx, 0, fz * my + fx * mx);
    const wl = Math.min(1, wish.length()); if (wl > 0.01) wish.normalize();
    if (ctl && I.crouchPressed) { this.crouch = !this.crouch; Sfx.step(this.pos); }
    this.aiming = ctl && (I.aim || this.drawing);
    let sprint = ctl && I.sprint && wl > 0.3 && !this.aiming && this.stamina > 1 && this.onGround && my > -0.2;
    if (sprint) { this.crouch = false; this.stamina -= 16 * dt; this.stamDelay = 0.8; G.emit('sprinting', dt); }
    let speed = this.crouch ? 2.3 : this.aiming ? 2.5 : sprint ? 7.8 : 4.6;
    // dodge roll
    if (ctl && I.dodgePressed && this.rollT <= 0 && this.stamina >= 18 && this.onGround) {
      this.rollT = 0.55; this.iframes = 0.42; this.stamina -= 18; this.stamDelay = 0.8;
      this.rollDir.copy(wl > 0.1 ? wish : _v3.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)));
      this.drawing = false; this.draw = 0; this.crouch = false;
      Sfx.roll(); FX.emit('dust', this.pos, 10, { spd: 2 }); G.emit('dodged');
    }
    if (this.rollT > 0) {
      this.rollT -= dt;
      const k = this.rollT / 0.55;
      this.vel.x = this.rollDir.x * 10.5 * (0.4 + k); this.vel.z = this.rollDir.z * 10.5 * (0.4 + k);
      this.yaw = Math.atan2(this.rollDir.x, this.rollDir.z);
    } else {
      this.vel.x = U.damp(this.vel.x, wish.x * speed * wl, this.onGround ? 12 : 3, dt);
      this.vel.z = U.damp(this.vel.z, wish.z * speed * wl, this.onGround ? 12 : 3, dt);
    }
    if (this.stamDelay <= 0) this.stamina = Math.min(100, this.stamina + 24 * dt);
    this.stamina = Math.max(0, this.stamina);
    // jump & gravity
    if (ctl && I.jumpPressed && this.onGround && this.rollT <= 0 && this.stamina > 6) {
      this.vel.y = 7; this.onGround = false; this.stamina -= 6; this.crouch = false; Sfx.jump(); G.emit('jumped');
    }
    this.vel.y -= 21 * dt;
    this.pos.addScaledVector(this.vel, dt);
    World.collide(this.pos, 0.4);
    // push out of allies / enemies / chariot
    for (const u of G.units) {
      if (!u.alive || u.isStructure) continue;
      const dx = this.pos.x - u.pos.x, dz = this.pos.z - u.pos.z, d = Math.hypot(dx, dz), m = 0.4 + 0.4 * u.scale;
      if (d < m && d > 1e-3) { this.pos.x = u.pos.x + dx / d * m; this.pos.z = u.pos.z + dz / d * m; }
    }
    if (G.chariot) G.chariot.pushOut(this.pos, 0.4);
    const gy = World.heightAt(this.pos.x, this.pos.z);
    if (this.pos.y <= gy) { if (!this.onGround && this.vel.y < -8) { FX.emit('dust', this.pos, 8, { spd: 2 }); Sfx.step(this.pos, true); } this.pos.y = gy; this.vel.y = 0; this.onGround = true; }
    else if (this.pos.y > gy + 0.25) this.onGround = false;
    // facing
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (this.aiming || this.castT > 0) this.yaw = U.dampAngle(this.yaw, this.camYaw, 18, dt);
    else if (hs > 0.5 && this.rollT <= 0) this.yaw = U.dampAngle(this.yaw, Math.atan2(this.vel.x, this.vel.z), 10, dt);
    // breadcrumbs for followers
    const last = this.trail[this.trail.length - 1];
    if (U.dist2D(last, this.pos) > 1.5) { this.trail.push(this.pos.clone()); if (this.trail.length > 400) { this.trail.shift(); this.trailBase++; } }
    // footsteps
    if (this.onGround && hs > 1 && this.rollT <= 0) {
      this._stepAcc = (this._stepAcc || 0) + hs * dt;
      if (this._stepAcc > (sprint ? 1.6 : 1.2)) { this._stepAcc = 0; Sfx.step(null, sprint); if (sprint) FX.emit('dust', this.pos, 2, { spd: 0.6, scale: 0.6 }); }
    }
    // ---------- bow / weapons ----------
    if (ctl) {
      for (let k = 1; k <= 5; k++) if (I.weaponPressed === k) this.selectWeapon(ARROW_ORDER[k - 1]);
      if (I.wheel) { const i = ARROW_ORDER.indexOf(this.weapon); let j = i; for (let n = 0; n < 5; n++) { j = (j + (I.wheel > 0 ? 1 : 4)) % 5; const id = ARROW_ORDER[j]; if (id === 'normal' || this.astra[id].unlocked) break; } this.selectWeapon(ARROW_ORDER[j]); }
    }
    this.updateAim();
    if (ctl && this.rollT <= 0) {
      if (I.firePressed && this.shotCd <= 0) {
        if (this.weapon === 'chakra') {
          if (this.canFire('chakra')) { this.castT = 0.75; this.chakraOut = new Chakra(this); this.chakraCd = ARROWS.chakra.cd; G.stats.astras++; G.emit('chakraThrown'); UI.refreshWeapons(); }
          else UI.toast(this.chakraOut ? 'The Chakra has not yet returned' : 'Sudarshana Chakra is recharging…');
        } else if (this.canFire(this.weapon)) { this.drawing = true; this.draw = 0; Sfx.bowDraw(); }
        else { UI.toast(`${ARROWS[this.weapon].name} is recharging…`); Sfx.uiHover(); }
      }
      if (this.drawing) {
        this.draw = Math.min(1, this.draw + dt / (G.isTouch ? 0.42 : 0.6));
        if (!I.fire) {
          if (this.draw > 0.12) this.release(); else this.drawing = false;
        }
      }
    } else if (!ctl) { this.drawing = false; }
    this.aimAmt = U.damp(this.aimAmt, this.aiming ? 1 : 0, 14, dt);
    if (ctl && I.interactPressed) G.emit('interact');
    // animate
    Chars.animate(this.rig, {
      speed: this.rollT > 0 ? 0 : hs, crouch: this.crouch, aim: this.aimAmt, draw: this.drawing ? this.draw : 0, nocked: this.drawing || this.aiming,
      pitch: this.camPitch, air: !this.onGround && this.rollT <= 0, roll: this.rollT > 0 ? 1 - this.rollT / 0.55 : 0, cast: this.castT > 0 ? Math.min(1, this.castT * 3) : 0,
      hit: this.hitT, victory: this.victory
    }, dt);
    // Gandiva glow follows the selected astra
    const bow = this.rig.W.bow;
    if (bow) {
      const col = this.weapon === 'normal' ? 0xffc040 : ARROWS[this.weapon].color;
      bow.userData.glowMat.emissive.setHex(col); bow.userData.glowMat.color.setHex(col);
      bow.userData.glowMat.opacity = 0.25 + (this.drawing ? this.draw * 0.5 : 0) + Math.sin(G.time * 3) * 0.05;
      bow.userData.arrow.children[1].material = this.weapon === 'normal' ? M('ahead', 0xb8bcc8) : (this._amats = this._amats || {})[this.weapon] || (this._amats[this.weapon] = new THREE.MeshStandardMaterial({ color: ARROWS[this.weapon].color, emissive: ARROWS[this.weapon].color, emissiveIntensity: 2 }));
      if (this.drawing && this.weapon !== 'normal' && Math.random() < 0.5) {
        const hp = this.rig.J.handL.getWorldPosition(_v3);
        FX.emit(this.weapon === 'agni' ? 'fire' : this.weapon === 'varuna' ? 'mist' : 'wind', hp, 1, { spd: 0.4, scale: 0.5 });
      }
    }
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.yaw;
  }
  release() {
    const id = this.weapon, power = G.isTouch ? Math.max(this.draw, 0.7) : this.draw;
    G.buzz(12);
    this.drawing = false; this.draw = 0; this.shotCd = 0.18;
    if (id !== 'normal') this.astra[id].charges--;
    const origin = this.rig.J.handL.getWorldPosition(new THREE.Vector3());
    const camF = this.camForward(_v3);
    origin.addScaledVector(camF, 0.5); origin.y += 0.05;
    const dir = new THREE.Vector3().subVectors(this.aimPoint, origin);
    const dist = dir.length(); dir.normalize();
    if (dist < 2) dir.copy(camF);
    // ballistic compensation for a full draw (weaker draws drop more)
    const def = ARROWS[id], tf = dist / def.speed;
    dir.multiplyScalar(def.speed); dir.y += def.grav * tf * 0.5; dir.normalize();
    Weapons.playerShoot(id, power, origin, dir);
    FX.shake(0.05 + power * 0.08);
    G.emit('shot', { id, target: this.aimTarget });
    UI.refreshWeapons();
  }
}

/* ============================================================
   CAMERA RIG
   ============================================================ */
const CamRig = {
  pos: new THREE.Vector3(), dist: 3.6, fov: 68,
  update(dt) {
    const cam = G.camera, P = G.player;
    if (G.state === 'cinematic' || G.state === 'menu') return;
    const aim = P.aimAmt;
    const pivot = _v1.set(P.pos.x, P.pos.y + (P.crouch ? 1.2 : 1.62) - (P.rollT > 0 ? 0.4 : 0), P.pos.z);
    const yaw = P.camYaw, pitch = P.camPitch;
    const f = _v2.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const right = _v3.set(-Math.cos(yaw), 0, Math.sin(yaw));
    const sprinting = Math.hypot(P.vel.x, P.vel.z) > 6;
    let want = U.lerp(sprinting ? 4.3 : 3.7, 2.3, aim) + (P.alive ? 0 : 3);
    const shoulder = U.lerp(0.55, 0.85, aim);
    // camera collision: march back from pivot
    const base = pivot.clone().addScaledVector(right, shoulder);
    let maxD = want;
    const probe = new THREE.Vector3();
    for (let d = 0.4; d <= want; d += 0.25) {
      probe.copy(base).addScaledVector(f, -d);
      if (World.solidAt(probe) || probe.y < World.heightAt(probe.x, probe.z) + 0.3) { maxD = Math.max(0.5, d - 0.35); break; }
    }
    this.dist = maxD < this.dist ? maxD : U.damp(this.dist, maxD, 5, dt);
    cam.position.copy(base).addScaledVector(f, -this.dist);
    cam.position.y = Math.max(cam.position.y, World.heightAt(cam.position.x, cam.position.z) + 0.3);
    cam.rotation.order = 'YXZ';
    cam.rotation.set(pitch, yaw + PI, 0);
    // shake
    if (G.shake > 0) {
      const s = G.shake * 0.12;
      cam.position.x += (Math.random() - 0.5) * s; cam.position.y += (Math.random() - 0.5) * s;
      cam.rotation.z = (Math.random() - 0.5) * s * 0.3;
      G.shake = Math.max(0, G.shake - dt * 2.2);
    }
    const tf = U.lerp(sprinting ? 74 : 68, 50 - (P.drawing ? P.draw * 8 : 0), aim);
    this.fov = U.damp(this.fov, tf, 10, dt);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }
};
