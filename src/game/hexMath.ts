import type { HexCoord } from '../types';

export const HEX_RADIUS = 1.0;
export const SQRT3 = Math.sqrt(3);
export const HEX_STEP = HEX_RADIUS * SQRT3;

/**
 * Flat-topped hexagon axial neighbor directions (0..5), clockwise from North (-Z).
 * 0: North (-Z)
 * 1: North-East
 * 2: South-East
 * 3: South (+Z)
 * 4: South-West
 * 5: North-West
 */
export const HEX_DIRS: readonly HexCoord[] = [
  { q: 0, r: -1 },
  { q: 1, r: -1 },
  { q: 1, r: 0 },
  { q: 0, r: 1 },
  { q: -1, r: 1 },
  { q: -1, r: 0 }
] as const;

export function hexKey(q: number, r: number): string {
  return `${q},${r}`;
}

export function stepHex(coord: HexCoord, heading: number): HexCoord {
  const dir = HEX_DIRS[((heading % 6) + 6) % 6];
  return { q: coord.q + dir.q, r: coord.r + dir.r };
}

export function hexToWorld(q: number, r: number): { x: number; z: number } {
  const x = HEX_RADIUS * 1.5 * q;
  const z = HEX_RADIUS * SQRT3 * (r + q * 0.5);
  return { x, z };
}

export function worldToHex(x: number, z: number): HexCoord {
  const qFrac = ((2 / 3) * x) / HEX_RADIUS;
  const rFrac = ((-1 / 3) * x + (SQRT3 / 3) * z) / HEX_RADIUS;
  return axialRound(qFrac, rFrac);
}

export function axialRound(qFrac: number, rFrac: number): HexCoord {
  const x = qFrac;
  const z = rFrac;
  const y = -x - z;

  let rx = Math.round(x);
  let ry = Math.round(y);
  let rz = Math.round(z);

  const dx = Math.abs(rx - x);
  const dy = Math.abs(ry - y);
  const dz = Math.abs(rz - z);

  if (dx > dy && dx > dz) {
    rx = -ry - rz;
  } else if (dy > dz) {
    ry = -rx - rz;
  } else {
    rz = -rx - ry;
  }

  return { q: rx, r: rz };
}

export function headingToYaw(heading: number): number {
  const h = ((heading % 6) + 6) % 6;
  return (h * Math.PI) / 3;
}

export function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function lerpAngle(current: number, target: number, t: number): number {
  const diff = normalizeAngle(target - current);
  return normalizeAngle(current + diff * t);
}

export function hexDistance(a: HexCoord, b: HexCoord): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2;
}
