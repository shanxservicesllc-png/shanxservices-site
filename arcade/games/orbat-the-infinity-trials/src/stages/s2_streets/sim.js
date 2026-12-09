// S2 ShanX Streets: the orb auto-runs down a night street at 120 BPM.
// PRESS_DOWN swaps lane immediately (the press edge, not the release).
// Coral barriers arrive on the beat; gold rings are pickups.
// Swapping on the beat earns PERFECT/GOOD timing bonuses.
// Pure deterministic simulation with integer ticks.

export const S2 = {
  id: 's2_streets',
  beatTicks: 30,          // 120 BPM at 60 Hz
  laneX: 1.3,
  swapTicks: 8,
  lives: 3,
  invulnTicks: 45,
  endBeat: 96,            // 48 s of running
  firstBeat: 6,
  speed0: 0.22,           // world units per tick
  accel: 0.00004,
  perfectTicks: 3,        // +/- 50 ms
  goodTicks: 6,           // +/- 100 ms
  hitHalfWidth: 0.95,
};

export function distAt(t) {
  return S2.speed0 * t + S2.accel * t * (t - 1) * 0.5;
}

export function speedAt(t) {
  return S2.speed0 + S2.accel * t;
}

export function laneToX(lane) {
  return lane === 0 ? -S2.laneX : S2.laneX;
}

// Build a solvable pattern: never both lanes blocked on one beat.
export function buildPattern(rng, { difficulty = 0 } = {}) {
  const items = [];
  let lane = rng.int(2);
  for (let b = S2.firstBeat; b < S2.endBeat - 2; b++) {
    const section = b < 30 ? 0 : b < 62 ? 1 : 2;
    const every = section === 0 ? 2 : 1;
    if ((b - S2.firstBeat) % every !== 0) continue;
    // Chance to switch the blocked lane grows with section.
    const switchP = [0.5, 0.6, 0.7][section] + difficulty * 0.1;
    if (rng() < switchP) lane = 1 - lane;
    const tick = b * S2.beatTicks;
    // Section 1+: occasional rest beat
    if (section > 0 && rng() < 0.18) {
      items.push({ tick, lane: 1 - lane, kind: 'ring' });
      continue;
    }
    items.push({ tick, lane, kind: 'barrier' });
    if (rng() < 0.35) items.push({ tick: tick + 15, lane: 1 - lane, kind: 'ring' });
  }
  items.sort((a, b) => a.tick - b.tick);
  for (let i = 0; i < items.length; i++) {
    items[i].z = distAt(items[i].tick);
    items[i].state = 0; // 0 pending, 1 dodged/collected, 2 hit
    items[i].id = i;
  }
  return items;
}

export function createS2(rng, opts = {}) {
  return {
    id: S2.id,
    tick: 0,
    phase: 'run',
    items: buildPattern(rng, opts),
    next: 0,
    lane: 0,
    swapFrom: -S2.laneX,
    swapT: S2.swapTicks,
    orb: { x: -S2.laneX, y: 0.6, z: 0 },
    teleported: true,
    dist: 0,
    lives: S2.lives,
    invuln: 0,
    score: 0,
    combo: 0,
    perfects: 0,
    lastJudge: null,
    done: null,
    beat: 0,
  };
}

export function beatError(tick) {
  const m = tick % S2.beatTicks;
  return m <= S2.beatTicks / 2 ? m : m - S2.beatTicks; // signed ticks to nearest beat
}

export function stepS2(s, events, emit) {
  s.tick++;
  s.teleported = false;

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev.type !== 'PRESS_DOWN' || s.done) continue;
    s.swapFrom = s.orb.x;
    s.lane = 1 - s.lane;
    s.swapT = 0;
    const err = beatError(s.tick);
    const a = err < 0 ? -err : err;
    let j = null;
    if (a <= S2.perfectTicks) { j = 'PERFECT'; s.score += 30; s.perfects++; }
    else if (a <= S2.goodTicks) { j = 'GOOD'; s.score += 10; }
    s.lastJudge = j;
    emit('swap', { lane: s.lane, judge: j, err });
  }

  if (s.done) return;

  if (s.swapT < S2.swapTicks) s.swapT++;
  const target = laneToX(s.lane);
  const u = s.swapT / S2.swapTicks;
  const e = u * u * (3 - 2 * u); // smoothstep, deterministic arithmetic
  s.orb.x = s.swapFrom + (target - s.swapFrom) * e;
  s.dist = distAt(s.tick);
  s.orb.z = s.dist;
  if (s.invuln > 0) s.invuln--;

  if (s.tick % S2.beatTicks === 0) {
    s.beat = s.tick / S2.beatTicks;
    emit('beat', { n: s.beat });
  }

  while (s.next < s.items.length && s.items[s.next].tick <= s.tick) {
    const it = s.items[s.next++];
    const dx = s.orb.x - laneToX(it.lane);
    const near = (dx < 0 ? -dx : dx) < S2.hitHalfWidth;
    if (it.kind === 'barrier') {
      if (near && s.invuln === 0) {
        it.state = 2;
        s.lives--;
        s.combo = 0;
        s.invuln = S2.invulnTicks;
        emit('hit', { lives: s.lives, id: it.id });
        if (s.lives <= 0) {
          s.done = 'fail';
          emit('stage:fail', { reason: 'barrier' });
          return;
        }
      } else if (!near) {
        it.state = 1;
        s.combo++;
        const g = Math.floor(50 * (1 + 0.1 * (s.combo - 1)));
        s.score += g;
        emit('dodge', { combo: s.combo, score: g, id: it.id });
      }
    } else if (near) {
      it.state = 1;
      s.score += 100;
      emit('ring', { id: it.id });
    }
  }

  if (s.tick >= S2.endBeat * S2.beatTicks) {
    s.score += s.lives * 300;
    s.done = 'clear';
    emit('stage:clear', { score: s.score });
  }
}

export function s2Progress(s) {
  return Math.min(1, s.tick / (S2.endBeat * S2.beatTicks));
}
