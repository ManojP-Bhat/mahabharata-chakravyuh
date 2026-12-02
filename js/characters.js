/* ============================================================
   CHARACTERS: procedural rigged humanoids + animation system.
   Arjuna (Gandiva), Krishna, Bhima, Kaurava warriors...
   ============================================================ */
'use strict';
const Mats = {};
// stylized warm rim light on every character material
function rimify(m) {
  m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float rimF = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.6);
      totalEmissiveRadiance += vec3(1.0, 0.84, 0.62) * rimF * 0.32;`);
  };
  m.customProgramCacheKey = () => 'rim';
  return m;
}
function M(key, color, o = {}) {
  if (!Mats[key]) Mats[key] = rimify(new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.7, metalness: 0 }, o)));
  return Mats[key];
}
const GOLD = () => M('gold', 0xe0b048, { metalness: 0.9, roughness: 0.26, emissive: 0x3a2200, emissiveIntensity: 0.3 });
const GEO = {};
function lathe(key, pts, seg = 18, p0 = 0, pl = TAU) {
  if (!GEO[key]) GEO[key] = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg, p0, pl);
  return GEO[key];
}
function geo(key, fn) { return GEO[key] || (GEO[key] = fn()); }

function mesh(geo, mat, parent, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  m.castShadow = true; parent.add(m); return m;
}

const Chars = {
  /* Build a humanoid rig. opts: skin, dhoti, top(armor color or null for bare), trim, hair, crown, helmet, plume,
     weapon('gandiva','bow','sword','spear','mace','none'), shield, scale, bulk, beard, feather, garland, scarf, bun */
  build(o) {
    const root = new THREE.Group();
    const J = {}; // joints
    const skin = M('skin' + o.skin, o.skin, { roughness: 0.55 });
    const cloth = M('cloth' + o.dhoti, o.dhoti, { roughness: 0.82 });
    const clothDk = M('clothdk' + o.dhoti, new THREE.Color(o.dhoti).multiplyScalar(0.72).getHex(), { roughness: 0.85 });
    const trim = o.trim ? M('trim' + o.trim, o.trim, { metalness: 0.7, roughness: 0.35 }) : GOLD();
    const armor = o.top ? M('arm' + o.top, o.top, { metalness: o.armorMetal != null ? o.armorMetal : 0.7, roughness: 0.35 }) : null;
    const bulk = o.bulk || 1;
    const body = new THREE.Group(); root.add(body); J.body = body;
    const hips = new THREE.Group(); hips.position.y = 0.98; body.add(hips); J.hips = hips;
    // ---- dhoti: flared, pleated, bordered ----
    const dh = mesh(lathe('dhoti', [[0, .09], [.165, .09], [.18, .03], [.2, -.08], [.23, -.2], [.255, -.31], [.262, -.36], [0, -.36]], 20), cloth, hips, 0, 0, 0);
    dh.scale.set(bulk, 1, bulk * 0.86);
    const bd = mesh(geo('dhB', () => new THREE.TorusGeometry(.26, .014, 5, 28)), trim, hips, 0, -.352, 0, PI / 2); bd.scale.set(bulk, bulk * .86, 1);
    for (let i = -1; i <= 1; i++) mesh(geo('pleat', () => new THREE.BoxGeometry(.035, .4, .02)), clothDk, hips, i * .045, -.15, .2 * bulk * .9 + Math.abs(i) * -.012, -.07, 0, i * .05);
    const sashM = M('sash' + (o.sash || o.trim || 0xd4a63c), o.sash || 0xc0902a, { roughness: .6, metalness: o.sash ? 0 : .5 });
    const wb = mesh(geo('waist', () => new THREE.TorusGeometry(.172, .028, 6, 24)), sashM, hips, 0, .06, 0, PI / 2); wb.scale.set(bulk, bulk * .86, 1);
    mesh(geo('knot', () => new THREE.BoxGeometry(.05, .2, .015)), sashM, hips, .1 * bulk, -.06, .14 * bulk, .1, .5, .15);
    mesh(geo('knot2', () => new THREE.BoxGeometry(.045, .26, .015)), sashM, hips, .12 * bulk, -.09, .12 * bulk, .05, .6, .3);
    const spine = new THREE.Group(); spine.position.y = 0.1; hips.add(spine); J.spine = spine;
    const chest = new THREE.Group(); chest.position.y = 0.22; spine.add(chest); J.chest = chest;
    // ---- sculpted torso ----
    const torsoM = armor && o.fullArmor ? armor : skin;
    const tor = mesh(lathe('torso', [[0, -.27], [.138, -.27], [.133, -.18], [.142, -.06], [.168, .06], [.193, .16], [.19, .24], [.152, .305], [.075, .345], [0, .35]], 22), torsoM, chest, 0, 0, 0);
    tor.scale.set(1.05 * bulk, 1, 0.74 * bulk);
    if (!o.fullArmor) {
      for (const sx of [-1, 1]) { const pec = mesh(geo('pec', () => new THREE.SphereGeometry(.085, 14, 10)), torsoM, chest, sx * .075 * bulk, .14, .095 * bulk); pec.scale.set(1.15, .7, .55); }
    }
    if (armor) {
      const pl = mesh(lathe('plate', [[.148, -.04], [.176, .06], [.2, .16], [.197, .24], [.16, .3]], 18, -PI * .42, PI * .84), armor, chest, 0, 0, 0);
      pl.scale.set(1.06 * bulk, 1, .78 * bulk);
      const ring = mesh(geo('plring', () => new THREE.TorusGeometry(.2, .012, 5, 24, PI * .9)), trim, chest, 0, .2, 0, PI / 2, 0, PI * .05); ring.scale.set(1.06 * bulk, .78 * bulk, 1); ring.rotation.z = PI * .05;
      mesh(geo('medal', () => new THREE.CylinderGeometry(.045, .045, .015, 18)), trim, chest, 0, .13, .152 * bulk, PI / 2);
      mesh(geo('medalg', () => new THREE.OctahedronGeometry(.018)), M('gemR', 0xd01030, { emissive: 0xd01030, emissiveIntensity: .8 }), chest, 0, .13, .162 * bulk);
    }
    // angavastram — the sacred upper cloth draped across the chest
    if (o.scarf) {
      const sc = M('scarf' + o.scarf, o.scarf, { roughness: .75, side: THREE.DoubleSide });
      const sg = mesh(geo('scarf', () => new THREE.TorusGeometry(.215, .032, 6, 26)), sc, chest, 0, .05, 0, PI / 2, 0, 0);
      sg.scale.set(1.04 * bulk, .78 * bulk, 1); sg.rotation.set(PI / 2 + .05, .62, 0);
      const tail = mesh(geo('scarfT', () => new THREE.BoxGeometry(.08, .42, .012)), sc, chest, -.12 * bulk, -.05, -.15 * bulk, .15, .4, -.25);
    }
    if (o.garland) {
      const g = mesh(geo('garl', () => new THREE.TorusGeometry(.2, .028, 6, 22)), M('garland', o.garland, { roughness: 0.6 }), chest, 0, .08, .02, PI / 2 - 0.55);
      g.scale.set(bulk, 1.4 * bulk, 1);
    }
    mesh(geo('neckl', () => new THREE.TorusGeometry(.105, .016, 6, 18)), GOLD(), chest, 0, .27, .025, PI / 2 - 0.3);
    // ---- neck & head ----
    const neck = new THREE.Group(); neck.position.y = 0.3; chest.add(neck); J.neck = neck;
    mesh(lathe('neck', [[0, -.04], [.065, -.04], [.055, .04], [.052, .1], [0, .1]], 12), skin, neck, 0, 0, 0);
    const head = new THREE.Group(); head.position.y = 0.16; neck.add(head); J.head = head;
    const sk = mesh(geo('skull', () => new THREE.SphereGeometry(.11, 22, 18)), skin, head, 0, .01, -.005); sk.scale.set(.9, 1.06, 1);
    const jaw = mesh(geo('jaw', () => new THREE.SphereGeometry(.085, 18, 12)), skin, head, 0, -.045, .022); jaw.scale.set(1, .82, 1);
    const nose = mesh(geo('nose', () => new THREE.SphereGeometry(.02, 10, 8)), skin, head, 0, -.008, .108); nose.scale.set(.8, 1.1, 1.2);
    for (const sx of [-1, 1]) { const ear = mesh(geo('ear', () => new THREE.SphereGeometry(.024, 10, 8)), skin, head, sx * .1, 0, -.005); ear.scale.set(.45, 1, .75); }
    const eyeW = M('eyeW', 0xf4efe6, { roughness: .3 }), eyeP = M('eye', 0x1a0e06, { roughness: .15 });
    const browM = M('brow' + (o.hair || 0x1a1008), o.hair || 0x1a1008, { roughness: .9 });
    J.eyes = [];
    for (const sx of [-1, 1]) {
      const eg = new THREE.Group(); eg.position.set(sx * .038, .022, .092); head.add(eg);
      const w = mesh(geo('eyew', () => new THREE.SphereGeometry(.017, 10, 8)), eyeW, eg, 0, 0, 0); w.scale.set(1.2, .8, .6);
      mesh(geo('eyep', () => new THREE.SphereGeometry(.0095, 8, 6)), eyeP, eg, 0, 0, .009);
      J.eyes.push(eg);
      mesh(geo('brow', () => new THREE.BoxGeometry(.04, .008, .012)), browM, head, sx * .038, .05, .1, 0, 0, -sx * .12);
    }
    J.mouth = mesh(geo('lip', () => new THREE.BoxGeometry(.034, .008, .012)), M('lip', 0x7a3a30, { roughness: .5 }), head, 0, -.052, .1);
    if (o.tilak) mesh(geo('tilak', () => new THREE.PlaneGeometry(0.01, 0.045)), M('tilak' + o.tilak, o.tilak, { emissive: o.tilak, emissiveIntensity: 0.5 }), head, 0, .072, .104);
    if (o.beard) {
      const bm = M('hair' + o.hair, o.hair || 0x111111, { roughness: .9 });
      const b = mesh(geo('beard', () => new THREE.SphereGeometry(.08, 14, 10, 0, TAU, PI * .45, PI * .55)), bm, head, 0, -.04, .03); b.scale.set(1.05, 1.1, 1);
      mesh(geo('mous', () => new THREE.BoxGeometry(.06, .012, .016)), bm, head, 0, -.035, .105);
    }
    if (o.hair) {
      const hairM = M('hair' + o.hair, o.hair, { roughness: 0.75 });
      const cap = mesh(geo('hcap', () => new THREE.SphereGeometry(.118, 20, 12, 0, TAU, 0, PI * .42)), hairM, head, 0, .022, -.012); cap.scale.set(.95, 1.1, 1.04);
      const back = mesh(geo('hback', () => new THREE.SphereGeometry(.116, 16, 12, PI * .55, PI * .9, PI * .25, PI * .5)), hairM, head, 0, 0, -.01); back.scale.set(.96, 1.08, 1.04);
      if (o.bun !== false) mesh(geo('bun', () => new THREE.SphereGeometry(.05, 14, 10)), hairM, head, 0, .1, -.07);
      if (o.longHair) {
        const l = mesh(lathe('locks', [[0, 0], [.05, -.02], [.06, -.12], [.045, -.24], [.02, -.32], [0, -.33]], 12), hairM, head, 0, -.04, -.085, .25);
        l.scale.set(1.5, 1, .8); J.hairTail = l;
      }
    }
    if (o.crown) {
      const cr = new THREE.Group(); cr.position.y = 0.085; head.add(cr);
      mesh(lathe('crownB', [[.1, -.02], [.112, .02], [.104, .055], [0, .055]], 20), GOLD(), cr, 0, 0, 0);
      const tall = o.crown === 'tall';
      mesh(lathe(tall ? 'kiritT' : 'kiritS', tall ? [[.075, .05], [.07, .1], [.045, .16], [.03, .2], [.012, .24], [0, .25]] : [[.07, .05], [.06, .09], [.035, .13], [0, .15]], 16), GOLD(), cr, 0, 0, -.012);
      for (let i = 0; i < 5; i++) { const ang = -0.9 + i * 0.45; mesh(geo('cspike', () => new THREE.ConeGeometry(0.018, 0.07, 6)), GOLD(), cr, Math.sin(ang) * 0.108, 0.075, Math.cos(ang) * 0.108); }
      mesh(geo('cgem', () => new THREE.OctahedronGeometry(0.02)), M('gem' + (o.gem || 0xd01030), o.gem || 0xd01030, { emissive: o.gem || 0xd01030, emissiveIntensity: 0.9, metalness: 0.3, roughness: 0.2 }), cr, 0, 0.025, 0.113);
      if (o.feather) {
        const f = mesh(new THREE.PlaneGeometry(0.12, 0.42), new THREE.MeshStandardMaterial({ map: Chars.featherTex(), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, emissive: 0x103020, emissiveIntensity: 0.3 }), cr, 0.04, 0.3, -0.03, -0.1, 0, -0.3);
        f.castShadow = false;
      }
    }
    if (o.helmet) {
      const hm = M('helm' + o.helmet, o.helmet, { metalness: 0.8, roughness: 0.3 });
      mesh(lathe('helm', [[.128, -.04], [.132, .02], [.125, .08], [.095, .14], [.05, .19], [.02, .25], [0, .27]], 18), hm, head, 0, .02, -.005);
      mesh(geo('helmrim', () => new THREE.TorusGeometry(.13, .012, 5, 22)), GOLD(), head, 0, -.015, -.005, PI / 2);
      mesh(geo('nasal', () => new THREE.BoxGeometry(.016, .07, .012)), hm, head, 0, .02, .126);
      if (o.plume) { const p = mesh(geo('plume', () => new THREE.ConeGeometry(0.045, 0.32, 8)), M('plume' + o.plume, o.plume, { roughness: .9 }), head, 0, 0.28, -0.07, -0.95); p.castShadow = false; }
    }
    // ---- arms ----
    const UA = lathe('uarm', [[0, .02], [.05, .01], [.06, -.06], [.058, -.16], [.046, -.27], [.042, -.3], [0, -.31]], 14);
    const FA = lathe('farm', [[0, .01], [.042, 0], [.05, -.06], [.042, -.18], [.031, -.26], [0, -.27]], 14);
    const brM = o.bracer ? M('br' + o.bracer, o.bracer, { metalness: 0.75, roughness: 0.35 }) : M('leather', 0x5a361e, { roughness: .6 });
    const arm = (side) => {
      const s = side === 'L' ? 1 : -1;
      const sh = new THREE.Group(); sh.position.set(s * 0.215 * bulk, 0.18, 0); chest.add(sh); J['shoulder' + side] = sh;
      mesh(geo('delt', () => new THREE.SphereGeometry(.064, 14, 10)), skin, sh, 0, -.01, 0).scale.set(bulk, bulk, bulk);
      if (armor || o.shoulderPads) { const sp = mesh(geo('spad', () => new THREE.SphereGeometry(.078, 14, 8, 0, TAU, 0, PI / 2)), armor || GOLD(), sh, s * .012, .008, 0, 0, 0, -s * 0.35); sp.scale.set(bulk, bulk * .8, bulk); }
      mesh(UA, skin, sh, 0, 0, 0).scale.set(bulk, 1, bulk);
      mesh(geo('armlet', () => new THREE.TorusGeometry(.058, .011, 6, 16)), GOLD(), sh, 0, -.09, 0, PI / 2).scale.set(bulk, bulk, 1);
      const el = new THREE.Group(); el.position.y = -0.3; sh.add(el); J['elbow' + side] = el;
      mesh(FA, skin, el, 0, 0, 0).scale.set(bulk, 1, bulk);
      mesh(lathe('bracer', [[.046, -.06], [.051, -.12], [.043, -.22], [.04, -.24]], 14), brM, el, 0, 0, 0).scale.set(bulk, 1, bulk);
      const hand = new THREE.Group(); hand.position.y = -0.27; el.add(hand); J['hand' + side] = hand;
      const palm = mesh(geo('palm', () => new THREE.SphereGeometry(.04, 12, 10)), skin, hand, 0, -.03, 0); palm.scale.set(.8, 1.15, .62);
      mesh(geo('thumb', () => new THREE.CapsuleGeometry(.012, .03, 3, 6)), skin, hand, -s * .028, -.025, .02, .4, 0, s * .5);
    };
    arm('L'); arm('R');
    // ---- legs ----
    const TH = lathe('thigh', [[0, .02], [.082, .0], [.09, -.09], [.08, -.28], [.06, -.41], [0, -.44]], 14);
    const SH = lathe('shin', [[0, .01], [.056, 0], [.064, -.09], [.054, -.25], [.038, -.38], [.034, -.42], [0, -.43]], 14);
    const grM = o.greave ? M('gr' + o.greave, o.greave, { metalness: 0.75, roughness: 0.35 }) : M('leather', 0x5a361e, { roughness: .6 });
    const leg = (side) => {
      const s = side === 'L' ? 1 : -1;
      const th = new THREE.Group(); th.position.set(s * 0.1 * bulk, -0.06, 0); hips.add(th); J['thigh' + side] = th;
      mesh(TH, o.pants ? cloth : skin, th, 0, 0, 0).scale.set(bulk, 1, bulk);
      const kn = new THREE.Group(); kn.position.y = -0.43; th.add(kn); J['knee' + side] = kn;
      mesh(SH, skin, kn, 0, 0, 0).scale.set(bulk, 1, bulk);
      if (o.greave) mesh(lathe('greave', [[.062, -.08], [.066, -.15], [.052, -.3], [.046, -.33]], 14), grM, kn, 0, 0, .004).scale.set(bulk, 1, bulk);
      const ft = mesh(geo('foot', () => new THREE.SphereGeometry(.05, 12, 8)), skin, kn, 0, -.425, .045); ft.scale.set(.85, .55, 2.0);
      mesh(geo('sandal', () => new THREE.BoxGeometry(.085, .015, .2)), M('sandal', 0x4a2a16), kn, 0, -.447, .045);
      mesh(geo('anklet', () => new THREE.TorusGeometry(.04, .008, 5, 14)), GOLD(), kn, 0, -.385, 0, PI / 2);
    };
    leg('L'); leg('R');
    // quiver on the back (Arjuna's akshaya tunira)
    if (o.quiver) {
      const q = new THREE.Group(); q.position.set(-0.08, 0.02, -0.2); q.rotation.set(-0.15, 0, -0.45); chest.add(q);
      mesh(new THREE.CylinderGeometry(0.07, 0.055, 0.55, 10), M('quiver', 0x5a2a12, { roughness: 0.6 }), q, 0, 0, 0);
      for (const y of [-0.22, 0, 0.22]) mesh(new THREE.TorusGeometry(0.068, 0.012, 5, 14), GOLD(), q, 0, y, 0, PI / 2);
      for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; mesh(new THREE.ConeGeometry(0.018, 0.12, 3), M('fletchQ', i % 2 ? 0xd02a1a : 0xf0e0c0, { side: THREE.DoubleSide }), q, Math.cos(a) * 0.035, 0.34, Math.sin(a) * 0.035, PI); }
      mesh(new THREE.TorusGeometry(0.2, 0.012, 4, 16, PI * 0.9), M('strap', 0x3a1a0a), chest, 0, 0.02, 0, 0, PI / 2, 0.7);
    }
    // weapons
    const W = {};
    if (o.weapon === 'gandiva') W.bow = Chars.gandiva(J.handL);
    else if (o.weapon === 'bow') W.bow = Chars.simpleBow(J.handL);
    else if (o.weapon === 'sword') { const g = new THREE.Group(); g.position.y = -0.05; g.rotation.x = PI / 2; J.handR.add(g); mesh(new THREE.BoxGeometry(0.05, 0.85, 0.012), M('steel', 0xc8ccd4, { metalness: 0.95, roughness: 0.2 }), g, 0, 0.5, 0); mesh(new THREE.BoxGeometry(0.2, 0.03, 0.05), GOLD(), g, 0, 0.07, 0); mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.14), M('leather', 0x4a2e1a), g, 0, 0, 0); W.blade = g; }
    else if (o.weapon === 'spear') { const g = new THREE.Group(); g.position.y = -0.05; g.rotation.x = PI / 2; J.handR.add(g); mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.4, 5), M('shaft', 0x5a3e24), g, 0, 0.3, 0); mesh(new THREE.ConeGeometry(0.045, 0.3, 5), M('steel', 0xc8ccd4, { metalness: 0.95, roughness: 0.2 }), g, 0, 1.6, 0); W.blade = g; }
    else if (o.weapon === 'mace') { const g = new THREE.Group(); g.position.y = -0.05; g.rotation.x = PI / 2; J.handR.add(g); mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.9, 6), GOLD(), g, 0, 0.35, 0); const hd = mesh(new THREE.SphereGeometry(0.2, 12, 10), GOLD(), g, 0, 0.88, 0); for (let i = 0; i < 8; i++) mesh(new THREE.TorusGeometry(0.2, 0.02, 4, 12), M('maceband', 0x8a6020, { metalness: 0.8 }), g, 0, 0.88, 0, 0, i * PI / 8, PI / 2); W.blade = g; }
    if (o.shield) {
      const sg = new THREE.Group(); sg.position.set(0, -0.12, 0.1); J.elbowL.add(sg);
      mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 18), M('shield' + o.shield, o.shield, { roughness: 0.6, metalness: 0.2 }), sg, 0, 0, 0, PI / 2, 0, 0);
      mesh(new THREE.TorusGeometry(0.41, 0.025, 5, 24), GOLD(), sg, 0, 0, 0.03);
      mesh(new THREE.SphereGeometry(0.09, 10, 6, 0, TAU, 0, PI / 2), GOLD(), sg, 0, 0, 0.03, PI / 2, 0, 0);
      W.shield = sg;
    }
    root.scale.setScalar(o.scale || 1);
    root.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = false; } });
    const rig = { root, J, W, o, phase: Math.random() * 10, blinkT: 2, cur: {}, tint: null, talkT: 0 };
    // store bind rotations
    for (const k in J) if (J[k].rotation) rig.cur[k] = { x: 0, y: 0, z: 0 };
    rig.hipsY = 0.98;
    // collect materials for tinting (burn / slow / hit flash)
    rig.meshes = []; root.traverse(c => { if (c.isMesh) rig.meshes.push(c); });
    return rig;
  },

  featherTex() {
    if (this._ft) return this._ft;
    this._ft = U.canvasTex(64, 220, (g, w, h) => {
      g.strokeStyle = '#3a6a30'; g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 10); g.stroke();
      for (let y = 20; y < h - 10; y += 3) { g.strokeStyle = `rgba(40,${120 + (y % 40)},70,0.9)`; g.beginPath(); g.moveTo(w / 2, y); g.lineTo(w / 2 - 22 * Math.sin(y / h * PI), y - 8); g.moveTo(w / 2, y); g.lineTo(w / 2 + 22 * Math.sin(y / h * PI), y - 8); g.stroke(); }
      g.fillStyle = '#1a4a8a'; g.beginPath(); g.ellipse(w / 2, 50, 18, 24, 0, 0, TAU); g.fill();
      g.fillStyle = '#20a0a0'; g.beginPath(); g.ellipse(w / 2, 52, 12, 16, 0, 0, TAU); g.fill();
      g.fillStyle = '#d0a020'; g.beginPath(); g.ellipse(w / 2, 54, 7, 9, 0, 0, TAU); g.fill();
      g.fillStyle = '#0a1a40'; g.beginPath(); g.ellipse(w / 2, 55, 4, 5, 0, 0, TAU); g.fill();
    });
    return this._ft;
  },

  // Arjuna's divine bow: recurve, gold & dark wood, glowing runes
  gandiva(hand) {
    const g = new THREE.Group(); hand.add(g);
    g.position.set(0, 0.14, 0); g.rotation.set(PI / 2, PI, 0);
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24 * 2 - 1, y = t * 0.78;
      const z = -0.16 * (1 - t * t) + 0.07 * Math.pow(Math.abs(t), 6);
      pts.push(new THREE.Vector3(0, y, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const limb = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.022, 6), M('gandivaWood', 0x3a1e10, { roughness: 0.5, metalness: 0.2 }));
    g.add(limb);
    const glow = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.026, 6), new THREE.MeshStandardMaterial({ color: 0xffc040, emissive: 0xff9a20, emissiveIntensity: 1.6, metalness: 1, roughness: 0.3, transparent: true, opacity: 0.35 }));
    g.add(glow);
    for (const t of [-0.75, -0.45, 0.45, 0.75]) {
      const p = curve.getPoint((t + 1) / 2);
      const b = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.01, 5, 10), GOLD()); b.position.copy(p); b.rotation.x = PI / 2; g.add(b);
    }
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 8), GOLD()); grip.position.z = -0.16; g.add(grip);
    for (const s of [-1, 1]) { const tip = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.1, 5), GOLD()); tip.position.set(0, s * 0.8, 0.07); tip.rotation.x = s > 0 ? 0 : PI; g.add(tip); }
    // string (3-point line)
    const sGeo = new THREE.BufferGeometry().setFromPoints([U.v3(0, 0.78, 0.07), U.v3(0, 0, 0.07), U.v3(0, -0.78, 0.07)]);
    const str = new THREE.Line(sGeo, new THREE.LineBasicMaterial({ color: 0xfff2c0 })); g.add(str);
    // nocked arrow (visible while drawing)
    const arrow = Chars.arrowMesh(0xd8c8a0); arrow.rotation.x = 0; arrow.position.set(0, 0, 0.07); arrow.visible = false; g.add(arrow);
    g.userData = { string: sGeo, arrow, glowMat: glow.material, curveZ: 0.07 };
    return g;
  },
  simpleBow(hand) {
    const g = new THREE.Group(); hand.add(g); g.position.set(0, 0.12, 0); g.rotation.set(PI / 2, PI, 0);
    const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16 * 2 - 1; pts.push(U.v3(0, t * 0.6, -0.13 * (1 - t * t))); }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.018, 5), M('ebow', 0x3a2414)));
    const sGeo = new THREE.BufferGeometry().setFromPoints([U.v3(0, 0.6, 0), U.v3(0, 0, 0), U.v3(0, -0.6, 0)]);
    g.add(new THREE.Line(sGeo, new THREE.LineBasicMaterial({ color: 0xccbb99 })));
    const arrow = Chars.arrowMesh(0xa09070); arrow.visible = false; g.add(arrow);
    g.userData = { string: sGeo, arrow, curveZ: 0 };
    return g;
  },
  // arrow pointing +Z, nock at origin
  arrowMesh(color = 0xd8c8a0, glow) {
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(this._shaftGeo || (this._shaftGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.85, 5).rotateX(PI / 2).translate(0, 0, 0.42)), M('shaft2', 0x8a6a40));
    g.add(shaft);
    const head = new THREE.Mesh(this._headGeo || (this._headGeo = new THREE.ConeGeometry(0.028, 0.12, 4).rotateX(PI / 2).translate(0, 0, 0.9)), glow ? new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2 }) : M('ahead', 0xb8bcc8, { metalness: 0.9, roughness: 0.25 }));
    g.add(head);
    const fl = this._flGeo || (this._flGeo = new THREE.PlaneGeometry(0.05, 0.14).rotateX(PI / 2).translate(0, 0, 0.08));
    const fm = M('fletch' + color, color, { side: THREE.DoubleSide });
    const f1 = new THREE.Mesh(fl, fm); f1.rotation.z = 0; g.add(f1);
    const f2 = new THREE.Mesh(fl, fm); f2.rotation.z = PI / 2; g.add(f2);
    return g;
  },

  /* ---------------- ANIMATION ---------------- */
  // p: {speed, crouch, aim, draw, pitch, attack:{t,type}, block, hit, dead, deadT, air, roll, cast, victory, seated, talk, stagger, kneel}
  animate(rig, p, dt) {
    const T = {}; for (const k in rig.cur) T[k] = { x: 0, y: 0, z: 0 };
    const sp = p.speed || 0, run = U.clamp(sp / 7, 0, 1);
    rig.phase += dt * (sp * 1.45 + 0.0001);
    const ph = rig.phase * 2;
    let hipsY = 0.98, bodyX = 0, bodyZ = 0;
    const walkAmt = U.clamp(sp / 2, 0, 1);
    // gait
    if (sp > 0.2 && !p.dead && !p.seated) {
      const amp = 0.45 + run * 0.45;
      T.thighL.x = -Math.sin(ph) * amp * walkAmt; T.thighR.x = Math.sin(ph) * amp * walkAmt;
      T.kneeL.x = Math.max(0, Math.sin(ph + 1.3)) * (0.7 + run * 0.9) * walkAmt;
      T.kneeR.x = Math.max(0, Math.sin(ph + 1.3 + PI)) * (0.7 + run * 0.9) * walkAmt;
      T.shoulderL.x = Math.sin(ph) * 0.5 * walkAmt * (1 - (p.aim || 0)); T.shoulderR.x = -Math.sin(ph) * 0.5 * walkAmt;
      T.elbowL.x = -0.3 - run * 0.8; T.elbowR.x = -0.3 - run * 0.8;
      hipsY += Math.abs(Math.cos(ph)) * 0.05 * walkAmt - run * 0.06;
      T.spine.x = run * 0.25; T.spine.y = Math.sin(ph) * 0.12 * walkAmt;
      T.hips.y = -Math.sin(ph) * 0.1 * walkAmt;
    } else if (!p.dead) {
      // idle breathing
      const b = Math.sin(G.time * 1.8 + rig.phase);
      T.chest.x = b * 0.025; T.shoulderL.z = 0.08 + b * 0.02; T.shoulderR.z = -0.08 - b * 0.02;
      T.elbowL.x = -0.15; T.elbowR.x = -0.15; T.head.y = Math.sin(G.time * 0.4 + rig.phase) * 0.2;
    }
    if (p.crouch) { hipsY -= 0.32; T.thighL.x -= 1.0; T.thighR.x -= 0.8; T.kneeL.x += 1.6; T.kneeR.x += 1.5; T.spine.x += 0.35; }
    if (p.air) { T.thighL.x = -0.8; T.kneeL.x = 1.2; T.thighR.x = -0.2; T.kneeR.x = 0.6; T.shoulderL.z = 0.6; T.shoulderR.z = -0.6; }
    if (p.seated) { hipsY = 0.62; T.thighL.x = T.thighR.x = -1.45; T.kneeL.x = T.kneeR.x = 1.45; T.shoulderL.x = T.shoulderR.x = -0.9; T.elbowL.x = T.elbowR.x = -0.6; }
    if (p.kneel) { hipsY = 0.55; T.thighL.x = -1.5; T.kneeL.x = 1.5; T.thighR.x = 0.3; T.kneeR.x = 2.2; T.spine.x = 0.4; T.head.x = 0.3; }
    // archery (Arjuna & archers)
    const aim = p.aim || 0;
    if (aim > 0.01 && rig.W.bow) {
      const pitch = p.pitch || 0, d = p.draw || 0;
      T.spine.y = U.lerp(T.spine.y, -0.25, aim); T.chest.y = -0.25 * aim;
      T.chest.x = U.lerp(T.chest.x, -pitch * 0.6, aim); T.spine.x = U.lerp(T.spine.x, -pitch * 0.3, aim);
      T.head.y = U.lerp(T.head.y, 0.45, aim); T.head.x = -pitch * 0.2 * aim;
      // bow arm straight forward
      T.shoulderL.x = U.lerp(T.shoulderL.x, -1.57, aim); T.shoulderL.y = U.lerp(0, 0.25, aim); T.shoulderL.z = U.lerp(T.shoulderL.z, 0.1, aim);
      T.elbowL.x = U.lerp(T.elbowL.x, 0, aim);
      // draw arm: from string to cheek
      T.shoulderR.x = U.lerp(T.shoulderR.x, -1.5 + d * 0.05, aim); T.shoulderR.y = U.lerp(0, -0.35 - d * 0.75, aim); T.shoulderR.z = U.lerp(T.shoulderR.z, -0.3 * d, aim);
      T.elbowR.x = U.lerp(T.elbowR.x, -0.4 - d * 2.0, aim); T.elbowR.y = 0;
    } else if (rig.W.bow) {
      // relaxed bow at side
      T.shoulderL.x += -0.25; T.elbowL.x += -0.5;
    }
    // chakra cast pose
    if (p.cast > 0) { const c = p.cast; T.shoulderR.x = U.lerp(T.shoulderR.x, -2.9, c); T.shoulderR.z = U.lerp(T.shoulderR.z, -0.2, c); T.elbowR.x = U.lerp(T.elbowR.x, -0.1, c); T.head.x = -0.4 * c; }
    // melee attack: windup -> strike -> recover
    if (p.attack) {
      const t = p.attack.t, ty = p.attack.type;
      if (ty === 'thrust') {
        const k = t < 0.45 ? t / 0.45 : t < 0.6 ? 1 - (t - 0.45) / 0.15 * 1.6 : -0.6 + (t - 0.6) / 0.4 * 0.6;
        T.shoulderR.x = -1.2 + k * 0.6; T.elbowR.x = -0.2 - Math.max(0, k) * 1.4; T.spine.y = k * 0.3; T.thighL.x -= 0.4; T.kneeR.x += 0.3;
      } else if (ty === 'slam') {
        const k = t < 0.5 ? t / 0.5 : t < 0.65 ? 1 - (t - 0.5) / 0.15 * 2 : -1 + (t - 0.65) / 0.35;
        T.shoulderR.x = -1.4 - k * 1.5; T.shoulderL.x = -1.4 - k * 1.5; T.elbowR.x = -0.4; T.elbowL.x = -0.4; T.spine.x = -k * 0.4; hipsY -= Math.max(0, -k) * 0.2;
      } else {
        const k = t < 0.45 ? t / 0.45 : t < 0.6 ? 1 - (t - 0.45) / 0.15 * 2 : -1 + (t - 0.6) / 0.4;
        T.shoulderR.x = -1.0 - k * 1.6; T.shoulderR.z = -0.3 - Math.max(0, k) * 0.4; T.elbowR.x = -0.5 - Math.max(0, k) * 0.9;
        T.spine.y = k * 0.45; T.chest.x = -k * 0.15;
      }
    }
    if (p.block && rig.W.shield) { T.shoulderL.x = -1.3; T.shoulderL.y = 0.6; T.elbowL.x = -1.2; T.spine.x += 0.1; }
    if (p.hit > 0) { T.chest.x -= p.hit * 0.5; T.head.x -= p.hit * 0.4; T.spine.y += p.hit * 0.3; }
    if (p.stagger > 0) { T.spine.x -= 0.4; T.shoulderL.z = 0.9; T.shoulderR.z = -0.9; T.head.x = -0.3; }
    if (p.roll > 0) {
      const r = p.roll; hipsY = 0.98 - Math.sin(r * PI) * 0.55;
      T.hips.x = r * TAU; T.thighL.x = T.thighR.x = -1.6 * Math.sin(r * PI); T.kneeL.x = T.kneeR.x = 2.0 * Math.sin(r * PI); T.spine.x = 0.8 * Math.sin(r * PI);
    }
    if (p.pranam) { T.shoulderL.x = -0.85; T.shoulderR.x = -0.85; T.shoulderL.z = -0.42; T.shoulderR.z = 0.42; T.elbowL.x = -1.95; T.elbowR.x = -1.95; T.elbowL.y = 0.25; T.elbowR.y = -0.25; T.head.x = -0.3; T.spine.x = 0.08; }
    if (p.victory) { T.shoulderL.x = -2.9; T.shoulderR.x = -2.7; T.shoulderR.z = -0.4; T.elbowR.x = -0.3; T.head.x = -0.3; T.chest.x = -0.15; }
    if (p.wave) { T.shoulderR.x = -2.6; T.elbowR.x = -0.5 + Math.sin(G.time * 8) * 0.4; }
    if (p.point) { T.shoulderR.x = -1.5; T.shoulderR.y = -0.2; T.elbowR.x = 0; }
    // death collapse
    let rootRot = 0;
    if (p.dead) {
      const k = U.clamp(p.deadT / 0.9, 0, 1), e = 1 - Math.pow(1 - k, 3);
      rootRot = -e * 1.5 * (p.deadDir || 1);
      hipsY = U.lerp(0.98, 0.2, e);
      T.thighL.x = -0.5 * e; T.kneeL.x = 1.0 * e; T.thighR.x = -0.2; T.kneeR.x = 0.5 * e;
      T.shoulderL.z = 1.2 * e; T.shoulderR.z = -1.0 * e; T.head.y = 0.5 * e; T.spine.x = -0.2 * e;
    }
    // apply with smoothing
    const L = p.dead ? 30 : p.roll > 0 ? 40 : 14;
    for (const k in T) {
      const c = rig.cur[k], t = T[k], j = rig.J[k];
      if (!j || !c) continue;
      if (k === 'hips' && p.roll > 0) { c.x = t.x; } else c.x = U.damp(c.x, t.x, L, dt);
      c.y = U.damp(c.y, t.y, L, dt); c.z = U.damp(c.z, t.z, L, dt);
      j.rotation.set(c.x, c.y, c.z);
    }
    rig.J.hips.position.y = U.damp(rig.J.hips.position.y, hipsY, p.roll > 0 ? 40 : 12, dt);
    rig.J.body.rotation.x = U.damp(rig.J.body.rotation.x, rootRot, 8, dt);
    // blinking & talking (facial animation)
    rig.blinkT -= dt;
    const bl = rig.blinkT < 0.12 && !p.dead ? 0.1 : 1;
    if (rig.blinkT < 0) rig.blinkT = U.rand(2, 5);
    for (const e of rig.J.eyes) e.scale.y = p.dead ? 0.1 : bl;
    if (rig.J.mouth) rig.J.mouth.scale.y = p.talk ? 1 + Math.abs(Math.sin(G.time * 14)) * 3 : 1;
    if (rig.J.hairTail) rig.J.hairTail.rotation.x = 0.15 + run * 0.6 + Math.sin(G.time * 3) * 0.05;
    // bow string & nocked arrow
    const bow = rig.W.bow;
    if (bow) {
      const d = p.draw || 0, ud = bow.userData, pos = ud.string.attributes.position;
      pos.setZ(1, ud.curveZ + d * 0.62 * (aim > 0.5 ? 1 : 0)); pos.needsUpdate = true;
      ud.arrow.visible = (aim > 0.5 && p.nocked) || !!p.showAstra;
      ud.arrow.rotation.y = PI; ud.arrow.position.z = ud.curveZ + d * 0.62;
    }
  },

  setTint(rig, color, amt) {
    if (rig._tintAmt === amt && rig._tint === color) return;
    rig._tint = color; rig._tintAmt = amt;
    for (const m of rig.meshes) {
      if (!m.material.emissive) continue;
      if (!m.userData.ownMat) { m.material = rimify(m.material.clone()); m.userData.ownMat = true; m.userData.baseEm = m.material.emissive.getHex(); m.userData.baseEI = m.material.emissiveIntensity; }
      if (amt > 0) { m.material.emissive.setHex(color); m.material.emissiveIntensity = amt; }
      else { m.material.emissive.setHex(m.userData.baseEm); m.material.emissiveIntensity = m.userData.baseEI; }
    }
  },

  /* ----- presets ----- */
  ARJUNA: { skin: 0xc98d5e, dhoti: 0xe89a2c, top: 0xd8a640, trim: 0xf0c050, sash: 0x9a1616, scarf: 0xa8181c, hair: 0x120c08, longHair: true, crown: 'tall', gem: 0x1060ff, weapon: 'gandiva', bracer: 0xc89a3a, greave: 0xc89a3a, tilak: 0xd02020, quiver: true },
  KRISHNA: { skin: 0x3d6cc4, dhoti: 0xf6c62a, trim: 0xf0c050, scarf: 0xe8602a, hair: 0x0a0a14, longHair: true, crown: 'short', feather: true, gem: 0x10a060, garland: 0xf06080, weapon: 'none', shoulderPads: true, tilak: 0xf0f0f0 },
  BHIMA: { scarf: 0x6a2a0a, skin: 0x9a6a42, dhoti: 0xb4521a, top: 0x6a5030, trim: 0xc09030, hair: 0x120c08, beard: true, crown: 'short', weapon: 'mace', bulk: 1.35, scale: 1.12, bracer: 0x8a6a30, greave: 0x8a6a30 },
  NAKULA: { scarf: 0xf0e0c0, skin: 0xc08860, dhoti: 0x1a8a8a, top: 0x8aa0b0, trim: 0xd0b050, hair: 0x140e0a, crown: 'short', weapon: 'sword', shield: 0x1a4a5a, bracer: 0x8a9aa8 },
  SAHADEVA: { scarf: 0xf0e0c0, skin: 0xb88058, dhoti: 0x2a5aaa, top: 0x8aa0b0, trim: 0xd0b050, hair: 0x140e0a, crown: 'short', weapon: 'sword', shield: 0x2a3a6a, bracer: 0x8a9aa8 },
  YUDHI: { scarf: 0xd8a02a, skin: 0xc08a60, dhoti: 0xf4f0e6, top: 0xd0b060, trim: 0xe0c060, hair: 0x2a2a2a, beard: true, crown: 'tall', weapon: 'spear', gem: 0xffffff },
  KAURAVA: {
    infantry: { skin: 0xa8744a, dhoti: 0x5a0e10, top: 0x4a4038, trim: 0x8a6a30, helmet: 0x3a3a42, plume: 0xa01818, weapon: 'sword', greave: 0x3a3a42, bracer: 0x3a3a42 },
    archer: { skin: 0xa8744a, dhoti: 0x2a1a14, top: 0x5a4028, armorMetal: 0.2, trim: 0x8a6a30, helmet: 0x5a4028, weapon: 'bow' },
    shield: { skin: 0xa0704a, dhoti: 0x3a0a0c, top: 0x3a3a44, trim: 0x8a6a30, helmet: 0x2e2e36, plume: 0x801010, weapon: 'spear', shield: 0x5a2410, bulk: 1.15, greave: 0x3a3a42, fullArmor: true },
    spear: { skin: 0xa8744a, dhoti: 0x4a0c0e, top: 0x4a4038, trim: 0x8a6a30, helmet: 0x3a3a42, plume: 0xd0a020, weapon: 'spear', greave: 0x3a3a42 },
    elite: { skin: 0xa8744a, dhoti: 0x1a1010, top: 0x1a1a20, trim: 0xd4a63c, helmet: 0x18181e, plume: 0xd4a020, weapon: 'sword', shield: 0x1a1a20, bulk: 1.1, scale: 1.08, fullArmor: true, bracer: 0xd4a63c, greave: 0xd4a63c },
    boss: { skin: 0xa07048, dhoti: 0x2a0606, top: 0x2a1a10, trim: 0xe0b040, helmet: 0xc09030, plume: 0x000000, crown: 'tall', gem: 0x00ff60, weapon: 'mace', bulk: 1.3, scale: 1.35, beard: true, hair: 0x1a1008, fullArmor: true, bracer: 0xd4a63c, greave: 0xd4a63c },
    trainee: { skin: 0xb07a50, dhoti: 0x8a6a40, top: null, helmet: 0x6a5030, weapon: 'sword', shield: 0x7a5a30 }
  }
};
