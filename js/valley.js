/* ============================================================
   VALLEY: the lush world around Kurukshetra — wind-swept grass,
   flowers, stylized forests, sandstone cliffs, a waterfall into
   a sacred lake, light shafts and drifting motes.
   ============================================================ */
'use strict';
const Valley = {
  LAKE: { x: -78, z: 162, rx: 30, rz: 21, level: -0.75 },
  wind: { value: 0 },
  lakeFactor(x, z) { const L = this.LAKE; return ((x - L.x) / L.rx) ** 2 + ((z - L.z) / L.rz) ** 2; },
  inCampZone(x, z) { return Math.abs(x) < 34 && z > 96 && z < 196; },

  // inject wind sway into a standard material
  windify(mat, start, amp, key) {
    const W = this.wind;
    mat.onBeforeCompile = sh => {
      sh.uniforms.uWind = W;
      sh.vertexShader = 'uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec4 wsp = instanceMatrix * vec4(position, 1.0);
        #else
          vec4 wsp = modelMatrix * vec4(position, 1.0);
        #endif
        float sw = max(0.0, position.y - ${start.toFixed(2)}) * ${amp.toFixed(3)};
        transformed.x += (sin(uWind * 1.9 + wsp.x * 0.21 + wsp.z * 0.13) + sin(uWind * 3.7 + wsp.z * 0.5) * 0.3) * sw;
        transformed.z += cos(uWind * 1.4 + wsp.z * 0.17) * sw * 0.6;`);
    };
    mat.customProgramCacheKey = () => 'wind' + key;
    return mat;
  },

  build(scene) {
    this.scene = scene;
    this.buildCliffs(scene);
    this.buildLake(scene);
    this.buildTrees(scene);
    this.buildGrass(scene);
    this.buildShafts(scene);
  },

  /* ---------- sandstone mesas & cliffs ---------- */
  mesaGeo(r, h, seed) {
    const g = new THREE.CylinderGeometry(r * 0.78, r, h, 40, 14, false);
    const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
    const strata = [0xc98a52, 0xd9a66b, 0xb8693e, 0xe3b98a, 0xa55a36, 0xd4985e].map(x => new THREE.Color(x));
    const top = new THREE.Color(0x5d7a32);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, z), yn = (y + h / 2) / h;
      const n = U.fbm(a * 3 + seed, yn * 6 + seed, 4);
      const ledge = Math.floor(yn * 7) / 7;
      let k = 1 + (n - 0.5) * 0.45 + (U.noise(a * 9 + seed, ledge * 20) - 0.5) * 0.12;
      if (y > h / 2 - 0.01) k *= 0.96 + U.noise(x * .2, z * .2) * 0.08;
      p.setX(i, x * k); p.setZ(i, z * k);
      if (y > h / 2 - 0.01) p.setY(i, y + (U.noise(x * .15 + seed, z * .15) - 0.5) * 3);
      const si = ((Math.floor(yn * 9 + n * 2.5) % strata.length) + strata.length) % strata.length || 0;
      c.copy(strata[si]).multiplyScalar(0.82 + n * 0.35);
      if (yn > 0.97) c.lerp(top, 0.85);
      else if (yn < 0.08) c.multiplyScalar(0.75);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  },
  buildCliffs(scene) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
    this.cliffMat = mat;
    const spots = [];
    for (let i = 0; i < 18; i++) { const a = i / 18 * TAU + U.rand(-0.12, 0.12); spots.push([a, U.rand(285, 380), U.rand(30, 60), U.rand(40, 95)]); }
    for (const [a, d, r, h] of spots) {
      const m = new THREE.Mesh(this.mesaGeo(r, h, a * 10), mat);
      m.position.set(Math.sin(a) * d, h / 2 - 6, Math.cos(a) * d); m.rotation.y = Math.random() * TAU;
      m.castShadow = false; m.receiveShadow = true; scene.add(m);
    }
    // the waterfall cliff above the sacred lake
    const L = this.LAKE;
    const wc = this.wfCliff = { x: L.x - 50, z: L.z + 14, r: 24, h: 46 };
    const m = new THREE.Mesh(this.mesaGeo(wc.r, wc.h, 7.7), mat);
    m.position.set(wc.x, wc.h / 2 - 4, wc.z); m.castShadow = true; m.receiveShadow = true; scene.add(m);
    World.obstacles.push({ x: wc.x, z: wc.z, r: wc.r + 1, h: wc.h, mat: 'stone' });
    // a few boulder outcrops near the valley edges
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * TAU, d = U.rand(150, 225), x = Math.sin(a) * d, z = Math.cos(a) * d;
      if (this.inCampZone(x, z) || this.lakeFactor(x, z) < 2.5) continue;
      const r = U.rand(5, 11), hh = U.rand(8, 18);
      const o = new THREE.Mesh(this.mesaGeo(r, hh, i * 3.3), mat);
      o.position.set(x, World.heightAt(x, z) + hh / 2 - 2, z); o.rotation.y = Math.random() * TAU; o.castShadow = true; o.receiveShadow = true;
      scene.add(o); World.obstacles.push({ x, z, r: r * 0.95, h: hh, mat: 'stone' });
    }
  },

  /* ---------- lake & waterfall ---------- */
  buildLake(scene) {
    const L = this.LAKE;
    const wm = this.waterMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { t: { value: 0 }, sunDir: { value: new THREE.Vector3() }, sky: { value: new THREE.Vector3(.6, .75, .9) }, sunCol: { value: new THREE.Vector3(1, .9, .7) }, lin: { value: Post.enabled ? 1 : 0 } },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 vW; uniform float t, lin; uniform vec3 sunDir, sky, sunCol;
        void main(){
          vec3 n = normalize(vec3(sin(vW.x*.55+t*1.2)*.06 + sin(vW.z*1.3-t*1.9)*.035 + sin((vW.x-vW.z)*2.1+t*2.6)*.02, 1.0,
                                  cos(vW.z*.6+t*.9)*.06 + sin((vW.x+vW.z)*1.4+t*2.1)*.03));
          vec3 v = normalize(cameraPosition - vW);
          float f = pow(1.0 - max(dot(n, v), 0.0), 4.0);
          vec3 r = reflect(-v, n);
          float s = pow(max(dot(r, sunDir), 0.0), 220.0) * 6.0 + pow(max(dot(r, sunDir), 0.0), 18.0) * .25;
          vec3 deep = vec3(.04, .24, .27), shallow = vec3(.12, .48, .45);
          vec3 c = mix(mix(deep, shallow, .45 + .1*sin(vW.x*.2+t*.3)), sky, .2 + .7*f) + sunCol * s;
          if (lin > .5) c = pow(c, vec3(2.2));
          gl_FragColor = vec4(c, .9);
        }`
    });
    const g = new THREE.CircleGeometry(1, 64); g.rotateX(-PI / 2);
    const w = new THREE.Mesh(g, wm); w.scale.set(L.rx * 1.18, 1, L.rz * 1.18); w.position.set(L.x, L.level, L.z); w.renderOrder = 1; scene.add(w);
    for (const [ox, oz, r] of [[0, 0, 19], [-14, 0, 15], [14, 2, 15], [0, -8, 14], [0, 8, 14]]) World.obstacles.push({ x: L.x + ox, z: L.z + oz, r, h: 1, mat: 'water' });
    // lotus pads & flowers
    const pad = new THREE.CircleGeometry(0.6, 12, 0.3, TAU - 0.6); pad.rotateX(-PI / 2);
    const pm = new THREE.InstancedMesh(pad, new THREE.MeshStandardMaterial({ color: 0x3f8a3a, roughness: .6 }), 70);
    const lot = new THREE.InstancedMesh(new THREE.SphereGeometry(0.22, 8, 6, 0, TAU, 0, PI / 2), new THREE.MeshStandardMaterial({ color: 0xff8fb8, emissive: 0x401020, roughness: .5 }), 26);
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * TAU, rr = Math.sqrt(Math.random()) * 0.9, x = L.x + Math.cos(a) * rr * L.rx, z = L.z + Math.sin(a) * rr * L.rz, s = U.rand(0.6, 1.4);
      pm.setMatrixAt(i, U.mat(null, x, L.level + 0.03, z, 0, Math.random() * TAU, 0, s, 1, s));
      if (i < 26) lot.setMatrixAt(i, U.mat(null, x + 0.2, L.level + 0.05, z, 0, 0, 0, 1, 1.4, 1));
    }
    scene.add(pm, lot);
    // waterfall on the cliff face (facing the lake)
    const wc = this.wfCliff;
    const fm = this.fallMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { t: { value: 0 }, lin: { value: Post.enabled ? 1 : 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec2 vUv; uniform float t, lin;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        void main(){
          vec2 uv = vec2(vUv.x * 7.0, vUv.y * 3.0 + t * 2.6);
          float s = n(uv) * .6 + n(uv * 2.3 + 5.0) * .4;
          float edge = smoothstep(0.0, .18, vUv.x) * smoothstep(1.0, .82, vUv.x);
          vec3 c = mix(vec3(.55, .78, .9), vec3(1.0), smoothstep(.45, .8, s)) * 1.15;
          float a = (.55 + .45 * s) * edge * smoothstep(0.0, .05, vUv.y);
          if (lin > .5) c = pow(c, vec3(2.2)) * 1.4;
          gl_FragColor = vec4(c, a);
        }`
    });
    const ang = Math.atan2(L.x - wc.x, L.z - wc.z);
    const fx = wc.x + Math.sin(ang) * (wc.r * 0.86), fz = wc.z + Math.cos(ang) * (wc.r * 0.86);
    const fh = wc.h - 3;
    const fg = new THREE.PlaneGeometry(6, fh, 1, 8);
    const pos = fg.attributes.position;
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i), k = (fh / 2 - y) / fh; pos.setZ(i, Math.pow(k, 0.6) * 4.5 + 1.2 * (1 - k)); }
    const fall = new THREE.Mesh(fg, fm); fall.position.set(fx, fh / 2 - 3.2, fz); fall.rotation.y = ang; fall.renderOrder = 2; scene.add(fall);
    this.fallBase = U.v3(fx + Math.sin(ang) * 5, L.level + 0.3, fz + Math.cos(ang) * 5);
  },

  /* ---------- stylized trees (instanced, wind-swayed) ---------- */
  treeGeo(type) {
    const L = []; const m = (...a) => U.mat(null, ...a);
    const bark = 0x5a3f2c, g1 = [0x4f7f2a, 0x6a9a34, 0x3f6e2a, 0x7aa83c][type % 4];
    if (type === 2) { // palm
      for (let i = 0; i < 6; i++) L.push({ geo: new THREE.CylinderGeometry(0.22 - i * 0.02, 0.26 - i * 0.02, 1.6, 7), color: bark, matrix: m(i * i * 0.04, 0.8 + i * 1.5, 0, 0, 0, -i * 0.03) });
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; const f = new THREE.ConeGeometry(0.5, 3.6, 4, 1); f.scale(1, 1, 0.18); L.push({ geo: f, color: i % 2 ? 0x4f8a2a : 0x6ea23a, matrix: m(1.4 + Math.sin(a) * 1.4, 9.2, Math.cos(a) * 1.4, Math.cos(a) * 1.9, 0, -Math.sin(a) * 1.9) }); }
      return { geo: U.mergeColored(L), shadeFrom: 8 };
    }
    const tall = type === 1, H = tall ? 6.5 : 4.2;
    L.push({ geo: new THREE.CylinderGeometry(tall ? 0.3 : 0.45, tall ? 0.55 : 0.8, H, 9), color: bark, matrix: m(0, H / 2, 0) });
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.5; L.push({ geo: new THREE.CylinderGeometry(0.1, 0.2, 2.6, 6), color: bark, matrix: m(Math.sin(a) * 0.8, H - 0.4, Math.cos(a) * 0.8, Math.cos(a) * 0.9, 0, -Math.sin(a) * 0.9) }); }
    const blobs = tall ? 7 : 9, spread = tall ? 2.2 : 3.6;
    for (let i = 0; i < blobs; i++) {
      const a = i / blobs * TAU, r = i === 0 ? 0 : spread * U.rand(0.55, 1);
      const s = tall ? U.rand(1.9, 2.6) : U.rand(2.2, 3.1);
      const b = new THREE.IcosahedronGeometry(s, 2);
      const p = b.attributes.position;
      for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k); const d = 1 + (U.noise(x * 1.3 + i, z * 1.3 + y) - 0.5) * 0.35; p.setXYZ(k, x * d, y * d * (tall ? 1.05 : 0.72), z * d); }
      b.computeVertexNormals();
      L.push({ geo: b, color: i % 3 === 0 ? g1 : i % 3 === 1 ? 0x5c8f30 : 0x46752a, matrix: m(Math.sin(a) * r, H + (tall ? 2.4 : 1.4) + (i === 0 ? 1.3 : U.rand(-0.4, 1)), Math.cos(a) * r) });
    }
    return { geo: U.mergeColored(L), shadeFrom: H };
  },
  buildTrees(scene) {
    const variants = [0, 1, 2, 3].map(t => this.treeGeo(t));
    // darken the underside of canopies (fake ambient occlusion)
    for (const v of variants) {
      const p = v.geo.attributes.position, c = v.geo.attributes.color; let maxY = 0;
      for (let i = 0; i < p.count; i++) maxY = Math.max(maxY, p.getY(i));
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < v.shadeFrom) continue; const k = 0.55 + 0.6 * U.clamp((y - v.shadeFrom) / (maxY - v.shadeFrom), 0, 1); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); }
    }
    const mats = variants.map((v, i) => this.windify(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), v.shadeFrom, 0.018, 't' + i));
    const counts = [120, 110, 40, 70], placed = variants.map(() => []);
    let tries = 0;
    while (placed.reduce((a, b) => a + b.length, 0) < counts.reduce((a, b) => a + b, 0) && tries++ < 6000) {
      const a = Math.random() * TAU, d = 112 + Math.pow(Math.random(), 0.7) * 128, x = Math.sin(a) * d, z = Math.cos(a) * d;
      if (this.inCampZone(x, z) || this.lakeFactor(x, z) < 1.7) continue;
      if (Math.hypot(x - this.wfCliff.x, z - this.wfCliff.z) < this.wfCliff.r + 4) continue;
      if (World.obstacles.some(o => (o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + 3) ** 2)) continue;
      // cluster into groves
      if (U.fbm(x * 0.02 + 3, z * 0.02, 2) < 0.42 && d < 200) continue;
      let t = Math.random() < 0.35 ? 0 : Math.random() < 0.5 ? 1 : Math.random() < 0.6 ? 3 : 2;
      if (this.lakeFactor(x, z) < 5 && Math.random() < 0.6) t = 2;
      if (placed[t].length >= counts[t]) continue;
      const s = U.rand(0.8, 1.35);
      placed[t].push(U.mat(null, x, World.heightAt(x, z) - 0.3, z, 0, Math.random() * TAU, 0, s, s * U.rand(0.9, 1.15), s));
      if (d < 236) World.obstacles.push({ x, z, r: 0.7 * s, h: 8 * s, mat: 'wood' });
    }
    // a great banyan by the camp
    placed[0].push(U.mat(null, -30, World.heightAt(-30, 186), 186, 0, 0.4, 0, 1.9, 1.7, 1.9));
    World.obstacles.push({ x: -30, z: 186, r: 1.6, h: 12, mat: 'wood' });
    variants.forEach((v, i) => {
      const im = new THREE.InstancedMesh(v.geo, mats[i], placed[i].length);
      placed[i].forEach((mm, k) => im.setMatrixAt(k, mm));
      im.castShadow = true; im.receiveShadow = true; scene.add(im);
    });
  },

  /* ---------- grass & flowers ---------- */
  buildGrass(scene) {
    const blade = new THREE.PlaneGeometry(0.055, 0.5, 1, 4); blade.translate(0, 0.25, 0);
    const p = blade.attributes.position, col = new Float32Array(p.count * 3), nor = blade.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), k = y / 0.5;
      p.setX(i, p.getX(i) * (1 - k * 0.85)); p.setZ(i, k * k * 0.18);
      nor.setXYZ(i, 0, 1, 0.2);
      const c = new THREE.Color(0x4a7a26).lerp(new THREE.Color(0xb8d870), k);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    blade.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = this.windify(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 }), 0.0, 0.32, 'grass');
    const N = G.settings.quality === 'low' ? 10000 : G.mobile ? 20000 : 52000;
    const im = new THREE.InstancedMesh(blade, mat, N);
    const c = new THREE.Color();
    let n = 0, tries = 0;
    while (n < N && tries++ < N * 4) {
      const a = Math.random() * TAU, d = 97 + Math.pow(Math.random(), 0.8) * 140, x = Math.sin(a) * d, z = Math.cos(a) * d;
      if (this.lakeFactor(x, z) < 1.35) continue;
      const dens = U.fbm(x * 0.05, z * 0.05 + 9, 3);
      if (dens < 0.38) continue;
      if (Math.abs(x) < 4 && z > 95 && z < 180) continue; // the path
      const s = U.rand(0.7, 1.25) * (0.55 + dens);
      im.setMatrixAt(n, U.mat(null, x, World.heightAt(x, z) - 0.05, z, 0, Math.random() * TAU, 0, s, s * U.rand(0.8, 1.4), s));
      im.setColorAt(n, c.setHSL(U.rand(0.2, 0.27), U.rand(0.45, 0.7), U.rand(0.42, 0.62)));
      n++;
    }
    im.count = n; im.receiveShadow = true; scene.add(im);
    // wildflowers: marigold, lotus-pink, white jasmine, purple
    const fg = new THREE.IcosahedronGeometry(0.09, 0); fg.translate(0, 0.55, 0);
    const FN = G.mobile ? 1800 : 4500;
    const fl = new THREE.InstancedMesh(fg, this.windify(new THREE.MeshStandardMaterial({ roughness: 0.6 }), 0.0, 0.25, 'flower'), FN);
    const fcols = [0xffa020, 0xff6a9a, 0xfff6e0, 0xb070ff, 0xffd030];
    let f = 0;
    for (let i = 0; i < 12000 && f < FN; i++) {
      const a = Math.random() * TAU, d = 100 + Math.random() * 130, x = Math.sin(a) * d, z = Math.cos(a) * d;
      if (this.lakeFactor(x, z) < 1.4 || U.fbm(x * 0.04 + 20, z * 0.04, 2) < 0.52) continue;
      fl.setMatrixAt(f, U.mat(null, x, World.heightAt(x, z), z, 0, 0, 0, 1, U.rand(0.6, 1.3), 1));
      fl.setColorAt(f, c.setHex(fcols[Math.floor(U.fbm(x * 0.03, z * 0.03, 2) * 9) % fcols.length])); f++;
    }
    fl.count = f; scene.add(fl);
  },

  /* ---------- god-ray light shafts ---------- */
  buildShafts(scene) {
    const tex = U.canvasTex(64, 256, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,235,190,0)'); gr.addColorStop(0.25, 'rgba(255,235,190,0.55)'); gr.addColorStop(1, 'rgba(255,235,190,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      const gx = g.createLinearGradient(0, 0, w, 0); gx.addColorStop(0, 'rgba(0,0,0,1)'); gx.addColorStop(0.5, 'rgba(0,0,0,0)'); gx.addColorStop(1, 'rgba(0,0,0,1)');
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = gx; g.fillRect(0, 0, w, h);
    });
    this.shafts = [];
    const geo = new THREE.PlaneGeometry(5, 34); geo.translate(0, -17, 0);
    for (let i = 0; i < 26; i++) {
      let x, z, tries = 0;
      do { const a = Math.random() * TAU, d = U.rand(105, 200); x = Math.sin(a) * d; z = Math.cos(a) * d; } while ((this.lakeFactor(x, z) < 1.5) && tries++ < 20);
      if (i < 6) { x = U.rand(-40, 40); z = U.rand(118, 200); }
      const grp = new THREE.Group(); grp.position.set(x, World.heightAt(x, z) + 30, z);
      for (let k = 0; k < 2; k++) {
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.1, side: THREE.DoubleSide, fog: false }));
        m.rotation.y = k * PI / 2; grp.add(m);
      }
      scene.add(grp); this.shafts.push({ grp, ph: Math.random() * 10 });
    }
  },

  update(dt, t) {
    this.wind.value = t;
    if (this.waterMat) {
      const u = this.waterMat.uniforms; u.t.value = t; u.sunDir.value.copy(Weather.sunDir);
      const c = Weather.cur; u.sky.value.set(c.hor[0] * .6 + c.top[0] * .4, c.hor[1] * .6 + c.top[1] * .4, c.hor[2] * .6 + c.top[2] * .4); u.sunCol.value.set(...c.sun);
      this.fallMat.uniforms.t.value = t;
    }
    const cam = G.camera.position;
    if (this.fallBase && this.fallBase.distanceToSquared(cam) < 160 * 160) {
      FX.emit('mist', this.fallBase, 2, { spd: 2.5, up: 1.5, scale: 2.2, c0: 0xeef8ff, c1: 0x9fd0e8 });
      if (Math.random() < 0.6) FX.emit('water', this.fallBase, 2, { spd: 3, up: 4, scale: 1.2 });
    }
    // light shafts follow the sun's slant and breathe
    const sd = Weather.sunDir, vis = (Weather.cur.sunVis == null ? 1 : Weather.cur.sunVis) * U.clamp(Weather.cur.shafts == null ? 1 : Weather.cur.shafts, 0, 1);
    const tilt = Math.atan2(Math.hypot(sd.x, sd.z), sd.y), az = Math.atan2(sd.x, sd.z);
    for (const s of this.shafts) {
      s.grp.rotation.set(0, az, 0); s.grp.children.forEach(m => { m.rotation.x = -tilt * 0.7; m.material.opacity = vis * (0.06 + 0.04 * Math.sin(t * 0.4 + s.ph)); });
    }
    // floating golden motes in the sunlight
    if (Math.random() < 0.7 * vis) {
      FX.emit('mote', { x: cam.x + U.rand(-14, 14), y: cam.y + U.rand(-1.5, 4), z: cam.z + U.rand(-14, 14) }, 1, {});
    }
  }
};
