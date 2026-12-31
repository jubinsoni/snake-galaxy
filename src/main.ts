import { RetroSynth } from './audio/synth';
import { SnakeEngine } from './game/engine';
import { attachInputController } from './input/controller';
import { createPlayablesBridge } from './playables/ytBridge';
import { HudRenderer } from './render/hudRenderer';
import { SceneRenderer } from './render/sceneRenderer';

function bootstrap(): void {
  const root = document.getElementById('game-root');
  const fallback = document.getElementById('webgl-fallback');
  if (!root) return;

  const bridge = createPlayablesBridge();
  const synth = new RetroSynth();
  synth.setAudioEnabled(bridge.isAudioEnabled());

  let sdkPaused = false;
  let contextLostPaused = false;
  let userMuted = false;
  let lastTimestamp = performance.now();
  let boostWaveCooldown = 0;

  const isRuntimePaused = () => sdkPaused || contextLostPaused;
  const isAudioEffectivelyEnabled = () => bridge.isAudioEnabled() && !userMuted;

  const syncAudioGate = () => {
    const paused = isRuntimePaused() || engine.phase === 'paused';
    synth.setPaused(paused);
    synth.setAudioEnabled(isAudioEffectivelyEnabled());
  };

  const sceneRenderer = new SceneRenderer(
    root,
    () => {
      contextLostPaused = true;
      if (engine.phase === 'playing') {
        engine.setPaused(true);
      }
      syncAudioGate();
    },
    () => {
      contextLostPaused = false;
      lastTimestamp = performance.now();
      if (!sdkPaused) {
        if (engine.phase === 'paused') {
          engine.setPaused(false);
        }
      }
      syncAudioGate();
    }
  );

  if (!sceneRenderer.renderer && fallback) {
    fallback.style.display = 'flex';
  }

  const hudRenderer = new HudRenderer(root);

  const engine = new SnakeEngine({
    onTurn: () => synth.playTurn(),
    onCrystal: (comboStep) => synth.playCrystal(comboStep),
    onPathComplete: (mult) => synth.playPathComplete(mult),
    onLetterPickup: () => synth.playLetterPickup(),
    onRoomTransition: () => synth.playRoomTransition(),
    onPowerUp: () => synth.playPowerUp(),
    onShieldBreak: () => synth.playShieldBreak(),
    onMenuMove: () => synth.playMenuMove(),
    onBoost: () => {
      synth.playBoostPulse();
      if (boostWaveCooldown <= 0) {
        boostWaveCooldown = 0.28;
        sceneRenderer.spawnShockwave(
          engine.headWorld.x,
          engine.headElevation + 0.04,
          engine.headWorld.z,
          'white'
        );
      }
    },
    onShockwave: (x, y, z, color) => sceneRenderer.spawnShockwave(x, y, z, color),
    onShatter: (ev) => sceneRenderer.spawnShatter(ev),
    onCrash: (_reason, finalScore) => {
      synth.playCrash();
      void bridge.sendScore(finalScore);
      void bridge.saveHighScore(engine.highScore);
    }
  });

  void bridge.loadHighScore().then((best) => {
    engine.setHighScore(best);
  });

  bridge.onAudioChange((enabled) => {
    synth.setAudioEnabled(enabled && !userMuted);
  });

  bridge.onPause(() => {
    sdkPaused = true;
    if (engine.phase === 'playing') {
      engine.setPaused(true);
    }
    syncAudioGate();
  });

  bridge.onResume(() => {
    sdkPaused = false;
    lastTimestamp = performance.now();
    if (!contextLostPaused && engine.phase === 'paused') {
      engine.setPaused(false);
    }
    syncAudioGate();
  });

  const startSelectedGame = () => {
    lastTimestamp = performance.now();
    sceneRenderer.resetTransientVisuals();
    engine.startNewGame(engine.selectedStartRoom);
    syncAudioGate();
  };

  const toggleUserPause = () => {
    if (isRuntimePaused()) return;
    if (engine.phase === 'playing') {
      engine.setPaused(true);
    } else if (engine.phase === 'paused') {
      lastTimestamp = performance.now();
      engine.setPaused(false);
    }
    syncAudioGate();
  };

  const startOrRestart = (): boolean => {
    if (engine.phase === 'title') {
      if (engine.menuSubscreen !== 'main') {
        engine.menuBack();
        return true;
      }
      const started = engine.menuConfirm();
      if (started) {
        lastTimestamp = performance.now();
        sceneRenderer.resetTransientVisuals();
        syncAudioGate();
      }
      return true;
    } else if (engine.phase === 'gameover') {
      lastTimestamp = performance.now();
      sceneRenderer.resetTransientVisuals();
      engine.restart();
      syncAudioGate();
      return true;
    } else if (engine.phase === 'paused' && !isRuntimePaused()) {
      lastTimestamp = performance.now();
      engine.setPaused(false);
      syncAudioGate();
      return true;
    }
    return false;
  };

  attachInputController(root, {
    isTitlePhase: () => engine.phase === 'title',
    isPlayingPhase: () => engine.phase === 'playing',
    isGameOverPhase: () => engine.phase === 'gameover',
    isPausedPhase: () => engine.phase === 'paused',
    onMenuMove: (delta) => engine.menuMove(delta),
    onMenuAdjust: (delta) => engine.menuAdjust(delta),
    onMenuConfirm: () => {
      const started = engine.menuConfirm();
      if (started) {
        lastTimestamp = performance.now();
        sceneRenderer.resetTransientVisuals();
        syncAudioGate();
      }
      return started;
    },
    onMenuBack: () => engine.menuBack(),
    onPointerHitPauseMenu: (x, y) => {
      const action = hudRenderer.hitTestPauseMenuAction(x, y);
      if (!action) return false;
      if (action === 'resume') {
        lastTimestamp = performance.now();
        engine.setPaused(false);
        syncAudioGate();
      } else if (action === 'retry') {
        lastTimestamp = performance.now();
        sceneRenderer.resetTransientVisuals();
        engine.restart();
        syncAudioGate();
      } else {
        engine.returnToMenu();
        sceneRenderer.resetTransientVisuals();
        syncAudioGate();
      }
      return true;
    },
    onPointerHitGameOver: (x, y) => {
      const action = hudRenderer.hitTestGameOverAction(x, y);
      if (!action) return false;
      if (action === 'menu') {
        engine.returnToMenu();
        sceneRenderer.resetTransientVisuals();
        syncAudioGate();
      } else {
        lastTimestamp = performance.now();
        sceneRenderer.resetTransientVisuals();
        engine.restart();
        syncAudioGate();
      }
      return true;
    },
    onPointerHitTitle: (x, y) => {
      const action = hudRenderer.hitTestTitleAction(x, y);
      if (!action) return false;
      if (action === 'start') {
        engine.menuSelection = 0;
        startSelectedGame();
      } else if (action === 'room_prev') {
        engine.menuSelection = 1;
        engine.menuAdjust(-1);
      } else if (action === 'room_next') {
        engine.menuSelection = 1;
        engine.menuAdjust(1);
      } else if (action === 'room_select') {
        engine.menuSelection = 1;
        startSelectedGame();
      } else if (action === 'mode_toggle') {
        engine.menuSelection = 2;
        engine.toggleClassicMode();
      } else if (action === 'high_scores') {
        engine.menuSelection = 3;
        engine.menuConfirm();
      } else if (action === 'instructions') {
        engine.menuSelection = 4;
        engine.menuConfirm();
      } else if (action === 'back') {
        engine.menuBack();
      }
      return true;
    },
    onPointerHitMute: (x, y) => {
      if (!hudRenderer.hitTestMuteButton(x, y)) return false;
      userMuted = !userMuted;
      synth.unlockFromGesture();
      syncAudioGate();
      if (!userMuted) {
        synth.playMenuMove();
      }
      return true;
    },
    onPointerHitPause: (x, y) => {
      if (!hudRenderer.hitTestPauseButton(x, y)) return false;
      toggleUserPause();
      return true;
    },
    onTurnLeft: (hard) => engine.queueTurn(-1, hard),
    onTurnRight: (hard) => engine.queueTurn(1, hard),
    onBoostChange: (held) => engine.setBoost(held),
    onBrakeChange: (held) => engine.setBrake(held),
    onStartOrRestart: startOrRestart,
    onTogglePause: toggleUserPause,
    onCycleCamera: () => engine.cycleCameraMode(),
    onActivateUtility: () => engine.activateStoredUtility(),
    onGlanceChange: (dir) => engine.setCameraGlance(dir),
    onToggleClassicMode: () => engine.toggleClassicMode(),
    onToggleGridMode: () => engine.toggleGridMode(),
    onVisibilityPause: () => {
      if (engine.phase === 'playing') {
        engine.setPaused(true);
        syncAudioGate();
      }
    },
    onAnyGesture: () => {
      synth.unlockFromGesture();
    }
  });

  const handleResize = () => {
    const w = root.clientWidth || window.innerWidth;
    const h = root.clientHeight || window.innerHeight;
    sceneRenderer.resize(w, h);
    hudRenderer.resize(w, h);
  };
  window.addEventListener('resize', handleResize);
  handleResize();

  window.__GAME_DEBUG__ = {
    getSnapshot: () => engine.getDebugSnapshot(synth.isSoundActive)
  };

  let firstFrameDone = false;

  const frame = (now: number) => {
    requestAnimationFrame(frame);
    const rawDt = Math.max(0, (now - lastTimestamp) / 1000);
    lastTimestamp = now;
    const paused = isRuntimePaused();
    const dt = paused ? 0 : Math.min(rawDt, 0.05);

    if (!paused) {
      if (boostWaveCooldown > 0) {
        boostWaveCooldown = Math.max(0, boostWaveCooldown - dt);
      }
      engine.step(dt);
      synth.tick(dt);
    }

    const w = root.clientWidth || window.innerWidth;
    const h = root.clientHeight || window.innerHeight;
    sceneRenderer.render(engine, dt);
    hudRenderer.render(engine.getHudSnapshot(!isAudioEffectivelyEnabled()), w, h);

    if (!firstFrameDone) {
      firstFrameDone = true;
      bridge.signalFirstFrameReady();
      bridge.signalGameReady();
    }
  };

  requestAnimationFrame(frame);
}

bootstrap();
