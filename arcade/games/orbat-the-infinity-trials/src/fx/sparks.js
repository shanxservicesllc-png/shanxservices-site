// Pooled additive spark particles. Cosmetic only (uses the VFX RNG).
import * as THREE from 'three';

const VERT = /* glsl */ `
attribute float aLife;
attribute vec3 aColor;
uniform float uScale;
varying float vLife;
varying vec3 vColor;
void main(){
  vLife = aLife;
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = uScale * (0.4 + aLife) / max(0.1, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */ `
varying float vLife;
varying vec3 vColor;
void main(){
  vec2 d = gl_PointCoord - 0.5;
  float a = smoothstep(0.5, 0.0, length(d)) * vLife;
  if (a <= 0.001) discard;
  gl_FragColor = vec4(vColor * a * 2.0, a);
}`;

export class Sparks {
  constructor(count, rng) {
    this.count = count;
    this.rng = rng;
    this.pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    this.decay = new Float32Array(count);
    this.col = new Float32Array(count * 3);
    this.cursor = 0;
    const g = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.lifeAttr = new THREE.BufferAttribute(this.life, 1).setUsage(THREE.DynamicDrawUsage);
    this.colAttr = new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.posAttr);
    g.setAttribute('aLife', this.lifeAttr);
    g.setAttribute('aColor', this.colAttr);
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      uniforms: { uScale: { value: 60 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    this.alive = 0;
  }

  setPixelScale(px) { this.mat.uniforms.uScale.value = 60 * px; }

  burst(x, y, z, n, color, speed = 3, up = 0) {
    const r = this.rng;
    for (let i = 0; i < n; i++) {
      const k = this.cursor;
      this.cursor = (this.cursor + 1) % this.count;
      // random direction on sphere without trig in hot path is fine here (cosmetic)
      let dx = r() * 2 - 1, dy = r() * 2 - 1, dz = r() * 2 - 1;
      const l = Math.hypot(dx, dy, dz) || 1;
      const s = speed * (0.3 + r() * 0.7) / l;
      dx *= s; dy = dy * s + up; dz *= s;
      this.pos[k * 3] = x; this.pos[k * 3 + 1] = y; this.pos[k * 3 + 2] = z;
      this.vel[k * 3] = dx; this.vel[k * 3 + 1] = dy; this.vel[k * 3 + 2] = dz;
      this.life[k] = 1;
      this.decay[k] = 1.2 + r() * 1.4;
      this.col[k * 3] = color.r; this.col[k * 3 + 1] = color.g; this.col[k * 3 + 2] = color.b;
    }
    this.alive = this.count;
  }

  update(dt) {
    if (this.alive === 0) return;
    let any = 0;
    const drag = Math.exp(-2.2 * dt);
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) continue;
      any++;
      this.life[i] = Math.max(0, this.life[i] - this.decay[i] * dt);
      const j = i * 3;
      this.vel[j] *= drag; this.vel[j + 1] = this.vel[j + 1] * drag - 2.5 * dt; this.vel[j + 2] *= drag;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
    }
    this.alive = any;
    this.posAttr.needsUpdate = true;
    this.lifeAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
  }

  dispose() {
    this.points.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
  }
}
