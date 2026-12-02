/* ============================================================
   UI: HUD, minimap, compass, crosshair, kill feed, subtitles,
   banners, menus, pause, defeat & results screens.
   ============================================================ */
'use strict';
const $ = id => document.getElementById(id);
const ICONS = {
  normal: '<svg viewBox="0 0 40 40"><line x1="6" y1="34" x2="32" y2="8" stroke="#e8d6a8" stroke-width="2.5"/><path d="M34 6 l-9 3 l6 6z" fill="#d8dce8"/><path d="M6 34 l2 -7 M6 34 l7 -2" stroke="#c84030" stroke-width="2.5"/></svg>',
  agni: '<svg viewBox="0 0 40 40"><path d="M20 4 C26 12 31 16 30 25 C29 32 24 36 20 36 C14 36 9 31 10 24 C11 18 15 17 15 11 C18 14 19 16 19 19 C22 15 21 9 20 4z" fill="#ff7a20"/><path d="M20 18 C24 22 25 25 24 29 C23 32 21 33 20 33 C17 33 15 30 16 27 C17 24 19 24 20 18z" fill="#ffe070"/></svg>',
  varuna: '<svg viewBox="0 0 40 40"><path d="M20 4 C26 14 31 20 31 26 A11 11 0 0 1 9 26 C9 20 14 14 20 4z" fill="#3aa8ff"/><path d="M14 26 A6 6 0 0 0 20 32" stroke="#d8f4ff" stroke-width="2.5" fill="none"/></svg>',
  vayu: '<svg viewBox="0 0 40 40" fill="none" stroke="#dff6ff" stroke-width="3" stroke-linecap="round"><path d="M4 14 H24 A5 5 0 1 0 19 9"/><path d="M4 21 H31 A5 5 0 1 1 26 26"/><path d="M4 28 H16"/></svg>',
  chakra: '<svg viewBox="0 0 40 40"><g fill="#ffcc40">' + Array.from({ length: 16 }, (_, i) => `<path transform="rotate(${i * 22.5} 20 20)" d="M18.5 2 L21.5 2 L20.8 7 L19.2 7z"/>`).join('') + '</g><circle cx="20" cy="20" r="13" fill="none" stroke="#ffcc40" stroke-width="3.5"/><circle cx="20" cy="20" r="7" fill="none" stroke="#ffe8a0" stroke-width="1.5"/><circle cx="20" cy="20" r="2.5" fill="#fff4c0"/></svg>'
};
const STAGES = ['Battlefield Preparation', 'Enter the Formation', 'The Defensive Ring', 'The Inner Formation', 'The Chakravyuha Core', 'Victory'];

const UI = {
  pops: [], dmgArcs: [],
  init() {
    // compass ticks
    const strip = $('compassStrip'); this.ticks = [];
    const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    for (let b = 0; b < 360; b += 15) { const s = document.createElement('span'); s.textContent = names[b] || '·'; s.className = names[b] ? (b % 90 === 0 ? 'c' : '') : 't'; strip.appendChild(s); this.ticks.push({ el: s, b }); }
    this.mm = $('minimap').getContext('2d');
    // 3D objective beacon
    const bt = U.canvasTex(64, 128, (g) => { const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,210,80,0)'); gr.addColorStop(1, 'rgba(255,200,60,0.85)'); g.fillStyle = gr; g.fillRect(26, 0, 12, 128); g.fillStyle = '#ffd860'; g.beginPath(); g.moveTo(32, 96); g.lineTo(46, 112); g.lineTo(32, 128); g.lineTo(18, 112); g.fill(); });
    this.beacon = new THREE.Sprite(new THREE.SpriteMaterial({ map: bt, depthTest: false, transparent: true, opacity: 0.85 }));
    this.beacon.center.set(0.5, 0); this.beacon.scale.set(1.2, 6, 1); this.beacon.renderOrder = 12; G.scene.add(this.beacon);
    // buttons
    document.querySelectorAll('[data-act]').forEach(b => {
      b.addEventListener('click', e => { e.stopPropagation(); Sfx.init(); Sfx.ui(); Main.action(b.dataset.act); });
      b.addEventListener('mouseenter', () => Sfx.uiHover());
    });
    document.querySelectorAll('.back').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); Sfx.ui(); Main.back(); }));
    $('skip').addEventListener('click', () => Cine.skip());
    $('pauseBtn').addEventListener('click', () => Main.pause());
    $('objectives').addEventListener('pointerdown', e => { if (G.isTouch) { e.stopPropagation(); $('objectives').classList.toggle('exp'); } });
    // settings bindings
    const S = G.settings;
    const bind = (id, key, num, cb) => { const el = $(id); if (el.type === 'checkbox') el.checked = S[key]; else el.value = S[key]; el.addEventListener('input', () => { S[key] = el.type === 'checkbox' ? el.checked : num ? parseFloat(el.value) : el.value; G.saveSettings(); cb && cb(); }); };
    bind('sSens', 'sens', true); bind('sVol', 'volume', true, () => Sfx.applyVolume()); bind('sMus', 'music', true, () => Sfx.applyVolume());
    bind('sAssist', 'aimAssist'); bind('sVoice', 'voice', false, () => { if (!S.voice) Voice.stop(); }); bind('sInvert', 'invertY'); bind('sQual', 'quality');
    this.showBest();
  },
  showBest() {
    let b = {}; try { b = JSON.parse(localStorage.getItem('chakravyuh_best') || '{}'); } catch (e) { }
    const parts = Object.entries(b).map(([k, v]) => `${k}: ${v}`);
    $('best').textContent = parts.length ? 'Best scores · ' + parts.join(' · ') : '';
  },
  hud(on) { $('hud').classList.toggle('hidden', !on); $('touch').classList.toggle('hidden', !(on && G.isTouch)); },
  show(id) { $(id).classList.remove('hidden'); },
  hideScreens() { for (const id of ['menu', 'controls', 'settings', 'pause', 'objPanel', 'defeat', 'results']) $(id).classList.add('hidden'); },
  flash(color, a) { const f = $('flash'); f.style.transition = 'none'; f.style.background = color; f.style.opacity = a; requestAnimationFrame(() => { f.style.transition = 'opacity .5s'; f.style.opacity = 0; }); },
  letterbox(on) { $('letterbox').classList.toggle('hidden', !on); document.body.classList.toggle('cine', on); if (on) this.hud(true); },
  subtitle(who, text) {
    const el = $('subtitle');
    if (!who || !G.settings.subtitles) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden'); $('subWho').textContent = who; $('subWho').className = who; $('subTxt').textContent = text;
  },
  prompt(label) {
    if (label === this._lastPrompt) return; this._lastPrompt = label;
    const p = $('prompt'); if (label) { p.textContent = label; p.classList.remove('hidden'); } else p.classList.add('hidden');
    const u = $('tUse'); if (!u) return;
    u.classList.toggle('hidden', !label);
    if (label) { const t = label.replace('[E] ', ''); $('tUseTxt').textContent = /bless/i.test(t) ? 'BLESSING' : /herb/i.test(t) ? 'HERB' : /drum/i.test(t) ? 'SUMMON' : 'USE'; }
  },
  toast(text, cls = '') {
    const t = document.createElement('div'); t.className = 'toast ' + cls; t.textContent = text;
    const c = $('toasts'); c.appendChild(t); while (c.children.length > 3) c.removeChild(c.firstChild);
    setTimeout(() => t.remove(), 2600);
  },
  feed(html, color) {
    const k = document.createElement('div'); k.className = 'kf'; k.innerHTML = html; if (color) k.style.color = color;
    const f = $('killfeed'); f.appendChild(k); while (f.children.length > 5) f.removeChild(f.firstChild);
    setTimeout(() => k.remove(), 6000);
  },
  combo(n) {
    const c = $('combo'); c.classList.remove('hidden'); c.innerHTML = `×${n}<small>${n >= 5 ? 'UNSTOPPABLE' : n >= 3 ? 'RAMPAGE' : 'DOUBLE KILL'}</small>`;
    clearTimeout(this._ct); this._ct = setTimeout(() => c.classList.add('hidden'), 2200);
  },
  stageBanner(n, name) {
    const b = $('banner'); b.classList.add('hidden'); void b.offsetWidth; b.classList.remove('hidden');
    b.querySelector('.b1').textContent = typeof n === 'number' ? `STAGE ${n}` : n;
    b.querySelector('.b2').textContent = name;
    $('stageName').textContent = typeof n === 'number' ? name : name;
    clearTimeout(this._bt); this._bt = setTimeout(() => b.classList.add('hidden'), 4000);
  },
  unlockBanner(def) {
    const u = $('unlock'); u.classList.add('hidden'); void u.offsetWidth; u.classList.remove('hidden');
    u.querySelector('.u1').textContent = def.name; u.querySelector('.u1').style.color = '#' + def.color.toString(16).padStart(6, '0');
    u.querySelector('.u2').textContent = `${def.label} · press ${def.key}`;
    clearTimeout(this._ut); this._ut = setTimeout(() => u.classList.add('hidden'), 5000);
  },
  popText(text, pos, color = '#fff', big) {
    const el = document.createElement('div'); el.className = 'pop' + (big ? ' big' : ''); el.textContent = text; el.style.color = color;
    $('popups').appendChild(el);
    this.pops.push({ el, pos: new THREE.Vector3(pos.x, pos.y, pos.z), t: 0, ox: U.rand(-20, 20) });
    if (this.pops.length > 24) { const p = this.pops.shift(); p.el.remove(); }
  },
  hitMarker(head) { const h = $('hitmark'); h.classList.toggle('head', !!head); h.classList.add('show'); clearTimeout(this._ht); this._ht = setTimeout(() => h.classList.remove('show'), 120); },
  hurt(amt, srcPos) {
    this.flash('rgba(160,0,0,1)', Math.min(0.35, amt / 40));
    if (!srcPos) return;
    const P = G.player;
    const ang = Math.atan2(srcPos.x - P.pos.x, srcPos.z - P.pos.z);
    const rel = -U.angDiff(P.camYaw, ang) * 180 / PI; // screen angle, 0 = ahead
    const a = document.createElement('div'); a.className = 'dmgArc'; a.style.transform = `rotate(${rel}deg)`;
    $('dmgdir').appendChild(a); setTimeout(() => a.style.opacity = 0, 400); setTimeout(() => a.remove(), 1300);
  },
  bossBar(b) { this.boss = b; $('bossbar').classList.toggle('hidden', !b); document.body.classList.toggle('boss', !!b); },
  renderObjectives() {
    const L = $('objList'); if (!L) return;
    let firstOpen = true;
    L.innerHTML = Mission.objs.map(o => { const cls = o.done ? 'done' : firstOpen ? (firstOpen = false, '') : 'rest'; return `<div class="ob ${cls}"><div class="ck"></div><div>${o.text}${o.need > 1 ? `<span class="pr">(${o.cur}/${o.need})</span>` : ''}</div></div>`; }).join('');
    const titles = { story: 'MISSION 1 · THE CHAKRAVYUHA', training: 'TRAINING ARENA', survival: 'CHAKRAVYUHA SURVIVAL', boss: 'BOSS BATTLE · JAYADRATHA' };
    document.querySelector('#objectives .oh').textContent = titles[G.mode] || '';
  },
  objPanel(on) {
    const p = $('objPanel');
    if (!on) { p.classList.add('hidden'); return; }
    $('opStages').innerHTML = G.mode === 'story' ? STAGES.map((s, i) => `<div class="stg ${i < Mission.stage ? 'done' : i === Mission.stage ? 'cur' : ''}">Stage ${i + 1} · ${s}${i < Mission.stage ? ' ✓' : ''}</div>`).join('') : `<div class="stg cur">${Mission.stageName}</div>`;
    $('opObjs').innerHTML = Mission.objs.map(o => `<div class="ob ${o.done ? 'done' : ''}"><div class="ck"></div><div>${o.text}${o.need > 1 ? ` <span class="pr">(${o.cur}/${o.need})</span>` : ''}</div></div>`).join('') || '<i>None</i>';
    $('opAllies').innerHTML = (Mission.allyTasks || []).map(a => `<div class="ally"><b>${a.who}</b> · ${a.task}<i>${a.st()}</i></div>`).join('');
    p.classList.remove('hidden');
  },
  refreshWeapons() {
    const W = $('weapons'), P = G.player; if (!P) return;
    if (!this._slots) {
      this._slots = {};
      for (const id of ARROW_ORDER) {
        const d = ARROWS[id], el = document.createElement('div'); el.className = 'wslot';
        el.innerHTML = `<span class="k">${d.key}</span><span class="ch"></span><span class="ic">${ICONS[id]}</span><div class="wn">${d.name}</div><div class="pips"></div><div class="cd"></div>`;
        el.addEventListener('pointerdown', e => { e.stopPropagation(); P.selectWeapon(id); });
        W.appendChild(el); this._slots[id] = el;
      }
    }
    for (const id of ARROW_ORDER) {
      const el = this._slots[id];
      el.classList.toggle('sel', P.weapon === id);
      el.classList.toggle('locked', id !== 'normal' && !P.astra[id].unlocked);
      const pips = el.querySelector('.pips');
      if (id === 'normal') pips.innerHTML = '<span style="font-size:13px;color:#e8d6a8">∞</span>';
      else if (id === 'chakra') pips.innerHTML = '';
      else pips.innerHTML = Array.from({ length: ARROWS[id].max }, (_, i) => `<i class="${i < P.astra[id].charges ? 'on' : ''}"></i>`).join('');
    }
  },

  /* ---------- per-frame ---------- */
  update(dt) {
    const P = G.player; if (!P) return;
    const cam = G.camera;
    // popups
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i]; p.t += dt;
      if (p.t > 1.1) { p.el.remove(); this.pops.splice(i, 1); continue; }
      const v = _v1.copy(p.pos); v.y += p.t * 1.2; v.project(cam);
      if (v.z > 1) { p.el.style.display = 'none'; continue; }
      p.el.style.display = '';
      p.el.style.left = ((v.x + 1) / 2 * G.viewW() + p.ox) + 'px'; p.el.style.top = ((1 - v.y) / 2 * G.viewH()) + 'px';
      p.el.style.opacity = 1 - Math.max(0, p.t - 0.6) / 0.5;
    }
    if (G.state !== 'playing' && G.state !== 'cinematic') { this.beacon.visible = false; return; }
    // vitals
    $('hpFill').style.width = (P.hp / P.maxHp * 100) + '%'; $('hpTxt').textContent = Math.ceil(P.hp);
    $('stFill').style.width = P.stamina + '%';
    $('vignette').style.opacity = P.hp < 35 ? (0.4 + Math.sin(G.time * 5) * 0.2) * (1 - P.hp / 35) + 0.2 : 0;
    $('scoreTxt').textContent = G.stats.score; $('killTxt').textContent = G.stats.kills;
    $('sunTimer').style.display = Mission.timerOn ? '' : 'none';
    if (Mission.timerOn) { $('sunTxt').textContent = U.fmtTime(Mission.timer); $('sunTxt').style.color = Mission.timer < 300 ? '#ff6a4a' : ''; }
    if (G.mode === 'survival') $('stageName').textContent = 'Survival · Wave ' + Mission.wave;
    // crosshair
    const ch = $('crosshair');
    ch.style.opacity = P.aimAmt > 0.3 ? 1 : 0.55;
    ch.classList.toggle('enemy', !!(P.aimTarget && P.aimTarget.team === 'kaurava'));
    const spread = 22 + Math.min(14, Math.hypot(P.vel.x, P.vel.z) * 2) * (1 - P.aimAmt * 0.7) - (P.drawing ? P.draw * 8 : 0);
    $('chRing').setAttribute('r', spread);
    const circ = 2 * PI * 22;
    $('chDraw').setAttribute('stroke-dashoffset', circ * (1 - (P.drawing ? P.draw : 0)));
    const wc = P.weapon === 'normal' ? '#ffd060' : '#' + ARROWS[P.weapon].color.toString(16).padStart(6, '0');
    $('chDraw').setAttribute('stroke', wc);
    // selected astra badge beside the crosshair
    if (P.weapon !== this._badgeW) { this._badgeW = P.weapon; const b = $('astraBadge'); b.innerHTML = P.weapon === 'normal' ? '' : ICONS[P.weapon] + '<span>' + ARROWS[P.weapon].name + '</span>'; b.style.display = P.weapon === 'normal' ? 'none' : ''; b.style.color = '#' + ARROWS[P.weapon].color.toString(16).padStart(6, '0'); }
    // awareness indicator
    let aw = 0;
    for (const u of G.units) if (u.alive && u.team === 'kaurava' && !u.isStructure && u.pos.distanceTo(P.pos) < 50) aw = Math.max(aw, u.state === 'combat' ? 1 : u.alert || 0);
    const ae = $('aware'); ae.className = aw >= 1 ? 'det' : aw > 0.25 ? 'sus' : '';
    $('awareTxt').textContent = aw >= 1 ? 'DETECTED' : aw > 0.25 ? 'SUSPICIOUS' : P.crouch ? 'HIDDEN · STEALTH' : 'HIDDEN';
    // weapon cooldowns
    if (this._slots) for (const id of ['agni', 'varuna', 'vayu', 'chakra']) {
      const el = this._slots[id], a = P.astra[id];
      let p = 0;
      if (id === 'chakra') { p = P.chakraOut ? 1 : P.chakraCd > 0 ? P.chakraCd / ARROWS.chakra.cd : 0; el.querySelector('.ch').textContent = P.chakraOut ? '↺' : P.chakraCd > 0 ? Math.ceil(P.chakraCd) : ''; }
      else { p = a.charges < 1 ? 1 - a.t / ARROWS[id].regen : 0; if (a.charges !== el._c) { el._c = a.charges; this.refreshWeapons(); } }
      el.querySelector('.cd').style.setProperty('--p', (p * 100).toFixed(1) + '%');
    }
    // boss bar
    if (this.boss) {
      $('bossFill').style.width = Math.max(0, this.boss.hp / this.boss.maxHp * 100) + '%';
      $('bossState').textContent = this.boss.invuln ? '◈ DIVINE SHIELD: defeat his guardians' : this.boss.phase >= 3 ? 'ENRAGED · the sun is veiled' : '';
    }
    this.compass(); this.minimap();
  },
  compass() {
    const P = G.player, heading = ((PI - P.camYaw) * 180 / PI % 360 + 360) % 360;
    for (const t of this.ticks) {
      let off = t.b - heading; off = ((off + 540) % 360) - 180;
      if (Math.abs(off) > 92) { t.el.style.display = 'none'; continue; }
      t.el.style.display = ''; t.el.style.left = (210 + off * 2.2) + 'px';
    }
    const m = Mission.marker(), cm = $('compassMark');
    if (m && G.state === 'playing') {
      const tb = ((PI - Math.atan2(m.x - P.pos.x, m.z - P.pos.z)) * 180 / PI % 360 + 360) % 360;
      let off = ((tb - heading + 540) % 360) - 180; off = U.clamp(off, -92, 92);
      cm.style.display = ''; cm.style.left = (210 + off * 2.2) + 'px';
      const d = U.dist2D(m, P.pos);
      cm.textContent = '◆ ' + Math.round(d) + 'm';
      this.beacon.visible = d > 6; this.beacon.position.set(m.x, (m.y || World.heightAt(m.x, m.z)) + 2.5, m.z);
      this.beacon.scale.set(1.2 + d * 0.02, 6 + d * 0.08, 1);
    } else { cm.style.display = 'none'; this.beacon.visible = false; }
  },
  minimap() {
    const g = this.mm, P = G.player, S = 200, C = S / 2, sc = 100 / 75; // 75 m radius
    const yaw = P.camYaw, cy = Math.cos(yaw), sy = Math.sin(yaw);
    const tx = (x, z) => { const dx = x - P.pos.x, dz = z - P.pos.z; return [C + (-dx * cy + dz * sy) * sc, C - (dx * sy + dz * cy) * sc]; };
    g.clearRect(0, 0, S, S);
    g.save(); g.beginPath(); g.arc(C, C, C, 0, TAU); g.clip();
    g.fillStyle = 'rgba(70,46,24,0.85)'; g.fillRect(0, 0, S, S);
    // path
    g.strokeStyle = 'rgba(40,24,12,0.8)'; g.lineWidth = 4; g.beginPath();
    World.path.forEach((p, i) => { const [x, y] = tx(p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
    // rings
    const [ox, oy] = tx(0, 0);
    World.RINGS.forEach((r, i) => {
      const gate = World.gates[i], hw = (World.GATE_HW + 1) / r.R;
      // screen angle of the world angle a: world point (sin a, cos a) -> screen
      const sa = a => { const [x, y] = tx(Math.sin(a) * r.R, Math.cos(a) * r.R); return Math.atan2(y - oy, x - ox); };
      g.strokeStyle = '#c8302a'; g.lineWidth = 3.5;
      g.beginPath();
      const N = 90; let started = false;
      for (let k = 0; k <= N; k++) {
        const a = r.gate + hw + (TAU - 2 * hw) * k / N; const [x, y] = tx(Math.sin(a) * r.R, Math.cos(a) * r.R);
        started ? g.lineTo(x, y) : (g.moveTo(x, y), started = true);
      }
      g.stroke();
      const [gx, gy] = tx(Math.sin(r.gate) * r.R, Math.cos(r.gate) * r.R);
      g.fillStyle = gate.open ? '#60e070' : '#ffb030'; g.beginPath(); g.arc(gx, gy, 4, 0, TAU); g.fill();
    });
    // camp
    const [cx, cyy] = tx(World.campPos.x, World.campPos.z); g.fillStyle = '#e08a20'; g.fillRect(cx - 4, cyy - 4, 8, 8);
    // units
    for (const u of G.units) {
      if (!u.alive) continue;
      const d = U.dist2D(u.pos, P.pos); if (d > 80) continue;
      const [x, y] = tx(u.pos.x, u.pos.z);
      if (u.team === 'pandava') { g.fillStyle = '#5ab0ff'; g.beginPath(); g.arc(x, y, 3.5, 0, TAU); g.fill(); }
      else if (u.isStructure) { if (u.team === 'kaurava') { g.fillStyle = '#ffcf40'; g.fillRect(x - 3.5, y - 3.5, 7, 7); } }
      else if (u.state === 'combat' || u.state === 'suspicious' || d < 30) { g.fillStyle = u.isBoss ? '#ff00ff' : u.state === 'combat' ? '#ff3020' : '#ff9a70'; g.beginPath(); g.arc(x, y, u.isBoss ? 6 : 3, 0, TAU); g.fill(); }
    }
    if (G.chariot) { const [x, y] = tx(G.chariot.pos.x, G.chariot.pos.z); g.fillStyle = '#ffd060'; g.strokeStyle = '#000'; g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill(); g.stroke(); }
    for (const h of Mission.herbs || []) if (!h.taken) { const [x, y] = tx(h.pos.x, h.pos.z); g.fillStyle = '#50ff80'; g.fillRect(x - 2, y - 2, 4, 4); }
    g.restore();
    // objective marker (clamped)
    const m = Mission.marker();
    if (m) {
      let [x, y] = tx(m.x, m.z); const dx = x - C, dy = y - C, d = Math.hypot(dx, dy);
      if (d > C - 8) { x = C + dx / d * (C - 8); y = C + dy / d * (C - 8); }
      g.fillStyle = '#ffd040'; g.strokeStyle = '#000'; g.beginPath(); g.moveTo(x, y - 7); g.lineTo(x + 5, y); g.lineTo(x, y + 7); g.lineTo(x - 5, y); g.closePath(); g.fill(); g.stroke();
    }
    // view cone + player arrow
    g.fillStyle = 'rgba(255,240,200,0.12)'; g.beginPath(); g.moveTo(C, C); g.arc(C, C, 70, -PI / 2 - 0.5, -PI / 2 + 0.5); g.fill();
    const rel = U.angDiff(P.camYaw, P.yaw);
    g.save(); g.translate(C, C); g.rotate(-rel);
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.beginPath(); g.moveTo(0, -8); g.lineTo(6, 6); g.lineTo(0, 3); g.lineTo(-6, 6); g.closePath(); g.fill(); g.stroke();
    g.restore();
    // north marker position
    const nA = Math.atan2(...(() => { const [x, y] = tx(P.pos.x, P.pos.z - 10); return [x - C, -(y - C)]; })());
    const n = $('mapN'); n.style.left = (105 + Math.sin(nA) * 98) + 'px'; n.style.top = (98 - Math.cos(nA) * 98) + 'px';
  },

  defeat(title) {
    this.hideScreens(); $('defTitle').textContent = title; this.show('defeat');
    $('defeat').querySelector('[data-act=respawn]').style.display = Mission.timer <= 0 && Mission.timerOn ? 'none' : '';
    Input.unlock();
  },
  results(win, survival) {
    const S = G.stats; Input.unlock();
    this.hideScreens(); this.hud(false);
    const acc = S.shots ? Math.round(S.hits / S.shots * 100) : 0;
    let stars = win ? 1 : 0;
    if (win && S.deaths === 0) stars++;
    if (win && (acc >= 45 || S.maxCombo >= 4)) stars++;
    if (survival) stars = Mission.wave >= 8 ? 3 : Mission.wave >= 5 ? 2 : Mission.wave >= 3 ? 1 : 0;
    const titles = ['Warrior', 'Partha', 'Dhananjaya', 'Savyasachi'];
    const head = survival ? 'THE WHEEL CLOSES' : win ? (G.mode === 'boss' ? 'JAYADRATHA SLAIN' : 'CHAKRAVYUHA BROKEN') : 'MISSION FAILED';
    const sub = survival ? `You held the core for ${Mission.wave - 1} waves` : win ? 'Mission complete · The vow is fulfilled' : '';
    $('resHead').innerHTML = `<div class="t">${head}</div><div class="s">${sub}</div>`;
    $('resStars').innerHTML = [0, 1, 2].map(i => `<span class="${i < stars ? '' : 'off'}">★</span>`).join('') + `<div style="font-size:16px;letter-spacing:4px;color:#e8c27a">RANK · ${titles[stars].toUpperCase()}</div>`;
    const cells = [['Score', S.score], ['Kauravas defeated', S.kills], ['Headshots', S.headshots], ['Accuracy', acc + '%'],
      ['Astras invoked', S.astras], ['Best combo', '×' + S.maxCombo], ['Time', U.fmtTime(S.time)], ['Damage taken', Math.round(S.dmgTaken)]];
    $('resGrid').innerHTML = cells.map(([k, v]) => `<div><b>${v}</b><span>${k}</span></div>`).join('');
    const punya = Math.round(S.score / 10);
    $('resRewards').innerHTML = `Rewards: <b>+${punya} Punya</b> · <b>Gandiva Mastery +${stars}</b>${stars === 3 ? ' · Title unlocked: <b>Savyasachi</b>' : ''}${win && G.mode === 'story' ? ' · <b>Boss Battle & Survival records</b> now tracked' : ''}`;
    let b = {}; try { b = JSON.parse(localStorage.getItem('chakravyuh_best') || '{}'); } catch (e) { }
    const key = { story: 'Story', training: 'Training', survival: 'Survival', boss: 'Boss' }[G.mode];
    if (!b[key] || S.score > b[key]) { b[key] = S.score; try { localStorage.setItem('chakravyuh_best', JSON.stringify(b)); } catch (e) { } }
    this.show('results'); this.showBest();
  }
};
