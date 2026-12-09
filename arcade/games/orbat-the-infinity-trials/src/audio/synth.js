// Procedural Web Audio. No audio files. AudioContext is created on the first
// user gesture. Every call is a no-op when audio is unavailable or muted.
const PENTA = [0, 2, 4, 7, 9];

export class Synth {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.hum = null;
    this.noiseBuf = null;
  }

  unlock() {
    try {
      if (!this.ctx) {
        const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.55;
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.ratio.value = 6;
        this.master.connect(comp);
        comp.connect(this.ctx.destination);
        const len = this.ctx.sampleRate;
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noiseBuf.getChannelData(0);
        let x = 12345;
        for (let i = 0; i < len; i++) { x = (x * 1103515245 + 12345) & 0x7fffffff; d[i] = (x / 0x3fffffff) - 1; }
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  suspend() { try { this.ctx && this.ctx.state === 'running' && this.ctx.suspend(); } catch { /* ignore */ } }
  resume() { try { this.ctx && this.ctx.state === 'suspended' && this.ctx.resume(); } catch { /* ignore */ } }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.02);
  }

  get ok() { return !!(this.ctx && this.ctx.state === 'running' && !this.muted); }

  _env(node, t, a, peak, dec) {
    node.gain.setValueAtTime(0.0001, t);
    node.gain.exponentialRampToValueAtTime(peak, t + a);
    node.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }

  tone(freq, { type = 'sine', dur = 0.25, vol = 0.2, at = 0, slide = 0 } = {}) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime + at;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    this._env(g, t, 0.005, vol, dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  noise({ dur = 0.2, vol = 0.2, freq = 1200, q = 1, type = 'bandpass', at = 0, sweep = 0 } = {}) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime + at;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf;
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (sweep) f.frequency.exponentialRampToValueAtTime(freq * sweep, t + dur);
    this._env(g, t, 0.004, vol, dur);
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05); // audio-only randomness, not simulation
  }

  node(n) {
    const deg = n - 1, oct = Math.floor(deg / 5);
    const f = 330 * Math.pow(2, (PENTA[deg % 5] + 12 * oct) / 12);
    this.tone(f, { type: 'triangle', dur: 0.22, vol: 0.12 });
    this.tone(f * 2, { type: 'sine', dur: 0.12, vol: 0.04 });
  }
  launch(p) { this.noise({ dur: 0.45, vol: 0.25, freq: 300, sweep: 8, q: 2 }); this.tone(110 + p * 20, { type: 'sawtooth', dur: 0.3, vol: 0.08, slide: 3 }); }
  pass(perfect) {
    const base = perfect ? 660 : 523;
    this.tone(base, { type: 'triangle', dur: 0.3, vol: 0.14 });
    this.tone(base * 1.5, { type: 'triangle', dur: 0.4, vol: 0.1, at: 0.06 });
    if (perfect) this.tone(base * 2, { type: 'sine', dur: 0.5, vol: 0.08, at: 0.12 });
  }
  miss() { this.tone(140, { type: 'square', dur: 0.25, vol: 0.1, slide: 0.5 }); this.noise({ dur: 0.2, vol: 0.2, freq: 400, type: 'lowpass' }); }
  overload() { this.noise({ dur: 0.5, vol: 0.25, freq: 3000, q: 4, sweep: 0.2 }); }
  kick() { this.tone(150, { type: 'sine', dur: 0.18, vol: 0.35, slide: 0.3 }); }
  hat() { this.noise({ dur: 0.05, vol: 0.06, freq: 8000, type: 'highpass' }); }
  swap(j) { this.tone(j === 'PERFECT' ? 880 : j === 'GOOD' ? 740 : 520, { type: 'triangle', dur: 0.08, vol: 0.09 }); this.noise({ dur: 0.08, vol: 0.06, freq: 2500, q: 3 }); }
  ring() { this.tone(988, { type: 'sine', dur: 0.18, vol: 0.1 }); this.tone(1318, { type: 'sine', dur: 0.2, vol: 0.06, at: 0.05 }); }
  hit() { this.noise({ dur: 0.35, vol: 0.35, freq: 600, type: 'lowpass' }); this.tone(90, { type: 'square', dur: 0.3, vol: 0.12, slide: 0.5 }); }
  portal() { this.noise({ dur: 1.4, vol: 0.2, freq: 200, sweep: 12, q: 3 }); [523, 659, 784, 1046].forEach((f, i) => this.tone(f, { type: 'triangle', dur: 0.6, vol: 0.08, at: i * 0.12 })); }
  start() { [392, 523, 659].forEach((f, i) => this.tone(f, { type: 'triangle', dur: 0.4, vol: 0.1, at: i * 0.07 })); }
  bass(beat) { const f = [55, 55, 65.4, 49][Math.floor(beat / 4) % 4]; this.tone(f, { type: 'sawtooth', dur: 0.22, vol: 0.07 }); }

  // Charge hum: continuous oscillator that follows node count.
  humStart() {
    if (!this.ok || this.hum) return;
    const c = this.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth'; o.frequency.value = 80;
    f.type = 'lowpass'; f.frequency.value = 400; f.Q.value = 6;
    g.gain.value = 0.0001;
    g.gain.exponentialRampToValueAtTime(0.06, c.currentTime + 0.1);
    o.connect(f); f.connect(g); g.connect(this.master);
    o.start();
    this.hum = { o, f, g };
  }
  humSet(n) {
    if (!this.hum) return;
    const t = this.ctx.currentTime;
    this.hum.o.frequency.setTargetAtTime(70 + n * 9, t, 0.05);
    this.hum.f.frequency.setTargetAtTime(300 + n * 160, t, 0.05);
  }
  humStop() {
    if (!this.hum) return;
    const { o, g } = this.hum, t = this.ctx.currentTime;
    g.gain.setTargetAtTime(0.0001, t, 0.04);
    o.stop(t + 0.2);
    this.hum = null;
  }
}
