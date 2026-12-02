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
    // the nocked arrow carries its element at the tip (fire / water / wind)
    const nock = this.rig.W.bow.userData.arrow; this.nockTips = {};
    for (const id of ['agni', 'varuna', 'vayu']) { const t = Weapons.tipFX(id); t.visible = false; t.scale.setScalar(1.25); t.children.forEach(c => { if (c.isSprite) c.material.opacity = 0.45; }); nock.add(t); this.nockTips[id] = t; }
    // Sudarshana Chakra hovers, spinning, beside Arjuna whenever it is selected
    this.chakraPrev = Weapons.chakraMesh(); this.chakraPrev.scale.setScalar(0.3); this.chakraPrev.position.set(-0.36, 0.62, 0.1);
    this.chakraPrev.visible = false; this.rig.J.chest.add(this.chakraPrev);
    this.vel = new THREE.Vector3();
    this.camYaw = PI; this.camPitch = -0.08;
    this.aimPoint = new THREE.Vector3(); this.trail = []; this.trailBase = 0;
    this.reset(World.campPos.clone());
    G.entities.push(this);
  }
  reset(pos, yaw = PI) {
    this.pos.copy(pos); this.pos.y = World.heightAt(pos.x, pos.z);
    this.vel.set(0, 0, 0); this.yaw = yaw; this.camYaw = yaw; this.camPitch = -0.08;
    this.mounted = true; this.deckH = 1.2; this.bodyR = 1.55; this.chYaw = yaw; this.bodyYaw = yaw; this.speed = 0;
    this.chargeT = 0; this.swerveT = 0; this.swerveV = this.swerveV || new THREE.Vector3(); this.lookIdle = 0;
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
    this.placeRig();
    if (G.chariot) G.chariot.update(0);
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
    const low = this.crouch ? 0.72 : 1, p = this.rig.root.position;
    this._hs = this._hs || [{ c: new THREE.Vector3(), r: 0.45 }, { c: new THREE.Vector3(), r: 0.2, head: true }];
    this._hs[0].c.set(p.x, p.y + 1.0 * low, p.z); this._hs[1].c.set(p.x, p.y + 1.62 * low, p.z);
    return this._hs;
  }
  selectWeapon(id) {
    if (id === this.weapon) return;
    if (id !== 'normal' && !this.astra[id].unlocked) { UI.toast(`${ARROWS[id].name} has not yet been granted by Krishna`); return; }
    this.weapon = id; this.drawing = false; this.draw = 0;
    Sfx.ui(); UI.refreshWeapons(); G.buzz(10);
    UI.toast('➶ ' + ARROWS[id].name + (id === 'normal' ? '' : ' · ' + ARROWS[id].label), 'gold');
    const sw = document.getElementById('tSwitch'); if (sw) { sw.style.color = '#' + (id === 'normal' ? 0xffe6a8 : ARROWS[id].color).toString(16).padStart(6, '0'); sw.querySelector('i').textContent = ARROWS[id].name.split(' ')[0].toUpperCase(); }
  }
  cycleWeapon(dir = 1) {
    const i = ARROW_ORDER.indexOf(this.weapon);
    for (let n = 1; n <= 5; n++) { const id = ARROW_ORDER[(i + dir * n + 50) % 5]; if (id === 'normal' || this.astra[id].unlocked) { this.selectWeapon(id); return; } }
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
    if (info.knock && info.dir) this.speed *= 0.7;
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
      this.speed = U.damp(this.speed || 0, 0, 2, dt); this.placeRig();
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
    // ---------- chariot driving (Krishna holds the reins) ----------
    const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw);
    let mx = ctl ? I.moveX : 0, my = ctl ? I.moveY : 0;
    const wish = _v2.set(fx * my - fz * mx, 0, fz * my + fx * mx);
    const wl = Math.min(1, wish.length()); if (wl > 0.01) wish.normalize();
    if (ctl && I.crouchPressed) { this.crouch = !this.crouch; Sfx.step(this.pos); }
    this.aiming = ctl && (I.aim || this.drawing);
    const gallop = ctl && I.sprint && wl > 0.3 && this.stamina > 1;
    if (gallop) { this.stamina -= 12 * dt; this.stamDelay = 0.8; G.emit('sprinting', dt); }
    // CHARGE (space / charge button): a burst from the horses
    if (ctl && I.jumpPressed && this.chargeT <= 0 && this.stamina > 20) {
      this.chargeT = 1.3; this.stamina -= 20; this.stamDelay = 1;
      Sfx.drum(this.pos, true); Sfx.shout(this.pos, 1.1); FX.emit('dust', this.pos, 24, { spd: 4, scale: 1.6 }); FX.shake(0.25); G.emit('jumped');
    }
    this.chargeT = Math.max(0, this.chargeT - dt);
    // SWERVE (Q / swerve button): Krishna jerks the chariot aside — brief invulnerability
    if (ctl && I.dodgePressed && this.swerveT <= 0 && this.stamina >= 18) {
      this.swerveT = 0.55; this.iframes = 0.5; this.stamina -= 18; this.stamDelay = 0.8;
      const side = mx !== 0 ? Math.sign(mx) : (Math.random() < 0.5 ? -1 : 1);
      const rx = -Math.cos(this.chYaw), rz = Math.sin(this.chYaw); // chariot's right
      this.swerveV.set(rx * side * 11, 0, rz * side * 11);
      Sfx.roll(); FX.emit('dust', this.pos, 20, { spd: 3, scale: 1.4 }); G.emit('dodged');
    }
    let top = this.crouch ? 6 : this.aiming ? 7 : gallop ? 13.5 : 9.5;
    if (this.chargeT > 0) top *= 1.55;
    let target = wl > 0.08 ? top * wl : 0;
    if (wl > 0.08) {
      const want = Math.atan2(wish.x, wish.z), diff = U.angDiff(this.chYaw, want);
      const turnRate = 1.7 + 1.1 * U.clamp(1 - Math.abs(this.speed) / 14, 0, 1);
      this.chYaw += U.clamp(diff, -turnRate * dt, turnRate * dt);
      target *= 0.35 + 0.65 * Math.max(0, Math.cos(diff)); // slow while turning hard
    }
    this.speed = U.damp(this.speed, target, target > this.speed ? 1.6 : 2.6, dt);
    this.vel.set(Math.sin(this.chYaw) * this.speed, 0, Math.cos(this.chYaw) * this.speed);
    if (this.swerveT > 0) { this.swerveT -= dt; this.vel.addScaledVector(this.swerveV, this.swerveT / 0.55); }
    if (this.stamDelay <= 0) this.stamina = Math.min(100, this.stamina + 22 * dt);
    this.stamina = Math.max(0, this.stamina);
    const before = _v3.copy(this.pos);
    this.pos.addScaledVector(this.vel, dt);
    World.collide(this.pos, this.bodyR);
    const moved = U.dist2D(before, this.pos);
    if (Math.abs(this.speed) > 2 && moved < Math.abs(this.speed) * dt * 0.35) this.speed *= 0.85; // scraping a wall
    this.pos.y = World.heightAt(this.pos.x, this.pos.z);
    this.onGround = true;
    this.yaw = this.chYaw;
    // trample: the horses and wheels knock Kauravas aside
    if (Math.abs(this.speed) > 5.5) {
      const nx = this.pos.x + Math.sin(this.chYaw) * 2.2, nz = this.pos.z + Math.cos(this.chYaw) * 2.2;
      for (const u of G.units) {
        if (!u.alive || u.team !== 'kaurava' || u.isStructure || u.isBoss) continue;
        if ((u.pos.x - nx) ** 2 + (u.pos.z - nz) ** 2 > 2.4 * 2.4 || G.time - (u._ramAt || -9) < 1) continue;
        u._ramAt = G.time;
        const dir = new THREE.Vector3(u.pos.x - this.pos.x, 0, u.pos.z - this.pos.z).normalize();
        Combat.damage(u, 14 + Math.abs(this.speed) * 1.4, { byPlayer: true, source: this, dir, knock: 9, lift: 4, stagger: 0.8, type: 'chariot', pos: u.pos.clone().setY(u.pos.y + 1.2) });
        Sfx.hitFlesh(u.pos); FX.emit('dust', u.pos, 12, { spd: 3 }); FX.shake(0.12);
      }
    }
    // Arjuna's stance on the deck: faces the camera while aiming, the road otherwise
    const hs = Math.abs(this.speed);
    if (this.aiming || this.castT > 0) this.bodyYaw = U.dampAngle(this.bodyYaw, this.camYaw, 18, dt);
    else this.bodyYaw = U.dampAngle(this.bodyYaw, this.chYaw, 6, dt);
    // camera gently swings behind the chariot while cruising
    this.lookIdle = (I.lookX || I.lookY) ? 0 : (this.lookIdle || 0) + dt;
    if (!this.aiming && hs > 3 && this.lookIdle > 1.2) this.camYaw = U.dampAngle(this.camYaw, this.chYaw, 0.9, dt);
    // breadcrumbs for followers
    const last = this.trail[this.trail.length - 1];
    if (U.dist2D(last, this.pos) > 1.5) { this.trail.push(this.pos.clone()); if (this.trail.length > 400) { this.trail.shift(); this.trailBase++; } }
    // hoofbeats & wheel rumble
    if (hs > 1) {
      this._stepAcc = (this._stepAcc || 0) + hs * dt;
      if (this._stepAcc > 2.2) { this._stepAcc = 0; Sfx.step(null, true); Sfx.step(null, hs > 9); if (hs > 8) FX.emit('dust', this.pos, 3, { spd: 1, scale: 1 }); }
    }
    // ---------- bow / weapons ----------
    if (ctl) {
      for (let k = 1; k <= 5; k++) if (I.weaponPressed === k) this.selectWeapon(ARROW_ORDER[k - 1]);
      if (I.wheel) this.cycleWeapon(I.wheel > 0 ? 1 : -1);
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
      speed: 0, crouch: this.crouch, aim: this.aimAmt, draw: this.drawing ? this.draw : 0, nocked: this.drawing || this.aiming, pranam: this.pranam, showAstra: this.nockTips && !!this.nockTips[this.weapon],
      pitch: this.camPitch, cast: this.castT > 0 ? Math.min(1, this.castT * 3) : 0,
      hit: this.hitT, victory: this.victory
    }, dt);
    // the chariot sways and bounces under Arjuna's feet
    this.rig.J.body.rotation.z = Math.sin(G.time * 7) * 0.025 * Math.min(1, hs / 8);
    // Gandiva glow follows the selected astra
    const bow = this.rig.W.bow;
    if (bow) {
      const col = this.weapon === 'normal' ? 0xffc040 : ARROWS[this.weapon].color;
      bow.userData.glowMat.emissive.setHex(col); bow.userData.glowMat.color.setHex(col);
      bow.userData.glowMat.opacity = 0.25 + (this.drawing ? this.draw * 0.5 : 0) + Math.sin(G.time * 3) * 0.05;
      bow.userData.arrow.children[1].material = this.weapon === 'normal' ? M('ahead', 0xb8bcc8) : (this._amats = this._amats || {})[this.weapon] || (this._amats[this.weapon] = new THREE.MeshStandardMaterial({ color: ARROWS[this.weapon].color, emissive: ARROWS[this.weapon].color, emissiveIntensity: 2 }));
      const el = this.nockTips[this.weapon];
      for (const k in this.nockTips) this.nockTips[k].visible = this.nockTips[k] === el;
      if (el) {
        Weapons.animTip(el, G.time);
        if (bow.userData.arrow.visible && Math.random() < 0.8) {
          const tip = bow.userData.arrow.localToWorld(_v3.set(0, 0, 0.98));
          if (this.weapon === 'agni') { FX.emit('fire', tip, 3, { spd: 0.25, up: 2.2, scale: 0.42, spread: 0.06 }); if (Math.random() < 0.5) FX.emit('ember', tip, 1, { spd: 0.6, up: 2 }); }
          else if (this.weapon === 'varuna') { FX.emit('water', tip, 2, { spd: 0.4, scale: 0.5, grav: 3, spread: 0.05 }); FX.emit('mist', tip, 1, { spd: 0.2, scale: 0.35 }); }
          else FX.emit('wind', tip, 2, { spd: 1.2, scale: 0.4 });
        }
      }
      const cp = this.chakraPrev;
      cp.visible = this.weapon === 'chakra' && this.canFire('chakra') && this.castT <= 0;
      if (cp.visible) { cp.rotation.y += dt * 9; cp.position.y = 0.62 + Math.sin(G.time * 3) * 0.03; if (Math.random() < 0.3) FX.emit('gold', cp.getWorldPosition(_v3), 1, { spd: 0.4, scale: 0.4 }); }
    }
    this.placeRig();
  }
  // Arjuna stands on the chariot deck, behind Krishna
  placeRig() {
    const c = Math.cos(this.chYaw), s = Math.sin(this.chYaw), off = -0.45;
    this.rig.root.position.set(this.pos.x + s * off, this.pos.y + this.deckH + Math.abs(Math.sin(G.time * 11)) * 0.03 * Math.min(1, Math.abs(this.speed || 0) / 8), this.pos.z + c * off);
    this.rig.root.rotation.y = this.bodyYaw;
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
    const rp = P.rig.root.position; const pivot = _v1.set(rp.x, rp.y + (P.crouch ? 1.45 : 2.0), rp.z);
    const yaw = P.camYaw, pitch = P.camPitch;
    const f = _v2.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const right = _v3.set(-Math.cos(yaw), 0, Math.sin(yaw));
    const sprinting = Math.abs(P.speed || 0) > 10;
    let want = U.lerp(sprinting ? 6.6 : 5.8, 2.4, aim) + (P.alive ? 0 : 3);
    const shoulder = U.lerp(0.95, 0.9, aim);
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
