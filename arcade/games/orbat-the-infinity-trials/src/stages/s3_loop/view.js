// S3 Infinity Loop view: emerald-to-gold ring tunnel, notched gate rings, a gold
// key beam from the orb (with node 1 on the halo) that turns clockwise per press.
import * as THREE from 'three';
import { S3 } from './sim.js';
import { glowTexture } from '../../fx/textures.js';

const GOLD = new THREE.Color('#D9A93A');
const EMERALD = new THREE.Color('#12E6A0');
const HAZARD = new THREE.Color('#FF4D5E');
const R = 1.5;          // gate radius
const GAP = 1.15;       // notch width (radians)
const QUARTER = Math.PI / 2;

export function createView(app, sim) {
  const root = new THREE.Group();
  const trash = [];
  const T = (o) => { trash.push(o); return o; };
  app.scene.background = new THREE.Color('#010806');
  app.scene.fog = new THREE.Fog('#03140f', 12, 70);

  // Decor tunnel: thin rings, recycled, emerald -> gold
  const DECOR = 34, SP = 3;
  const decorGeo = T(new THREE.TorusGeometry(2.9, 0.025, 3, 40));
  const decorMat = T(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const decor = new THREE.InstancedMesh(decorGeo, decorMat, DECOR);
  decor.frustumCulled = false;
  const c = new THREE.Color();
  for (let i = 0; i < DECOR; i++) {
    c.copy(EMERALD).lerp(new THREE.Color('#FFD76A'), (i % 6) / 5).multiplyScalar(i % 3 === 0 ? 0.55 : 0.22);
    decor.setColorAt(i, c);
  }
  root.add(decor);

  // Radial streaks along the tunnel wall
  const STREAK = app.settings.reduceMotion ? 8 : 20;
  const streakGeo = T(new THREE.BoxGeometry(0.025, 0.025, 5));
  const streakMat = T(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 1.0, 0.45), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
  const streaks = new THREE.InstancedMesh(streakGeo, streakMat, STREAK);
  streaks.frustumCulled = false;
  root.add(streaks);
  const streakSeed = [];
  for (let i = 0; i < STREAK; i++) streakSeed.push({ a: (i / STREAK) * Math.PI * 2 + i * 0.37, r: 2.2 + (i % 3) * 0.2, z: (i * 23) % 70 });

  // Vanishing point glow
  const glowTex = T(glowTexture());
  const vp = new THREE.Sprite(T(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(1.6, 1.3, 0.6), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })));
  vp.scale.setScalar(16);
  root.add(vp);

  // Gate pool: torus with a notch + glowing slot marker + gold end caps
  const gateGeo = T(new THREE.TorusGeometry(R, 0.15, app.tier.name === 'low' ? 8 : 10, app.tier.name === 'low' ? 40 : 56, Math.PI * 2 - GAP));
  const capGeo = T(new THREE.SphereGeometry(0.19, 16, 12));
  const slotGeo = T(new THREE.PlaneGeometry(1.5, 1.5));
  const goldMat = T(new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.22, envMapIntensity: 1.5, emissive: '#3a2604', emissiveIntensity: 0.5 }));
  const POOL = 8;
  const gates = [];
  for (let i = 0; i < POOL; i++) {
    const g = new THREE.Group();
    const bodyMat = T(new THREE.MeshStandardMaterial({ color: i % 2 ? '#0d5a40' : GOLD, metalness: i % 2 ? 0.3 : 1, roughness: 0.25, emissive: i % 2 ? '#0a8a5c' : '#3a2604', emissiveIntensity: i % 2 ? 0.8 : 0.5, envMapIntensity: 1.4 }));
    const body = new THREE.Mesh(gateGeo, bodyMat);
    g.add(body);
    const capA = new THREE.Mesh(capGeo, goldMat), capB = new THREE.Mesh(capGeo, goldMat);
    g.add(capA, capB);
    const slotMat = T(new THREE.MeshBasicMaterial({ map: glowTex, color: EMERALD.clone().multiplyScalar(2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const slot = new THREE.Mesh(slotGeo, slotMat);
    g.add(slot);
    g.visible = false;
    root.add(g);
    gates.push({ g, body, bodyMat, capA, capB, slot, slotMat, baseEmissive: bodyMat.emissive.clone(), flash: 0, flashColor: new THREE.Color(), id: -1 });
  }

  function placeGate(gt, gap) {
    const a = gap * QUARTER;                 // clockwise from 12 o'clock
    const phi = Math.PI / 2 - a;             // standard angle of the notch centre
    gt.body.rotation.z = phi + GAP / 2;      // arc starts after the notch
    const e1 = phi + GAP / 2, e2 = phi - GAP / 2;
    gt.capA.position.set(Math.cos(e1) * R, Math.sin(e1) * R, 0);
    gt.capB.position.set(Math.cos(e2) * R, Math.sin(e2) * R, 0);
    gt.slot.position.set(Math.cos(phi) * R, Math.sin(phi) * R, 0.02);
  }

  // Key beam (gold) from the orb toward the key direction
  const key = new THREE.Group();
  const beamGeo = T(new THREE.CylinderGeometry(0.035, 0.035, R - 0.45, 8));
  beamGeo.translate(0, (R - 0.45) / 2 + 0.45, 0);
  const beamMat = T(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.7, 0.6), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  key.add(new THREE.Mesh(beamGeo, beamMat));
  const tipGeo = T(new THREE.ConeGeometry(0.12, 0.3, 4));
  tipGeo.translate(0, R - 0.1, 0);
  key.add(new THREE.Mesh(tipGeo, beamMat));
  root.add(key);

  // Lights
  const hemi = new THREE.HemisphereLight('#3fa889', '#020403', 0.8);
  const keyL = new THREE.DirectionalLight('#ffe2a8', 1.6);
  keyL.position.set(-2, 3, 4);
  const pl = new THREE.PointLight('#12E6A0', 6, 8, 2);
  root.add(hemi, keyL, keyL.target, pl);
  app.scene.add(root);

  let shown = 0;          // displayed key angle (continuous, clockwise)
  let beatPulse = 0, shake = 0;
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  let first = true;

  return {
    root,
    onEvent(ev) {
      if (ev.type === 'beat') beatPulse = 1;
      else if (ev.type === 'ring:pass' || ev.type === 'ring:miss') {
        const gt = gates.find((x) => x.id === ev.id);
        const r = sim.items[ev.id];
        if (gt) {
          gt.flash = 1;
          gt.flashColor.copy(ev.type === 'ring:pass' ? (ev.judge === 'PERFECT' ? new THREE.Color('#FFD76A') : EMERALD) : HAZARD);
        }
        if (ev.type === 'ring:pass') {
          const a = r.gap * QUARTER;
          app.sparks.burst(Math.sin(a) * R, Math.cos(a) * R, -r.z, ev.judge === 'PERFECT' ? 60 : 30, new THREE.Color(1.6, 1.3, 0.5), 3);
        } else shake = 1;
      }
    },
    update(s, orbPos, dt) {
      const z = -s.dist;
      // decor recycle
      const m4 = this._m4 || (this._m4 = new THREE.Matrix4());
      const base = Math.floor(s.dist / SP);
      for (let i = 0; i < DECOR; i++) {
        const slotAbs = base + ((i - base) % DECOR + DECOR) % DECOR - 2;
        const pulse = 1 + 0.04 * beatPulse * (app.settings.reduceFlashes ? 0.3 : 1);
        m4.makeScale(pulse, pulse, 1).setPosition(0, 0, -slotAbs * SP);
        decor.setMatrixAt(i, m4);
      }
      decor.instanceMatrix.needsUpdate = true;
      beatPulse = Math.max(0, beatPulse - dt * 4);
      for (let i = 0; i < STREAK; i++) {
        const st = streakSeed[i];
        const rel = ((st.z - s.dist * 1.5) % 70 + 70) % 70;
        m4.makeTranslation(Math.cos(st.a) * st.r, Math.sin(st.a) * st.r, z - rel + 6);
        streaks.setMatrixAt(i, m4);
      }
      streaks.instanceMatrix.needsUpdate = true;
      vp.position.set(0, 0, z - 60);

      // gates
      let gi = 0;
      for (let i = Math.max(0, s.next - 2); i < s.items.length && gi < POOL; i++) {
        const r = s.items[i];
        const rel = r.z - s.dist;
        if (rel > 75) break;
        if (rel < -6) continue;
        const gt = gates[gi++];
        if (gt.id !== r.id) { gt.id = r.id; gt.flash = 0; placeGate(gt, r.gap); }
        gt.g.visible = true;
        gt.g.position.set(0, 0, -r.z);
        gt.flash = Math.max(0, gt.flash - dt * 2.5);
        const next = i === s.next;
        // the next gate is bright; later gates are dimmed so the notch to aim at stands out
        gt.bodyMat.emissive.copy(gt.flash > 0 ? gt.flashColor : gt.baseEmissive).multiplyScalar((next ? 1.4 : 0.35) + 2.5 * gt.flash);
        gt.slotMat.color.copy(EMERALD).multiplyScalar(next ? 3.2 + Math.sin(app.time * 10) * 0.6 : 0.5);
        gt.slot.visible = r.state !== 2;
      }
      for (; gi < POOL; gi++) { gates[gi].g.visible = false; gates[gi].id = -1; }

      // key beam follows the turn count, always clockwise
      const target = s.turns * QUARTER;
      const rm = app.settings.reduceMotion;
      shown += (target - shown) * (1 - Math.exp(-(rm ? 30 : 18) * dt));
      if (Math.abs(target - shown) < 1e-3) shown = target;
      key.position.copy(orbPos);
      key.rotation.z = -shown;
      app.orb.keyAngle = shown;
      const aligned = s.items[s.next] && s.items[s.next].gap === s.orient;
      beamMat.color.setRGB(aligned ? 1.2 : 2.2, aligned ? 2.4 : 1.7, aligned ? 1.2 : 0.6);
      pl.position.set(orbPos.x, orbPos.y, orbPos.z + 0.5);
    },
    camera(cam, s, orbPos, dt) {
      const k = first ? 1 : 1 - Math.exp(-8 * dt);
      first = false;
      camPos.lerp(new THREE.Vector3(0, 0.25, orbPos.z + 6.4), k);
      camLook.lerp(new THREE.Vector3(0, 0, orbPos.z - 10), k);
      cam.position.copy(camPos);
      shake = Math.max(0, shake - dt * 2.5);
      if (shake > 0 && !app.settings.reduceMotion) {
        const a = shake * shake * 0.12;
        cam.position.x += Math.sin(app.time * 67) * a;
        cam.position.y += Math.sin(app.time * 59) * a;
      }
      cam.lookAt(camLook);
    },
    dispose() {
      root.removeFromParent();
      for (const o of trash) o.dispose && o.dispose();
      decor.dispose(); streaks.dispose();
      app.scene.fog = null;
      app.orb.keyAngle = 0;
    },
  };
}

export { S3 };
