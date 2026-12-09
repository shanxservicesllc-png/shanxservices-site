// S2 ShanX Streets view: wet night road, emerald lane lights, gold shield signage,
// recycled instanced buildings, coral chevron barriers with spikes, gold rings.
import * as THREE from 'three';
import { S2, laneToX } from './sim.js';
import { hazardTexture, windowTexture, shieldSignTexture, roadTexture, glowTexture } from '../../fx/textures.js';
import { mulberry32 } from '../../core/rng.js';

const EMERALD = new THREE.Color('#12E6A0');
const GOLD = new THREE.Color('#D9A93A');
const HAZARD = new THREE.Color('#FF4D5E');
const VIEW_AHEAD = 80;
const VIEW_BEHIND = 10;

export function createView(app, sim) {
  const root = new THREE.Group();
  const trash = [];
  const T = (o) => { trash.push(o); return o; };
  const cosmetic = mulberry32(0x5eed); // fixed cosmetic layout, independent of sim
  const reduceMotion = () => app.settings.reduceMotion;

  app.scene.background = new THREE.Color('#05090c');
  app.scene.fog = new THREE.Fog('#071014', 20, 85);

  // Road: follows the orb, texture scrolls with distance
  const roadTex = T(roadTexture());
  roadTex.repeat.set(1, 12);
  const roadMat = T(new THREE.MeshStandardMaterial({ map: roadTex, color: '#9fb0b8', metalness: 0.55, roughness: 0.18, envMapIntensity: 0.9 }));
  const road = new THREE.Mesh(T(new THREE.PlaneGeometry(6.4, 120)), roadMat);
  road.rotation.x = -Math.PI / 2;
  root.add(road);
  const walkMat = T(new THREE.MeshStandardMaterial({ color: '#141b20', metalness: 0.3, roughness: 0.6 }));
  const walkGeo = T(new THREE.BoxGeometry(1.8, 0.25, 120));
  const walkL = new THREE.Mesh(walkGeo, walkMat), walkR = new THREE.Mesh(walkGeo, walkMat);
  root.add(walkL, walkR);

  // Lane light strips (edges + center seam), pulse on the beat
  const stripMat = T(new THREE.MeshBasicMaterial({ color: EMERALD.clone().multiplyScalar(1.8) }));
  const stripGeo = T(new THREE.BoxGeometry(0.08, 0.04, 120));
  const strips = [-3.15, 3.15].map((x) => { const m = new THREE.Mesh(stripGeo, stripMat); m.position.x = x; root.add(m); return m; });

  // Lane glow under current lane
  const glowTex = T(glowTexture());
  const laneGlow = new THREE.Mesh(T(new THREE.PlaneGeometry(2.4, 6)), T(new THREE.MeshBasicMaterial({ map: glowTex, color: EMERALD.clone().multiplyScalar(0.8), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  laneGlow.rotation.x = -Math.PI / 2;
  root.add(laneGlow);

  // Buildings: instanced, recycled ring buffer along z
  const BCOUNT = 36, SPACING = 7;
  const winTex = T(windowTexture(cosmetic));
  const bGeo = T(new THREE.BoxGeometry(1, 1, 1));
  const bMat = T(new THREE.MeshStandardMaterial({ color: '#0d1418', metalness: 0.4, roughness: 0.5, emissive: '#ffffff', emissiveMap: winTex, emissiveIntensity: 1.1, map: null }));
  const buildings = new THREE.InstancedMesh(bGeo, bMat, BCOUNT);
  const bData = [];
  for (let i = 0; i < BCOUNT; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    bData.push({ side, slot: Math.floor(i / 2), w: 3 + cosmetic() * 3, h: 6 + cosmetic() * 16, d: 4 + cosmetic() * 2.5, off: cosmetic() * 1.5 });
  }
  // instances move with the street; the base-geometry bounds would cull them
  buildings.frustumCulled = false;
  root.add(buildings);
  // Gold roof edges
  const edgeMat = T(new THREE.MeshBasicMaterial({ color: GOLD.clone().multiplyScalar(1.3) }));
  const edges = new THREE.InstancedMesh(bGeo, edgeMat, BCOUNT);
  edges.frustumCulled = false;
  root.add(edges);

  // Shield signs on alternating buildings
  const signTex = T(shieldSignTexture());
  const signMat = T(new THREE.MeshBasicMaterial({ map: signTex, transparent: true, color: new THREE.Color(1.6, 1.5, 1.2), depthWrite: false, side: THREE.DoubleSide }));
  const signGeo = T(new THREE.PlaneGeometry(2.2, 2.2));
  const SIGNS = 10;
  const signs = [];
  for (let i = 0; i < SIGNS; i++) {
    const m = new THREE.Mesh(signGeo, signMat);
    root.add(m);
    signs.push({ m, side: i % 2 === 0 ? 1 : -1, slot: i * 2 + 1 });
  }

  // Speed streaks
  const STREAKS = reduceMotion() ? 6 : 18;
  const streakGeo = T(new THREE.BoxGeometry(0.03, 0.03, 4));
  const streakMat = T(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.2, 0.6), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  const streaks = [];
  for (let i = 0; i < STREAKS; i++) {
    const m = new THREE.Mesh(streakGeo, streakMat);
    streaks.push({ m, x: (cosmetic() < 0.5 ? -1 : 1) * (3.6 + cosmetic() * 2), y: 0.5 + cosmetic() * 5, z: cosmetic() * 80 });
    root.add(m);
  }

  // Obstacle pools
  const hazTex = T(hazardTexture());
  const barrierGeo = T(new THREE.BoxGeometry(2.0, 1.0, 0.3));
  const barrierMat = T(new THREE.MeshStandardMaterial({ map: hazTex, emissive: '#ffffff', emissiveMap: hazTex, emissiveIntensity: 0.9, roughness: 0.4, metalness: 0.1 }));
  const spikeGeo = T(new THREE.ConeGeometry(0.16, 0.5, 4));
  const spikeMat = T(new THREE.MeshStandardMaterial({ color: HAZARD, emissive: HAZARD, emissiveIntensity: 1.4, roughness: 0.3, flatShading: true }));
  const ringGeo = T(new THREE.TorusGeometry(0.42, 0.06, 10, 40));
  const ringMat = T(new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.2, emissive: '#FFD76A', emissiveIntensity: 0.9 }));
  const POOL = 24;
  const barrierPool = [], ringPool = [];
  for (let i = 0; i < POOL; i++) {
    const g = new THREE.Group();
    const b = new THREE.Mesh(barrierGeo, barrierMat);
    b.position.y = 0.65;
    g.add(b);
    for (let k = 0; k < 4; k++) {
      const sp = new THREE.Mesh(spikeGeo, spikeMat);
      sp.position.set(-0.75 + k * 0.5, 1.4, 0);
      g.add(sp);
    }
    const postL = new THREE.Mesh(spikeGeo, spikeMat); postL.position.set(-1.05, 0.25, 0); postL.rotation.z = Math.PI / 2;
    const postR = new THREE.Mesh(spikeGeo, spikeMat); postR.position.set(1.05, 0.25, 0); postR.rotation.z = -Math.PI / 2;
    g.add(postL, postR);
    g.visible = false;
    root.add(g);
    barrierPool.push(g);
    const r = new THREE.Mesh(ringGeo, ringMat);
    r.visible = false;
    root.add(r);
    ringPool.push(r);
  }

  // Lights
  const key = new THREE.DirectionalLight('#ffe0a8', 1.4);
  key.position.set(-3, 8, 4);
  const hemi = new THREE.HemisphereLight('#3a5a66', '#05080a', 0.55);
  const orbLight = new THREE.PointLight('#12E6A0', 8, 10, 2);
  root.add(key, key.target, hemi, orbLight);

  app.scene.add(root);

  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  const tmpP = new THREE.Vector3(), tmpL = new THREE.Vector3();
  const m4 = new THREE.Matrix4(), e4 = new THREE.Matrix4();
  let first = true;
  let beatPulse = 0;
  let roll = 0;
  let shake = 0;
  const hitFlash = new Map();

  return {
    root,
    onEvent(ev) {
      if (ev.type === 'beat') beatPulse = 1;
      else if (ev.type === 'swap') roll = ev.lane === 1 ? -1 : 1;
      else if (ev.type === 'hit') { shake = 1; hitFlash.set(ev.id, 1); }
      else if (ev.type === 'ring') {
        const it = sim.items[ev.id];
        app.sparks.burst(laneToX(it.lane), 0.9, -it.z, 40, new THREE.Color(1.6, 1.3, 0.5), 3, 1);
      } else if (ev.type === 'dodge') {
        const it = sim.items[ev.id];
        if (ev.combo % 5 === 0) app.sparks.burst(laneToX(it.lane), 1, -it.z, 24, new THREE.Color(0.3, 1.6, 1.0), 2.5, 1);
      }
    },
    update(s, orbPos, dt) {
      const z = -s.dist;
      road.position.z = z - 40;
      roadTex.offset.y = (s.dist / 10) % 1;
      walkL.position.set(-4.1, 0.12, z - 40);
      walkR.position.set(4.1, 0.12, z - 40);
      for (const st of strips) st.position.set(st.position.x, 0.03, z - 40);
      beatPulse = Math.max(0, beatPulse - dt * 4);
      const flashScale = app.settings.reduceFlashes ? 0.3 : 1;
      stripMat.color.copy(EMERALD).multiplyScalar(1.2 + 1.6 * beatPulse * flashScale);
      laneGlow.position.set(orbPos.x, 0.02, orbPos.z - 1);

      // buildings ring buffer: slot k sits at z = base - k*SPACING
      const slots = BCOUNT / 2;
      for (let i = 0; i < BCOUNT; i++) {
        const b = bData[i];
        const slotAbs = Math.floor(s.dist / SPACING) + ((b.slot - Math.floor(s.dist / SPACING)) % slots + slots) % slots - 2;
        const bz = -(slotAbs * SPACING) - b.off;
        const x = b.side * (5.0 + b.w / 2);
        m4.makeScale(b.w, b.h, b.d).setPosition(x, b.h / 2, bz);
        buildings.setMatrixAt(i, m4);
        e4.makeScale(b.w + 0.1, 0.08, b.d + 0.1).setPosition(x, b.h, bz);
        edges.setMatrixAt(i, e4);
      }
      buildings.instanceMatrix.needsUpdate = true;
      edges.instanceMatrix.needsUpdate = true;
      for (const sg of signs) {
        const slotAbs = Math.floor(s.dist / SPACING) + ((sg.slot - Math.floor(s.dist / SPACING)) % slots + slots) % slots - 2;
        sg.m.position.set(sg.side * 4.85, 4.2, -(slotAbs * SPACING) - 2);
        sg.m.rotation.y = sg.side > 0 ? -Math.PI / 2 + 0.35 : Math.PI / 2 - 0.35;
      }

      // streaks
      const sp = Math.min(1, 0.4 + s.tick / 3000);
      for (const st of streaks) {
        let rel = ((st.z - s.dist * 1.6) % 80 + 80) % 80;
        st.m.position.set(st.x, st.y, z - rel + 8);
        st.m.scale.z = 0.6 + sp;
      }

      // obstacles
      let bi = 0, ri = 0;
      for (let i = Math.max(0, s.next - 4); i < s.items.length; i++) {
        const it = s.items[i];
        const rel = it.z - s.dist;
        if (rel > VIEW_AHEAD) break;
        if (rel < -VIEW_BEHIND) continue;
        if (it.kind === 'barrier' && bi < POOL) {
          const g = barrierPool[bi++];
          g.visible = true;
          let f = hitFlash.get(it.id) || 0;
          if (f > 0) { f = Math.max(0, f - dt * 1.5); hitFlash.set(it.id, f); }
          g.position.set(laneToX(it.lane), it.state === 2 ? -0.6 * (1 - f) : 0, -it.z);
          g.rotation.x = it.state === 2 ? -0.9 * (1 - f) : 0;
        } else if (it.kind === 'ring' && ri < POOL && it.state === 0) {
          const r = ringPool[ri++];
          r.visible = true;
          r.position.set(laneToX(it.lane), 0.95, -it.z);
          r.rotation.y = app.time * 3 + i;
        }
      }
      for (; bi < POOL; bi++) barrierPool[bi].visible = false;
      for (; ri < POOL; ri++) ringPool[ri].visible = false;

      orbLight.position.set(orbPos.x, orbPos.y + 0.6, orbPos.z);
      key.position.set(-3, 8, z + 4);
      key.target.position.set(0, 0, z - 6);
      app.orb.group.visible = !(s.invuln > 0 && Math.floor(s.invuln / 4) % 2 === 1);
    },
    camera(cam, s, orbPos, dt) {
      const rm = reduceMotion();
      tmpP.set(orbPos.x * 0.45, 3.1, orbPos.z + 6.2);
      tmpL.set(orbPos.x * 0.6, 0.9, orbPos.z - 7);
      const k = first ? 1 : 1 - Math.exp(-7 * dt);
      first = false;
      camPos.lerp(tmpP, k);
      camLook.lerp(tmpL, k);
      cam.position.copy(camPos);
      shake = Math.max(0, shake - dt * 2.5);
      if (!rm && shake > 0) {
        const a = shake * shake * 0.18;
        cam.position.x += Math.sin(app.time * 71) * a;
        cam.position.y += Math.sin(app.time * 53) * a;
      }
      cam.lookAt(camLook);
      roll *= Math.exp(-5 * dt);
      if (!rm) cam.rotateZ(roll * 0.07);
    },
    dispose() {
      root.removeFromParent();
      for (const o of trash) o.dispose && o.dispose();
      buildings.dispose(); edges.dispose();
      app.scene.fog = null;
      app.orb.group.visible = true;
    },
  };
}
