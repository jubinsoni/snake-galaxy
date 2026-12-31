import type {
  ActivePowerUpHud,
  CrashReason,
  FloatingPopup,
  GameDebugSnapshot,
  GamePhase,
  GpsSnapshot,
  GpsTileDot,
  HexCoord,
  HudSnapshot,
  LetterPickup,
  MenuSubscreen,
  PowerUpKind,
  PowerUpPickup,
  RoomTile,
  SeekerEntity,
  StoredUtilityKind,
  TrailSample
} from '../types';
import {
  HEX_RADIUS,
  HEX_STEP,
  headingToYaw,
  hexDistance,
  hexKey,
  hexToWorld,
  lerpAngle,
  normalizeAngle,
  stepHex
} from './hexMath';
import { STARTER_ROOM_COUNT, buildRoom, getRoomMeta, getRoomOriginForIndex } from './levels';

export interface ShatterEvent {
  x: number;
  y: number;
  z: number;
  color: 'blue' | 'yellow' | 'green' | 'crash';
  count: number;
}

export type ShockwaveColor = 'blue' | 'yellow' | 'green' | 'white';

export interface EngineCallbacks {
  onTurn?: () => void;
  onCrystal?: (comboStep: number) => void;
  onPathComplete?: (multiplier: number) => void;
  onLetterPickup?: () => void;
  onRoomTransition?: () => void;
  onBoost?: () => void;
  onPowerUp?: (kind: PowerUpKind) => void;
  onShieldBreak?: () => void;
  onMenuMove?: () => void;
  onShockwave?: (x: number, y: number, z: number, color: ShockwaveColor) => void;
  onCrash?: (reason: CrashReason, finalScore: number) => void;
  onShatter?: (event: ShatterEvent) => void;
}

const SEGMENT_SPACING = 0.56;
const BASE_HEX_SPEED = 3.25; // hex cells per second (balanced, snappy pace)
const BOOST_MULT = 1.48;
const BRAKE_MULT = 0.65;
const MAX_MULTIPLIER = 20;

export class SnakeEngine {
  public phase: GamePhase = 'title';
  public score = 0;
  public highScore = 0;
  public comboCounter = 0;
  public pathValue = 30;
  public multiplier = 1;
  public evolutionProgress = 0;
  public boostEnergy = 1.0;
  public radarAngle = 0;
  public roomNumber = 1;
  public roomName = 'FIRST BITE';
  public bestRoomReached = 1;
  public currentRoomIndex = 0;
  public lettersCollected: boolean[] = [false, false, false, false, false, false];
  public ngageCollected: boolean[] = [false, false, false, false, false];
  public levelTimer = 90;
  public lives = 1;
  public storedUtility: StoredUtilityKind | null = null;
  public cameraGlance = 0;
  public classicMode = false;
  public gridMode: 'hex' | 'square' = 'hex';
  public seekers: SeekerEntity[] = [];
  public snakesBannerTimer = 0;
  public activeLetterIndex = 0;
  public popups: FloatingPopup[] = [];
  public crashReason?: CrashReason;
  public exitUnlocked = false;
  public roomTransitionTimer = 0;
  public voidLeaping = false;
  public screenShake = 0;

  public headHex: HexCoord = { q: 0, r: 2 };
  public nextHex: HexCoord = { q: 0, r: 1 };
  public heading = 0;
  public segmentProgress = 0;
  public headWorld = { x: 0, z: 0, yaw: 0 };
  public headElevation = 0;
  public snakeLength = 10;

  public activePowerUp: ActivePowerUpHud | null = null;
  public shieldActive = false;
  public invulnTimer = 0;
  public surfaceSide: 1 | -1 = 1;
  public cameraMode: 'chase' | 'high' | 'close' = 'chase';

  public menuSelection = 0;
  public selectedStartRoom = 0;
  public menuSubscreen: MenuSubscreen = 'main';

  public tiles = new Map<string, RoomTile>();
  public letterPickups = new Map<number, LetterPickup>();
  public powerUps = new Map<string, PowerUpPickup>();
  public trail: TrailSample[] = [];
  public activeTileKeys: string[] = [];

  private visitedTileKeys: string[] = [];
  private turnQueue: number[] = [];
  private boostHeld = false;
  private brakeHeld = false;
  private nextPopupId = 1;
  private lastTrailPush = { x: 0, z: 0 };
  private builtMaxRoomIndex = -1;
  private pathTotalCounts = new Map<string, number>();
  private pathRemainingCounts = new Map<string, number>();
  private bottomPathRemainingCounts = new Map<string, number>();
  private surgeTimer = 0;
  private hitStopTimer = 0;
  private grazeCooldown = 0;
  private speedCellTimer = 0;
  private speedCellMult = 1;
  private flipCooldown = 0;
  private colorChainKind: RoomTile['kind'] | null = null;
  private colorChainCount = 0;
  private callbacks: EngineCallbacks;

  constructor(callbacks: EngineCallbacks = {}) {
    this.callbacks = callbacks;
    this.resetWorld(0);
  }

  public setHighScore(high: number): void {
    this.highScore = Math.max(this.highScore, Math.floor(high));
  }

  public menuMove(delta: -1 | 1): void {
    if (this.phase !== 'title' || this.menuSubscreen !== 'main') return;
    this.menuSelection = (this.menuSelection + delta + 5) % 5;
    this.callbacks.onMenuMove?.();
  }

  public menuAdjust(delta: -1 | 1): void {
    if (this.phase !== 'title' || this.menuSubscreen !== 'main') return;
    if (this.menuSelection === 1) {
      this.selectedStartRoom =
        (this.selectedStartRoom + delta + STARTER_ROOM_COUNT) % STARTER_ROOM_COUNT;
      this.callbacks.onMenuMove?.();
    } else if (this.menuSelection === 2) {
      this.classicMode = !this.classicMode;
      this.callbacks.onMenuMove?.();
    }
  }

  public menuConfirm(): boolean {
    if (this.phase !== 'title') return false;
    if (this.menuSubscreen !== 'main') {
      this.menuSubscreen = 'main';
      this.callbacks.onMenuMove?.();
      return false;
    }
    if (this.menuSelection === 0 || this.menuSelection === 1) {
      this.startNewGame(this.selectedStartRoom);
      return true;
    }
    if (this.menuSelection === 2) {
      this.classicMode = !this.classicMode;
      this.callbacks.onMenuMove?.();
      return false;
    }
    if (this.menuSelection === 3) {
      this.menuSubscreen = 'high_scores';
      this.callbacks.onMenuMove?.();
      return false;
    }
    if (this.menuSelection === 4) {
      this.menuSubscreen = 'instructions';
      this.callbacks.onMenuMove?.();
      return false;
    }
    return false;
  }

  public menuBack(): boolean {
    if (this.phase === 'title' && this.menuSubscreen !== 'main') {
      this.menuSubscreen = 'main';
      this.callbacks.onMenuMove?.();
      return true;
    }
    return false;
  }

  public startNewGame(startRoomIndex?: number): void {
    this.resetWorld(startRoomIndex ?? this.selectedStartRoom);
    this.phase = 'playing';
  }

  public restart(): void {
    this.resetWorld(this.selectedStartRoom);
    this.phase = 'playing';
  }

  public returnToMenu(): void {
    this.phase = 'title';
    this.menuSubscreen = 'main';
    this.resetWorld(this.selectedStartRoom);
    this.callbacks.onMenuMove?.();
  }

  public setPaused(paused: boolean): void {
    if (paused && this.phase === 'playing') {
      this.phase = 'paused';
    } else if (!paused && this.phase === 'paused') {
      this.phase = 'playing';
    }
  }

  public setBoost(held: boolean): void {
    this.boostHeld = held;
  }

  public setBrake(held: boolean): void {
    this.brakeHeld = held;
  }

  public queueTurn(delta: -1 | 1, hardTurn = false): void {
    if (this.phase !== 'playing') return;
    if (this.turnQueue.length >= 2) return;
    // Flip turn sign on the underside so Left/Right always match screen-left/screen-right
    const adjusted = this.surfaceSide === 1 ? delta : (-delta as -1 | 1);
    this.turnQueue.push(adjusted);
    // N-Gage Hard Turn (Shift / Key 2 + Left/Right): sharp 120° double-step hex turn
    if (hardTurn && this.turnQueue.length < 2) {
      this.turnQueue.push(adjusted);
    }
    this.callbacks.onTurn?.();
  }

  public setCameraGlance(dir: -1 | 0 | 1): void {
    this.cameraGlance = dir;
  }

  public toggleClassicMode(): void {
    this.classicMode = !this.classicMode;
    this.addPopup('MODE', this.classicMode ? 'CLASSIC 42' : 'BRIDGE');
    this.callbacks.onMenuMove?.();
  }

  public toggleGridMode(): void {
    this.gridMode = this.gridMode === 'hex' ? 'square' : 'hex';
    this.addPopup('GRID', this.gridMode.toUpperCase());
    this.callbacks.onMenuMove?.();
  }

  public activateStoredUtility(): boolean {
    if (this.phase !== 'playing' || !this.storedUtility) return false;
    const util = this.storedUtility;
    this.storedUtility = null;
    const hw = hexToWorld(this.headHex.q, this.headHex.r);
    if (util === 'tunnel') {
      this.surfaceSide = this.surfaceSide === 1 ? -1 : 1;
      this.flipCooldown = 0.45;
      this.turnQueue = [];
      this.addPopup('TUNNEL!', this.surfaceSide === -1 ? 'UNDERSIDE' : 'TOP SIDE');
      this.callbacks.onShockwave?.(hw.x, this.headElevation + (this.surfaceSide === 1 ? 0.06 : -0.14), hw.z, 'white');
      this.callbacks.onRoomTransition?.();
      return true;
    }
    if (util === 'hyperspace') {
      const candidates: RoomTile[] = [];
      for (const t of this.tiles.values()) {
        if (
          t.roomIndex === this.currentRoomIndex &&
          t.kind !== 'bridge' &&
          !t.hasObstacle &&
          !t.hasBreakableWall &&
          hexDistance(t, this.headHex) >= 4
        ) {
          candidates.push(t);
        }
      }
      if (candidates.length > 0) {
        const dest = candidates[Math.floor(Math.random() * candidates.length)];
        const destW = hexToWorld(dest.q, dest.r);
        this.headHex = { q: dest.q, r: dest.r };
        this.nextHex = stepHex(this.headHex, this.heading);
        this.headElevation = dest.elevation;
        this.headWorld = { x: destW.x, z: destW.z, yaw: headingToYaw(this.heading) };
        this.lastTrailPush = { x: destW.x, z: destW.z };
        this.invulnTimer = Math.max(this.invulnTimer, 0.9);
        this.addPopup('HYPERSPACE!', 'WARP');
        this.callbacks.onShockwave?.(destW.x, dest.elevation + 0.08, destW.z, 'blue');
        this.callbacks.onRoomTransition?.();
        return true;
      }
    }
    if (util === 'shield') {
      this.activePowerUp = { kind: 'shield', remaining: 12, duration: 12 };
      this.shieldActive = true;
      this.addPopup('SHIELD', 'ACTIVE 12S');
      this.callbacks.onPowerUp?.('shield');
      return true;
    }
    return false;
  }

  public cycleCameraMode(): void {
    const order: Array<'chase' | 'high' | 'close'> = ['chase', 'high', 'close'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    this.addPopup('CAM', this.cameraMode.toUpperCase());
    this.callbacks.onMenuMove?.();
  }

  public resetWorld(startRoomIndex = 0): void {
    const cleanStartRoom = Math.max(0, Math.floor(startRoomIndex));
    this.score = 0;
    this.comboCounter = 0;
    this.pathValue = 30;
    this.multiplier = 1;
    this.evolutionProgress = 0;
    this.boostEnergy = 1.0;
    this.radarAngle = 0;
    this.currentRoomIndex = cleanStartRoom;
    this.roomNumber = cleanStartRoom + 1;
    this.roomName = getRoomMeta(cleanStartRoom).name;
    this.bestRoomReached = Math.max(this.bestRoomReached, this.roomNumber);
    this.lettersCollected = [false, false, false, false, false, false];
    this.ngageCollected = [false, false, false, false, false];
    this.levelTimer = 90;
    this.lives = 1;
    this.storedUtility = null;
    this.cameraGlance = 0;
    this.seekers = [];
    this.snakesBannerTimer = 0;
    this.activeLetterIndex = 0;
    this.popups = [];
    this.crashReason = undefined;
    this.exitUnlocked = false;
    this.roomTransitionTimer = 0;
    this.voidLeaping = false;
    this.screenShake = 0;
    this.turnQueue = [];
    this.boostHeld = false;
    this.brakeHeld = false;
    this.snakeLength = 10;
    this.activePowerUp = null;
    this.shieldActive = false;
    this.invulnTimer = 0;
    this.surfaceSide = 1;

    this.tiles.clear();
    this.letterPickups.clear();
    this.powerUps.clear();
    this.pathTotalCounts.clear();
    this.pathRemainingCounts.clear();
    this.bottomPathRemainingCounts.clear();
    this.surgeTimer = 0;
    this.hitStopTimer = 0;
    this.grazeCooldown = 0;
    this.speedCellTimer = 0;
    this.speedCellMult = 1;
    this.flipCooldown = 0;
    this.colorChainKind = null;
    this.colorChainCount = 0;
    this.builtMaxRoomIndex = cleanStartRoom - 1;

    // Pre-build starting room and next room so the distant island is visible across the black void
    this.ensureRoomBuilt(cleanStartRoom);
    this.ensureRoomBuilt(cleanStartRoom + 1);

    const origin = getRoomOriginForIndex(cleanStartRoom);
    this.headHex = { q: origin.q, r: origin.r + 2 };
    this.heading = 0;
    this.nextHex = stepHex(this.headHex, this.heading);
    this.segmentProgress = 0;

    const spawnTile = this.tiles.get(hexKey(this.headHex.q, this.headHex.r));
    this.headElevation = spawnTile?.elevation ?? 0;

    const startWorld = hexToWorld(this.headHex.q, this.headHex.r);
    const startYaw = headingToYaw(this.heading);
    this.headWorld = { x: startWorld.x, z: startWorld.z, yaw: startYaw };

    // Pre-populate trail ring buffer straight backward along -heading so frame 1 never self-collides
    this.trail = [];
    const totalTrailDist = (this.snakeLength + 4) * SEGMENT_SPACING;
    const stepDist = 0.06;
    const backDx = -Math.sin(startYaw);
    const backDz = Math.cos(startYaw);
    const sampleCount = Math.ceil(totalTrailDist / stepDist);
    for (let i = 0; i <= sampleCount; i++) {
      const dist = i * stepDist;
      this.trail.push({
        x: startWorld.x + backDx * dist,
        z: startWorld.z + backDz * dist,
        yaw: startYaw,
        y: this.headElevation
      });
    }
    this.lastTrailPush = { x: startWorld.x, z: startWorld.z };

    this.visitedTileKeys = [hexKey(this.headHex.q, this.headHex.r)];
    this.updateActiveTileOutlines();
  }

  private ensureRoomBuilt(roomIndex: number): void {
    if (roomIndex <= this.builtMaxRoomIndex) return;
    for (let idx = this.builtMaxRoomIndex + 1; idx <= roomIndex; idx++) {
      const origin = getRoomOriginForIndex(idx);
      const room = buildRoom(idx, origin);
      for (const tile of room.tiles) {
        this.tiles.set(tile.key, tile);
        if (tile.crystalActive && tile.pathId > 0) {
          const pk = `${idx}:${tile.pathId}`;
          this.pathTotalCounts.set(pk, (this.pathTotalCounts.get(pk) ?? 0) + 1);
          this.pathRemainingCounts.set(pk, (this.pathRemainingCounts.get(pk) ?? 0) + 1);
        }
        if (tile.bottomCrystalActive && tile.pathId > 0) {
          const bpk = `b:${idx}:${tile.pathId}`;
          this.bottomPathRemainingCounts.set(bpk, (this.bottomPathRemainingCounts.get(bpk) ?? 0) + 1);
        }
      }
      this.letterPickups.set(idx, room.letterPickup);
      for (const pu of room.powerUps) {
        this.powerUps.set(pu.id, pu);
      }
      // Spawn roaming N-Gage AI Seekers (1 Red crystal stealer + 1 Green energy drainer) off spawn lane
      const redHex = hexToWorld(origin.q - 3, origin.r - 3);
      const greenHex = hexToWorld(origin.q + 3, origin.r - 1);
      this.seekers.push(
        {
          id: `red:${idx}`,
          kind: 'red',
          roomIndex: idx,
          side: 1,
          x: redHex.x,
          z: redHex.z,
          y: 0.45,
          vx: 0,
          vz: 0,
          targetKey: null,
          active: true,
          respawnTimer: 0
        },
        {
          id: `green:${idx}`,
          kind: 'green',
          roomIndex: idx,
          side: 1,
          x: greenHex.x,
          z: greenHex.z,
          y: 0.45,
          vx: 0,
          vz: 0,
          targetKey: null,
          active: true,
          respawnTimer: 0
        }
      );
      this.builtMaxRoomIndex = idx;
    }
  }

  public step(dt: number): void {
    // Always decay transient visual timers gently when not paused
    if (this.phase !== 'paused') {
      this.radarAngle = (this.radarAngle + dt * 1.45) % (Math.PI * 2);
      if (this.screenShake > 0) {
        this.screenShake = Math.max(0, this.screenShake - dt * 2.5);
      }
      for (const tile of this.tiles.values()) {
        if (tile.flashTimer > 0) {
          tile.flashTimer = Math.max(0, tile.flashTimer - dt * 1.15);
        }
        if ((tile.bottomFlashTimer ?? 0) > 0) {
          tile.bottomFlashTimer = Math.max(0, (tile.bottomFlashTimer ?? 0) - dt * 1.15);
        }
      }
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const p = this.popups[i];
        p.age += dt;
        p.screenOffsetY -= dt * 36;
        if (p.age >= p.duration) {
          this.popups.splice(i, 1);
        }
      }
      if (this.snakesBannerTimer > 0) {
        this.snakesBannerTimer = Math.max(0, this.snakesBannerTimer - dt);
      }
      if (this.roomTransitionTimer > 0) {
        this.roomTransitionTimer = Math.max(0, this.roomTransitionTimer - dt);
      }
    }

    if (this.phase !== 'playing') return;

    // Brief 2-4 frame hit-stop freeze on heavy pyramid smashes for crisp physical weight
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      return;
    }

    // Power-up, surge, speed-cell, countdown timer & invulnerability timers
    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    }
    if (this.surgeTimer > 0) {
      this.surgeTimer = Math.max(0, this.surgeTimer - dt);
    }
    if (this.grazeCooldown > 0) {
      this.grazeCooldown = Math.max(0, this.grazeCooldown - dt);
    }
    if (this.speedCellTimer > 0) {
      this.speedCellTimer = Math.max(0, this.speedCellTimer - dt);
      if (this.speedCellTimer <= 0) this.speedCellMult = 1;
    }
    if (this.flipCooldown > 0) {
      this.flipCooldown = Math.max(0, this.flipCooldown - dt);
    }
    this.levelTimer = Math.max(0, this.levelTimer - dt);
    if (this.levelTimer <= 0) {
      this.triggerCrash('timeout');
      return;
    }
    this.updateSeekers(dt);
    if (this.activePowerUp) {
      this.activePowerUp.remaining = Math.max(0, this.activePowerUp.remaining - dt);
      if (this.activePowerUp.remaining <= 0) {
        if (this.activePowerUp.kind === 'shield') {
          this.shieldActive = false;
        }
        this.activePowerUp = null;
      }
    }

    // Magnet radius crystal collection on active surface face
    if (this.activePowerUp?.kind === 'magnet') {
      const side = this.surfaceSide;
      for (const tile of this.tiles.values()) {
        const hasCrystal = side === 1 ? tile.crystalActive : Boolean(tile.bottomCrystalActive);
        if (
          tile.roomIndex === this.currentRoomIndex &&
          hasCrystal &&
          hexDistance(this.headHex, tile) <= 2
        ) {
          this.collectCrystal(tile, side);
        }
      }
    }

    // Boost, blue-surge, speed-cell & energy management
    let speedMult = 1.0 + Math.min(0.45, this.currentRoomIndex * 0.06);
    if (this.surgeTimer > 0) {
      speedMult *= 1.18;
    }
    if (this.speedCellTimer > 0) {
      speedMult *= this.speedCellMult;
    }
    if (this.boostHeld && this.boostEnergy > 0.02) {
      speedMult *= BOOST_MULT;
      this.boostEnergy = Math.max(0, this.boostEnergy - dt * 0.42);
      this.callbacks.onBoost?.();
    } else {
      this.boostEnergy = Math.min(1, this.boostEnergy + dt * 0.16);
      if (this.brakeHeld) {
        speedMult *= BRAKE_MULT;
      }
    }

    const hexRate = BASE_HEX_SPEED * speedMult;
    this.segmentProgress += dt * hexRate;

    while (this.segmentProgress >= 1) {
      this.segmentProgress -= 1;
      this.advanceOneHex();
      if (this.phase !== 'playing') {
        return;
      }
    }

    // Interpolate world head position & elevation between headHex and nextHex
    const pA = hexToWorld(this.headHex.q, this.headHex.r);
    const pB = hexToWorld(this.nextHex.q, this.nextHex.r);
    const t = this.segmentProgress;
    const x = pA.x + (pB.x - pA.x) * t;
    const z = pA.z + (pB.z - pA.z) * t;
    const targetYaw = headingToYaw(this.heading);
    const yaw = lerpAngle(this.headWorld.yaw, targetYaw, Math.min(1, dt * 16));
    this.headWorld = { x, z, yaw };

    const tileA = this.tiles.get(hexKey(this.headHex.q, this.headHex.r));
    const tileB = this.tiles.get(hexKey(this.nextHex.q, this.nextHex.r));
    const elevA = tileA?.elevation ?? this.headElevation;
    const elevB = tileB?.elevation ?? elevA;
    this.headElevation = elevA + (elevB - elevA) * t;

    // Push trail samples smoothly with vertical terrain height y
    const dx = x - this.lastTrailPush.x;
    const dz = z - this.lastTrailPush.z;
    const moved = Math.hypot(dx, dz);
    if (moved >= 0.045) {
      const steps = Math.max(1, Math.floor(moved / 0.045));
      for (let s = 1; s <= steps; s++) {
        const frac = s / steps;
        this.trail.unshift({
          x: this.lastTrailPush.x + dx * frac,
          z: this.lastTrailPush.z + dz * frac,
          yaw,
          y: this.headElevation
        });
      }
      this.lastTrailPush = { x, z };
      const maxSamples = Math.ceil(((this.snakeLength + 4) * SEGMENT_SPACING) / 0.04) + 32;
      if (this.trail.length > maxSamples) {
        this.trail.length = maxSamples;
      }
    }

    this.updateActiveTileOutlines();
  }

  private collectCrystal(tile: RoomTile, side: 1 | -1 = this.surfaceSide): void {
    const isTop = side === 1;
    if (isTop ? !tile.crystalActive : !tile.bottomCrystalActive) return;

    if (isTop) {
      tile.crystalActive = false;
      tile.flashTimer = 1.0;
    } else {
      tile.bottomCrystalActive = false;
      tile.bottomFlashTimer = 1.0;
    }

    this.comboCounter += 1;
    const scoreMult = this.activePowerUp?.kind === 'overdrive' ? 2 : 1;
    const activeKind = isTop ? tile.kind : (tile.bottomKind ?? tile.kind);

    // Distinct colored-tile gameplay perks:
    // - path_blue (SURGE): +0.18 boost energy + brief 18% speed surge
    // - path_green (CHARGE): 2x exit-bridge evolution progress
    // - path_yellow (GOLD): 2.5x crystal score
    const basePts = activeKind === 'path_yellow' ? 25 : 10;
    const boostGain = activeKind === 'path_blue' ? 0.18 : 0.08;
    const baseProg = this.currentRoomIndex === 0 ? 0.085 : 0.065;
    const progStep = activeKind === 'path_green' ? baseProg * 2 : baseProg;
    if (activeKind === 'path_blue') {
      this.surgeTimer = 0.9;
    }

    const pts = basePts * this.multiplier * scoreMult;
    this.addScore(pts);
    this.snakeLength = Math.min(42, this.snakeLength + 1);
    this.boostEnergy = Math.min(1, this.boostEnergy + boostGain);
    this.evolutionProgress = Math.min(1, this.evolutionProgress + progStep);

    // Rapid early multiplier ramp: every 3 consecutive crystals bumps X1 -> X2 -> X3 -> X4..X20
    if (this.comboCounter > 0 && this.comboCounter % 3 === 0 && this.multiplier < MAX_MULTIPLIER) {
      this.multiplier = Math.min(MAX_MULTIPLIER, this.multiplier + 1);
      this.addPopup(`X${this.multiplier}!`, 'COMBO');
    }

    // Track same-color crystal chain bonus (3+ in a row)
    if (activeKind.startsWith('path_')) {
      if (this.colorChainKind === activeKind) {
        this.colorChainCount += 1;
      } else {
        this.colorChainKind = activeKind;
        this.colorChainCount = 1;
      }
      if (this.colorChainCount >= 3 && this.colorChainCount % 3 === 0) {
        const chainBonus = 50 * this.multiplier * scoreMult;
        this.addScore(chainBonus);
        const label =
          activeKind === 'path_blue'
            ? 'SURGE'
            : activeKind === 'path_green'
            ? 'CHARGE'
            : 'GOLD RUSH';
        this.addPopup(label, `+${chainBonus}`, `X${this.multiplier}`);
      }
    }

    const hw = hexToWorld(tile.q, tile.r);
    const shatterColor: ShatterEvent['color'] =
      activeKind === 'path_yellow'
        ? 'yellow'
        : activeKind === 'path_green'
        ? 'green'
        : 'blue';
    this.callbacks.onShatter?.({
      x: hw.x,
      y: tile.elevation + (isTop ? 0.25 : -0.35),
      z: hw.z,
      color: shatterColor,
      count: 10
    });
    this.callbacks.onCrystal?.(this.comboCounter);

    // Path completion on both TOP and FLIPSIDE lanes
    if (tile.pathId > 0) {
      const remMap = isTop ? this.pathRemainingCounts : this.bottomPathRemainingCounts;
      const pk = isTop ? `${tile.roomIndex}:${tile.pathId}` : `b:${tile.roomIndex}:${tile.pathId}`;
      const rem = Math.max(0, (remMap.get(pk) ?? 1) - 1);
      remMap.set(pk, rem);
      if (rem === 0) {
        this.multiplier = Math.min(MAX_MULTIPLIER, this.multiplier + 1);
        const extraPath = activeKind === 'path_yellow' ? 7 : 5;
        const pathBonus = this.pathValue * this.multiplier * 10 * scoreMult;
        this.addScore(pathBonus);
        this.addPopup(isTop ? String(this.pathValue) : 'FLIP BONUS', String(pathBonus), `X${this.multiplier}`);
        this.pathValue += extraPath;
        this.snakeLength = Math.min(42, this.snakeLength + 2);
        this.evolutionProgress = Math.min(1, this.evolutionProgress + 0.28);
        this.callbacks.onPathComplete?.(this.multiplier);
        const waveColor: ShockwaveColor =
          activeKind === 'path_yellow'
            ? 'yellow'
            : activeKind === 'path_green'
            ? 'green'
            : 'blue';
        this.callbacks.onShockwave?.(hw.x, tile.elevation + (isTop ? 0.06 : -0.14), hw.z, waveColor);
      }
    }

    this.checkUnlockExit(tile.roomIndex);
  }

  private consumeShield(tile: RoomTile): void {
    this.shieldActive = false;
    if (this.activePowerUp?.kind === 'shield') {
      this.activePowerUp = null;
    }
    this.invulnTimer = 0.85;
    this.screenShake = 0.65;
    if (tile.hasObstacle) {
      tile.hasObstacle = false;
    }
    this.addPopup('SHIELD', 'BREAK');
    this.callbacks.onShieldBreak?.();
    const hw = hexToWorld(tile.q, tile.r);
    this.callbacks.onShatter?.({
      x: hw.x,
      y: tile.elevation + 0.35,
      z: hw.z,
      color: 'blue',
      count: 14
    });
    this.callbacks.onShockwave?.(hw.x, tile.elevation + 0.1, hw.z, 'blue');
  }

  private advanceOneHex(): void {
    const prevHex = { ...this.headHex };
    this.headHex = { ...this.nextHex };

    const enteredKey = hexKey(this.headHex.q, this.headHex.r);
    const enteredTile = this.tiles.get(enteredKey);

    // Locked bridge remains fatal void crash (never bypassed by shield or flip)
    if (enteredTile && enteredTile.kind === 'bridge' && !enteredTile.tileUnlocked) {
      this.triggerCrash('void');
      return;
    }

    // Outer room edge / corner: true N-Gage Snakes 180° double-sided flip onto opposite face!
    if (!enteredTile) {
      const edgeTile = this.tiles.get(hexKey(prevHex.q, prevHex.r));
      // Keep north-exit locked-bridge row fatal so straight-north locked bridge test still crashes
      const isNorthExitCol = prevHex.q === 0 && !this.exitUnlocked && this.heading === 0;
      if (!edgeTile || isNorthExitCol) {
        this.triggerCrash('void');
        return;
      }

      // Pick a guaranteed valid inward heading so corner tiles can NEVER ping-pong flip indefinitely
      const candidateOffsets = [3, 4, 2, 5, 1, 0];
      let chosenHeading = (this.heading + 3) % 6;
      let chosenNext = stepHex(prevHex, chosenHeading);
      for (const offset of candidateOffsets) {
        const h = (this.heading + offset) % 6;
        const cand = stepHex(prevHex, h);
        const candTile = this.tiles.get(hexKey(cand.q, cand.r));
        if (candTile && (candTile.kind !== 'bridge' || candTile.tileUnlocked)) {
          chosenHeading = h;
          chosenNext = cand;
          break;
        }
      }

      // Only flip surface side if barrel-roll cooldown expired (prevents mid-roll oscillation on corners)
      const didFlip = this.flipCooldown <= 0;
      if (didFlip) {
        this.surfaceSide = this.surfaceSide === 1 ? -1 : 1;
        this.flipCooldown = 0.45;
      }

      this.headHex = { ...prevHex };
      this.heading = chosenHeading;
      this.nextHex = chosenNext;
      this.headElevation = edgeTile.elevation;
      this.turnQueue = [];
      this.screenShake = 0.25;
      if (this.surfaceSide === 1) {
        edgeTile.flashTimer = 1.0;
      } else {
        edgeTile.bottomFlashTimer = 1.0;
      }

      if (didFlip) {
        const hw = hexToWorld(edgeTile.q, edgeTile.r);
        this.addPopup('FLIP!', this.surfaceSide === -1 ? 'UNDERSIDE' : 'TOP SIDE');
        this.callbacks.onShockwave?.(hw.x, edgeTile.elevation + (this.surfaceSide === 1 ? 0.06 : -0.14), hw.z, 'white');
        this.callbacks.onRoomTransition?.();
      }
      this.updateActiveTileOutlines();
      return;
    }

    // Check breakable pyramid wall on active surface face
    const sideBreakable =
      this.surfaceSide === 1
        ? Boolean(enteredTile.hasBreakableWall)
        : Boolean(enteredTile.bottomHasBreakableWall);
    if (sideBreakable) {
      if (this.surfaceSide === 1) enteredTile.hasBreakableWall = false;
      else enteredTile.bottomHasBreakableWall = false;
      const hw = hexToWorld(enteredTile.q, enteredTile.r);
      this.callbacks.onShatter?.({
        x: hw.x,
        y: enteredTile.elevation + (this.surfaceSide === 1 ? 0.3 : -0.3),
        z: hw.z,
        color: 'crash',
        count: 14
      });
      if (this.shieldActive || this.invulnTimer > 0) {
        this.addScore(150 * this.multiplier);
        this.hitStopTimer = 0.045;
        this.screenShake = 0.72;
        this.addPopup('SMASH!', `+${150 * this.multiplier}`);
      } else {
        this.boostEnergy = Math.max(0, this.boostEnergy - 0.38);
        this.snakeLength = Math.max(3, this.snakeLength - 2);
        this.addScore(100 * this.multiplier);
        this.hitStopTimer = 0.045;
        this.screenShake = 0.68;
        this.addPopup('SMASH!', `+${100 * this.multiplier}`);
        if (this.snakeLength < 4) {
          this.triggerCrash('wall');
          return;
        }
      }
    }

    // Green / Red Speed Cells on floor
    if (enteredTile.speedCell && this.surfaceSide === 1) {
      if (enteredTile.speedCell === 'fast') {
        this.speedCellMult = 1.3;
        this.speedCellTimer = 1.25;
        this.addPopup('SPEED UP', '+30%');
      } else {
        this.speedCellMult = 0.68;
        this.speedCellTimer = 1.5;
        this.addPopup('SLOW DOWN', '-32%');
      }
    }

    // Check purple impenetrable obstacle wall on active surface face
    const sideObstacle =
      this.surfaceSide === 1 ? enteredTile.hasObstacle : Boolean(enteredTile.bottomHasObstacle);
    if (sideObstacle) {
      if (this.invulnTimer > 0) {
        if (this.surfaceSide === 1) enteredTile.hasObstacle = false;
        else enteredTile.bottomHasObstacle = false;
      } else if (this.shieldActive) {
        if (this.surfaceSide === 1) enteredTile.hasObstacle = false;
        else enteredTile.bottomHasObstacle = false;
        this.consumeShield(enteredTile);
      } else {
        this.triggerCrash('wall');
        return;
      }
    }

    // Check self-collision against body segments index >= 4
    const segmentPositions = this.sampleSegmentPositions();
    let selfHit = false;
    for (let i = 4; i < segmentPositions.length; i++) {
      const seg = segmentPositions[i];
      const hw = hexToWorld(this.headHex.q, this.headHex.r);
      const dist = Math.hypot(hw.x - seg.x, hw.z - seg.z);
      if (dist < HEX_RADIUS * 0.44) {
        selfHit = true;
        break;
      }
    }
    if (selfHit) {
      if (this.invulnTimer > 0) {
        // Grace period after shield break
      } else if (this.shieldActive) {
        this.consumeShield(enteredTile);
      } else {
        this.triggerCrash('self');
        return;
      }
    }

    // Update visited tile wake ring buffer (up to 8 recent headHex keys for glowing trail wake)
    const existingIdx = this.visitedTileKeys.indexOf(enteredKey);
    if (existingIdx !== -1) {
      this.visitedTileKeys.splice(existingIdx, 1);
    }
    this.visitedTileKeys.unshift(enteredKey);
    if (this.visitedTileKeys.length > 8) {
      this.visitedTileKeys.length = 8;
    }

    // Bridge / void leap state & room transitions
    if (enteredTile.kind === 'bridge') {
      this.voidLeaping = true;
    } else {
      this.voidLeaping = false;
      if (enteredTile.roomIndex > this.currentRoomIndex) {
        this.currentRoomIndex = enteredTile.roomIndex;
        this.roomNumber = this.currentRoomIndex + 1;
        this.roomName = getRoomMeta(this.currentRoomIndex).name;
        this.bestRoomReached = Math.max(this.bestRoomReached, this.roomNumber);
        this.evolutionProgress = 0;
        this.exitUnlocked = false;
        this.roomTransitionTimer = 1.4;
        this.ensureRoomBuilt(this.currentRoomIndex + 1);
        this.addPopup('ROOM CLEAR', '+1000', `X${this.multiplier}`);
        this.addScore(1000);
        this.callbacks.onRoomTransition?.();
        const hw = hexToWorld(enteredTile.q, enteredTile.r);
        this.callbacks.onShockwave?.(hw.x, enteredTile.elevation + 0.08, hw.z, 'white');
      }
    }

    // Near-miss graze bonus: skimming adjacent purple pillar while boosting
    if (this.boostHeld && this.grazeCooldown <= 0) {
      for (const t of this.tiles.values()) {
        if (t.roomIndex !== this.currentRoomIndex) continue;
        const obs = this.surfaceSide === 1 ? t.hasObstacle : Boolean(t.bottomHasObstacle);
        if (obs && hexDistance(t, this.headHex) === 1) {
          this.grazeCooldown = 0.85;
          const grazeBonus = 25 * this.multiplier;
          this.addScore(grazeBonus);
          this.addPopup('GRAZE', `+${grazeBonus}`);
          break;
        }
      }
    }

    // Tile wake glow (white -> lavender -> blue trail) on active surface face
    if (this.surfaceSide === 1) {
      enteredTile.flashTimer = Math.max(
        enteredTile.flashTimer,
        enteredTile.crystalActive || enteredTile.kind.startsWith('path_') ? 1.0 : 0.82
      );
      if (enteredTile.crystalActive) {
        this.collectCrystal(enteredTile, 1);
      }
    } else {
      const bKind = enteredTile.bottomKind ?? enteredTile.kind;
      enteredTile.bottomFlashTimer = Math.max(
        enteredTile.bottomFlashTimer ?? 0,
        enteredTile.bottomCrystalActive || bKind.startsWith('path_') ? 1.0 : 0.82
      );
      if (enteredTile.bottomCrystalActive) {
        this.collectCrystal(enteredTile, -1);
      }
    }

    // Power-up & utility pickup
    for (const pu of this.powerUps.values()) {
      if (!pu.collected && pu.q === this.headHex.q && pu.r === this.headHex.r) {
        pu.collected = true;
        const hw = hexToWorld(enteredTile.q, enteredTile.r);
        if (pu.kind === 'extra_life') {
          this.lives += 1;
          this.addScore(250 * this.multiplier);
          this.addPopup('EXTRA SNAKE', '+1 LIFE');
          this.callbacks.onPowerUp?.(pu.kind);
          this.callbacks.onShockwave?.(hw.x, enteredTile.elevation + 0.08, hw.z, 'yellow');
          break;
        }
        if (pu.kind === 'tunnel' || pu.kind === 'hyperspace') {
          this.storedUtility = pu.kind;
          this.addScore(100 * this.multiplier);
          this.addPopup(pu.kind.toUpperCase(), 'PRESS F / 7');
          this.callbacks.onPowerUp?.(pu.kind);
          this.callbacks.onShockwave?.(hw.x, enteredTile.elevation + 0.08, hw.z, 'blue');
          break;
        }
        const duration = pu.kind === 'magnet' ? 8 : pu.kind === 'shield' ? 14 : 7;
        this.activePowerUp = { kind: pu.kind, remaining: duration, duration };
        this.shieldActive = pu.kind === 'shield';
        if (pu.kind === 'shield' && !this.storedUtility) {
          this.storedUtility = 'shield';
        }
        const label =
          pu.kind === 'magnet' ? 'MAGNET' : pu.kind === 'shield' ? 'SHIELD' : 'OVERDRIVE';
        const sub =
          pu.kind === 'magnet' ? 'PULL CRYSTALS' : pu.kind === 'shield' ? 'SAFE HIT' : '2X SCORE';
        this.addPopup(label, `${sub} ${duration}S`);
        this.callbacks.onPowerUp?.(pu.kind);
        this.callbacks.onShockwave?.(hw.x, enteredTile.elevation + 0.08, hw.z, 'green');
        break;
      }
    }

    // Check 3D Letter pickup (advances both S-N-A-K-E-S and N-G-A-G-E bonus rows)
    const letter = this.letterPickups.get(enteredTile.roomIndex);
    if (letter && !letter.collected && letter.q === this.headHex.q && letter.r === this.headHex.r) {
      letter.collected = true;
      this.lettersCollected[letter.index] = true;
      this.ngageCollected[letter.index % 5] = true;
      this.activeLetterIndex = letter.index;
      this.snakesBannerTimer = 2.4;
      const letterBonus = 1000 * this.multiplier;
      this.addScore(letterBonus);
      this.snakeLength = Math.min(42, this.snakeLength + 1);
      this.evolutionProgress = Math.min(1, this.evolutionProgress + 0.35);
      const collectedCount = this.lettersCollected.filter(Boolean).length;
      this.addPopup(`LETTER ${letter.letter}`, `${collectedCount}/6 SNAKES`, `X${this.multiplier}`);
      if (this.ngageCollected.every(Boolean)) {
        this.lives += 1;
        this.addScore(2500);
        this.ngageCollected = [false, false, false, false, false];
        this.addPopup('NGAGE', '+1 LIFE', '2500');
      }
      if (this.lettersCollected.every(Boolean)) {
        this.addScore(5000);
        this.addPopup('SNAKES', '5000', 'BONUS');
      }
      this.callbacks.onLetterPickup?.();
      const hw = hexToWorld(enteredTile.q, enteredTile.r);
      this.callbacks.onShockwave?.(hw.x, enteredTile.elevation + 0.1, hw.z, 'green');
      this.checkUnlockExit(enteredTile.roomIndex);
    }

    // Execute queued turn cleanly on hex center
    if (this.turnQueue.length > 0) {
      const turn = this.turnQueue.shift()!;
      this.heading = (this.heading + turn + 6) % 6;
    }

    this.nextHex = stepHex(this.headHex, this.heading);
    this.headElevation = enteredTile.elevation;
    this.updateActiveTileOutlines();
  }

  private checkUnlockExit(roomIndex: number): void {
    if (this.exitUnlocked || this.evolutionProgress < 1) return;
    // Classic N-Gage Stage Clear mode: emptying/filling the Evolution bar immediately clears the stage up to Stage 42
    if (this.classicMode) {
      const timeBonus = Math.max(0, Math.round(this.levelTimer)) * 10 * this.multiplier;
      this.addScore(timeBonus + 1000);
      this.addPopup('STAGE CLEAR', `+${timeBonus}`, `STAGE ${Math.min(42, this.roomNumber + 1)}`);
      this.callbacks.onRoomTransition?.();
      const nextIdx = (roomIndex + 1) % 42;
      this.currentRoomIndex = nextIdx;
      this.roomNumber = nextIdx + 1;
      this.roomName = getRoomMeta(nextIdx).name;
      this.bestRoomReached = Math.max(this.bestRoomReached, this.roomNumber);
      this.evolutionProgress = 0;
      this.exitUnlocked = false;
      this.levelTimer = 90;
      this.roomTransitionTimer = 1.4;
      this.ensureRoomBuilt(nextIdx);
      this.ensureRoomBuilt(nextIdx + 1);
      const origin = getRoomOriginForIndex(nextIdx);
      this.headHex = { q: origin.q, r: origin.r + 2 };
      this.heading = 0;
      this.nextHex = stepHex(this.headHex, this.heading);
      const spawnW = hexToWorld(this.headHex.q, this.headHex.r);
      const spawnTile = this.tiles.get(hexKey(this.headHex.q, this.headHex.r));
      this.headElevation = spawnTile?.elevation ?? 0;
      this.headWorld = { x: spawnW.x, z: spawnW.z, yaw: headingToYaw(0) };
      this.lastTrailPush = { x: spawnW.x, z: spawnW.z };
      this.surfaceSide = 1;
      this.invulnTimer = 0.8;
      this.callbacks.onShockwave?.(spawnW.x, this.headElevation + 0.08, spawnW.z, 'white');
      return;
    }
    this.exitUnlocked = true;
    for (const tile of this.tiles.values()) {
      if (tile.roomIndex === roomIndex && tile.kind === 'bridge') {
        tile.tileUnlocked = true;
        tile.flashTimer = 1.0;
      }
    }
    this.addPopup('EXIT OPEN', undefined, undefined);
  }

  private addScore(points: number): void {
    this.score += Math.floor(points);
    if (this.score > this.highScore) {
      this.highScore = this.score;
    }
  }

  private addPopup(text: string, subText?: string, multText?: string): void {
    // Keep queue compact and replace older low-priority messages cleanly so center screen never piles up
    this.popups.push({
      id: this.nextPopupId++,
      text,
      subText,
      multText,
      age: 0,
      duration: 1.05,
      screenOffsetY: 0
    });
    if (this.popups.length > 2) {
      this.popups.shift();
    }
  }

  private updateSeekers(dt: number): void {
    const roomIdx = this.currentRoomIndex;
    for (const sk of this.seekers) {
      if (sk.roomIndex !== roomIdx) continue;
      if (!sk.active) {
        sk.respawnTimer -= dt;
        if (sk.respawnTimer <= 0) {
          sk.active = true;
        }
        continue;
      }

      // Steer gently toward head (green) or nearby crystal (red)
      let targetX = this.headWorld.x;
      let targetZ = this.headWorld.z;
      if (sk.kind === 'red') {
        let bestDist = Infinity;
        for (const t of this.tiles.values()) {
          if (t.roomIndex === roomIdx && t.crystalActive && t.q !== 0) {
            const tw = hexToWorld(t.q, t.r);
            const d = Math.hypot(tw.x - sk.x, tw.z - sk.z);
            if (d < bestDist) {
              bestDist = d;
              targetX = tw.x;
              targetZ = tw.z;
              sk.targetKey = t.key;
            }
          }
        }
      }

      const dx = targetX - sk.x;
      const dz = targetZ - sk.z;
      const dist = Math.hypot(dx, dz) || 1;
      const speed = sk.kind === 'red' ? 1.15 : 0.9;
      sk.x += (dx / dist) * speed * dt;
      sk.z += (dz / dist) * speed * dt;
      sk.y = this.headElevation + 0.48;

      // Red seeker steals non-q0 crystals
      if (sk.kind === 'red' && sk.targetKey) {
        const tt = this.tiles.get(sk.targetKey);
        if (tt && tt.crystalActive) {
          const tw = hexToWorld(tt.q, tt.r);
          if (Math.hypot(tw.x - sk.x, tw.z - sk.z) < 0.35) {
            tt.crystalActive = false;
            sk.targetKey = null;
            this.addPopup('SEEKER', 'STOLE GEM');
          }
        }
      }

      // Snake head contact with seeker
      if (Math.hypot(this.headWorld.x - sk.x, this.headWorld.z - sk.z) < 0.55) {
        sk.active = false;
        sk.respawnTimer = 8;
        if (this.shieldActive || this.invulnTimer > 0) {
          this.addScore(200 * this.multiplier);
          this.addPopup('SEEKER', '+200');
        } else if (sk.kind === 'green') {
          this.boostEnergy = Math.max(0, this.boostEnergy - 0.25);
          this.screenShake = 0.35;
          this.addPopup('ENERGY DRAIN', '-BOOST');
        } else {
          this.comboCounter = Math.max(0, this.comboCounter - 1);
          this.addPopup('RED SEEKER', 'REPELLED');
        }
      }
    }
  }

  private triggerCrash(reason: CrashReason): void {
    // Extra Snake life saves the player from death (resets timer & grants brief invuln)
    if (this.lives > 1 && reason !== 'void') {
      this.lives -= 1;
      this.invulnTimer = 1.6;
      this.levelTimer = Math.max(this.levelTimer, 45);
      this.screenShake = 0.7;
      this.addPopup('EXTRA SNAKE', `${this.lives} LEFT`);
      return;
    }
    this.phase = 'gameover';
    this.crashReason = reason;
    this.screenShake = 1.0;
    this.callbacks.onShatter?.({
      x: this.headWorld.x,
      y: this.headElevation + 0.3,
      z: this.headWorld.z,
      color: 'crash',
      count: 18
    });
    this.callbacks.onCrash?.(reason, this.score);
  }

  private updateActiveTileOutlines(): void {
    const keys: string[] = [];
    const seen = new Set<string>();
    const addKey = (k: string) => {
      if (!seen.has(k) && this.tiles.has(k)) {
        seen.add(k);
        keys.push(k);
      }
    };
    addKey(hexKey(this.nextHex.q, this.nextHex.r));
    for (const vk of this.visitedTileKeys) {
      if (keys.length >= 6) break;
      addKey(vk);
    }
    this.activeTileKeys = keys;
  }

  private computeObjectiveBearing(): number {
    const origin = getRoomOriginForIndex(this.currentRoomIndex);
    let targetCoord: HexCoord = { q: origin.q, r: origin.r - 8 };
    if (!this.exitUnlocked) {
      const letter = this.letterPickups.get(this.currentRoomIndex);
      if (letter && !letter.collected) {
        targetCoord = { q: letter.q, r: letter.r };
      }
    }
    const targetWorld = hexToWorld(targetCoord.q, targetCoord.r);
    const dx = targetWorld.x - this.headWorld.x;
    const dz = targetWorld.z - this.headWorld.z;
    const worldAngle = Math.atan2(dx, -dz);
    return normalizeAngle(worldAngle - this.headWorld.yaw);
  }

  public sampleRibbonCrossSections(): TrailSample[] {
    const out: TrailSample[] = [];
    const headAttachDist = 0.32;
    const headAttach: TrailSample = {
      x: this.headWorld.x - Math.sin(this.headWorld.yaw) * headAttachDist,
      z: this.headWorld.z + Math.cos(this.headWorld.yaw) * headAttachDist,
      yaw: this.headWorld.yaw,
      y: this.headElevation
    };
    out.push(headAttach);

    if (this.trail.length === 0) {
      for (let seg = 1; seg <= this.snakeLength; seg++) {
        out.push({ ...headAttach });
      }
      return out;
    }

    let trailIdx = 0;
    let accumulated = 0;
    let prev: TrailSample = {
      x: this.headWorld.x,
      z: this.headWorld.z,
      yaw: this.headWorld.yaw,
      y: this.headElevation
    };

    for (let seg = 1; seg <= this.snakeLength; seg++) {
      const targetDist = headAttachDist + seg * SEGMENT_SPACING;
      while (trailIdx < this.trail.length) {
        const next = this.trail[trailIdx];
        const d = Math.hypot(next.x - prev.x, next.z - prev.z);
        if (accumulated + d >= targetDist) {
          const frac = d > 0.0001 ? (targetDist - accumulated) / d : 0;
          const prevY = prev.y ?? this.headElevation;
          const nextY = next.y ?? prevY;
          out.push({
            x: prev.x + (next.x - prev.x) * frac,
            z: prev.z + (next.z - prev.z) * frac,
            yaw: lerpAngle(prev.yaw, next.yaw, frac),
            y: prevY + (nextY - prevY) * frac
          });
          break;
        }
        accumulated += d;
        trailIdx++;
        prev = next;
      }
      if (out.length <= seg) {
        const last = this.trail[this.trail.length - 1];
        out.push({ ...last, y: last.y ?? this.headElevation });
      }
    }
    return out;
  }

  public sampleSegmentPositions(): TrailSample[] {
    const out: TrailSample[] = [];
    if (this.trail.length === 0) return out;

    let trailIdx = 0;
    let accumulated = 0;
    let prev = this.trail[0];

    for (let seg = 0; seg < this.snakeLength; seg++) {
      const targetDist = (seg + 0.72) * SEGMENT_SPACING;
      while (trailIdx + 1 < this.trail.length) {
        const next = this.trail[trailIdx + 1];
        const d = Math.hypot(next.x - prev.x, next.z - prev.z);
        if (accumulated + d >= targetDist) {
          const frac = d > 0.0001 ? (targetDist - accumulated) / d : 0;
          const prevY = prev.y ?? this.headElevation;
          const nextY = next.y ?? prevY;
          out.push({
            x: prev.x + (next.x - prev.x) * frac,
            z: prev.z + (next.z - prev.z) * frac,
            yaw: lerpAngle(prev.yaw, next.yaw, frac),
            y: prevY + (nextY - prevY) * frac
          });
          break;
        }
        accumulated += d;
        trailIdx++;
        prev = next;
      }
      if (out.length <= seg) {
        const last = this.trail[this.trail.length - 1];
        out.push({ ...last, y: last.y ?? this.headElevation });
      }
    }
    return out;
  }

  public getHudSnapshot(audioMuted: boolean): HudSnapshot {
    return {
      phase: this.phase,
      score: this.score,
      highScore: this.highScore,
      comboCounter: this.comboCounter,
      pathValue: this.pathValue,
      multiplier: this.multiplier,
      evolutionProgress: this.evolutionProgress,
      boostEnergy: this.boostEnergy,
      radarAngle: this.radarAngle,
      roomNumber: this.roomNumber,
      roomName: this.roomName,
      bestRoomReached: this.bestRoomReached,
      lettersCollected: [...this.lettersCollected],
      snakesBannerTimer: this.snakesBannerTimer,
      activeLetterIndex: this.activeLetterIndex,
      popups: this.popups.map((p) => ({ ...p })),
      audioMuted,
      crashReason: this.crashReason,
      exitUnlocked: this.exitUnlocked,
      roomTransitionTimer: this.roomTransitionTimer,
      voidLeaping: this.voidLeaping,
      activePowerUp: this.activePowerUp ? { ...this.activePowerUp } : null,
      shieldActive: this.shieldActive,
      menuSelection: this.menuSelection,
      selectedStartRoom: this.selectedStartRoom,
      selectedStartRoomName: getRoomMeta(this.selectedStartRoom).name,
      menuSubscreen: this.menuSubscreen,
      objectiveBearing: this.computeObjectiveBearing(),
      surfaceSide: this.surfaceSide,
      levelTimer: this.levelTimer,
      lives: this.lives,
      storedUtility: this.storedUtility,
      ngageCollected: [...this.ngageCollected],
      cameraGlance: this.cameraGlance,
      classicMode: this.classicMode,
      gridMode: this.gridMode,
      gps: this.computeGpsSnapshot()
    };
  }

  private computeGpsSnapshot(): GpsSnapshot {
    const tiles: GpsTileDot[] = [];
    const isTop = this.surfaceSide === 1;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (const t of this.tiles.values()) {
      if (t.roomIndex !== this.currentRoomIndex) continue;
      if (t.kind === 'bridge' && !t.tileUnlocked) continue;
      const w = hexToWorld(t.q, t.r);
      if (w.x < minX) minX = w.x;
      if (w.x > maxX) maxX = w.x;
      if (w.z < minZ) minZ = w.z;
      if (w.z > maxZ) maxZ = w.z;

      const obs = isTop ? t.hasObstacle : Boolean(t.bottomHasObstacle);
      const brk = isTop ? Boolean(t.hasBreakableWall) : Boolean(t.bottomHasBreakableWall);
      const cry = isTop ? t.crystalActive : Boolean(t.bottomCrystalActive);
      const kind: GpsTileDot['kind'] =
        t.kind === 'bridge'
          ? 'bridge'
          : obs
          ? 'obstacle'
          : brk
          ? 'breakable'
          : cry
          ? 'crystal'
          : 'floor';
      tiles.push({ x: w.x, z: w.z, kind });
    }

    if (!Number.isFinite(minX)) {
      minX = -5;
      maxX = 5;
      minZ = -5;
      maxZ = 5;
    }

    const letter = this.letterPickups.get(this.currentRoomIndex);
    let letterX: number | null = null;
    let letterZ: number | null = null;
    if (letter && !letter.collected) {
      const lw = hexToWorld(letter.q, letter.r);
      letterX = lw.x;
      letterZ = lw.z;
    }

    const bodyPts = this.sampleSegmentPositions().map((s) => ({ x: s.x, z: s.z }));

    return {
      minX,
      maxX,
      minZ,
      maxZ,
      tiles,
      headX: this.headWorld.x,
      headZ: this.headWorld.z,
      headYaw: this.headWorld.yaw,
      bodyPts,
      letterX,
      letterZ,
      snakeLength: this.snakeLength,
      surfaceSide: this.surfaceSide
    };
  }

  public getDebugSnapshot(audioActive: boolean): GameDebugSnapshot {
    return {
      phase: this.phase,
      score: this.score,
      highScore: this.highScore,
      comboCounter: this.comboCounter,
      pathValue: this.pathValue,
      multiplier: this.multiplier,
      evolutionProgress: this.evolutionProgress,
      boostEnergy: this.boostEnergy,
      roomNumber: this.roomNumber,
      snakeLength: this.snakeLength,
      headHex: { ...this.headHex },
      heading: this.heading,
      paused: this.phase === 'paused',
      audioActive,
      lettersCollected: [...this.lettersCollected],
      crashReason: this.crashReason,
      activePowerUp: this.activePowerUp?.kind ?? null,
      elevation: this.headElevation
    };
  }
}

export { HEX_STEP };
