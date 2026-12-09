// Procedural canvas textures (no bitmap assets ship with the game).
import * as THREE from 'three';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function tex(c, { srgb = true, repeat = false } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

const FONT = '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

// 4x4 atlas of numbered node badges 1..13 (gold bezel, dark emerald face).
export function nodeBadgeAtlas() {
  const S = 128, c = canvas(S * 4, S * 4), g = c.getContext('2d');
  for (let i = 0; i < 13; i++) {
    const cx = (i % 4) * S + S / 2, cy = Math.floor(i / 4) * S + S / 2;
    const r = S * 0.46;
    // outer glow-free gold bezel
    const gold = g.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    gold.addColorStop(0, '#FFE9A3');
    gold.addColorStop(0.35, '#D9A93A');
    gold.addColorStop(0.7, '#7A5412');
    gold.addColorStop(1, '#F5C95A');
    g.fillStyle = gold;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#3B2A08';
    g.beginPath(); g.arc(cx, cy, r * 0.8, 0, Math.PI * 2); g.fill();
    const face = g.createRadialGradient(cx, cy - r * 0.25, r * 0.1, cx, cy, r * 0.76);
    face.addColorStop(0, '#0C4A34');
    face.addColorStop(1, '#021610');
    g.fillStyle = face;
    g.beginPath(); g.arc(cx, cy, r * 0.74, 0, Math.PI * 2); g.fill();
    g.font = `800 ${i >= 9 ? 50 : 60}px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = '#12E6A0';
    g.shadowBlur = 10;
    g.fillStyle = '#E9FFF5';
    g.fillText(String(i + 1), cx, cy + 3);
    g.shadowBlur = 0;
  }
  return tex(c);
}

export function glowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const S = 128, c = canvas(S, S), g = c.getContext('2d');
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, inner);
  gr.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  gr.addColorStop(1, outer);
  g.fillStyle = gr;
  g.fillRect(0, 0, S, S);
  return tex(c, { srgb: false });
}

// Coral hazard panel: diagonal white chevrons so danger reads by shape, not only colour.
export function hazardTexture() {
  const c = canvas(256, 128), g = c.getContext('2d');
  g.fillStyle = '#FF4D5E';
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#FFF2F3';
  for (let x = -128; x < 256 + 128; x += 64) {
    g.beginPath();
    g.moveTo(x, 128); g.lineTo(x + 24, 128); g.lineTo(x + 24 + 64, 0); g.lineTo(x + 64, 0);
    g.closePath(); g.fill();
  }
  g.strokeStyle = '#3A0710';
  g.lineWidth = 10;
  g.strokeRect(5, 5, 246, 118);
  return tex(c);
}

// Building facade with lit windows (emissive map).
export function windowTexture(seedFn) {
  const c = canvas(128, 256), g = c.getContext('2d');
  g.fillStyle = '#000000';
  g.fillRect(0, 0, 128, 256);
  for (let y = 8; y < 248; y += 16) {
    for (let x = 8; x < 120; x += 14) {
      const r = seedFn();
      if (r < 0.42) continue;
      const warm = r > 0.86;
      g.fillStyle = warm ? 'rgba(255,215,106,0.95)' : r > 0.7 ? 'rgba(124,255,208,0.75)' : 'rgba(60,110,100,0.55)';
      g.fillRect(x, y, 8, 9);
    }
  }
  return tex(c);
}

// ShanX shield sign (no text): gold shield outline with an infinity glyph.
export function shieldSignTexture() {
  const c = canvas(256, 256), g = c.getContext('2d');
  g.clearRect(0, 0, 256, 256);
  g.lineJoin = 'round';
  const shield = () => {
    g.beginPath();
    g.moveTo(128, 18); g.lineTo(226, 52); g.lineTo(214, 150);
    g.quadraticCurveTo(190, 210, 128, 240); g.quadraticCurveTo(66, 210, 42, 150);
    g.lineTo(30, 52); g.closePath();
  };
  g.fillStyle = 'rgba(5,40,30,0.85)'; shield(); g.fill();
  g.strokeStyle = '#FFD76A'; g.lineWidth = 12; shield(); g.stroke();
  g.strokeStyle = '#12E6A0'; g.lineWidth = 10;
  g.beginPath();
  for (let i = 0; i <= 64; i++) {
    const t = (i / 64) * Math.PI * 2, d = 1 + Math.sin(t) ** 2;
    const x = 128 + (70 * Math.cos(t)) / d, y = 128 + (70 * Math.sin(t) * Math.cos(t)) / d;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.stroke();
  return tex(c);
}

// Radial floor rings for the S1 chamber.
export function floorRingTexture() {
  const S = 512, c = canvas(S, S), g = c.getContext('2d');
  const bg = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  bg.addColorStop(0, '#0B3B2C');
  bg.addColorStop(1, '#020A08');
  g.fillStyle = bg;
  g.fillRect(0, 0, S, S);
  for (let r = 30; r < S / 2; r += 28) {
    g.strokeStyle = r % 84 === 30 ? 'rgba(255,215,106,0.55)' : 'rgba(18,230,160,0.35)';
    g.lineWidth = r % 84 === 30 ? 3 : 1.5;
    g.beginPath(); g.arc(S / 2, S / 2, r, 0, Math.PI * 2); g.stroke();
  }
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2;
    g.strokeStyle = 'rgba(18,230,160,0.25)';
    g.beginPath();
    g.moveTo(S / 2 + Math.cos(a) * 60, S / 2 + Math.sin(a) * 60);
    g.lineTo(S / 2 + Math.cos(a) * 250, S / 2 + Math.sin(a) * 250);
    g.stroke();
  }
  return tex(c);
}

// Wet asphalt with lane seams; used as both colour and roughness hint.
export function roadTexture() {
  const c = canvas(256, 512), g = c.getContext('2d');
  g.fillStyle = '#0E1418';
  g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 900; i++) {
    const v = 14 + ((i * 37) % 23);
    g.fillStyle = `rgb(${v},${v + 4},${v + 7})`;
    g.fillRect((i * 97) % 256, (i * 53) % 512, 2, 2);
  }
  g.fillStyle = 'rgba(255,215,106,0.8)';
  for (let y = 0; y < 512; y += 64) g.fillRect(124, y, 8, 34);
  return tex(c, { repeat: true });
}
