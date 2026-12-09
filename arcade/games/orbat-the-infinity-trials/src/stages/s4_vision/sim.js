// S4 Infinity Vision: the orb runs a corridor with a floor and a ceiling.
// PRESS_DOWN flips gravity immediately (orb moves to the other surface over
// flipTicks). Void gaps on one surface must be avoided by being on the other.
// A mirrored orb rides the opposite surface. Gold sync gates sit in the free
// window between opposite-side gaps: if the flip crosses the centre line (orb and
// mirror meet, bands and nodes aligned) within 3 ticks of the gate, PERFECT SYNC;
// within 6, SYNC. Sync is a bonus only, never a penalty.
// Fair timing: every required flip has a free window of at least 15 ticks and
// consecutive required flips are at least 30 ticks apart (one press per 20 ticks suffices).

export const S4 = {
  id: 's4_vision',
  beatTicks: 30,
  firstBeat: 6,
  endBeat: 80,       // 40 s
  lives: 3,
  flipTicks: 10,
  speed: 0.26,
  invulnTicks: 45,
  floorY: 0.6,
  ceilY: 3.4,
  syncPerfect: 3,
  syncGood: 6,
  minFreeWindow: 15,
};

export function buildCourse(rng) {
  const gaps = [];
  const syncs = [];
  let side = rng.int(2);
  let prev = null;
  for (let b = S4.firstBeat; b < S4.endBeat - 2; b++) {
    const section = b < 30 ? 0 : b < 56 ? 1 : 2;
    if (section < 2 && (b - S4.firstBeat) % 2 !== 0) continue;
    const t0 = b * S4.beatTicks;
    const len = section === 0 ? 30 : section === 1 ? 36 : 15;
    const flipP = [0.55, 0.65, 0.7][section];
    if (rng() < flipP) side = 1 - side;
    const g = { id: gaps.length, side, t0, t1: t0 + len, state: 0 };
    if (prev && prev.side !== side) {
      // the player must flip inside (prev.t1, t0); put a sync gate at its centre
      const free = t0 - prev.t1;
      if (free < S4.minFreeWindow) throw new Error('S4 course: free window too small');
      syncs.push({ id: syncs.length, tick: prev.t1 + Math.floor(free / 2), state: 0 });
    }
    gaps.push(g);
    prev = g;
  }
  return { gaps, syncs };
}

export function createS4(rng, opts = {}) {
  const course = buildCourse(rng);
  return {
    id: S4.id,
    tick: 0,
    gaps: course.gaps,
    syncs: course.syncs,
    nextSync: 0,
    side: 0,            // target surface: 0 floor, 1 ceiling
    fromSide: 0,
    flipT: S4.flipTicks,
    flipTick: -100,     // tick the current flip started
    crossed: true,
    orb: { x: 0, y: S4.floorY, z: 0 },
    mirror: { y: S4.ceilY },
    teleported: true,
    dist: 0,
    lives: S4.lives,
    invuln: 0,
    score: 0,
    combo: 0,
    perfects: 0,
    lastJudge: null,
    done: null,
    assist: !!opts.assist,
  };
}

function sideY(side) { return side === 0 ? S4.floorY : S4.ceilY; }

// Which surface the orb is touching for hazard purposes.
export function occupiedSide(s) {
  return s.flipT < S4.flipTicks / 2 ? s.fromSide : s.side;
}

export function stepS4(s, events, emit) {
  s.tick++;
  s.teleported = false;
  for (let i = 0; i < events.length; i++) {
    if (events[i].type !== 'PRESS_DOWN' || s.done) continue;
    s.fromSide = occupiedSide(s);
    s.side = 1 - s.fromSide;
    s.flipT = 0;
    s.flipTick = s.tick;
    s.crossed = false;
    emit('flip', { side: s.side });
  }
  if (s.done) return;
  if (s.flipT < S4.flipTicks) s.flipT++;
  const u = s.flipT / S4.flipTicks;
  const e = u * u * (3 - 2 * u);
  const y0 = sideY(s.fromSide), y1 = sideY(s.side);
  s.orb.y = y0 + (y1 - y0) * e;
  s.mirror.y = S4.floorY + S4.ceilY - s.orb.y;
  s.dist = s.tick * S4.speed;
  s.orb.z = s.dist;
  if (s.invuln > 0) s.invuln--;
  if (s.tick % S4.beatTicks === 0) emit('beat', { n: s.tick / S4.beatTicks });

  // Perfect Sync: judged on the tick the flip crosses the centre line
  if (!s.crossed && s.flipT >= S4.flipTicks / 2) {
    s.crossed = true;
    const pw = s.assist ? 5 : S4.syncPerfect, gw = s.assist ? 9 : S4.syncGood;
    for (let i = s.nextSync; i < s.syncs.length; i++) {
      const g = s.syncs[i];
      if (g.state !== 0) continue;
      const d = s.tick - g.tick, a = d < 0 ? -d : d;
      if (g.tick - s.tick > gw) break;
      if (a <= gw) {
        g.state = 1;
        const perfect = a <= pw;
        s.score += perfect ? 150 : 60;
        if (perfect) s.perfects++;
        s.lastJudge = perfect ? 'PERFECT SYNC' : 'SYNC';
        emit('sync', { id: g.id, judge: s.lastJudge, err: d });
        break;
      }
    }
  }
  while (s.nextSync < s.syncs.length && s.syncs[s.nextSync].tick + S4.syncGood < s.tick) {
    const g = s.syncs[s.nextSync++];
    if (g.state === 0) { g.state = 2; emit('sync:miss', { id: g.id }); }
  }

  // void gaps
  const occ = occupiedSide(s);
  for (let i = 0; i < s.gaps.length; i++) {
    const g = s.gaps[i];
    if (g.t0 > s.tick) break;
    if (s.tick >= g.t1) {
      if (g.state === 0) {
        g.state = 1;
        s.combo++;
        const pts = Math.floor(40 * (1 + 0.1 * (s.combo - 1)));
        s.score += pts;
        emit('gap:clear', { id: g.id, combo: s.combo });
      }
      continue;
    }
    if (g.state === 0 && g.side === occ) {
      g.state = 2;
      if (s.invuln === 0) {
        s.lives--;
        s.combo = 0;
        s.invuln = S4.invulnTicks;
        s.lastJudge = 'VOID';
        emit('void', { id: g.id, lives: s.lives, side: occ, tick: s.tick, flipTick: s.flipTick });
        if (s.lives <= 0) { s.done = 'fail'; emit('stage:fail', { reason: 'void' }); return; }
      }
    }
  }

  if (s.tick >= S4.endBeat * S4.beatTicks) {
    s.score += s.lives * 300;
    s.done = 'clear';
    emit('stage:clear', { score: s.score });
  }
}

export function s4Progress(s) {
  return Math.min(1, s.tick / (S4.endBeat * S4.beatTicks));
}
