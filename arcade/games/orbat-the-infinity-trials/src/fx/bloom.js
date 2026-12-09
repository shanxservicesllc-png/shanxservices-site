// Self-contained bloom: HDR scene target -> bright pass -> separable blur at
// reduced resolution -> composite with ACES tone mapping + sRGB output.
// Used on HIGH (half res) and MED (quarter res). LOW renders directly.
import * as THREE from 'three';

const QUAD_VERT = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const BRIGHT = /* glsl */ `
uniform sampler2D tMap; uniform float uThreshold; varying vec2 vUv;
void main(){
  vec3 c = texture2D(tMap, vUv).rgb;
  float l = max(c.r, max(c.g, c.b));
  float k = smoothstep(uThreshold, uThreshold + 0.6, l);
  gl_FragColor = vec4(min(c * k, vec3(8.0)), 1.0);
}`;

const BLUR = /* glsl */ `
uniform sampler2D tMap; uniform vec2 uDir; varying vec2 vUv;
void main(){
  vec3 s = texture2D(tMap, vUv).rgb * 0.2270270270;
  s += texture2D(tMap, vUv + uDir * 1.3846153846).rgb * 0.3162162162;
  s += texture2D(tMap, vUv - uDir * 1.3846153846).rgb * 0.3162162162;
  s += texture2D(tMap, vUv + uDir * 3.2307692308).rgb * 0.0702702703;
  s += texture2D(tMap, vUv - uDir * 3.2307692308).rgb * 0.0702702703;
  gl_FragColor = vec4(s, 1.0);
}`;

const COMPOSITE = /* glsl */ `
uniform sampler2D tScene; uniform sampler2D tBloom; uniform float uStrength; uniform float uVignette;
varying vec2 vUv;
void main(){
  vec3 c = texture2D(tScene, vUv).rgb + texture2D(tBloom, vUv).rgb * uStrength;
  vec2 q = vUv - 0.5;
  c *= 1.0 - uVignette * dot(q, q) * 1.6;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Bloom {
  constructor(renderer, { scale = 0.5, msaa = 0 } = {}) {
    this.renderer = renderer;
    this.scale = scale;
    this.strength = 0.85;
    this.boost = 0;
    const gl = renderer.getContext();
    const half = renderer.extensions.has('EXT_color_buffer_half_float') || renderer.extensions.has('EXT_color_buffer_float');
    const type = half ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.type = type;
    const opts = { type, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.sceneRT = new THREE.WebGLRenderTarget(4, 4, { ...opts, depthBuffer: true, samples: gl instanceof WebGL2RenderingContext ? msaa : 0 });
    this.rtA = new THREE.WebGLRenderTarget(4, 4, opts);
    this.rtB = new THREE.WebGLRenderTarget(4, 4, opts);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    this.brightMat = new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: BRIGHT, uniforms: { tMap: { value: null }, uThreshold: { value: 0.9 } }, depthTest: false, depthWrite: false, toneMapped: false });
    this.blurMat = new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: BLUR, uniforms: { tMap: { value: null }, uDir: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false, toneMapped: false });
    this.compMat = new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: COMPOSITE, uniforms: { tScene: { value: null }, tBloom: { value: null }, uStrength: { value: 1 }, uVignette: { value: 0.55 } }, depthTest: false, depthWrite: false, toneMapped: true });
    this.w = 0; this.h = 0;
  }

  setSize(w, h) {
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    this.sceneRT.setSize(w, h);
    const bw = Math.max(2, Math.floor(w * this.scale)), bh = Math.max(2, Math.floor(h * this.scale));
    this.rtA.setSize(bw, bh);
    this.rtB.setSize(bw, bh);
    this.bw = bw; this.bh = bh;
  }

  _pass(mat, target) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.camera);
  }

  render(scene, camera) {
    const r = this.renderer;
    r.setRenderTarget(this.sceneRT);
    r.clear();
    r.render(scene, camera);
    this.brightMat.uniforms.tMap.value = this.sceneRT.texture;
    this._pass(this.brightMat, this.rtA);
    const dir = this.blurMat.uniforms.uDir.value;
    for (let i = 0; i < 2; i++) {
      const sp = 1 + i;
      this.blurMat.uniforms.tMap.value = this.rtA.texture;
      dir.set(sp / this.bw, 0);
      this._pass(this.blurMat, this.rtB);
      this.blurMat.uniforms.tMap.value = this.rtB.texture;
      dir.set(0, sp / this.bh);
      this._pass(this.blurMat, this.rtA);
    }
    this.compMat.uniforms.tScene.value = this.sceneRT.texture;
    this.compMat.uniforms.tBloom.value = this.rtA.texture;
    this.compMat.uniforms.uStrength.value = this.strength + this.boost;
    this._pass(this.compMat, null);
  }

  dispose() {
    this.sceneRT.dispose(); this.rtA.dispose(); this.rtB.dispose();
    this.quad.geometry.dispose();
    this.brightMat.dispose(); this.blurMat.dispose(); this.compMat.dispose();
  }
}
