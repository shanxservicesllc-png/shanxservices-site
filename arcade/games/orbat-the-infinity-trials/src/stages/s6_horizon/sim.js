// S6 Event Horizon: the orb orbits a gravity well.
// Hold = add mass: the orb falls inward (radius shrinks) and speeds up.
// Release = slingshot outward: the orbit slowly widens.
// Gold portals open ahead on the orbit at a target radius. When the orb reaches
// the portal's angle it must be inside the portal band, or the portal collapses
// (lose a life). Inside the coral swallow line or past the outer edge also costs
// a life (orbit resets). Portal targets are clamped to what is reachable in the
// time available, so every portal is fair.
// Deterministic: only + - * / and sqrt in the simulation.

export const S6 = {
  id: 's6_horizon',
  lives: 3,
  portals: 14,
  k: 0.1,            // omega = k / r^1.5 (rad per tick)
  rStart: 2.4,
  rMin: 0.9,         // swallow line
  rMax: 4.0,         // escape edge
  inRate: 0.02,      // radius change per tick while holding
  outRate: 0.012,    // radius change per tick while released
  band: 0.35,
  perfectBand: 0.12,
  rLo: 1.3,
  rHi: 3.5,
  invulnTicks: 30,
};

export function omega(r) {
  return S6.k / (r * Math.sqrt(r));
}

// Choose the next portal so it is reachable: radius change limited to 60% of what
// holding/releasing can achieve in the ticks before the orb arrives.
export function nextPortal(rng, phi, r, id) {
  const dphi = Math.PI * (1 + rng() * 0.5);
  let target = S6.rLo + rng() * (S6.rHi - S6.rLo);
  const fastest = omega(Math.min(r, target)); // conservative: shortest arrival time
  const ticks = dphi / fastest;
  const rate = target < r ? S6.inRate : S6.outRate;
  const maxDr = 0.6 * ticks * rate;
  if (target > r + maxDr) target = r + maxDr;
  if (target < r - maxDr) target = r - maxDr;
  target = Math.max(S6.rLo, Math.min(S6.rHi, target));
  return { id, phi: phi + dphi, openPhi: phi, r: target, openTick: 0 };
}

export function createS6(rng, opts = {}) {
  const s = {
    id: S6.id,
    tick: 0,
    rng,
    r: S6.rStart,
    phi: 0,
    holding: false,
    portal: null,
    portalsDone: 0,
    collected: 0,
    orb: { x: S6.rStart, y: 0, z: 0 },
    teleported: true,
    lives: S6.lives,
    invuln: 0,
    score: 0,
    combo: 0,
    perfects: 0,
    lastJudge: null,
    done: null,
    assist: !!opts.assist,
  };
  s.portal = nextPortal(rng, 0, s.r, 0);
  s.portal.openTick = 0;
  return s;
}

function setOrb(s) {
  // world position for rendering/interpolation (x/y plane around the well)
  s.orb.x = s.r * Math.cos(s.phi);
  s.orb.y = s.r * Math.sin(s.phi);
  s.orb.z = 0;
}

function resetOrbit(s, emit, why) {
  s.lives--;
  s.combo = 0;
  s.lastJudge = why === 'swallowed' ? 'SWALLOWED' : 'LOST';
  emit(why, { lives: s.lives, r: s.r });
  s.r = S6.rStart;
  s.invuln = S6.invulnTicks;
  // give the player a fresh half orbit to the (re-placed) portal
  s.portal = nextPortal(s.rng, s.phi, s.r, s.portal.id);
  s.portal.openTick = s.tick;
  s.teleported = true;
  if (s.lives <= 0) { s.done = 'fail'; emit('stage:fail', { reason: why }); }
}

export function stepS6(s, events, emit) {
  s.tick++;
  s.teleported = false;
  for (let i = 0; i < events.length; i++) {
    const t = events[i].type;
    if (t === 'PRESS_DOWN') { s.holding = true; emit('mass:on', {}); }
    else if (t === 'TAP' || t === 'RELEASE' || t === 'CANCEL') { if (s.holding) emit('mass:off', {}); s.holding = false; }
  }
  if (s.done) return;
  if (s.invuln > 0) s.invuln--;
  s.r += s.holding ? -S6.inRate : S6.outRate;
  s.phi += omega(s.r);
  if (s.r < S6.rMin) { resetOrbit(s, emit, 'swallowed'); setOrb(s); return; }
  if (s.r > S6.rMax) { resetOrbit(s, emit, 'escaped'); setOrb(s); return; }

  const p = s.portal;
  if (s.phi >= p.phi) {
    const dr = s.r - p.r, a = dr < 0 ? -dr : dr;
    const band = s.assist ? S6.band * 1.4 : S6.band;
    if (a <= band) {
      s.combo++;
      s.collected++;
      const perfect = a <= S6.perfectBand;
      let g = Math.floor(120 * (1 + 0.1 * (s.combo - 1)));
      if (perfect) { g += 80; s.perfects++; }
      s.score += g;
      s.lastJudge = perfect ? 'PERFECT' : 'GOOD';
      emit('portal', { id: p.id, judge: s.lastJudge, combo: s.combo });
    } else {
      s.lives--;
      s.combo = 0;
      s.lastJudge = 'COLLAPSED';
      emit('portal:collapse', { id: p.id, lives: s.lives, dr });
      if (s.lives <= 0) { s.done = 'fail'; emit('stage:fail', { reason: 'portal' }); setOrb(s); return; }
    }
    s.portalsDone++;
    if (s.portalsDone >= S6.portals) {
      s.score += s.lives * 300;
      s.done = 'clear';
      emit('stage:clear', { score: s.score });
      setOrb(s);
      return;
    }
    s.portal = nextPortal(s.rng, s.phi, s.r, p.id + 1);
    s.portal.openTick = s.tick;
  }
  setOrb(s);
}

export function s6Progress(s) {
  return Math.min(1, s.portalsDone / S6.portals);
}
