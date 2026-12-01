/* ============================================================
   POST-PROCESSING: HDR render -> bloom (2 levels) + sun shafts
   (radial light scattering) -> ACES filmic tonemap -> colour
   grade, vignette. Disabled on "Low" quality.
   ============================================================ */
'use strict';
const Post = {
  enabled: false,
  init(renderer) {
    this.R = renderer;
    const gl2 = renderer.capabilities.isWebGL2;
    this.enabled = G.settings.quality !== 'low' && gl2;
    if (!this.enabled) return;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputEncoding = THREE.LinearEncoding;
    const opt = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: G.mobile ? 2 : 4 });
    this.h1 = new THREE.WebGLRenderTarget(4, 4, opt); this.h2 = new THREE.WebGLRenderTarget(4, 4, opt);
    this.q1 = new THREE.WebGLRenderTarget(4, 4, opt); this.q2 = new THREE.WebGLRenderTarget(4, 4, opt);
    this.r1 = new THREE.WebGLRenderTarget(4, 4, opt);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.scene = new THREE.Scene(); this.scene.add(this.quad);
    const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    const mk = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false });
    this.bright = mk(`uniform sampler2D t; uniform float thr; varying vec2 vUv;
      void main(){ vec3 c = texture2D(t, vUv).rgb; float l = dot(c, vec3(.2126,.7152,.0722));
        float k = smoothstep(thr, thr * 1.8, l); gl_FragColor = vec4(min(c * k, vec3(24.0)), 1.0); }`, { t: { value: null }, thr: { value: 1.35 } });
    this.blur = mk(`uniform sampler2D t; uniform vec2 dir; varying vec2 vUv;
      void main(){ vec3 c = texture2D(t, vUv).rgb * .227;
        c += (texture2D(t, vUv + dir * 1.385).rgb + texture2D(t, vUv - dir * 1.385).rgb) * .316;
        c += (texture2D(t, vUv + dir * 3.231).rgb + texture2D(t, vUv - dir * 3.231).rgb) * .070;
        gl_FragColor = vec4(c, 1.0); }`, { t: { value: null }, dir: { value: new THREE.Vector2() } });
    this.rays = mk(`uniform sampler2D t; uniform vec2 sun; uniform float amt; varying vec2 vUv;
      void main(){ vec2 d = (vUv - sun) * (1.0 / 48.0) * 0.92; vec2 uv = vUv; float w = 1.0; vec3 s = vec3(0.0);
        for (int i = 0; i < 48; i++) { uv -= d; s += texture2D(t, uv).rgb * w; w *= 0.965; }
        gl_FragColor = vec4(s / 42.0 * amt, 1.0); }`, { t: { value: null }, sun: { value: new THREE.Vector2(.5, .5) }, amt: { value: 1 } });
    this.comp = mk(`uniform sampler2D tS, tB1, tB2, tR; uniform float bloom, exposure, vig, sat, flash; uniform vec3 rayCol, lift, gain; varying vec2 vUv;
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }
      void main(){
        vec3 c = texture2D(tS, vUv).rgb;
        c += (texture2D(tB1, vUv).rgb * .55 + texture2D(tB2, vUv).rgb * .9) * bloom;
        c += texture2D(tR, vUv).rgb * rayCol;
        c = aces(c * exposure);
        c = pow(c, vec3(1.0 / 2.2));
        float l = dot(c, vec3(.299,.587,.114));
        c = mix(vec3(l), c, sat);
        c = c * gain + lift * (1.0 - c);
        c = mix(c, c * c * (3.0 - 2.0 * c), .25);
        vec2 q = vUv - .5; c *= 1.0 - dot(q, q) * vig;
        c += flash;
        gl_FragColor = vec4(c, 1.0); }`, {
      tS: { value: null }, tB1: { value: null }, tB2: { value: null }, tR: { value: null }, bloom: { value: .42 }, exposure: { value: 1.1 },
      vig: { value: .75 }, sat: { value: 1.08 }, flash: { value: 0 }, rayCol: { value: new THREE.Vector3(1, .8, .55) },
      lift: { value: new THREE.Vector3(.02, .015, .03) }, gain: { value: new THREE.Vector3(1.0, 1.0, 1.0) }
    });
    this.resize();
    addEventListener('resize', () => this.resize());
  },
  resize() {
    if (!this.enabled) return;
    const pr = this.R.getPixelRatio(), w = Math.floor(innerWidth * pr), h = Math.floor(innerHeight * pr);
    this.rt.setSize(w, h);
    this.h1.setSize(w >> 1, h >> 1); this.h2.setSize(w >> 1, h >> 1);
    this.q1.setSize(w >> 2, h >> 2); this.q2.setSize(w >> 2, h >> 2);
    this.r1.setSize(w >> 2, h >> 2);
    this.w = w; this.h = h;
  },
  pass(mat, target) { this.quad.material = mat; this.R.setRenderTarget(target); this.R.render(this.scene, this.cam); },
  render(scene, camera) {
    const R = this.R;
    if (!this.enabled) { R.setRenderTarget(null); R.render(scene, camera); return; }
    R.setRenderTarget(this.rt); R.render(scene, camera);
    this.bright.uniforms.t.value = this.rt.texture; this.pass(this.bright, this.h1);
    const b = this.blur.uniforms;
    b.t.value = this.h1.texture; b.dir.value.set(1 / (this.w >> 1), 0); this.pass(this.blur, this.h2);
    b.t.value = this.h2.texture; b.dir.value.set(0, 1 / (this.h >> 1)); this.pass(this.blur, this.h1);
    b.t.value = this.h1.texture; b.dir.value.set(2 / (this.w >> 2), 0); this.pass(this.blur, this.q2);
    b.t.value = this.q2.texture; b.dir.value.set(0, 2 / (this.h >> 2)); this.pass(this.blur, this.q1);
    // sun shafts
    const sp = _v1.copy(Weather.sunDir).multiplyScalar(800).add(camera.position).project(camera);
    const fwd = _v2.set(0, 0, -1).applyQuaternion(camera.quaternion);
    let amt = U.clamp((fwd.dot(Weather.sunDir) - 0.1) / 0.5, 0, 1) * (Weather.cur.sunVis == null ? 1 : Weather.cur.sunVis);
    const ru = this.rays.uniforms;
    ru.t.value = this.h1.texture; ru.sun.value.set(sp.x * .5 + .5, sp.y * .5 + .5); ru.amt.value = amt * (Weather.cur.rays || 0.7);
    this.pass(this.rays, this.r1);
    const c = this.comp.uniforms;
    c.tS.value = this.rt.texture; c.tB1.value = this.h1.texture; c.tB2.value = this.q1.texture; c.tR.value = this.r1.texture;
    const s = Weather.cur.sun; c.rayCol.value.set(s[0], s[1] * .92, s[2] * .8);
    c.exposure.value = Weather.cur.exposure || 1.25;
    c.flash.value = Weather.flashT > 0 ? Weather.flashT * .4 : 0;
    this.pass(this.comp, null);
  }
};
