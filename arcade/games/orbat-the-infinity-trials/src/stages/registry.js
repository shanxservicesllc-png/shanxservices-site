// Seven-dimension registry. Stages with `sim` are playable; the rest are sealed
// gates that keep their slot in menus and data until built.
// Run order follows PLAYABLE: S1 -> S2 -> S3 -> S4 -> S5 -> S6 -> S7.
import { createS1, stepS1, s1Progress } from './s1_awakening/sim.js';
import { createS2, stepS2, s2Progress } from './s2_streets/sim.js';
import { createS3, stepS3, s3Progress } from './s3_loop/sim.js';
import { createS5, stepS5, s5Progress } from './s5_kyroween/sim.js';
import { createS4, stepS4, s4Progress } from './s4_vision/sim.js';
import { createS6, stepS6, s6Progress } from './s6_horizon/sim.js';
import { createS7, stepS7, s7Progress } from './s7_ascension/sim.js';

export const STAGES = [
  {
    id: 's1_awakening', n: 1, name: 'Awakening',
    verb: 'Hold to light the nodes. Release to launch.',
    sim: { create: createS1, step: stepS1, progress: s1Progress },
    view: () => import('./s1_awakening/view.js'),
  },
  {
    id: 's2_streets', n: 2, name: 'Neon Circuit', // stable id kept; display name approved in canonical rev15-16
    verb: 'Press to swap lanes. Swap on the beat.',
    sim: { create: createS2, step: stepS2, progress: s2Progress },
    view: () => import('./s2_streets/view.js'),
  },
  {
    id: 's3_loop', n: 3, name: 'Infinity Loop',
    verb: 'Each press turns the key a quarter clockwise. Point it at the notch.',
    sim: { create: createS3, step: stepS3, progress: s3Progress },
    view: () => import('./s3_loop/view.js'),
  },
  {
    id: 's4_vision', n: 4, name: 'Infinity Vision',
    verb: 'Press to flip gravity. Meet your mirror at the gold gates for Perfect Sync.',
    sim: { create: createS4, step: stepS4, progress: s4Progress },
    view: () => import('./s4_vision/view.js'),
  },
  {
    id: 's5_kyroween', n: 5, name: 'Kyroween',
    verb: 'Hold to grow the lantern and light phantom steps. Dim it when ghosts strike.',
    sim: { create: createS5, step: stepS5, progress: s5Progress },
    view: () => import('./s5_kyroween/view.js'),
  },
  {
    id: 's6_horizon', n: 6, name: 'Event Horizon',
    verb: 'Hold to fall inward. Release to swing out. Meet each portal before it collapses.',
    sim: { create: createS6, step: stepS6, progress: s6Progress },
    view: () => import('./s6_horizon/view.js'),
  },
  {
    id: 's7_ascension', n: 7, name: 'Infinity Ascension',
    verb: 'Thirteen trials from every dimension. Three lives.',
    sim: { create: createS7, step: stepS7, progress: s7Progress },
    view: null, // renders the active segment's own dimension view
  },
];

export const PLAYABLE = STAGES.filter((s) => s.sim);

export function stageById(id) {
  return STAGES.find((s) => s.id === id) || null;
}

export function nextPlayable(id) {
  const i = PLAYABLE.findIndex((s) => s.id === id);
  return i >= 0 && i + 1 < PLAYABLE.length ? PLAYABLE[i + 1] : null;
}
