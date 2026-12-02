/* ============================================================
   STORY, CINEMATICS, MISSIONS & GAME MODES
   Mission 1: The Chakravyuha (6 stages) · Training Arena ·
   Chakravyuha Survival · Boss Battle
   ============================================================ */
'use strict';

/* ---------------- dialogue ---------------- */
const Story = {
  queue: [], cur: null, t: 0,
  say(who, text, dur) {
    // recorded voices start buffering as soon as the line is queued
    this.queue.push({ who, text, dur: dur || Math.max(2.8, text.length * 0.062), audio: G.settings.voice ? Voice.prepare(who, text) : null });
  },
  clear() { this.queue.length = 0; this.cur = null; UI.subtitle(null); Voice.stop(); },
  update(dt) {
    if (this.cur) { this.t -= dt; if (this.t <= 0) { this.cur = null; UI.subtitle(null); } }
    if (!this.cur && this.queue.length) {
      this.cur = this.queue.shift(); this.t = this.cur.dur;
      UI.subtitle(this.cur.who, this.cur.text);
      const line = this.cur, au = Voice.speak(line.text, line.who, line.audio);
      if (au) {
        // keep the subtitle up until the voice has finished speaking
        const fit = () => { if (this.cur === line && isFinite(au.duration)) { this.t = Math.max(this.t, au.duration - au.currentTime + 0.45); line.dur = Math.max(line.dur, au.duration + 0.45); } };
        if (au.readyState >= 1) fit(); else au.addEventListener('loadedmetadata', fit, { once: true });
      }
      if (this.cur.who === 'Krishna' && G.chariot) G.chariot.talk(this.cur.dur);
      if (G.namedAllies && G.namedAllies[this.cur.who]) G.namedAllies[this.cur.who].talkT = this.cur.dur;
    }
  },
  get busy() { return !!this.cur || this.queue.length > 0; }
};

/* ---------------- cinematics ---------------- */
const Cine = {
  shots: null, i: 0, t: 0, done: null,
  play(shots, done) {
    this.shots = shots; this.i = 0; this.t = 0; this.done = done;
    G.state = 'cinematic'; UI.letterbox(true); this.startShot();
  },
  startShot() {
    const s = this.shots[this.i]; this.t = 0;
    if (s.onStart) s.onStart();
    (s.lines || []).forEach(l => Story.say(l[0], l[1], l[2]));
  },
  skip() { if (G.state !== 'cinematic') return; Story.clear(); this.finish(); },
  finish() {
    const s = this.shots; if (!s) return;
    this.shots = null; UI.letterbox(false);
    G.state = 'playing';
    const d = this.done; this.done = null; if (d) d();
  },
  update(dt) {
    if (!this.shots) return;
    const s = this.shots[this.i];
    this.t += dt;
    const k = U.smooth(U.clamp(this.t / s.dur, 0, 1));
    const f = typeof s.from === 'function' ? s.from() : s.from, to = typeof s.to === 'function' ? s.to() : s.to;
    const cam = G.camera;
    cam.position.set(U.lerp(f.p[0], to.p[0], k), U.lerp(f.p[1], to.p[1], k), U.lerp(f.p[2], to.p[2], k));
    cam.lookAt(U.lerp(f.l[0], to.l[0], k), U.lerp(f.l[1], to.l[1], k), U.lerp(f.l[2], to.l[2], k));
    const fov = s.fov || 55; if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
    if (this.t >= s.dur) {
      this.i++;
      if (this.i >= this.shots.length) this.finish(); else this.startShot();
    }
  }
};

/* ---------------- interactables ---------------- */
const Interact = {
  items: [], cur: null,
  add(o) { this.items.push(o); return o; },
  remove(o) { const i = this.items.indexOf(o); if (i >= 0) this.items.splice(i, 1); },
  update() {
    const P = G.player; let best = null, bd = 1e9;
    if (P.alive && G.state === 'playing') for (const it of this.items) {
      if (it.cond && !it.cond()) continue;
      const p = typeof it.pos === 'function' ? it.pos() : it.pos;
      const d = U.dist2D(p, P.pos);
      if (d < (it.r || 3) && d < bd) { bd = d; best = it; }
    }
    this.cur = best; UI.prompt(best ? best.label : null);
  },
  trigger() { if (this.cur) this.cur.fn(); }
};

/* ---------------- mission manager ---------------- */
const Mission = {
  stage: 0, objs: [], stageName: '', checkpoint: null, timer: 0, timerOn: false, wave: 0, waveT: 0,
  allyTasks: [],
  obj(id) { return this.objs.find(o => o.id === id); },
  addObj(id, text, need = 1, opts = {}) { const o = Object.assign({ id, text, cur: 0, need, done: false }, opts); this.objs.push(o); UI.renderObjectives(); return o; },
  prog(id, n = 1) {
    const o = this.obj(id); if (!o || o.done) return;
    o.cur = Math.min(o.need, o.cur + n);
    if (o.cur >= o.need) { o.done = true; Sfx.pickup(); UI.toast('✓ ' + o.text.replace(/\s*\(.*\)/, ''), 'gold'); G.emit('objDone', id); }
    UI.renderObjectives();
  },
  allDone(ids) { return ids.every(id => { const o = this.obj(id); return o && o.done; }); },

  clearWorld() {
    for (const u of [...G.units]) u.remove();
    for (const e of [...G.entities]) if (e !== G.player && e.remove) e.remove();
    G.entities = G.entities.filter(e => e === G.player);
    for (const p of [...G.projectiles]) p.remove();
    G.hazards.length = 0; G.units.length = 0;
    for (const h of this.herbs || []) G.scene.remove(h.mesh);
    this.herbs = [];
    Interact.items.length = 0; Story.clear();
    World.resetBarricade();
    World.setGate(1, false, true); World.setGate(2, false, true); World.setGate(3, false, true);
    this.objs = []; G.namedAllies = {};
  },

  later(fn, ms) { const sid = this.sid; setTimeout(() => { if (sid === this.sid && G.mode) fn(); }, ms); },
  start(mode) {
    this.sid = (this.sid || 0) + 1;
    G.mode = mode; G.resetStats(); this.clearWorld();
    const P = G.player; P.reset(World.campPos.clone(), PI);
    G.chariot.mode = 'follow'; G.chariot.place(World.campPos.clone().add(U.v3(-7, 0, 4)), PI);
    G.difficulty = 1; this.timerOn = false; this.stage = 0; this.bhimaKills = 0; this.twinKills = 0;
    Guide.reset();
    Interact.add({ pos: () => G.chariot.pos, r: 4.5, label: "[E] Krishna's blessing", cond: () => G.chariot.blessCd <= 0 && G.player.hp < G.player.maxHp - 5 || (Mission.obj('bless') && !Mission.obj('bless').done), fn: () => { G.chariot.bless(); } });
    UI.hud(true); UI.bossBar(null);
    if (mode === 'story') this.startStory();
    else if (mode === 'training') this.startTraining();
    else if (mode === 'survival') this.startSurvival();
    else if (mode === 'boss') this.startBossMode();
    UI.refreshWeapons();
  },

  /* ======================= STORY ======================= */
  startStory() {
    Weather.set('dawn', 0);
    G.player.unlockAll();
    this.timer = 30 * 60; this.timerOn = true;
    this.spawnAllies();
    this.spawnHerbs();
    this.spawnBand1();
    const P = G.player;
    Cine.play([
      { from: { p: [150, 95, 170], l: [0, 0, 0] }, to: { p: [60, 70, 150], l: [0, 0, 0] }, dur: 7, onStart: () => Sfx.conch(0.3),
        lines: [['Narrator', 'Kurukshetra. The fourteenth day of the great war.'], ['Narrator', 'Dronacharya has arranged the Kaurava host into the Chakravyuha: a wheel of warriors, ring within ring.']] },
      { from: { p: [40, 8, 115], l: [0, 3, 80] }, to: { p: [-25, 6, 108], l: [0, 3, 80] }, dur: 6,
        lines: [['Narrator', 'At its heart hides Jayadratha, who sealed the wheel as young Abhimanyu fell within it.']] },
      { from: () => ({ p: [G.chariot.pos.x + 6, 3.2, G.chariot.pos.z + 7], l: [G.chariot.pos.x, 2.2, G.chariot.pos.z] }), to: () => ({ p: [P.pos.x + 2.5, 2.4, P.pos.z + 4], l: [P.pos.x, 1.6, P.pos.z] }), dur: 14,
        lines: [['Krishna', 'Partha, look upon the wheel. Each ring guards the next. Whoever enters must break them all.'],
                ['Arjuna', 'Then I will break every ring, Keshava. Before the sun sets, Jayadratha falls. That is my vow.'],
                ['Krishna', 'Then steady your hands first. Lift the Gandiva. Let us begin.']] }
    ], () => this.stage0());
  },
  spawnAllies() {
    const yu = new Warrior('yudhi', 'pandava', U.v3(5, 0, 146), { anchor: U.v3(5, 0, 146), yaw: PI }); yu.lookAt = U.v3(0, 0, 0);
    const bh = new Warrior('bhima', 'pandava', U.v3(-6, 0, 142), { anchor: U.v3(-6, 0, 142), yaw: PI });
    const na = new Warrior('nakula', 'pandava', U.v3(3, 0, 156), { follow: true }); na.side = 0.7;
    const sa = new Warrior('sahadeva', 'pandava', U.v3(-3, 0, 156), { follow: true }); sa.side = -0.7;
    G.namedAllies = { Yudhishthira: yu, Bhima: bh, Nakula: na, Sahadeva: sa };
    this.bhima = bh; this.twins = [na, sa];
    this.allyTasks = [
      { who: 'Krishna', task: "Charioteer: guide Partha through the wheel", st: () => 'Watching over you' },
      { who: 'Yudhishthira', task: 'Hold the Pandava camp', st: () => 'Holding the camp' },
      { who: 'Bhima', task: "Smash the outer ring's western flank", st: () => `${this.bhimaKills} Kauravas crushed` },
      { who: 'Nakula & Sahadeva', task: "Guard Arjuna's flanks", st: () => `${this.twinKills} Kauravas defeated` }
    ];
  },
  spawnHerbs() {
    const spots = [[0.3, 112], [-0.4, 120], [1.5, 84], [2.6, 77], [3.2, 50], [3.9, 60], [5.2, 38], [6.0, 28]];
    for (const [a, r] of spots) this.addHerb(World.posAt(a, r));
  },
  addHerb(p) {
    const g = new THREE.Group();
    const lm = new THREE.MeshStandardMaterial({ color: 0x40c060, emissive: 0x20a040, emissiveIntensity: 0.8 });
    for (let i = 0; i < 6; i++) { const l = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.6, 4), lm); l.position.set(Math.cos(i) * 0.12, 0.3, Math.sin(i) * 0.12); l.rotation.set(Math.cos(i) * 0.5, 0, Math.sin(i) * 0.5); g.add(l); }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: FX.softTex, color: 0x60ff90, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.6 }));
    glow.scale.set(1.4, 1.4, 1); glow.position.y = 0.4; g.add(glow);
    g.position.copy(p); G.scene.add(g);
    const h = { mesh: g, pos: p, taken: false };
    this.herbs.push(h);
    h.it = Interact.add({ pos: p, r: 3.6, label: '[E] Gather Sanjeevani herb', cond: () => !h.taken, fn: () => {
      h.taken = true; g.visible = false; const P = G.player; P.hp = Math.min(P.maxHp, P.hp + 45);
      Sfx.pickup(); FX.emit('heal', P.pos.clone().setY(P.pos.y + 1), 40, { spd: 1.5 }); UI.toast('+45 Health — Sanjeevani herb', 'green');
    } });
  },

  // ---------- Stage 1: preparation ----------
  stage0() {
    this.setStage(0, 'Battlefield Preparation', World.campPos.clone());
    this.walked = 0; this.sprintT = 0; this._last = G.player.pos.clone();
    const T = G.isTouch;
    this.addObj('move', T ? 'Steer the chariot with the left joystick' : 'Steer the chariot with W A S D', 1);
    this.addObj('sprint', T ? 'Push the joystick fully forward to gallop' : 'Gallop with Shift', 1);
    this.addObj('dodge', T ? 'Tap SWERVE to dodge' : 'Swerve with Q to dodge', 1);
    this.addObj('jump', T ? 'Tap CHARGE for a burst of speed' : 'Charge with Space for a burst of speed', 1);
    Story.say('Krishna', 'Stand firm on the chariot, Partha. I hold the reins: show me where to drive, and I will take you there. Gallop, charge, and swerve from danger.');
    this.dummies = World.dummySpots.map(p => new Dummy(p));
  },
  stage0b() {
    if (this.obj('dummies')) return;
    this.addObj('dummies', G.isTouch ? 'Hold the bow button to draw, release to shoot. Strike the targets' : 'Hold Right Mouse to aim, Left Mouse to draw and loose. Strike the targets', 3);
    Story.say('Krishna', G.isTouch ? 'Now the Gandiva. Hold the bow button to draw, swipe to aim, and release. Strike the three targets.' : 'Now the Gandiva. Hold to aim, draw the string, and release. A full draw flies truest. Strike the three targets.');
  },
  stage0c() {
    if (this.obj('spar')) return;
    this.addObj('spar', 'Defeat the sparring warriors', 2);
    Story.say('Yudhishthira', 'Two of our soldiers will test you, brother. Show them no mercy. They wear padded armour.');
    for (const x of [-4, 4]) { const t = new Warrior('trainee', 'kaurava', U.v3(x, 0, 126), { tag: 'spar', yaw: 0 }); t.alert = 1; t.state = 'idle'; }
  },
  stage0d() {
    if (this.obj('bless')) return;
    this.addObj('bless', G.isTouch ? "Ask Krishna for his blessing: tap BLESSING" : "Ask Krishna for his blessing: press E", 1);
    Story.say('Krishna', G.isTouch ? 'Well struck. Whenever you are wounded, ask for my blessing and it will restore you.' : 'Well struck. Whenever you are wounded, ask for my blessing and it will restore you. Press E.');
  },

  // ---------- Stage 2: enter the formation ----------
  stage1() {
    this.setStage(1, 'Enter the Formation', U.v3(0, 0, 108));
    G.player.unlock('agni');
    Story.say('Krishna', 'Every astra is already in your quiver, Partha. Agni, the fire arrow, spreads flames that burn whoever they touch.');
    Story.say('Krishna', 'The outer gate stands open. They want you inside. Enter, and silence the war drums that summon their reinforcements.');
    this.addObj('enter1', 'Breach the Outer Ring gate', 1);
    this.addObj('drums', 'Silence the Kaurava war drums', 2);
    // Bhima charges the western flank
    const bh = this.bhima; Nav.teleportNear(bh, 0); bh.pos.copy(World.posAt(-0.7, 81)); bh.anchor = World.posAt(-0.7, 81); bh.followPlayer = false;
    UI.feed('Bhima charges the western flank!', '#7fc8ff');
    this.bhimaSpawnT = 4;
  },
  spawnBand1() {
    // gate guards
    for (const s of [-1, 1]) { const p = World.posAt(s * 0.05, 90); const g = new Warrior('spear', 'kaurava', p, { yaw: 0, stationary: false }); g.post = 0; }
    // patrol groups along the ring
    this.group(['infantry', 'infantry', 'shield'], 81, 0.45, 1.3);
    this.group(['infantry', 'spear', 'infantry'], 81, 1.5, 2.5);
    this.group(['infantry', 'infantry'], 81, -1.4, -0.2);
    new Warrior('archer', 'kaurava', World.posAt(0.9, 88), { yaw: PI });
    new Warrior('archer', 'kaurava', World.posAt(1.9, 74), { yaw: 0 });
    // war drums with drummers
    for (const [a, r] of [[1.05, 88], [1.95, 73]]) {
      new WarDrum(World.posAt(a, r), { tag: 'drum' });
      const g = new Warrior('infantry', 'kaurava', World.posAt(a + 0.04, r), {}); g.post = a + PI;
    }
    // gate 1 guards (inside defensive ring side)
    for (const s of [-1, 1]) new Warrior('spear', 'kaurava', World.posAt(2.2 + s * 0.05, 72), { yaw: 2.2 });
  },
  group(kinds, r, a0, a1) {
    const pts = []; for (let i = 0; i <= 4; i++) pts.push(World.posAt(U.lerp(a0, a1, i / 4), r + U.rand(-4, 4)));
    pts.push(...pts.slice(1, -1).reverse());
    const leader = new Warrior(kinds[0], 'kaurava', pts[0], { patrol: pts });
    const offs = [U.v3(-1.6, 0, -1.6), U.v3(1.6, 0, -1.6), U.v3(0, 0, -3.2), U.v3(-1.6, 0, -4.8)];
    kinds.slice(1).forEach((k, i) => new Warrior(k, 'kaurava', pts[0].clone().add(offs[i]), { leader, offset: offs[i] }));
    return leader;
  },

  // ---------- Stage 3: the defensive ring ----------
  spawnBand2() {
    // watchtowers with archers
    this.towers = [];
    for (const a of [2.95, 3.45, 3.95]) {
      const p = World.posAt(a, 58); const h = 4.2;
      const g = new THREE.Group(); g.position.copy(p);
      const wood = M('tower', 0x5a3a20);
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, h), wood); l.position.set(x, h / 2, z); l.castShadow = true; g.add(l); }
      const pl = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.2, 2.6), wood); pl.position.y = h; pl.castShadow = true; g.add(pl);
      for (const [x, z, ry] of [[0, 1.25, 0], [0, -1.25, 0], [1.25, 0, PI / 2], [-1.25, 0, PI / 2]]) { const r = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.6, 0.08), wood); r.position.set(x, h + 0.4, z); r.rotation.y = ry; g.add(r); }
      G.scene.add(g); this.towers.push(g);
      World.obstacles.push({ x: p.x, z: p.z, r: 1.4, h: h, mat: 'wood', tower: true });
      const ar = new Warrior('archer', 'kaurava', p, { tower: true, tag: 'tower', yaw: a + PI });
      ar.home.y = p.y + h + 0.1; ar.tower = h; ar.pos.y = ar.home.y;
    }
    this.group(['infantry', 'spear', 'infantry'], 56, 2.4, 3.3);
    this.group(['shield', 'infantry'], 56, 3.4, 4.0);
    new Warrior('archer', 'kaurava', World.posAt(2.7, 62), {});
    // shield wall in front of the burning barricade (gate 2 at angle 4.283)
    const ga = World.RINGS[2].gate + TAU;
    for (let i = 0; i < 5; i++) {
      const p = World.posAt(ga - 0.14, 50 + i * 2.2);
      const s = new Warrior('shield', 'kaurava', p, { tag: 'wall', yaw: Math.atan2(Math.sin(ga - 0.4) * 56 - p.x, Math.cos(ga - 0.4) * 56 - p.z) });
      s.stationary = true; s.post = s.yaw;
    }
  },
  stage2() {
    this.setStage(2, 'The Defensive Ring', World.posAt(2.2, 63));
    G.player.unlock('varuna'); setTimeout(() => G.player.unlock('vayu', true), 50);
    Story.say('Krishna', 'Here they fight from towers and behind shields. Call on Varuna, the waters, and Vayu, the storm wind.');
    Story.say('Krishna', 'Vayu scatters shield walls and hurls archers from their towers. Varuna quenches fire and slows the enemy.');
    this.addObj('towers', 'Bring down the tower archers', 3);
    this.addObj('wall', 'Break the shield wall (Vayu Astra scatters it)', 5);
    this.addObj('quench', 'Quench the burning barricade with the Varuna Astra', 1);
    UI.refreshWeapons();
  },
  // ---------- Stage 4: the inner formation ----------
  spawnBand3() {
    const ang = [5.0, 5.8, 6.5];
    ang.forEach((a, i) => {
      const e = new Warrior('elite', 'kaurava', World.posAt(a, 33), { tag: 'elite', name: ['Maharathi Kritavarma', 'Maharathi Shalya', 'Maharathi Ashvatthama'][i] });
      e.post = a; new Warrior('spear', 'kaurava', World.posAt(a + 0.08, 30), {}); new Warrior('infantry', 'kaurava', World.posAt(a - 0.08, 36), {});
    });
    this.group(['spear', 'spear', 'infantry'], 33, 4.5, 5.4);
    new Warrior('archer', 'kaurava', World.posAt(5.4, 39), {});
    new Warrior('archer', 'kaurava', World.posAt(6.2, 27), {});
  },
  stage3() {
    this.setStage(3, 'The Inner Formation', World.posAt(4.283, 41));
    Weather.set('day', 10);
    G.player.unlock('chakra');
    Story.say('Krishna', 'The Maharathis guard the inner wheel. Loose my Sudarshana Chakra, Partha. It will seek them out and return to your hand.');
    this.addObj('elites', 'Defeat the Kaurava Maharathis', 3);
  },
  // ---------- Stage 5: the core ----------
  stage4() {
    this.setStage(4, 'The Chakravyuha Core', World.posAt(0.7, 19));
    Weather.set('storm', 8);
    const boss = this.boss = new Boss(U.v3(0, 0, -3)); boss.yaw = 0.7;
    for (let i = 0; i < 4; i++) new Warrior(i % 2 ? 'shield' : 'spear', 'kaurava', World.posAt(0.7 + (i - 1.5) * 0.35, 11), { yaw: 0.7 });
    const P = G.player;
    P.locked = true;
    Cine.play([
      { from: { p: [P.pos.x, 5, P.pos.z], l: [0, 1.5, 0] }, to: { p: [Math.sin(0.7) * 7, 2.6, Math.cos(0.7) * 7], l: [0, 2.2, -3] }, dur: 6,
        lines: [['Jayadratha', 'So the son of Kunti crawls into the heart of the wheel. Look at the sky, Arjuna. Your sun is dying.'],
                ['Arjuna', 'Then it will set on you, Jayadratha. For Abhimanyu.']] },
      { from: { p: [Math.sin(0.7) * 9, 3, Math.cos(0.7) * 9], l: [0, 2, -3] }, to: () => ({ p: [P.pos.x + 3, 2.5, P.pos.z + 3], l: [P.pos.x, 1.6, P.pos.z] }), dur: 6,
        lines: [['Krishna', 'He is shielded by boons and by his guards. Wear him down. When his protection rises, I will deal with the sun.']] }
    ], () => {
      P.locked = false; this.boss.state = 'combat';
      this.addObj('boss', 'Defeat Jayadratha', 1);
      UI.bossBar(this.boss);
    });
  },
  bossPhase2() {
    const b = this.boss; b.setDome(true); b.phase = 2;
    Story.say('Jayadratha', 'Guards! Shield your king!');
    Story.say('Krishna', 'He hides behind a divine shield. Cut down his guardians, Partha.');
    this.addObj('guards', 'Defeat the royal guardians', 6);
    for (let i = 0; i < 6; i++) {
      const k = i < 2 ? 'elite' : U.pick(['infantry', 'spear', 'shield']);
      const g = new Warrior(k, 'kaurava', World.posAt(i / 6 * TAU, 18), { tag: 'guard' });
      g.alert = 1; this.later(() => g.alive && g.enterCombat(G.player), 300);
    }
  },
  bossEclipse() {
    Story.say('Krishna', 'Now, watch.');
    Weather.set('eclipse', 3);
    this.later(() => {
      Story.say('Jayadratha', 'The sun has set! Arjuna\'s vow is broken! He must now walk into the fire!');
      Story.say('Krishna', 'It is only my illusion. His shield is down. Strike now, Partha, before the sun returns!');
      if (this.boss.alive) { this.boss.setDome(false); this.boss.phase = 3; }
      this.addObj('strike', 'Strike Jayadratha while the sun is veiled', 1);
    }, 3500);
  },

  // ---------- Stage 6: victory ----------
  victory() {
    if (this.won) return; this.won = true;
    this.timerOn = false;
    const P = G.player; P.victory = true; P.locked = true;
    G.slowmo(0.25, 1.6);
    Weather.set('victory', 5);
    for (const u of G.units) if (u.team === 'kaurava' && u.alive && !u.isStructure) { u.retreatT = 99; u.state = 'retreat'; }
    this.later(() => {
      Sfx.victory();
      Story.say('Narrator', 'The sun returns. Jayadratha has fallen, and the vow of Arjuna is kept.');
      this.later(() => Darshan.begin(() => this.finish(true)), 2600);
    }, 1600);
  },

  setStage(i, name, cp) {
    this.stage = i; this.stageName = name; this.checkpoint = cp.clone();
    this.objs = this.objs.filter(o => !o.done);
    UI.stageBanner(i + 1, name);
    UI.renderObjectives();
    Sfx.conch();
  },

  /* ======================= TRAINING ======================= */
  startTraining() {
    Weather.set('day', 0);
    this.setStage(0, 'Training Arena', World.campPos.clone());
    G.player.unlockAll();
    this.dummies = World.dummySpots.map(p => new Dummy(p));
    const drum = new WarDrum(World.campDrumPos, { silent: true, hp: 99999 }); drum.team = 'none'; drum.alive = false; drum.mesh.position.y += 0.4;
    this.trainWave = 0; this.triedAstras = new Set();
    Interact.add({ pos: World.campDrumPos, r: 3.5, label: '[E] Beat the drum: summon sparring warriors', cond: () => G.units.filter(u => u.team === 'kaurava' && u.alive).length === 0, fn: () => this.trainingWave() });
    this.addObj('t_dummy', 'Strike the training targets', 10);
    this.addObj('t_astra', 'Try every divine weapon', 4);
    this.addObj('t_wave', 'Defeat summoned warrior squads', 3);
    const yu = new Warrior('yudhi', 'pandava', U.v3(5, 0, 146), { anchor: U.v3(5, 0, 146), yaw: PI });
    G.namedAllies = { Yudhishthira: yu };
    this.allyTasks = [{ who: 'Yudhishthira', task: 'Oversee the training grounds', st: () => 'Watching' }];
    Story.say('Krishna', 'This is the training ground, Partha. Every astra is yours here and nothing is held back. Beat the drum when you want an opponent.');
  },
  trainingWave() {
    this.trainWave++; Sfx.drum(World.campDrumPos, true);
    const kinds = [['trainee', 'trainee', 'trainee'], ['infantry', 'archer', 'shield'], ['spear', 'shield', 'shield', 'archer'], ['elite', 'infantry', 'infantry']][Math.min(3, this.trainWave - 1)];
    kinds.forEach((k, i) => { const w = new Warrior(k, 'kaurava', U.v3(-8 + i * 5, 0, 118), { tag: 'twave', hpMul: 0.8 }); w.cfg.dmg *= 0.5; w.alert = 1; setTimeout(() => w.enterCombat(G.player), 600); });
    UI.toast(`Squad ${this.trainWave} approaches!`);
  },

  /* ======================= SURVIVAL ======================= */
  startSurvival() {
    Weather.set('dusk', 0);
    G.player.unlockAll();
    const P = G.player; P.reset(World.posAt(0.7, 15), 0.7 + PI); this.setStage(0, 'Chakravyuha Survival', P.pos);
    G.chariot.mode = 'hold'; G.chariot.hold = World.posAt(2.5, 17); G.chariot.place(G.chariot.hold, 0);
    this.wave = 0; this.waveT = 4;
    this.addObj('survive', 'Survive the endless waves of the Chakravyuha', 1, { infinite: true });
    for (const a of [1.5, 3.5, 5.5]) this.addHerb(World.posAt(a, 16));
    this.allyTasks = [{ who: 'Krishna', task: 'Keep the chariot ready at the core', st: () => `Wave ${this.wave}` }];
    Story.say('Krishna', 'They will come wave after wave, Partha. Stand at the heart of the wheel and do not fall.');
  },
  survivalWave() {
    this.wave++;
    const n = 3 + this.wave * 2;
    const pool = this.wave < 3 ? ['infantry', 'infantry', 'archer'] : this.wave < 5 ? ['infantry', 'spear', 'archer', 'shield'] : ['infantry', 'spear', 'archer', 'shield', 'elite'];
    for (let i = 0; i < n; i++) {
      setTimeout(() => {
        if (G.mode !== 'survival' || !G.player.alive) return;
        const a = Math.random() * TAU;
        const w = new Warrior(U.pick(pool), 'kaurava', World.posAt(a, 20), { hpMul: 1 + this.wave * 0.08 });
        FX.emit('dust', w.pos, 15, { spd: 3, scale: 1.5 });
        w.alert = 1; w.enterCombat(G.player);
      }, i * 450);
    }
    UI.stageBanner('Wave ' + this.wave, `${n} Kauravas approach`);
    Sfx.conch();
    if (this.wave % 3 === 0) for (const h of this.herbs) { h.taken = false; h.mesh.visible = true; }
  },

  /* ======================= BOSS MODE ======================= */
  startBossMode() {
    G.player.unlockAll();
    const P = G.player; P.reset(World.posAt(0.7, 19), 0.7 + PI);
    G.chariot.mode = 'hold'; G.chariot.hold = World.posAt(1.8, 18); G.chariot.place(G.chariot.hold, 0);
    this.allyTasks = [{ who: 'Krishna', task: 'Veil the sun when the time is right', st: () => 'Waiting' }];
    this.stage4();
  },

  /* ======================= EVENTS ======================= */
  init() {
    G.on('kill', ({ unit, info }) => {
      const byP = info && (info.byPlayer || info.source === G.player);
      const wname = info && info.type ? (info.type === 'chariot' ? 'Chariot charge' : ARROWS[info.type] ? ARROWS[info.type].name : 'Bana') : '';
      if (byP) {
        const S = G.stats; S.kills++;
        S.combo = S.comboT > 0 ? S.combo + 1 : 1; S.comboT = 4; S.maxCombo = Math.max(S.maxCombo, S.combo);
        let sc = (unit.cfg ? unit.cfg.score : 100) * (1 + (S.combo - 1) * 0.25);
        if (info.head) { S.headshots++; sc += 50; }
        if (info.type && info.type !== 'normal') sc += 25;
        if (info.type === 'chakra') S.chakraKills++;
        S.score += Math.round(sc);
        UI.feed(`<b class="pv">Arjuna</b> <span class="wpn">➶ ${wname || 'Bana'}${info.head ? ' ✦' : ''}</span> <b class="kv">${unit.name}</b>`);
        if (S.combo >= 2) UI.combo(S.combo);
        Guide.onKill(); G.buzz([15, 40, 25]);
      } else if (info && info.source && info.source.team === 'pandava') {
        UI.feed(`<b class="pv">${info.source.name}</b> <span class="wpn">⚔</span> <b class="kv">${unit.name}</b>`);
        if (info.source === this.bhima) this.bhimaKills++;
        if (this.twins && this.twins.includes(info.source)) this.twinKills++;
      }
      // objectives
      if (unit.tag === 'spar') this.prog('spar');
      if (unit.tag === 'tower') this.prog('towers');
      if (unit.tag === 'wall') this.prog('wall');
      if (unit.tag === 'elite') this.prog('elites');
      if (unit.tag === 'guard') this.prog('guards');
      if (unit.tag === 'twave' && !G.units.some(u => u.alive && u.tag === 'twave')) this.prog('t_wave');
    });
    G.on('drumDestroyed', d => { if (d.tag === 'drum') this.prog('drums'); });
    G.on('dummyHit', () => { this.prog('dummies'); this.prog('t_dummy'); });
    G.on('dodged', () => this.prog('dodge'));
    G.on('jumped', () => this.prog('jump'));
    G.on('blessed', () => this.prog('bless'));
    G.on('barricadeQuenched', () => { this.prog('quench'); Story.say('Krishna', 'The flames die. Well done.'); });
    G.on('shot', ({ id }) => { if (this.triedAstras && id !== 'normal') { if (!this.triedAstras.has(id)) { this.triedAstras.add(id); this.prog('t_astra'); } } });
    G.on('chakraThrown', () => { if (this.triedAstras && !this.triedAstras.has('chakra')) { this.triedAstras.add('chakra'); this.prog('t_astra'); } });
    G.on('interact', () => Interact.trigger());
    G.on('bossPhase', ph => { if (ph === 2) this.bossPhase2(); });
    G.on('bossDead', () => { this.prog('boss'); this.prog('strike'); UI.bossBar(null); if (G.mode === 'story' || G.mode === 'boss') this.victory(); });
    G.on('playerDead', () => {
      this.later(() => {
        if (G.player.alive) return;
        if (G.mode === 'survival') return this.finish(false, true);
        G.state = 'defeat'; UI.defeat(this.timerOn && this.timer <= 0 ? 'The sun has set' : 'Arjuna has fallen');
      }, 2600);
    });
  },
  respawn() {
    const P = G.player;
    const cp = this.checkpoint || World.campPos;
    const hp = P.hp; P.reset(cp, Math.atan2(-cp.x, -cp.z));
    // keep unlocked astras
    const st = this.stage;
    if (G.mode !== 'story' || st >= 1) P.unlock('agni', true);
    if (G.mode !== 'story' || st >= 2) { P.unlock('varuna', true); P.unlock('vayu', true); }
    if (G.mode !== 'story' || st >= 3) P.unlock('chakra', true);
    for (const u of G.units) if (u.team === 'kaurava' && u.alive && u.state === 'combat' && !u.isBoss) { u.state = 'return'; u.target = null; u.alert = 0; }
    G.chariot.divineArrive();
    G.state = 'playing'; UI.hideScreens(); UI.hud(true);
    Story.say('Krishna', U.pick(['Rise, Partha. The war is not yet over.', 'Again, Dhananjaya. Even the greatest archer falls before he stands.']));
    UI.refreshWeapons();
  },
  finish(win, survival) {
    G.state = 'victory';
    const S = G.stats;
    if (win) S.score += Math.round(Math.max(0, this.timer) * 2) + 2000;
    UI.results(win, survival);
  },

  update(dt) {
    const P = G.player;
    if (this.timerOn && G.state === 'playing') {
      this.timer -= dt;
      if (this.timer <= 0 && P.alive) { this.timer = 0; P.hp = 0; P.die(); }
    }
    G.stats.time += dt;
    if (G.stats.comboT > 0) G.stats.comboT -= dt;
    if (G.state !== 'playing') return;
    const band = World.bandOf(P.pos);
    if (G.mode === 'story') {
      if (this.stage === 0) {
        this.walked += U.dist2D(P.pos, this._last); this._last.copy(P.pos);
        if (this.walked > 6) this.prog('move');
        if (Math.hypot(P.vel.x, P.vel.z) > 6.5) { this.sprintT += dt; if (this.sprintT > 1) this.prog('sprint'); }
        if (this.allDone(['move', 'sprint', 'dodge', 'jump'])) this.stage0b();
        if (this.allDone(['dummies'])) this.stage0c();
        if (this.allDone(['spar'])) this.stage0d();
        if (this.allDone(['bless'])) {
          Story.say('Yudhishthira', 'Go, Arjuna. The camp will hold. May dharma guard you.');
          for (const d of this.dummies) d.remove();
          this.stage1();
        }
      } else if (this.stage === 1) {
        if (band >= 1) this.prog('enter1');
        if (this.obj('drums') && this.obj('drums').done && !this.gate1Open) {
          this.gate1Open = true; World.setGate(1, true);
          Story.say('Krishna', 'The drums are silent and the gate of the second ring opens. The Defensive Ring lies on the far side. Follow the path around the wheel.');
          this.addObj('reach2', 'Pass through the gate of the Defensive Ring', 1);
          this.spawnBand2();
        }
        if (this.gate1Open && band >= 2) { this.prog('reach2'); this.stage2(); }
        this.bhimaFight(dt);
      } else if (this.stage === 2) {
        if (this.allDone(['towers', 'wall', 'quench']) && !this.gate2Open) {
          this.gate2Open = true; World.setGate(2, true); this.spawnBand3();
          Story.say('Krishna', 'The Defensive Ring is broken. The inner gate opens. Beyond it wait the Maharathis, the greatest of their chariot-warriors.');
          this.addObj('reach3', 'Enter the Inner Formation', 1);
        }
        if (this.gate2Open && band >= 3) { this.prog('reach3'); this.stage3(); }
        this.bhimaFight(dt);
      } else if (this.stage === 3) {
        if (this.allDone(['elites']) && !this.gate3Open) {
          this.gate3Open = true; World.setGate(3, true);
          Story.say('Krishna', 'The last gate is open. Jayadratha waits at the heart. The sun sinks low, Partha. Go.');
          this.addObj('reach4', 'Reach the heart of the Chakravyuha', 1);
          Weather.set('dusk', 15);
        }
        if (this.gate3Open && band >= 4) { this.prog('reach4'); this.stage4(); }
      }
    }
    if ((G.mode === 'story' || G.mode === 'boss') && this.boss && this.boss.phase === 2 && this.obj('guards') && this.obj('guards').done && !this.eclipsed) { this.eclipsed = true; this.bossEclipse(); }
    if (G.mode === 'survival') {
      const alive = G.units.filter(u => u.team === 'kaurava' && u.alive && !u.isStructure).length;
      if (alive === 0) { this.waveT -= dt; if (this.waveT <= 0) { this.waveT = 6; this.survivalWave(); } }
    }
    // twins: if they finished their trail, fine. Herbs bob
    for (const h of this.herbs || []) if (!h.taken) h.mesh.rotation.y += dt;
  },
  bhimaFight(dt) {
    this.bhimaSpawnT -= dt;
    if (this.bhimaSpawnT <= 0) {
      this.bhimaSpawnT = 10;
      const foes = G.units.filter(u => u.alive && u.tag === 'bhimaFoe').length;
      if (foes < 3) {
        const a = -0.7 + U.rand(-0.25, 0.25);
        const w = new Warrior(U.pick(['infantry', 'spear', 'shield']), 'kaurava', World.posAt(a, 81 + U.rand(-6, 6)), { tag: 'bhimaFoe' });
        w.alert = 1; w.enterCombat(this.bhima);
      }
    }
  },
  // current objective marker for compass/minimap
  marker() {
    if (G.mode !== 'story') { if (G.mode === 'training') return World.campDrumPos; return null; }
    const s = this.stage;
    if (s === 0) { if (this.obj('bless') && !this.obj('bless').done) return G.chariot.pos; if (this.obj('dummies') && !this.obj('dummies').done) return World.dummySpots[1]; return null; }
    if (s === 1) {
      if (World.bandOf(G.player.pos) < 1) return World.gates[0].pos;
      if (!this.gate1Open) { const d = G.units.find(u => u.alive && u.tag === 'drum'); return d ? d.pos : null; }
      return World.gates[1].pos;
    }
    if (s === 2) {
      if (this.gate2Open) return World.gates[2].pos;
      const t = G.units.find(u => u.alive && u.tag === 'tower'); if (t) return t.pos;
      if (!this.obj('quench').done) return World.barricade.pos;
      const w = G.units.find(u => u.alive && u.tag === 'wall'); return w ? w.pos : World.gates[2].pos;
    }
    if (s === 3) { if (this.gate3Open) return World.gates[3].pos; const e = G.units.find(u => u.alive && u.tag === 'elite'); return e ? e.pos : null; }
    if (s === 4 && this.boss) return this.boss.pos;
    return null;
  }
};

/* ---------------- Krishna's reactive battlefield guidance ---------------- */
const Guide = {
  cds: {}, once: {},
  reset() { this.cds = {}; this.once = {}; this.idle = 0; },
  can(k, cd) { if ((this.cds[k] || 0) > G.time) return false; this.cds[k] = G.time + cd; return true; },
  first(k) { if (this.once[k]) return false; this.once[k] = true; return true; },
  onKill() {
    const c = G.stats.combo;
    if (c >= 3 && this.can('streak', 25)) Story.say('Krishna', U.pick(['Like a storm upon dry grass, Partha!', 'The Gandiva sings. They falter!', 'Savyasachi, the ambidextrous archer, has woken!']));
  },
  update(dt) {
    if (G.state !== 'playing' || !G.player.alive || Story.busy) return;
    const P = G.player;
    let near = 0, archer = null, shieldE = null, elite = null;
    for (const u of G.units) {
      if (!u.alive || u.team !== 'kaurava' || u.isStructure) continue;
      const d = u.pos.distanceTo(P.pos);
      if (u.state === 'combat' && d < 10) near++;
      if (u.state === 'combat' && u.kind === 'archer' && d < 35) archer = u;
      if (u.state === 'combat' && u.kind === 'shield' && d < 25) shieldE = u;
      if (u.kind === 'elite' && d < 30) elite = u;
    }
    if (near >= 4 && this.can('surround', 30)) Story.say('Krishna', P.astra.vayu.unlocked ? 'They encircle the chariot! Loose the Vayu Astra and scatter them!' : 'They encircle us! Charge through them, Partha, my horses will trample them!');
    else if (P.hp < 30 && this.can('lowhp', 40)) Story.say('Krishna', 'You are wounded, Partha. Ask for my blessing, or let us ride to a sanjeevani herb.');
    else if (archer && this.first('archer')) Story.say('Krishna', 'Archers! I will keep the chariot moving. Swerve when you see their bows drawn.');
    else if (shieldE && this.first('shield')) Story.say('Krishna', 'Their shields turn ordinary arrows. Strike from the side or at the head, or let Vayu tear the shields away.');
    else if (elite && this.first('elite')) Story.say('Krishna', 'A Maharathi. He can see your arrow coming and dodge it. Fire when he is committed to an attack.');
    this.idle += dt;
    if (this.idle > 80 && this.can('hint', 80)) { this.idle = 0; const o = Mission.objs.find(o => !o.done); if (o) Story.say('Krishna', 'Remember your task: ' + o.text.replace(/\s*\(.*\)/, '').toLowerCase() + '. Follow the golden marker.'); }
  }
};
G.on('objDone', () => { Guide.idle = 0; });
