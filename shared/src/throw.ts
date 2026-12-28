import { DIR_DELTA, canThrowOver, getStoveAppliance, isStoveType, tileKey } from './grid.js';
import { INGREDIENTS } from './recipes.js';
import type { Chef, HeldItem, SideId, Station } from './types.js';

export const THROW_MIN_RANGE = 1.0;
export const THROW_MAX_RANGE = 3.0;
export const THROW_CONE_DEG_EASY = 38;
export const THROW_CONE_DEG_NORMAL = 32;

export interface ThrowTargetResult {
  targetX: number;
  targetY: number;
  kind: 'teammate' | 'station' | 'floor';
  targetId?: string;
  distance: number;
  valid: boolean;
}

export function isThrowableItem(item: HeldItem | null | undefined): boolean {
  if (!item) return false;
  if (
    item.container === 'plate' ||
    item.container === 'bowl' ||
    item.container === 'pot' ||
    item.container === 'pan' ||
    item.container === 'steamer' ||
    item.itemId === 'plate_clean' ||
    item.itemId === 'plate_dirty' ||
    item.itemId === 'bowl_clean'
  ) {
    return false;
  }
  return true;
}

export function hasClearThrowLOS(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  side: SideId,
  stationMap: Map<string, Station>
): boolean {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  if (dist < 0.05) return true;
  const steps = Math.ceil(dist / 0.2);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const px = x0 + (x1 - x0) * t;
    const py = y0 + (y1 - y0) * t;
    const st = stationMap.get(tileKey(Math.floor(px), Math.floor(py)));
    if (!st || st.side !== side || !canThrowOver(st.type)) {
      return false;
    }
  }
  return true;
}

export function computeThrowTarget(
  chef: Chef,
  stations: Station[],
  stationMap: Map<string, Station>,
  chefs: Chef[],
  opts?: {
    minRange?: number;
    maxRange?: number;
    coneDeg?: number;
    item?: HeldItem | null;
  }
): ThrowTargetResult {
  const minRange = opts?.minRange ?? THROW_MIN_RANGE;
  const maxRange = opts?.maxRange ?? THROW_MAX_RANGE;
  const coneDeg = opts?.coneDeg ?? THROW_CONE_DEG_EASY;
  const item = opts?.item ?? chef.held;
  const minCos = Math.cos((coneDeg * Math.PI) / 180);
  const { dx: fx, dy: fy } = DIR_DELTA[chef.dir];

  // Priority 1: Teammate with empty hands in range & cone
  let bestTeammate: { chef: Chef; dist: number; dot: number } | null = null;
  for (const other of chefs) {
    if (other.id === chef.id || other.side !== chef.side || other.held) continue;
    const vx = other.x - chef.x;
    const vy = other.y - chef.y;
    const dist = Math.hypot(vx, vy);
    if (dist < minRange || dist > maxRange) continue;
    const dot = (vx * fx + vy * fy) / dist;
    if (dot < minCos) continue;
    if (!hasClearThrowLOS(chef.x, chef.y, other.x, other.y, chef.side, stationMap)) continue;
    if (!bestTeammate || dist < bestTeammate.dist) {
      bestTeammate = { chef: other, dist, dot };
    }
  }
  if (bestTeammate) {
    return {
      targetX: bestTeammate.chef.x,
      targetY: bestTeammate.chef.y,
      kind: 'teammate',
      targetId: bestTeammate.chef.id,
      distance: bestTeammate.dist,
      valid: true,
    };
  }

  // Priority 2: Valid empty receiving station in range & cone
  let bestStation: { st: Station; cx: number; cy: number; dist: number; score: number } | null = null;
  for (const st of stations) {
    if (st.side !== chef.side || st.item || st.onFire) continue;
    const isReceiving =
      st.type === 'cutting_board' ||
      st.type === 'cutting_pro' ||
      st.type === 'counter' ||
      st.type === 'conveyor';
    let isCompatibleStove = false;
    if (isStoveType(st.type)) {
      if (item) {
        const def = INGREDIENTS[item.itemId];
        const app = getStoveAppliance(st);
        isCompatibleStove = Boolean(def && def.cookTo && def.cookAppliance === app && item.state !== 'burnt');
      } else {
        isCompatibleStove = true;
      }
    }
    if (!isReceiving && !isCompatibleStove) continue;

    const cx = st.x + 0.5;
    const cy = st.y + 0.5;
    const vx = cx - chef.x;
    const vy = cy - chef.y;
    const dist = Math.hypot(vx, vy);
    if (dist < minRange || dist > maxRange) continue;
    const dot = (vx * fx + vy * fy) / dist;
    if (dot < minCos) continue;
    if (!hasClearThrowLOS(chef.x, chef.y, cx, cy, chef.side, stationMap)) continue;

    const anglePenalty = 1 - dot;
    const score = anglePenalty * 2 + dist * 0.2;
    if (!bestStation || score < bestStation.score) {
      bestStation = { st, cx, cy, dist, score };
    }
  }
  if (bestStation) {
    return {
      targetX: bestStation.cx,
      targetY: bestStation.cy,
      kind: 'station',
      targetId: bestStation.st.id,
      distance: bestStation.dist,
      valid: true,
    };
  }

  // Priority 3: Floor fallback ray-step
  let tx = chef.x;
  let ty = chef.y;
  for (let step = 0.5; step <= maxRange; step += 0.25) {
    const px = chef.x + fx * step;
    const py = chef.y + fy * step;
    const st = stationMap.get(tileKey(Math.floor(px), Math.floor(py)));
    if (!st || !canThrowOver(st.type) || st.side !== chef.side) break;
    tx = px;
    ty = py;
  }
  const distance = Math.hypot(tx - chef.x, ty - chef.y);
  return {
    targetX: tx,
    targetY: ty,
    kind: 'floor',
    distance,
    valid: distance >= 0.4,
  };
}
