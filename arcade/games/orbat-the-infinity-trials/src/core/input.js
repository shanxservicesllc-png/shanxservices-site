// One-button input.
//
// Two layers:
//  1. InputEdgeQueue (DOM side): converts pointer/touch/keyboard into an ordered
//     queue of raw edges: 'down' | 'up' | 'cancel'. No coordinates are recorded.
//  2. InputMachine (pure, deterministic): consumes the edges for one integer
//     simulation tick and emits gameplay events.
//
// Event contract (Gemini P0):
//  - PRESS_DOWN is emitted on the same tick the down edge is processed.
//  - HOLD_START is emitted once, after HOLD_TICKS ticks held.
//  - HOLD_TICK is emitted for each tick the button is still down after HOLD_START,
//    never on the tick the release is processed.
//  - RELEASE is emitted only if HOLD_START was emitted for that press (strict
//    HOLD_START -> RELEASE). A release before HOLD_START emits TAP instead.
//  - CANCEL ends a press without RELEASE/TAP (blur, hidden tab, lost capture).
//  - IDLE is emitted once after IDLE_TICKS ticks without a press.

export const TICK_HZ = 60;
export const HOLD_TICKS = 13; // ~0.22 s
export const IDLE_TICKS = 72; // 1.2 s

export class InputMachine {
  constructor({ holdTicks = HOLD_TICKS, idleTicks = IDLE_TICKS } = {}) {
    this.holdTicks = holdTicks;
    this.idleTicks = idleTicks;
    this.reset();
  }

  reset() {
    this.down = false;
    this.holding = false;
    this.heldTicks = 0;
    this.idleTicks_ = 0;
    this.idleFired = false;
  }

  // edges: array of 'down' | 'up' | 'cancel' in arrival order. Returns events.
  step(edges) {
    const out = [];
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      if (e === 'down') {
        if (this.down) continue; // repeated down (key repeat, second finger) ignored
        this.down = true;
        this.holding = false;
        this.heldTicks = 0;
        this.idleTicks_ = 0;
        this.idleFired = false;
        out.push({ type: 'PRESS_DOWN' });
      } else if (e === 'up') {
        if (!this.down) continue;
        if (this.holding) out.push({ type: 'RELEASE', heldTicks: this.heldTicks });
        else out.push({ type: 'TAP', heldTicks: this.heldTicks });
        this.down = false;
        this.holding = false;
        this.idleTicks_ = 0;
      } else if (e === 'cancel') {
        if (!this.down) continue;
        out.push({ type: 'CANCEL', wasHolding: this.holding, heldTicks: this.heldTicks });
        this.down = false;
        this.holding = false;
        this.idleTicks_ = 0;
      }
    }
    if (this.down) {
      this.heldTicks++;
      if (!this.holding && this.heldTicks >= this.holdTicks) {
        this.holding = true;
        out.push({ type: 'HOLD_START', heldTicks: this.heldTicks });
      }
      if (this.holding) out.push({ type: 'HOLD_TICK', heldTicks: this.heldTicks });
    } else {
      this.idleTicks_++;
      if (!this.idleFired && this.idleTicks_ >= this.idleTicks) {
        this.idleFired = true;
        out.push({ type: 'IDLE' });
      }
    }
    return out;
  }
}

// DOM edge collector. `surface` receives pointer input for the whole game area.
// UI buttons must stop propagation of pointerdown so they never feed gameplay.
export class InputEdgeQueue {
  constructor(surface, win = window, doc = document) {
    this.queue = [];
    this.pointerId = null;
    this.keyDown = false;
    this.enabled = true;
    this.surface = surface;
    this.onPause = null; // callback when the page loses focus/visibility
    const h = (this._h = {});

    surface.style.touchAction = 'none';
    h.contextmenu = (e) => e.preventDefault();
    h.pointerdown = (e) => {
      if (!this.enabled) return;
      if (e.button !== undefined && e.button > 0) return; // primary only
      if (this.pointerId !== null || this.keyDown) return; // first contact only
      this.pointerId = e.pointerId;
      try { surface.setPointerCapture(e.pointerId); } catch { /* capture optional */ }
      this.queue.push('down');
      e.preventDefault();
    };
    h.pointerup = (e) => {
      if (e.pointerId !== this.pointerId) return;
      this.pointerId = null;
      this.queue.push('up');
    };
    h.pointercancel = (e) => {
      if (e.pointerId !== this.pointerId) return;
      this.pointerId = null;
      this.queue.push('cancel');
    };
    h.lostpointercapture = (e) => {
      if (e.pointerId !== this.pointerId) return;
      this.pointerId = null;
      this.queue.push('cancel');
    };
    h.keydown = (e) => {
      if (e.code !== 'Space' && e.code !== 'Enter') return;
      // Let focused UI buttons handle their own activation keys.
      if (e.target && e.target.closest && e.target.closest('button')) return;
      e.preventDefault();
      if (e.repeat || this.keyDown || this.pointerId !== null || !this.enabled) return;
      this.keyDown = true;
      this.queue.push('down');
    };
    h.keyup = (e) => {
      if (e.code !== 'Space' && e.code !== 'Enter') return;
      if (!this.keyDown) return;
      e.preventDefault();
      this.keyDown = false;
      this.queue.push('up');
    };
    h.blur = () => this.cancelAll('blur');
    h.visibility = () => { if (doc.visibilityState === 'hidden') this.cancelAll('hidden'); };

    surface.addEventListener('contextmenu', h.contextmenu);
    surface.addEventListener('pointerdown', h.pointerdown);
    surface.addEventListener('pointerup', h.pointerup);
    surface.addEventListener('pointercancel', h.pointercancel);
    surface.addEventListener('lostpointercapture', h.lostpointercapture);
    win.addEventListener('keydown', h.keydown);
    win.addEventListener('keyup', h.keyup);
    win.addEventListener('blur', h.blur);
    doc.addEventListener('visibilitychange', h.visibility);
    this._win = win;
    this._doc = doc;
  }

  cancelAll(reason) {
    if (this.pointerId !== null || this.keyDown) {
      this.pointerId = null;
      this.keyDown = false;
      this.queue.push('cancel');
    }
    if (this.onPause) this.onPause(reason);
  }

  drain() {
    if (this.queue.length === 0) return EMPTY;
    const q = this.queue;
    this.queue = [];
    return q;
  }

  dispose() {
    const s = this.surface, h = this._h;
    s.removeEventListener('contextmenu', h.contextmenu);
    s.removeEventListener('pointerdown', h.pointerdown);
    s.removeEventListener('pointerup', h.pointerup);
    s.removeEventListener('pointercancel', h.pointercancel);
    s.removeEventListener('lostpointercapture', h.lostpointercapture);
    this._win.removeEventListener('keydown', h.keydown);
    this._win.removeEventListener('keyup', h.keyup);
    this._win.removeEventListener('blur', h.blur);
    this._doc.removeEventListener('visibilitychange', h.visibility);
  }
}

const EMPTY = Object.freeze([]);
