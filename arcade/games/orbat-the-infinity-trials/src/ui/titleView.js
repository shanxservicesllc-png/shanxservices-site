// Title / results backdrop: the orb on its pedestal in a dark emerald hall.
import * as THREE from 'three';
import { floorRingTexture, glowTexture } from '../fx/textures.js';

export function createTitleView(app) {
  const root = new THREE.Group();
  const trash = [];
  const T = (o) => { trash.push(o); return o; };
  app.scene.background = new THREE.Color('#020a08');
  app.scene.fog = new THREE.FogExp2('#03120e', 0.05);

  const gold = T(new THREE.MeshStandardMaterial({ color: '#D9A93A', metalness: 1, roughness: 0.22, envMapIntensity: 1.6 }));
  const darkGold = T(new THREE.MeshStandardMaterial({ color: '#4a3510', metalness: 1, roughness: 0.35 }));
  const tiers = [[1.9, 2.1, 0.25], [1.5, 1.7, 0.2], [1.1, 1.3, 0.2]];
  let y = 0;
  for (const [rt, rb, h] of tiers) {
    const m = new THREE.Mesh(T(new THREE.CylinderGeometry(rt, rb, h, 64)), y === 0 ? darkGold : gold);
    m.position.y = y + h / 2;
    root.add(m);
    y += h;
  }
  const deck = new THREE.Mesh(T(new THREE.CircleGeometry(1.05, 64)), T(new THREE.MeshBasicMaterial({ map: T(floorRingTexture()), color: new THREE.Color(1.6, 1.6, 1.6) })));
  deck.rotation.x = -Math.PI / 2;
  deck.position.y = y + 0.002;
  root.add(deck);
  const glowRing = new THREE.Mesh(T(new THREE.TorusGeometry(1.95, 0.025, 6, 96)), T(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 2.4, 1.5) })));
  glowRing.rotation.x = Math.PI / 2;
  glowRing.position.y = 0.26;
  root.add(glowRing);

  const floor = new THREE.Mesh(T(new THREE.CircleGeometry(30, 64)), T(new THREE.MeshStandardMaterial({ color: '#04140f', metalness: 0.8, roughness: 0.3 })));
  floor.rotation.x = -Math.PI / 2;
  root.add(floor);
  const floorGlow = new THREE.Mesh(T(new THREE.PlaneGeometry(9, 9)), T(new THREE.MeshBasicMaterial({ map: T(glowTexture()), color: new THREE.Color(0.1, 0.9, 0.55), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  floorGlow.rotation.x = -Math.PI / 2;
  floorGlow.position.y = 0.01;
  root.add(floorGlow);

  // Background columns with emerald light strips
  const colGeo = T(new THREE.CylinderGeometry(0.3, 0.4, 16, 10));
  const stripMat = T(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.15, 1.8, 1.1) }));
  const stripGeo = T(new THREE.BoxGeometry(0.06, 14, 0.06));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const c = new THREE.Mesh(colGeo, darkGold);
    c.position.set(Math.cos(a) * 9, 8, Math.sin(a) * 9);
    root.add(c);
    const s = new THREE.Mesh(stripGeo, stripMat);
    s.position.set(Math.cos(a) * 8.65, 7, Math.sin(a) * 8.65);
    root.add(s);
  }

  const key = new THREE.DirectionalLight('#ffd9a0', 2.4);
  key.position.set(-4, 7, 5);
  const rim = new THREE.DirectionalLight('#5effc8', 1.6);
  rim.position.set(4, 2, -6);
  const hemi = new THREE.HemisphereLight('#2c6b5a', '#020403', 0.5);
  const pl = new THREE.PointLight('#12E6A0', 10, 8, 2);
  pl.position.set(0, 2.4, 0.6);
  root.add(key, rim, hemi, pl);
  app.scene.add(root);

  const orbY = y + 1.45;
  return {
    root,
    orbPos: new THREE.Vector3(0, orbY, 0),
    update(dt) {
      glowRing.material.color.setRGB(0.3, 1.8 + 0.6 * Math.sin(app.time * 2), 1.2);
    },
    camera(cam) {
      // gentle sway at constant radius so the framing never changes
      const a = Math.sin(app.time * (app.settings.reduceMotion ? 0.05 : 0.2)) * 0.35;
      const r = 7.6;
      cam.position.set(Math.sin(a) * r, orbY + 0.9, Math.cos(a) * r);
      cam.lookAt(0, orbY - 1.0, 0);
    },
    dispose() {
      root.removeFromParent();
      for (const o of trash) o.dispose && o.dispose();
      app.scene.fog = null;
    },
  };
}
