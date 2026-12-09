// S4 Infinity Vision view: clean ivory/teal corridor with gold edges (Manifold
// Garden clarity), floor and ceiling tiles that vanish over voids (coral rims mark
// void edges), gold sync gates, floating impossible stairs, and the mirrored orb.
import * as THREE from 'three';
import { S4 } from './sim.js';
import { Orb } from '../../orb/orb.js';
import { TIERS } from '../../core/quality.js';

const TILE_TICKS = 10;
const TILE_LEN = S4.speed * TILE_TICKS;   // 2.6 units
const WIDTH = 3.2;
const AHEAD = 32, BEHIND = 3;

export function createView(app, sim) {
  const root = new THREE.Group();
  const trash = [];
  const T = (o) => { trash.push(o); return o; };
  // deep teal void around ivory/teal surfaces keeps the emerald orb readable
  app.scene.background = new THREE.Color('#123a36');
  app.scene.fog = new THREE.Fog('#123a36', 20, 85);

  const ivory = T(new THREE.MeshStandardMaterial({ color: '#d8d3c4', roughness: 0.55, metalness: 0.0 }));
  const teal = T(new THREE.MeshStandardMaterial({ color: '#8fc4b6', roughness: 0.6, metalness: 0.0 }));
  const goldMat = T(new THREE.MeshStandardMaterial({ color: '#D9A93A', metalness: 1, roughness: 0.25, emissive: '#5a3c08', emissiveIntensity: 0.6, envMapIntensity: 1.4 }));
  const hazMat = T(new THREE.MeshBasicMaterial({ color: new THREE.Color('#FF4D5E').multiplyScalar(1.3) }));

  // Tiles: one instanced mesh per surface
  const tileGeo = T(new THREE.BoxGeometry(WIDTH, 0.3, TILE_LEN * 0.96));
  const N = AHEAD + BEHIND;
  const floor = new THREE.InstancedMesh(tileGeo, ivory, N);
  const ceil = new THREE.InstancedMesh(tileGeo, teal, N);
  floor.frustumCulled = ceil.frustumCulled = false;
  root.add(floor, ceil);

  // Gold edge rails (follow the orb)
  const railGeo = T(new THREE.BoxGeometry(0.06, 0.06, 1));
  const rails = [];
  for (const y of [S4.floorY - 0.6 + 0.15, S4.ceilY + 0.6 - 0.15]) for (const x of [-WIDTH / 2, WIDTH / 2]) {
    const m = new THREE.Mesh(railGeo, goldMat);
    m.scale.z = (AHEAD + BEHIND) * TILE_LEN;
    m.position.set(x, y, 0);
    root.add(m);
    rails.push(m);
  }

  // Void edge rims (coral) pool
  const rimGeo = T(new THREE.BoxGeometry(WIDTH + 0.1, 0.08, 0.08));
  const RIMS = 16;
  const rims = [];
  for (let i = 0; i < RIMS; i++) { const m = new THREE.Mesh(rimGeo, hazMat); m.visible = false; root.add(m); rims.push(m); }

  // Sync gates: gold frame + centre emblem
  const barV = T(new THREE.BoxGeometry(0.1, S4.ceilY - S4.floorY + 1.2, 0.1));
  const barH = T(new THREE.BoxGeometry(WIDTH + 0.2, 0.1, 0.1));
  const emblemGeo = T(new THREE.TorusGeometry(0.42, 0.04, 8, 48));
  const emblemMat = T(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.7, 0.6) }));
  const GATES = 6;
  const gates = [];
  for (let i = 0; i < GATES; i++) {
    const g = new THREE.Group();
    const l = new THREE.Mesh(barV, goldMat), r = new THREE.Mesh(barV, goldMat);
    l.position.x = -WIDTH / 2 - 0.05; r.position.x = WIDTH / 2 + 0.05;
    const t = new THREE.Mesh(barH, goldMat), b = new THREE.Mesh(barH, goldMat);
    const midY = (S4.floorY + S4.ceilY) / 2;
    l.position.y = r.position.y = midY;
    t.position.y = S4.ceilY + 0.55; b.position.y = S4.floorY - 0.55;
    const em = new THREE.Mesh(emblemGeo, emblemMat);
    em.position.y = midY;
    g.add(l, r, t, b, em);
    g.visible = false;
    root.add(g);
    gates.push({ g, em, id: -1, flash: 0 });
  }

  // Impossible stairs floating beside the corridor (decor)
  const stepGeo = T(new THREE.BoxGeometry(1.2, 0.4, 1.2));
  const STAIRS = 4;
  const stairs = [];
  for (let i = 0; i < STAIRS; i++) {
    const g = new THREE.Group();
    for (let k = 0; k < 9; k++) {
      const m = new THREE.Mesh(stepGeo, k % 2 ? ivory : teal);
      const a = (k / 9) * Math.PI * 2;
      m.position.set(Math.cos(a) * 1.8, k * 0.42 - 1.8, Math.sin(a) * 1.8);
      g.add(m);
    }
    g.position.set(i % 2 ? 9 : -9, 2 + (i % 3), -i * 22);
    root.add(g);
    stairs.push(g);
  }

  const hemi = new THREE.HemisphereLight('#ffffff', '#5f8a80', 0.9);
  const key = new THREE.DirectionalLight('#fff2d6', 1.4);
  key.position.set(-4, 8, 6);
  const pl = new THREE.PointLight('#12E6A0', 4, 6, 2);
  root.add(hemi, key, key.target, pl);
  app.scene.add(root);

  // Mirror orb (reflected band and nodes). Uses at most the MED tier to save draw calls.
  const mtier = app.tier.name === 'high' ? TIERS.med : app.tier;
  const mirror = new Orb({ tier: mtier, vfxRng: app.vfxRng, variant: 'halo', mirror: true });
  mirror.group.scale.setScalar(0.45);
  app.scene.add(mirror.group);

  const m4 = new THREE.Matrix4();
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tmp = new THREE.Vector3();
  let first = true, shake = 0;

  function inGap(side, tick) {
    for (const g of sim.gaps) {
      if (g.t0 > tick) return false;
      if (g.side === side && tick >= g.t0 && tick < g.t1) return true;
    }
    return false;
  }

  return {
    root,
    onEvent(ev) {
      if (ev.type === 'sync') {
        const gt = gates.find((x) => x.id === ev.id);
        if (gt) gt.flash = 1;
        const midY = (S4.floorY + S4.ceilY) / 2;
        const z = -sim.syncs[ev.id].tick * S4.speed;
        app.sparks.burst(0, midY, z, ev.judge === 'PERFECT SYNC' ? 80 : 40, new THREE.Color(1.8, 1.4, 0.5), 3);
        mirror.pulse(1);
      } else if (ev.type === 'void') { shake = 1; mirror.damage(); }
    },
    update(s, orbPos, dt) {
      const k0 = Math.floor(s.tick / TILE_TICKS) - BEHIND;
      for (let i = 0; i < N; i++) {
        const k = k0 + i;
        const tc = k * TILE_TICKS + TILE_TICKS / 2;
        const z = -(k * TILE_LEN + TILE_LEN / 2);
        const fVoid = k < 0 ? false : inGap(0, tc);
        const cVoid = k < 0 ? false : inGap(1, tc);
        m4.makeScale(1, 1, fVoid ? 0.0001 : 1).setPosition(0, S4.floorY - 0.6 + (fVoid ? -50 : 0), z);
        floor.setMatrixAt(i, m4);
        m4.makeScale(1, 1, cVoid ? 0.0001 : 1).setPosition(0, S4.ceilY + 0.6 + (cVoid ? 50 : 0), z);
        ceil.setMatrixAt(i, m4);
      }
      floor.instanceMatrix.needsUpdate = true;
      ceil.instanceMatrix.needsUpdate = true;
      for (const r of rails) r.position.z = orbPos.z - (AHEAD - BEHIND) * TILE_LEN / 2;

      // coral rims at both ends of each visible void
      let ri = 0;
      for (const g of s.gaps) {
        if (ri >= RIMS - 1) break;
        const z0 = -g.t0 * S4.speed, z1 = -g.t1 * S4.speed;
        if (z1 > orbPos.z + 8) continue;
        if (z0 < orbPos.z - AHEAD * TILE_LEN) break;
        const y = g.side === 0 ? S4.floorY - 0.45 : S4.ceilY + 0.45;
        rims[ri].visible = true; rims[ri++].position.set(0, y, z0);
        rims[ri].visible = true; rims[ri++].position.set(0, y, z1);
      }
      for (; ri < RIMS; ri++) rims[ri].visible = false;

      // sync gates
      let gi = 0;
      for (const sg of s.syncs) {
        if (gi >= GATES) break;
        const z = -sg.tick * S4.speed;
        if (z > orbPos.z + 6) continue;
        if (z < orbPos.z - 75) break;
        const gt = gates[gi++];
        if (gt.id !== sg.id) { gt.id = sg.id; gt.flash = 0; }
        gt.g.visible = true;
        gt.g.position.z = z;
        gt.flash = Math.max(0, gt.flash - dt * 2);
        const k = sg.state === 2 ? 0.4 : 1.4 + 2.5 * gt.flash;
        emblemMat.color.setRGB(1.6 * k, 1.25 * k, 0.45 * k);
        gt.em.rotation.z = app.time * 1.5;
      }
      for (; gi < GATES; gi++) { gates[gi].g.visible = false; gates[gi].id = -1; }

      for (let i = 0; i < STAIRS; i++) {
        const g = stairs[i];
        let z = g.position.z;
        if (z > orbPos.z + 15) z -= STAIRS * 22;
        g.position.z = z;
        g.rotation.y = app.time * 0.15 * (i % 2 ? 1 : -1);
      }

      // mirror orb: reflection of the interpolated orb across the corridor centre
      mirror.group.position.set(orbPos.x, S4.floorY + S4.ceilY - orbPos.y, orbPos.z);
      mirror.setCharge(app.orb.lit);
      mirror.reducedFlashes = app.settings.reduceFlashes;
      mirror.update(dt, app.camera);
      pl.position.set(orbPos.x, 2.0, orbPos.z + 1);
      key.position.set(-4, 8, orbPos.z + 6);
      key.target.position.set(0, 0, orbPos.z - 6);
      app.orb.group.visible = !(s.invuln > 0 && Math.floor(s.invuln / 4) % 2 === 1);
    },
    camera(cam, s, orbPos, dt) {
      const k = first ? 1 : 1 - Math.exp(-6 * dt);
      first = false;
      const midY = (S4.floorY + S4.ceilY) / 2;
      camPos.lerp(tmp.set(1.1, midY + 0.1, orbPos.z + 6.8), k);
      cam.position.copy(camPos);
      shake = Math.max(0, shake - dt * 2.5);
      if (shake > 0 && !app.settings.reduceMotion) {
        const a = shake * shake * 0.12;
        cam.position.x += Math.sin(app.time * 63) * a;
        cam.position.y += Math.sin(app.time * 51) * a;
      }
      camLook.lerp(tmp.set(0, midY, orbPos.z - 7), k);
      cam.lookAt(camLook);
    },
    dispose() {
      root.removeFromParent();
      for (const o of trash) o.dispose && o.dispose();
      floor.dispose(); ceil.dispose();
      mirror.dispose();
      app.scene.fog = null;
      app.orb.group.visible = true;
    },
  };
}
