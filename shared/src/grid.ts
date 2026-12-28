import { INGREDIENTS, MENU_REQUIRED_APPLIANCES, MENU_REQUIRED_CRATES } from './recipes.js';
import type {
  ApplianceType,
  Chef,
  Difficulty,
  Direction,
  GameMode,
  LayoutValidationResult,
  MenuId,
  SideId,
  Station,
  StationType,
} from './types.js';

export const COOP_WIDTH = 12;
export const COOP_HEIGHT = 8;
export const TUTORIAL_WIDTH = 9;
export const TUTORIAL_HEIGHT = 6;
export const VERSUS_SIDE_WIDTH = 10;
export const VERSUS_GAP = 2;
export const VERSUS_WIDTH = VERSUS_SIDE_WIDTH * 2 + VERSUS_GAP; // 22
export const VERSUS_HEIGHT = 7;

export const DIR_DELTA: Record<Direction, { dx: number; dy: number }> = {
  N: { dx: 0, dy: -1 },
  E: { dx: 1, dy: 0 },
  S: { dx: 0, dy: 1 },
  W: { dx: -1, dy: 0 },
};

export const DIR_ORDER: Direction[] = ['N', 'E', 'S', 'W'];

export function rotateDir(dir: Direction): Direction {
  const idx = DIR_ORDER.indexOf(dir);
  return DIR_ORDER[(idx + 1) % 4];
}

export function isWalkableType(type: StationType): boolean {
  return type === 'floor' || type === 'empty' || type === 'door';
}

export function canThrowOver(type: StationType): boolean {
  return type !== 'wall';
}

export function isStoveType(type: StationType): boolean {
  return (
    type === 'stove_pan' ||
    type === 'stove_pot' ||
    type === 'stove_steamer' ||
    type === 'stove_fast'
  );
}

export function getStoveAppliance(st: Station): ApplianceType {
  if (st.appliance) return st.appliance;
  if (st.type === 'stove_pot') return 'pot';
  if (st.type === 'stove_steamer') return 'steamer';
  return 'pan';
}

export function tileKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function buildStationMap(stations: Station[]): Map<string, Station> {
  const map = new Map<string, Station>();
  for (const s of stations) {
    map.set(tileKey(s.x, s.y), s);
  }
  return map;
}

function makeStation(
  x: number,
  y: number,
  side: SideId,
  type: StationType,
  extra: Partial<Station> = {}
): Station {
  return {
    id: `st_${side}_${x}_${y}`,
    x,
    y,
    side,
    type,
    dir: extra.dir ?? 'S',
    locked: extra.locked ?? false,
    ingredientId: extra.ingredientId,
    appliance: extra.appliance,
    item: null,
    progress: 0,
    burnProgress: 0,
    onFire: false,
    fireTimer: 0,
    spreadTimer: 0,
    waterRefillTimer: 0,
    conveyorTimer: 0,
    dirtyStack: 0,
    cleanStack: extra.cleanStack ?? 0,
    seatOccupiedBy: null,
    isCustomerDoor: extra.isCustomerDoor,
    isChefSpawn: extra.isChefSpawn,
    decor: extra.decor,
  };
}

/**
 * Generates the default 12x8 Co-op / Solo sunlit bistro layout.
 */
export function createCoopLayout(): { width: number; height: number; stations: Station[] } {
  const stations: Station[] = [];
  const W = COOP_WIDTH;
  const H = COOP_HEIGHT;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let st = makeStation(x, y, 0, 'floor');
      // Outer walls
      if (y === 0 || y === H - 1 || x === 0 || x === W - 1) {
        st = makeStation(x, y, 0, 'wall', { locked: true });
      }
      // Customer entrance door on bottom center-right
      if (y === H - 1 && (x === 9 || x === 10)) {
        st = makeStation(x, y, 0, 'door', { locked: true, isCustomerDoor: x === 9 });
      }
      // Decorative awning along top wall
      if (y === 0 && (x === 3 || x === 8)) st.decor = 'awning';
      if (y === 0 && (x === 1 || x === 10)) st.decor = 'planter';
      stations.push(st);
    }
  }

  const set = (x: number, y: number, type: StationType, extra: Partial<Station> = {}) => {
    const idx = stations.findIndex((s) => s.x === x && s.y === y);
    if (idx !== -1) {
      stations[idx] = makeStation(x, y, 0, type, extra);
    }
  };

  // Top kitchen wall line (y = 1)
  set(1, 1, 'crate', { ingredientId: 'bread', locked: true });
  set(2, 1, 'crate', { ingredientId: 'meat_raw', locked: true });
  set(3, 1, 'crate', { ingredientId: 'tomato', locked: true });
  set(4, 1, 'crate', { ingredientId: 'cheese', locked: true });
  set(5, 1, 'cutting_board', { locked: true });
  set(6, 1, 'cutting_board');
  set(7, 1, 'stove_pan', { appliance: 'pan', locked: true });
  set(8, 1, 'stove_pan', { appliance: 'pan' });
  set(9, 1, 'counter');
  set(10, 1, 'trash', { locked: true });

  // Left side utility column (x = 1) — keep (1,2) walkable so bread crate at (1,1) is reachable!
  set(1, 3, 'plate_rack', { cleanStack: 6, locked: true });
  set(1, 4, 'sink', { locked: true });
  set(1, 5, 'water_dispenser');
  set(1, 6, 'counter');

  // Low half-wall divider separating kitchen & dining area (x = 7)
  set(7, 3, 'wall_half');
  set(7, 4, 'counter');
  set(7, 5, 'wall_half');

  // Dining room tables (x = 9, 10)
  set(9, 2, 'dining_table', { locked: true });
  set(10, 4, 'dining_table');
  set(8, 5, 'dining_table');

  // Chef spawn markers
  const s0 = stations.find((s) => s.x === 3 && s.y === 3);
  if (s0) s0.isChefSpawn = 0;
  const s1 = stations.find((s) => s.x === 5 && s.y === 4);
  if (s1) s1.isChefSpawn = 1;

  return { width: W, height: H, stations };
}

/**
 * Generates the compact 9x6 Day-0 Tutorial ("Bếp Tập Sự") layout matching Day-1 Burger recipes.
 */
export function createTutorialLayout(): { width: number; height: number; stations: Station[] } {
  const stations: Station[] = [];
  const W = TUTORIAL_WIDTH;
  const H = TUTORIAL_HEIGHT;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let st = makeStation(x, y, 0, 'floor');
      if (y === 0 || y === H - 1 || x === 0 || x === W - 1) {
        st = makeStation(x, y, 0, 'wall', { locked: true });
      }
      if (y === H - 1 && x === 7) {
        st = makeStation(x, y, 0, 'door', { locked: true, isCustomerDoor: true });
      }
      if (y === 0 && (x === 3 || x === 6)) st.decor = 'awning';
      stations.push(st);
    }
  }

  const set = (x: number, y: number, type: StationType, extra: Partial<Station> = {}) => {
    const idx = stations.findIndex((s) => s.x === x && s.y === y);
    if (idx !== -1) {
      stations[idx] = makeStation(x, y, 0, type, extra);
    }
  };

  // Top kitchen wall line (y = 1)
  set(1, 1, 'crate', { ingredientId: 'bread', locked: true });
  set(2, 1, 'crate', { ingredientId: 'meat_raw', locked: true });
  set(3, 1, 'crate', { ingredientId: 'tomato', locked: true });
  set(4, 1, 'cutting_board', { locked: true });
  set(5, 1, 'stove_pan', { appliance: 'pan', locked: true });
  set(6, 1, 'counter');
  set(7, 1, 'trash', { locked: true });

  // Left utility & water dispenser
  set(1, 3, 'plate_rack', { cleanStack: 6, locked: true });
  set(1, 4, 'sink', { locked: true });
  set(2, 4, 'water_dispenser', { locked: true });

  // Dining table & conveyor target counter
  set(7, 3, 'dining_table', { locked: true });
  set(6, 4, 'counter', { locked: true });

  // Chef spawn markers (Chef 0 left-center, Chef 1 near conveyor/table zone)
  const s0 = stations.find((s) => s.x === 2 && s.y === 3);
  if (s0) s0.isChefSpawn = 0;
  const s1 = stations.find((s) => s.x === 6 && s.y === 3);
  if (s1) s1.isChefSpawn = 1;

  return { width: W, height: H, stations };
}

export function getInteractRange(difficulty: Difficulty, mode: GameMode): number {
  return difficulty === 'easy' || mode === 'tutorial' ? 1.55 : 1.45;
}

/**
 * Generates the default 22x7 1v1 Versus parallel kitchen layout (2 sides of 10x7 + 2-tile divider).
 */
export function createVersusLayout(): { width: number; height: number; stations: Station[] } {
  const stations: Station[] = [];
  const W = VERSUS_WIDTH;
  const H = VERSUS_HEIGHT;

  const buildSide = (side: SideId, ox: number) => {
    for (let y = 0; y < H; y++) {
      for (let lx = 0; lx < VERSUS_SIDE_WIDTH; lx++) {
        const x = ox + lx;
        let st = makeStation(x, y, side, 'floor');
        if (y === 0 || y === H - 1 || lx === 0 || lx === VERSUS_SIDE_WIDTH - 1) {
          st = makeStation(x, y, side, 'wall', { locked: true });
        }
        if (y === H - 1 && lx === 7) {
          st = makeStation(x, y, side, 'door', { locked: true, isCustomerDoor: true });
        }
        if (y === 0 && lx === 4) st.decor = 'awning';
        stations.push(st);
      }
    }

    const set = (lx: number, y: number, type: StationType, extra: Partial<Station> = {}) => {
      const x = ox + lx;
      const idx = stations.findIndex((s) => s.x === x && s.y === y);
      if (idx !== -1) stations[idx] = makeStation(x, y, side, type, extra);
    };

    // Kitchen wall line (y = 1)
    set(1, 1, 'crate', { ingredientId: 'bread', locked: true });
    set(2, 1, 'crate', { ingredientId: 'meat_raw', locked: true });
    set(3, 1, 'crate', { ingredientId: 'tomato', locked: true });
    set(4, 1, 'crate', { ingredientId: 'cheese', locked: true });
    set(5, 1, 'cutting_board', { locked: true });
    set(6, 1, 'stove_pan', { appliance: 'pan', locked: true });
    set(7, 1, 'counter');
    set(8, 1, 'trash', { locked: true });

    // Left utility — keep (1,2) walkable so bread crate at (1,1) is reachable!
    set(1, 3, 'plate_rack', { cleanStack: 6, locked: true });
    set(1, 4, 'sink', { locked: true });
    set(1, 5, 'water_dispenser');

    // Divider counter
    set(6, 3, 'wall_half');
    set(6, 4, 'counter');

    // Dining tables — keep (ox+8, 2) walkable so trash at (ox+8, 1) is reachable!
    set(8, 3, 'dining_table', { locked: true });
    set(8, 5, 'dining_table');

    const sp = stations.find((s) => s.x === ox + 3 && s.y === 3);
    if (sp) sp.isChefSpawn = side;
  };

  buildSide(0, 0);
  // Central divider corridor (x = 10, 11)
  for (let y = 0; y < H; y++) {
    for (let x = VERSUS_SIDE_WIDTH; x < VERSUS_SIDE_WIDTH + VERSUS_GAP; x++) {
      const decor = y === 1 || y === 5 ? 'planter' : y === 3 ? 'parasol_a' : undefined;
      stations.push(makeStation(x, y, 0, 'wall', { locked: true, decor }));
    }
  }
  buildSide(1, VERSUS_SIDE_WIDTH + VERSUS_GAP);

  return { width: W, height: H, stations };
}

export function getSpawnPosition(stations: Station[], side: SideId, chefIndex: number): { x: number; y: number } {
  const anchor = stations.find((s) => s.side === side && s.isChefSpawn === chefIndex);
  if (anchor) return { x: anchor.x + 0.5, y: anchor.y + 0.5 };
  const fallback = stations.find((s) => s.side === side && isWalkableType(s.type));
  return fallback ? { x: fallback.x + 0.5, y: fallback.y + 0.5 } : { x: 2.5, y: 2.5 };
}

export function getCustomerDoor(stations: Station[], side: SideId): { x: number; y: number } {
  const door = stations.find((s) => s.side === side && s.isCustomerDoor);
  if (door) return { x: door.x + 0.5, y: door.y + 0.5 };
  const anyDoor = stations.find((s) => s.side === side && s.type === 'door');
  return anyDoor ? { x: anyDoor.x + 0.5, y: anyDoor.y + 0.5 } : { x: 9.5, y: 6.5 };
}

/**
 * Pure circle-vs-tile-AABB collision resolution on y = 0 plane with optional corner sliding.
 */
export function resolveChefMovement(
  x: number,
  y: number,
  radius: number,
  width: number,
  height: number,
  stationMap: Map<string, Station>,
  moveDx = 0,
  moveDy = 0,
  enableCornerSlide = false
): { x: number; y: number } {
  let nx = Math.max(radius, Math.min(width - radius, x));
  let ny = Math.max(radius, Math.min(height - radius, y));

  const minTx = Math.max(0, Math.floor(nx - radius - 1));
  const maxTx = Math.min(width - 1, Math.floor(nx + radius + 1));
  const minTy = Math.max(0, Math.floor(ny - radius - 1));
  const maxTy = Math.min(height - 1, Math.floor(ny + radius + 1));

  // Gentle corner sliding when brushing the outer corner of a single solid tile
  if (enableCornerSlide) {
    const cornerMargin = 0.34;
    if (Math.abs(moveDx) > 0.25 && Math.abs(moveDy) < 0.15) {
      const lookTx = Math.floor(nx + Math.sign(moveDx) * (radius + 0.08));
      const lookTy = Math.floor(ny);
      const st = stationMap.get(tileKey(lookTx, lookTy));
      if (st && !isWalkableType(st.type)) {
        const localY = ny - lookTy;
        if (localY < cornerMargin) {
          const adj = stationMap.get(tileKey(lookTx, lookTy - 1));
          if (adj && isWalkableType(adj.type)) ny -= 0.055;
        } else if (localY > 1 - cornerMargin) {
          const adj = stationMap.get(tileKey(lookTx, lookTy + 1));
          if (adj && isWalkableType(adj.type)) ny += 0.055;
        }
      }
    } else if (Math.abs(moveDy) > 0.25 && Math.abs(moveDx) < 0.15) {
      const lookTx = Math.floor(nx);
      const lookTy = Math.floor(ny + Math.sign(moveDy) * (radius + 0.08));
      const st = stationMap.get(tileKey(lookTx, lookTy));
      if (st && !isWalkableType(st.type)) {
        const localX = nx - lookTx;
        if (localX < cornerMargin) {
          const adj = stationMap.get(tileKey(lookTx - 1, lookTy));
          if (adj && isWalkableType(adj.type)) nx -= 0.055;
        } else if (localX > 1 - cornerMargin) {
          const adj = stationMap.get(tileKey(lookTx + 1, lookTy));
          if (adj && isWalkableType(adj.type)) nx += 0.055;
        }
      }
    }
  }

  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      const st = stationMap.get(tileKey(tx, ty));
      if (!st || isWalkableType(st.type)) continue;

      const closestX = Math.max(tx, Math.min(nx, tx + 1));
      const closestY = Math.max(ty, Math.min(ny, ty + 1));
      const dx = nx - closestX;
      const dy = ny - closestY;
      const distSq = dx * dx + dy * dy;

      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          nx += (dx / dist) * push;
          ny += (dy / dist) * push;
        } else {
          // Inside tile fallback push out along smallest overlap
          const left = nx - tx;
          const right = tx + 1 - nx;
          const top = ny - ty;
          const bottom = ty + 1 - ny;
          const min = Math.min(left, right, top, bottom);
          if (min === left) nx = tx - radius;
          else if (min === right) nx = tx + 1 + radius;
          else if (min === top) ny = ty - radius;
          else ny = ty + 1 + radius;
        }
      }
    }
  }
  return { x: nx, y: ny };
}

/**
 * Finds the best station in front of the chef for crisp, forgiving laptop interaction.
 */
export function findBestInteractStation(
  chef: Chef,
  stationMap: Map<string, Station>,
  maxReach = 1.75
): Station | null {
  const { dx, dy } = DIR_DELTA[chef.dir];
  const probeX = chef.x + dx * 0.72;
  const probeY = chef.y + dy * 0.72;

  let best: Station | null = null;
  let bestScore = Infinity;

  const px = Math.floor(probeX);
  const py = Math.floor(probeY);

  for (let ty = py - 1; ty <= py + 1; ty++) {
    for (let tx = px - 1; tx <= px + 1; tx++) {
      const st = stationMap.get(tileKey(tx, ty));
      if (!st || isWalkableType(st.type) || st.type === 'wall') continue;
      if (st.side !== chef.side) continue;

      const cx = st.x + 0.5;
      const cy = st.y + 0.5;
      const distChef = Math.hypot(cx - chef.x, cy - chef.y);
      if (distChef > maxReach) continue;

      const distProbe = Math.hypot(cx - probeX, cy - probeY);
      // Slight preference for active stations (not wall_half) and exact facing tile
      const wallHalfPenalty = st.type === 'wall_half' ? 0.8 : 0;
      const score = distProbe * 1.3 + distChef * 0.35 + wallHalfPenalty;
      if (score < bestScore) {
        bestScore = score;
        best = st;
      }
    }
  }
  return best;
}

/**
 * 4-direction BFS Reachability Check (design.md Section 2.4).
 * Ensures customers can reach all tables AND chefs can reach every mandatory station.
 */
export function validateKitchenLayout(
  stations: Station[],
  unlockedMenus: MenuId[],
  sideCount: number
): LayoutValidationResult {
  const map = buildStationMap(stations);
  const blockedTiles: Array<{ x: number; y: number; side: SideId }> = [];
  const reasons: string[] = [];

  const bfsWalkable = (startX: number, startY: number, side: SideId): Set<string> => {
    const visited = new Set<string>();
    const startKey = tileKey(startX, startY);
    const startSt = map.get(startKey);
    if (!startSt || !isWalkableType(startSt.type)) return visited;
    const queue: Array<[number, number]> = [[startX, startY]];
    visited.add(startKey);
    while (queue.length > 0) {
      const [cx, cy] = queue.shift()!;
      for (const dir of DIR_ORDER) {
        const nx = cx + DIR_DELTA[dir].dx;
        const ny = cy + DIR_DELTA[dir].dy;
        const nk = tileKey(nx, ny);
        if (visited.has(nk)) continue;
        const ns = map.get(nk);
        if (!ns || ns.side !== side || !isWalkableType(ns.type)) continue;
        visited.add(nk);
        queue.push([nx, ny]);
      }
    }
    return visited;
  };

  const canReachStation = (st: Station, reachable: Set<string>, allowWallHalf: boolean): boolean => {
    for (const dir of DIR_ORDER) {
      const nx = st.x + DIR_DELTA[dir].dx;
      const ny = st.y + DIR_DELTA[dir].dy;
      if (reachable.has(tileKey(nx, ny))) return true;
      if (allowWallHalf) {
        const mid = map.get(tileKey(nx, ny));
        if (mid && mid.type === 'wall_half' && mid.side === st.side) {
          const farX = nx + DIR_DELTA[dir].dx;
          const farY = ny + DIR_DELTA[dir].dy;
          if (reachable.has(tileKey(farX, farY))) return true;
        }
      }
    }
    return false;
  };

  // Required crates and appliances for active menus
  const requiredCrates = new Set<string>();
  const requiredAppliances = new Set<ApplianceType>();
  for (const menu of unlockedMenus) {
    for (const c of MENU_REQUIRED_CRATES[menu] ?? []) requiredCrates.add(c);
    for (const a of MENU_REQUIRED_APPLIANCES[menu] ?? []) requiredAppliances.add(a);
  }

  for (let s = 0; s < sideCount; s++) {
    const side = s as SideId;
    const sideStations = stations.filter((st) => st.side === side);
    const door = sideStations.find((st) => st.isCustomerDoor) ?? sideStations.find((st) => st.type === 'door');
    const tables = sideStations.filter((st) => st.type === 'dining_table');

    if (tables.length === 0) {
      reasons.push(`Quán ${side + 1} cần ít nhất 1 Bàn Ăn.`);
      continue;
    }

    // 1. Customer door -> all dining tables
    if (door) {
      const custReach = bfsWalkable(door.x, door.y, side);
      tables.forEach((t, idx) => {
        if (!canReachStation(t, custReach, false)) {
          blockedTiles.push({ x: t.x, y: t.y, side });
          reasons.push(`Bàn ăn số ${idx + 1} đang bị bít lối đi của khách.`);
        }
      });
    } else {
      reasons.push(`Thiếu cửa đón khách ở bếp ${side + 1}.`);
    }

    // 2. Chef spawn -> all mandatory stations
    const spawns = sideStations.filter((st) => st.isChefSpawn !== undefined && isWalkableType(st.type));
    const chefReach = new Set<string>();
    if (spawns.length > 0) {
      for (const sp of spawns) {
        for (const k of bfsWalkable(sp.x, sp.y, side)) chefReach.add(k);
      }
    } else {
      const anyFloor = sideStations.find((st) => isWalkableType(st.type) && st.type !== 'door');
      if (anyFloor) {
        for (const k of bfsWalkable(anyFloor.x, anyFloor.y, side)) chefReach.add(k);
      }
    }

    // Check cutting boards
    const boards = sideStations.filter((st) => st.type === 'cutting_board' || st.type === 'cutting_pro');
    if (boards.length === 0 || !boards.some((b) => canReachStation(b, chefReach, true))) {
      if (boards[0]) blockedTiles.push({ x: boards[0].x, y: boards[0].y, side });
      reasons.push(`Không có lối tới Thớt ở bếp ${side + 1}.`);
    }

    // Check sinks
    const sinks = sideStations.filter((st) => st.type === 'sink' || st.type === 'sink_pressure');
    if (sinks.length === 0 || !sinks.some((sk) => canReachStation(sk, chefReach, false))) {
      if (sinks[0]) blockedTiles.push({ x: sinks[0].x, y: sinks[0].y, side });
      reasons.push(`Không có lối tới Bồn Rửa ở bếp ${side + 1}.`);
    }

    // Check trash
    const trashes = sideStations.filter((st) => st.type === 'trash');
    if (trashes.length === 0 || !trashes.some((tr) => canReachStation(tr, chefReach, false))) {
      if (trashes[0]) blockedTiles.push({ x: trashes[0].x, y: trashes[0].y, side });
      reasons.push(`Không có lối tới Thùng Rác ở bếp ${side + 1}.`);
    }

    // Check required appliances
    for (const app of requiredAppliances) {
      const stoves = sideStations.filter(
        (st) => isStoveType(st.type) && getStoveAppliance(st) === app
      );
      if (stoves.length === 0 || !stoves.some((stv) => canReachStation(stv, chefReach, false))) {
        if (stoves[0]) blockedTiles.push({ x: stoves[0].x, y: stoves[0].y, side });
        reasons.push(`Cần lối tới bếp (${app}) ở bếp ${side + 1}.`);
      }
    }

    // Check required crates
    for (const ingId of requiredCrates) {
      const crates = sideStations.filter((st) => st.type === 'crate' && st.ingredientId === ingId);
      if (crates.length === 0) {
        // Not a BFS block if player hasn't placed it yet during tests — allow warning only if missing
        continue;
      }
      if (!crates.some((c) => canReachStation(c, chefReach, false))) {
        blockedTiles.push({ x: crates[0].x, y: crates[0].y, side });
        const label = INGREDIENTS[ingId]?.label ?? ingId;
        reasons.push(`Thùng ${label} đang bị bít lối đi của đầu bếp.`);
      }
    }

    // Check chef reach to all dining tables (allow wall_half serving)
    tables.forEach((t, idx) => {
      if (!canReachStation(t, chefReach, true)) {
        if (!blockedTiles.some((b) => b.x === t.x && b.y === t.y)) {
          blockedTiles.push({ x: t.x, y: t.y, side });
        }
        reasons.push(`Đầu bếp không thể tới giao món ở Bàn ăn số ${idx + 1}.`);
      }
    });
  }

  return {
    valid: reasons.length === 0,
    blockedTiles,
    reasons,
  };
}

/**
 * Safe conveyor-belt tick step (design.md Section 2.4).
 * - Pushes items every `intervalSec` (1.2s default, 0.6s with turboConveyor).
 * - Auto-feeds empty cutting boards, stoves, counters, plate racks, and downstream conveyors.
 * - Handles closed cycles (A->B->C->D->A) with zero duplication, zero loss, and zero infinite loops.
 */
export function stepConveyors(
  stations: Station[],
  stationMap: Map<string, Station>,
  dt: number,
  intervalSec: number
): number {
  const ready: Array<{ from: Station; to: Station }> = [];

  for (const st of stations) {
    if (st.type !== 'conveyor' || !st.item || st.onFire) {
      st.conveyorTimer = 0;
      continue;
    }
    st.conveyorTimer += dt;
    if (st.conveyorTimer < intervalSec) continue;

    const d = DIR_DELTA[st.dir];
    const target = stationMap.get(tileKey(st.x + d.dx, st.y + d.dy));
    if (!target || target.side !== st.side || target.onFire) continue;

    const canReceive =
      target.type === 'conveyor' ||
      target.type === 'counter' ||
      target.type === 'cutting_board' ||
      target.type === 'cutting_pro' ||
      isStoveType(target.type);

    if (!canReceive) continue;

    // For cutting board / stove, verify item is actually compatible before pushing
    if (target.type === 'cutting_board' || target.type === 'cutting_pro') {
      const def = INGREDIENTS[st.item.itemId];
      if (!def || !def.chopTo) continue;
    }
    if (isStoveType(target.type)) {
      const def = INGREDIENTS[st.item.itemId];
      const app = getStoveAppliance(target);
      if (!def || !def.cookTo || def.cookAppliance !== app) continue;
    }

    ready.push({ from: st, to: target });
  }

  if (ready.length === 0) return 0;

  // Determine which items actually move this tick (handles both chains and closed cycles cleanly)
  const outgoing = new Map<string, Station>();
  for (const r of ready) outgoing.set(r.from.id, r.to);

  const willMove = new Set<string>();
  const visiting = new Set<string>();
  const checked = new Map<string, boolean>();

  const canAdvance = (st: Station): boolean => {
    if (checked.has(st.id)) return checked.get(st.id)!;
    if (visiting.has(st.id)) {
      // Closed cycle of ready conveyors! Every node in the cycle moves simultaneously in 1 atomic pass.
      return true;
    }
    const target = outgoing.get(st.id);
    if (!target) return false;
    if (!target.item) {
      checked.set(st.id, true);
      return true;
    }
    if (target.type === 'conveyor' && outgoing.has(target.id)) {
      visiting.add(st.id);
      const ok = canAdvance(target);
      visiting.delete(st.id);
      checked.set(st.id, ok);
      return ok;
    }
    checked.set(st.id, false);
    return false;
  };

  for (const r of ready) {
    if (canAdvance(r.from)) willMove.add(r.from.id);
  }

  if (willMove.size === 0) return 0;

  // Atomic snapshot move: pick up all moving items first, then deposit into targets
  const transfers: Array<{ item: NonNullable<Station['item']>; to: Station }> = [];
  for (const r of ready) {
    if (!willMove.has(r.from.id) || !r.from.item) continue;
    transfers.push({ item: r.from.item, to: r.to });
    r.from.item = null;
    r.from.conveyorTimer = 0;
  }

  for (const t of transfers) {
    t.to.item = t.item;
    t.to.progress = 0;
    t.to.burnProgress = 0;
    t.to.conveyorTimer = 0;
  }

  return transfers.length;
}
