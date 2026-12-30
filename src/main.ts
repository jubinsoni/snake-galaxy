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
  let lastTimestamp = performance.now();

  const sceneRenderer = new SceneRenderer(
    root,
    () => {
      sdkPaused = true;
      synth.setPaused(true);
      engine.setPaused(true);
    },
    () => {
      sdkPaused = false;
      lastTimestamp = performance.now();
      synth.setPaused(false);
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
    onBoost: () => synth.playBoostPulse(),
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

  const syncAudioGate = () => {
    const paused = sdkPaused || engine.phase === 'paused';
    synth.setPaused(paused);
    synth.setAudioEnabled(bridge.isAudioEnabled());
  };

  bridge.onAudioChange((enabled) => {
    synth.setAudioEnabled(enabled);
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
    if (engine.phase === 'paused') {
      engine.setPaused(false);
    }
    syncAudioGate();
  });

  const startOrRestart = (): boolean => {
    if (engine.phase === 'title') {
      lastTimestamp = performance.now();
      sceneRenderer.resetTransientVisuals();
      engine.startNewGame();
      syncAudioGate();
      return true;
    } else if (engine.phase === 'gameover') {
      lastTimestamp = performance.now();
      sceneRenderer.resetTransientVisuals();
      engine.restart();
      syncAudioGate();
      return true;
    } else if (engine.phase === 'paused' && !sdkPaused) {
      lastTimestamp = performance.now();
      engine.setPaused(false);
      syncAudioGate();
      return true;
    }
    return false;
  };

  attachInputController(root, {
    onTurnLeft: () => engine.queueTurn(-1),
    onTurnRight: () => engine.queueTurn(1),
    onBoostChange: (held) => engine.setBoost(held),
    onBrakeChange: (held) => engine.setBrake(held),
    onStartOrRestart: startOrRestart,
    onTogglePause: () => {
      if (sdkPaused) return;
      if (engine.phase === 'playing') {
        engine.setPaused(true);
      } else if (engine.phase === 'paused') {
        lastTimestamp = performance.now();
        engine.setPaused(false);
      }
      syncAudioGate();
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

  // Expose typed read-only debug seam for E2E verification
  window.__GAME_DEBUG__ = {
    getSnapshot: () => engine.getDebugSnapshot(synth.isSoundActive)
  };

  let firstFrameDone = false;

  const frame = (now: number) => {
    requestAnimationFrame(frame);
    const rawDt = Math.max(0, (now - lastTimestamp) / 1000);
    lastTimestamp = now;
    const dt = sdkPaused ? 0 : Math.min(rawDt, 0.05);

    if (!sdkPaused) {
      engine.step(dt);
      synth.tick(dt);
    }

    const w = root.clientWidth || window.innerWidth;
    const h = root.clientHeight || window.innerHeight;
    sceneRenderer.render(engine, dt);
    hudRenderer.render(engine.getHudSnapshot(!bridge.isAudioEnabled()), w, h);

    if (!firstFrameDone) {
      firstFrameDone = true;
      bridge.signalFirstFrameReady();
      bridge.signalGameReady();
    }
  };

  requestAnimationFrame(frame);
}

bootstrap();
