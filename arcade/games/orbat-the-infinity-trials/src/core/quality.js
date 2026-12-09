// Render quality tiers. Quality affects only rendering, never simulation.
export const TIERS = {
  high: { name: 'high', dprCap: 1.5, bloom: 0.5, ringSeg: 320, ringRadial: 12, arcs: 8, arcLevels: 5, sparks: 600, plasmaOctaves: 3, meridians: true, filament: true, msaa: 4, reflections: true },
  med:  { name: 'med',  dprCap: 1.0, bloom: 0.25, ringSeg: 192, ringRadial: 10, arcs: 5, arcLevels: 4, sparks: 300, plasmaOctaves: 2, meridians: true, filament: true, msaa: 0, reflections: false },
  low:  { name: 'low',  dprCap: 0.75, bloom: 0, ringSeg: 96, ringRadial: 8, arcs: 3, arcLevels: 3, sparks: 120, plasmaOctaves: 1, meridians: false, filament: false, msaa: 0, reflections: false },
};
export const ORDER = ['high', 'med', 'low'];

export function isMobile() {
  const ua = (globalThis.navigator && navigator.userAgent) || '';
  const coarse = globalThis.matchMedia ? matchMedia('(pointer: coarse)').matches : false;
  return coarse || /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
}

export function initialTier(requested) {
  if (requested && TIERS[requested]) return requested;
  return isMobile() ? 'med' : 'high';
}

// Device pixel ratio for a tier. Mobile is always capped at 1.5 or less.
export function pixelRatio(tier) {
  const dpr = globalThis.devicePixelRatio || 1;
  return Math.min(dpr, TIERS[tier].dprCap, 1.5);
}

// Frame-time governor: EMA above 21 ms for 2 s drops one tier. Never promotes.
export class Governor {
  constructor(tier, onChange, { locked = false } = {}) {
    this.tier = tier;
    this.onChange = onChange;
    this.ema = 16.7;
    this.slowMs = 0;
    this.locked = locked;
    this.warmup = 120; // ignore first frames (shader compile)
  }
  sample(frameMs) {
    if (this.locked) return;
    if (this.warmup > 0) { this.warmup--; return; }
    const ms = Math.min(frameMs, 100);
    this.ema += (ms - this.ema) * 0.05;
    if (this.ema > 21) this.slowMs += ms; else this.slowMs = 0;
    if (this.slowMs > 2000) {
      const i = ORDER.indexOf(this.tier);
      if (i < ORDER.length - 1) {
        this.tier = ORDER[i + 1];
        this.onChange(this.tier);
      }
      this.slowMs = 0;
      this.ema = 16.7;
      this.warmup = 90;
    }
  }
}
