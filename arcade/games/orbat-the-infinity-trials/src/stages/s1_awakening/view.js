// S1 Awakening view: dark emerald chamber, gold gates, launch pads, trajectory preview.
// Reads the simulation state only; never writes to it.
import * as THREE from 'three';
import { S1, nodesForCharge } from './sim.js';
import { floorRingTexture, glowTexture } from '../../fx/textures.js';

const GOLD = new THREE.Color('#D9A93A');
const EMERALD = new THREE.Color('#12E6A0');
const HAZARD = new THREE.Color('#FF4D5E');

function labelTexture(text) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.font = '900 84px "Segoe UI", Roboto, Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 8; g.strokeStyle = '#02150F';
  g.strokeText(text, 64, 68);
  g.fillStyle = '#FFE9A3';
  g.fillText(text, 64, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createView(app, sim) {
  const root = new THREE.Group();
  const trash = [];
  const T = (o) => { trash.push(o); return o; };

  app.scene.background = new THREE.Color('#020d0b');
  app.scene.fog = new THREE.FogExp2('#04191a', 0.045);

  // Floor
  const floorMat = T(new THREE.MeshStandardMaterial({ color: '#05201a', metalness: 0.7, roughness: 0.32, envMapIntensity: 0.6 }));
  const floor = new THREE.Mesh(T(new THREE.PlaneGeometry(40, 90)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -30);
  root.add(floor);

  // Pads with emissive ring decals
  const ringTex = T(floorRingTexture());
  const padTopMat = T(new THREE.MeshBasicMaterial({ map: ringTex, color: new THREE.Color(1.4, 1.4, 1.4), transparent: true, depthWrite: false }));
  const padGeo = T(new THREE.CylinderGeometry(1.5, 1.7, 0.18, 48));
  const padMat = T(new THREE.MeshStandardMaterial({ color: '#2b2208', metalness: 1, roughness: 0.3 }));
  const padRimGeo = T(new THREE.TorusGeometry(1.5, 0.05, 8, 64));
  const goldMat = T(new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.22, envMapIntensity: 1.5 }));
  const decalGeo = T(new THREE.CircleGeometry(1.45, 48));
  for (let i = 0; i <= S1.gateCount; i++) {
    const z = -i * S1.padSpacing;
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(0, 0.09, z);
    root.add(pad);
    const rim = new THREE.Mesh(padRimGeo, goldMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 0.19, z);
    root.add(rim);
    const decal = new THREE.Mesh(decalGeo, padTopMat);
    decal.rotation.x = -Math.PI / 2;
    decal.position.set(0, 0.185, z);
    root.add(decal);
  }

  // Gates
  const gateGeo = T(new THREE.TorusGeometry(0.95, 0.075, 14, 72));
  const gateGlowGeo = T(new THREE.TorusGeometry(0.86, 0.02, 6, 72));
  const glowTex = T(glowTexture());
  const gates = sim.gates.map((g, i) => {
    const grp = new THREE.Group();
    const y = S1.baseY + g.need * S1.nodeHeight; // apex at mid-flight = baseY + nodes*h
    grp.position.set(0, y, -g.z);
    const torus = new THREE.Mesh(gateGeo, goldMat);
    grp.add(torus);
    const glowMat = T(new THREE.MeshBasicMaterial({ color: EMERALD.clone().multiplyScalar(2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const glow = new THREE.Mesh(gateGlowGeo, glowMat);
    grp.add(glow);
    const haze = new THREE.Sprite(T(new THREE.SpriteMaterial({ map: glowTex, color: EMERALD, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false })));
    haze.scale.setScalar(2.6);
    grp.add(haze);
    const lbl = new THREE.Sprite(T(new THREE.SpriteMaterial({ map: T(labelTexture(String(g.need))), transparent: true, depthWrite: false })));
    lbl.scale.setScalar(0.8);
    lbl.position.set(0, 1.45, 0);
    grp.add(lbl);
    // support pylon from floor
    const pylon = new THREE.Mesh(T(new THREE.CylinderGeometry(0.04, 0.06, y - 0.95, 8)), goldMat);
    pylon.position.y = -(y - 0.95) / 2 - 0.95;
    grp.add(pylon);
    root.add(grp);
    return { grp, glowMat, haze, flash: 0, flashColor: EMERALD.clone(), i };
  });

  // Chamber pillars (instanced) with emissive strips
  const pillarGeo = T(new THREE.CylinderGeometry(0.35, 0.45, 14, 12));
  const pillarMat = T(new THREE.MeshStandardMaterial({ color: '#0a1d18', metalness: 0.8, roughness: 0.4 }));
  const stripGeo = T(new THREE.BoxGeometry(0.08, 12, 0.08));
  const stripMat = T(new THREE.MeshBasicMaterial({ color: EMERALD.clone().multiplyScalar(1.6) }));
  const count = 16;
  const pillars = new THREE.InstancedMesh(pillarGeo, pillarMat, count);
  const strips = new THREE.InstancedMesh(stripGeo, stripMat, count);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const z = 6 - Math.floor(i / 2) * 6;
    m4.makeTranslation(side * 6.5, 7, z);
    pillars.setMatrixAt(i, m4);
    m4.makeTranslation(side * 6.1, 7, z);
    strips.setMatrixAt(i, m4);
  }
  pillars.frustumCulled = false;
  strips.frustumCulled = false;
  root.add(pillars, strips);

  // Overhead arches (gold) every other pad
  const archGeo = T(new THREE.TorusGeometry(6.5, 0.09, 8, 64, Math.PI));
  for (let i = 0; i < 4; i++) {
    const a = new THREE.Mesh(archGeo, goldMat);
    a.position.set(0, 7, -i * 12 + 3);
    root.add(a);
  }

  // Trajectory preview (dotted)
  const PREV = 28;
  const prevPos = new Float32Array(PREV * 3);
  const prevGeo = T(new THREE.BufferGeometry());
  const prevAttr = new THREE.BufferAttribute(prevPos, 3).setUsage(THREE.DynamicDrawUsage);
  prevGeo.setAttribute('position', prevAttr);
  const prevMat = T(new THREE.PointsMaterial({ color: EMERALD.clone().multiplyScalar(2), size: 0.12, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
  const preview = new THREE.Points(prevGeo, prevMat);
  preview.frustumCulled = false;
  root.add(preview);

  // Lights
  const key = new THREE.DirectionalLight('#ffd9a0', 2.2);
  key.position.set(-4, 9, 6);
  const rim = new THREE.DirectionalLight('#5effc8', 1.4);
  rim.position.set(5, 3, -8);
  const hemi = new THREE.HemisphereLight('#2c6b5a', '#020403', 0.6);
  const orbLight = new THREE.PointLight('#12E6A0', 6, 9, 2);
  root.add(key, rim, hemi, orbLight);

  app.scene.add(root);

  const camPos = new THREE.Vector3(5.2, 3.4, 4.5);
  const camLook = new THREE.Vector3(0, 1.6, -3);
  const tmpP = new THREE.Vector3(), tmpL = new THREE.Vector3();
  let first = true;

  return {
    root,
    onEvent(ev) {
      if (ev.type === 'gate:pass') {
        const g = gates[ev.gate];
        g.flash = 1; g.flashColor.copy(ev.judge === 'PERFECT' ? new THREE.Color('#FFD76A') : EMERALD);
        const p = g.grp.position;
        app.sparks.burst(p.x, p.y, p.z, ev.judge === 'PERFECT' ? 90 : 50, ev.judge === 'PERFECT' ? new THREE.Color(1.6, 1.3, 0.5) : new THREE.Color(0.3, 1.6, 1.0), 4);
      } else if (ev.type === 'gate:miss') {
        const g = gates[Math.min(sim.gateIndex, gates.length - 1)];
        if (g && ev.judge !== 'OVERLOAD') { g.flash = 1; g.flashColor.copy(HAZARD); }
      }
    },
    update(s, orbPos, dt) {
      // preview arc for the current charge
      const showPreview = s.phase === 'ready' && s.charging && s.gateIndex < 3;
      preview.visible = showPreview;
      if (showPreview) {
        const apex = nodesForCharge(s.chargeTicks) * S1.nodeHeight;
        for (let i = 0; i < PREV; i++) {
          const t = (i + 1) / (PREV + 1);
          prevPos[i * 3] = 0;
          prevPos[i * 3 + 1] = S1.baseY + 4 * apex * t * (1 - t);
          prevPos[i * 3 + 2] = -(s.padZ + S1.padSpacing * t);
        }
        prevAttr.needsUpdate = true;
      }
      for (const g of gates) {
        g.flash = Math.max(0, g.flash - dt * 2.2);
        const active = g.i === s.gateIndex;
        const passed = s.gates[g.i].passed;
        const base = passed ? 0.5 : active ? 1.6 + 0.4 * Math.sin(app.time * 5) : 0.7;
        g.glowMat.color.copy(g.flash > 0 ? g.flashColor : EMERALD).multiplyScalar(base + 3 * g.flash);
        g.haze.material.opacity = (active ? 0.35 : 0.15) + g.flash * 0.6;
        g.grp.rotation.y = Math.sin(app.time * 0.8 + g.i) * 0.12;
        // passed gates behind the orb would block the camera
        g.grp.visible = !(passed && g.grp.position.z > orbPos.z + 1.5);
      }
      orbLight.position.copy(orbPos);
      orbLight.intensity = 4 + s.nodes * 0.6;
    },
    camera(cam, s, orbPos, dt) {
      const gate = s.gates[Math.min(s.gateIndex, s.gates.length - 1)];
      // Frame the orb in the lower-middle and the active gate above it.
      const gateY = S1.baseY + gate.need * S1.nodeHeight;
      const lookY = s.phase === 'ready' ? (orbPos.y + gateY) * 0.5 : orbPos.y * 0.75 + 0.8;
      const lookZ = s.phase === 'ready' ? orbPos.z - S1.padSpacing * 0.45 : orbPos.z - 2.2;
      const dist = 6.5 + gate.need * 0.35;
      tmpP.set(2.4, Math.max(1.6, lookY - 0.4), orbPos.z + dist);
      tmpL.set(0.2, lookY, lookZ);
      const k = first ? 1 : 1 - Math.exp(-4 * dt);
      first = false;
      camPos.lerp(tmpP, k);
      camLook.lerp(tmpL, k);
      cam.position.copy(camPos);
      cam.lookAt(camLook);
    },
    dispose() {
      root.removeFromParent();
      for (const o of trash) o.dispose && o.dispose();
      pillars.dispose(); strips.dispose();
      app.scene.fog = null;
    },
  };
}
