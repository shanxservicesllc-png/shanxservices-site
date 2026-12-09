// S5 Kyroween view: violet fog, hex stepping stones, phantom platforms revealed by
// the orb's lantern, hooded ghosts with coral eyes. Shape cues for accessibility:
// phantom platforms carry 1 (500) or 2 (800) rune rings; ghost platforms carry a
// spiked coral rim and a hooded silhouette.
import * as THREE from 'three';
import { S5, platZ } from './sim.js';
import { glowTexture } from '../../fx/textures.js';

const VIOLET = new THREE.Color('#7B3CFF');
const EMBER = new THREE.Color('#FF7A1A');
const EMERALD = new THREE.Color('#12E6A0');
const HAZARD = new THREE.Color('#FF4D5E');

export function createView(app, sim) {
  const root = new THREE.Group();
  const trash = [];
  const T = (o) => { trash.push(o); return o; };
  app.scene.background = new THREE.Color('#05020b');
  app.scene.fog = new THREE.FogExp2('#14072a', 0.06);

  const glowTex = T(glowTexture());

  // Fog banks (additive violet sprites) and void floor
  const fogMat = T(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(0.5, 0.2, 1.0), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
  const fogs = [];
  for (let i = 0; i < 14; i++) {
    const s = new THREE.Sprite(fogMat);
    s.scale.set(9, 4, 1);
    root.add(s);
    fogs.push({ s, side: i % 2 ? 1 : -1, o: i * 3.1 });
  }

  // Platforms
  const hexGeo = T(new THREE.CylinderGeometry(0.95, 1.05, 0.32, 6));
  const pillarGeo = T(new THREE.CylinderGeometry(0.28, 0.5, 7, 6));
  pillarGeo.translate(0, -3.66, 0);
  const runeGeo = T(new THREE.TorusGeometry(0.78, 0.025, 4, 6));
  const spikeRimGeo = T(new THREE.TorusGeometry(1.08, 0.04, 4, 24));
  const spikeGeo = T(new THREE.ConeGeometry(0.07, 0.3, 4));
  const stoneMat = T(new THREE.MeshStandardMaterial({ color: '#3d3358', roughness: 0.85, metalness: 0.1, flatShading: true }));
  const pillarMat = T(new THREE.MeshStandardMaterial({ color: '#1b1428', roughness: 0.9 }));
  const runeMat = T(new THREE.MeshBasicMaterial({ color: VIOLET.clone().multiplyScalar(1.4), transparent: true, opacity: 0.6, depthWrite: false }));
  const hazMat = T(new THREE.MeshStandardMaterial({ color: HAZARD, emissive: HAZARD, emissiveIntensity: 0.9, roughness: 0.4 }));

  const POOL = 16;
  const plats = [];
  for (let i = 0; i < POOL; i++) {
    const g = new THREE.Group();
    const phantomMat = T(new THREE.MeshStandardMaterial({ color: '#6a4fb0', emissive: VIOLET, emissiveIntensity: 0.0, roughness: 0.5, transparent: true, opacity: 1, flatShading: true }));
    const top = new THREE.Mesh(hexGeo, stoneMat);
    const pil = new THREE.Mesh(pillarGeo, pillarMat);
    const rune1 = new THREE.Mesh(runeGeo, runeMat); rune1.rotation.x = Math.PI / 2; rune1.position.y = 0.18;
    const rune2 = new THREE.Mesh(runeGeo, runeMat); rune2.rotation.x = Math.PI / 2; rune2.position.y = 0.18; rune2.scale.setScalar(0.62);
    const spikes = new THREE.Group();
    const rim = new THREE.Mesh(spikeRimGeo, hazMat); rim.rotation.x = Math.PI / 2; rim.position.y = 0.17;
    spikes.add(rim);
    for (let k = 0; k < 6; k++) {
      const sp = new THREE.Mesh(spikeGeo, hazMat);
      const a = (k / 6) * Math.PI * 2;
      sp.position.set(Math.cos(a) * 1.08, 0.3, Math.sin(a) * 1.08);
      spikes.add(sp);
    }
    g.add(top, pil, rune1, rune2, spikes);
    g.visible = false;
    root.add(g);
    plats.push({ g, top, pil, rune1, rune2, spikes, phantomMat, k: -1 });
  }

  // Ghosts (one per ghost platform in view)
  const hoodGeo = T(new THREE.ConeGeometry(0.42, 1.35, 7, 1, true));
  const headGeo = T(new THREE.SphereGeometry(0.3, 12, 8));
  const ghostMat = T(new THREE.MeshStandardMaterial({ color: '#140a1f', roughness: 0.9, emissive: '#2a0f5c', emissiveIntensity: 0.4, side: THREE.DoubleSide, transparent: true }));
  const eyeMat = T(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(2.4, 0.6, 0.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const GP = 4;
  const ghosts = [];
  for (let i = 0; i < GP; i++) {
    const g = new THREE.Group();
    const hood = new THREE.Mesh(hoodGeo, ghostMat); hood.position.y = 0.2;
    const head = new THREE.Mesh(headGeo, ghostMat); head.position.y = 0.95;
    const e1 = new THREE.Sprite(eyeMat), e2 = new THREE.Sprite(eyeMat);
    e1.scale.setScalar(0.22); e2.scale.setScalar(0.22);
    e1.position.set(-0.11, 0.98, 0.26); e2.position.set(0.11, 0.98, 0.26);
    g.add(hood, head, e1, e2);
    g.visible = false;
    root.add(g);
    ghosts.push({ g, k: -1, lunge: 0, fade: 0 });
  }

  // Lantern: ground glow + point light
  const lanternGlow = new THREE.Mesh(T(new THREE.PlaneGeometry(1, 1)), T(new THREE.MeshBasicMaterial({ map: glowTex, color: EMERALD.clone().multiplyScalar(0.9), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  lanternGlow.rotation.x = -Math.PI / 2;
  root.add(lanternGlow);
  const lantern = new THREE.PointLight('#6dffc8', 10, 6, 1.6);
  const hemi = new THREE.HemisphereLight('#3a2266', '#050208', 0.35);
  root.add(lantern, hemi);
  app.scene.add(root);

  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  let first = true, shake = 0, emberT = 0;

  function vis(req, L) { return req === 0 ? 1 : Math.max(0, Math.min(1, (L - (req - 220)) / 220)); }

  return {
    root,
    onEvent(ev) {
      if (ev.type === 'ghost:hit') {
        const gh = ghosts.find((g) => g.k === ev.k);
        if (gh) gh.lunge = 1;
        shake = 1;
      } else if (ev.type === 'ghost:evade') {
        const gh = ghosts.find((g) => g.k === ev.k);
        if (gh) gh.fade = 1;
        const p = sim.plats[ev.k];
        app.sparks.burst(p.x + 1.6, 1.0, -platZ(ev.k), 30, new THREE.Color(0.7, 0.3, 1.6), 2, 0.5);
      } else if (ev.type === 'fall') shake = 0.6;
      else if (ev.type === 'land' && ev.req > 0) {
        const p = sim.plats[ev.k];
        app.sparks.burst(p.x, 0.4, -platZ(ev.k), 24, new THREE.Color(0.6, 0.3, 1.6), 2, 1);
      }
    },
    update(s, orbPos, dt) {
      const L = s.lantern;
      const lf = L / 1000;
      // platforms k-3 .. k+12
      let pi = 0;
      for (let k = Math.max(0, s.k - 3); k < s.plats.length && pi < POOL; k++) {
        const p = s.plats[k];
        const pl = plats[pi++];
        pl.k = k;
        pl.g.visible = true;
        pl.g.position.set(p.x, 0, -platZ(k));
        const phantom = p.req > 0;
        pl.top.material = phantom ? pl.phantomMat : stoneMat;
        pl.rune1.visible = phantom;
        pl.rune2.visible = p.req >= 800;
        pl.spikes.visible = p.ghost;
        pl.pil.visible = !phantom;
        if (phantom) {
          const v = vis(p.req, L);
          pl.phantomMat.opacity = 0.08 + 0.92 * v;
          pl.phantomMat.emissiveIntensity = 0.2 + 1.2 * v;
        }
      }
      for (; pi < POOL; pi++) { plats[pi].g.visible = false; plats[pi].k = -1; }

      // ghosts approach their platform over the 3 steps before it
      let gi = 0;
      for (let k = s.k; k < Math.min(s.plats.length, s.k + 4) && gi < GP; k++) {
        if (!s.plats[k].ghost) continue;
        const gh = ghosts[gi++];
        if (gh.k !== k) { gh.k = k; gh.lunge = 0; gh.fade = 0; }
        const p = s.plats[k];
        const stepsAway = k - s.k - s.hopT / S5.stepTicks; // 3..0
        const side = k % 2 ? 1 : -1;
        const near = Math.max(0, Math.min(1, 1 - stepsAway / 3));
        gh.g.visible = gh.fade < 1;
        gh.lunge = Math.max(0, gh.lunge - dt * 1.5);
        gh.fade = gh.fade > 0 ? Math.min(1, gh.fade + dt * 1.5) : 0;
        const x = p.x + side * (4.2 - 2.6 * near) * (1 - gh.lunge * 0.8);
        gh.g.position.set(x, 0.3 + Math.sin(app.time * 2 + k) * 0.15 + gh.lunge * 0.6, -platZ(k) + 0.3);
        gh.g.lookAt(tmp.set(orbPos.x, gh.g.position.y, orbPos.z));
        ghostMat.opacity = 1;
        gh.g.scale.setScalar(1 - gh.fade * 0.9);
      }
      for (; gi < GP; gi++) { ghosts[gi].g.visible = false; ghosts[gi].k = -1; }
      eyeMat.color.setRGB(2.4, 0.5 + lf, 0.5);

      // fog banks drift beside the path
      for (const f of fogs) {
        const z = -(platZ(s.k) + ((f.o * 3 - s.tick * 0.02) % 40 + 40) % 40 - 8);
        f.s.position.set(f.side * (4 + Math.sin(f.o) * 1.5), -0.5 + Math.sin(app.time * 0.3 + f.o) * 0.4, z);
      }

      // lantern
      lantern.position.set(orbPos.x, orbPos.y + 0.3, orbPos.z);
      lantern.distance = 2.5 + lf * 10;
      lantern.intensity = 4 + lf * 16;
      const gs = 1.5 + lf * 7;
      lanternGlow.scale.set(gs, gs, 1);
      lanternGlow.position.set(orbPos.x, 0.18, orbPos.z);
      lanternGlow.material.opacity = 0.35 + 0.5 * lf;

      emberT -= dt;
      if (emberT <= 0) {
        emberT = 0.25;
        tmp2.set(orbPos.x + (app.vfxRng() * 8 - 4), -1, orbPos.z - app.vfxRng() * 10);
        app.sparks.burst(tmp2.x, tmp2.y, tmp2.z, 2, EMBER.clone().multiplyScalar(1.4), 0.4, 1.4);
      }
    },
    camera(cam, s, orbPos, dt) {
      const k = first ? 1 : 1 - Math.exp(-5 * dt);
      first = false;
      const groundY = s.phase === 'fall' ? 0.6 : orbPos.y;
      camPos.lerp(tmp.set(orbPos.x * 0.5, 3.4 + groundY * 0.3, orbPos.z + 5.6), k);
      camLook.lerp(tmp2.set(orbPos.x * 0.6, 0.3, orbPos.z - 5.5), k);
      cam.position.copy(camPos);
      shake = Math.max(0, shake - dt * 2.5);
      if (shake > 0 && !app.settings.reduceMotion) {
        const a = shake * shake * 0.15;
        cam.position.x += Math.sin(app.time * 61) * a;
        cam.position.y += Math.sin(app.time * 47) * a;
      }
      cam.lookAt(camLook);
    },
    dispose() {
      root.removeFromParent();
      for (const o of trash) o.dispose && o.dispose();
      app.scene.fog = null;
    },
  };
}
