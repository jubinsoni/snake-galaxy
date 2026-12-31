export interface InputCallbacks {
  isTitlePhase: () => boolean;
  isPlayingPhase: () => boolean;
  onMenuMove: (delta: -1 | 1) => void;
  onMenuAdjust: (delta: -1 | 1) => void;
  onMenuConfirm: () => boolean;
  onMenuBack: () => boolean;
  onPointerHitTitle?: (x: number, y: number) => boolean;
  onPointerHitGameOver?: (x: number, y: number) => boolean;
  onPointerHitPauseMenu?: (x: number, y: number) => boolean;
  onPointerHitPause?: (x: number, y: number) => boolean;
  onPointerHitMute?: (x: number, y: number) => boolean;
  isGameOverPhase?: () => boolean;
  isPausedPhase?: () => boolean;
  onTurnLeft: (hard?: boolean) => void;
  onTurnRight: (hard?: boolean) => void;
  onBoostChange: (held: boolean) => void;
  onBrakeChange: (held: boolean) => void;
  onStartOrRestart: () => boolean;
  onTogglePause: () => void;
  onCycleCamera?: () => void;
  onActivateUtility?: () => void;
  onGlanceChange?: (dir: -1 | 0 | 1) => void;
  onToggleClassicMode?: () => void;
  onToggleGridMode?: () => void;
  onVisibilityPause?: () => void;
  onAnyGesture: () => void;
}

export function attachInputController(
  target: HTMLElement,
  callbacks: InputCallbacks
): () => void {
  let pointerDown = false;
  let startX = 0;
  let startY = 0;
  let swiped = false;
  let activePointerId: number | null = null;
  let boostFromPointer = false;

  const releaseHeldInputs = () => {
    callbacks.onBoostChange(false);
    callbacks.onBrakeChange(false);
    callbacks.onGlanceChange?.(0);
    boostFromPointer = false;
    pointerDown = false;
    activePointerId = null;
    swiped = false;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    const key = e.key.toLowerCase();

    if (
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    callbacks.onAnyGesture();

    if (e.repeat) return;

    // Route title menu navigation exclusively without activating boost/brake
    if (callbacks.isTitlePhase()) {
      if (code === 'ArrowUp' || key === 'w') {
        callbacks.onMenuMove(-1);
      } else if (code === 'ArrowDown' || key === 's') {
        callbacks.onMenuMove(1);
      } else if (code === 'ArrowLeft' || key === 'a') {
        callbacks.onMenuAdjust(-1);
      } else if (code === 'ArrowRight' || key === 'd') {
        callbacks.onMenuAdjust(1);
      } else if (code === 'Enter' || code === 'Space') {
        callbacks.onMenuConfirm();
      } else if (code === 'Escape') {
        callbacks.onMenuBack();
      }
      return;
    }

    if (code === 'ArrowLeft' || key === 'a') {
      callbacks.onTurnLeft(e.shiftKey);
    } else if (code === 'ArrowRight' || key === 'd') {
      callbacks.onTurnRight(e.shiftKey);
    } else if (code === 'ArrowUp' || key === 'w' || code === 'Space') {
      callbacks.onBoostChange(true);
    } else if (code === 'ArrowDown' || key === 's') {
      callbacks.onBrakeChange(true);
    } else if (code === 'Enter') {
      callbacks.onStartOrRestart();
    } else if (key === 'p' || code === 'Escape') {
      callbacks.onTogglePause();
    } else if (key === 'c' || key === '3') {
      callbacks.onCycleCamera?.();
    } else if (key === 'f' || key === '7') {
      callbacks.onActivateUtility?.();
    } else if (key === 'q' || key === '4') {
      callbacks.onGlanceChange?.(-1);
    } else if (key === 'r' || key === '6') {
      callbacks.onGlanceChange?.(1);
    } else if (key === 'g') {
      callbacks.onToggleGridMode?.();
    } else if (key === 'm') {
      callbacks.onToggleClassicMode?.();
    }
  };

  const onKeyUp = (e: KeyboardEvent) => {
    const code = e.code;
    const key = e.key.toLowerCase();
    if (code === 'ArrowUp' || key === 'w' || code === 'Space') {
      callbacks.onBoostChange(false);
    } else if (code === 'ArrowDown' || key === 's') {
      callbacks.onBrakeChange(false);
    } else if (key === 'q' || key === '4' || key === 'r' || key === '6') {
      callbacks.onGlanceChange?.(0);
    }
  };

  const onPointerDown = (e: PointerEvent) => {
    e.preventDefault();
    callbacks.onAnyGesture();
    if (activePointerId !== null) return;

    const rect = target.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;

    // Hit-test precedence 0: Mute/Unmute button on any screen
    if (callbacks.onPointerHitMute?.(localX, localY)) {
      return;
    }

    // Hit-test precedence 1: Pause button during gameplay
    if (callbacks.isPlayingPhase() && callbacks.onPointerHitPause?.(localX, localY)) {
      return;
    }

    // Hit-test precedence 2: Title menu pills/arrows — never auto-launch on empty background clicks
    if (callbacks.isTitlePhase()) {
      callbacks.onPointerHitTitle?.(localX, localY);
      return;
    }

    // Hit-test precedence 3: Pause menu buttons (Resume / Retry / Menu)
    if (callbacks.isPausedPhase?.()) {
      if (callbacks.onPointerHitPauseMenu?.(localX, localY)) {
        return;
      }
      callbacks.onStartOrRestart();
      return;
    }

    // Hit-test precedence 4: Game Over buttons (Retry / Menu)
    if (callbacks.isGameOverPhase?.()) {
      if (callbacks.onPointerHitGameOver?.(localX, localY)) {
        return;
      }
      callbacks.onStartOrRestart();
      return;
    }

    activePointerId = e.pointerId;
    pointerDown = true;
    startX = e.clientX;
    startY = e.clientY;
    swiped = false;
    boostFromPointer = false;

    if (callbacks.isPlayingPhase()) {
      const relX = localX / Math.max(1, rect.width);
      const relY = localY / Math.max(1, rect.height);
      if (relY > 0.78 && relX > 0.65) {
        boostFromPointer = true;
        callbacks.onBoostChange(true);
      }
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!pointerDown || e.pointerId !== activePointerId || swiped) return;
    e.preventDefault();
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    const threshold = 24;

    if (Math.abs(dx) > threshold && Math.abs(dx) >= Math.abs(dy)) {
      swiped = true;
      if (dx < 0) {
        callbacks.onTurnLeft();
      } else {
        callbacks.onTurnRight();
      }
    } else if (dy < -threshold * 1.3 && Math.abs(dy) > Math.abs(dx)) {
      swiped = true;
      boostFromPointer = true;
      callbacks.onBoostChange(true);
    }
  };

  const onPointerUpOrCancel = (e: PointerEvent) => {
    if (e.pointerId !== activePointerId) return;
    e.preventDefault();

    if (boostFromPointer) {
      callbacks.onBoostChange(false);
      boostFromPointer = false;
    }

    if (pointerDown && !swiped) {
      const handledStateTransition = callbacks.onStartOrRestart();
      if (!handledStateTransition && callbacks.isPlayingPhase()) {
        const rect = target.getBoundingClientRect();
        const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
        const relY = (e.clientY - rect.top) / Math.max(1, rect.height);
        if (!(relY > 0.78 && relX > 0.65)) {
          if (relX < 0.5) {
            callbacks.onTurnLeft();
          } else {
            callbacks.onTurnRight();
          }
        }
      }
    }

    pointerDown = false;
    activePointerId = null;
    swiped = false;
  };

  const onBlur = () => {
    releaseHeldInputs();
  };

  const onVisibilityChange = () => {
    if (document.hidden) {
      releaseHeldInputs();
      callbacks.onVisibilityPause?.();
    }
  };

  const preventTouchDefault = (e: TouchEvent) => {
    e.preventDefault();
  };

  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', onVisibilityChange);
  target.addEventListener('pointerdown', onPointerDown, { passive: false });
  window.addEventListener('pointermove', onPointerMove, { passive: false });
  window.addEventListener('pointerup', onPointerUpOrCancel, { passive: false });
  window.addEventListener('pointercancel', onPointerUpOrCancel, { passive: false });
  target.addEventListener('touchstart', preventTouchDefault, { passive: false });
  target.addEventListener('touchmove', preventTouchDefault, { passive: false });

  return () => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    target.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUpOrCancel);
    window.removeEventListener('pointercancel', onPointerUpOrCancel);
    target.removeEventListener('touchstart', preventTouchDefault);
    target.removeEventListener('touchmove', preventTouchDefault);
  };
}
