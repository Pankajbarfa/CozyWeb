// ─── CozyScape · Main Application Entry Point ────────────────────────────────
// Glue layer: initialises every module, wires custom events, and manages the
// global CozyScape state object.  This file should stay thin — all heavy
// lifting lives in the individual modules.
// ──────────────────────────────────────────────────────────────────────────────

import { audioEngine } from './audio-engine.js';
import { sceneRenderer } from './scene-renderer.js';
import { uiControls } from './ui-controls.js';
import { on, emit, loadState, saveState, decodeHashToState, debounce } from './utils.js';

// ── Sound & Disc ID constants ────────────────────────────────────────────────

const SOUND_IDS = [
  'campfire', 'rain', 'wind', 'thunder',
  'owl', 'insects', 'river', 'birds',
];

const DISC_IDS = ['disc1', 'disc2', 'disc3', 'disc4', 'disc5', 'disc6', 'disc7', 'disc8'];

// ── Bootstrap ────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', async () => {

  // 1. ── Expose global namespace ──────────────────────────────────────────────

  window.CozyScape = {
    audioEngine,
    sceneRenderer,
    uiControls,
    state: {
      theme: 'sunset',
      activeSounds: {},
      currentDisc: null,
      timerEnd: null,
    },
  };

  const state = window.CozyScape.state;

  // ── Master active dot ──────────────────────────────────────────────────────

  const masterDot = document.getElementById('master-dot');

  function updateMasterDot() {
    if (!masterDot) return;
    const hasActive = Object.keys(state.activeSounds).length > 0 || state.currentDisc;
    masterDot.classList.toggle('inactive', !hasActive);
  }

  // 2. ── Direct initialisation (unlock AudioContext on first user gesture) ──

  const unlockAudio = () => {
    if (audioEngine.ctx?.state === 'suspended') {
      audioEngine.ctx.resume().catch(() => { });
    }
  };
  document.addEventListener('pointerdown', unlockAudio, { once: true, capture: true });
  document.addEventListener('keydown', unlockAudio, { once: true, capture: true });

  try {
    sceneRenderer.init(document.getElementById('scene-canvas'));
  } catch (err) {
    console.error('Scene renderer failed to initialise:', err);
  }

  try {
    uiControls.init();
  } catch (err) {
    console.error('UI controls failed to initialise:', err);
  }

  // ── State restoration ────────────────────────────────────────────────────

  function restoreState() {
    const hashState = decodeHashToState(window.location.hash);
    const savedState = hashState || loadState();
    if (!savedState) return;

    // Apply theme
    if (savedState.theme) {
      state.theme = savedState.theme;
      sceneRenderer.setTheme(state.theme);
    }

    // Reactivate sounds
    for (const [id, cfg] of Object.entries(savedState.activeSounds || {})) {
      if (cfg.active) {
        emit('cozy:sound:toggle', { id, active: true, ...cfg });
      }
    }

    // Reactivate disc
    if (savedState.currentDisc) {
      emit('cozy:disc:play', { id: savedState.currentDisc });
    }
  }

  // ── Persist state on meaningful changes (debounced) ──────────────────────

  const persistState = debounce(() => saveState(state), 500);

  // 3. ── Wire up custom events ────────────────────────────────────────────────

  // ·· Sound toggle ··
  on('cozy:sound:toggle', ({ id, active, volume, distance, frequency }) => {
    if (active) {
      audioEngine.playSound(id, {
        loop: true,
        volume: volume ?? 0.5,
        distance: distance ?? 0.3,
        frequency: frequency ?? 0.5,
      });
      sceneRenderer.activateElement(id);

      state.activeSounds[id] = {
        active: true,
        volume: volume ?? 0.5,
        distance: distance ?? 0.3,
        frequency: frequency ?? 0.5,
      };
    } else {
      audioEngine.stopSound(id);
      sceneRenderer.deactivateElement(id);
      delete state.activeSounds[id];
    }
    updateMasterDot();
    persistState();
  });

  // ·· Sound parameter changes ··
  on('cozy:sound:volume', ({ id, volume }) => {
    audioEngine.setVolume(id, volume);
    if (state.activeSounds[id]) state.activeSounds[id].volume = volume;
    persistState();
  });

  on('cozy:sound:distance', ({ id, distance }) => {
    audioEngine.setDistance(id, distance);
    if (state.activeSounds[id]) state.activeSounds[id].distance = distance;
    persistState();
  });

  on('cozy:sound:frequency', ({ id, frequency }) => {
    audioEngine.setFrequency(id, frequency);
    sceneRenderer.setElementFrequency?.(id, frequency);
    if (state.activeSounds[id]) state.activeSounds[id].frequency = frequency;
    persistState();
  });

  // ·· Disc playback ··
  on('cozy:disc:play', ({ id }) => {
    audioEngine.playDisc(id);
    sceneRenderer.activateElement('radio');
    state.currentDisc = id;
    updateMasterDot();
    persistState();
  });

  on('cozy:disc:stop', () => {
    audioEngine.stopDisc();
    sceneRenderer.deactivateElement('radio');
    state.currentDisc = null;
    updateMasterDot();
    persistState();
  });

  // ·· Theme ··
  on('cozy:theme:toggle', ({ theme }) => {
    sceneRenderer.setTheme(theme);
    state.theme = theme;
    persistState();
  });

  // ·· Sleep timer expired ··
  on('cozy:timer:expired', () => {
    const FADE_MS = 30_000; // 30-second fade-out

    audioEngine.fadeOutAll(FADE_MS);

    setTimeout(() => {
      // Deactivate all scene elements after fade completes
      for (const id of Object.keys(state.activeSounds)) {
        sceneRenderer.deactivateElement(id);
      }
      sceneRenderer.deactivateElement('radio');

      state.activeSounds = {};
      state.currentDisc = null;
      state.timerEnd = null;
      updateMasterDot();
      persistState();
    }, FADE_MS);
  });

  // ·· Preset loading ··
  on('cozy:preset:load', ({ preset }) => {
    if (!preset) return;

    // Stop everything first
    for (const id of Object.keys(state.activeSounds)) {
      audioEngine.stopSound(id);
      sceneRenderer.deactivateElement(id);
    }
    if (state.currentDisc) {
      audioEngine.stopDisc();
      sceneRenderer.deactivateElement('radio');
    }

    state.activeSounds = {};
    state.currentDisc = null;

    // Apply preset
    if (preset.theme) {
      emit('cozy:theme:toggle', { theme: preset.theme });
    }

    for (const [id, cfg] of Object.entries(preset.sounds || {})) {
      emit('cozy:sound:toggle', { id, active: true, ...cfg });
    }

    if (preset.disc) {
      emit('cozy:disc:play', { id: preset.disc });
    }
  });

  // 4. ── Canvas click → element hit-testing ───────────────────────────────────

  const canvas = document.getElementById('scene-canvas');
  if (canvas) {
    canvas.addEventListener('click', (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      // Check each sound element for a hit
      for (const id of SOUND_IDS) {
        const bounds = sceneRenderer.getElementBounds(id);
        if (
          bounds &&
          x >= bounds.x && x <= bounds.x + bounds.w &&
          y >= bounds.y && y <= bounds.y + bounds.h
        ) {
          const isActive = !!state.activeSounds[id]?.active;
          emit('cozy:sound:toggle', { id, active: !isActive });
          return; // first hit wins
        }
      }

      // Check radio / disc selector
      const radioBounds = sceneRenderer.getElementBounds('radio');
      if (
        radioBounds &&
        x >= radioBounds.x && x <= radioBounds.x + radioBounds.w &&
        y >= radioBounds.y && y <= radioBounds.y + radioBounds.h
      ) {
        // Toggle disc selector modal
        const discSel = document.getElementById('disc-selector');
        if (discSel) {
          discSel.hidden = !discSel.hidden;
        }
        return;
      }
    });
  }

  // 5. ── Window resize ────────────────────────────────────────────────────────

  window.addEventListener('resize', debounce(() => {
    sceneRenderer.resize();
  }, 150));

  // 6. ── Visibility change — throttle rendering when tab is hidden ────────────

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      sceneRenderer.setTargetFPS?.(4);
    } else {
      sceneRenderer.setTargetFPS?.(60);
    }
  });

  // 7. ── Init audio engine and restore saved state ──────────────────────────

  try {
    await audioEngine.init();
    audioEngine.prefetchCoreSounds();
  } catch (err) {
    console.error('Audio engine failed to initialise:', err);
  }
  restoreState();
});
