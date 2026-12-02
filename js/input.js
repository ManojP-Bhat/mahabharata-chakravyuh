/* ============================================================
   INPUT: keyboard + mouse (pointer lock) and mobile touch
   (virtual joystick, swipe camera, action buttons).
   ============================================================ */
'use strict';
const Input = {
  s: { moveX: 0, moveY: 0, lookX: 0, lookY: 0, sprint: false, aim: false, fire: false, firePressed: false, jumpPressed: false, dodgePressed: false, crouchPressed: false, interactPressed: false, weaponPressed: 0, wheel: 0 },
  keys: {}, locked: false, touchAim: false, touchSprint: false,
  init(canvas) {
    this.canvas = canvas;
    const s = this.s;
    addEventListener('keydown', e => {
      if (e.code === 'Tab') { e.preventDefault(); if (G.state === 'playing') UI.objPanel($('objPanel').classList.contains('hidden')); return; }
      if (e.repeat) return;
      this.keys[e.code] = true;
      if (G.state === 'cinematic' && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape')) { Cine.skip(); return; }
      if (e.code === 'Escape') { if (G.state === 'playing') Main.pause(); else if (G.state === 'paused') Main.back(); return; }
      if (G.state !== 'playing') return;
      if (e.code === 'Space') { s.jumpPressed = true; e.preventDefault(); }
      if (e.code === 'KeyQ') s.dodgePressed = true;
      if (e.code === 'KeyC' || e.code === 'ControlLeft') s.crouchPressed = true;
      if (e.code === 'KeyE' || e.code === 'KeyF') s.interactPressed = true;
      const d = /^Digit([1-5])$/.exec(e.code); if (d) s.weaponPressed = +d[1];
      if (e.code === 'KeyR' || e.code === 'KeyX') s.wheel = 1;
    });
    addEventListener('keyup', e => {
      this.keys[e.code] = false;
      if (e.code === 'Tab') { e.preventDefault(); }
    });
    addEventListener('blur', () => { this.keys = {}; s.fire = false; s.aim = false; });
    canvas.addEventListener('mousedown', e => {
      if (G.isTouch && e.pointerType === 'touch') return;
      Sfx.init();
      if (G.state === 'cinematic') return;
      if (G.state !== 'playing') return;
      if (!this.locked) { this.lock(); }
      if (e.button === 0) { s.fire = true; s.firePressed = true; }
      if (e.button === 2) s.aim = true;
    });
    addEventListener('mouseup', e => { if (e.button === 0) s.fire = false; if (e.button === 2) s.aim = false; });
    addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousemove', e => {
      if (G.state !== 'playing') return;
      if (this.locked || (e.buttons & 1) || (e.buttons & 2)) { s.lookX += e.movementX; s.lookY += e.movementY; }
    });
    addEventListener('wheel', e => { if (G.state === 'playing') s.wheel = Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked && G.state === 'playing' && !G.isTouch) Main.pause();
    });
    if (G.isTouch) this.initTouch();
  },
  lock() {
    if (G.isTouch || this.locked) return;
    try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch (e) { }
  },
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); },
  consumeLook() { this.s.lookX = 0; this.s.lookY = 0; },
  update() {
    const k = this.keys, s = this.s;
    if (!G.isTouch || this.kbUsed) {
      const mx = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
      const my = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0);
      if (mx || my || !G.isTouch) { s.moveX = mx; s.moveY = my; }
      s.sprint = !!(k.ShiftLeft || k.ShiftRight) || this.touchSprint;
    }
    if (G.isTouch) { s.aim = this.touchAim || s.fire; s.sprint = !!(this.touchSprint || this.autoSprint || (this.kbUsed && (k.ShiftLeft || k.ShiftRight))); }
  },
  endFrame() { const s = this.s; s.firePressed = s.jumpPressed = s.dodgePressed = s.crouchPressed = s.interactPressed = false; s.weaponPressed = 0; s.wheel = 0; },

  initTouch() {
    document.body.classList.add('touch');
    document.addEventListener('pointerdown', () => { if (typeof Main !== 'undefined') Main.goFullscreen(); }, { once: true, capture: true });
    const s = this.s, stick = $('stick'), knob = $('knob'), zone = $('stickZone'), lookZ = $('lookZone');
    const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (_) { } };
    this.buzz = buzz;
    // ---- floating joystick: appears where the left thumb lands ----
    let sid = null, cx = 0, cy = 0; const R = 56;
    const place = (x, y) => { stick.style.left = (x - 70) + 'px'; stick.style.top = (y - 70) + 'px'; stick.style.bottom = 'auto'; };
    const move = e => {
      if (e.pointerId !== sid) return;
      const gp = G.toGame(e.clientX, e.clientY); let dx = gp.x - cx, dy = gp.y - cy; const d = Math.hypot(dx, dy);
      if (d > R) { dx = dx / d * R; dy = dy / d * R; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      s.moveX = dx / R; s.moveY = -dy / R;
      const sp = d >= R * 0.95 && -dy / R > 0.82;   // push fully forward = auto-sprint
      if (sp !== this.autoSprint) { this.autoSprint = sp; stick.classList.toggle('sprint', sp); if (sp) buzz(8); }
    };
    zone.addEventListener('pointerdown', e => {
      Sfx.init(); if (sid !== null) return;
      sid = e.pointerId; const gp = G.toGame(e.clientX, e.clientY); cx = gp.x; cy = gp.y; place(cx, cy); stick.classList.add('on');
      try { zone.setPointerCapture(sid); } catch (_) { } move(e);
    });
    zone.addEventListener('pointermove', move);
    const end = e => {
      if (e.pointerId !== sid) return; sid = null; knob.style.transform = ''; s.moveX = s.moveY = 0;
      this.autoSprint = false; stick.classList.remove('on', 'sprint'); stick.style.left = stick.style.top = stick.style.bottom = '';
    };
    zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
    // ---- swipe to look (right side, and while holding a fire button) ----
    const looks = new Map();
    const k = () => 2.0 * Math.max(0.8, 900 / Math.max(G.viewW(), 500));
    const lookMove = e => { const l = looks.get(e.pointerId); if (!l) return; const gp = G.toGame(e.clientX, e.clientY); s.lookX += (gp.x - l.x) * k(); s.lookY += (gp.y - l.y) * k(); l.x = gp.x; l.y = gp.y; };
    lookZ.addEventListener('pointerdown', e => { Sfx.init(); looks.set(e.pointerId, G.toGame(e.clientX, e.clientY)); try { lookZ.setPointerCapture(e.pointerId); } catch (_) { } });
    addEventListener('pointermove', lookMove);
    const lend = e => looks.delete(e.pointerId);
    addEventListener('pointerup', lend); addEventListener('pointercancel', lend);
    // ---- buttons ----
    const btn = (id, down, up, drag) => {
      const b = $(id); if (!b) return;
      b.addEventListener('pointerdown', e => {
        e.preventDefault(); e.stopPropagation(); Sfx.init(); down(b); b.classList.add('press');
        if (drag) looks.set(e.pointerId, G.toGame(e.clientX, e.clientY));
        try { b.setPointerCapture(e.pointerId); } catch (_) { }
      });
      const u = () => { b.classList.remove('press'); if (up) up(b); };
      b.addEventListener('pointerup', u); b.addEventListener('pointercancel', u);
      b.addEventListener('contextmenu', e => e.preventDefault());
    };
    const fireDown = b => { s.fire = true; s.firePressed = true; b.classList.add('on'); buzz(6); };
    const fireUp = b => { s.fire = false; b.classList.remove('on'); };
    btn('tShoot', fireDown, fireUp, true);
    btn('tShootL', fireDown, fireUp, true);
    btn('tAim', b => { this.touchAim = !this.touchAim; b.classList.toggle('on', this.touchAim); });
    btn('tJump', () => s.jumpPressed = true);
    btn('tDodge', () => { s.dodgePressed = true; buzz(10); });
    btn('tCrouch', b => { s.crouchPressed = true; setTimeout(() => b.classList.toggle('on', G.player && G.player.crouch), 30); });
    btn('tSprint', b => { this.touchSprint = !this.touchSprint; b.classList.toggle('on', this.touchSprint); });
    btn('tSwitch', () => { if (G.player && G.state === 'playing') G.player.cycleWeapon(1); });
    btn('tUse', () => { s.interactPressed = true; buzz(10); });
    btn('tObj', () => UI.objPanel($('objPanel').classList.contains('hidden')));
    // keyboard on a tablet still works
    addEventListener('keydown', () => { this.kbUsed = true; }, { once: true });
  }
};
