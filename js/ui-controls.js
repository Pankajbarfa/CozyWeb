/**
 * CozyScape — UI Controls Module
 * Handles all user interactions: dock tiles, control panel, theme toggle,
 * sleep timer, presets, disc selector, and keyboard shortcuts.
 */

import { emit, on, saveState, loadState, formatTime, debounce } from './utils.js';

// ── Preset Definitions ─────────────────────────────────────────────────────────

const PRESETS = {
  'rainy-night': {
    name: '🌧️ Rainy Night',
    sounds: {
      campfire: { active: true, volume: 0.6, distance: 0.2, frequency: 0.5 },
      rain: { active: true, volume: 0.7, distance: 0.3, frequency: 0.6 },
      thunder: { active: true, volume: 0.4, distance: 0.6, frequency: 0.3 },
      wind: { active: true, volume: 0.3, distance: 0.4, frequency: 0.4 },
    },
    theme: 'night'
  },
  'forest-morning': {
    name: '🌲 Forest Morning',
    sounds: {
      birds: { active: true, volume: 0.7, distance: 0.3, frequency: 0.5 },
      river: { active: true, volume: 0.5, distance: 0.4, frequency: 0.5 },
      insects: { active: true, volume: 0.3, distance: 0.5, frequency: 0.4 },
    },
    theme: 'day'
  },
  'campfire-calm': {
    name: '🔥 Campfire Calm',
    sounds: {
      campfire: { active: true, volume: 0.7, distance: 0.1, frequency: 0.5 },
      river: { active: true, volume: 0.3, distance: 0.6, frequency: 0.4 },
      insects: { active: true, volume: 0.2, distance: 0.5, frequency: 0.3 },
    },
    disc: 'disc1',
    theme: 'night'
  },
  'deep-wilderness': {
    name: '🐺 Deep Wilderness',
    sounds: {
      owl: { active: true, volume: 0.5, distance: 0.5, frequency: 0.3 },
      wind: { active: true, volume: 0.4, distance: 0.3, frequency: 0.5 },
      insects: { active: true, volume: 0.5, distance: 0.3, frequency: 0.6 },
      campfire: { active: true, volume: 0.4, distance: 0.2, frequency: 0.5 },
    },
    theme: 'night'
  },
};

// ── Sound metadata (emoji + display names) ──────────────────────────────────────

const SOUND_META = {
  campfire: { emoji: '🔥', name: 'Campfire' },
  rain: { emoji: '🌧️', name: 'Rain' },
  wind: { emoji: '💨', name: 'Wind' },
  thunder: { emoji: '⛈️', name: 'Thunder' },
  owl: { emoji: '🦉', name: 'Owl' },
  insects: { emoji: '🦗', name: 'Insects' },
  river: { emoji: '🏞️', name: 'River' },
  birds: { emoji: '🐦', name: 'Birds' },
  radio: { emoji: '📻', name: 'Radio' },
};

// Dock order for keyboard shortcuts (1-8)
const DOCK_ORDER = [
  'campfire', 'rain', 'wind', 'thunder',
  'owl', 'insects', 'river', 'birds'
];

// ── UIControls Class ────────────────────────────────────────────────────────────

class UIControls {
  constructor() {
    // Cached DOM references (populated in init)
    this._els = {};

    // State
    this._currentControlSound = null;
    this._muteState = {};            // { [soundId]: { muted, prevVolume } }
    this._masterMuted = false;
    this._masterPrevVolume = 0.8;
    this._timerInterval = null;
    this._timerEndTime = null;
    this._longPressTimer = null;
    this._longPressTriggered = false;
  }

  // ── Initialization ──────────────────────────────────────────────────────────

  init() {
    this._cacheElements();
    this._bindDockEvents();
    this._bindDiscSelector();
    this._bindControlPanel();
    this._bindThemeToggle();
    this._bindTimerControls();
    this._bindPresetControls();
    this._bindMixerDrawer();
    this._bindKeyboardShortcuts();
    this._bindOutsideClicks();
    this._bindStateSync();
    this._restoreState();
    this._renderMixer();
    this._initAutoHideDock();
    this._bindFullscreen();
  }

  // ── DOM Caching ─────────────────────────────────────────────────────────────

  _cacheElements() {
    const $ = (sel) => document.querySelector(sel);
    const $$ = (sel) => document.querySelectorAll(sel);

    this._els = {
      body: document.body,
      dock: $('#sound-dock'),
      tiles: $$('.dock-tile'),
      themeToggle: $('#theme-toggle'),
      themePills: $$('.theme-pill'),
      timerBtn: $('#timer-btn'),
      timerDropdown: $('#timer-dropdown'),
      timerDisplay: $('#timer-display'),
      presetBtn: $('#preset-btn'),
      presetDropdown: $('#preset-dropdown'),
      masterVolume: $('#master-volume'),
      masterVolPct: $('#master-vol-pct'),
      mixerToggleBtn: $('#mixer-toggle-btn'),
      mixerDrawer: $('#mixer-drawer'),
      mixerCloseBtn: $('#mixer-close-btn'),
      mixerStopAll: $('#mixer-stop-all'),
      mixerList: $('#mixer-list'),
      activeCountBadge: $('#active-count-badge'),
      discSelector: $('#disc-selector'),
      discBackdrop: $('.disc-selector-backdrop'),
      discPanel: $('.disc-selector-panel'),
      discOptions: $$('.disc-option'),
      discCloseBtn: $('.disc-close-btn'),
      controlPanel: $('#control-panel'),
      cpClose: $('.cp-close'),
      cpTitle: $('#cp-sound-name'),
      cpVolume: $('#cp-volume'),
      cpFrequency: $('#cp-frequency'),
      cpDistance: $('#cp-distance'),
      cpVolVal: $('#cp-vol-val'),
      cpFreqVal: $('#cp-freq-val'),
      cpDistVal: $('#cp-dist-val'),
      cpMute: $('#cp-mute'),
      nowPlayingPill: $('#now-playing-pill'),
      nowPlayingName: $('#now-playing-name'),
      nowPlayingStop: $('#now-playing-stop'),
    };

    // Build a tile lookup map keyed by sound-id
    this._tileMap = {};
    this._els.tiles.forEach(tile => {
      const id = tile.dataset.soundId;
      if (id) this._tileMap[id] = tile;
    });
  }

  _initAutoHideDock() {
    const IDLE_MS = 4000;
    let idleTimer = null;

    const scheduleHide = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        if (this._els.dock?.matches(':hover')) {
          scheduleHide();
          return;
        }
        document.body.classList.add('dock-idle');
      }, IDLE_MS);
    };

    const wake = () => {
      document.body.classList.remove('dock-idle');
      scheduleHide();
    };

    const events = ['mousemove', 'mousedown', 'pointerdown', 'keydown', 'touchstart', 'wheel'];
    events.forEach(evt => window.addEventListener(evt, wake, { passive: true }));

    scheduleHide();
  }

  _bindFullscreen() {
    const btn = document.getElementById('fullscreen-btn');
    if (!btn) return;

    btn.addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    });
  }

  // ── Dock Tile Events (delegated) ────────────────────────────────────────────

  _bindDockEvents() {
    const dock = this._els.dock;
    if (!dock) return;

    // Click delegation
    dock.addEventListener('click', (e) => {
      // Ignore clicks on volume sliders
      if (e.target.classList.contains('tile-volume')) return;

      const tile = e.target.closest('.dock-tile');
      if (!tile) return;

      const id = tile.dataset.soundId;
      if (!id) return;

      // Radio tile → toggle disc selector
      if (id === 'radio') {
        this._toggleDiscSelector();
        return;
      }

      // Toggle sound
      this._toggleSound(id);
    });

    // Mini volume sliders — stop propagation so they don't toggle the tile
    dock.addEventListener('input', (e) => {
      if (!e.target.classList.contains('tile-volume')) return;
      e.stopPropagation();

      const tile = e.target.closest('.dock-tile');
      if (!tile) return;

      const id = tile.dataset.soundId;
      if (!id) return;

      // Only dispatch if sound is active
      if (tile.classList.contains('active')) {
        const volume = parseFloat(e.target.value);
        emit('cozy:sound:volume', { id, volume });
      }
    });

    // Prevent click bubbling from sliders
    dock.querySelectorAll('.tile-volume').forEach(slider => {
      slider.addEventListener('click', (e) => e.stopPropagation());
    });

    // Context menu (right-click) → control panel
    dock.addEventListener('contextmenu', (e) => {
      const tile = e.target.closest('.dock-tile');
      if (!tile) return;

      const id = tile.dataset.soundId;
      if (!id || id === 'radio') return;

      e.preventDefault();
      this.showControlPanel(id, tile);
    });

    // Long-press for mobile
    dock.addEventListener('touchstart', (e) => {
      const tile = e.target.closest('.dock-tile');
      if (!tile) return;
      if (e.target.classList.contains('tile-volume')) return;

      const id = tile.dataset.soundId;
      if (!id || id === 'radio') return;

      this._longPressTriggered = false;
      this._longPressTimer = setTimeout(() => {
        this._longPressTriggered = true;
        this.showControlPanel(id, tile);
      }, 500);
    }, { passive: true });

    dock.addEventListener('touchend', () => {
      clearTimeout(this._longPressTimer);
      this._longPressTimer = null;
    });

    dock.addEventListener('touchmove', () => {
      clearTimeout(this._longPressTimer);
      this._longPressTimer = null;
    });

    // Prevent click from firing after long-press
    dock.addEventListener('click', (e) => {
      if (this._longPressTriggered) {
        e.preventDefault();
        e.stopImmediatePropagation();
        this._longPressTriggered = false;
      }
    }, true);

    // Master volume
    if (this._els.masterVolume) {
      this._els.masterVolume.addEventListener('input', (e) => {
        const volume = parseFloat(e.target.value);
        if (this._els.masterVolPct) {
          this._els.masterVolPct.textContent = `${Math.round(volume * 100)}%`;
        }
        // Directly call audioEngine + emit event for any other listeners
        if (window.CozyScape?.audioEngine) {
          window.CozyScape.audioEngine.setMasterVolume(volume);
        }
        emit('cozy:master:volume', { volume });
      });
    }

    // Now-playing stop button
    if (this._els.nowPlayingStop) {
      this._els.nowPlayingStop.addEventListener('click', () => {
        emit('cozy:disc:stop', {});
      });
    }
  }

  // ── Sound Toggle ────────────────────────────────────────────────────────────

  _toggleSound(id) {
    const tile = this._tileMap[id];
    if (!tile) return;

    const isActive = tile.classList.contains('active');

    if (isActive) {
      tile.classList.remove('active');
      tile.setAttribute('aria-pressed', 'false');
      emit('cozy:sound:toggle', { id, active: false });
    } else {
      tile.classList.add('active');
      tile.setAttribute('aria-pressed', 'true');
      const volume = parseFloat(tile.querySelector('.tile-volume')?.value ?? 0.5);
      emit('cozy:sound:toggle', { id, active: true, volume });
    }

    this._persistState();
  }

  // ── Disc Selector ──────────────────────────────────────────────────────────

  _toggleDiscSelector() {
    const sel = this._els.discSelector;
    if (!sel) return;
    sel.hidden = !sel.hidden;
  }

  _bindDiscSelector() {
    const { discSelector, discBackdrop, discCloseBtn, discOptions } = this._els;

    // Disc option click
    if (discSelector) {
      discSelector.addEventListener('click', (e) => {
        const btn = e.target.closest('.disc-option');
        if (!btn) return;

        const discId = btn.dataset.discId;
        if (!discId) return;

        if (btn.classList.contains('playing')) {
          // Already playing → stop
          this._els.discOptions.forEach(opt => opt.classList.remove('playing'));
          emit('cozy:disc:stop', {});
        } else {
          // Play this disc
          this._els.discOptions.forEach(opt => opt.classList.remove('playing'));
          btn.classList.add('playing');
          emit('cozy:disc:play', { id: discId });

          // Mark radio tile active
          const radioTile = this._tileMap['radio'];
          if (radioTile) {
            radioTile.classList.add('active');
            radioTile.setAttribute('aria-pressed', 'true');
          }
        }
      });
    }

    // Backdrop click → close
    if (discBackdrop) {
      discBackdrop.addEventListener('click', () => {
        if (discSelector) discSelector.hidden = true;
      });
    }

    // Close button
    if (discCloseBtn) {
      discCloseBtn.addEventListener('click', () => {
        if (discSelector) discSelector.hidden = true;
      });
    }
  }

  // ── Floating Control Panel ──────────────────────────────────────────────────

  showControlPanel(soundId, anchorElement) {
    const panel = this._els.controlPanel;
    if (!panel) return;

    this._currentControlSound = soundId;

    // Set title
    const meta = SOUND_META[soundId] || { emoji: '🔊', name: soundId };
    if (this._els.cpTitle) {
      this._els.cpTitle.textContent = `${meta.emoji} ${meta.name}`;
    }

    // Get current sound state
    const state = window.CozyScape?.state?.activeSounds?.[soundId];
    const defaults = { volume: 0.5, frequency: 0.5, distance: 0.5 };
    const cfg = { ...defaults, ...state };

    // Set slider values & readouts
    if (this._els.cpVolume) this._els.cpVolume.value = cfg.volume;
    if (this._els.cpFrequency) this._els.cpFrequency.value = cfg.frequency;
    if (this._els.cpDistance) this._els.cpDistance.value = cfg.distance;
    this._updateControlReadouts(cfg.volume, cfg.frequency, cfg.distance);

    // Update mute button state
    const muteInfo = this._muteState[soundId];
    if (this._els.cpMute) {
      if (muteInfo?.muted) {
        this._els.cpMute.classList.add('muted');
        this._els.cpMute.textContent = '🔊 Unmute';
      } else {
        this._els.cpMute.classList.remove('muted');
        this._els.cpMute.textContent = '🔇 Mute';
      }
    }

    // Show panel (needs to be visible to measure)
    panel.hidden = false;

    // Position relative to anchor
    this._positionPanel(panel, anchorElement);
  }

  _positionPanel(panel, anchor) {
    if (!anchor) return;

    const anchorRect = anchor.getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    const pad = 8;

    // Try positioning above the anchor
    let top = anchorRect.top - panelRect.height - pad;
    let left = anchorRect.left + (anchorRect.width / 2) - (panelRect.width / 2);

    // If it overflows the top, position below instead
    if (top < pad) {
      top = anchorRect.bottom + pad;
    }

    // Clamp horizontally
    if (left < pad) left = pad;
    if (left + panelRect.width > window.innerWidth - pad) {
      left = window.innerWidth - panelRect.width - pad;
    }

    // Clamp top
    if (top < pad) top = pad;

    panel.style.position = 'fixed';
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
  }

  hideControlPanel() {
    const panel = this._els.controlPanel;
    if (panel) panel.hidden = true;
    this._currentControlSound = null;
  }

  _bindControlPanel() {
    // Close button
    if (this._els.cpClose) {
      this._els.cpClose.addEventListener('click', () => this.hideControlPanel());
    }

    // Volume slider
    if (this._els.cpVolume) {
      this._els.cpVolume.addEventListener('input', (e) => {
        if (!this._currentControlSound) return;
        const volume = parseFloat(e.target.value);
        if (this._els.cpVolVal) this._els.cpVolVal.textContent = `${Math.round(volume * 100)}%`;
        emit('cozy:sound:volume', { id: this._currentControlSound, volume });

        // Sync the dock tile's mini slider
        const tile = this._tileMap[this._currentControlSound];
        if (tile) {
          const miniSlider = tile.querySelector('.tile-volume');
          if (miniSlider) miniSlider.value = volume;
        }
      });
    }

    // Frequency slider
    if (this._els.cpFrequency) {
      this._els.cpFrequency.addEventListener('input', (e) => {
        if (!this._currentControlSound) return;
        const frequency = parseFloat(e.target.value);
        if (this._els.cpFreqVal) this._els.cpFreqVal.textContent = `${Math.round(frequency * 100)}%`;
        emit('cozy:sound:frequency', { id: this._currentControlSound, frequency });
      });
    }

    // Distance slider
    if (this._els.cpDistance) {
      this._els.cpDistance.addEventListener('input', (e) => {
        if (!this._currentControlSound) return;
        const distance = parseFloat(e.target.value);
        if (this._els.cpDistVal) {
          this._els.cpDistVal.textContent = distance < 0.33 ? 'Near' : (distance < 0.66 ? 'Mid' : 'Far');
        }
        emit('cozy:sound:distance', { id: this._currentControlSound, distance });
      });
    }

    // Mute button
    if (this._els.cpMute) {
      this._els.cpMute.addEventListener('click', () => {
        if (!this._currentControlSound) return;
        this._toggleMute(this._currentControlSound);
      });
    }
  }

  _updateControlReadouts(volume, frequency, distance) {
    if (this._els.cpVolVal) this._els.cpVolVal.textContent = `${Math.round(volume * 100)}%`;
    if (this._els.cpFreqVal) this._els.cpFreqVal.textContent = `${Math.round(frequency * 100)}%`;
    if (this._els.cpDistVal) {
      this._els.cpDistVal.textContent = distance < 0.33 ? 'Near' : (distance < 0.66 ? 'Mid' : 'Far');
    }
  }

  _toggleMute(soundId) {
    if (!this._muteState[soundId]) {
      this._muteState[soundId] = { muted: false, prevVolume: 0.5 };
    }

    const info = this._muteState[soundId];

    if (info.muted) {
      // Unmute — restore volume
      info.muted = false;
      emit('cozy:sound:volume', { id: soundId, volume: info.prevVolume });

      if (this._els.cpMute) {
        this._els.cpMute.classList.remove('muted');
        this._els.cpMute.textContent = '🔇 Mute';
      }
      if (this._els.cpVolume) {
        this._els.cpVolume.value = info.prevVolume;
      }

      // Sync mini slider
      const tile = this._tileMap[soundId];
      if (tile) {
        const miniSlider = tile.querySelector('.tile-volume');
        if (miniSlider) miniSlider.value = info.prevVolume;
      }
    } else {
      // Mute — save current volume, set to 0
      const currentVol = this._els.cpVolume
        ? parseFloat(this._els.cpVolume.value)
        : 0.5;
      info.prevVolume = currentVol;
      info.muted = true;

      emit('cozy:sound:volume', { id: soundId, volume: 0 });

      if (this._els.cpMute) {
        this._els.cpMute.classList.add('muted');
        this._els.cpMute.textContent = '🔊 Unmute';
      }
      if (this._els.cpVolume) {
        this._els.cpVolume.value = 0;
      }

      // Sync mini slider
      const tile = this._tileMap[soundId];
      if (tile) {
        const miniSlider = tile.querySelector('.tile-volume');
        if (miniSlider) miniSlider.value = 0;
      }
    }
  }

  // ── Theme Toggle ────────────────────────────────────────────────────────────

  _bindThemeToggle() {
    const btn = this._els.themeToggle;
    if (btn) {
      btn.addEventListener('click', () => {
        const current = this._els.body.dataset.theme || 'sunset';
        const order = ['night', 'sunset', 'day'];
        const next = order[(order.indexOf(current) + 1) % order.length];
        this._setTheme(next);
        this._persistState();
      });
    }

    // 3-mode atmosphere pill buttons
    this._els.themePills.forEach(pill => {
      pill.addEventListener('click', () => {
        const choice = pill.dataset.themeChoice;
        if (!choice) return;
        this._setTheme(choice);
        this._persistState();
      });
    });
  }

  _setTheme(theme) {
    const body = this._els.body;
    const btn = this._els.themeToggle;
    body.dataset.theme = theme;
    if (btn) {
      const iconMap = { night: '🌅', sunset: '☀️', day: '🌙' };
      const icon = btn.querySelector('.btn-icon');
      if (icon) icon.textContent = iconMap[theme] || '☀️';
    }
    this._els.themePills.forEach(pill => {
      pill.classList.toggle('active', pill.dataset.themeChoice === theme);
    });
    emit('cozy:theme:toggle', { theme });
  }

  // ── Sleep Timer ─────────────────────────────────────────────────────────────

  _bindTimerControls() {
    const { timerBtn, timerDropdown, timerDisplay } = this._els;

    // Toggle dropdown
    if (timerBtn) {
      timerBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._closeAllDropdowns('timer');
        if (timerDropdown) timerDropdown.classList.toggle('open');
      });
    }

    // Timer option selection (delegation)
    if (timerDropdown) {
      timerDropdown.addEventListener('click', (e) => {
        const item = e.target.closest('[data-minutes]');
        if (!item) return;

        const minutes = parseInt(item.dataset.minutes, 10);
        if (isNaN(minutes) || minutes <= 0) return;

        this._startTimer(minutes);
        timerDropdown.classList.remove('open');
      });
    }

    // Click timer display → cancel
    if (timerDisplay) {
      timerDisplay.addEventListener('click', () => {
        this._cancelTimer();
      });
    }
  }

  _startTimer(minutes) {
    // Clear any existing timer
    this._cancelTimer();

    this._timerEndTime = Date.now() + minutes * 60 * 1000;

    const display = this._els.timerDisplay;
    if (display) {
      display.hidden = false;
      display.classList.remove('timer-urgent');
    }

    this._timerInterval = setInterval(() => this._tickTimer(), 1000);
    this._tickTimer(); // Immediate first update
  }

  _tickTimer() {
    const display = this._els.timerDisplay;
    if (!display || !this._timerEndTime) return;

    const remaining = Math.max(0, this._timerEndTime - Date.now());
    const seconds = Math.ceil(remaining / 1000);

    display.textContent = formatTime(seconds);

    if (seconds <= 60) {
      display.classList.add('timer-urgent');
    }

    if (remaining <= 0) {
      emit('cozy:timer:expired', {});
      this._cancelTimer();
    }
  }

  _cancelTimer() {
    if (this._timerInterval) {
      clearInterval(this._timerInterval);
      this._timerInterval = null;
    }
    this._timerEndTime = null;

    const display = this._els.timerDisplay;
    if (display) {
      display.hidden = true;
      display.textContent = '';
      display.classList.remove('timer-urgent');
    }
  }

  // ── Presets ─────────────────────────────────────────────────────────────────

  _bindPresetControls() {
    const { presetBtn, presetDropdown } = this._els;

    if (presetBtn) {
      presetBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._closeAllDropdowns('preset');
        if (presetDropdown) presetDropdown.classList.toggle('open');
      });
    }

    if (presetDropdown) {
      presetDropdown.addEventListener('click', (e) => {
        const item = e.target.closest('[data-preset]');
        if (!item) return;

        const presetName = item.dataset.preset;
        if (!presetName) return;

        this.loadPreset(presetName);
        presetDropdown.classList.remove('open');
      });
    }
  }

  loadPreset(presetName) {
    const preset = PRESETS[presetName];
    if (!preset) return;

    // 1. Turn off all currently active sounds
    this._els.tiles.forEach(tile => {
      const id = tile.dataset.soundId;
      if (id && id !== 'radio' && tile.classList.contains('active')) {
        tile.classList.remove('active');
        tile.setAttribute('aria-pressed', 'false');
        emit('cozy:sound:toggle', { id, active: false });
      }
    });

    // 2. Stop any playing disc
    this._els.discOptions.forEach(opt => opt.classList.remove('playing'));
    emit('cozy:disc:stop', {});
    const radioTile = this._tileMap['radio'];
    if (radioTile) {
      radioTile.classList.remove('active');
      radioTile.setAttribute('aria-pressed', 'false');
    }

    // 3. Activate each sound in the preset
    for (const [soundId, config] of Object.entries(preset.sounds)) {
      const tile = this._tileMap[soundId];
      if (!tile) continue;

      tile.classList.add('active');
      tile.setAttribute('aria-pressed', 'true');

      // Set volume slider
      const miniSlider = tile.querySelector('.tile-volume');
      if (miniSlider) miniSlider.value = config.volume;

      emit('cozy:sound:toggle', {
        id: soundId,
        active: true,
        volume: config.volume,
        distance: config.distance,
        frequency: config.frequency,
      });
    }

    // 4. Set theme if specified
    if (preset.theme) {
      this._setTheme(preset.theme);
    }

    // 5. Play disc if specified
    if (preset.disc) {
      this._els.discOptions.forEach(opt => {
        if (opt.dataset.discId === preset.disc) {
          opt.classList.add('playing');
        }
      });
      emit('cozy:disc:play', { id: preset.disc });

      if (radioTile) {
        radioTile.classList.add('active');
        radioTile.setAttribute('aria-pressed', 'true');
      }
    }

    // 6. Dispatch preset loaded event
    emit('cozy:preset:load', { preset: { name: presetName, ...preset } });

    this._persistState();
  }

  // ── Keyboard Shortcuts ──────────────────────────────────────────────────────

  _bindKeyboardShortcuts() {
    document.addEventListener('keydown', (e) => {
      // Ignore when typing in inputs/textareas
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      const key = e.key.toLowerCase();

      // Number keys 1-9, 0 → toggle sounds in dock order
      if (/^[0-9]$/.test(e.key) && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        const index = e.key === '0' ? 9 : parseInt(e.key, 10) - 1;
        const soundId = DOCK_ORDER[index];
        if (soundId) this._toggleSound(soundId);
        return;
      }

      switch (key) {
        case 'm':
          // Master mute toggle
          e.preventDefault();
          this._toggleMasterMute();
          break;

        case ' ':
          // Space: play/pause disc
          e.preventDefault();
          this._toggleDiscPlayback();
          break;

        case 't':
          // Theme toggle
          e.preventDefault();
          if (this._els.themeToggle) this._els.themeToggle.click();
          break;

        case 'escape':
          // Close all open panels/dropdowns
          e.preventDefault();
          this._closeAllDropdowns();
          this.hideControlPanel();
          if (this._els.discSelector) this._els.discSelector.hidden = true;
          break;
      }
    });
  }

  _toggleMasterMute() {
    const slider = this._els.masterVolume;
    if (!slider) return;

    if (this._masterMuted) {
      // Unmute
      slider.value = this._masterPrevVolume;
      emit('cozy:master:volume', { volume: this._masterPrevVolume });
      this._masterMuted = false;
    } else {
      // Mute
      this._masterPrevVolume = parseFloat(slider.value) || 0.8;
      slider.value = 0;
      emit('cozy:master:volume', { volume: 0 });
      this._masterMuted = true;
    }
  }

  _toggleDiscPlayback() {
    // Find currently playing disc
    let playing = null;
    this._els.discOptions.forEach(opt => {
      if (opt.classList.contains('playing')) playing = opt;
    });

    if (playing) {
      // Stop it
      playing.classList.remove('playing');
      emit('cozy:disc:stop', {});
    } else {
      // Play first disc if none was playing
      const first = this._els.discOptions[0];
      if (first) {
        first.classList.add('playing');
        emit('cozy:disc:play', { id: first.dataset.discId });
      }
    }
  }

  // ── Outside Click ───────────────────────────────────────────────────────────

  _bindOutsideClicks() {
    document.addEventListener('click', (e) => {
      // Close dropdowns
      const { timerBtn, timerDropdown, presetBtn, presetDropdown, controlPanel } = this._els;

      if (timerDropdown?.classList.contains('open')) {
        if (!timerBtn?.contains(e.target) && !timerDropdown.contains(e.target)) {
          timerDropdown.classList.remove('open');
        }
      }

      if (presetDropdown?.classList.contains('open')) {
        if (!presetBtn?.contains(e.target) && !presetDropdown.contains(e.target)) {
          presetDropdown.classList.remove('open');
        }
      }

      // Close control panel
      if (controlPanel && !controlPanel.hidden) {
        if (!controlPanel.contains(e.target) && !e.target.closest('.dock-tile')) {
          this.hideControlPanel();
        }
      }
    });
  }

  _closeAllDropdowns(except) {
    const { timerDropdown, presetDropdown } = this._els;
    if (except !== 'timer' && timerDropdown) timerDropdown.classList.remove('open');
    if (except !== 'preset' && presetDropdown) presetDropdown.classList.remove('open');
  }

  // ── Sound Mixer Studio Drawer ───────────────────────────────────────────────

  _bindMixerDrawer() {
    const { mixerToggleBtn, mixerDrawer, mixerCloseBtn, mixerStopAll } = this._els;

    if (mixerToggleBtn && mixerDrawer) {
      mixerToggleBtn.addEventListener('click', () => {
        const opening = mixerDrawer.hidden;
        mixerDrawer.hidden = !opening;
        mixerToggleBtn.setAttribute('aria-expanded', String(opening));
        if (opening) this._renderMixer();
      });
    }

    if (mixerCloseBtn && mixerDrawer) {
      mixerCloseBtn.addEventListener('click', () => {
        mixerDrawer.hidden = true;
        mixerToggleBtn?.setAttribute('aria-expanded', 'false');
      });
    }

    if (mixerStopAll) {
      mixerStopAll.addEventListener('click', () => {
        this._els.tiles.forEach(tile => {
          const id = tile.dataset.soundId;
          if (id && id !== 'radio' && tile.classList.contains('active')) {
            this._toggleSound(id);
          }
        });
        emit('cozy:disc:stop', {});
        this._renderMixer();
      });
    }
  }

  _renderMixer() {
    const list = this._els.mixerList;
    const badge = this._els.activeCountBadge;
    const activeSounds = window.CozyScape?.state?.activeSounds || {};
    const ids = Object.keys(activeSounds).filter(id => activeSounds[id]?.active);

    if (badge) {
      badge.textContent = String(ids.length);
      badge.hidden = ids.length === 0;
    }

    if (!list) return;

    if (ids.length === 0) {
      list.innerHTML = `
        <div class="mixer-empty">
          <i data-lucide="headphones" class="icon-lg"></i>
          <p>No active sounds yet.<br>Click any sound tile below to start mixing.</p>
        </div>
      `;
      window.lucide?.createIcons?.();
      return;
    }

    list.innerHTML = ids.map(id => {
      const meta = SOUND_META[id] || { name: id };
      const cfg = activeSounds[id] || { volume: 0.7, frequency: 0.5, distance: 0.3 };
      const distLabel = cfg.distance < 0.33 ? 'Near' : (cfg.distance < 0.66 ? 'Mid' : 'Far');
      return `
        <div class="mixer-card" data-mixer-id="${id}">
          <div class="mixer-card-top">
            <span class="mixer-card-title">${meta.emoji || ''} ${meta.name}</span>
            <button class="mixer-card-remove" title="Turn off ${meta.name}" aria-label="Turn off ${meta.name}">
              <i data-lucide="x" class="icon-xs"></i>
            </button>
          </div>
          <div class="mixer-slider-row">
            <span>Volume</span>
            <input type="range" class="mx-vol" min="0" max="1" step="0.01" value="${cfg.volume ?? 0.7}">
            <span class="mixer-val mx-vol-val">${Math.round((cfg.volume ?? 0.7) * 100)}%</span>
          </div>
          <div class="mixer-slider-row">
            <span>Freq</span>
            <input type="range" class="mx-freq" min="0" max="1" step="0.01" value="${cfg.frequency ?? 0.5}">
            <span class="mixer-val mx-freq-val">${Math.round((cfg.frequency ?? 0.5) * 100)}%</span>
          </div>
          <div class="mixer-slider-row">
            <span>Distance</span>
            <input type="range" class="mx-dist" min="0" max="1" step="0.01" value="${cfg.distance ?? 0.3}">
            <span class="mixer-val mx-dist-val">${distLabel}</span>
          </div>
        </div>
      `;
    }).join('');

    list.querySelectorAll('.mixer-card').forEach(card => {
      const id = card.dataset.mixerId;
      card.querySelector('.mixer-card-remove')?.addEventListener('click', () => {
        this._toggleSound(id);
      });
      card.querySelector('.mx-vol')?.addEventListener('input', (e) => {
        const volume = parseFloat(e.target.value);
        card.querySelector('.mx-vol-val').textContent = `${Math.round(volume * 100)}%`;
        const mini = this._tileMap[id]?.querySelector('.tile-volume');
        if (mini) mini.value = volume;
        emit('cozy:sound:volume', { id, volume });
      });
      card.querySelector('.mx-freq')?.addEventListener('input', (e) => {
        const frequency = parseFloat(e.target.value);
        card.querySelector('.mx-freq-val').textContent = `${Math.round(frequency * 100)}%`;
        emit('cozy:sound:frequency', { id, frequency });
      });
      card.querySelector('.mx-dist')?.addEventListener('input', (e) => {
        const distance = parseFloat(e.target.value);
        card.querySelector('.mx-dist-val').textContent = distance < 0.33 ? 'Near' : (distance < 0.66 ? 'Mid' : 'Far');
        emit('cozy:sound:distance', { id, distance });
      });
    });

    window.lucide?.createIcons?.();
  }

  // ── State Sync (listen for external events) ────────────────────────────────

  _bindStateSync() {
    on('cozy:sound:toggle', (detail) => {
      const { id, active } = detail;
      const tile = this._tileMap[id];
      if (!tile) return;
      if (active) {
        tile.classList.add('active');
        tile.setAttribute('aria-pressed', 'true');
      } else {
        tile.classList.remove('active');
        tile.setAttribute('aria-pressed', 'false');
      }
      this._renderMixer();
    });

    on('cozy:disc:play', (detail) => {
      let trackName = detail.id;
      this._els.discOptions.forEach(opt => {
        const match = opt.dataset.discId === detail.id;
        opt.classList.toggle('playing', match);
        if (match) {
          const nameEl = opt.querySelector('.disc-name');
          if (nameEl) trackName = nameEl.textContent;
        }
      });
      const radioTile = this._tileMap['radio'];
      if (radioTile) {
        radioTile.classList.add('active');
        radioTile.setAttribute('aria-pressed', 'true');
      }
      if (this._els.nowPlayingPill && this._els.nowPlayingName) {
        this._els.nowPlayingName.textContent = trackName;
        this._els.nowPlayingPill.hidden = false;
      }
    });

    on('cozy:disc:stop', () => {
      this._els.discOptions.forEach(opt => opt.classList.remove('playing', 'loading'));
      const radioTile = this._tileMap['radio'];
      if (radioTile) {
        radioTile.classList.remove('active', 'loading');
        radioTile.setAttribute('aria-pressed', 'false');
        radioTile.removeAttribute('aria-busy');
      }
      if (this._els.nowPlayingPill) {
        this._els.nowPlayingPill.classList.remove('loading');
        const label = this._els.nowPlayingPill.querySelector('.now-playing-label');
        if (label) label.textContent = 'Playing:';
        this._els.nowPlayingPill.hidden = true;
      }
    });

    on('cozy:sound:loading', (detail) => {
      const { id, loading } = detail || {};
      if (!id) return;

      if (id.startsWith('disc')) {
        this._els.discOptions.forEach(opt => {
          if (opt.dataset.discId === id) {
            opt.classList.toggle('loading', !!loading);
          } else if (loading) {
            opt.classList.remove('loading');
          }
        });
        const radioTile = this._tileMap['radio'];
        if (radioTile) {
          radioTile.classList.toggle('loading', !!loading);
          radioTile.setAttribute('aria-busy', String(!!loading));
        }
        if (this._els.nowPlayingPill) {
          this._els.nowPlayingPill.classList.toggle('loading', !!loading);
          const label = this._els.nowPlayingPill.querySelector('.now-playing-label');
          if (label) label.textContent = loading ? 'Buffering:' : 'Playing:';
        }
        return;
      }

      const tile = this._tileMap[id];
      if (tile) {
        tile.classList.toggle('loading', !!loading);
        tile.setAttribute('aria-busy', String(!!loading));
      }
    });

    on('cozy:theme:toggle', (detail) => {
      const btn = this._els.themeToggle;
      if (btn) {
        const iconMap = { night: '🌅', sunset: '☀️', day: '🌙' };
        const icon = btn.querySelector('.btn-icon');
        if (icon) icon.textContent = iconMap[detail.theme] || '☀️';
      }
      this._els.themePills.forEach(pill => {
        pill.classList.toggle('active', pill.dataset.themeChoice === detail.theme);
      });
    });
  }

  // ── State Persistence ───────────────────────────────────────────────────────

  _persistState() {
    const activeSounds = {};
    this._els.tiles.forEach(tile => {
      const id = tile.dataset.soundId;
      if (!id || id === 'radio') return;
      if (tile.classList.contains('active')) {
        const vol = parseFloat(tile.querySelector('.tile-volume')?.value ?? 0.5);
        activeSounds[id] = { volume: vol };
      }
    });

    const theme = this._els.body.dataset.theme || 'night';
    const masterVol = parseFloat(this._els.masterVolume?.value ?? 0.8);

    saveState({
      activeSounds,
      theme,
      masterVolume: masterVol,
    });
  }

  _restoreState() {
    const saved = loadState();
    if (!saved) return;

    // Restore theme
    if (saved.theme) {
      this._setTheme(saved.theme);
    }

    // Restore master volume
    if (saved.masterVolume != null && this._els.masterVolume) {
      this._els.masterVolume.value = saved.masterVolume;
    }

    // Restore active sounds
    if (saved.activeSounds) {
      for (const [id, cfg] of Object.entries(saved.activeSounds)) {
        const tile = this._tileMap[id];
        if (!tile) continue;

        tile.classList.add('active');
        tile.setAttribute('aria-pressed', 'true');

        if (cfg.volume != null) {
          const miniSlider = tile.querySelector('.tile-volume');
          if (miniSlider) miniSlider.value = cfg.volume;
        }

        emit('cozy:sound:toggle', {
          id,
          active: true,
          volume: cfg.volume ?? 0.5,
        });
      }
    }
  }
}

// ── Export ───────────────────────────────────────────────────────────────────────

const uiControls = new UIControls();
window.CozyScape = window.CozyScape || {};
window.CozyScape.uiControls = uiControls;

export { uiControls };
export default uiControls;
