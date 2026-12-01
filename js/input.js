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
    if (G.isTouch) { s.aim = this.touchAim || s.fire; s.sprint = s.sprint || this.touchSprint; }
  },
  endFrame() { const s = this.s; s.firePressed = s.jumpPressed = s.dodgePressed = s.crouchPressed = s.interactPressed = false; s.weaponPressed = 0; s.wheel = 0; },

  initTouch() {
    document.body.classList.add('touch');
    const s = this.s, stick = $('stick'), knob = $('knob');
    let sid = null, cx = 0, cy = 0;
    stick.addEventListener('pointerdown', e => { Sfx.init(); sid = e.pointerId; const r = stick.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; stick.setPointerCapture(sid); move(e); });
    const move = e => {
      if (e.pointerId !== sid) return;
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy), m = 60;
      if (d > m) { dx = dx / d * m; dy = dy / d * m; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      s.moveX = dx / m; s.moveY = -dy / m;
      this.touchSprint = d > m * 0.98 && this.autoSprint;
    };
    stick.addEventListener('pointermove', move);
    const end = e => { if (e.pointerId !== sid) return; sid = null; knob.style.transform = ''; s.moveX = s.moveY = 0; };
    stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
    // swipe camera on free screen area (and while holding shoot)
    const looks = new Map();
    const cam = (e) => { const l = looks.get(e.pointerId); if (!l) return; s.lookX += (e.clientX - l.x) * 2.2; s.lookY += (e.clientY - l.y) * 2.2; l.x = e.clientX; l.y = e.clientY; };
    this.canvas.addEventListener('pointerdown', e => { Sfx.init(); if (e.clientX > innerWidth * 0.35) looks.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
    addEventListener('pointermove', cam);
    const lend = e => looks.delete(e.pointerId);
    addEventListener('pointerup', lend); addEventListener('pointercancel', lend);
    const btn = (id, down, up) => {
      const b = $(id);
      b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); Sfx.init(); down(b); if (id === 'tShoot') { looks.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { b.setPointerCapture(e.pointerId); } catch (_) { } } });
      if (up) { b.addEventListener('pointerup', e => up(b)); b.addEventListener('pointercancel', e => up(b)); b.addEventListener('pointerleave', e => { if (id !== 'tShoot') up(b); }); }
    };
    btn('tShoot', b => { s.fire = true; s.firePressed = true; b.classList.add('on'); }, b => { s.fire = false; b.classList.remove('on'); });
    btn('tAim', b => { this.touchAim = !this.touchAim; b.classList.toggle('on', this.touchAim); });
    btn('tJump', () => s.jumpPressed = true);
    btn('tDodge', () => s.dodgePressed = true);
    btn('tSprint', b => { this.touchSprint = !this.touchSprint; b.classList.toggle('on', this.touchSprint); });
    btn('tCrouch', () => s.crouchPressed = true);
    btn('tUse', () => s.interactPressed = true);
    btn('tObj', () => UI.objPanel($('objPanel').classList.contains('hidden')));
    $('tObj').style.display = 'block';
  }
};
