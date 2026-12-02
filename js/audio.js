/* ============================================================
   Procedural sound design (Web Audio) — no external audio files.
   Bow, arrows, astras, drums, conch, ambience, tanpura drone.
   ============================================================ */
'use strict';
const Sfx = {
  ctx: null, master: null, sfx: null, music: null, verb: null, noiseBuf: null,
  _drumT: 0, _beat: 0, _amb: null,

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC();
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    comp.connect(c.destination);
    this.master = c.createGain(); this.master.connect(comp);
    this.sfx = c.createGain(); this.sfx.connect(this.master);
    this.music = c.createGain(); this.music.connect(this.master);
    // reverb send
    this.verb = c.createConvolver();
    const len = c.sampleRate * 2.6, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    this.verb.buffer = ir;
    this.verbGain = c.createGain(); this.verbGain.gain.value = 0.35;
    this.verb.connect(this.verbGain); this.verbGain.connect(this.master);
    // noise
    this.noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const nd = this.noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.applyVolume();
    this.startAmbience();
  },
  applyVolume() {
    if (!this.ctx) return;
    this.master.gain.value = G.settings.volume;
    this.music.gain.value = G.settings.music * 0.55;
  },
  get t() { return this.ctx.currentTime; },

  // spatialize relative to camera: returns {gain, pan}
  spatial(pos) {
    if (!pos || !G.camera) return { g: 1, p: 0 };
    const cam = G.camera.position;
    const dx = pos.x - cam.x, dz = pos.z - cam.z, d = Math.hypot(dx, dz);
    const g = 1 / (1 + d * 0.045);
    const fwd = _v3.set(0, 0, -1).applyQuaternion(G.camera.quaternion);
    const right = Math.atan2(fwd.x, fwd.z);
    const ang = Math.atan2(dx, dz);
    const p = d < 1 ? 0 : -Math.sin(U.angDiff(right, ang)) * 0.8;
    return { g, p };
  },
  _out(pos, verb = 0.3) {
    const c = this.ctx, s = this.spatial(pos);
    const g = c.createGain(); g.gain.value = s.g;
    let node = g;
    if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = U.clamp(s.p, -1, 1); g.connect(p); node = p; }
    node.connect(this.sfx);
    if (verb > 0) { const v = c.createGain(); v.gain.value = verb; node.connect(v); v.connect(this.verb); }
    return g;
  },
  noise(o) {
    if (!this.ctx) return;
    const c = this.ctx, t = this.t + (o.delay || 0);
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    src.playbackRate.value = o.rate || 1;
    const f = c.createBiquadFilter(); f.type = o.type || 'bandpass'; f.Q.value = o.q || 1;
    f.frequency.setValueAtTime(o.f || 1000, t);
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + o.dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.gain || 0.5, t + (o.a || 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    src.connect(f); f.connect(g); g.connect(o.dest || this._out(o.pos, o.verb));
    src.start(t, Math.random() * 1.5); src.stop(t + o.dur + 0.05);
  },
  tone(o) {
    if (!this.ctx) return;
    const c = this.ctx, t = this.t + (o.delay || 0);
    const osc = c.createOscillator(); osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || o.dur));
    if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = o.vib; lg.gain.value = o.vibAmt || 4; l.connect(lg); lg.connect(osc.frequency); l.start(t); l.stop(t + o.dur + 0.1); }
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.gain || 0.3, t + (o.a || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    let n = osc;
    if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; osc.connect(f); n = f; }
    n.connect(g); g.connect(o.dest || this._out(o.pos, o.verb));
    osc.start(t); osc.stop(t + o.dur + 0.05);
  },

  /* ---------- weapon sounds ---------- */
  bowDraw() { this.noise({ type: 'bandpass', f: 300, f2: 900, q: 6, dur: 0.55, gain: 0.08, a: 0.2 });
    this.tone({ type: 'sawtooth', f: 60, f2: 95, dur: 0.5, gain: 0.03, lp: 400, a: 0.2 }); },
  bowRelease(power = 1) {
    this.tone({ type: 'triangle', f: 150 + power * 40, f2: 95, dur: 0.35, gain: 0.35, glide: 0.3 });
    this.tone({ type: 'sine', f: 75, f2: 55, dur: 0.25, gain: 0.3 });
    this.noise({ type: 'highpass', f: 2500, dur: 0.06, gain: 0.25 });
    this.noise({ type: 'bandpass', f: 1800, f2: 600, q: 2, dur: 0.4, gain: 0.12, delay: 0.03 });
  },
  whoosh(pos) { this.noise({ pos, type: 'bandpass', f: 1400, f2: 500, q: 3, dur: 0.35, gain: 0.25 }); },
  hitFlesh(pos) { this.noise({ pos, type: 'lowpass', f: 900, f2: 200, dur: 0.18, gain: 0.6 }); this.tone({ pos, f: 120, f2: 60, dur: 0.12, gain: 0.3 }); },
  hitWood(pos) { this.noise({ pos, type: 'bandpass', f: 700, q: 4, dur: 0.12, gain: 0.5 }); this.tone({ pos, type: 'triangle', f: 320, f2: 200, dur: 0.1, gain: 0.25 }); },
  hitMetal(pos) { this.tone({ pos, type: 'square', f: 1250, f2: 900, dur: 0.25, gain: 0.08, verb: 0.5 }); this.tone({ pos, f: 2400, f2: 2100, dur: 0.4, gain: 0.08 }); this.noise({ pos, type: 'highpass', f: 3000, dur: 0.08, gain: 0.3 }); },
  headshot() { this.tone({ f: 1800, f2: 1400, dur: 0.18, gain: 0.12, type: 'triangle', dest: this.sfx }); this.tone({ f: 2700, dur: 0.22, gain: 0.07, delay: 0.05, dest: this.sfx }); },
  hitmark() { this.tone({ f: 1100, f2: 900, dur: 0.07, gain: 0.08, type: 'triangle', dest: this.sfx }); },
  fireLaunch() { this.noise({ type: 'lowpass', f: 1500, f2: 400, dur: 0.6, gain: 0.35 }); this.noise({ type: 'bandpass', f: 3000, q: 1, dur: 0.5, gain: 0.08 }); },
  fireBoom(pos) {
    this.noise({ pos, type: 'lowpass', f: 1200, f2: 80, dur: 1.4, gain: 1.0, verb: 0.6 });
    this.tone({ pos, f: 70, f2: 30, dur: 0.9, gain: 0.6 });
    for (let i = 0; i < 6; i++) this.noise({ pos, type: 'highpass', f: 2500, dur: 0.04, gain: 0.2, delay: 0.1 + Math.random() * 0.8 });
  },
  waterLaunch() { this.noise({ type: 'bandpass', f: 500, f2: 1600, q: 3, dur: 0.5, gain: 0.25 }); },
  splash(pos) {
    this.noise({ pos, type: 'bandpass', f: 2200, f2: 400, q: 1.2, dur: 1.1, gain: 0.8, verb: 0.5 });
    this.noise({ pos, type: 'lowpass', f: 500, f2: 120, dur: 0.6, gain: 0.5 });
    for (let i = 0; i < 5; i++) this.tone({ pos, f: 600 + Math.random() * 900, f2: 300, dur: 0.12, gain: 0.05, delay: 0.15 + Math.random() * 0.6 });
  },
  windLaunch() { this.noise({ type: 'bandpass', f: 400, f2: 2400, q: 4, dur: 0.7, gain: 0.3, a: 0.1 }); },
  windBlast(pos) {
    this.noise({ pos, type: 'bandpass', f: 1800, f2: 200, q: 1.5, dur: 1.4, gain: 1.0, verb: 0.6 });
    this.noise({ pos, type: 'lowpass', f: 300, f2: 60, dur: 0.8, gain: 0.6 });
  },
  chakraSummon() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone({ f, dur: 1.2, gain: 0.08, delay: i * 0.07, vib: 6, vibAmt: 6, verb: 0.8, dest: null }));
    this.noise({ type: 'highpass', f: 4000, dur: 0.9, gain: 0.1, a: 0.3 });
  },
  chakraSpin(pos) { this.tone({ pos, type: 'sawtooth', f: 220, f2: 260, dur: 0.25, gain: 0.05, lp: 1200, vib: 30, vibAmt: 25 }); },
  chakraHit(pos) { this.tone({ pos, type: 'square', f: 1600, f2: 400, dur: 0.3, gain: 0.08 }); this.noise({ pos, type: 'highpass', f: 2000, dur: 0.15, gain: 0.5 }); this.tone({ pos, f: 880, dur: 0.5, gain: 0.08, verb: 0.8 }); },
  swordSwing(pos) { this.noise({ pos, type: 'bandpass', f: 900, f2: 2600, q: 3, dur: 0.22, gain: 0.25 }); },
  clang(pos) { this.hitMetal(pos); },
  step(pos, run) { this.noise({ pos, type: 'lowpass', f: run ? 500 : 350, dur: 0.08, gain: run ? 0.12 : 0.07, verb: 0 }); },
  roll() { this.noise({ type: 'lowpass', f: 600, f2: 200, dur: 0.4, gain: 0.25 }); },
  jump() { this.noise({ type: 'lowpass', f: 400, dur: 0.12, gain: 0.12 }); },
  hurt() { this.tone({ type: 'sawtooth', f: 180, f2: 110, dur: 0.25, gain: 0.12, lp: 900 }); this.noise({ type: 'lowpass', f: 700, f2: 200, dur: 0.2, gain: 0.4 }); },
  shout(pos, pitch = 1) {
    // vowel-ish battle cry
    const f0 = 140 * pitch;
    this.tone({ pos, type: 'sawtooth', f: f0 * 1.2, f2: f0, dur: 0.7, gain: 0.08, lp: 1100, vib: 5, vibAmt: 6 });
    this.noise({ pos, type: 'bandpass', f: 800, q: 5, dur: 0.6, gain: 0.08 });
  },
  dying(pos) { this.tone({ pos, type: 'sawtooth', f: 160, f2: 70, dur: 0.8, gain: 0.08, lp: 800 }); },
  pickup() { [660, 880, 1320].forEach((f, i) => this.tone({ f, dur: 0.4, gain: 0.08, delay: i * 0.08, dest: this.sfx })); },
  bless() { [392, 494, 587, 784, 988].forEach((f, i) => this.tone({ f, dur: 1.6, gain: 0.07, delay: i * 0.12, vib: 5, verb: 1, dest: null })); },
  ui() { this.tone({ f: 880, f2: 990, dur: 0.08, gain: 0.05, type: 'triangle', dest: this.sfx }); },
  uiHover() { this.tone({ f: 1320, dur: 0.04, gain: 0.02, dest: this.sfx }); },
  woodBreak(pos) { for (let i = 0; i < 5; i++) this.noise({ pos, type: 'bandpass', f: 400 + Math.random() * 800, q: 3, dur: 0.2, gain: 0.5, delay: i * 0.05 }); this.tone({ pos, f: 90, f2: 40, dur: 0.5, gain: 0.4 }); },
  gateOpen(pos) { this.noise({ pos, type: 'lowpass', f: 200, f2: 120, dur: 2.5, gain: 0.7, a: 0.3, verb: 0.6 }); this.tone({ pos, type: 'sawtooth', f: 50, f2: 45, dur: 2.2, gain: 0.08, lp: 200 }); },
  thunder() { this.noise({ type: 'lowpass', f: 800, f2: 40, dur: 3.5, gain: 1.0, a: 0.05, verb: 1, rate: 0.5, dest: null }); },
  extinguish(pos) { this.noise({ pos, type: 'highpass', f: 1800, f2: 5000, dur: 1.5, gain: 0.5, a: 0.05 }); },
  conch(delay = 0) {
    // shankha — Panchajanya
    this.tone({ type: 'sawtooth', f: 233, f2: 247, glide: 0.5, dur: 3.2, gain: 0.12, a: 0.4, lp: 1400, vib: 5.5, vibAmt: 3, delay, verb: 0.9, dest: null });
    this.tone({ type: 'sawtooth', f: 466, dur: 3.0, gain: 0.04, a: 0.5, lp: 2000, vib: 5.5, vibAmt: 5, delay, verb: 0.9, dest: null });
    this.noise({ type: 'bandpass', f: 700, q: 8, dur: 3, gain: 0.04, a: 0.5, delay });
  },
  drum(pos, strong = false) {
    this.tone({ pos, f: strong ? 85 : 120, f2: 45, dur: strong ? 0.7 : 0.35, gain: strong ? 0.55 : 0.3, verb: 0.4 });
    this.noise({ pos, type: 'lowpass', f: 300, dur: 0.15, gain: strong ? 0.4 : 0.2, verb: 0.3 });
  },
  victory() {
    const notes = [293.7, 370, 440, 587.3, 440, 587.3, 740, 880];
    notes.forEach((f, i) => this.tone({ type: 'triangle', f, dur: 1.1, gain: 0.1, delay: i * 0.18, vib: 5, verb: 1, dest: null }));
    this.conch(1.4);
  },
  defeat() { [293.7, 277, 246.9, 196].forEach((f, i) => this.tone({ type: 'sawtooth', f, dur: 1.2, gain: 0.06, lp: 900, delay: i * 0.35, verb: 1, dest: null })); },

  /* ---------- ambience & music ---------- */
  startAmbience() {
    const c = this.ctx;
    // battlefield wind
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true; src.playbackRate.value = 0.4;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
    const g = c.createGain(); g.gain.value = 0.06;
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.08; lg.gain.value = 250; lfo.connect(lg); lg.connect(f.frequency); lfo.start();
    src.connect(f); f.connect(g); g.connect(this.master); src.start();
    this.windGain = g;
    // tanpura-style drone (Sa - Pa - Sa)
    const dg = c.createGain(); dg.gain.value = 0.0; dg.connect(this.music);
    const df = c.createBiquadFilter(); df.type = 'lowpass'; df.frequency.value = 900; df.Q.value = 2; df.connect(dg);
    const dlfo = c.createOscillator(), dlg = c.createGain(); dlfo.frequency.value = 0.15; dlg.gain.value = 500; dlfo.connect(dlg); dlg.connect(df.frequency); dlfo.start();
    [73.4, 110, 146.8, 73.6].forEach(fr => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; const og = c.createGain(); og.gain.value = 0.05; o.connect(og); og.connect(df); o.start(); });
    dg.gain.linearRampToValueAtTime(0.9, c.currentTime + 4);
    this.droneGain = dg;
  },
  // called every frame
  update(dt) {
    if (!this.ctx) return;
    const heat = G.combatHeat;
    if (this.windGain) this.windGain.gain.value = 0.05 + (G.weather ? G.weather.cur.dust * 0.12 : 0);
    // war drum rhythm (dhol / nagara), faster during combat
    if (G.state === 'playing' || G.state === 'menu' || G.state === 'cinematic') {
      const bpm = 70 + heat * 70;
      this._drumT -= dt;
      if (this._drumT <= 0) {
        this._drumT = 60 / bpm / 2;
        const pat = heat > 0.35 ? [1, 0, 1, 1, 1, 0, 1, 0] : [1, 0, 0, 1, 0, 0, 1, 0];
        const b = this._beat++ % 8;
        if (pat[b]) {
          const strong = b === 0 || b === 4;
          this.tone({ f: strong ? 70 : 105, f2: 42, dur: strong ? 0.6 : 0.3, gain: (strong ? 0.28 : 0.14) * (0.5 + heat), dest: this.music });
          if (heat > 0.5 && !strong) this.noise({ type: 'bandpass', f: 1800, q: 2, dur: 0.06, gain: 0.08 * heat, dest: this.music });
        }
      }
    }
  }
};

/* ---------- Dialogue voice ----------
   Every scripted line is pre-recorded with human-sounding neural voices
   (voice/*.mp3, one distinct voice per character). Lines that are built at
   runtime fall back to the device's most natural voice. */
const Voice = {
  voices: [], cur: null,
  init() {
    if (!('speechSynthesis' in window)) return;
    const load = () => { this.voices = speechSynthesis.getVoices(); };
    load(); speechSynthesis.onvoiceschanged = load;
  },
  key(who, text) {
    let h = 0x811c9dc5; const s = who + '|' + text;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, '0');
  },
  has(who, text) { return typeof VOICE_LINES !== 'undefined' && !!VOICE_LINES[this.key(who, text)]; },
  // create (and start buffering) the audio for a line before it is spoken
  prepare(who, text) {
    if (!this.has(who, text)) return null;
    const a = new Audio('voice/' + this.key(who, text) + '.mp3');
    a.preload = 'auto';
    return a;
  },
  pickVoice() {
    const v = this.voices, nat = x => /natural|neural|online|premium|enhanced/i.test(x.name);
    return v.find(x => /en-IN/i.test(x.lang) && nat(x)) || v.find(x => /^en/i.test(x.lang) && nat(x))
      || v.find(x => /en-IN/i.test(x.lang)) || v.find(x => /Google UK English Male|Google US English/i.test(x.name)) || v.find(x => /^en/i.test(x.lang));
  },
  // returns the HTMLAudioElement when a recording is used (so callers can sync to its length)
  speak(text, who, audio) {
    if (!G.settings.voice) return null;
    this.stop();
    const a = audio || this.prepare(who, text);
    if (a) {
      a.volume = U.clamp(G.settings.volume, 0, 1);
      const p = a.play(); if (p && p.catch) p.catch(() => { });
      this.cur = a;
      return a;
    }
    if (!('speechSynthesis' in window)) return null;
    try {
      const u = new SpeechSynthesisUtterance(text);
      const v = this.pickVoice(); if (v) u.voice = v;
      u.rate = who === 'Narrator' ? 0.92 : 0.97; u.pitch = 1; u.volume = G.settings.volume;
      speechSynthesis.speak(u);
    } catch (e) { }
    return null;
  },
  pause() { if (this.cur) this.cur.pause(); if ('speechSynthesis' in window) speechSynthesis.pause(); },
  resume() { if (this.cur && this.cur.currentTime > 0 && !this.cur.ended) { const p = this.cur.play(); if (p && p.catch) p.catch(() => { }); } if ('speechSynthesis' in window) speechSynthesis.resume(); },
  stop() {
    if (this.cur) { try { this.cur.pause(); } catch (e) { } this.cur = null; }
    if ('speechSynthesis' in window) speechSynthesis.cancel();
  }
};
