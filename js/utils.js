// ─── CozyScape · Utility Module ───────────────────────────────────────────────
// Shared helpers: event bus, persistence, URL hash codec, and common utilities.
// ──────────────────────────────────────────────────────────────────────────────

// ── Event Bus ────────────────────────────────────────────────────────────────

/**
 * Dispatch a custom event on `document`.
 * @param {string} eventName
 * @param {object} detail
 */
export function emit(eventName, detail = {}) {
  document.dispatchEvent(new CustomEvent(eventName, { detail, bubbles: true }));
}

/**
 * Listen for a custom event on `document`.
 * @param {string} eventName
 * @param {(detail: object, event: Event) => void} handler
 */
export function on(eventName, handler) {
  document.addEventListener(eventName, (e) => handler(e.detail, e));
}

// ── localStorage Helpers ─────────────────────────────────────────────────────

const STORAGE_KEY = 'cozyscape-state';

/**
 * Persist state to localStorage.
 * @param {object} state
 */
export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('Failed to save state', e);
  }
}

/**
 * Load previously persisted state from localStorage.
 * @returns {object|null}
 */
export function loadState() {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : null;
  } catch (e) {
    return null;
  }
}

// ── URL Hash Codec ───────────────────────────────────────────────────────────

/**
 * Encode the current app state into a URL hash string.
 *
 * Format per sound: `soundId=1,volume,distance,frequency`
 * (values stored as integers 0-100)
 *
 * @param {object} state
 * @returns {string} e.g. `#campfire=1,70,30,50&disc=disc2&theme=night`
 */
export function encodeStateToHash(state) {
  const parts = [];

  for (const [id, config] of Object.entries(state.activeSounds || {})) {
    if (config.active) {
      const v = Math.round((config.volume || 0.5) * 100);
      const d = Math.round((config.distance || 0.3) * 100);
      const f = Math.round((config.frequency || 0.5) * 100);
      parts.push(`${id}=1,${v},${d},${f}`);
    }
  }

  if (state.currentDisc) parts.push(`disc=${state.currentDisc}`);
  if (state.theme) parts.push(`theme=${state.theme}`);

  return '#' + parts.join('&');
}

/**
 * Decode a URL hash string back into an app state object.
 * @param {string} hash
 * @returns {object|null}
 */
export function decodeHashToState(hash) {
  if (!hash || hash.length < 2) return null;

  const state = { activeSounds: {}, theme: 'night', currentDisc: null };
  const pairs = hash.substring(1).split('&');

  for (const pair of pairs) {
    const [key, val] = pair.split('=');

    if (key === 'disc') {
      state.currentDisc = val;
      continue;
    }
    if (key === 'theme') {
      state.theme = val;
      continue;
    }

    const [active, v, d, f] = (val || '').split(',').map(Number);
    if (active) {
      state.activeSounds[key] = {
        active: true,
        volume: (v || 50) / 100,
        distance: (d || 30) / 100,
        frequency: (f || 50) / 100,
      };
    }
  }

  return state;
}

// ── General-Purpose Helpers ──────────────────────────────────────────────────

/**
 * Clamp a numeric value between `min` and `max`.
 * @param {number} val
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

/**
 * Create a debounced version of `fn` that delays invocation until `delay` ms
 * have elapsed since the last call.
 * @param {Function} fn
 * @param {number} delay  milliseconds
 * @returns {Function}
 */
export function debounce(fn, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

/**
 * Format a duration in seconds as `MM:SS`.
 * @param {number} seconds
 * @returns {string}
 */
export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
