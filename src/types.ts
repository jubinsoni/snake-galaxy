export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export interface HexCoord {
  q: number;
  r: number;
}

export type RoomTheme = 'inferno' | 'crimson' | 'cyber_teal' | 'violet_void' | 'dome_dusk';

export type PowerUpKind =
  | 'magnet'
  | 'shield'
  | 'overdrive'
  | 'tunnel'
  | 'hyperspace'
  | 'extra_life';

export type StoredUtilityKind = 'tunnel' | 'hyperspace' | 'shield';

export interface SeekerEntity {
  id: string;
  kind: 'red' | 'green';
  roomIndex: number;
  side: 1 | -1;
  x: number;
  z: number;
  y: number;
  vx: number;
  vz: number;
  targetKey: string | null;
  active: boolean;
  respawnTimer: number;
}

export interface PowerUpPickup {
  id: string;
  kind: PowerUpKind;
  q: number;
  r: number;
  roomIndex: number;
  collected: boolean;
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
  baseTheme: RoomTheme;
  kind: TileKind;
  elevation: number;
  colorOverride?: number;
  hasObstacle: boolean;
  hasBreakableWall?: boolean;
  speedCell?: 'fast' | 'slow';
  crystalActive: boolean;
  pathId: number;
  flashTimer: number;
  tileUnlocked: boolean;
  bottomKind?: TileKind;
  bottomHasObstacle?: boolean;
  bottomHasBreakableWall?: boolean;
  bottomCrystalActive?: boolean;
  bottomFlashTimer?: number;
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
  y?: number;
}

export type CrashReason = 'wall' | 'void' | 'self' | 'timeout';

export interface ActivePowerUpHud {
  kind: PowerUpKind;
  remaining: number;
  duration: number;
}

export type MenuSubscreen = 'main' | 'high_scores' | 'instructions';

export interface GpsTileDot {
  x: number;
  z: number;
  kind: 'floor' | 'obstacle' | 'breakable' | 'crystal' | 'bridge';
}

export interface GpsSnapshot {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  tiles: GpsTileDot[];
  headX: number;
  headZ: number;
  headYaw: number;
  bodyPts: Array<{ x: number; z: number }>;
  letterX: number | null;
  letterZ: number | null;
  snakeLength: number;
  surfaceSide: 1 | -1;
}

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
  roomName: string;
  bestRoomReached: number;
  lettersCollected: boolean[];
  snakesBannerTimer: number;
  activeLetterIndex: number;
  popups: FloatingPopup[];
  audioMuted: boolean;
  crashReason?: CrashReason;
  exitUnlocked: boolean;
  roomTransitionTimer: number;
  voidLeaping: boolean;
  activePowerUp: ActivePowerUpHud | null;
  shieldActive: boolean;
  menuSelection: number;
  selectedStartRoom: number;
  selectedStartRoomName: string;
  menuSubscreen: MenuSubscreen;
  objectiveBearing: number;
  surfaceSide: 1 | -1;
  levelTimer: number;
  lives: number;
  storedUtility: StoredUtilityKind | null;
  ngageCollected: boolean[];
  cameraGlance: number;
  classicMode: boolean;
  gridMode: 'hex' | 'square';
  gps?: GpsSnapshot;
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
  activePowerUp?: PowerUpKind | null;
  elevation?: number;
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
