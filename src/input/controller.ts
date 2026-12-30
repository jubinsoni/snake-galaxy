export interface InputCallbacks {
  onTurnLeft: () => void;
  onTurnRight: () => void;
  onBoostChange: (held: boolean) => void;
  onBrakeChange: (held: boolean) => void;
  onStartOrRestart: () => boolean;
  onTogglePause: () => void;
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

    if (code === 'ArrowLeft' || key === 'a') {
      callbacks.onTurnLeft();
    } else if (code === 'ArrowRight' || key === 'd') {
      callbacks.onTurnRight();
    } else if (code === 'ArrowUp' || key === 'w' || code === 'Space') {
      callbacks.onBoostChange(true);
    } else if (code === 'ArrowDown' || key === 's') {
      callbacks.onBrakeChange(true);
    } else if (code === 'Enter') {
      callbacks.onStartOrRestart();
    } else if (key === 'p' || code === 'Escape') {
      callbacks.onTogglePause();
    }
  };

  const onKeyUp = (e: KeyboardEvent) => {
    const code = e.code;
    const key = e.key.toLowerCase();
    if (code === 'ArrowUp' || key === 'w' || code === 'Space') {
      callbacks.onBoostChange(false);
    } else if (code === 'ArrowDown' || key === 's') {
      callbacks.onBrakeChange(false);
    }
  };

  const onPointerDown = (e: PointerEvent) => {
    e.preventDefault();
    callbacks.onAnyGesture();
    if (activePointerId !== null) return;

    activePointerId = e.pointerId;
    pointerDown = true;
    startX = e.clientX;
    startY = e.clientY;
    swiped = false;
    boostFromPointer = false;

    // Upper 25% center or bottom-right boost pad area activates boost while held
    const rect = target.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
    const relY = (e.clientY - rect.top) / Math.max(1, rect.height);
    if (relY > 0.78 && relX > 0.65) {
      boostFromPointer = true;
      callbacks.onBoostChange(true);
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
      // Tap: start/restart if on overlay; otherwise tap left/right half to steer
      const handledStateTransition = callbacks.onStartOrRestart();
      if (!handledStateTransition) {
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

  const preventTouchDefault = (e: TouchEvent) => {
    e.preventDefault();
  };

  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  target.addEventListener('pointerdown', onPointerDown, { passive: false });
  window.addEventListener('pointermove', onPointerMove, { passive: false });
  window.addEventListener('pointerup', onPointerUpOrCancel, { passive: false });
  window.addEventListener('pointercancel', onPointerUpOrCancel, { passive: false });
  target.addEventListener('touchstart', preventTouchDefault, { passive: false });
  target.addEventListener('touchmove', preventTouchDefault, { passive: false });

  return () => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    target.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUpOrCancel);
    window.removeEventListener('pointercancel', onPointerUpOrCancel);
    target.removeEventListener('touchstart', preventTouchDefault);
    target.removeEventListener('touchmove', preventTouchDefault);
  };
}
