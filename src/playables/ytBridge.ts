import type { PlayablesBridge } from '../types';

const LOCAL_STORAGE_KEY = 'snakes3d_playables_highscore_v1';

export function createPlayablesBridge(): PlayablesBridge {
  const yt = typeof window !== 'undefined' ? window.ytgame : undefined;
  const inPlayablesEnv = Boolean(yt && yt.IN_PLAYABLES_ENV);

  let firstFrameSent = false;
  let gameReadySent = false;
  let audioEnabled = true;

  try {
    // Only trust ytgame's mute state inside the real YouTube Playables host;
    // outside Playables, the SDK stub returns false and silently mutes local browser play.
    if (inPlayablesEnv && yt?.system?.isAudioEnabled) {
      audioEnabled = Boolean(yt.system.isAudioEnabled());
    }
  } catch {
    audioEnabled = true;
  }

  const audioListeners = new Set<(enabled: boolean) => void>();
  const pauseListeners = new Set<() => void>();
  const resumeListeners = new Set<() => void>();

  try {
    if (inPlayablesEnv && yt?.system?.onAudioEnabledChange) {
      yt.system.onAudioEnabledChange((enabled: boolean) => {
        audioEnabled = Boolean(enabled);
        for (const cb of audioListeners) {
          cb(audioEnabled);
        }
      });
    }
  } catch {
    // Safe fallback outside Playables
  }

  try {
    if (yt?.system?.onPause) {
      yt.system.onPause(() => {
        for (const cb of pauseListeners) {
          cb();
        }
      });
    }
  } catch {
    // Safe fallback outside Playables
  }

  try {
    if (yt?.system?.onResume) {
      yt.system.onResume(() => {
        for (const cb of resumeListeners) {
          cb();
        }
      });
    }
  } catch {
    // Safe fallback outside Playables
  }

  return {
    get inPlayablesEnv() {
      return inPlayablesEnv;
    },

    signalFirstFrameReady(): void {
      if (firstFrameSent) return;
      firstFrameSent = true;
      try {
        yt?.game?.firstFrameReady?.();
      } catch {
        // Ignore outside Playables
      }
    },

    signalGameReady(): void {
      if (gameReadySent) return;
      gameReadySent = true;
      try {
        yt?.game?.gameReady?.();
      } catch {
        // Ignore outside Playables
      }
    },

    isAudioEnabled(): boolean {
      return audioEnabled;
    },

    onAudioChange(cb: (enabled: boolean) => void): () => void {
      audioListeners.add(cb);
      return () => {
        audioListeners.delete(cb);
      };
    },

    onPause(cb: () => void): () => void {
      pauseListeners.add(cb);
      return () => {
        pauseListeners.delete(cb);
      };
    },

    onResume(cb: () => void): () => void {
      resumeListeners.add(cb);
      return () => {
        resumeListeners.delete(cb);
      };
    },

    async sendScore(score: number): Promise<void> {
      const value = Math.max(0, Math.floor(Number.isFinite(score) ? score : 0));
      try {
        if (yt?.engagement?.sendScore) {
          await yt.engagement.sendScore({ value });
        }
      } catch {
        // Ignore SDK failure cleanly
      }
    },

    async loadHighScore(): Promise<number> {
      if (inPlayablesEnv && yt?.game?.loadData) {
        try {
          const raw = await yt.game.loadData();
          if (raw) {
            const parsed = JSON.parse(raw) as { highScore?: number };
            if (typeof parsed.highScore === 'number' && Number.isFinite(parsed.highScore)) {
              return Math.max(0, Math.floor(parsed.highScore));
            }
          }
        } catch {
          // Fall through to local fallback
        }
      }
      try {
        const stored = window.localStorage.getItem(LOCAL_STORAGE_KEY);
        if (stored) {
          const num = parseInt(stored, 10);
          return Number.isFinite(num) ? Math.max(0, num) : 0;
        }
      } catch {
        // Ignore storage restrictions
      }
      return 0;
    },

    async saveHighScore(score: number): Promise<void> {
      const clean = Math.max(0, Math.floor(Number.isFinite(score) ? score : 0));
      if (inPlayablesEnv && yt?.game?.saveData) {
        try {
          await yt.game.saveData(JSON.stringify({ highScore: clean }));
        } catch {
          // Ignore cloud save errors
        }
      }
      try {
        window.localStorage.setItem(LOCAL_STORAGE_KEY, String(clean));
      } catch {
        // Ignore storage restrictions
      }
    }
  };
}
