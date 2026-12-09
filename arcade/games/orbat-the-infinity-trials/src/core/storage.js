// localStorage wrapper that never throws (private mode, sandboxed iframes,
// disabled storage). Falls back to an in-memory map for the session.
const PREFIX = 'orbat.v1.';
const memory = new Map();
let backend = null;

function probe() {
  if (backend !== null) return backend;
  try {
    const ls = globalThis.localStorage;
    const k = PREFIX + '__probe';
    ls.setItem(k, '1');
    ls.removeItem(k);
    backend = ls;
  } catch {
    backend = false;
  }
  return backend;
}

export function load(key, fallback) {
  try {
    const b = probe();
    const raw = b ? b.getItem(PREFIX + key) : memory.get(key);
    if (raw === null || raw === undefined) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function save(key, value) {
  const raw = JSON.stringify(value);
  memory.set(key, raw);
  try {
    const b = probe();
    if (b) b.setItem(PREFIX + key, raw);
  } catch {
    /* quota or denied: memory copy kept */
  }
}

export function storageMode() {
  return probe() ? 'localStorage' : 'memory';
}
