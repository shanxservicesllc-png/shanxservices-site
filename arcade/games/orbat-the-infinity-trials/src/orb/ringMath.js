// Infinity band geometry (pure math, no Three.js) per Grok spec v1:
//   d = 1 + k sin^2 t;  x = a cos t / d;  y = a sin t cos t / d;  z = zAmp sin 2t
//   then rotate about X by tilt.  a=1.30 k=0.35 zAmp=0.34 tilt=0.42
// The curve is resampled at uniform arc length and framed by parallel
// transport (rotation-minimising frames) with the closure twist spread
// evenly, so the tube never flips or pinches at the self-crossing.

export const RING_DEFAULTS = { a: 1.3, k: 0.35, zAmp: 0.34, tilt: 0.42 };

export function ringPoint(t, p = RING_DEFAULTS) {
  const s = Math.sin(t), c = Math.cos(t);
  const d = 1 + p.k * s * s;
  const x = (p.a * c) / d;
  const y = (p.a * s * c) / d;
  const z = p.zAmp * Math.sin(2 * t);
  const ct = Math.cos(p.tilt), st = Math.sin(p.tilt);
  return [x, y * ct - z * st, y * st + z * ct];
}

// Returns { points: Float64Array(n*3), length } sampled at uniform arc length.
export function sampleRing(n, p = RING_DEFAULTS, dense = 4096) {
  const raw = new Float64Array((dense + 1) * 3);
  const cum = new Float64Array(dense + 1);
  for (let i = 0; i <= dense; i++) {
    const q = ringPoint((i / dense) * Math.PI * 2, p);
    raw[i * 3] = q[0]; raw[i * 3 + 1] = q[1]; raw[i * 3 + 2] = q[2];
    if (i > 0) {
      const dx = q[0] - raw[i * 3 - 3], dy = q[1] - raw[i * 3 - 2], dz = q[2] - raw[i * 3 - 1];
      cum[i] = cum[i - 1] + Math.sqrt(dx * dx + dy * dy + dz * dz);
    }
  }
  const length = cum[dense];
  const points = new Float64Array(n * 3);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const target = (i / n) * length;
    while (j < dense - 1 && cum[j + 1] < target) j++;
    const seg = cum[j + 1] - cum[j];
    const f = seg > 0 ? (target - cum[j]) / seg : 0;
    for (let k = 0; k < 3; k++) points[i * 3 + k] = raw[j * 3 + k] + (raw[(j + 1) * 3 + k] - raw[j * 3 + k]) * f;
  }
  return { points, length };
}

function norm(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function rotate(v, axis, ang) {
  // Rodrigues rotation
  const c = Math.cos(ang), s = Math.sin(ang), d = dot(axis, v), x = cross(axis, v);
  return [
    v[0] * c + x[0] * s + axis[0] * d * (1 - c),
    v[1] * c + x[1] * s + axis[1] * d * (1 - c),
    v[2] * c + x[2] * s + axis[2] * d * (1 - c),
  ];
}

// Parallel-transport frames for a closed polyline. Returns tangents, normals, binormals
// (arrays of [x,y,z]) and the closure twist (radians) that was distributed.
export function parallelTransportFrames(points) {
  const n = points.length / 3;
  const P = (i) => { const m = ((i % n) + n) % n; return [points[m * 3], points[m * 3 + 1], points[m * 3 + 2]]; };
  const T = [];
  for (let i = 0; i < n; i++) {
    const a = P(i - 1), b = P(i + 1);
    T.push(norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]));
  }
  // initial normal: any vector perpendicular to T0
  const t0 = T[0];
  const ref = Math.abs(t0[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const N = [norm(cross(cross(t0, ref), t0))];
  for (let i = 1; i <= n; i++) {
    const prevT = T[i - 1], curT = T[i % n];
    let nv = N[i - 1];
    const ax = cross(prevT, curT);
    const axLen = Math.hypot(ax[0], ax[1], ax[2]);
    if (axLen > 1e-9) {
      const ang = Math.acos(Math.max(-1, Math.min(1, dot(prevT, curT))));
      nv = rotate(nv, [ax[0] / axLen, ax[1] / axLen, ax[2] / axLen], ang);
    }
    // re-orthogonalise
    nv = norm(cross(cross(curT, nv), curT));
    N.push(nv);
  }
  // Closure: angle between transported N[n] and N[0] about T[0]
  const end = N[n];
  let twist = Math.acos(Math.max(-1, Math.min(1, dot(end, N[0]))));
  if (dot(cross(N[0], end), T[0]) < 0) twist = -twist;
  N.length = n;
  const B = [];
  for (let i = 0; i < n; i++) {
    N[i] = norm(rotate(N[i], T[i], (-twist * i) / n));
    B.push(norm(cross(T[i], N[i])));
  }
  return { T, N, B, twist };
}

// Build interleaved tube buffers (positions, normals, uvs, indices) for a closed curve.
export function buildTubeArrays(points, frames, radius, radial) {
  const n = points.length / 3;
  const ring = radial + 1;
  const pos = new Float32Array(n * ring * 3 + ring * 3);
  const nor = new Float32Array(pos.length);
  const uv = new Float32Array((n + 1) * ring * 2);
  let v = 0, u = 0;
  for (let i = 0; i <= n; i++) {
    const m = i % n;
    const Nn = frames.N[m], Bn = frames.B[m];
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      const nx = c * Nn[0] + s * Bn[0], ny = c * Nn[1] + s * Bn[1], nz = c * Nn[2] + s * Bn[2];
      pos[v] = points[m * 3] + radius * nx;
      pos[v + 1] = points[m * 3 + 1] + radius * ny;
      pos[v + 2] = points[m * 3 + 2] + radius * nz;
      nor[v] = nx; nor[v + 1] = ny; nor[v + 2] = nz;
      v += 3;
      uv[u++] = i / n;
      uv[u++] = j / radial;
    }
  }
  const idx = new Uint32Array(n * radial * 6);
  let k = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * ring + j, b = (i + 1) * ring + j, c = (i + 1) * ring + j + 1, d = i * ring + j + 1;
      // counter-clockwise (a,d,b): (d-a)x(b-a) = B x T = +N, the outward normal
      idx[k++] = a; idx[k++] = d; idx[k++] = b;
      idx[k++] = b; idx[k++] = d; idx[k++] = c;
    }
  }
  return { position: pos, normal: nor, uv, index: idx };
}

// Halo node layout: label 1 at 12 o'clock, clockwise, 360/13 apart.
export function haloNodes(radius = 1.14) {
  const out = [];
  for (let n = 0; n < 13; n++) {
    const th = Math.PI / 2 - n * ((2 * Math.PI) / 13);
    out.push([radius * Math.cos(th), radius * Math.sin(th), 0]);
  }
  return out;
}
