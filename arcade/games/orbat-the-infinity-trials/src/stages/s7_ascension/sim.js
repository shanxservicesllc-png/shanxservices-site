// S7 Infinity Ascension: 13 chained segments (one per node), each a slice of one
// of the six built dimensions, sharing a single pool of 3 lives. Each segment runs
// the real stage simulation (same rules, same one-button verbs) for segTicks or
// until that stage ends early. Lives lost inside a segment come out of the shared
// pool. Clearing all 13 segments ascends.
// Deterministic: segment order and each segment's seed come from the stage RNG.
import { createS1, stepS1 } from '../s1_awakening/sim.js';
import { createS2, stepS2 } from '../s2_streets/sim.js';
import { createS3, stepS3 } from '../s3_loop/sim.js';
import { createS4, stepS4 } from '../s4_vision/sim.js';
import { createS5, stepS5 } from '../s5_kyroween/sim.js';
import { createS6, stepS6 } from '../s6_horizon/sim.js';
import { mulberry32 } from '../../core/rng.js';

export const S7 = {
  id: 's7_ascension',
  segments: 13,
  segTicks: 480,   // 8 s per segment
  lives: 3,
  childLives: 99,  // children never end on their own lives; the shared pool decides
};

export const SEGMENT_SIMS = {
  s1_awakening: { create: createS1, step: stepS1 },
  s2_streets: { create: createS2, step: stepS2 },
  s3_loop: { create: createS3, step: stepS3 },
  s4_vision: { create: createS4, step: stepS4 },
  s5_kyroween: { create: createS5, step: stepS5 },
  s6_horizon: { create: createS6, step: stepS6 },
};
const POOL = Object.keys(SEGMENT_SIMS);

export function buildOrder(rng) {
  const order = [];
  let prev = null;
  for (let i = 0; i < S7.segments; i++) {
    let id;
    do { id = POOL[rng.int(POOL.length)]; } while (id === prev);
    order.push({ stageId: id, seed: (rng() * 4294967296) >>> 0 });
    prev = id;
  }
  return order;
}

function startSegment(s, emit) {
  const seg = s.order[s.seg];
  const def = SEGMENT_SIMS[seg.stageId];
  s.child = def.create(mulberry32(seg.seed), { assist: s.assist });
  s.child.lives = S7.childLives;
  s.childLives = S7.childLives;
  s.childId = seg.stageId;
  s.segTick = 0;
  s.orb = s.child.orb;
  s.teleported = true;
  if (emit) emit('segment', { n: s.seg + 1, of: S7.segments, stageId: seg.stageId });
}

export function createS7(rng, opts = {}) {
  const s = {
    id: S7.id,
    tick: 0,
    order: buildOrder(rng),
    seg: 0,
    segTick: 0,
    child: null,
    childId: null,
    childLives: 0,
    banked: 0,        // score from finished segments
    orb: null,
    teleported: true,
    lives: S7.lives,
    score: 0,
    combo: 0,
    perfects: 0,
    lastJudge: null,
    done: null,
    assist: !!opts.assist,
  };
  startSegment(s, null);
  return s;
}

export function stepS7(s, events, emit) {
  s.tick++;
  s.segTick++;
  s.teleported = false;
  if (s.done) return;
  const childEmit = (type, data) => {
    if (type === 'stage:clear' || type === 'stage:fail') return; // segment end is decided here
    emit(type, data);
  };
  SEGMENT_SIMS[s.childId].step(s.child, events, childEmit);
  const c = s.child;
  if (c.lives < s.childLives) {
    s.lives -= s.childLives - c.lives;
    s.childLives = c.lives;
    if (s.lives <= 0) {
      s.lives = 0;
      s.score = s.banked + c.score;
      s.done = 'fail';
      emit('stage:fail', { reason: 'ascension', segment: s.seg + 1 });
      return;
    }
  }
  s.combo = c.combo;
  s.perfects = (s.perfectsBanked || 0) + c.perfects;
  s.score = s.banked + c.score;
  s.orb = c.orb;
  s.teleported = s.teleported || c.teleported;

  if (c.done || s.segTick >= S7.segTicks) {
    s.banked += c.score;
    s.perfectsBanked = (s.perfectsBanked || 0) + c.perfects;
    emit('segment:clear', { n: s.seg + 1, stageId: s.childId, score: c.score });
    s.seg++;
    if (s.seg >= S7.segments) {
      s.score = s.banked + s.lives * 500;
      s.done = 'clear';
      emit('stage:clear', { score: s.score });
      return;
    }
    startSegment(s, emit);
  }
}

export function s7Progress(s) {
  return Math.min(1, (s.seg + s.segTick / S7.segTicks) / S7.segments);
}
