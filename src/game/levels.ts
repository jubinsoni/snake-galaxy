import type {
  HexCoord,
  LetterPickup,
  PowerUpKind,
  PowerUpPickup,
  RoomTheme,
  RoomTile,
  TileKind
} from '../types';
import { hexKey } from './hexMath';

const SNAKES_LETTERS: readonly ('S' | 'N' | 'A' | 'K' | 'E' | 'S')[] = ['S', 'N', 'A', 'K', 'E', 'S'];

export const STARTER_ROOM_COUNT = 6;

interface RoomArchetype {
  name: string;
  theme: RoomTheme;
}

const ROOM_ARCHETYPES: readonly RoomArchetype[] = [
  { name: 'FIRST BITE', theme: 'inferno' },
  { name: 'DOUBLE DIAMOND', theme: 'crimson' },
  { name: 'CYBER RIDGE', theme: 'cyber_teal' },
  { name: 'VIOLET DOME', theme: 'dome_dusk' },
  { name: 'DOUBLE CROSS', theme: 'cyber_teal' },
  { name: 'VOID GAUNTLET', theme: 'violet_void' }
];

export function getRoomMeta(roomIndex: number): { name: string; theme: RoomTheme } {
  const idx = ((roomIndex % STARTER_ROOM_COUNT) + STARTER_ROOM_COUNT) % STARTER_ROOM_COUNT;
  const arch = ROOM_ARCHETYPES[idx];
  return { name: arch.name, theme: arch.theme };
}

export interface RoomDefinition {
  roomIndex: number;
  roomName: string;
  baseTheme: RoomTheme;
  spawnHex: HexCoord;
  spawnHeading: number;
  exitBridgeStart: HexCoord;
  nextRoomEntry: HexCoord;
  tiles: RoomTile[];
  letterPickup: LetterPickup;
  powerUps: PowerUpPickup[];
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function computeTileElevation(archetypeIdx: number, dq: number, dr: number, kind: TileKind): number {
  if (kind === 'bridge') return 0;
  // Taper smoothly to 0 at north exit (dq===0 && dr<=-5) and south entry (dq===0 && dr>=4)
  if (dq === 0 && (dr <= -5 || dr >= 4)) return 0;

  let raw = 0;
  if (archetypeIdx === 2) {
    // CYBER RIDGE: gentle lateral wave elevation across the board
    const lat = Math.sin(dq * 0.65) * 0.28 + Math.cos((dr + 1) * 0.32) * 0.22 + 0.32;
    raw = Math.max(0, lat);
  } else if (archetypeIdx === 3) {
    // VIOLET DOME: smooth radial dome curve matching frame_07 & frame_09
    const dist = Math.hypot(dq * 1.12, (dr + 1) * 0.86);
    raw = Math.max(0, 1.08 * Math.exp(-(dist * dist) / 26));
  } else if (archetypeIdx === 5) {
    // VOID GAUNTLET: subtle elevated spine ridge
    const dist = Math.hypot(dq * 1.35, (dr + 1) * 0.72);
    raw = Math.max(0, 0.55 * Math.exp(-(dist * dist) / 22));
  }

  if (raw <= 0) return 0;

  const northDist = Math.hypot(dq * 1.1, Math.max(0, dr - -5));
  const southDist = Math.hypot(dq * 1.1, Math.max(0, 4 - dr));
  const taper = smoothstep(0, 2.4, northDist) * smoothstep(0, 2.4, southDist);
  return Number((raw * taper).toFixed(3));
}

export function buildRoom(roomIndex: number, origin: HexCoord): RoomDefinition {
  const archetypeIdx = ((roomIndex % STARTER_ROOM_COUNT) + STARTER_ROOM_COUNT) % STARTER_ROOM_COUNT;
  const meta = getRoomMeta(roomIndex);
  const baseTheme = meta.theme;
  const tileMap = new Map<string, RoomTile>();

  const putTile = (
    dq: number,
    dr: number,
    kind: TileKind = 'floor',
    options: Partial<RoomTile> = {}
  ): RoomTile => {
    const q = origin.q + dq;
    const r = origin.r + dr;
    const key = hexKey(q, r);
    const existing = tileMap.get(key);
    const elevation = options.elevation ?? computeTileElevation(archetypeIdx, dq, dr, kind);
    if (existing) {
      Object.assign(existing, { kind, elevation, ...options });
      if (kind === 'bridge') existing.elevation = 0;
      return existing;
    }
    const tile: RoomTile = {
      key,
      q,
      r,
      roomIndex,
      baseTheme,
      kind,
      elevation: kind === 'bridge' ? 0 : elevation,
      hasObstacle: false,
      crystalActive: false,
      pathId: 0,
      flashTimer: 0,
      tileUnlocked: kind !== 'bridge',
      ...options
    };
    tileMap.set(key, tile);
    return tile;
  };

  // 1. Sculpt room silhouette based on archetype
  if (archetypeIdx === 4) {
    // DOUBLE CROSS: distinct cross-shaped arena
    for (let dq = -5; dq <= 5; dq++) {
      const rMin = -7 - Math.floor(dq * 0.5);
      const rMax = 5 - Math.floor(dq * 0.5);
      for (let dr = rMin; dr <= rMax; dr++) {
        const inVerticalArm = Math.abs(dq) <= 2;
        const inHorizontalArm = dr >= -3 - Math.floor(dq * 0.5) && dr <= 1 - Math.floor(dq * 0.5);
        if (inVerticalArm || inHorizontalArm) {
          putTile(dq, dr, 'floor');
        }
      }
    }
  } else if (archetypeIdx === 5) {
    // VOID GAUNTLET: narrow sculpted violet island + upper yellow hub
    for (let dq = -4; dq <= 4; dq++) {
      const rMin = -7 - Math.floor(dq * 0.5);
      const rMax = 5 - Math.floor(dq * 0.5);
      for (let dr = rMin; dr <= rMax; dr++) {
        const narrow = Math.abs(dq) <= 2 || (dr <= -2 && dr >= -6);
        if (narrow) {
          putTile(dq, dr, 'floor');
        }
      }
    }
  } else {
    // Classic sculpted floating hex island (~9x13 hexes)
    for (let dq = -5; dq <= 5; dq++) {
      const rMin = -7 - Math.floor(dq * 0.5);
      const rMax = 5 - Math.floor(dq * 0.5);
      for (let dr = rMin; dr <= rMax; dr++) {
        const edgeDist = Math.min(
          Math.abs(dq + 5),
          Math.abs(5 - dq),
          Math.abs(dr - rMin),
          Math.abs(rMax - dr)
        );
        const hash = Math.abs((dq * 73856093) ^ (dr * 19349663) ^ ((roomIndex + 1) * 83492791)) % 11;
        if (archetypeIdx === 0 && edgeDist === 0 && hash < 3 && dq !== 0) {
          continue;
        }
        if (archetypeIdx === 1 && edgeDist === 0 && Math.abs(dq) >= 4 && Math.abs(dr + 1) >= 4) {
          continue;
        }
        putTile(dq, dr, 'floor');
      }
    }
  }

  // Ensure guaranteed solid spawn & trailing runway around (0, -4..+6)
  for (let dr = -4; dr <= 6; dr++) {
    putTile(0, dr, 'floor');
    putTile(-1, dr, 'floor');
    putTile(1, dr, 'floor');
  }

  // Gold/Ochre perimeter rim & crimson divider accents for cyber_teal rooms (frame_12, frame_14)
  if (baseTheme === 'cyber_teal') {
    for (const tile of tileMap.values()) {
      const dq = tile.q - origin.q;
      const dr = tile.r - origin.r;
      const hasMissingNeighbor =
        !tileMap.has(hexKey(tile.q + 1, tile.r)) ||
        !tileMap.has(hexKey(tile.q - 1, tile.r)) ||
        !tileMap.has(hexKey(tile.q, tile.r + 1)) ||
        !tileMap.has(hexKey(tile.q, tile.r - 1)) ||
        !tileMap.has(hexKey(tile.q + 1, tile.r - 1)) ||
        !tileMap.has(hexKey(tile.q - 1, tile.r + 1));
      if (hasMissingNeighbor && !(dq === 0 && (dr <= -5 || dr >= 4))) {
        tile.colorOverride = 0xba7c12;
      } else if (archetypeIdx === 2 && dr === -2 - Math.floor(dq * 0.5)) {
        tile.colorOverride = 0x8c1030;
      }
    }
  }

  // Yellow 7-hex ring hub on VIOLET DOME (3) and VOID GAUNTLET (5) (frame_09)
  if (archetypeIdx === 3 || archetypeIdx === 5) {
    const hubCenter: [number, number] = archetypeIdx === 3 ? [2, -4] : [-2, -4];
    const ringOffsets: Array<[number, number]> = [
      [0, -1],
      [1, -1],
      [1, 0],
      [0, 1],
      [-1, 1],
      [-1, 0]
    ];
    putTile(hubCenter[0], hubCenter[1], 'floor', { colorOverride: 0x382058 });
    for (const [rq, rr] of ringOffsets) {
      putTile(hubCenter[0] + rq, hubCenter[1] + rr, 'floor', { colorOverride: 0xb6a410 });
    }
  }

  // 2. Crystal Power Paths
  if (archetypeIdx === 0) {
    // CRITICAL ROOM 1 INVARIANT: Blue crystal lane on (0,1)->(0,0)->(0,-1)->(0,-2)
    const bluePathOffsets: Array<[number, number]> = [
      [0, 1],
      [0, 0],
      [0, -1],
      [0, -2],
      [1, -3],
      [2, -4],
      [3, -5]
    ];
    for (const [dq, dr] of bluePathOffsets) {
      putTile(dq, dr, 'path_blue', { crystalActive: true, pathId: 1, hasObstacle: false });
    }

    const greenYellowOffsets: Array<[number, number, TileKind]> = [
      [-2, 2, 'path_green'],
      [-2, 1, 'path_green'],
      [-2, 0, 'path_green'],
      [-2, -1, 'path_yellow'],
      [-2, -2, 'path_yellow'],
      [-1, -3, 'path_yellow'],
      [0, -4, 'path_yellow']
    ];
    for (const [dq, dr, kind] of greenYellowOffsets) {
      putTile(dq, dr, kind, { crystalActive: true, pathId: 2, hasObstacle: false });
    }

    const rightOffsets: Array<[number, number, TileKind]> = [
      [2, 2, 'path_blue'],
      [3, 1, 'path_blue'],
      [3, 0, 'path_blue'],
      [3, -1, 'path_yellow'],
      [2, -1, 'path_yellow'],
      [1, -1, 'path_yellow']
    ];
    for (const [dq, dr, kind] of rightOffsets) {
      putTile(dq, dr, kind, { crystalActive: true, pathId: 3, hasObstacle: false });
    }
  } else if (archetypeIdx === 1 || archetypeIdx === 4) {
    // Twin symmetric diamond / cross crystal lanes
    const lane1: Array<[number, number, TileKind]> = [
      [0, 1, 'path_blue'],
      [0, 0, 'path_blue'],
      [-1, -1, 'path_blue'],
      [-2, -1, 'path_blue'],
      [-2, -2, 'path_yellow'],
      [-1, -3, 'path_yellow']
    ];
    const lane2: Array<[number, number, TileKind]> = [
      [1, 0, 'path_green'],
      [2, -1, 'path_green'],
      [2, -2, 'path_green'],
      [2, -3, 'path_yellow'],
      [1, -4, 'path_yellow'],
      [0, -4, 'path_yellow']
    ];
    const lane3: Array<[number, number, TileKind]> = [
      [-1, 3, 'path_blue'],
      [-2, 3, 'path_blue'],
      [-3, 2, 'path_green'],
      [-3, 1, 'path_green'],
      [2, 1, 'path_blue'],
      [3, 0, 'path_blue']
    ];
    for (const [dq, dr, kind] of lane1) {
      putTile(dq, dr, kind, { crystalActive: true, pathId: 1, hasObstacle: false });
    }
    for (const [dq, dr, kind] of lane2) {
      putTile(dq, dr, kind, { crystalActive: true, pathId: 2, hasObstacle: false });
    }
    for (const [dq, dr, kind] of lane3) {
      putTile(dq, dr, kind, { crystalActive: true, pathId: 3, hasObstacle: false });
    }
  } else {
    // Curved Dome / Ridge / Void Gauntlet paths
    const lane1: Array<[number, number, TileKind]> = [
      [0, 1, 'path_blue'],
      [0, 0, 'path_blue'],
      [0, -1, 'path_blue'],
      [1, -2, 'path_blue'],
      [1, -3, 'path_yellow'],
      [0, -4, 'path_yellow']
    ];
    const lane2: Array<[number, number, TileKind]> = [
      [-1, 1, 'path_green'],
      [-2, 1, 'path_green'],
      [-2, 0, 'path_green'],
      [-2, -1, 'path_yellow'],
      [-1, -2, 'path_yellow'],
      [-1, -3, 'path_yellow']
    ];
    const lane3: Array<[number, number, TileKind]> = [
      [2, 1, 'path_blue'],
      [3, 0, 'path_blue'],
      [3, -1, 'path_blue'],
      [3, -2, 'path_green'],
      [2, -2, 'path_green']
    ];
    for (const [dq, dr, kind] of lane1) {
      putTile(dq, dr, kind, { crystalActive: true, pathId: 1, hasObstacle: false });
    }
    for (const [dq, dr, kind] of lane2) {
      putTile(dq, dr, kind, { crystalActive: true, pathId: 2, hasObstacle: false });
    }
    for (const [dq, dr, kind] of lane3) {
      if (tileMap.has(hexKey(origin.q + dq, origin.r + dr))) {
        putTile(dq, dr, kind, { crystalActive: true, pathId: 3, hasObstacle: false });
      }
    }
  }

  // 3. Green 7-hex Letter Pad
  const padSide = archetypeIdx === 1 || archetypeIdx === 4 ? 3 : -3;
  const padCenter: [number, number] =
    archetypeIdx === 5
      ? [2, -4]
      : [padSide, archetypeIdx === 1 || archetypeIdx === 4 ? -4 : -3];
  const padNeighbors: Array<[number, number]> = [
    [0, 0],
    [0, -1],
    [1, -1],
    [1, 0],
    [0, 1],
    [-1, 1],
    [-1, 0]
  ];
  for (const [nq, nr] of padNeighbors) {
    putTile(padCenter[0] + nq, padCenter[1] + nr, 'letter_pad', {
      hasObstacle: false,
      crystalActive: false
    });
  }

  // 4. Purple 3D Hex Obstacle Clusters (never blocking dq === 0 or letter pad or crystal paths)
  const obstacleClustersByArchetype: Record<number, Array<[number, number]>> = {
    0: [
      [-3, -2],
      [-4, -2],
      [2, 0],
      [2, -2],
      [-3, 1],
      [-4, 2],
      [1, -5],
      [2, -6]
    ],
    1: [
      [-1, 1],
      [-1, -2],
      [1, -1],
      [1, -2],
      [-4, 1],
      [4, -3],
      [-2, -4]
    ],
    2: [
      [-3, 0],
      [-3, -1],
      [-3, -2],
      [3, -3],
      [4, -4],
      [1, -5]
    ],
    3: [
      [-1, 0],
      [-3, 1],
      [2, -1],
      [-2, -4]
    ],
    4: [
      [-2, -3],
      [-2, 0],
      [1, 1],
      [2, 0],
      [-1, -5]
    ],
    5: [
      [-1, 0],
      [1, -1],
      [-2, -2],
      [1, -5]
    ]
  };

  const cluster = obstacleClustersByArchetype[archetypeIdx] ?? obstacleClustersByArchetype[0];
  for (const [cq, cr] of cluster) {
    const dq = roomIndex >= STARTER_ROOM_COUNT && roomIndex % 2 === 1 ? -cq : cq;
    const dr = cr;
    if (dq === 0) continue; // Never block q === 0 spawn/exit lane
    const key = hexKey(origin.q + dq, origin.r + dr);
    const tile = tileMap.get(key);
    if (tile && tile.kind === 'floor' && !tile.colorOverride) {
      tile.hasObstacle = true;
    }
  }

  // 5. North Void-Leap Exit Bridge spanning 4 hexes over black void into the next island
  putTile(0, -5, 'floor', { hasObstacle: false, elevation: 0 });
  putTile(0, -6, 'floor', { hasObstacle: false, elevation: 0 });
  putTile(0, -7, 'floor', { hasObstacle: false, elevation: 0 });

  for (let b = 1; b <= 4; b++) {
    putTile(0, -7 - b, 'bridge', {
      hasObstacle: false,
      crystalActive: false,
      tileUnlocked: false,
      elevation: 0
    });
  }

  // 6. Power-Up Pickups (strictly off q=0 in Room 0 / FIRST BITE; placed on valid open floor tiles)
  const desiredPowerUps: Array<{ dq: number; dr: number; kind: PowerUpKind }> =
    archetypeIdx === 0
      ? [
          { dq: -4, dr: 0, kind: 'magnet' },
          { dq: 3, dr: -2, kind: 'overdrive' },
          { dq: -3, dr: -3, kind: 'tunnel' },
          { dq: 2, dr: 1, kind: 'extra_life' }
        ]
      : archetypeIdx === 1
      ? [
          { dq: -3, dr: -1, kind: 'shield' },
          { dq: 2, dr: 2, kind: 'overdrive' },
          { dq: -2, dr: -4, kind: 'hyperspace' },
          { dq: 3, dr: -3, kind: 'tunnel' }
        ]
      : archetypeIdx === 2
      ? [
          { dq: -2, dr: 2, kind: 'magnet' },
          { dq: 3, dr: -4, kind: 'shield' },
          { dq: -3, dr: -2, kind: 'hyperspace' }
        ]
      : archetypeIdx === 3
      ? [
          { dq: -3, dr: -1, kind: 'shield' },
          { dq: 2, dr: -4, kind: 'overdrive' },
          { dq: -2, dr: 2, kind: 'tunnel' }
        ]
      : archetypeIdx === 4
      ? [
          { dq: -3, dr: -1, kind: 'magnet' },
          { dq: 3, dr: -2, kind: 'overdrive' },
          { dq: -2, dr: 2, kind: 'hyperspace' }
        ]
      : [
          { dq: -2, dr: -4, kind: 'shield' },
          { dq: 2, dr: -1, kind: 'overdrive' },
          { dq: -3, dr: 0, kind: 'tunnel' },
          { dq: 3, dr: -3, kind: 'extra_life' }
        ];

  const powerUps: PowerUpPickup[] = [];
  for (let i = 0; i < desiredPowerUps.length; i++) {
    const spec = desiredPowerUps[i];
    if (archetypeIdx === 0 && spec.dq === 0) continue; // Hard guard: zero power-ups on q=0 in Room 1
    const key = hexKey(origin.q + spec.dq, origin.r + spec.dr);
    const tile = tileMap.get(key);
    if (tile && !tile.hasObstacle && !tile.crystalActive && tile.kind !== 'bridge') {
      powerUps.push({
        id: `${roomIndex}:${i}:${spec.kind}`,
        kind: spec.kind,
        q: origin.q + spec.dq,
        r: origin.r + spec.dr,
        roomIndex,
        collected: false
      });
    }
  }

  const letterIdx = roomIndex % SNAKES_LETTERS.length;
  const letterPickup: LetterPickup = {
    letter: SNAKES_LETTERS[letterIdx],
    index: letterIdx,
    q: origin.q + padCenter[0],
    r: origin.r + padCenter[1],
    roomIndex,
    collected: false
  };

  // Place Breakable Pyramid Walls & Green/Red Speed Cells (always off q=0 in Room 1)
  const breakableCoords: Array<[number, number]> = [
    [-3, 1],
    [3, -3],
    [-1, -5]
  ];
  for (const [bdq, bdr] of breakableCoords) {
    if (bdq === 0) continue;
    const bt = tileMap.get(hexKey(origin.q + bdq, origin.r + bdr));
    if (bt && bt.kind === 'floor' && !bt.hasObstacle && !bt.crystalActive && !bt.colorOverride) {
      bt.hasBreakableWall = true;
    }
  }
  const speedCoords: Array<[number, number, 'fast' | 'slow']> = [
    [-1, 0, 'fast'],
    [1, -1, 'slow']
  ];
  for (const [sdq, sdr, mode] of speedCoords) {
    if (sdq === 0) continue;
    const st = tileMap.get(hexKey(origin.q + sdq, origin.r + sdr));
    if (st && st.kind === 'floor' && !st.hasObstacle && !st.hasBreakableWall && !st.crystalActive) {
      st.speedCell = mode;
    }
  }

  // Populate equivalent mirrored flipside map (underside crystals, power paths, and pillars)
  for (const tile of tileMap.values()) {
    if (tile.kind === 'bridge') {
      tile.bottomKind = 'bridge';
      tile.bottomHasObstacle = false;
      tile.bottomHasBreakableWall = false;
      tile.bottomCrystalActive = false;
      tile.bottomFlashTimer = 0;
      continue;
    }
    const dq = tile.q - origin.q;
    const dr = tile.r - origin.r;
    // Reflect left-right across hex x-axis: (dq, dr) -> (-dq, dr + dq)
    const mirror = tileMap.get(hexKey(origin.q - dq, origin.r + dr + dq));
    const src = mirror && mirror.kind !== 'bridge' ? mirror : tile;
    tile.bottomKind = src.kind === 'letter_pad' ? 'floor' : src.kind;
    tile.bottomCrystalActive = src.crystalActive;
    // Keep central corridor AND all outer edge/corner tiles clear of underside pillars so flips are never unfair
    const isOuterEdge =
      !tileMap.has(hexKey(tile.q + 1, tile.r)) ||
      !tileMap.has(hexKey(tile.q - 1, tile.r)) ||
      !tileMap.has(hexKey(tile.q, tile.r + 1)) ||
      !tileMap.has(hexKey(tile.q, tile.r - 1)) ||
      !tileMap.has(hexKey(tile.q + 1, tile.r - 1)) ||
      !tileMap.has(hexKey(tile.q - 1, tile.r + 1));
    const safeEdge = isOuterEdge || (dq === 0 && dr >= -4 && dr <= 4);
    tile.bottomHasObstacle = safeEdge ? false : src.hasObstacle && !src.crystalActive;
    tile.bottomHasBreakableWall = safeEdge
      ? false
      : Boolean(src.hasBreakableWall) && !src.crystalActive && !tile.bottomHasObstacle;
    tile.bottomFlashTimer = 0;
  }

  return {
    roomIndex,
    roomName: meta.name,
    baseTheme,
    spawnHex: { q: origin.q, r: origin.r + 2 },
    spawnHeading: 0,
    exitBridgeStart: { q: origin.q, r: origin.r - 8 },
    nextRoomEntry: { q: origin.q, r: origin.r - 18 },
    tiles: Array.from(tileMap.values()),
    letterPickup,
    powerUps
  };
}

export function getRoomOriginForIndex(roomIndex: number): HexCoord {
  // Each room spans dr = -7..+6 with bridge at -8..-11; spacing by -18 leaves a clean 4-hex void gap
  return { q: 0, r: -18 * roomIndex };
}
