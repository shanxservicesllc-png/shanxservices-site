// S1 Awakening: hold to light nodes 1..13, release to launch the orb through
// the next gold gate. Each gate asks for a node count; within +/-1 passes,
// exact is PERFECT. Holding at 13 too long overloads (counts as a miss).
// Pure deterministic simulation: integer ticks, only + - * / and floor.

export const S1 = {
  id: 's1_awakening',
  gateCount: 5,
  padSpacing: 6,
  nodeHeight: 0.55,     // apex height per lit node
  ticksPerNode: 6,      // 13 nodes in 72 ticks (1.2 s)
  overloadTicks: 42,    // ticks allowed at 13 before overload
  flightTicks: 60,
  bounceTicks: 40,
  introTicks: 20,
  lives: 3,
  baseY: 0.6,
};

export function nodesForCharge(chargeTicks) {
  return Math.min(13, 1 + Math.floor(chargeTicks / S1.ticksPerNode));
}

export function createS1(rng, { difficulty = 0 } = {}) {
  const bands = [[4, 6], [6, 9], [8, 11], [9, 12], [5, 12]];
  const gates = [];
  for (let i = 0; i < S1.gateCount; i++) {
    const [lo, hi] = bands[i];
    const need = Math.min(12, lo + rng.int(hi - lo + 1) + (difficulty > 0.5 ? 1 : 0));
    gates.push({ need, z: i * S1.padSpacing + S1.padSpacing / 2, passed: false });
  }
  return {
    id: S1.id,
    tick: 0,
    phase: 'intro',
    phaseTick: 0,
    gates,
    gateIndex: 0,
    padZ: 0,
    orb: { x: 0, y: S1.baseY, z: 0 },
    teleported: true,
    charging: false,
    chargeTicks: 0,
    overloadT: 0,
    nodes: 0,
    launchNodes: 0,
    lives: S1.lives,
    score: 0,
    combo: 0,
    perfects: 0,
    lastJudge: null,
    done: null,
    bounceFrom: { y: 0, z: 0 },
  };
}

function judge(nodes, need) {
  const d = nodes - need;
  if (d === 0) return 'PERFECT';
  if (d === 1 || d === -1) return 'GOOD';
  return d < 0 ? 'LOW' : 'HIGH';
}

export function stepS1(s, events, emit) {
  s.tick++;
  s.phaseTick++;
  s.teleported = false;

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (s.phase !== 'ready') continue;
    if (ev.type === 'PRESS_DOWN') {
      s.charging = true;
      s.chargeTicks = 0;
      s.overloadT = 0;
      s.nodes = 1;
      emit('charge:start', {});
      emit('node', { n: 1 });
    } else if ((ev.type === 'RELEASE' || ev.type === 'TAP') && s.charging) {
      launch(s, emit);
    } else if (ev.type === 'CANCEL' && s.charging) {
      s.charging = false;
      s.nodes = 0;
      emit('charge:cancel', {});
    }
  }

  switch (s.phase) {
    case 'intro':
      if (s.phaseTick >= S1.introTicks) setPhase(s, 'ready');
      break;
    case 'ready':
      if (s.charging) {
        s.chargeTicks++;
        const n = nodesForCharge(s.chargeTicks);
        if (n !== s.nodes) { s.nodes = n; emit('node', { n }); }
        if (n === 13) {
          s.overloadT++;
          if (s.overloadT >= S1.overloadTicks) {
            s.charging = false;
            s.nodes = 0;
            emit('overload', {});
            miss(s, emit, 'OVERLOAD');
            if (!s.done) { s.bounceFrom = { y: s.orb.y, z: s.orb.z }; }
          }
        }
      }
      break;
    case 'flight': {
      const t = s.phaseTick / S1.flightTicks;
      const apex = s.launchNodes * S1.nodeHeight;
      const gate = s.gates[s.gateIndex];
      const j = judge(s.launchNodes, gate.need);
      const pass = j === 'PERFECT' || j === 'GOOD';
      if (!pass && t >= 0.5) {
        // collide with the gate plane, bounce back to the pad
        s.orb.z = s.padZ + S1.padSpacing * 0.5;
        s.orb.y = S1.baseY + 4 * apex * 0.25;
        s.bounceFrom = { y: s.orb.y, z: s.orb.z };
        miss(s, emit, j);
        break;
      }
      s.orb.z = s.padZ + S1.padSpacing * t;
      s.orb.y = S1.baseY + 4 * apex * t * (1 - t);
      if (pass && !gate.passed && t >= 0.5) {
        gate.passed = true;
        s.combo++;
        const base = j === 'PERFECT' ? 250 : 100;
        const gained = Math.floor(base * (1 + 0.25 * (s.combo - 1)));
        s.score += gained;
        if (j === 'PERFECT') s.perfects++;
        s.lastJudge = j;
        emit('gate:pass', { judge: j, gate: s.gateIndex, score: gained, combo: s.combo });
      }
      if (s.phaseTick >= S1.flightTicks) {
        s.padZ += S1.padSpacing;
        s.orb.z = s.padZ;
        s.orb.y = S1.baseY;
        s.gateIndex++;
        emit('land', { pad: s.gateIndex });
        if (s.gateIndex >= s.gates.length) {
          s.score += s.lives * 250;
          s.done = 'clear';
          setPhase(s, 'done');
          emit('stage:clear', { score: s.score });
        } else setPhase(s, 'ready');
      }
      break;
    }
    case 'bounce': {
      const t = s.phaseTick / S1.bounceTicks;
      const f = s.bounceFrom;
      s.orb.z = f.z + (s.padZ - f.z) * t;
      s.orb.y = f.y + (S1.baseY - f.y) * t + 1.2 * t * (1 - t);
      if (s.phaseTick >= S1.bounceTicks) {
        s.orb.z = s.padZ;
        s.orb.y = S1.baseY;
        setPhase(s, 'ready');
      }
      break;
    }
    default:
      break;
  }
}

function launch(s, emit) {
  s.charging = false;
  s.launchNodes = s.nodes;
  s.nodes = 0;
  setPhase(s, 'flight');
  emit('launch', { nodes: s.launchNodes, need: s.gates[s.gateIndex].need });
}

function miss(s, emit, why) {
  s.lives--;
  s.combo = 0;
  s.lastJudge = why;
  emit('gate:miss', { judge: why, lives: s.lives });
  if (s.lives <= 0) {
    s.done = 'fail';
    setPhase(s, 'done');
    emit('stage:fail', { reason: why });
  } else setPhase(s, 'bounce');
}

function setPhase(s, p) {
  s.phase = p;
  s.phaseTick = 0;
}

export function s1Progress(s) {
  return s.gateIndex / s.gates.length;
}
