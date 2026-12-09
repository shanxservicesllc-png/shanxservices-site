// ORBAT bootstrap: renderer, fixed-step loop, view switching, HUD, audio, pause,
// quality tiers, context-loss recovery and the window.__ORBAT test hooks.
import * as THREE from 'three';
import { InputEdgeQueue, TICK_HZ } from './core/input.js';
import { mulberry32 } from './core/rng.js';
import { load, save, storageMode } from './core/storage.js';
import { TIERS, initialTier, pixelRatio, Governor } from './core/quality.js';
import { Director, replay } from './game/director.js';
import { STAGES, PLAYABLE, stageById } from './stages/registry.js';
import { Orb } from './orb/orb.js';
import { Sparks } from './fx/sparks.js';
import { Bloom } from './fx/bloom.js';
import { Synth } from './audio/synth.js';
import { createTitleView } from './ui/titleView.js';
import { CREDITS_HTML } from './ui/credits.js';

const STEP = 1 / TICK_HZ;
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const EMPTY = Object.freeze([]);

const prefersReduced = globalThis.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)').matches : false;
const settings = Object.assign(
  { sound: true, reduceMotion: prefersReduced, reduceFlashes: false, assist: false, quality: 'auto' },
  load('settings', {}),
);
const qParam = params.get('q');
let tierName = initialTier(qParam || (settings.quality !== 'auto' ? settings.quality : null));

const app = {
  time: 0,
  settings,
  scene: null,
  camera: null,
  renderer: null,
  orb: null,
  sparks: null,
  tier: TIERS[tierName],
  vfxRng: mulberry32(0xc0ffee), // cosmetic stream, never read by simulation
  errors: [],
};

const stageEl = $('stage');
const canvas = $('gl');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: tierName !== 'low', powerPreference: 'high-performance', alpha: false, stencil: false });
  if (!renderer.capabilities.isWebGL2) throw new Error('WebGL2 unavailable');
} catch (err) {
  $('fatal').classList.remove('hidden');
  throw err;
}
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.info.autoReset = false; // count all passes per frame
app.renderer = renderer;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 9 / 16, 0.05, 220);
app.scene = scene;
app.camera = camera;

// Procedural environment for metal reflections (no HDR file).
let envRT = null;
function buildEnvironment() {
  if (envRT) envRT.dispose();
  const envScene = new THREE.Scene();
  const geo = new THREE.SphereGeometry(10, 32, 16);
  const col = [];
  const pos = geo.attributes.position;
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 10;
    if (y > 0.2) c.setRGB(0.55 + y * 0.6, 0.42 + y * 0.4, 0.2);
    else if (y > -0.15) c.setRGB(0.04, 0.35, 0.22);
    else c.setRGB(0.01, 0.03, 0.025);
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const sky = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
  envScene.add(sky);
  const panelGeo = new THREE.PlaneGeometry(3, 1.2);
  const panels = [
    [new THREE.Color(6, 5, 3.2), -5, 5, 4], [new THREE.Color(1, 5, 3), 6, 1, -3], [new THREE.Color(4, 3.4, 2), 2, 7, -5],
  ].map(([color, x, y, z]) => {
    const m = new THREE.Mesh(panelGeo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    envScene.add(m);
    return m;
  });
  const pmrem = new THREE.PMREMGenerator(renderer);
  envRT = pmrem.fromScene(envScene, 0.03);
  pmrem.dispose();
  geo.dispose();
  sky.material.dispose();
  panelGeo.dispose();
  panels.forEach((p) => p.material.dispose());
  scene.environment = envRT.texture;
}

let bloom = null;
function buildBloom() {
  if (bloom) { bloom.dispose(); bloom = null; }
  if (app.tier.bloom > 0) bloom = new Bloom(renderer, { scale: app.tier.bloom, msaa: app.tier.msaa });
  if (bloom) bloom.strength = app.tier.name === 'high' ? 0.9 : 0.75;
}

function buildOrb() {
  if (app.orb) app.orb.dispose();
  if (app.sparks) app.sparks.dispose();
  app.orb = new Orb({ tier: app.tier, vfxRng: app.vfxRng, variant: params.get('orb') === 'classic' ? 'classic' : 'halo' });
  app.orb.reducedFlashes = settings.reduceFlashes;
  scene.add(app.orb.group);
  app.sparks = new Sparks(app.tier.sparks, app.vfxRng);
  scene.add(app.sparks.points);
}

function resize() {
  const w = Math.max(1, stageEl.clientWidth), h = Math.max(1, stageEl.clientHeight);
  const pr = pixelRatio(app.tier.name);
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (bloom) bloom.setSize(Math.floor(w * pr), Math.floor(h * pr));
  if (app.sparks) app.sparks.setPixelScale(h * pr / 1280 * 10);
}

function setTier(name, reason) {
  if (!TIERS[name]) return;
  tierName = name;
  app.tier = TIERS[name];
  buildBloom();
  buildOrb();
  forceViewRebuild = true;
  resize();
  console.info(`[ORBAT] quality tier -> ${name} (${reason})`);
}

buildEnvironment();
buildBloom();
buildOrb();
resize();
if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resize).observe(stageEl);
else addEventListener('resize', resize);

const governor = new Governor(tierName, (t) => setTier(t, 'governor'), { locked: !!qParam || settings.quality !== 'auto' });

// ---------------------------------------------------------------- game state
const seed = (parseInt(params.get('seed'), 10) >>> 0) || 13;
const requestedStage = params.get('stage');
const initialStartStage = requestedStage && stageById(requestedStage)?.sim ? requestedStage : PLAYABLE[0].id;
const director = new Director({ seed, startStage: initialStartStage });
if (settings.assist) director.command('assist:1'); // logged on tick 1, so replays match
const input = new InputEdgeQueue(stageEl);
const synth = new Synth();
synth.setMuted(!settings.sound);

// Preload stage view modules so the S1 -> S2 portal never waits on a fetch.
const viewModules = {};
await Promise.all(PLAYABLE.filter((s) => s.view).map(async (s) => { viewModules[s.id] = await s.view(); }));

const ORB_SCALE = { s1_awakening: 0.45, s2_streets: 0.5, s3_loop: 0.4, s4_vision: 0.45, s5_kyroween: 0.45, s6_horizon: 0.5 };

// S7 Ascension renders whichever dimension its active segment is running.
function visualSim() {
  const s = director.sim;
  return s && s.child ? s.child : s;
}
let current = { key: null, view: null, sim: null };
let forceViewRebuild = false;
const prevOrb = new THREE.Vector3(), curOrb = new THREE.Vector3(), lerpOrb = new THREE.Vector3();

function desiredViewKey() {
  const st = director.state;
  if (st === 'title' || st === 'results') return 'title';
  const vs = visualSim();
  return vs ? vs.id : 'title';
}

function syncView() {
  const key = desiredViewKey();
  const sim = key === 'title' ? null : visualSim();
  if (!forceViewRebuild && key === current.key && sim === current.sim) return;
  forceViewRebuild = false;
  if (current.view) current.view.dispose();
  current = { key, sim, view: null };
  if (key === 'title') {
    current.view = createTitleView(app);
    app.orb.group.scale.setScalar(1);
    app.orb.group.position.copy(current.view.orbPos);
  } else {
    current.view = viewModules[key].createView(app, sim);
    app.orb.group.scale.setScalar(ORB_SCALE[key] || 0.5);
    readSimOrb(curOrb);
    prevOrb.copy(curOrb);
  }
}

function readSimOrb(v) {
  const s = director.sim;
  if (s) v.set(s.orb.x, s.orb.y, -s.orb.z);
}

// ---------------------------------------------------------------- UI wiring
const screens = { title: $('title'), intro: $('intro'), results: $('results') };
const hud = $('hud');
const pauseBtn = $('pauseBtn');
for (const b of stageEl.querySelectorAll('button')) b.addEventListener('pointerdown', (e) => e.stopPropagation());

function refreshSettingsUI() {
  for (const chip of document.querySelectorAll('[data-set]')) {
    const k = chip.dataset.set;
    if (k === 'quality') chip.textContent = `Quality: ${settings.quality === 'auto' ? `auto (${tierName})` : settings.quality}`;
    else chip.setAttribute('aria-pressed', String(!!settings[k]));
  }
  document.documentElement.classList.toggle('reduce-motion', !!settings.reduceMotion);
  document.documentElement.classList.toggle('reduce-flashes', !!settings.reduceFlashes);
}
for (const chip of document.querySelectorAll('[data-set]')) {
  chip.addEventListener('click', () => {
    const k = chip.dataset.set;
    if (k === 'quality') {
      const order = ['auto', 'high', 'med', 'low'];
      settings.quality = order[(order.indexOf(settings.quality) + 1) % order.length];
      governor.locked = settings.quality !== 'auto';
      setTier(settings.quality === 'auto' ? initialTier(null) : settings.quality, 'setting');
    } else {
      settings[k] = !settings[k];
      if (k === 'sound') { synth.unlock(); synth.setMuted(!settings.sound); }
      if (k === 'reduceFlashes') app.orb.reducedFlashes = settings.reduceFlashes;
      if (k === 'assist') director.command(settings.assist ? 'assist:1' : 'assist:0');
    }
    save('settings', settings);
    refreshSettingsUI();
  });
}
refreshSettingsUI();

const unlocked = new Set(load('unlocked', ['s1_awakening']));
function renderDims() {
  const box = $('dims');
  box.innerHTML = '';
  for (const s of STAGES) {
    const b = document.createElement('button');
    const open = !!s.sim && unlocked.has(s.id);
    b.className = 'dim ' + (open ? 'open' : 'sealed');
    b.textContent = String(s.n);
    b.setAttribute('aria-label', `Dimension ${s.n}: ${s.name}${open ? '' : s.sim ? ' (locked)' : ' (sealed)'}`);
    b.title = s.name;
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', () => { if (open) { synth.unlock(); director.command('start:' + s.id); } });
    box.appendChild(b);
  }
}
renderDims();

$('creditsBody').innerHTML = CREDITS_HTML;
$('creditsBtn').addEventListener('click', () => $('credits').classList.remove('hidden'));
$('creditsClose').addEventListener('click', () => $('credits').classList.add('hidden'));
// A touch held during the final trial may be released over a newly visible
// results button. Only a fresh press on that button (or keyboard activation)
// may navigate away; releasing an earlier gameplay touch must retain results.
function bindResultAction(button, command) {
  let armed = false;
  button.addEventListener('pointerdown', () => { armed = director.state === 'results'; });
  button.addEventListener('pointercancel', () => { armed = false; });
  button.addEventListener('blur', () => { armed = false; });
  button.addEventListener('click', (event) => {
    const valid = director.state === 'results' && (armed || event.detail === 0);
    armed = false;
    if (!valid) return;
    synth.unlock();
    director.command(command);
  });
}
bindResultAction($('retryBtn'), 'retry');
bindResultAction($('titleBtn'), 'title');

let paused = false;
let contextLost = false;
function pause(reason) {
  if (paused) return;
  if (!['intro', 'play', 'portal'].includes(director.state) && !contextLost) return;
  paused = true;
  synth.humStop();
  synth.suspend();
  $('pauseTitle').textContent = contextLost ? 'Restoring graphics…' : 'Paused';
  $('resumeBtn').disabled = contextLost;
  $('pause').classList.remove('hidden');
  console.info(`[ORBAT] paused (${reason})`);
}
function resume() {
  if (!paused || contextLost) return;
  paused = false;
  acc = 0;
  last = performance.now();
  $('pause').classList.add('hidden');
  synth.unlock();
  synth.resume();
}
input.onPause = (reason) => pause(reason);
addEventListener('pagehide', () => input.cancelAll('pagehide'));
pauseBtn.addEventListener('click', () => pause('button'));
$('resumeBtn').addEventListener('click', resume);
$('quitBtn').addEventListener('click', () => { paused = false; $('pause').classList.add('hidden'); synth.resume(); director.command('title'); });

// Unlock audio from a real user gesture on the play surface.
stageEl.addEventListener('pointerdown', () => synth.unlock(), { capture: true });
addEventListener('keydown', () => synth.unlock());

canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  contextLost = true;
  input.cancelAll('contextlost');
  paused = false;
  pause('contextlost');
  if (!paused) { paused = true; $('pause').classList.remove('hidden'); }
  console.warn('[ORBAT] WebGL context lost');
});
canvas.addEventListener('webglcontextrestored', () => {
  contextLost = false;
  buildEnvironment();
  buildBloom();
  buildOrb();
  forceViewRebuild = true;
  resize();
  $('pauseTitle').textContent = 'Graphics restored';
  $('resumeBtn').disabled = false;
  if (!['intro', 'play', 'portal'].includes(director.state)) { paused = false; $('pause').classList.add('hidden'); }
  console.info('[ORBAT] WebGL context restored');
});

// ---------------------------------------------------------------- HUD
const pipsEl = $('pips');
const pipEls = [];
for (let i = 0; i < 13; i++) { const p = document.createElement('i'); pipsEl.appendChild(p); pipEls.push(p); }
const scoreEl = $('score'), comboEl = $('combo'), livesEl = $('lives'), progEl = $('progress').firstElementChild;
const judgeEl = $('judge'), toastEl = $('toast'), hintEl = $('hint');
let hudCache = {};
function setText(el, key, v) { if (hudCache[key] !== v) { hudCache[key] = v; el.textContent = v; } }

function showJudge(text, cls) {
  judgeEl.className = 'judge';
  void judgeEl.offsetWidth; // restart animation
  judgeEl.textContent = text;
  judgeEl.className = `judge go ${cls}`;
}
let toastTimer = 0;
function toast(t) { toastEl.textContent = t; toastEl.classList.add('show'); toastTimer = 1.6; }

function updateHud(dt) {
  const s = director.sim;
  if (!s) return;
  const total = (director.run ? director.run.totalScore : 0) + s.score;
  setText(scoreEl, 'score', String(total));
  setText(comboEl, 'combo', s.combo > 1 ? `x${s.combo}` : '');
  const lv = '\u25CF'.repeat(Math.max(0, s.lives)) + '\u25CB'.repeat(Math.max(0, 3 - s.lives));
  setText(livesEl, 'lives', lv);
  progEl.style.width = `${Math.round(director.stageDef.sim.progress(s) * 100)}%`;
  const ss = s; // stage-level totals (S7 during Ascension)
  {
    const s = visualSim(); // pips and hints follow the active dimension
    updateHudDetail(s, ss);
  }
  if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) toastEl.classList.remove('show'); }
}

function updateHudDetail(s, ss) {
  let lit = 0, need = 0;
  if (s.id === 's1_awakening') { lit = s.charging ? s.nodes : 0; need = s.phase === 'ready' && s.gates[s.gateIndex] ? s.gates[s.gateIndex].need : 0; }
  else if (s.id === 's5_kyroween') {
    lit = Math.round((s.lantern / 1000) * 13);
    const b = s.plats[s.k + 1];
    need = b && b.req > 0 ? Math.ceil((b.req / 1000) * 13) : 0; // pip for the brightness the next step needs
  } else if (s.id === 's6_horizon') {
    lit = Math.round(13 * Math.max(0, Math.min(1, 1 - (s.r - 0.9) / 3.1)));     // deeper = more energy
    need = Math.round(13 * Math.max(0, Math.min(1, 1 - (s.portal.r - 0.9) / 3.1)));
  } else lit = Math.min(13, s.combo);
  const pk = lit * 100 + need;
  if (hudCache.pips !== pk) {
    hudCache.pips = pk;
    pipEls.forEach((p, i) => { p.className = (i < lit ? 'on' : '') + (need && Math.abs(i + 1 - need) <= 1 ? ' target' : ''); });
  }
  // contextual one-line hints during the first moments of each stage
  let hint = '';
  if (director.state === 'play') {
    if (s.id === 's1_awakening' && s.phase === 'ready' && s.gateIndex < 2) hint = s.charging ? `Release when node ${need} lights` : `Hold to light the nodes. This gate needs ${need}.`;
    if (s.id === 's2_streets' && s.tick < 300) hint = 'Press to swap lanes. Avoid the coral barriers.';
    if (s.id === 's3_loop' && s.tick < 360) hint = 'Each press turns the gold key a quarter clockwise. Point it at the notch.';
    if (s.id === 's5_kyroween' && s.k < 6) {
      const b = s.plats[s.k + 1];
      hint = b && b.ghost ? 'A ghost waits. Let go to dim the lantern.' : b && b.req > 0 ? 'Phantom step. Hold to light it before you land.' : 'Hold to grow the lantern. Release to dim it.';
    }
    if (s.id === 's4_vision' && s.tick < 360) hint = 'Press to flip gravity. Cross the centre at a gold gate for Perfect Sync.';
    if (s.id === 's6_horizon' && s.portalsDone < 2) hint = s.r > s.portal.r + 0.2 ? 'Hold to fall inward to the portal.' : s.r < s.portal.r - 0.2 ? 'Let go to swing outward to the portal.' : 'Stay in the portal band.';
    if (ss.id === 's7_ascension' && ss.segTick < 90) hint = `Ascension ${ss.seg + 1} of 13: ${stageById(s.id).name}`;
  }
  setText(hintEl, 'hint', hint);
}

function showState(st) {
  screens.title.classList.toggle('hidden', st !== 'title');
  screens.intro.classList.toggle('hidden', st !== 'intro');
  screens.results.classList.toggle('hidden', st !== 'results');
  const inRun = st === 'intro' || st === 'play' || st === 'portal';
  hud.classList.toggle('hidden', !inRun);
  pauseBtn.classList.toggle('hidden', !inRun);
  if (st === 'title') renderDims();
  if (st === 'intro' && director.stageDef) {
    $('introNum').textContent = `DIMENSION ${director.stageDef.n}`;
    $('introName').textContent = director.stageDef.name;
    $('introVerb').textContent = director.stageDef.verb;
    hudCache = {};
  }
}

function fillResults(r) {
  const best = load('best', 0);
  const isBest = r.totalScore > best;
  if (isBest) save('best', r.totalScore);
  $('resTitle').textContent = r.outcome === 'clear' ? 'Trials cleared' : 'Orb recalled';
  $('resTitle').className = 'res-title' + (r.outcome === 'clear' ? '' : ' fail');
  $('resScore').textContent = String(r.totalScore);
  $('resBest').textContent = isBest ? 'New best' : `Best ${Math.max(best, r.totalScore)}`;
  $('resRows').innerHTML = r.stages.map((s) => {
    const d = stageById(s.stageId);
    return `<div class="res-row"><span>${d.n}. ${d.name} ${s.outcome === 'clear' ? '\u2713' : '\u2717'}</span><span>${s.score}</span></div>`;
  }).join('') + `<div class="res-row"><span>Perfects</span><span>${r.perfects}</span></div>`;
  $('retryBtn').textContent = r.outcome === 'fail' ? `Retry ${stageById(r.stageId).name}` : 'Play again';
  $('sealed').textContent = r.outcome === 'clear' ? 'All seven dimensions cleared. The Infinity Band is complete.' : 'Seven dimensions. One button.';
}

// ---------------------------------------------------------------- events
// Diagnostic log of misses/hits for QA harnesses (read via window.__ORBAT.events).
const DIAG = new Set(['ring:miss', 'gate:miss', 'hit', 'fall', 'ghost:hit', 'sync:miss', 'void', 'swallowed', 'escaped', 'portal:collapse', 'stage:fail']);
const diagEvents = [];
function onGameEvent(ev) {
  if (DIAG.has(ev.type)) { diagEvents.push({ ...ev, stage: director.stageDef ? director.stageDef.id : null }); if (diagEvents.length > 500) diagEvents.shift(); }
  if (current.view && current.view.onEvent) current.view.onEvent(ev);
  const orb = app.orb;
  switch (ev.type) {
    case 'state':
      showState(ev.state);
      if (ev.state === 'play' && director.stageDef) toast(director.stageDef.name.toUpperCase());
      if (ev.state !== 'play') synth.humStop();
      break;
    case 'stage:begin':
      if (director.tickN > 1) synth.start();
      break;
    case 'node': synth.node(ev.n); synth.humSet(ev.n); orb.flashNode(ev.n); break;
    case 'charge:start': synth.humStart(); break;
    case 'charge:cancel': synth.humStop(); break;
    case 'launch': synth.humStop(); synth.launch(ev.nodes / 13); orb.pulse(0.8); break;
    case 'overload': synth.humStop(); synth.overload(); orb.damage(); showJudge('OVERLOAD', 'bad'); break;
    case 'gate:pass':
      synth.pass(ev.judge === 'PERFECT'); orb.pulse(1);
      showJudge(ev.judge, ev.judge === 'PERFECT' ? 'perfect' : 'good');
      if (bloom && !settings.reduceFlashes) bloom.boost = 0.4;
      break;
    case 'gate:miss':
      if (ev.judge !== 'OVERLOAD') { synth.miss(); orb.damage(); showJudge(ev.judge === 'LOW' ? 'TOO LOW' : 'TOO HIGH', 'bad'); }
      break;
    case 'beat':
      synth.kick();
      if (ev.n % 2 === 1) synth.hat();
      if (ev.n % 2 === 0) synth.bass(ev.n);
      break;
    case 'swap':
      synth.swap(ev.judge);
      if (ev.judge) showJudge(ev.judge, ev.judge === 'PERFECT' ? 'perfect' : 'good');
      orb.pulse(ev.judge === 'PERFECT' ? 0.7 : 0.3);
      break;
    case 'hit': synth.hit(); orb.damage(); showJudge('HIT', 'bad'); break;
    // S3 Infinity Loop
    case 'turn': synth.swap(ev.judge); orb.pulse(ev.judge === 'PERFECT' ? 0.6 : 0.25); break;
    case 'ring:pass':
      synth.pass(ev.judge === 'PERFECT');
      if (ev.judge === 'PERFECT' || ev.judge === 'GOOD') showJudge(ev.judge, ev.judge === 'PERFECT' ? 'perfect' : 'good');
      orb.pulse(0.8);
      if (bloom && !settings.reduceFlashes && ev.judge === 'PERFECT') bloom.boost = 0.3;
      break;
    case 'ring:miss': synth.miss(); orb.damage(); showJudge('MISS', 'bad'); break;
    // S5 Kyroween
    case 'lantern:on': synth.humStart(); break;
    case 'lantern:off': synth.humStop(); break;
    case 'land': synth.hat(); if (ev.req > 0) synth.node(Math.min(13, Math.ceil(ev.req / 80))); break;
    case 'fall': synth.humStop(); synth.miss(); orb.damage(); showJudge('FELL', 'bad'); break;
    case 'ghost:hit': synth.hit(); orb.damage(); showJudge('CAUGHT', 'bad'); break;
    case 'ghost:evade': synth.ring(); showJudge('EVADED', 'perfect'); break;
    // S4 Infinity Vision
    case 'flip': synth.swap(null); orb.pulse(0.3); break;
    case 'sync':
      synth.pass(ev.judge === 'PERFECT SYNC');
      showJudge(ev.judge, ev.judge === 'PERFECT SYNC' ? 'perfect' : 'good');
      orb.pulse(1);
      if (bloom && !settings.reduceFlashes && ev.judge === 'PERFECT SYNC') bloom.boost = 0.35;
      break;
    case 'void': synth.miss(); orb.damage(); showJudge('VOID', 'bad'); break;
    // S6 Event Horizon
    case 'mass:on': synth.humStart(); break;
    case 'mass:off': synth.humStop(); break;
    case 'portal':
      synth.pass(ev.judge === 'PERFECT');
      showJudge(ev.judge, ev.judge === 'PERFECT' ? 'perfect' : 'good');
      orb.pulse(0.9);
      break;
    case 'portal:collapse': synth.miss(); orb.damage(); showJudge('COLLAPSED', 'bad'); break;
    case 'swallowed': synth.hit(); synth.humStop(); orb.damage(); showJudge('SWALLOWED', 'bad'); break;
    case 'escaped': synth.miss(); orb.damage(); showJudge('LOST ORBIT', 'bad'); break;
    // S7 Infinity Ascension
    case 'segment': synth.humStop(); synth.start(); toast(`ASCENSION ${ev.n}/${ev.of} \u00B7 ${stageById(ev.stageId).name.toUpperCase()}`); orb.pulse(1); break;
    case 'ring': synth.ring(); orb.pulse(0.5); break;
    case 'stage:clear':
      if (ev.score >= 0 && director.stageDef) { unlocked.add(director.stageDef.id); const nx = PLAYABLE[PLAYABLE.findIndex((s) => s.id === director.stageDef.id) + 1]; if (nx) unlocked.add(nx.id); save('unlocked', [...unlocked]); }
      break;
    case 'portal':
      synth.portal();
      orb.pulse(1);
      { const p = $('portal'); p.classList.remove('hidden'); p.style.animation = 'none'; void p.offsetWidth; p.style.animation = ''; setTimeout(() => p.classList.add('hidden'), 1650); }
      break;
    case 'results': fillResults(director.results); break;
  }
}

// ---------------------------------------------------------------- loop
let acc = 0;
let last = performance.now();
let frames = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (!(dt > 0)) dt = 0;
  dt = Math.min(dt, 0.1);
  if (contextLost) return;
  governor.sample(dt * 1000);

  if (!paused) {
    acc += dt;
    let steps = 0;
    while (acc >= STEP && steps < 5) {
      const edges = steps === 0 ? input.drain() : EMPTY;
      prevOrb.copy(curOrb);
      const simBefore = director.sim;
      director.tick(edges);
      readSimOrb(curOrb);
      if (director.sim && (director.sim !== simBefore || director.sim.teleported)) prevOrb.copy(curOrb);
      acc -= STEP;
      steps++;
    }
    if (steps === 5) acc = 0; // drop backlog rather than spiral
  }
  for (const ev of director.drainEvents()) onGameEvent(ev);
  syncView();

  const alpha = paused ? 1 : Math.min(1, acc / STEP);
  app.time += paused ? 0 : dt;
  const orb = app.orb;
  const v = current.view;
  const s = current.sim; // the sim this view was built for (S7: the active segment)
  if (current.key === 'title') {
    const lit = Math.floor((app.time * 5) % 17);
    orb.setCharge(Math.min(13, lit));
    orb.setNeed(0);
    orb.group.position.copy(v.orbPos);
    v.update(dt);
    v.camera(camera, dt);
  } else if (v && s) {
    lerpOrb.lerpVectors(prevOrb, curOrb, alpha);
    orb.group.position.copy(lerpOrb);
    if (s.id === 's1_awakening') {
      orb.setCharge(s.charging ? s.nodes : s.phase === 'flight' ? s.launchNodes * Math.max(0, 1 - s.phaseTick / 40) : 0);
      orb.setNeed(s.phase === 'ready' && s.gates[s.gateIndex] ? s.gates[s.gateIndex].need : 0);
      orb.spin = s.phase === 'flight' ? 3 : 0.35;
    } else if (s.id === 's5_kyroween') {
      const lit = Math.round((s.lantern / 1000) * 13);
      orb.setCharge(lit);
      orb.setNeed(0);
      if (s.holding) synth.humSet(lit);
    } else if (s.id === 's6_horizon') {
      const lit = Math.round(13 * Math.max(0, Math.min(1, 1 - (s.r - 0.9) / 3.1)));
      orb.setCharge(lit);
      orb.setNeed(0);
      if (s.holding) synth.humSet(lit);
    } else {
      orb.setCharge(Math.min(13, 3 + s.combo));
      orb.setNeed(0);
    }
    v.update(s, lerpOrb, dt);
    v.camera(camera, s, lerpOrb, dt);
    updateHud(dt);
  }
  if (director.state === 'portal') {
    const k = Math.min(1, director.stateTick / 60);
    camera.fov = 55 - 25 * k * (settings.reduceMotion ? 0.3 : 1);
  } else camera.fov = 55;
  camera.updateProjectionMatrix();
  orb.update(paused ? 0 : dt, camera);
  app.sparks.update(paused ? 0 : dt);

  renderer.info.reset();
  if (bloom) {
    bloom.boost = Math.max(0, bloom.boost - dt * 3);
    bloom.render(scene, camera);
  } else renderer.render(scene, camera);
  frames++;
}

showState(director.state);
syncView();
requestAnimationFrame((t) => { last = t; frame(t); });

// ---------------------------------------------------------------- test hooks
addEventListener('error', (e) => app.errors.push(String(e.message || e)));
addEventListener('unhandledrejection', (e) => app.errors.push(String(e.reason)));
window.__ORBAT = {
  version: '0.3.0',
  three: THREE.REVISION,
  get state() { return director.state; },
  get tier() { return tierName; },
  get frames() { return frames; },
  get paused() { return paused; },
  storage: storageMode(),
  director,
  sim: () => director.sim,
  snapshot: () => director.snapshot(),
  inputLog: () => JSON.parse(JSON.stringify(director.log)),
  replay: (log, opts = {}) => replay(log, { seed, startStage: initialStartStage, ...opts }).snapshot(),
  renderInfo: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs ? renderer.info.programs.length : 0 }),
  setTier: (t) => setTier(t, 'test'),
  cameraInfo: () => ({ fov: camera.fov, dist: camera.position.distanceTo(app.orb.group.position), aspect: camera.aspect, orbScale: app.orb.group.scale.x, view: current.key }),
  loseContext: () => { const ext = renderer.getContext().getExtension('WEBGL_lose_context'); ext.loseContext(); return ext; },
  errors: app.errors,
  events: diagEvents,
  seed,
};
