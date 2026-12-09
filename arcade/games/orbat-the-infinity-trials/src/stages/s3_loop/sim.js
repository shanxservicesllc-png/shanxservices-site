// S3 Infinity Loop: the orb flies down a ring tunnel at 120 BPM. Each gate ring
// has one notch at 12, 3, 6 or 9 o'clock. Every PRESS_DOWN turns the orb's key
// (node 1 + key beam) 90 degrees clockwise. The key must point at the notch when
// the ring arrives. The press that set the key, if on the beat, scores PERFECT/GOOD.
// Pure deterministic simulation with integer ticks.

export const S3 = {
  id: 's3_loop',
  beatTicks: 30,
  firstBeat: 6,
  endBeat: 80,       // 40 s
  lives: 3,
  speed: 0.3,        // units per tick
  perfectTicks: 3,
  goodTicks: 6,
};

// Fair-timing rule: a player who can press once every MIN_PRESS_INTERVAL ticks
// (20 ticks = 3 taps per second) can always make every ring. A ring may require
// at most floor(spacing / MIN_PRESS_INTERVAL) quarter turns, where spacing is the
// tick gap since the previous ring (the first ring counts from tick 0).
export const MIN_PRESS_INTERVAL = 20;

export function maxTurns(spacing) {
  return Math.min(3, Math.floor(spacing / MIN_PRESS_INTERVAL));
}

// orient 0=12 o'clock, 1=3, 2=6, 3=9 (clockwise)
export function buildRings(rng) {
  const items = [];
  let gap = 0;
  let prevTick = 0;
  for (let b = S3.firstBeat; b < S3.endBeat - 1; b++) {
    const section = b < 30 ? 0 : b < 56 ? 1 : 2;
    if (section < 2 && (b - S3.firstBeat) % 2 !== 0) continue;
    const tick = b * S3.beatTicks;
    const deltas = section === 0 ? [0, 1, 1, 2] : section === 1 ? [1, 1, 2, 3] : [0, 1, 1, 1, 2];
    const cap = maxTurns(tick - prevTick);
    gap = (gap + Math.min(cap, deltas[rng.int(deltas.length)])) % 4;
    items.push({ tick, gap, state: 0, id: items.length, z: tick * S3.speed });
    prevTick = tick;
  }
  return items;
}

export function createS3(rng, opts = {}) {
  return {
    id: S3.id,
    tick: 0,
    items: buildRings(rng),
    next: 0,
    orient: 0,
    turns: 0,
    lastTurnTick: 0,
    pressJudge: null,   // judge of the last turn since the previous ring
    orb: { x: 0, y: 0, z: 0 },
    teleported: true,
    dist: 0,
    lives: S3.lives,
    score: 0,
    combo: 0,
    perfects: 0,
    lastJudge: null,
    done: null,
    assist: !!opts.assist,
  };
}

function beatErr(tick) {
  const m = tick % S3.beatTicks;
  return m <= S3.beatTicks / 2 ? m : m - S3.beatTicks;
}

export function stepS3(s, events, emit) {
  s.tick++;
  s.teleported = false;
  const pw = s.assist ? 5 : S3.perfectTicks, gw = s.assist ? 9 : S3.goodTicks;
  for (let i = 0; i < events.length; i++) {
    if (events[i].type !== 'PRESS_DOWN' || s.done) continue;
    s.turns++;
    s.orient = (s.orient + 1) % 4;
    s.lastTurnTick = s.tick;
    const e = beatErr(s.tick), a = e < 0 ? -e : e;
    s.pressJudge = a <= pw ? 'PERFECT' : a <= gw ? 'GOOD' : null;
    emit('turn', { orient: s.orient, judge: s.pressJudge });
  }
  if (s.done) return;
  s.dist = s.tick * S3.speed;
  s.orb.z = s.dist;
  if (s.tick % S3.beatTicks === 0) emit('beat', { n: s.tick / S3.beatTicks });

  while (s.next < s.items.length && s.items[s.next].tick <= s.tick) {
    const r = s.items[s.next++];
    const lastTurnTick = s.lastTurnTick;
    if (s.orient === r.gap) {
      r.state = 1;
      s.combo++;
      let g = Math.floor(100 * (1 + 0.1 * (s.combo - 1)));
      const j = s.pressJudge;
      if (j === 'PERFECT') { g += 60; s.perfects++; } else if (j === 'GOOD') g += 20;
      s.score += g;
      s.lastJudge = j || 'PASS';
      emit('ring:pass', { id: r.id, judge: s.lastJudge, combo: s.combo, score: g });
    } else {
      r.state = 2;
      s.lives--;
      s.combo = 0;
      s.lastJudge = 'MISS';
      // diagnostic detail for harness/QA: where the key was vs. where the notch was
      emit('ring:miss', { id: r.id, lives: s.lives, gap: r.gap, orient: s.orient, turns: s.turns, lastTurnTick, ringTick: r.tick });
      if (s.lives <= 0) {
        s.done = 'fail';
        emit('stage:fail', { reason: 'ring' });
        return;
      }
    }
    s.pressJudge = null;
  }

  if (s.tick >= S3.endBeat * S3.beatTicks) {
    s.score += s.lives * 300;
    s.done = 'clear';
    emit('stage:clear', { score: s.score });
  }
}

export function s3Progress(s) {
  return Math.min(1, s.tick / (S3.endBeat * S3.beatTicks));
}
