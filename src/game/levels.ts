import type { HexCoord, LetterPickup, RoomTile, TileKind } from '../types';
import { hexKey } from './hexMath';

const SNAKES_LETTERS: readonly ('S' | 'N' | 'A' | 'K' | 'E' | 'S')[] = ['S', 'N', 'A', 'K', 'E', 'S'];

export interface RoomDefinition {
  roomIndex: number;
  baseTheme: 'orange' | 'red';
  spawnHex: HexCoord;
  spawnHeading: number;
  exitBridgeStart: HexCoord;
  nextRoomEntry: HexCoord;
  tiles: RoomTile[];
  letterPickup: LetterPickup;
}

export function buildRoom(roomIndex: number, origin: HexCoord): RoomDefinition {
  const baseTheme: 'orange' | 'red' = roomIndex % 2 === 0 ? 'orange' : 'red';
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
    if (existing) {
      Object.assign(existing, { kind, ...options });
      return existing;
    }
    const tile: RoomTile = {
      key,
      q,
      r,
      roomIndex,
      baseTheme,
      kind,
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

  // Sculpt an organic multi-wing hex island (~9x13 hexes) with jagged outer edges over black void
  for (let dq = -5; dq <= 5; dq++) {
    const rMin = -7 - Math.floor(dq * 0.5);
    const rMax = 5 - Math.floor(dq * 0.5);
    for (let dr = rMin; dr <= rMax; dr++) {
      // Deterministic edge cutouts for classic floating island silhouette
      const edgeDist = Math.min(Math.abs(dq + 5), Math.abs(5 - dq), Math.abs(dr - rMin), Math.abs(rMax - dr));
      const hash = Math.abs((dq * 73856093) ^ (dr * 19349663) ^ ((roomIndex + 1) * 83492791)) % 11;
      if (edgeDist === 0 && hash < 3 && dq !== 0) {
        continue;
      }
      // Keep central runway & exit strip solid
      putTile(dq, dr, 'floor');
    }
  }

  // Ensure guaranteed solid spawn & trailing runway around (0, -4..+6)
  for (let dr = -4; dr <= 6; dr++) {
    putTile(0, dr, 'floor');
    putTile(-1, dr, 'floor');
    putTile(1, dr, 'floor');
  }

  // Power Path 1: Blue crystal lane directly ahead of spawn (for immediate forward collection)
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

  // Power Path 2: Green -> Yellow multi-color lane along the left/center corridor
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

  // Power Path 3: Right-wing blue/yellow loop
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

  // Green 7-hex Letter Pad centered on (-3, -4) or alternating side per room
  const padSide = roomIndex % 2 === 0 ? -3 : 3;
  const padCenter: [number, number] = [padSide, roomIndex % 2 === 0 ? -3 : -5];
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

  // Purple 3D Hex Obstacle Clusters (placed carefully off the spawn runway and off paths)
  const obstacleClusters: Array<Array<[number, number]>> = [
    [
      [-1, 0],
      [-1, -1]
    ],
    [
      [2, 0],
      [2, -2]
    ],
    [
      [-3, 1],
      [-4, 2]
    ],
    [
      [1, -5],
      [2, -6]
    ]
  ];

  // Rotate/shift cluster variation slightly by roomIndex while keeping (0, -3..5) completely clear
  for (let c = 0; c < obstacleClusters.length; c++) {
    const cluster = obstacleClusters[c];
    for (const [cq, cr] of cluster) {
      const dq = roomIndex % 2 === 0 ? cq : -cq;
      const dr = roomIndex % 2 === 0 ? cr : cr - Math.floor(dq * 0.2);
      // Never block spawn column dq === 0 or letter pad or paths
      if (dq === 0) continue;
      const key = hexKey(origin.q + dq, origin.r + dr);
      const tile = tileMap.get(key);
      if (tile && tile.kind === 'floor') {
        tile.hasObstacle = true;
      }
    }
  }

  // North Void-Leap Exit Bridge spanning 4 hexes over black void into the next island
  // Make sure tiles at (0, -6) and (0, -7) exist, then gap + 4 bridge tiles at (0, -8..-11)
  putTile(0, -5, 'floor', { hasObstacle: false });
  putTile(0, -6, 'floor', { hasObstacle: false });
  putTile(0, -7, 'floor', { hasObstacle: false });

  for (let b = 1; b <= 4; b++) {
    putTile(0, -7 - b, 'bridge', {
      hasObstacle: false,
      crystalActive: false,
      tileUnlocked: false
    });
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

  return {
    roomIndex,
    baseTheme,
    spawnHex: { q: origin.q, r: origin.r + 2 },
    spawnHeading: 0,
    exitBridgeStart: { q: origin.q, r: origin.r - 8 },
    nextRoomEntry: { q: origin.q, r: origin.r - 18 },
    tiles: Array.from(tileMap.values()),
    letterPickup
  };
}

export function getRoomOriginForIndex(roomIndex: number): HexCoord {
  // Each room spans dr = -7..+6 with bridge at -8..-11; spacing by -18 leaves a clean 4-hex void gap
  return { q: 0, r: -18 * roomIndex };
}
