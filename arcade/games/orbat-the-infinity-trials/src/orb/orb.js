// The ShanX Infinity Orb, fully procedural.
// Layers (inner -> outer): crystal core, plasma, gold infinity band + emerald
// energy channel (passes through the core and out past the shell), glass shell
// (back + front fresnel passes), lattice meridians, halo ring with 13 numbered
// nodes (1 at 12 o'clock, clockwise), lightning arcs, aura, sparks.
import * as THREE from 'three';
import { sampleRing, parallelTransportFrames, buildTubeArrays, haloNodes } from './ringMath.js';
import * as SH from './shaders.js';
import { nodeBadgeAtlas, glowTexture } from '../fx/textures.js';

const C = {
  deep: new THREE.Color('#053B2B'),
  emerald: new THREE.Color('#12E6A0'),
  light: new THREE.Color('#7CFFD0'),
  gold: new THREE.Color('#D9A93A'),
  goldBright: new THREE.Color('#FFD76A'),
  arc: new THREE.Color('#C9FFF0'),
  hazard: new THREE.Color('#FF4D5E'),
};

function tubeGeometry(points, frames, radius, radial) {
  const a = buildTubeArrays(points, frames, radius, radial);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2));
  g.setIndex(new THREE.BufferAttribute(a.index, 1));
  g.computeBoundingSphere();
  return g;
}

export class Orb {
  constructor({ tier, vfxRng, variant = 'halo', scale = 1, mirror = false }) {
    this.mirror = mirror;
    this.tier = tier;
    this.rng = vfxRng;
    this.variant = variant;
    this.group = new THREE.Group();
    this.group.scale.setScalar(scale);
    this.spinGroup = new THREE.Group();
    this.group.add(this.spinGroup);
    // Mirror twin (S4 Perfect Sync): reflect band/core about the horizontal plane.
    // three.js flips the face winding for negative-determinant matrices.
    this.mirrorGroup = new THREE.Group();
    if (mirror) this.mirrorGroup.scale.y = -1;
    this.group.add(this.mirrorGroup);
    this.group.remove(this.spinGroup);
    this.mirrorGroup.add(this.spinGroup);
    this.disposables = [];
    this.charge = 0;     // 0..1
    this.lit = 0;        // nodes lit 0..13
    this.need = 0;       // target node (0 none)
    this.pulseV = 0;
    this.damageV = 0;
    this.time = 0;
    this.reducedFlashes = false;
    this.spin = 0.35;
    this.keyAngle = 0;   // S3: clockwise halo rotation in radians (0 = node 1 at 12 o'clock)
    this.squash = new THREE.Vector3(1, 1, 1);
    this._build();
  }

  _track(...items) { this.disposables.push(...items); return items[0]; }

  _build() {
    const T = this.tier;
    const add = (o, parent = this.spinGroup) => { parent.add(o); return o; };

    // 1. crystal core (elongated octahedron)
    const coreGeo = this._track(new THREE.OctahedronGeometry(0.18, 0));
    const coreMat = this._track(new THREE.MeshStandardMaterial({
      color: C.deep, emissive: C.emerald, emissiveIntensity: 2.0, roughness: 0.15, metalness: 0.1, flatShading: true,
    }));
    this.core = add(new THREE.Mesh(coreGeo, coreMat));
    this.core.scale.set(1, 1.8, 1);
    this.core.renderOrder = 1;

    // 2. plasma
    const plasmaGeo = this._track(new THREE.SphereGeometry(0.78, T.name === 'low' ? 32 : 48, T.name === 'low' ? 20 : 32));
    this.plasmaMat = this._track(new THREE.ShaderMaterial({
      vertexShader: SH.plasmaVert, fragmentShader: SH.plasmaFrag,
      defines: { OCTAVES: T.plasmaOctaves },
      uniforms: {
        uTime: { value: 0 }, uCharge: { value: 0 }, uDamage: { value: 0 },
        uA: { value: C.emerald.clone() }, uB: { value: C.arc.clone() }, uHurt: { value: C.hazard.clone() },
      },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.plasma = add(new THREE.Mesh(plasmaGeo, this.plasmaMat), this.group);
    this.plasma.renderOrder = 2;

    // 3. infinity band (arc-length sampled, parallel-transport framed)
    const { points } = sampleRing(T.ringSeg);
    const frames = parallelTransportFrames(points);
    this.ringPoints = points;
    const ringGeo = this._track(tubeGeometry(points, frames, T.name === 'low' ? 0.055 : 0.06, T.ringRadial));
    this.goldMat = this._track(new THREE.MeshStandardMaterial({
      color: C.gold, metalness: 1, roughness: 0.24, envMapIntensity: 1.5,
      emissive: new THREE.Color('#2A1A02'), emissiveIntensity: 0.6,
    }));
    this.ring = add(new THREE.Mesh(ringGeo, this.goldMat));
    this.ring.renderOrder = 3;
    if (T.filament) {
      const chGeo = this._track(tubeGeometry(points, frames, 0.066, Math.max(6, T.ringRadial - 2)));
      this.channelMat = this._track(new THREE.ShaderMaterial({
        vertexShader: SH.channelVert, fragmentShader: SH.channelFrag,
        uniforms: { uTime: { value: 0 }, uCharge: { value: 0 } },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      this.channel = add(new THREE.Mesh(chGeo, this.channelMat));
      this.channel.renderOrder = 4;
    }

    // 5. glass shell, back then front
    const shellGeo = this._track(new THREE.SphereGeometry(1, T.name === 'low' ? 32 : 64, T.name === 'low' ? 24 : 48));
    const mkShell = (side, s) => this._track(new THREE.ShaderMaterial({
      vertexShader: SH.fresnelVert, fragmentShader: SH.shellFrag,
      uniforms: {
        uDeep: { value: C.deep.clone() }, uLight: { value: C.light.clone() }, uHurt: { value: C.hazard.clone() },
        uPulse: { value: 0 }, uDamage: { value: 0 }, uSide: { value: s },
      },
      transparent: true, depthWrite: false, side,
    }));
    this.shellBack = add(new THREE.Mesh(shellGeo, mkShell(THREE.BackSide, -1)), this.group);
    this.shellFront = add(new THREE.Mesh(shellGeo, mkShell(THREE.FrontSide, 1)), this.group);
    this.shellBack.renderOrder = 5;
    this.shellFront.renderOrder = 6;

    // lattice meridians (HIGH/MED)
    if (T.meridians) {
      const merGeo = this._track(new THREE.TorusGeometry(1.0, 0.008, 4, 96));
      const lattice = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const m = new THREE.Mesh(merGeo, this.goldMat);
        m.rotation.y = (i * Math.PI) / 3;
        lattice.add(m);
      }
      const eq = new THREE.Mesh(merGeo, this.goldMat);
      eq.rotation.x = Math.PI / 2;
      lattice.add(eq);
      this.lattice = add(lattice, this.group);
    }

    // 4. halo ring + 13 nodes (billboarded group)
    this.nodeGroup = add(new THREE.Group(), this.group);
    if (this.variant === 'halo') {
      const haloGeo = this._track(new THREE.TorusGeometry(1.14, 0.014, 6, 128));
      this.halo = new THREE.Mesh(haloGeo, this.goldMat);
      this.nodeGroup.add(this.halo);
    }
    const atlas = this._track(nodeBadgeAtlas());
    this.nodes = [];
    const pos = haloNodes(1.14);
    if (this.mirror) for (const p of pos) p[1] = -p[1]; // node 1 at 6 o'clock, order reflected
    for (let i = 0; i < 13; i++) {
      const g = this._track(new THREE.PlaneGeometry(0.26, 0.26));
      const uv = g.attributes.uv;
      const cx = i % 4, cy = Math.floor(i / 4);
      for (let k = 0; k < uv.count; k++) {
        uv.setXY(k, (cx + uv.getX(k)) / 4, 1 - (cy + 1 - uv.getY(k)) / 4);
      }
      const m = this._track(new THREE.MeshBasicMaterial({ map: atlas, transparent: true, depthWrite: false, toneMapped: true }));
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(pos[i][0], pos[i][1], 0.02);
      mesh.renderOrder = 8;
      this.nodeGroup.add(mesh);
      this.nodes.push({ mesh, mat: m, flash: 0 });
    }

    // 6. arcs (preallocated ribbon buffer)
    this._buildArcs();

    // aura + sparks
    this.glowTex = this._track(glowTexture());
    const auraMat = this._track(new THREE.SpriteMaterial({
      map: this.glowTex, color: C.emerald, transparent: true, opacity: 0.28,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.aura = new THREE.Sprite(auraMat);
    this.aura.scale.setScalar(3.4);
    this.aura.renderOrder = 0;
    this.group.add(this.aura);
    const flareMat = this._track(new THREE.SpriteMaterial({
      map: this.glowTex, color: new THREE.Color(2.2, 2.0, 1.2), transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
    }));
    this.flare = new THREE.Sprite(flareMat);
    this.flare.scale.setScalar(0.55);
    this.flare.renderOrder = 9;
    this.group.add(this.flare);
  }

  _buildArcs() {
    const T = this.tier;
    this.arcCount = T.arcs;
    this.arcPts = (1 << T.arcLevels) + 1;
    const verts = this.arcCount * this.arcPts * 2;
    this.arcPos = new Float32Array(verts * 3);
    this.arcAlpha = new Float32Array(verts);
    const uv = new Float32Array(verts * 2);
    const idx = [];
    for (let a = 0; a < this.arcCount; a++) {
      for (let p = 0; p < this.arcPts; p++) {
        const v = (a * this.arcPts + p) * 2;
        uv[v * 2] = p / (this.arcPts - 1); uv[v * 2 + 1] = 0;
        uv[v * 2 + 2] = p / (this.arcPts - 1); uv[v * 2 + 3] = 1;
        if (p < this.arcPts - 1) idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
      }
    }
    const g = this._track(new THREE.BufferGeometry());
    this.arcPosAttr = new THREE.BufferAttribute(this.arcPos, 3).setUsage(THREE.DynamicDrawUsage);
    this.arcAlphaAttr = new THREE.BufferAttribute(this.arcAlpha, 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.arcPosAttr);
    g.setAttribute('aAlpha', this.arcAlphaAttr);
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
    this.arcMat = this._track(new THREE.ShaderMaterial({
      vertexShader: SH.arcVert, fragmentShader: SH.arcFrag,
      uniforms: { uCore: { value: C.arc.clone() }, uGlow: { value: C.emerald.clone() }, uMax: { value: 1 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }));
    this.arcs = new THREE.Mesh(g, this.arcMat);
    this.arcs.renderOrder = 7;
    this.arcs.frustumCulled = false;
    this.group.add(this.arcs);
    this.arcLife = new Float32Array(this.arcCount);
    this.arcMaxLife = new Float32Array(this.arcCount);
    this.arcTimer = 0;
    this._tmp = { a: new THREE.Vector3(), b: new THREE.Vector3(), d: new THREE.Vector3(), v: new THREE.Vector3(), o: new THREE.Vector3() };
    this._line = new Float32Array(this.arcPts * 3);
  }

  // Midpoint-displacement bolt from core to a node, written into the ribbon buffer.
  _spawnArc(slot, viewDirLocal) {
    const r = this.rng;
    const lit = Math.max(1, this.lit);
    const target = this.nodes[r.int(lit)].mesh;
    const { a, b, d, o } = this._tmp;
    a.set(r.range(-0.05, 0.05), r.range(-0.2, 0.2), r.range(-0.05, 0.05));
    b.copy(target.position).applyQuaternion(this.nodeGroup.quaternion).multiplyScalar(0.97);
    const L = this._line, n = this.arcPts;
    L[0] = a.x; L[1] = a.y; L[2] = a.z;
    L[(n - 1) * 3] = b.x; L[(n - 1) * 3 + 1] = b.y; L[(n - 1) * 3 + 2] = b.z;
    let disp = 0.18 * a.distanceTo(b);
    for (let step = n - 1; step > 1; step >>= 1) {
      const half = step >> 1;
      for (let i = half; i < n - 1; i += step) {
        const i0 = (i - half) * 3, i1 = (i + half) * 3, im = i * 3;
        for (let k = 0; k < 3; k++) L[im + k] = (L[i0 + k] + L[i1 + k]) * 0.5 + (r() * 2 - 1) * disp;
      }
      disp *= 0.55;
    }
    // ribbon: offset perpendicular to segment and view direction
    const w = 0.022;
    const base = slot * n * 2;
    for (let i = 0; i < n; i++) {
      const j0 = Math.max(0, i - 1) * 3, j1 = Math.min(n - 1, i + 1) * 3;
      d.set(L[j1] - L[j0], L[j1 + 1] - L[j0 + 1], L[j1 + 2] - L[j0 + 2]);
      o.crossVectors(d, viewDirLocal).normalize().multiplyScalar(w);
      const v = (base + i * 2) * 3;
      this.arcPos[v] = L[i * 3] + o.x; this.arcPos[v + 1] = L[i * 3 + 1] + o.y; this.arcPos[v + 2] = L[i * 3 + 2] + o.z;
      this.arcPos[v + 3] = L[i * 3] - o.x; this.arcPos[v + 4] = L[i * 3 + 1] - o.y; this.arcPos[v + 5] = L[i * 3 + 2] - o.z;
    }
    this.arcMaxLife[slot] = this.arcLife[slot] = 0.08 + r() * 0.05;
  }

  setCharge(lit) {
    this.lit = lit;
    this.charge = lit / 13;
  }
  setNeed(n) { this.need = n; }
  pulse(s = 1) { this.pulseV = Math.max(this.pulseV, s); }
  damage() { this.damageV = 1; }
  flashNode(n) { if (n >= 1 && n <= 13) this.nodes[n - 1].flash = 1; }

  // dt in seconds (render time). camera used for billboarding.
  update(dt, camera) {
    this.time += dt;
    const t = this.time;
    this.pulseV = Math.max(0, this.pulseV - dt * 3);
    this.damageV = Math.max(0, this.damageV - dt * 2.2);
    const flicker = this.damageV > 0 ? (Math.floor(t * 20) % 2) * this.damageV : 0;

    this.spinGroup.rotation.y = Math.sin(t * 0.4) * 0.5 + this.spin * 0.2;
    this.spinGroup.rotation.z = Math.sin(t * 0.27) * 0.06;
    this.core.rotation.y = -t * 0.6;
    if (this.lattice) this.lattice.rotation.y = t * 0.15;

    const ch = this.charge + this.pulseV * 0.4;
    this.plasmaMat.uniforms.uTime.value = t;
    this.plasmaMat.uniforms.uCharge.value = Math.min(1.4, ch);
    this.plasmaMat.uniforms.uDamage.value = flicker;
    if (this.channelMat) {
      this.channelMat.uniforms.uTime.value = t;
      this.channelMat.uniforms.uCharge.value = Math.min(1.2, ch);
    }
    const pulse = this.reducedFlashes ? this.pulseV * 0.3 : this.pulseV;
    this.shellFront.material.uniforms.uPulse.value = pulse;
    this.shellFront.material.uniforms.uDamage.value = flicker * 0.6;
    this.shellBack.material.uniforms.uDamage.value = flicker * 0.6;
    this.core.material.emissiveIntensity = 1.6 + 2.4 * ch;
    this.flare.material.opacity = 0.45 + 0.5 * ch;
    this.flare.scale.setScalar(0.4 + 0.35 * ch);
    this.aura.material.opacity = 0.18 + 0.22 * ch;

    // billboard the halo so numerals always face the viewer, clockwise from top
    if (camera) {
      this.group.updateWorldMatrix(true, false);
      const pq = this.group.getWorldQuaternion(this._q || (this._q = new THREE.Quaternion()));
      this.nodeGroup.quaternion.copy(pq).invert().multiply(camera.quaternion);
      if (this.keyAngle) {
        // turn the halo clockwise (as seen by the viewer) so node 1 marks the key direction
        this._kq = this._kq || new THREE.Quaternion();
        this._kz = this._kz || new THREE.Vector3(0, 0, 1);
        this.nodeGroup.quaternion.multiply(this._kq.setFromAxisAngle(this._kz, -this.keyAngle));
      }
    }

    for (let i = 0; i < 13; i++) {
      const nd = this.nodes[i];
      nd.flash = Math.max(0, nd.flash - dt * 6);
      const on = i < this.lit;
      const target = this.need > 0 && Math.abs(i + 1 - this.need) <= 1;
      let k = on ? 1.35 : 0.42;
      const col = nd.mat.color;
      if (target && !on) {
        const p = 0.55 + 0.25 * Math.sin(t * 6);
        col.setRGB(0.35 * p, 1.2 * p, 0.8 * p);
      } else if (on) {
        col.setRGB(k * 1.25, k * 1.1, k * 0.75);
      } else col.setRGB(k, k, k);
      if (nd.flash > 0) col.multiplyScalar(1 + (this.reducedFlashes ? 0.5 : 2.2) * nd.flash);
      const sc = 1 + 0.25 * nd.flash + (on ? 0.06 : 0);
      nd.mesh.scale.setScalar(sc);
    }

    // arcs
    const active = Math.min(this.arcCount, 1 + Math.round(this.charge * (this.arcCount - 1)) + (this.damageV > 0.3 ? 2 : 0));
    const rate = this.reducedFlashes ? 0.34 : 0.08;
    this.arcMat.uniforms.uMax.value = this.reducedFlashes ? 0.6 : 1;
    this.arcMat.uniforms.uGlow.value.copy(this.damageV > 0.2 ? C.hazard : C.emerald);
    this.arcTimer -= dt;
    let dirty = false;
    if (camera) {
      const v = this._tmp.v;
      camera.getWorldPosition(v);
      this.group.worldToLocal(v).normalize();
      if (this.arcTimer <= 0) {
        this.arcTimer = rate + this.rng.range(-0.02, 0.02);
        for (let i = 0; i < active; i++) if (this.rng() < 0.7) this._spawnArc(i, v);
        dirty = true;
      }
    }
    for (let i = 0; i < this.arcCount; i++) {
      this.arcLife[i] = i < active ? Math.max(0, this.arcLife[i] - dt) : 0;
      const al = this.arcMaxLife[i] > 0 ? this.arcLife[i] / this.arcMaxLife[i] : 0;
      const base = i * this.arcPts * 2;
      for (let p = 0; p < this.arcPts * 2; p++) this.arcAlpha[base + p] = al;
    }
    this.arcAlphaAttr.needsUpdate = true;
    if (dirty) this.arcPosAttr.needsUpdate = true;
  }

  dispose() {
    this.group.removeFromParent();
    for (const d of this.disposables) d.dispose && d.dispose();
    this.disposables.length = 0;
  }
}
