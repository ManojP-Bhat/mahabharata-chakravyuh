/* ============================================================
   MAIN: boot, game state machine, main loop.
   ============================================================ */
'use strict';
const Main = {
  overlayStack: [],
  async boot() {
    const canvas = $('game');
    const hi = G.settings.quality !== 'low';
    const R = G.renderer = new THREE.WebGLRenderer({ canvas, antialias: hi, powerPreference: 'high-performance', preserveDrawingBuffer: /shot=/.test(location.search) });
    R.setPixelRatio(Math.min(devicePixelRatio, G.mobile ? (hi ? 1.35 : 1) : (hi ? 1.5 : 1)));
    G.updateRot();
    R.setSize(G.viewW(), G.viewH());
    R.outputEncoding = THREE.sRGBEncoding;
    R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
    R.shadowMap.enabled = hi; R.shadowMap.type = THREE.PCFSoftShadowMap;
    Post.init(R);
    G.scene = new THREE.Scene();
    G.camera = new THREE.PerspectiveCamera(60, G.viewW() / G.viewH(), 0.1, 1500);
    G.resetStats();
    const step = async (pct, txt, fn) => { $('loadFill').style.width = pct + '%'; $('loadTxt').textContent = txt; await new Promise(r => setTimeout(r, 30)); fn(); };
    await step(10, 'Kindling the sacred fires…', () => FX.init(G.scene));
    await step(25, 'Shaping the plains of Kurukshetra…', () => World.build(G.scene));
    await step(70, 'Forging the Gandiva…', () => { G.player = new Player(); });
    await step(80, 'Yoking the white horses of Krishna…', () => { G.chariot = new KrishnaChariot(); });
    await step(90, 'Arraying the Chakravyuha…', () => { UI.init(); Input.init(canvas); Mission.init(); Voice.init(); });
    await step(100, 'The conch sounds.', () => { });
    const onResize = this.onResize = () => { this._lw = innerWidth; this._lh = innerHeight; G.updateRot(); G.camera.aspect = G.viewW() / G.viewH(); G.camera.updateProjectionMatrix(); R.setSize(G.viewW(), G.viewH()); Post.resize(); };
    addEventListener('resize', onResize);
    addEventListener('orientationchange', () => { onResize(); setTimeout(onResize, 300); setTimeout(onResize, 800); });
    if (window.visualViewport) visualViewport.addEventListener('resize', onResize);
    // menu scene: Arjuna & Krishna's chariot before the vyuha
    G.player.reset(U.v3(1.5, 0, 112), PI);
    G.chariot.place(U.v3(-4, 0, 116), PI - 0.3);
    this.menuPose = true;
    Weather.set('dusk', 0);
    $('loading').classList.add('hidden');
    G.state = 'menu'; UI.show('menu'); UI.hud(false);
    document.addEventListener('pointerdown', () => Sfx.init(), { once: true });
    this.last = performance.now();
    requestAnimationFrame(t => this.frame(t));
    this.debugHooks();
  },

  action(a) {
    if (['story', 'training', 'survival', 'boss'].includes(a)) return this.startMode(a);
    if (a === 'resume') return this.resume();
    if (a === 'restart') { this.overlayStack = []; return this.startMode(G.mode); }
    if (a === 'quit') return this.quit();
    if (a === 'respawn') return Mission.respawn();
    if (a === 'controls' || a === 'settings') { this.overlayStack.push(a); UI.show(a); return; }
    if (a === 'objectives') { UI.objPanel(true); this.overlayStack.push('objPanel'); return; }
  },
  back() {
    const top = this.overlayStack.pop();
    if (top) { $(top).classList.add('hidden'); return; }
    if (!$('objPanel').classList.contains('hidden')) { UI.objPanel(false); return; }
    if (G.state === 'paused') this.resume();
  },
  goFullscreen() {
    if (!G.isTouch || this.shotMode || document.fullscreenElement || document.webkitFullscreenElement) return;
    const el = document.documentElement;
    try {
      const p = (el.requestFullscreen || el.webkitRequestFullscreen || (() => null)).call(el, { navigationUI: 'hide' });
      const lock = () => { try { screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => { }); } catch (e) { } };
      if (p && p.then) p.then(lock).catch(() => { }); else lock();
    } catch (e) { }
  },
  startMode(mode) {
    this.goFullscreen();
    Sfx.init(); UI.hideScreens(); this.menuPose = false;
    G.state = 'playing'; G.timeScale = 1;
    Mission.won = false; Mission.gate1Open = Mission.gate2Open = Mission.gate3Open = false; Mission.eclipsed = false; Mission.boss = null; Mission.triedAstras = null;
    for (const t of Mission.towers || []) G.scene.remove(t); Mission.towers = [];
    World.obstacles = World.obstacles.filter(o => !o.tower);
    G.player.victory = false;
    Mission.start(mode);
    Input.lock();
  },
  pause() {
    if (G.state !== 'playing') return;
    G.state = 'paused'; UI.show('pause'); Input.unlock();
    if ('speechSynthesis' in window) speechSynthesis.pause();
  },
  resume() {
    this.overlayStack.forEach(id => $(id).classList.add('hidden')); this.overlayStack = [];
    UI.hideScreens(); UI.objPanel(false);
    G.state = 'playing'; Input.lock();
    if ('speechSynthesis' in window) speechSynthesis.resume();
  },
  quit() {
    Story.clear(); Mission.clearWorld(); UI.hideScreens(); UI.hud(false); UI.bossBar(null); UI.letterbox(false);
    this.overlayStack = []; G.mode = null; G.state = 'menu'; this.menuPose = true;
    G.player.reset(U.v3(1.5, 0, 112), PI); G.player.unlockAll();
    G.chariot.mode = 'hold'; G.chariot.hold = null; G.chariot.place(U.v3(-4, 0, 116), PI - 0.3);
    Weather.set('dusk', 2);
    UI.show('menu'); Input.unlock();
  },

  frame(now) {
    requestAnimationFrame(t => this.frame(t));
    this.tick(now);
  },
  tick(now) {
    if (this.onResize && (innerWidth !== this._lw || innerHeight !== this._lh)) this.onResize();
    const rdt = U.clamp((now - this.last) / 1000, 0, this.shotMode ? 0.12 : 0.05); this.last = Math.max(this.last, now);
    if (G.slowmoT > 0) { G.slowmoT -= rdt; if (G.slowmoT <= 0) G.timeScale = 1; }
    const dt = rdt * G.timeScale; G.dt = dt;
    if (this.onTick && !G.freeze) this.onTick(rdt);
    const st = G.state;
    if (st !== 'paused' && !G.freeze) {
      G.time += dt;
      Input.update();
      if (st === 'playing' || st === 'cinematic' || st === 'defeat' || st === 'victory') {
        G.player.update(dt);
        for (let i = G.units.length - 1; i >= 0; i--) { const u = G.units[i]; if (u) u.update(dt); }
        for (const e of G.entities) if (e instanceof Dummy) e.update(dt);
        for (let i = G.projectiles.length - 1; i >= 0; i--) { const p = G.projectiles[i]; if (p) p.update(dt); }
        Combat.updateHazards(dt);
        G.chariot.update(dt);
        Mission.update(dt); Guide.update(rdt);
        Interact.update();
      } else if (st === 'menu') {
        this.menuCam(rdt);
        G.player.update(dt); G.chariot.update(dt);
      }
      Darshan.update(dt);
      World.update(dt, G.time); Weather.update(dt); FX.update(dt);
      Story.update(rdt); Cine.update(rdt);
      CamRig.update(rdt);
      // battle intensity for music
      let heat = 0; const P = G.player;
      if (st === 'playing') for (const u of G.units) if (u.alive && u.team === 'kaurava' && u.state === 'combat' && u.pos.distanceTo(P.pos) < 40) heat += 0.25;
      G.combatHeat = U.damp(G.combatHeat, Math.min(1, heat), 1, rdt);
      // archer telegraph warning
      UI.update(rdt);
      Sfx.update(rdt);
    }
    Input.endFrame();
    Post.render(G.scene, G.camera);
  },
  menuCam(dt) {
    const t = G.time * 0.05, cam = G.camera;
    const c = U.v3(0, 0, 112);
    cam.position.set(c.x + 4.5 + Math.sin(t) * 1.5, 2.2 + Math.sin(t * 2) * 0.3, c.z + 6.5 + Math.cos(t) * 1.0);
    cam.lookAt(-3.5, 1.9, 104);
    if (cam.fov !== 55) { cam.fov = 55; cam.updateProjectionMatrix(); }
  },

  // ?shot=<scene> : scripted scenes used to capture the promotional screenshots
  debugHooks() {
    window.DBG = { G, World, Mission, Weather, Main, U, step: (n = 1, ms = 33) => { for (let i = 0; i < n; i++) { Main.last = performance.now() - ms; Main.tick(performance.now()); } } };
    const q = new URLSearchParams(location.search);
    const shot = q.get('shot');
    if (!shot) return;
    this.shotMode = true;
    G.settings.voice = false;
    const P = G.player, I = Input.s;
    const timers = []; const T = (ms, fn) => timers.push({ t: ms / 1000, fn });
    this.onTick = (dt) => { for (const k of [...timers]) { k.t -= dt; if (k.t <= 0) { timers.splice(timers.indexOf(k), 1); k.fn(); } } };
    const freeze = (ms) => T(ms, () => { G.freeze = true; document.title = 'READY'; });
    const go = (mode) => { this.startMode(mode); Cine.skip(); Story.clear(); };
    const face = (t, pitch = 0.02) => { P.camYaw = Math.atan2(t.x - P.pos.x, t.z - P.pos.z); P.yaw = P.chYaw = P.bodyYaw = P.camYaw; P.camPitch = pitch; };
    const near = (n = 1) => G.units.filter(u => u.team === 'kaurava' && u.alive && !u.isStructure).sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos)).slice(0, n);
    const squad = (center, kinds) => kinds.map((k, i) => { const a = i / kinds.length * TAU; const w = new Warrior(k, 'kaurava', U.v3(center.x + Math.sin(a) * 2.2, 0, center.z + Math.cos(a) * 2.2), { yaw: 0 }); w.alert = 1; w.enterCombat(P); w.cdT = 5; return w; });
    const draw = (weapon, t) => { P.selectWeapon(weapon); I.aim = true; face(t, 0.0); I.fire = true; I.firePressed = true; };
    const loose = () => { I.fire = false; };
    const say = (who, txt) => { Story.clear(); Story.say(who, txt, 60); };
    const tidy = () => { Mission.objs = Mission.objs.filter(o => !['move', 'sprint', 'dodge', 'jump'].includes(o.id)); UI.renderObjectives(); for (const k of ['Nakula', 'Sahadeva']) { const a = G.namedAllies[k]; if (a) { a.followPlayer = false; a.pos.set(P.pos.x - Math.sin(P.camYaw) * 7 + (k === 'Nakula' ? 3 : -3), 0, P.pos.z - Math.cos(P.camYaw) * 7); a.anchor = a.pos.clone(); } } };
    if (shot === 'menu') return freeze(2500);
    T(300, () => {
      if (shot === 'intro') { this.startMode('story'); freeze(4200); return; }
      if (shot === 'camp') {
        go('story'); P.reset(U.v3(4, 0, 140), PI); face(U.v3(-2, 0, 100), 0.04);
        G.chariot.mode = 'hold'; G.chariot.hold = U.v3(-5, 0, 129); G.chariot.place(G.chariot.hold, PI + 0.9);
        const al = G.namedAllies; al.Bhima.pos.set(-1, 0, 131); al.Nakula.pos.set(6.5, 0, 133); al.Sahadeva.pos.set(8, 0, 136); al.Yudhishthira.pos.set(1.5, 0, 127);
        al.Nakula.followPlayer = al.Sahadeva.followPlayer = false; al.Nakula.anchor = al.Nakula.pos.clone(); al.Sahadeva.anchor = al.Sahadeva.pos.clone(); al.Bhima.anchor = al.Bhima.pos.clone(); al.Yudhishthira.anchor = al.Yudhishthira.pos.clone();
        T(400, () => say('Krishna', 'Stand firm on the chariot, Partha. I hold the reins: show me where to drive, and I will take you there.'));
        return freeze(1800);
      }
      if (shot === 'aim') {
        go('training'); P.reset(U.v3(-2, 0, 136), PI); P.unlockAll(); Story.clear(); T(150, () => say('Krishna', 'A full draw flies truest, Partha. Hold your breath, then release.'));
        const sq = squad(U.v3(-4, 0, 121), ['infantry', 'shield', 'spear']);
        T(500, () => draw('agni', sq[0].pos.clone().setY(1)));
        return freeze(1300);
      }
      if (shot === 'fire') {
        go('story'); Mission.stage1(); Story.clear(); P.reset(World.posAt(0.62, 80), 0); P.unlockAll();
        const c = World.posAt(0.75, 81); const sq = squad(c, ['infantry', 'infantry', 'shield', 'spear']);
        face(c); tidy(); T(150, () => say('Krishna', 'Loose the Agni Astra, Partha! Let the fire of the gods break their line!')); T(200, () => draw('agni', c.clone().setY(c.y + 0.5))); T(950, loose); freeze(1250); return;
      }
      if (shot === 'water') {
        go('story'); Mission.stage1(); Story.clear(); P.reset(World.posAt(1.4, 81), 0); P.unlockAll(); Weather.set('day', 0);
        const c = World.posAt(1.55, 81); squad(c, ['infantry', 'infantry', 'spear', 'shield', 'infantry']);
        face(c); tidy(); T(150, () => say('Krishna', "Varuna's waters will slow them. Strike while they stagger!")); T(200, () => draw('varuna', c.clone().setY(c.y + 0.5))); T(950, loose); freeze(1300); return;
      }
      if (shot === 'wind') {
        go('story'); Mission.stage1(); Story.clear(); P.reset(World.posAt(-0.9, 81), 0); P.unlockAll(); Weather.set('dust', 0);
        const c = World.posAt(-1.03, 82); squad(c, ['shield', 'shield', 'infantry', 'shield', 'spear']);
        face(c); tidy(); T(150, () => say('Krishna', 'A shield wall! Let Vayu, the storm wind, tear it apart!')); T(200, () => draw('vayu', c.clone().setY(c.y + 0.5))); T(950, loose); freeze(1450); return;
      }
      if (shot === 'chakra') {
        go('boss'); Cine.skip(); Story.clear(); P.reset(World.posAt(0.7, 19), 0.7 + PI); P.unlockAll();
        const c = World.posAt(0.9, 8); squad(c, ['infantry', 'spear', 'infantry', 'elite']);
        face(c, 0.12); T(300, () => { P.selectWeapon('chakra'); I.firePressed = true; I.fire = true; }); T(500, () => I.fire = false);
        T(250, () => say('Krishna', 'The Sudarshana Chakra seeks them out, Partha. It will return to your hand.')); freeze(1080); return;
      }
      if (shot === 'boss') {
        go('boss'); T(100, () => { Cine.skip(); Story.clear(); const b = Mission.boss; b.hp = b.maxHp * 0.72; P.reset(World.posAt(0.7, 10), 0); P.unlockAll(); face(b.pos.clone().setY(1.8), 0.1); I.aim = true; T(900, () => { draw('normal', b.pos.clone().setY(2)); }); say('Jayadratha', 'So the son of Kunti crawls into the heart of the wheel. Your sun is dying, Arjuna!'); });
        freeze(2300); return;
      }
      if (shot === 'objectives') {
        go('story'); Mission.stage1(); Mission.prog('enter1'); Mission.prog('drums'); Mission.bhimaKills = 4; Mission.twinKills = 2; Story.clear();
        P.reset(World.posAt(0.9, 80), 0); face(World.posAt(1.4, 80));
        T(600, () => UI.objPanel(true)); freeze(900); return;
      }
      if (shot === 'darshan') {
        go('boss'); T(100, () => { Cine.skip(); Story.clear(); P.reset(World.posAt(0.7, 12), 0.7 + PI); face(U.v3(0, 0, 0)); Mission.won = true; Mission.timerOn = false; Mission.boss.alive = false; Mission.boss.rig.root.visible = false; UI.bossBar(null);
          Darshan.begin(() => { }); });
        T(14500, () => { G.freeze = true; document.title = 'READY'; }); return;
      }
      if (shot === 'results') {
        go('story'); Story.clear();
        Object.assign(G.stats, { kills: 64, headshots: 21, shots: 142, hits: 97, astras: 38, dmgTaken: 212, time: 1104, maxCombo: 6, score: 48250, deaths: 0 });
        Mission.timer = 1200; T(200, () => Mission.finish(true)); freeze(800); return;
      }
    });
  }
};
window.addEventListener('load', () => Main.boot().catch(e => { console.error(e); $('loadTxt').textContent = 'Error: ' + e.message; }));
