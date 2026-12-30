import type {
  CrashReason,
  FloatingPopup,
  GameDebugSnapshot,
  GamePhase,
  HexCoord,
  HudSnapshot,
  LetterPickup,
  RoomTile,
  TrailSample
} from '../types';
import {
  HEX_RADIUS,
  HEX_STEP,
  headingToYaw,
  hexKey,
  hexToWorld,
  lerpAngle,
  stepHex
} from './hexMath';
import { buildRoom, getRoomOriginForIndex } from './levels';

export interface ShatterEvent {
  x: number;
  y: number;
  z: number;
  color: 'blue' | 'yellow' | 'green' | 'crash';
  count: number;
}

export interface EngineCallbacks {
  onTurn?: () => void;
  onCrystal?: (comboStep: number) => void;
  onPathComplete?: (multiplier: number) => void;
  onLetterPickup?: () => void;
  onRoomTransition?: () => void;
  onBoost?: () => void;
  onCrash?: (reason: CrashReason, finalScore: number) => void;
  onShatter?: (event: ShatterEvent) => void;
}

const SEGMENT_SPACING = 0.56;
const BASE_HEX_SPEED = 4.35; // hex cells per second
const BOOST_MULT = 1.62;
const BRAKE_MULT = 0.68;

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
  public currentRoomIndex = 0;
  public lettersCollected: boolean[] = [false, false, false, false, false, false];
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
  public snakeLength = 10;

  public tiles = new Map<string, RoomTile>();
  public letterPickups = new Map<number, LetterPickup>();
  public trail: TrailSample[] = [];
  public activeTileKeys: string[] = [];

  private turnQueue: number[] = [];
  private boostHeld = false;
  private brakeHeld = false;
  private nextPopupId = 1;
  private lastTrailPush = { x: 0, z: 0 };
  private builtMaxRoomIndex = -1;
  private pathTotalCounts = new Map<string, number>();
  private pathRemainingCounts = new Map<string, number>();
  private callbacks: EngineCallbacks;

  constructor(callbacks: EngineCallbacks = {}) {
    this.callbacks = callbacks;
    this.resetWorld();
  }

  public setHighScore(high: number): void {
    this.highScore = Math.max(this.highScore, Math.floor(high));
  }

  public startNewGame(): void {
    this.resetWorld();
    this.phase = 'playing';
  }

  public restart(): void {
    this.resetWorld();
    this.phase = 'playing';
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

  public queueTurn(delta: -1 | 1): void {
    if (this.phase !== 'playing') return;
    if (this.turnQueue.length >= 2) return;
    this.turnQueue.push(delta);
    this.callbacks.onTurn?.();
  }

  public resetWorld(): void {
    this.score = 0;
    this.comboCounter = 0;
    this.pathValue = 30;
    this.multiplier = 1;
    this.evolutionProgress = 0;
    this.boostEnergy = 1.0;
    this.radarAngle = 0;
    this.roomNumber = 1;
    this.currentRoomIndex = 0;
    this.lettersCollected = [false, false, false, false, false, false];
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

    this.tiles.clear();
    this.letterPickups.clear();
    this.pathTotalCounts.clear();
    this.pathRemainingCounts.clear();
    this.builtMaxRoomIndex = -1;

    // Pre-build Room 0 and Room 1 so the distant island is visible across the black void
    this.ensureRoomBuilt(0);
    this.ensureRoomBuilt(1);

    this.headHex = { q: 0, r: 2 };
    this.heading = 0;
    this.nextHex = stepHex(this.headHex, this.heading);
    this.segmentProgress = 0;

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
        yaw: startYaw
      });
    }
    this.lastTrailPush = { x: startWorld.x, z: startWorld.z };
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
      }
      this.letterPickups.set(idx, room.letterPickup);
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
          tile.flashTimer = Math.max(0, tile.flashTimer - dt * 2.2);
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

    // Boost & energy management
    let speedMult = 1.0 + Math.min(0.45, this.currentRoomIndex * 0.06);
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

    // Interpolate world head position between headHex and nextHex
    const pA = hexToWorld(this.headHex.q, this.headHex.r);
    const pB = hexToWorld(this.nextHex.q, this.nextHex.r);
    const t = this.segmentProgress;
    const x = pA.x + (pB.x - pA.x) * t;
    const z = pA.z + (pB.z - pA.z) * t;
    const targetYaw = headingToYaw(this.heading);
    const yaw = lerpAngle(this.headWorld.yaw, targetYaw, Math.min(1, dt * 16));
    this.headWorld = { x, z, yaw };

    // Push trail samples smoothly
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
          yaw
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

  private advanceOneHex(): void {
    this.headHex = { ...this.nextHex };

    const enteredTile = this.tiles.get(hexKey(this.headHex.q, this.headHex.r));

    // Check void or locked bridge
    if (!enteredTile || (enteredTile.kind === 'bridge' && !enteredTile.tileUnlocked)) {
      this.triggerCrash('void');
      return;
    }

    // Check purple obstacle wall
    if (enteredTile.hasObstacle) {
      this.triggerCrash('wall');
      return;
    }

    // Check self-collision against body segments index >= 4
    const segmentPositions = this.sampleSegmentPositions();
    for (let i = 4; i < segmentPositions.length; i++) {
      const seg = segmentPositions[i];
      const hw = hexToWorld(this.headHex.q, this.headHex.r);
      const dist = Math.hypot(hw.x - seg.x, hw.z - seg.z);
      if (dist < HEX_RADIUS * 0.44) {
        this.triggerCrash('self');
        return;
      }
    }

    // Bridge / void leap state & room transitions
    if (enteredTile.kind === 'bridge') {
      this.voidLeaping = true;
    } else {
      this.voidLeaping = false;
      if (enteredTile.roomIndex > this.currentRoomIndex) {
        this.currentRoomIndex = enteredTile.roomIndex;
        this.roomNumber = this.currentRoomIndex + 1;
        this.evolutionProgress = 0;
        this.exitUnlocked = false;
        this.roomTransitionTimer = 1.4;
        this.ensureRoomBuilt(this.currentRoomIndex + 1);
        this.addPopup(`ROOM ${this.roomNumber}`, '+1000', `x${this.multiplier}`);
        this.addScore(1000);
        this.callbacks.onRoomTransition?.();
      }
    }

    // Tile flash & crystal pickup
    if (enteredTile.crystalActive) {
      enteredTile.crystalActive = false;
      enteredTile.flashTimer = 1.0;

      this.comboCounter += 1;
      const pts = 10 * this.multiplier;
      this.addScore(pts);
      this.boostEnergy = Math.min(1, this.boostEnergy + 0.08);
      this.evolutionProgress = Math.min(1, this.evolutionProgress + 0.065);

      const hw = hexToWorld(enteredTile.q, enteredTile.r);
      const shatterColor: ShatterEvent['color'] =
        enteredTile.kind === 'path_yellow'
          ? 'yellow'
          : enteredTile.kind === 'path_green'
          ? 'green'
          : 'blue';
      this.callbacks.onShatter?.({
        x: hw.x,
        y: 0.25,
        z: hw.z,
        color: shatterColor,
        count: 8
      });
      this.callbacks.onCrystal?.(this.comboCounter);

      // Check path completion
      if (enteredTile.pathId > 0) {
        const pk = `${enteredTile.roomIndex}:${enteredTile.pathId}`;
        const rem = Math.max(0, (this.pathRemainingCounts.get(pk) ?? 1) - 1);
        this.pathRemainingCounts.set(pk, rem);
        if (rem === 0) {
          this.multiplier = Math.min(12, this.multiplier + 1);
          const pathBonus = this.pathValue * this.multiplier * 10;
          this.addScore(pathBonus);
          this.addPopup(String(this.pathValue), String(pathBonus), `x${this.multiplier}`);
          this.pathValue += 5;
          this.snakeLength = Math.min(42, this.snakeLength + 2);
          this.evolutionProgress = Math.min(1, this.evolutionProgress + 0.28);
          this.callbacks.onPathComplete?.(this.multiplier);
        }
      }

      this.checkUnlockExit(enteredTile.roomIndex);
    } else if (enteredTile.kind.startsWith('path_')) {
      enteredTile.flashTimer = Math.max(enteredTile.flashTimer, 0.55);
    }

    // Check 3D Letter pickup
    const letter = this.letterPickups.get(enteredTile.roomIndex);
    if (letter && !letter.collected && letter.q === this.headHex.q && letter.r === this.headHex.r) {
      letter.collected = true;
      this.lettersCollected[letter.index] = true;
      this.activeLetterIndex = letter.index;
      this.snakesBannerTimer = 2.4;
      const letterBonus = 1000 * this.multiplier;
      this.addScore(letterBonus);
      this.evolutionProgress = Math.min(1, this.evolutionProgress + 0.35);
      this.addPopup(letter.letter, String(letterBonus), `x${this.multiplier}`);
      if (this.lettersCollected.every(Boolean)) {
        this.addScore(5000);
        this.addPopup('SNAKES!', '5000', 'BONUS');
      }
      this.callbacks.onLetterPickup?.();
      this.checkUnlockExit(enteredTile.roomIndex);
    }

    // Execute queued turn cleanly on hex center
    if (this.turnQueue.length > 0) {
      const turn = this.turnQueue.shift()!;
      this.heading = (this.heading + turn + 6) % 6;
    }

    this.nextHex = stepHex(this.headHex, this.heading);
  }

  private checkUnlockExit(roomIndex: number): void {
    if (this.exitUnlocked || this.evolutionProgress < 1) return;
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
    this.popups.push({
      id: this.nextPopupId++,
      text,
      subText,
      multText,
      age: 0,
      duration: 1.35,
      screenOffsetY: 0
    });
    if (this.popups.length > 5) {
      this.popups.shift();
    }
  }

  private triggerCrash(reason: CrashReason): void {
    this.phase = 'gameover';
    this.crashReason = reason;
    this.screenShake = 1.0;
    this.callbacks.onShatter?.({
      x: this.headWorld.x,
      y: 0.3,
      z: this.headWorld.z,
      color: 'crash',
      count: 16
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
    addKey(hexKey(this.headHex.q, this.headHex.r));
    const backHex = stepHex(this.headHex, (this.heading + 3) % 6);
    addKey(hexKey(backHex.q, backHex.r));
    this.activeTileKeys = keys;
  }

  public sampleRibbonCrossSections(): TrailSample[] {
    const out: TrailSample[] = [];
    const headAttachDist = 0.32;
    const headAttach: TrailSample = {
      x: this.headWorld.x - Math.sin(this.headWorld.yaw) * headAttachDist,
      z: this.headWorld.z + Math.cos(this.headWorld.yaw) * headAttachDist,
      yaw: this.headWorld.yaw
    };
    out.push(headAttach);

    if (this.trail.length === 0) {
      for (let seg = 1; seg <= this.snakeLength; seg++) {
        out.push({ ...headAttach });
      }
      return out;
    }

    // Build distance curve starting from headWorld -> trail[0..N]
    let trailIdx = 0;
    let accumulated = 0;
    let prev: TrailSample = { x: this.headWorld.x, z: this.headWorld.z, yaw: this.headWorld.yaw };

    for (let seg = 1; seg <= this.snakeLength; seg++) {
      const targetDist = headAttachDist + seg * SEGMENT_SPACING;
      while (trailIdx < this.trail.length) {
        const next = this.trail[trailIdx];
        const d = Math.hypot(next.x - prev.x, next.z - prev.z);
        if (accumulated + d >= targetDist) {
          const frac = d > 0.0001 ? (targetDist - accumulated) / d : 0;
          out.push({
            x: prev.x + (next.x - prev.x) * frac,
            z: prev.z + (next.z - prev.z) * frac,
            yaw: lerpAngle(prev.yaw, next.yaw, frac)
          });
          break;
        }
        accumulated += d;
        trailIdx++;
        prev = next;
      }
      if (out.length <= seg) {
        const last = this.trail[this.trail.length - 1];
        out.push({ ...last });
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
          out.push({
            x: prev.x + (next.x - prev.x) * frac,
            z: prev.z + (next.z - prev.z) * frac,
            yaw: lerpAngle(prev.yaw, next.yaw, frac)
          });
          break;
        }
        accumulated += d;
        trailIdx++;
        prev = next;
      }
      if (out.length <= seg) {
        const last = this.trail[this.trail.length - 1];
        out.push({ ...last });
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
      lettersCollected: [...this.lettersCollected],
      snakesBannerTimer: this.snakesBannerTimer,
      activeLetterIndex: this.activeLetterIndex,
      popups: this.popups.map((p) => ({ ...p })),
      audioMuted,
      crashReason: this.crashReason,
      exitUnlocked: this.exitUnlocked,
      roomTransitionTimer: this.roomTransitionTimer,
      voidLeaping: this.voidLeaping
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
      crashReason: this.crashReason
    };
  }
}

export { HEX_STEP };
