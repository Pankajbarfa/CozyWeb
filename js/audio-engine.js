/**
 * CozyScape Audio Engine
 * ─────────────────────────────────────────────────────────────────────────────
 * A complete Web Audio API engine for ambient soundscape playback.
 *
 * Signal chain per sound:
 *   Source → GainNode (volume) → BiquadFilter (low-pass / distance)
 *     ├─► dryGain ──────────────────────────► masterGain → compressor → dest
 *     └─► ConvolverNode (reverb) → wetGain ─┘
 *
 * @module audio-engine
 */

// ─── Sound Registry ─────────────────────────────────────────────────────────

const SOUND_REGISTRY = {
  // Music discs (8 tracks in assets/audio/music/) — streamed for instant start
  disc1: { src: 'assets/audio/music/Aria Math.mp3', loop: true, type: 'music', stream: true },
  disc2: { src: 'assets/audio/music/Far.mp3', loop: true, type: 'music', stream: true },
  disc3: { src: 'assets/audio/music/Floating Trees.mp3', loop: true, type: 'music', stream: true },
  disc4: { src: 'assets/audio/music/Mice on Venus.mp3', loop: true, type: 'music', stream: true },
  disc5: { src: 'assets/audio/music/Sweden.mp3', loop: true, type: 'music', stream: true },
  disc6: { src: 'assets/audio/music/The End.mp3', loop: true, type: 'music', stream: true },
  disc7: { src: 'assets/audio/music/Ward.mp3', loop: true, type: 'music', stream: true },
  disc8: { src: 'assets/audio/music/Warmth.mp3', loop: true, type: 'music', stream: true },

  // Continuous ambient loops / multi-track ambient
  campfire: {
    src: ['assets/audio/oneshots/campfire/fireplace.mp3'],
    loop: true,
    type: 'continuous',
    stream: false
  },
  rain: {
    src: ['assets/audio/oneshots/rain/forest rain.mp3'],
    loop: true,
    type: 'continuous',
    stream: false
  },
  wind: {
    src: [
      'assets/audio/oneshots/wind/wind blowing ambience.mp3',
      'assets/audio/oneshots/wind/wind in forest.mp3',
      'assets/audio/oneshots/wind/wind in mountain.mp3'
    ],
    loop: true,
    type: 'continuous',
    stream: true
  },
  insects: {
    src: [
      'assets/audio/oneshots/insect/insect1.ogg',
      'assets/audio/oneshots/insect/insect2.ogg',
      'assets/audio/oneshots/insect/night forest with insects.mp3'
    ],
    loop: true,
    type: 'continuous',
    stream: true
  },
  river: {
    src: ['assets/audio/oneshots/river/flowing waterfall.mp3'],
    loop: true,
    type: 'continuous',
    stream: false
  },

  // Interval / one-shot sounds (played in round-robin sequence)
  thunder: {
    src: [
      'assets/audio/oneshots/thunder/big thunder.mp3',
      'assets/audio/oneshots/thunder/distant thunder.mp3',
      'assets/audio/oneshots/thunder/lightning strike and thunder.mp3',
      'assets/audio/oneshots/thunder/thunder rumble and light rain.mp3'
    ],
    loop: false,
    type: 'interval',
    stream: true
  },
  owl: {
    src: ['assets/audio/oneshots/owl/owl forest.mp3'],
    loop: false,
    type: 'interval',
    stream: true
  },
  birds: {
    src: ['assets/audio/oneshots/birds/forest birds ambience.mp3'],
    loop: false,
    type: 'interval',
    stream: true
  },
};

// ─── Pentatonic melodies for music discs ────────────────────────────────────

// Frequencies for C-major pentatonic across two octaves (C4–C6)
const PENTA = [
  261.63, 293.66, 329.63, 392.00, 440.00,  // C4 D4 E4 G4 A4
  523.25, 587.33, 659.25, 783.99, 880.00,   // C5 D5 E5 G5 A5
];

// Each melody is an array of { note (index into PENTA, -1 = rest), beats }
const DISC_MELODIES = {
  disc1: [
    // Gentle ascending lullaby — calm and warm
    { n: 0, b: 2 }, { n: 2, b: 2 }, { n: 4, b: 3 }, { n: -1, b: 1 },
    { n: 3, b: 2 }, { n: 5, b: 2 }, { n: 7, b: 3 }, { n: -1, b: 1 },
    { n: 5, b: 2 }, { n: 4, b: 2 }, { n: 2, b: 3 }, { n: -1, b: 1 },
    { n: 4, b: 2 }, { n: 3, b: 2 }, { n: 0, b: 4 }, { n: -1, b: 2 },
    { n: 2, b: 2 }, { n: 4, b: 2 }, { n: 5, b: 2 }, { n: 7, b: 3 }, { n: -1, b: 1 },
    { n: 9, b: 2 }, { n: 7, b: 2 }, { n: 5, b: 4 }, { n: -1, b: 2 },
    { n: 4, b: 2 }, { n: 2, b: 2 }, { n: 3, b: 2 }, { n: 0, b: 4 }, { n: -1, b: 2 },
  ],
  disc2: [
    // Contemplative descending — nostalgic feel
    { n: 7, b: 3 }, { n: 5, b: 1 }, { n: 4, b: 2 }, { n: 2, b: 2 }, { n: -1, b: 1 },
    { n: 5, b: 2 }, { n: 3, b: 2 }, { n: 0, b: 4 }, { n: -1, b: 1 },
    { n: 9, b: 2 }, { n: 7, b: 2 }, { n: 5, b: 2 }, { n: 4, b: 3 }, { n: -1, b: 1 },
    { n: 2, b: 2 }, { n: 4, b: 2 }, { n: 5, b: 4 }, { n: -1, b: 2 },
    { n: 7, b: 2 }, { n: 9, b: 3 }, { n: 7, b: 1 }, { n: 5, b: 2 }, { n: -1, b: 1 },
    { n: 4, b: 2 }, { n: 2, b: 2 }, { n: 0, b: 4 }, { n: -1, b: 2 },
  ],
  disc3: [
    // Playful bouncy — slightly faster, skip-like
    { n: 0, b: 1 }, { n: 2, b: 1 }, { n: 4, b: 2 }, { n: 2, b: 1 }, { n: 4, b: 1 },
    { n: 5, b: 2 }, { n: -1, b: 1 },
    { n: 4, b: 1 }, { n: 5, b: 1 }, { n: 7, b: 2 }, { n: 5, b: 1 }, { n: 4, b: 1 },
    { n: 2, b: 2 }, { n: -1, b: 1 },
    { n: 7, b: 1 }, { n: 5, b: 1 }, { n: 4, b: 1 }, { n: 2, b: 1 }, { n: 0, b: 3 },
    { n: -1, b: 1 },
    { n: 5, b: 2 }, { n: 7, b: 2 }, { n: 9, b: 3 }, { n: -1, b: 1 },
    { n: 7, b: 1 }, { n: 5, b: 1 }, { n: 4, b: 1 }, { n: 2, b: 1 },
    { n: 0, b: 4 }, { n: -1, b: 2 },
  ],
  disc4: [
    // Mysterious and spacious — lots of rests, wide intervals
    { n: 0, b: 4 }, { n: -1, b: 2 }, { n: 5, b: 3 }, { n: -1, b: 1 },
    { n: 9, b: 4 }, { n: -1, b: 3 },
    { n: 7, b: 2 }, { n: 4, b: 2 }, { n: -1, b: 2 },
    { n: 5, b: 4 }, { n: -1, b: 2 }, { n: 0, b: 3 }, { n: -1, b: 1 },
    { n: 2, b: 4 }, { n: -1, b: 3 },
    { n: 7, b: 3 }, { n: 9, b: 3 }, { n: -1, b: 2 },
    { n: 5, b: 4 }, { n: -1, b: 2 }, { n: 0, b: 6 }, { n: -1, b: 2 },
  ],
};

// BPM for each disc (slow, cozy tempo)
const DISC_BPM = { disc1: 62, disc2: 56, disc3: 72, disc4: 48 };

// ─── AudioEngine ─────────────────────────────────────────────────────────────

class AudioEngine {
  constructor() {
    /** @type {AudioContext|null} */
    this.ctx = null;

    /** @type {GainNode|null} */
    this.masterGain = null;

    /** @type {DynamicsCompressorNode|null} */
    this.compressor = null;

    /** @type {ConvolverNode|null} */
    this.convolver = null;

    /** @type {boolean} */
    this.initialized = false;

    /** Decoded buffer cache: `${id}:${index}` → AudioBuffer */
    this._bufferCache = new Map();

    /** In-flight buffer decode promises: `${id}:${index}` → Promise<AudioBuffer> */
    this._bufferPromises = new Map();

    /** URLs already warmed via background prefetch */
    this._warmedUrls = new Set();

    /** Sound IDs currently loading or buffering */
    this._loadingSounds = new Set();

    /** Callbacks waiting for first user gesture to start HTMLAudioElement */
    this._pendingGestureResumes = new Set();

    /** Whether idle core prefetch has been scheduled */
    this._prefetchDone = false;

    /**
     * Active sound state:
     * id → {
     *   source:     AudioBufferSourceNode | null,
     *   sources:    Set<AudioBufferSourceNode>,
     *   media:      { audio: HTMLAudioElement, node: MediaElementAudioSourceNode } | null,
     *   mediaSet:   Set<{ audio: HTMLAudioElement, node: MediaElementAudioSourceNode }>,
     *   gainNode:   GainNode,
     *   filter:     BiquadFilterNode,
     *   dryGain:    GainNode,
     *   wetGain:    GainNode,
     *   intervalId: number | null,
     *   volume:     number,
     *   distance:   number,
     *   frequency:  number,
     * }
     */
    this._active = new Map();

    /** Currently playing disc id */
    this._currentDisc = null;

    /** Master volume value (0-1) stored for reference */
    this._masterValue = 0.8;

    /** Sequence index for multi-file sounds: id → index */
    this._seqIndex = {};

    /** Per-sound generation token to cancel in-flight async playSound calls */
    this._playTokens = new Map();

    this._setupEventListeners();
  }

  // ── Initialization ──────────────────────────────────────────────────────

  /**
   * Initialize the AudioContext and master signal chain.
   * MUST be called within a user-gesture handler (click / touch / keydown).
   */
  async init() {
    if (this.initialized) return;

    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();

    // Safari: resume suspended context
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    // Master chain: masterGain → compressor → destination
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this._masterValue;

    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.setValueAtTime(-6, this.ctx.currentTime);
    this.compressor.knee.setValueAtTime(12, this.ctx.currentTime);
    this.compressor.ratio.setValueAtTime(4, this.ctx.currentTime);
    this.compressor.attack.setValueAtTime(0.005, this.ctx.currentTime);
    this.compressor.release.setValueAtTime(0.25, this.ctx.currentTime);

    this.masterGain.connect(this.compressor);
    this.compressor.connect(this.ctx.destination);

    // Generate impulse response for reverb (synthetic forest IR) and connect once to master
    this._generateImpulseResponse();
    this.convolver.connect(this.masterGain);

    this.initialized = true;
    console.log('[CozyScape AudioEngine] Initialized.');
  }

  /**
   * Create a synthetic impulse response that simulates a soft forest/cave reverb.
   */
  _generateImpulseResponse() {
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 2.8; // 2.8 s reverb tail
    const impulse = this.ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        // Exponential decay × filtered noise
        const decay = Math.exp(-3.5 * i / length);
        // Slight stereo decorrelation
        data[i] = (Math.random() * 2 - 1) * decay;
      }
    }

    // Apply simple low-pass by averaging neighbours (makes it warmer)
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = data.length - 1; i >= 1; i--) {
        data[i] = data[i] * 0.5 + data[i - 1] * 0.5;
      }
    }

    this.convolver = this.ctx.createConvolver();
    this.convolver.buffer = impulse;
  }

  // ── Loading / Prefetch Helpers ──────────────────────────────────────────

  /**
   * Notify UI listeners when a sound starts or finishes buffering/loading.
   */
  _setLoading(id, loading) {
    const had = this._loadingSounds.has(id);
    if (loading && !had) {
      this._loadingSounds.add(id);
      document.dispatchEvent(new CustomEvent('cozy:sound:loading', { detail: { id, loading: true } }));
    } else if (!loading && had) {
      this._loadingSounds.delete(id);
      document.dispatchEvent(new CustomEvent('cozy:sound:loading', { detail: { id, loading: false } }));
    }
  }

  /**
   * Check whether a sound id is currently buffering or loading.
   */
  isLoading(id) {
    return this._loadingSounds.has(id);
  }

  /**
   * Return normalized source array for a registry entry.
   */
  _getSrcs(entry) {
    return Array.isArray(entry.src) ? entry.src : [entry.src];
  }

  /**
   * Load (and cache) a single AudioBuffer at `index` for `id` (lazy per-file loading).
   * Falls back to a placeholder tone if the file cannot be fetched/decoded.
   */
  async _loadBufferAt(id, index = 0) {
    const entry = SOUND_REGISTRY[id];
    if (!entry) {
      console.warn(`[AudioEngine] Unknown sound id: "${id}"`);
      return null;
    }

    const srcs = this._getSrcs(entry);
    const safeIdx = ((index % srcs.length) + srcs.length) % srcs.length;
    const cacheKey = `${id}:${safeIdx}`;

    if (this._bufferCache.has(cacheKey)) {
      return this._bufferCache.get(cacheKey);
    }
    if (this._bufferPromises.has(cacheKey)) {
      return this._bufferPromises.get(cacheKey);
    }

    const src = srcs[safeIdx];
    const promise = (async () => {
      try {
        const resp = await fetch(src);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const arrayBuf = await resp.arrayBuffer();
        const audioBuf = await this.ctx.decodeAudioData(arrayBuf);
        this._bufferCache.set(cacheKey, audioBuf);
        return audioBuf;
      } catch (_err) {
        console.info(`[AudioEngine] Using placeholder for "${id}" (${src})`);
        const placeholder = this._generatePlaceholder(id);
        this._bufferCache.set(cacheKey, placeholder);
        return placeholder;
      } finally {
        this._bufferPromises.delete(cacheKey);
      }
    })();

    this._bufferPromises.set(cacheKey, promise);
    return promise;
  }

  /**
   * Warm the browser cache for the next track of a multi-file sound without blocking playback.
   */
  _warmTrackUrl(src) {
    if (!src || this._warmedUrls.has(src)) return;
    this._warmedUrls.add(src);
    fetch(src, { priority: 'low' }).catch(() => {
      this._warmedUrls.delete(src);
    });
  }

  /**
   * Gently prefetch tiny core assets (<1 MB) when idle so instant-toggle sounds play with zero delay.
   */
  prefetchCoreSounds() {
    if (this._prefetchDone || !this.initialized) return;
    this._prefetchDone = true;

    const runPrefetch = () => {
      // Preload small continuous loops (~575 KB total) into AudioBuffers for instant gapless playback
      const bufferedSmallIds = ['campfire', 'rain', 'river'];
      for (const id of bufferedSmallIds) {
        this._loadBufferAt(id, 0).catch(() => {});
      }
      // Gently warm first tracks of multi-track streams (<1 MB each)
      for (const id of ['insects', 'thunder', 'wind']) {
        const firstSrc = SOUND_REGISTRY[id]?.src?.[0];
        if (firstSrc) this._warmTrackUrl(firstSrc);
      }
    };

    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(runPrefetch, { timeout: 2500 });
    } else {
      setTimeout(runPrefetch, 1200);
    }
  }

  /**
   * Legacy helper kept for compatibility; loads the first track lazily.
   */
  async loadSound(id) {
    return this._loadBufferAt(id, 0);
  }

  // ── Playback ────────────────────────────────────────────────────────────

  /**
   * Play a sound by id.
   * Streams large/music/multi-track files via HTMLAudioElement + MediaElementAudioSourceNode
   * so playback begins immediately instead of downloading the entire file first.
   *
   * @param {string} id
   * @param {{ volume?: number, distance?: number, frequency?: number, fadeInSec?: number }} options
   */
  async playSound(id, options = {}) {
    if (!this.initialized) {
      console.warn('[AudioEngine] Not initialized — call init() first.');
      return;
    }

    if (this.ctx?.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    const entry = SOUND_REGISTRY[id];
    if (!entry) {
      console.warn(`[AudioEngine] Unknown sound id: "${id}"`);
      return;
    }

    // Cancel any prior in-flight load/play for this id and record our token
    const token = (this._playTokens.get(id) || 0) + 1;
    this._playTokens.set(id, token);

    // Stop existing instance if active
    if (this._active.has(id)) {
      this._stopActiveSound(id);
    }

    const vol = options.volume ?? 0.7;
    const dist = options.distance ?? 0;
    const freq = options.frequency ?? 0;
    const fadeInSec = options.fadeInSec ?? 0;

    // Build per-sound node graph
    const gainNode = this.ctx.createGain();
    const targetGain = vol * this._distToGainMultiplier(dist);
    gainNode.gain.value = fadeInSec > 0 ? 0.001 : targetGain;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = this._distToFilterFreq(dist);
    filter.Q.value = 0.7;

    const dryGain = this.ctx.createGain();
    const wetGain = this.ctx.createGain();
    this._applyDistanceGains(dryGain, wetGain, gainNode, dist);

    // Connect the graph
    //   [source] → gainNode → filter
    //       filter → dryGain → masterGain
    //       filter → wetGain → convolver → masterGain
    gainNode.connect(filter);
    filter.connect(dryGain);
    dryGain.connect(this.masterGain);
    filter.connect(wetGain);
    wetGain.connect(this.convolver);

    const state = {
      source: null,
      sources: new Set(),
      media: null,
      mediaSet: new Set(),
      gainNode,
      filter,
      dryGain,
      wetGain,
      intervalId: null,
      fadeTimeoutId: null,
      volume: vol,
      distance: dist,
      frequency: freq,
      fadeInSec,
    };

    this._active.set(id, state);

    const srcs = this._getSrcs(entry);

    if (entry.stream) {
      this._startStreamedSound(id, entry, srcs, state, token);
      return;
    }

    // Buffered path (small gapless loops like campfire & river)
    const firstKey = `${id}:0`;
    if (!this._bufferCache.has(firstKey)) {
      this._setLoading(id, true);
    }

    const firstBuf = await this._loadBufferAt(id, 0);
    if (!firstBuf || this._playTokens.get(id) !== token || !this._active.has(id)) {
      this._setLoading(id, false);
      return;
    }
    this._setLoading(id, false);

    if (state.fadeInSec > 0) {
      this._applyFadeIn(state);
    }

    if (entry.type === 'continuous' || entry.type === 'music') {
      if (srcs.length === 1) {
        const src = this._createSource(firstBuf, true);
        src.playbackRate.value = 0.85 + freq * 0.3;
        src.connect(gainNode);
        src.start(0, src.loopStart || 0);
        state.source = src;
      } else {
        let curIdx = 0;
        const playNextAmbient = async () => {
          if (!this._active.has(id) || this._playTokens.get(id) !== token) return;
          const idx = curIdx % srcs.length;
          curIdx++;
          const buf = await this._loadBufferAt(id, idx);
          if (!buf || !this._active.has(id) || this._playTokens.get(id) !== token) return;
          // Preload next track in the background
          this._loadBufferAt(id, curIdx % srcs.length).catch(() => {});

          const src = this._createSource(buf, false);
          src.playbackRate.value = 0.85 + state.frequency * 0.3;
          src.connect(gainNode);
          src.onended = () => {
            if (this._active.has(id) && this._playTokens.get(id) === token) {
              playNextAmbient();
            }
          };
          src.start(0);
          state.source = src;
        };
        playNextAmbient();
      }
    } else if (entry.type === 'interval') {
      this._playIntervalShot(id, gainNode, { showLoading: false });
      const delayMs = this._freqToInterval(freq);
      state.intervalId = setInterval(() => {
        this._playIntervalShot(id, state.gainNode, { showLoading: false });
      }, delayMs);
    }
  }

  /**
   * Start streaming playback for music, continuous, or interval entries.
   */
  _startStreamedSound(id, entry, srcs, state, token) {
    if (entry.type === 'continuous' || entry.type === 'music') {
      if (srcs.length === 1) {
        this._playStreamTrack(id, srcs[0], state, token, {
          loop: true,
          showLoading: true,
        });
      } else {
        let curIdx = 0;
        const playNextAmbient = () => {
          if (!this._active.has(id) || this._playTokens.get(id) !== token) return;
          const idx = curIdx % srcs.length;
          const nextIdx = (curIdx + 1) % srcs.length;
          curIdx++;

          this._playStreamTrack(id, srcs[idx], state, token, {
            loop: false,
            showLoading: idx === 0,
            onPlaying: () => {
              if (srcs.length > 1) {
                this._warmTrackUrl(srcs[nextIdx]);
              }
            },
            onEnded: () => {
              if (this._active.has(id) && this._playTokens.get(id) === token) {
                playNextAmbient();
              }
            },
          });
        };
        playNextAmbient();
      }
    } else if (entry.type === 'interval') {
      this._playIntervalShot(id, state.gainNode, { showLoading: true });
      const delayMs = this._freqToInterval(state.frequency);
      state.intervalId = setInterval(() => {
        this._playIntervalShot(id, state.gainNode, { showLoading: false });
      }, delayMs);
    }
  }

  /**
   * Create and play an HTMLAudioElement routed through MediaElementAudioSourceNode.
   */
  _playStreamTrack(id, src, state, token, { loop = false, showLoading = true, onPlaying, onEnded } = {}) {
    if (!this._active.has(id) || this._playTokens.get(id) !== token) return;

    if (showLoading) {
      this._setLoading(id, true);
    }

    const audio = new Audio();
    audio.preload = 'auto';
    audio.loop = !!loop;
    audio.preservesPitch = false;
    audio.playbackRate = 0.85 + state.frequency * 0.3;
    audio.src = src;

    const node = this.ctx.createMediaElementSource(audio);
    node.connect(state.gainNode);

    const mediaEntry = { audio, node, resumeHandler: null };
    state.media = mediaEntry;
    state.mediaSet.add(mediaEntry);

    let fadedIn = false;
    const clearLoadingAndFade = () => {
      if (this._playTokens.get(id) !== token || !this._active.has(id)) return;
      this._setLoading(id, false);
      if (!fadedIn && state.fadeInSec > 0) {
        fadedIn = true;
        this._applyFadeIn(state);
      }
      onPlaying?.();
    };

    audio.addEventListener('playing', clearLoadingAndFade, { once: true });
    audio.addEventListener('ended', () => {
      this._cleanupMediaEntry(state, mediaEntry);
      onEnded?.();
    }, { once: true });

    audio.addEventListener('error', () => {
      if (this._playTokens.get(id) !== token || !this._active.has(id)) return;
      this._cleanupMediaEntry(state, mediaEntry);
      this._setLoading(id, false);
      console.info(`[AudioEngine] Stream fallback placeholder for "${id}" (${src})`);
      const fallbackBuf = this._generatePlaceholder(id);
      const fallbackSrc = this._createSource(fallbackBuf, loop);
      fallbackSrc.connect(state.gainNode);
      state.source = fallbackSrc;
      state.sources.add(fallbackSrc);
      if (onEnded && !loop) {
        fallbackSrc.onended = () => {
          state.sources.delete(fallbackSrc);
          onEnded();
        };
      } else {
        fallbackSrc.onended = () => state.sources.delete(fallbackSrc);
      }
      fallbackSrc.start(0);
    }, { once: true });

    const attemptPlay = () => {
      if (this._playTokens.get(id) !== token || !this._active.has(id)) return;
      if (this.ctx?.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err) => {
          if (this._playTokens.get(id) !== token || !this._active.has(id)) return;
          if (err?.name === 'NotAllowedError') {
            // Browser blocked autoplay on restore before user interaction — resume on first gesture
            this._setLoading(id, false);
            const onGesture = () => {
              this._pendingGestureResumes.delete(onGesture);
              document.removeEventListener('pointerdown', onGesture, true);
              document.removeEventListener('keydown', onGesture, true);
              mediaEntry.resumeHandler = null;
              attemptPlay();
            };
            mediaEntry.resumeHandler = onGesture;
            this._pendingGestureResumes.add(onGesture);
            document.addEventListener('pointerdown', onGesture, { once: true, capture: true });
            document.addEventListener('keydown', onGesture, { once: true, capture: true });
          } else if (err?.name !== 'AbortError') {
            this._setLoading(id, false);
          }
        });
      }
    };

    attemptPlay();
  }

  /**
   * Smoothly ramp gain up from near-silence when playback begins.
   */
  _applyFadeIn(state) {
    const targetGain = state.volume * this._distToGainMultiplier(state.distance);
    const now = this.ctx.currentTime;
    state.gainNode.gain.cancelScheduledValues(now);
    state.gainNode.gain.setValueAtTime(0.001, now);
    state.gainNode.gain.linearRampToValueAtTime(targetGain, now + state.fadeInSec);
  }

  /**
   * Release an HTMLAudioElement + MediaElementAudioSourceNode and abort any ongoing HTTP download.
   */
  _cleanupMediaEntry(state, mediaEntry) {
    if (!mediaEntry) return;
    state?.mediaSet?.delete(mediaEntry);
    if (state?.media === mediaEntry) {
      state.media = null;
    }
    if (mediaEntry.resumeHandler) {
      this._pendingGestureResumes.delete(mediaEntry.resumeHandler);
      document.removeEventListener('pointerdown', mediaEntry.resumeHandler, true);
      document.removeEventListener('keydown', mediaEntry.resumeHandler, true);
      mediaEntry.resumeHandler = null;
    }
    try {
      mediaEntry.audio.pause();
      mediaEntry.audio.removeAttribute('src');
      mediaEntry.audio.load();
    } catch (_) { }
    try {
      mediaEntry.node.disconnect();
    } catch (_) { }
  }

  /**
   * Play a one-shot in round-robin order (A -> B -> C -> A...).
   */
  async _playIntervalShot(id, gainNode, { showLoading = false } = {}) {
    const state = this._active.get(id);
    const entry = SOUND_REGISTRY[id];
    if (!state || !entry) return;

    const srcs = this._getSrcs(entry);
    if (this._seqIndex[id] === undefined) {
      this._seqIndex[id] = 0;
    }
    const idx = this._seqIndex[id] % srcs.length;
    const nextIdx = (idx + 1) % srcs.length;
    this._seqIndex[id] = nextIdx;

    const token = this._playTokens.get(id);

    if (entry.stream) {
      this._playStreamTrack(id, srcs[idx], state, token, {
        loop: false,
        showLoading,
        onPlaying: () => {
          if (srcs.length > 1) {
            this._warmTrackUrl(srcs[nextIdx]);
          }
        },
      });
      return;
    }

    const buf = await this._loadBufferAt(id, idx);
    if (!buf || !this._active.has(id) || this._playTokens.get(id) !== token) return;
    if (srcs.length > 1) {
      this._loadBufferAt(id, nextIdx).catch(() => {});
    }

    const src = this._createSource(buf, false);
    src.connect(gainNode);
    state.source = src;
    state.sources.add(src);
    src.onended = () => state.sources.delete(src);
    src.start(0);
  }

  /**
   * Create an AudioBufferSourceNode, trimming leading/trailing MP3 encoder padding when looping.
   */
  _createSource(buffer, loop) {
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = loop;
    if (loop && buffer && buffer.duration > 0.5) {
      const { start, end } = this._getLoopBounds(buffer);
      src.loopStart = start;
      src.loopEnd = end;
    }
    return src;
  }

  /**
   * Find first/last non-silent sample within 80ms of buffer edges so MP3 loops stay seamless.
   */
  _getLoopBounds(buffer) {
    const sr = buffer.sampleRate;
    const len = buffer.length;
    const maxScan = Math.min(Math.floor(sr * 0.08), Math.floor(len * 0.1));
    const threshold = 0.002;
    const ch0 = buffer.getChannelData(0);

    let startIdx = 0;
    for (let i = 0; i < maxScan; i++) {
      if (Math.abs(ch0[i]) >= threshold) {
        startIdx = i;
        break;
      }
    }

    let endIdx = len;
    for (let i = len - 1; i >= len - maxScan; i--) {
      if (Math.abs(ch0[i]) >= threshold) {
        endIdx = i + 1;
        break;
      }
    }

    if (endIdx - startIdx < sr * 0.25) {
      return { start: 0, end: buffer.duration };
    }
    return { start: startIdx / sr, end: endIdx / sr };
  }

  /**
   * Stop a sound by id (also cancels any pending async playSound for id).
   */
  stopSound(id) {
    this._playTokens.set(id, (this._playTokens.get(id) || 0) + 1);
    this._setLoading(id, false);
    this._stopActiveSound(id);
  }

  _stopActiveSound(id) {
    const state = this._active.get(id);
    if (!state) return;

    // Immediately remove from active map to prevent callbacks or loops from firing
    this._active.delete(id);
    this._setLoading(id, false);

    if (state.fadeTimeoutId !== null) {
      clearTimeout(state.fadeTimeoutId);
      state.fadeTimeoutId = null;
    }

    if (state.intervalId !== null) {
      clearInterval(state.intervalId);
      state.intervalId = null;
    }

    const toStop = new Set(state.sources || []);
    if (state.source) toStop.add(state.source);
    for (const src of toStop) {
      try {
        src.onended = null;
        src.stop();
      } catch (_) {
        // Already stopped
      }
    }
    state.sources?.clear();

    for (const mediaEntry of [...(state.mediaSet || [])]) {
      this._cleanupMediaEntry(state, mediaEntry);
    }

    // Immediately mute and disconnect graph
    try {
      if (state.gainNode) {
        state.gainNode.gain.setValueAtTime(0, this.ctx.currentTime);
        state.gainNode.disconnect();
      }
    } catch (_) { }
    try { state.filter.disconnect(); } catch (_) { }
    try { state.dryGain.disconnect(); } catch (_) { }
    try { state.wetGain.disconnect(); } catch (_) { }
  }

  /**
   * Stop all sounds immediately (including music discs).
   */
  stopAll() {
    for (const id of this._playTokens.keys()) {
      this._playTokens.set(id, (this._playTokens.get(id) || 0) + 1);
      this._setLoading(id, false);
    }
    for (const id of [...this._active.keys()]) {
      this.stopSound(id);
    }
    this._currentDisc = null;
    if (window.CozyScape?.state) {
      window.CozyScape.state.currentDisc = null;
      window.CozyScape.state.activeSounds = {};
    }
  }

  // ── Parameter Control ───────────────────────────────────────────────────

  /**
   * Set the volume (0-1) for a sound.
   */
  setVolume(id, value) {
    const state = this._active.get(id);
    if (!state) return;
    const v = Math.max(0, Math.min(1, value));
    state.volume = v;
    state.gainNode.gain.setTargetAtTime(
      v * this._distToGainMultiplier(state.distance),
      this.ctx.currentTime,
      0.05
    );
  }

  /**
   * Set the distance (0-1) for a sound.
   * Controls low-pass frequency, reverb wet/dry, and gain.
   */
  setDistance(id, value) {
    const state = this._active.get(id);
    if (!state) return;
    const d = Math.max(0, Math.min(1, value));
    state.distance = d;

    // Filter sweep
    state.filter.frequency.setTargetAtTime(
      this._distToFilterFreq(d),
      this.ctx.currentTime,
      0.1
    );

    // Wet/dry balance + overall gain
    this._applyDistanceGains(state.dryGain, state.wetGain, state.gainNode, d, state.volume);
  }

  /**
   * Set the frequency / intensity parameter (0-1).
   *  – continuous: maps to subtle playback rate variation (0.85–1.15).
   *  – interval: maps to interval timing and restarts the timer.
   */
  setFrequency(id, value) {
    const state = this._active.get(id);
    if (!state) return;
    const f = Math.max(0, Math.min(1, value));
    state.frequency = f;

    const entry = SOUND_REGISTRY[id];
    if (!entry) return;

    if (entry.type === 'continuous' || entry.type === 'music') {
      // Map 0-1 → playback rate 0.85-1.15
      const rate = 0.85 + f * 0.3;
      if (state.media?.audio) {
        state.media.audio.playbackRate = rate;
      } else if (state.source?.playbackRate) {
        state.source.playbackRate.setTargetAtTime(rate, this.ctx.currentTime, 0.2);
      }
    } else if (entry.type === 'interval') {
      // Restart interval with new timing
      if (state.intervalId !== null) {
        clearInterval(state.intervalId);
      }
      const delayMs = this._freqToInterval(f);
      state.intervalId = setInterval(() => {
        this._playIntervalShot(id, state.gainNode, { showLoading: false });
      }, delayMs);
    }
  }

  // ── Music Disc Control ──────────────────────────────────────────────────

  /**
   * Play a music disc with optional crossfade from the current disc.
   */
  async playDisc(discId) {
    if (!this.initialized) {
      console.warn('[AudioEngine] Not initialized — call init() first.');
      return;
    }

    if (this.ctx?.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!SOUND_REGISTRY[discId] || SOUND_REGISTRY[discId].type !== 'music') {
      console.warn(`[AudioEngine] "${discId}" is not a valid disc.`);
      return;
    }

    // Crossfade out the current disc
    if (this._currentDisc && this._currentDisc !== discId && this._active.has(this._currentDisc)) {
      const prev = this._active.get(this._currentDisc);
      const fadeTime = 2; // seconds
      if (prev) {
        prev.gainNode.gain.setTargetAtTime(0, this.ctx.currentTime, fadeTime / 4);
        const oldId = this._currentDisc;
        if (prev.fadeTimeoutId !== null) clearTimeout(prev.fadeTimeoutId);
        prev.fadeTimeoutId = setTimeout(() => this.stopSound(oldId), fadeTime * 1000);
      }
    }

    this._currentDisc = discId;
    await this.playSound(discId, { volume: 0.5, distance: 0.1, fadeInSec: 1.5 });

    // Update global state
    if (window.CozyScape?.state) {
      window.CozyScape.state.currentDisc = discId;
    }
  }

  /**
   * Stop the current disc immediately.
   */
  stopDisc() {
    if (!this._currentDisc) return;

    const id = this._currentDisc;
    this._currentDisc = null;
    this.stopSound(id);

    if (window.CozyScape?.state) {
      window.CozyScape.state.currentDisc = null;
    }
  }

  // ── Master Controls ─────────────────────────────────────────────────────

  /**
   * Set master volume (0-1).
   */
  setMasterVolume(value) {
    const v = Math.max(0, Math.min(1, value));
    this._masterValue = v;
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
    }
  }

  /**
   * Fade out all sounds over the given duration, then stop everything.
   */
  async fadeOutAll(durationMs = 3000) {
    if (!this.initialized || !this.masterGain) return;

    const durSec = durationMs / 1000;
    this.masterGain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + durSec);

    return new Promise((resolve) => {
      setTimeout(() => {
        // Stop all active sounds
        for (const id of [...this._active.keys()]) {
          this.stopSound(id);
        }
        this._currentDisc = null;
        if (window.CozyScape?.state) {
          window.CozyScape.state.currentDisc = null;
        }
        // Restore master gain to saved value so engine is ready for reuse
        this.masterGain.gain.setValueAtTime(this._masterValue, this.ctx.currentTime);
        resolve();
      }, durationMs + 100);
    });
  }

  /**
   * @returns {boolean}
   */
  isInitialized() {
    return this.initialized;
  }

  // ── Distance Helpers ────────────────────────────────────────────────────

  /** Map distance 0-1 → low-pass frequency 20000–800 Hz */
  _distToFilterFreq(d) {
    // Exponential mapping for natural feel
    return 800 + (20000 - 800) * Math.pow(1 - d, 2);
  }

  /** Map distance 0-1 → gain multiplier (distance attenuation, -10 dB at max) */
  _distToGainMultiplier(d) {
    // 0 dB at d=0, roughly -10 dB at d=1   →  1.0 → ~0.316
    return Math.pow(10, -10 * d / 20);
  }

  /**
   * Apply distance-based gains to dry/wet nodes and overall volume.
   */
  _applyDistanceGains(dryGain, wetGain, volumeGain, dist, volume) {
    const now = this.ctx.currentTime;
    const wet = dist * 0.8;            // 0 → 0.8
    const dry = 1 - wet * 0.5;         // 1 → 0.6
    dryGain.gain.setTargetAtTime(dry, now, 0.1);
    wetGain.gain.setTargetAtTime(wet, now, 0.1);

    if (volume !== undefined) {
      const attenuation = this._distToGainMultiplier(dist);
      volumeGain.gain.setTargetAtTime(volume * attenuation, now, 0.1);
    }
  }

  /** Map frequency slider (0-1) → interval ms.  0→10 s, 0.5→60 s, 1→300 s */
  _freqToInterval(f) {
    // Exponential map: 10000 → 300000 ms
    return 10000 * Math.pow(30, f);
  }

  // ── Event Listeners ─────────────────────────────────────────────────────

  _setupEventListeners() {
    // NOTE: Event-driven audio calls are handled by app.js (the glue layer).
    // The audio engine exposes its API and app.js wires events → method calls.
    // We only listen for events that app.js doesn't handle:

    document.addEventListener('cozy:timer:expired', async () => {
      await this.fadeOutAll(5000);
    });

    document.addEventListener('cozy:master:volume', (e) => {
      const { volume } = e.detail;
      this.setMasterVolume(volume);
    });
  }

  /**
   * Apply a preset configuration object.
   * Expected shape: { sounds: { [id]: { volume, distance, frequency } }, disc?: string }
   */
  async _loadPreset(preset) {
    // Stop everything first
    for (const id of [...this._active.keys()]) {
      this.stopSound(id);
    }
    if (this._currentDisc) this.stopDisc();

    if (preset.sounds) {
      for (const [id, cfg] of Object.entries(preset.sounds)) {
        await this.playSound(id, {
          volume: cfg.volume ?? 0.7,
          distance: cfg.distance ?? 0,
          frequency: cfg.frequency ?? 0,
        });
        this._syncActiveState(id, true, cfg);
      }
    }

    if (preset.disc) {
      await this.playDisc(preset.disc);
    }
  }

  /** Sync window.CozyScape.state.activeSounds */
  _syncActiveState(id, active, cfg = {}) {
    if (!window.CozyScape?.state) return;
    if (active) {
      window.CozyScape.state.activeSounds[id] = {
        volume: cfg.volume ?? 0.7,
        distance: cfg.distance ?? 0,
        frequency: cfg.frequency ?? 0,
        active: true,
      };
    } else {
      delete window.CozyScape.state.activeSounds[id];
    }
  }

  _updateActiveState(id, prop, value) {
    if (!window.CozyScape?.state?.activeSounds?.[id]) return;
    window.CozyScape.state.activeSounds[id][prop] = value;
  }

  // ── Placeholder Tone Generator ──────────────────────────────────────────
  // Generates distinct recognizable AudioBuffers so the site works without
  // external audio files.

  /**
   * @param {string} id  Sound id from SOUND_REGISTRY
   * @returns {AudioBuffer}
   */
  _generatePlaceholder(id) {
    const sr = this.ctx.sampleRate;

    switch (id) {
      case 'campfire': return this._genCampfire(sr);
      case 'rain': return this._genRain(sr);
      case 'wind': return this._genWind(sr);
      case 'river': return this._genRiver(sr);
      case 'insects': return this._genInsects(sr);
      case 'thunder': return this._genThunder(sr);
      case 'owl': return this._genOwl(sr);
      case 'birds': return this._genBirds(sr);
      case 'disc1':
      case 'disc2':
      case 'disc3':
      case 'disc4': return this._genDisc(id, sr);
      default: return this._genWhiteNoise(sr, 2);
    }
  }

  // ── Individual sound generators ─────────────────────────────────────────

  /** Campfire: brownish noise with crackle bursts */
  _genCampfire(sr) {
    const dur = 6;
    const buf = this.ctx.createBuffer(2, sr * dur, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        // Brown noise (integrated white noise)
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.5;

        // Add occasional crackle pops
        if (Math.random() < 0.0005) {
          const popLen = Math.min(Math.floor(Math.random() * sr * 0.01), data.length - i);
          for (let j = 0; j < popLen && (i + j) < data.length; j++) {
            data[i + j] += (Math.random() * 2 - 1) * 0.6 * (1 - j / popLen);
          }
        }
      }
      // Gentle low-pass via neighbour averaging (3 passes for warmth)
      for (let pass = 0; pass < 3; pass++) {
        for (let i = 1; i < data.length; i++) {
          data[i] = data[i] * 0.4 + data[i - 1] * 0.6;
        }
      }
    }
    return buf;
  }

  /** Rain: pink noise with subtle amplitude modulation */
  _genRain(sr) {
    const dur = 8;
    const buf = this.ctx.createBuffer(2, sr * dur, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      // Pink noise via Voss-McCartney approximation (7 octaves)
      const octaves = 7;
      const values = new Float32Array(octaves).fill(0);
      let running = 0;
      for (let i = 0; i < data.length; i++) {
        // Determine which octave(s) to update
        for (let o = 0; o < octaves; o++) {
          if (i % (1 << o) === 0) {
            running -= values[o];
            values[o] = Math.random() * 2 - 1;
            running += values[o];
          }
        }
        // Slow AM for realism (2-3 Hz modulation)
        const mod = 0.85 + 0.15 * Math.sin(2 * Math.PI * (2.5 + ch * 0.3) * i / sr);
        data[i] = (running / octaves) * 0.5 * mod;
      }
    }
    return buf;
  }

  /** Wind: very low-pass filtered noise with slow LFO */
  _genWind(sr) {
    const dur = 10;
    const buf = this.ctx.createBuffer(2, sr * dur, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        // Very heavy low-pass: only 1% new sample
        last = last * 0.99 + white * 0.01;
        // Slow LFO modulating volume (0.15 Hz cycle)
        const lfo = 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.15 * i / sr + ch * Math.PI * 0.5);
        data[i] = last * 15 * lfo;
      }
    }
    return buf;
  }

  /** River: filtered noise, slightly brighter than rain with a gentle gurgle */
  _genRiver(sr) {
    const dur = 8;
    const buf = this.ctx.createBuffer(2, sr * dur, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let b0 = 0, b1 = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        // Two-pole low-pass (slightly brighter than wind)
        b0 = b0 * 0.95 + white * 0.05;
        b1 = b1 * 0.90 + b0 * 0.10;
        // Subtle gurgle modulation at ~3.7 Hz
        const gurgle = 0.8 + 0.2 * Math.sin(2 * Math.PI * 3.7 * i / sr + ch);
        data[i] = b1 * 8 * gurgle;
      }
    }
    return buf;
  }

  /** Insects: high-frequency oscillator with amplitude modulation (crickets) */
  _genInsects(sr) {
    const dur = 6;
    const buf = this.ctx.createBuffer(2, sr * dur, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      // Multiple "cricket" voices at slightly different frequencies
      const voices = [
        { freq: 4200 + ch * 100, amFreq: 14, amDepth: 0.9, vol: 0.15 },
        { freq: 4800 + ch * 80, amFreq: 11, amDepth: 0.85, vol: 0.12 },
        { freq: 3600 + ch * 60, amFreq: 18, amDepth: 0.95, vol: 0.10 },
      ];
      for (let i = 0; i < data.length; i++) {
        const t = i / sr;
        let sample = 0;
        for (const v of voices) {
          const carrier = Math.sin(2 * Math.PI * v.freq * t);
          const am = (1 - v.amDepth) + v.amDepth * Math.max(0, Math.sin(2 * Math.PI * v.amFreq * t));
          sample += carrier * am * v.vol;
        }
        data[i] = sample;
      }
    }
    return buf;
  }

  /** Thunder: noise burst with sharp attack, long decay, and low-pass sweep */
  _genThunder(sr) {
    const dur = 4;
    const buf = this.ctx.createBuffer(2, sr * dur, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < data.length; i++) {
        const t = i / sr;
        // Sharp attack (0-0.05s), long exponential decay
        let env;
        if (t < 0.05) {
          env = t / 0.05;                     // ramp up
        } else {
          env = Math.exp(-1.8 * (t - 0.05));  // decay
        }
        // Low rumble
        const white = Math.random() * 2 - 1;
        data[i] = white * env * 0.9;
      }
      // Heavy low-pass (makes it rumbly) — 5 passes
      for (let pass = 0; pass < 5; pass++) {
        for (let i = 1; i < data.length; i++) {
          data[i] = data[i] * 0.25 + data[i - 1] * 0.75;
        }
      }
      // Boost
      for (let i = 0; i < data.length; i++) {
        data[i] *= 5;
      }
    }
    return buf;
  }

  /** Owl: two descending sine tones — classic "hoo-HOO" pattern */
  _genOwl(sr) {
    const dur = 1.8;
    const buf = this.ctx.createBuffer(1, sr * dur, sr);
    const data = buf.getChannelData(0);

    // First hoot: 0.0–0.5s, ~480 Hz → 420 Hz
    // Second hoot: 0.6–1.3s, ~520 Hz → 380 Hz (louder, lower)
    const hoots = [
      { start: 0.0, end: 0.5, f0: 480, f1: 420, vol: 0.35 },
      { start: 0.65, end: 1.4, f0: 520, f1: 380, vol: 0.5 },
    ];

    for (const h of hoots) {
      const startSamp = Math.floor(h.start * sr);
      const endSamp = Math.min(Math.floor(h.end * sr), data.length);
      const len = endSamp - startSamp;
      let phase = 0;
      for (let i = startSamp; i < endSamp; i++) {
        const t = (i - startSamp) / len; // 0-1 through this hoot
        const freq = h.f0 + (h.f1 - h.f0) * t;
        phase += (2 * Math.PI * freq) / sr;
        // Smooth envelope: sine window
        const env = Math.sin(Math.PI * t);
        data[i] += Math.sin(phase) * env * h.vol;
      }
    }

    return buf;
  }

  /** Birds: rapid sine chirps with frequency variation */
  _genBirds(sr) {
    const dur = 2;
    const buf = this.ctx.createBuffer(1, sr * dur, sr);
    const data = buf.getChannelData(0);

    // Generate several short chirps at random positions
    const chirpCount = 6 + Math.floor(Math.random() * 4);
    for (let c = 0; c < chirpCount; c++) {
      const startTime = (c / chirpCount) * dur * 0.85;
      const chirpDur = 0.06 + Math.random() * 0.1;   // 60–160 ms
      const startSamp = Math.floor(startTime * sr);
      const chirpSamps = Math.floor(chirpDur * sr);
      const baseFreq = 1800 + Math.random() * 2500;   // 1800–4300 Hz
      const sweep = (Math.random() - 0.3) * 2000;     // sweep up or down

      let phase = 0;
      for (let i = 0; i < chirpSamps && (startSamp + i) < data.length; i++) {
        const t = i / chirpSamps;
        const freq = baseFreq + sweep * t;
        phase += (2 * Math.PI * freq) / sr;
        const env = Math.sin(Math.PI * t);
        data[startSamp + i] += Math.sin(phase) * env * 0.35;
      }
    }

    return buf;
  }

  /** Music disc: pleasant pentatonic melody using oscillators */
  _genDisc(discId, sr) {
    const melody = DISC_MELODIES[discId];
    const bpm = DISC_BPM[discId];
    if (!melody || !bpm) return this._genWhiteNoise(sr, 10);

    const beatSec = 60 / bpm;
    // Calculate total duration
    const totalBeats = melody.reduce((sum, n) => sum + n.b, 0);
    const dur = totalBeats * beatSec + 1; // +1s for tail
    const buf = this.ctx.createBuffer(2, Math.ceil(sr * dur), sr);

    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let offset = 0; // in samples

      for (const note of melody) {
        const noteDurSec = note.b * beatSec;
        const noteSamps = Math.floor(noteDurSec * sr);

        if (note.n >= 0 && note.n < PENTA.length) {
          const freq = PENTA[note.n];
          // Slight stereo detuning for warmth
          const detune = ch === 0 ? 0 : 0.5;
          let phase1 = 0;
          let phase2 = 0;

          for (let i = 0; i < noteSamps && (offset + i) < data.length; i++) {
            const t = i / noteSamps;  // 0-1 within this note
            // ADSR-ish envelope: attack 8%, sustain, release 30%
            let env;
            if (t < 0.08) {
              env = t / 0.08;
            } else if (t > 0.7) {
              env = (1 - t) / 0.3;
            } else {
              env = 1;
            }
            // Smooth the envelope
            env = env * env * (3 - 2 * env); // smoothstep

            // Sine + gentle triangle-ish 2nd harmonic
            phase1 += (2 * Math.PI * (freq + detune)) / sr;
            phase2 += (2 * Math.PI * (freq + detune) * 2) / sr;
            const sample = Math.sin(phase1) * 0.35 + Math.sin(phase2) * 0.08;

            data[offset + i] += sample * env * 0.45;
          }
        }
        // else: rest — leave silence

        offset += noteSamps;
      }
    }

    return buf;
  }

  /** Fallback: plain white noise */
  _genWhiteNoise(sr, durSec) {
    const buf = this.ctx.createBuffer(1, sr * durSec, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.3;
    }
    return buf;
  }
}

// ─── Instantiate & Export ───────────────────────────────────────────────────

const audioEngine = new AudioEngine();

// Global namespace
window.CozyScape = window.CozyScape || {};
window.CozyScape.audioEngine = audioEngine;
window.CozyScape.state = window.CozyScape.state || {
  theme: 'night',
  activeSounds: {},
  currentDisc: null,
  timerEnd: null,
};

export { audioEngine };
export default audioEngine;
