// S5 Kyroween: the orb hops a dark hex path, one platform per beat.
// Holding grows the lantern; releasing lets it fade.
//  - Stone platforms (req 0) are always solid.
//  - Phantom platforms (req 500 / 800) are solid only if the lantern is at least
//    that bright when the orb lands. Otherwise the orb falls, loses a life and
//    retries the same jump.
//  - Ghost platforms: a ghost strikes as the orb lands. A bright lantern
//    (above the ghost limit) draws it in and costs a life; a dim lantern evades.
// Lantern is an integer 150..1000. Pure deterministic simulation.

export const S5 = {
  id: 's5_kyroween',
  stepTicks: 30,       // one hop per beat (120 BPM)
  steps: 60,
  lives: 3,
  lMin: 150,
  lMax: 1000,
  grow: 45,            // 150 -> 800 in 15 ticks: half a hop of reaction time for the brightest phantom
  decay: 15,
  ghostLimit: 550,
  assistGhostLimit: 680,
  fallTicks: 36,
  firstStep: 5,
  laneStep: 0.9,
};

export function buildPath(rng) {
  const plats = [{ x: 0, req: 0, ghost: false }];
  let x = 0;
  let lastGhost = -10, last800 = -10;
  for (let k = 1; k <= S5.steps; k++) {
    const r = rng.int(3) - 1;
    x = Math.max(-2, Math.min(2, x + r)) ;
    let req = 0, ghost = false;
    if (k >= S5.firstStep) {
      const section = k < 20 ? 0 : k < 40 ? 1 : 2;
      const roll = rng();
      const p500 = [0.3, 0.3, 0.3][section], p800 = [0.1, 0.25, 0.35][section], pg = [0.18, 0.22, 0.26][section];
      if (roll < p800 && k - lastGhost >= 2) { req = 800; last800 = k; }
      else if (roll < p800 + p500) req = 500;
      // Fair timing: a ghost only follows a plain stone step, so the player never has to
      // release on the exact landing tick of a lit phantom to dim in time.
      else if (roll < p800 + p500 + pg && plats[k - 1].req === 0 && k - lastGhost >= 2) { ghost = true; lastGhost = k; }
    }
    plats.push({ x: x * S5.laneStep, req, ghost });
  }
  return plats;
}

export function createS5(rng, opts = {}) {
  const plats = buildPath(rng);
  return {
    id: S5.id,
    tick: 0,
    plats,
    k: 0,
    hopT: 0,
    phase: 'hop',
    phaseTick: 0,
    lantern: S5.lMin,
    holding: false,
    orb: { x: 0, y: 0.6, z: 0 },
    teleported: true,
    lives: S5.lives,
    score: 0,
    combo: 0,
    perfects: 0,
    lastJudge: null,
    done: null,
    assist: !!opts.assist,
    fallFrom: { x: 0, y: 0, z: 0 },
  };
}

export const platZ = (k) => k * 2.4;

export function stepS5(s, events, emit) {
  s.tick++;
  s.teleported = false;
  for (let i = 0; i < events.length; i++) {
    const t = events[i].type;
    if (t === 'PRESS_DOWN') { s.holding = true; emit('lantern:on', {}); }
    else if (t === 'TAP' || t === 'RELEASE' || t === 'CANCEL') { if (s.holding) emit('lantern:off', {}); s.holding = false; }
  }
  if (s.done) return;
  s.lantern = s.holding ? Math.min(S5.lMax, s.lantern + S5.grow) : Math.max(S5.lMin, s.lantern - S5.decay);
  if (s.tick % S5.stepTicks === 0) emit('beat', { n: s.tick / S5.stepTicks });

  if (s.phase === 'fall') {
    s.phaseTick++;
    const t = s.phaseTick;
    s.orb.y = s.fallFrom.y - 0.004 * t * t;
    if (t >= S5.fallTicks) {
      const p = s.plats[s.k];
      s.orb.x = p.x; s.orb.y = 0.6; s.orb.z = platZ(s.k);
      s.teleported = true;
      s.phase = 'hop';
      s.hopT = 0;
      s.lantern = S5.lMin;
    }
    return;
  }

  s.hopT++;
  const a = s.plats[s.k], b = s.plats[s.k + 1];
  const u = s.hopT / S5.stepTicks;
  s.orb.x = a.x + (b.x - a.x) * u;
  s.orb.z = platZ(s.k) + (platZ(s.k + 1) - platZ(s.k)) * u;
  s.orb.y = 0.6 + 3.2 * u * (1 - u);
  if (s.hopT < S5.stepTicks) return;

  // landing on platform k+1
  s.hopT = 0;
  if (s.lantern < b.req) {
    s.lives--;
    s.combo = 0;
    s.lastJudge = 'FELL';
    emit('fall', { k: s.k + 1, lives: s.lives, need: b.req, had: s.lantern });
    if (s.lives <= 0) { s.done = 'fail'; emit('stage:fail', { reason: 'fall' }); return; }
    s.phase = 'fall';
    s.phaseTick = 0;
    s.fallFrom = { x: s.orb.x, y: s.orb.y, z: s.orb.z };
    return;
  }
  s.k++;
  s.orb.y = 0.6;
  s.combo++;
  let g = Math.floor((b.req >= 800 ? 80 : b.req >= 500 ? 50 : 20) * (1 + 0.05 * (s.combo - 1)));
  emit('land', { k: s.k, req: b.req });
  if (b.ghost) {
    const limit = s.assist ? S5.assistGhostLimit : S5.ghostLimit;
    if (s.lantern > limit) {
      s.lives--;
      s.combo = 0;
      g = 0;
      s.lastJudge = 'CAUGHT';
      emit('ghost:hit', { k: s.k, lives: s.lives });
      if (s.lives <= 0) { s.done = 'fail'; emit('stage:fail', { reason: 'ghost' }); return; }
    } else {
      g += 100;
      s.perfects++;
      s.lastJudge = 'EVADED';
      emit('ghost:evade', { k: s.k });
    }
  } else if (b.req > 0) {
    s.lastJudge = 'LIT';
  }
  s.score += g;
  if (s.k >= S5.steps) {
    s.score += s.lives * 300;
    s.done = 'clear';
    emit('stage:clear', { score: s.score });
  }
}

export function s5Progress(s) {
  return Math.min(1, s.k / S5.steps);
}
