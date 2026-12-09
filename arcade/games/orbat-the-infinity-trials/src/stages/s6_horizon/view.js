// S6 Event Horizon view: black well with a gold photon ring and a crimson/gold
// accretion disk, coral swallow line (hazard), faint outer edge, current-orbit
// guide, gold portals with a radial band marker that shrink as they collapse.
import * as THREE from 'three';
import { S6 } from './sim.js';
import { glowTexture } from '../../fx/textures.js';
import { mulberry32 } from '../../core/rng.js';

function circleLine(r, color, seg = 128, opacity = 1) {
  const pts = [];
  for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0)); }
  const g = new THREE.BufferGeometry().setFromPoints(pts);
  const m = new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity });
  return new THREE.LineLoop(g, m);
}

function diskTexture() {
  const S = 256, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(S / 2, S / 2, S * 0.18, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(255,230,160,1)');
  gr.addColorStop(0.25, 'rgba(255,170,60,0.9)');
  gr.addColorStop(0.55, 'rgba(142,27,34,0.7)');
  gr.addColorStop(1, 'rgba(58,7,16,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 40; i++) {
    g.strokeStyle = `rgba(0,0,0,${0.15 + (i % 5) * 0.05})`;
    g.lineWidth = 2 + (i % 3);
    g.beginPath(); g.arc(S / 2, S / 2, S * (0.2 + i * 0.007), i * 0.7, i * 0.7 + 1.8); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createView(app, sim) {
  const root = new THREE.Group();
  const trash = [];
  const T = (o) => { trash.push(o); return o; };
  app.scene.background = new THREE.Color('#020005');
  app.scene.fog = null;

  // Stars (cosmetic, fixed seed)
  const rng = mulberry32(0x5ca1ab1e);
  const starPos = new Float32Array(600 * 3);
  for (let i = 0; i < 600; i++) { starPos[i * 3] = (rng() * 2 - 1) * 30; starPos[i * 3 + 1] = (rng() * 2 - 1) * 40; starPos[i * 3 + 2] = -10 - rng() * 30; }
  const starGeo = T(new THREE.BufferGeometry());
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  root.add(new THREE.Points(starGeo, T(new THREE.PointsMaterial({ color: '#e8e0ff', size: 0.06, sizeAttenuation: true }))));

  // Well
  const hole = new THREE.Mesh(T(new THREE.SphereGeometry(0.45, 32, 24)), T(new THREE.MeshBasicMaterial({ color: '#000000' })));
  root.add(hole);
  const photon = new THREE.Mesh(T(new THREE.TorusGeometry(0.5, 0.035, 8, 96)), T(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.8, 0.7) })));
  root.add(photon);
  const disk = new THREE.Mesh(T(new THREE.RingGeometry(0.55, 1.9, 96)), T(new THREE.MeshBasicMaterial({ map: T(diskTexture()), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
  disk.rotation.x = -0.35;
  root.add(disk);
  const glow = new THREE.Sprite(T(new THREE.SpriteMaterial({ map: T(glowTexture()), color: new THREE.Color(1.2, 0.35, 0.2), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })));
  glow.scale.setScalar(5.5);
  root.add(glow);

  // Boundaries: coral swallow line (hazard), faint outer edge, current-orbit guide
  const swallow = circleLine(S6.rMin, new THREE.Color('#FF4D5E').multiplyScalar(1.6));
  const edge = circleLine(S6.rMax, new THREE.Color('#7B3CFF'), 128, 0.45);
  const guide = circleLine(1, new THREE.Color('#12E6A0'), 128, 0.35);
  for (const l of [swallow, edge, guide]) { trash.push(l.geometry, l.material); root.add(l); }
  // hazard line must stay readable over the well's glow
  swallow.material.depthTest = false;
  swallow.material.transparent = true; // draw in the transparent pass, after the additive glow
  swallow.renderOrder = 20;
  const swallow2 = circleLine(S6.rMin + 0.04, new THREE.Color('#FF4D5E').multiplyScalar(1.6));
  swallow2.material.depthTest = false;
  swallow2.material.transparent = true;
  swallow2.renderOrder = 20;
  trash.push(swallow2.geometry, swallow2.material);
  root.add(swallow2);

  // Portal
  const portal = new THREE.Group();
  const pRing = new THREE.Mesh(T(new THREE.TorusGeometry(0.34, 0.06, 10, 48)), T(new THREE.MeshStandardMaterial({ color: '#D9A93A', metalness: 1, roughness: 0.2, emissive: '#FFD76A', emissiveIntensity: 1.2 })));
  const pCore = new THREE.Sprite(T(new THREE.SpriteMaterial({ map: T(glowTexture()), color: new THREE.Color(1.8, 1.5, 0.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  pCore.scale.setScalar(0.9);
  portal.add(pRing, pCore);
  root.add(portal);
  // radial band marker: a short bar spanning [r - band, r + band] along the radius
  const bandBar = new THREE.Mesh(T(new THREE.BoxGeometry(1, 0.05, 0.05)), T(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.3, 0.5), transparent: true, opacity: 0.7 })));
  root.add(bandBar);

  const key = new THREE.DirectionalLight('#ffd9a0', 1.2);
  key.position.set(-3, 4, 8);
  const hemi = new THREE.HemisphereLight('#4a2a55', '#050208', 0.5);
  root.add(key, hemi);
  app.scene.add(root);

  let shake = 0;
  const camPos = new THREE.Vector3(0, -3.2, 13.5);

  return {
    root,
    onEvent(ev) {
      if (ev.type === 'portal') {
        app.sparks.burst(portal.position.x, portal.position.y, 0, ev.judge === 'PERFECT' ? 80 : 45, new THREE.Color(1.8, 1.4, 0.5), 3);
      } else if (ev.type === 'portal:collapse' || ev.type === 'swallowed' || ev.type === 'escaped') shake = 1;
    },
    update(s, orbPos, dt) {
      disk.rotation.z += dt * 0.6;
      photon.rotation.z -= dt * 0.9;
      const r = Math.hypot(orbPos.x, orbPos.y);
      guide.scale.setScalar(Math.max(0.01, r));
      guide.material.opacity = s.holding ? 0.6 : 0.35;
      const p = s.portal;
      const px = Math.cos(p.phi) * p.r, py = Math.sin(p.phi) * p.r;
      portal.position.set(px, py, 0);
      const span = Math.max(0.001, p.phi - p.openPhi);
      const left = Math.max(0, Math.min(1, (p.phi - s.phi) / span));
      const sc = app.settings.reduceMotion ? 1 : 0.55 + 0.45 * left; // shrinks as it collapses
      portal.scale.setScalar(sc);
      pRing.rotation.z += dt * 2;
      const band = s.assist ? S6.band * 1.4 : S6.band;
      bandBar.scale.x = band * 2;
      bandBar.position.set(px, py, 0.01);
      bandBar.rotation.z = p.phi;
      swallow.material.color.setRGB(1.6, 0.4 + 0.3 * Math.sin(app.time * 4), 0.5);
    },
    camera(cam, s, orbPos, dt) {
      cam.position.copy(camPos);
      shake = Math.max(0, shake - dt * 2.5);
      if (shake > 0 && !app.settings.reduceMotion) {
        const a = shake * shake * 0.18;
        cam.position.x += Math.sin(app.time * 59) * a;
        cam.position.y += Math.sin(app.time * 43) * a;
      }
      cam.lookAt(0, 0, 0);
    },
    dispose() {
      root.removeFromParent();
      for (const o of trash) o.dispose && o.dispose();
    },
  };
}
