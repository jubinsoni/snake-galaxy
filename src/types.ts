export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export interface HexCoord {
  q: number;
  r: number;
}

export type TileKind =
  | 'floor'
  | 'path_blue'
  | 'path_green'
  | 'path_yellow'
  | 'letter_pad'
  | 'bridge';

export interface RoomTile {
  key: string;
  q: number;
  r: number;
  roomIndex: number;
  baseTheme: 'orange' | 'red';
  kind: TileKind;
  hasObstacle: boolean;
  crystalActive: boolean;
  pathId: number;
  flashTimer: number;
  tileUnlocked: boolean;
}

export type SnakeLetter = 'S' | 'N' | 'A' | 'K' | 'E';

export interface LetterPickup {
  letter: 'S' | 'N' | 'A' | 'K' | 'E' | 'S';
  index: number;
  q: number;
  r: number;
  roomIndex: number;
  collected: boolean;
}

export interface FloatingPopup {
  id: number;
  text: string;
  subText?: string;
  multText?: string;
  age: number;
  duration: number;
  screenOffsetY: number;
}

export interface TrailSample {
  x: number;
  z: number;
  yaw: number;
}

export type CrashReason = 'wall' | 'void' | 'self';

export interface HudSnapshot {
  phase: GamePhase;
  score: number;
  highScore: number;
  comboCounter: number;
  pathValue: number;
  multiplier: number;
  evolutionProgress: number;
  boostEnergy: number;
  radarAngle: number;
  roomNumber: number;
  lettersCollected: boolean[];
  snakesBannerTimer: number;
  activeLetterIndex: number;
  popups: FloatingPopup[];
  audioMuted: boolean;
  crashReason?: CrashReason;
  exitUnlocked: boolean;
  roomTransitionTimer: number;
  voidLeaping: boolean;
}

export interface PlayablesBridge {
  readonly inPlayablesEnv: boolean;
  signalFirstFrameReady(): void;
  signalGameReady(): void;
  isAudioEnabled(): boolean;
  onAudioChange(cb: (enabled: boolean) => void): () => void;
  onPause(cb: () => void): () => void;
  onResume(cb: () => void): () => void;
  sendScore(score: number): Promise<void>;
  loadHighScore(): Promise<number>;
  saveHighScore(score: number): Promise<void>;
}

export interface GameDebugSnapshot {
  phase: GamePhase;
  score: number;
  highScore: number;
  comboCounter: number;
  pathValue: number;
  multiplier: number;
  evolutionProgress: number;
  boostEnergy: number;
  roomNumber: number;
  snakeLength: number;
  headHex: HexCoord;
  heading: number;
  paused: boolean;
  audioActive: boolean;
  lettersCollected: boolean[];
  crashReason?: CrashReason;
}

declare global {
  interface Window {
    ytgame?: {
      IN_PLAYABLES_ENV?: boolean;
      game?: {
        firstFrameReady?: () => void;
        gameReady?: () => void;
        saveData?: (data: string) => Promise<void>;
        loadData?: () => Promise<string>;
      };
      engagement?: {
        sendScore?: (score: { value: number }) => Promise<void>;
      };
      system?: {
        isAudioEnabled?: () => boolean;
        onAudioEnabledChange?: (cb: (isAudioEnabled: boolean) => void) => () => void;
        onPause?: (cb: () => void) => () => void;
        onResume?: (cb: () => void) => () => void;
      };
    };
    __GAME_DEBUG__?: {
      getSnapshot(): GameDebugSnapshot;
    };
  }
}
