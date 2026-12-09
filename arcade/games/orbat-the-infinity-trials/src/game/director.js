// Director: the deterministic game state machine.
//   title -> intro -> play -> (portal -> intro -> play)* -> results -> (retry | title)
// Everything that affects score or outcome lives here and advances only in
// integer ticks from (edges, commands). Rendering quality, frame rate and the
// VFX RNG never feed back into it, so replays match across quality tiers.
import { InputMachine } from '../core/input.js';
import { mulberry32, deriveSeed } from '../core/rng.js';
import { PLAYABLE, stageById, nextPlayable } from '../stages/registry.js';

export const INTRO_TICKS = 96;
export const PORTAL_TICKS = 96;
export const RESULTS_LOCK_TICKS = 50;

export class Director {
  constructor({ seed = 13, startStage = PLAYABLE[0].id, assist = false } = {}) {
    this.seed = seed >>> 0;
    this.startStage = stageById(startStage)?.sim ? startStage : PLAYABLE[0].id;
    this.input = new InputMachine();
    this.tickN = 0;
    this.state = 'title';
    this.stateTick = 0;
    this.stageDef = null;
    this.sim = null;
    this.run = null;
    this.results = null;
    this.out = [];
    this.pendingCmds = [];
    this.log = [];
    this.recording = true;
    this.assist = !!assist; // timing assist; changed only via logged commands
  }

  // Queue a UI command (retry, title, start:<stageId>). Applied on next tick.
  command(c) {
    this.pendingCmds.push(c);
  }

  emit(type, data) {
    this.out.push({ type, tick: this.tickN, ...data });
  }

  drainEvents() {
    if (this.out.length === 0) return EMPTY;
    const o = this.out;
    this.out = [];
    return o;
  }

  tick(edges = EMPTY) {
    this.tickN++;
    this.stateTick++;
    const cmds = this.pendingCmds.length ? this.pendingCmds : EMPTY;
    if (cmds.length) this.pendingCmds = [];
    if (this.recording && (edges.length || cmds.length)) {
      this.log.push({ t: this.tickN, e: edges.slice(), c: cmds.slice() });
    }
    for (const c of cmds) this.applyCommand(c);

    const events = this.input.step(edges);
    for (const ev of events) if (ev.type !== 'HOLD_TICK') this.emit('input', { ev: ev.type });

    switch (this.state) {
      case 'title':
        if (events.some((e) => e.type === 'PRESS_DOWN')) this.startRun(this.startStage);
        break;
      case 'intro':
        if (this.stateTick >= INTRO_TICKS) this.go('play');
        break;
      case 'play':
        this.stepStage(events);
        break;
      case 'portal':
        if (this.stateTick >= PORTAL_TICKS) this.beginStage(this.run.nextId);
        break;
      case 'results':
        if (this.stateTick >= RESULTS_LOCK_TICKS && events.some((e) => e.type === 'PRESS_DOWN')) {
          this.applyCommand('retry');
        }
        break;
    }
  }

  applyCommand(c) {
    if (c === 'assist:1' || c === 'assist:0') {
      this.assist = c === 'assist:1'; // takes effect from the next stage start
    } else if (c === 'title') {
      this.sim = null;
      this.stageDef = null;
      this.go('title');
    } else if (c === 'retry') {
      const id = this.results && this.results.outcome === 'fail' ? this.results.stageId : this.startStage;
      this.startRun(id);
    } else if (c.startsWith('start:')) {
      const id = c.slice(6);
      if (stageById(id)?.sim) { this.startStage = id; this.startRun(id); }
    }
  }

  startRun(stageId) {
    this.run = { totalScore: 0, perfects: 0, stages: [], nextId: null, startId: stageId };
    this.results = null;
    this.beginStage(stageId);
  }

  beginStage(stageId) {
    this.stageDef = stageById(stageId);
    const rng = mulberry32(deriveSeed(this.seed, stageId));
    this.sim = this.stageDef.sim.create(rng, { assist: this.assist });
    this.emit('stage:begin', { stageId });
    this.go('intro');
  }

  stepStage(events) {
    const emit = (type, data) => this.emit(type, data);
    this.stageDef.sim.step(this.sim, events, emit);
    if (!this.sim.done) return;
    const rec = { stageId: this.stageDef.id, score: this.sim.score, perfects: this.sim.perfects, outcome: this.sim.done };
    this.run.stages.push(rec);
    this.run.totalScore += this.sim.score;
    this.run.perfects += this.sim.perfects;
    const next = nextPlayable(this.stageDef.id);
    if (this.sim.done === 'clear' && next) {
      this.run.nextId = next.id;
      this.emit('portal', { from: this.stageDef.id, to: next.id });
      this.go('portal');
    } else {
      this.results = {
        outcome: this.sim.done,
        stageId: this.stageDef.id,
        totalScore: this.run.totalScore,
        perfects: this.run.perfects,
        stages: this.run.stages.slice(),
      };
      this.emit('results', { outcome: this.results.outcome, totalScore: this.results.totalScore });
      this.go('results');
    }
  }

  go(state) {
    this.state = state;
    this.stateTick = 0;
    this.emit('state', { state });
  }

  // Compact deterministic fingerprint used by replay tests.
  snapshot() {
    const s = this.sim;
    return {
      tick: this.tickN,
      state: this.state,
      stage: this.stageDef ? this.stageDef.id : null,
      score: s ? s.score : 0,
      total: this.run ? this.run.totalScore + (this.state === 'play' && s ? s.score : 0) : 0,
      lives: s ? s.lives : 0,
      assist: this.assist,
      orb: s ? [round(s.orb.x), round(s.orb.y), round(s.orb.z)] : null,
      results: this.results,
    };
  }
}

function round(v) {
  return Math.round(v * 1e6) / 1e6;
}

const EMPTY = Object.freeze([]);

// Re-run a recorded log headlessly. Returns the director after `ticks` ticks.
export function replay(log, { seed = 13, startStage, ticks, assist = false } = {}) {
  const d = new Director({ seed, startStage, assist });
  d.recording = false;
  const end = ticks ?? (log.length ? log[log.length - 1].t : 0);
  let i = 0;
  for (let t = 1; t <= end; t++) {
    let edges = EMPTY;
    if (i < log.length && log[i].t === t) {
      edges = log[i].e;
      for (const c of log[i].c) d.command(c);
      i++;
    }
    d.tick(edges);
    d.drainEvents();
  }
  return d;
}
