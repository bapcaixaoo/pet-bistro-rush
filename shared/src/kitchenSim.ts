import {
  buildStationMap,
  canThrowOver,
  createCoopLayout,
  createVersusLayout,
  DIR_DELTA,
  findBestInteractStation,
  getCustomerDoor,
  getSpawnPosition,
  getStoveAppliance,
  isStoveType,
  isWalkableType,
  resolveChefMovement,
  rotateDir,
  stepConveyors,
  tileKey,
  validateKitchenLayout,
} from './grid.js';
import { MODIFIER_CARDS, pickTwoRoguelikeCards, ROGUELIKE_CARD_DAYS } from './modifiers.js';
import {
  DISHES,
  getDishesForMenus,
  getItemLabel,
  INGREDIENTS,
  MENU_REQUIRED_CRATES,
  trashHeldItem,
  tryAssembleOnContainer,
} from './recipes.js';
import { rollShopOffers, SHOP_BLUEPRINTS, SHOP_REROLL_COST, getSellValue } from './stations.js';
import type {
  ApplianceType,
  Chef,
  ChefStats,
  Customer,
  DaySummary,
  Difficulty,
  Direction,
  FloorItem,
  GameMode,
  GamePhase,
  HeldItem,
  KitchenSideState,
  LayoutValidationResult,
  MenuId,
  SabotageType,
  SideId,
  SimEvent,
  SimSnapshot,
  Station,
  StationType,
  ThrownItem,
} from './types.js';

export const CHEF_SKINS = [
  'models/characters/character_worker.glb',
  'models/characters/character_female_a.glb',
  'models/characters/character_male_a.glb',
  'models/characters/character_female_b.glb',
  'models/characters/character_male_b.glb',
  'models/characters/character_female_c.glb',
  'models/characters/character_male_c.glb',
  'models/characters/character_female_d.glb',
  'models/characters/character_male_d.glb',
  'models/characters/character_female_e.glb',
  'models/characters/character_male_e.glb',
  'models/characters/character_female_f.glb',
  'models/characters/character_male_f.glb',
  'models/characters/character_male_g.glb',
  'models/characters/character_robot.glb',
  'models/characters/character_alien.glb',
];

export const PET_MODELS_NORMAL = [
  'models/pets/animal_cat.glb',
  'models/pets/animal_dog.glb',
  'models/pets/animal_bunny.glb',
  'models/pets/animal_fox.glb',
  'models/pets/animal_penguin.glb',
  'models/pets/animal_axolotl.glb',
  'models/pets/animal_crab.glb',
  'models/pets/animal_hamster.glb',
  'models/pets/animal_mallard.glb',
];

export const PET_MODELS_VIP = [
  'models/pets/animal_panda.glb',
  'models/pets/animal_dragon.glb',
  'models/pets/animal_unicorn.glb',
  'models/pets/animal_yeti.glb',
];

export const PATIENCE_SCALE = 4;
export const BASE_PATIENCE_DAY1 = 68;
export const BASE_PATIENCE_DAY_DECAY = 1.4;
export const BASE_PATIENCE_FLOOR = 42;
export const SOLO_PATIENCE_MULT = 1.15;
export const VIP_PATIENCE_MULT = 0.8;
export const SABOTAGE_VIP_PATIENCE_MULT = 0.85;
export const SERVICE_CALM_RADIUS = 1.8;
export const SERVICE_CALM_DRAIN_MULT = 0.5;
export const CUSTOMER_URGENT_SECONDS = 15;
export const MAX_SIM_DT = 0.25;

export function computeCustomerMaxPatience(
  day: number,
  mode: GameMode,
  _difficulty: Difficulty,
  isVip: boolean,
  sabotageVip = false
): number {
  const safeDay = Math.max(1, day);
  const rawBase =
    Math.max(BASE_PATIENCE_FLOOR, BASE_PATIENCE_DAY1 - (safeDay - 1) * BASE_PATIENCE_DAY_DECAY) *
    (mode === 'solo' ? SOLO_PATIENCE_MULT : 1.0);
  const rawPatience = isVip
    ? rawBase * VIP_PATIENCE_MULT * (sabotageVip ? SABOTAGE_VIP_PATIENCE_MULT : 1.0)
    : rawBase;
  return Math.round(rawPatience * PATIENCE_SCALE * 100) / 100;
}

export interface ChefInputState {
  mx: number; // -1..1
  my: number; // -1..1
  interactPressed: boolean; // rising edge
  interactHeld: boolean;
  throwPressed: boolean; // rising edge
  dashPressed: boolean; // rising edge
}

function emptyStats(): ChefStats {
  return {
    dishesServed: 0,
    tipsEarned: 0,
    itemsChopped: 0,
    itemsCooked: 0,
    dishesWashed: 0,
    firesExtinguished: 0,
    dishesBurnt: 0,
    throwsCaught: 0,
  };
}

export function getDayDuration(day: number): number {
  if (day <= 3) return 75;
  if (day <= 8) return 80;
  if (day <= 12) return 85;
  return 90;
}

export function getComboMultiplier(combo: number): number {
  if (combo >= 6) return 3.0;
  if (combo >= 4) return 2.0;
  if (combo >= 2) return 1.5;
  return 1.0;
}

export class KitchenSim {
  public tick = 0;
  public mode: GameMode;
  public difficulty: Difficulty;
  public phase: GamePhase = 'lobby';
  public day = 1;
  public endless = false;
  public dayDuration = 75;
  public dayTimeRemaining = 75;
  public overtimeTimer = 0;
  public width = 12;
  public height = 8;
  public unlockedMenus: MenuId[] = ['burger'];
  public activeModifiers: string[] = [];
  public pendingCardChoices: string[] = [];
  public activeSoloChefIndex = 0;

  public sides: KitchenSideState[] = [];
  public stations: Station[] = [];
  public stationMap = new Map<string, Station>();
  public chefs: Chef[] = [];
  public customers: Customer[] = [];
  public thrownItems: ThrownItem[] = [];
  public floorItems: FloorItem[] = [];
  public winnerSide: SideId | 'tie' | null = null;
  public validationError: LayoutValidationResult | null = null;
  public events: SimEvent[] = [];

  private nextId = 1;
  private spawnTimers: number[] = [2.0, 2.0];
  private rng: () => number;
  private inputs: Map<number, ChefInputState> = new Map();
  private cardPickDone = false;

  constructor(
    mode: GameMode = 'coop',
    difficulty: Difficulty = 'normal',
    rng: () => number = Math.random
  ) {
    this.mode = mode;
    this.difficulty = difficulty;
    this.rng = rng;
    this.initMatch(mode, difficulty);
  }

  private genId(prefix: string): string {
    return `${prefix}_${this.nextId++}`;
  }

  public initMatch(mode: GameMode = this.mode, difficulty: Difficulty = this.difficulty): void {
    this.mode = mode;
    this.difficulty = difficulty;
    this.tick = 0;
    this.day = 1;
    this.endless = false;
    this.phase = 'lobby';
    this.unlockedMenus = ['burger'];
    this.activeModifiers = [];
    this.pendingCardChoices = [];
    this.activeSoloChefIndex = 0;
    this.customers = [];
    this.thrownItems = [];
    this.floorItems = [];
    this.winnerSide = null;
    this.validationError = null;
    this.events = [];
    this.inputs.clear();
    this.cardPickDone = false;

    const layout = mode === 'versus' ? createVersusLayout() : createCoopLayout();
    this.width = layout.width;
    this.height = layout.height;
    this.stations = layout.stations;
    this.stationMap = buildStationMap(this.stations);

    const maxHearts = mode === 'versus' ? 4 : difficulty === 'challenge' ? 2 : 5;
    const sideCount = mode === 'versus' ? 2 : 1;
    this.sides = [];
    for (let s = 0; s < sideCount; s++) {
      this.sides.push({
        side: s as SideId,
        hearts: maxHearts,
        maxHearts,
        coins: 80,
        totalTips: 0,
        combo: 0,
        maxCombo: 0,
        dishPoolTotal: 6,
        cleanDishesInRack: 6,
        dirtyDishesWaiting: 0,
        dishesServed: 0,
        dishesBurnt: 0,
        firesExtinguished: 0,
        customersLost: 0,
        overheatTimer: 0,
        rushHourTimer: 0,
        readyForDay: false,
        sabotage: {
          overheatTimer: 0,
          lastSentType: null,
          countSent: 0,
          countReceived: 0,
        },
        shopOffers: [],
        summary: null,
      });
    }

    // Spawn 2 chefs
    this.chefs = [];
    if (mode === 'versus') {
      const sp0 = getSpawnPosition(this.stations, 0, 0);
      const sp1 = getSpawnPosition(this.stations, 1, 1);
      this.chefs.push(this.makeChef(0, 0, sp0.x, sp0.y, CHEF_SKINS[0]));
      this.chefs.push(this.makeChef(1, 1, sp1.x, sp1.y, CHEF_SKINS[1]));
    } else {
      const sp0 = getSpawnPosition(this.stations, 0, 0);
      const sp1 = getSpawnPosition(this.stations, 0, 1);
      this.chefs.push(this.makeChef(0, 0, sp0.x, sp0.y, CHEF_SKINS[0]));
      this.chefs.push(this.makeChef(1, 0, sp1.x, sp1.y, CHEF_SKINS[1]));
    }

    this.dayDuration = getDayDuration(this.day);
    this.dayTimeRemaining = this.dayDuration;
    this.overtimeTimer = 0;
    this.spawnTimers = this.day === 1 ? [3.0, 3.0] : [2.2, 2.2];
  }

  private makeChef(index: number, side: SideId, x: number, y: number, skin: string): Chef {
    return {
      id: `chef_${index}`,
      index,
      side,
      skin,
      x,
      y,
      vx: 0,
      vy: 0,
      dir: 'N',
      angle: Math.PI,
      held: null,
      dashTimer: 0,
      dashCooldown: 0,
      extinguishCooldown: 0,
      isWorking: false,
      workType: 'none',
      stats: emptyStats(),
      connected: true,
    };
  }

  public setChefSkin(chefIndex: number, skin: string): void {
    const chef = this.chefs[chefIndex];
    if (chef && CHEF_SKINS.includes(skin)) {
      chef.skin = skin;
    }
  }

  public setChefInput(chefIndex: number, input: Partial<ChefInputState>): void {
    const prev = this.inputs.get(chefIndex) ?? {
      mx: 0,
      my: 0,
      interactPressed: false,
      interactHeld: false,
      throwPressed: false,
      dashPressed: false,
    };
    this.inputs.set(chefIndex, {
      mx: input.mx ?? prev.mx,
      my: input.my ?? prev.my,
      interactPressed: prev.interactPressed || Boolean(input.interactPressed),
      interactHeld: input.interactHeld ?? prev.interactHeld,
      throwPressed: prev.throwPressed || Boolean(input.throwPressed),
      dashPressed: prev.dashPressed || Boolean(input.dashPressed),
    });
  }

  public swapSoloChef(): void {
    if (this.mode !== 'solo') return;
    this.activeSoloChefIndex = this.activeSoloChefIndex === 0 ? 1 : 0;
  }

  public startDay(): LayoutValidationResult {
    const validation = validateKitchenLayout(this.stations, this.unlockedMenus, this.sides.length);
    if (!validation.valid) {
      this.validationError = validation;
      this.events.push({
        type: 'bfs_error',
        side: 0,
        x: validation.blockedTiles[0]?.x ?? 0,
        y: validation.blockedTiles[0]?.y ?? 0,
        label: validation.reasons[0],
      });
      return validation;
    }

    this.validationError = null;
    this.phase = 'day';
    this.dayDuration = getDayDuration(this.day);
    this.dayTimeRemaining = this.dayDuration;
    this.overtimeTimer = 0;
    this.customers = [];
    this.thrownItems = [];
    this.floorItems = [];
    this.spawnTimers = this.day === 1 ? [3.0, 3.0] : [2.2, 2.2];

    // Reset transient station timers & extinguish leftovers
    for (const st of this.stations) {
      st.onFire = false;
      st.fireTimer = 0;
      st.spreadTimer = 0;
      st.burnProgress = 0;
      st.progress = 0;
      st.seatOccupiedBy = null;
      st.overheatAlert = false;
      if (st.type === 'plate_rack') {
        st.dirtyStack = 0;
      }
      if (st.type === 'sink' || st.type === 'sink_pressure') {
        st.dirtyStack = 0;
      }
    }

    // Reset dish pool cleanly at start of each day
    for (const sideState of this.sides) {
      const rackCount = this.stations.filter(
        (st) => st.side === sideState.side && st.type === 'plate_rack'
      ).length;
      const basePool = 6 + Math.max(0, rackCount - 1) * 3;
      sideState.dishPoolTotal = basePool;
      sideState.cleanDishesInRack = basePool;
      sideState.dirtyDishesWaiting = 0;
      sideState.overheatTimer = 0;
      sideState.sabotage.overheatTimer = 0;
      sideState.rushHourTimer = this.hasModifier('rush_hour') ? 25 : 0;
      sideState.readyForDay = false;
      sideState.summary = null;
      const primaryRack = this.stations.find(
        (st) => st.side === sideState.side && st.type === 'plate_rack'
      );
      if (primaryRack) primaryRack.cleanStack = basePool;
    }

    // Reset chef positions
    for (const chef of this.chefs) {
      const sp = getSpawnPosition(this.stations, chef.side, chef.index);
      chef.x = sp.x;
      chef.y = sp.y;
      chef.vx = 0;
      chef.vy = 0;
      chef.held = null;
      chef.dashTimer = 0;
      chef.dashCooldown = 0;
      chef.isWorking = false;
      chef.workType = 'none';
    }

    this.events.push({ type: 'day_start', side: 0, x: this.width / 2, y: this.height / 2, value: this.day });
    return validation;
  }

  public hasModifier(id: string): boolean {
    return this.activeModifiers.includes(id);
  }

  public getShopPriceMultiplier(): number {
    return this.hasModifier('heart_blessing') ? 1.15 : 1.0;
  }

  public getTipBonusMultiplier(): number {
    let mult = 1.0;
    if (this.difficulty === 'challenge' && this.mode !== 'versus') mult += 0.25;
    if (this.hasModifier('menu_sushi')) mult += 0.2;
    if (this.hasModifier('menu_fastfood')) mult += 0.25;
    if (this.hasModifier('menu_dessert')) mult += 0.15;
    return mult;
  }

  /**
   * Advances simulation by `dt` seconds (pure math on y = 0 plane, fixed 15 Hz on server).
   */
  public step(rawDt: number): SimEvent[] {
    if (this.phase !== 'day') {
      return [];
    }
    const dt = Number.isFinite(rawDt) ? Math.max(0, Math.min(MAX_SIM_DT, rawDt)) : 0;
    if (dt <= 0) {
      return [];
    }
    this.tick++;
    this.events = [];

    // 1. Update day clock
    if (this.dayTimeRemaining > 0) {
      this.dayTimeRemaining = Math.max(0, this.dayTimeRemaining - dt);
    } else {
      this.overtimeTimer += dt;
    }

    // 2. Side timers (overheat sabotage, rush hour)
    for (const sideState of this.sides) {
      if (sideState.sabotage.overheatTimer > 0) {
        sideState.sabotage.overheatTimer = Math.max(0, sideState.sabotage.overheatTimer - dt);
        sideState.overheatTimer = sideState.sabotage.overheatTimer;
      }
      if (sideState.rushHourTimer > 0 && this.dayTimeRemaining < this.dayDuration - 18) {
        sideState.rushHourTimer = Math.max(0, sideState.rushHourTimer - dt);
      }
    }

    // 3. Update chefs (movement, dash, interact, throw, auto-assist in solo)
    for (const chef of this.chefs) {
      this.updateChef(chef, dt);
    }

    // 4. Update thrown items (parabolic arcs)
    this.updateThrownItems(dt);

    // 5. Update stations (cooking, burning, fire spread, water dispenser refill, ice cream melt)
    this.updateStations(dt);

    // 6. Step conveyors safely
    const conveyorInterval = this.hasModifier('turbo_conveyor') ? 0.6 : 1.2;
    stepConveyors(this.stations, this.stationMap, dt, conveyorInterval);

    // 7. Update customers (spawning, walking, patience, eating, leaving)
    this.updateCustomers(dt);

    // 8. Clear rising-edge input flags
    for (const inp of this.inputs.values()) {
      inp.interactPressed = false;
      inp.throwPressed = false;
      inp.dashPressed = false;
    }

    // 9. Check lose / day end conditions
    this.checkEndConditions();

    return this.events;
  }

  private updateChef(chef: Chef, dt: number): void {
    const inp = this.inputs.get(chef.index) ?? {
      mx: 0,
      my: 0,
      interactPressed: false,
      interactHeld: false,
      throwPressed: false,
      dashPressed: false,
    };

    const isInactiveSolo = this.mode === 'solo' && chef.index !== this.activeSoloChefIndex;

    // Cooldowns
    if (chef.dashTimer > 0) chef.dashTimer = Math.max(0, chef.dashTimer - dt);
    if (chef.dashCooldown > 0) chef.dashCooldown = Math.max(0, chef.dashCooldown - dt);
    if (chef.extinguishCooldown > 0) chef.extinguishCooldown = Math.max(0, chef.extinguishCooldown - dt);

    chef.isWorking = false;
    chef.workType = 'none';
    chef.assistActive = false;

    // Ice cream melt check on chef hands
    if (chef.held && chef.held.itemId === 'ice_cream' && chef.held.meltRemaining !== undefined) {
      chef.held.meltRemaining -= dt;
      if (chef.held.meltRemaining <= 0) {
        chef.held.state = 'melted';
        chef.held.label = 'Kem tan chảy';
        this.events.push({ type: 'burn', side: chef.side, x: chef.x, y: chef.y, label: 'melted' });
      }
    }

    if (isInactiveSolo) {
      // Inactive Solo chef stays in place and auto-assists chopping/washing at 90% speed
      chef.vx = 0;
      chef.vy = 0;
      const target = findBestInteractStation(chef, this.stationMap, 1.75);
      if (target) {
        this.tryContinuousWork(chef, target, dt, 0.9);
        if (chef.isWorking) chef.assistActive = true;
      }
      return;
    }

    // Dash trigger
    if (inp.dashPressed && chef.dashCooldown <= 0) {
      chef.dashTimer = 0.22;
      chef.dashCooldown = 1.2;
      this.events.push({ type: 'dash', side: chef.side, x: chef.x, y: chef.y });
    }

    // Movement
    const iceSlick = this.hasModifier('ice_slick');
    const baseSpeed = (iceSlick ? 4.8 : 4.35) * (chef.dashTimer > 0 ? 2.25 : 1.0);
    const len = Math.hypot(inp.mx, inp.my);
    const nx = len > 0.01 ? inp.mx / Math.max(1, len) : 0;
    const ny = len > 0.01 ? inp.my / Math.max(1, len) : 0;

    if (iceSlick) {
      const accel = Math.min(1, dt * 3.0); // 0.35s inertial slide
      chef.vx += (nx * baseSpeed - chef.vx) * accel;
      chef.vy += (ny * baseSpeed - chef.vy) * accel;
    } else {
      chef.vx = nx * baseSpeed;
      chef.vy = ny * baseSpeed;
    }

    if (len > 0.1) {
      chef.angle = Math.atan2(ny, nx);
      if (Math.abs(nx) >= Math.abs(ny)) chef.dir = nx >= 0 ? 'E' : 'W';
      else chef.dir = ny >= 0 ? 'S' : 'N';
    }

    const resolved = resolveChefMovement(
      chef.x + chef.vx * dt,
      chef.y + chef.vy * dt,
      0.28,
      this.width,
      this.height,
      this.stationMap
    );
    chef.x = resolved.x;
    chef.y = resolved.y;

    // Throw action (Q)
    if (inp.throwPressed && chef.held) {
      this.tryThrowItem(chef);
    }

    // Interact press (E / Space)
    const station = findBestInteractStation(chef, this.stationMap, 1.75);
    if (inp.interactPressed) {
      if (station) {
        this.handleInteractPress(chef, station);
      } else {
        this.handleFloorPickupOrDrop(chef);
      }
    }

    // Continuous hold work (chop / wash / emergency hand extinguish)
    if (inp.interactHeld && station) {
      this.tryContinuousWork(chef, station, dt, 1.0);
    }
  }

  private tryThrowItem(chef: Chef): void {
    const item = chef.held;
    if (!item) return;
    // Do not throw plates/bowls/pots/hot soup for clarity (design.md 2.3)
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
      return;
    }

    const { dx, dy } = DIR_DELTA[chef.dir];
    const maxDist = 3.5;
    let tx = chef.x;
    let ty = chef.y;

    // Ray-step along throw direction, allow over wall_half/counters, stop before solid full walls
    for (let step = 0.5; step <= maxDist; step += 0.25) {
      const px = chef.x + dx * step;
      const py = chef.y + dy * step;
      const st = this.stationMap.get(tileKey(Math.floor(px), Math.floor(py)));
      if (!st || !canThrowOver(st.type) || st.side !== chef.side) break;
      tx = px;
      ty = py;
    }

    if (Math.hypot(tx - chef.x, ty - chef.y) < 0.4) return;

    chef.held = null;
    this.thrownItems.push({
      id: this.genId('throw'),
      side: chef.side,
      item,
      startX: chef.x,
      startY: chef.y,
      targetX: tx,
      targetY: ty,
      t: 0,
      duration: 0.34,
      height: 1.35,
      fromChefId: chef.id,
    });
    this.events.push({ type: 'throw', side: chef.side, x: chef.x, y: chef.y, label: item.itemId });
  }

  private updateThrownItems(dt: number): void {
    for (let i = this.thrownItems.length - 1; i >= 0; i--) {
      const th = this.thrownItems[i];
      th.t += dt / th.duration;

      const curX = th.startX + (th.targetX - th.startX) * Math.min(1, th.t);
      const curY = th.startY + (th.targetY - th.startY) * Math.min(1, th.t);

      // Teammate catch check (radius 0.85 tile, empty hands)
      const catcher = this.chefs.find(
        (c) =>
          c.id !== th.fromChefId &&
          c.side === th.side &&
          !c.held &&
          Math.hypot(c.x - curX, c.y - curY) <= 0.85
      );
      if (catcher && th.t >= 0.25) {
        catcher.held = th.item;
        catcher.stats.throwsCaught++;
        this.events.push({ type: 'catch', side: th.side, x: catcher.x, y: catcher.y, label: th.item.itemId });
        this.thrownItems.splice(i, 1);
        continue;
      }

      if (th.t >= 1) {
        this.thrownItems.splice(i, 1);
        const st = this.stationMap.get(tileKey(Math.floor(th.targetX), Math.floor(th.targetY)));
        if (
          st &&
          st.side === th.side &&
          !st.item &&
          (st.type === 'cutting_board' ||
            st.type === 'cutting_pro' ||
            st.type === 'counter' ||
            st.type === 'conveyor')
        ) {
          st.item = th.item;
          st.progress = 0;
          this.events.push({ type: 'place', side: th.side, x: st.x + 0.5, y: st.y + 0.5 });
        } else {
          // Drop cleanly onto floor (never disappears)
          const fx = Math.max(1.2, Math.min(this.width - 1.2, th.targetX));
          const fy = Math.max(1.2, Math.min(this.height - 1.2, th.targetY));
          this.floorItems.push({ id: this.genId('floor'), side: th.side, item: th.item, x: fx, y: fy });
        }
      }
    }
  }

  private handleFloorPickupOrDrop(chef: Chef): void {
    if (!chef.held) {
      let bestIdx = -1;
      let bestDist = 1.1;
      for (let i = 0; i < this.floorItems.length; i++) {
        const fi = this.floorItems[i];
        if (fi.side !== chef.side) continue;
        const d = Math.hypot(fi.x - chef.x, fi.y - chef.y);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      if (bestIdx !== -1) {
        chef.held = this.floorItems[bestIdx].item;
        this.floorItems.splice(bestIdx, 1);
        this.events.push({ type: 'pickup', side: chef.side, x: chef.x, y: chef.y });
      }
    } else {
      this.floorItems.push({
        id: this.genId('floor'),
        side: chef.side,
        item: chef.held,
        x: chef.x,
        y: chef.y,
      });
      chef.held = null;
      this.events.push({ type: 'place', side: chef.side, x: chef.x, y: chef.y });
    }
  }

  public handleInteractPress(chef: Chef, st: Station): void {
    const sideState = this.sides[chef.side];

    // Water extinguishing on burning station (method 1: instant mug.glb splash)
    if (st.onFire) {
      if (chef.held && chef.held.itemId === 'water_mug' && chef.held.hasWater) {
        st.onFire = false;
        st.fireTimer = 0;
        st.spreadTimer = 0;
        st.burnProgress = 0;
        chef.held.hasWater = false;
        chef.held.label = 'Ca rỗng';
        chef.stats.firesExtinguished++;
        sideState.firesExtinguished++;
        this.events.push({ type: 'fire_extinguish', side: chef.side, x: st.x + 0.5, y: st.y + 0.5 });
      }
      return;
    }

    // Trash barrel (ALWAYS preserves reusable containers!)
    if (st.type === 'trash') {
      if (chef.held) {
        const kept = trashHeldItem(chef.held);
        chef.held = kept;
        this.events.push({ type: 'trash', side: chef.side, x: st.x + 0.5, y: st.y + 0.5 });
      }
      return;
    }

    // Water dispenser (gives filled mug or refills held mug)
    if (st.type === 'water_dispenser') {
      if (!chef.held && st.waterRefillTimer <= 0) {
        chef.held = {
          id: this.genId('item'),
          itemId: 'water_mug',
          state: 'raw',
          container: 'mug',
          hasWater: true,
          label: 'Ca nước',
        };
        st.waterRefillTimer = 3.0;
        this.events.push({ type: 'pickup', side: chef.side, x: st.x + 0.5, y: st.y + 0.5 });
      } else if (chef.held && chef.held.itemId === 'water_mug' && !chef.held.hasWater && st.waterRefillTimer <= 0) {
        chef.held.hasWater = true;
        chef.held.label = 'Ca nước';
        st.waterRefillTimer = 3.0;
        this.events.push({ type: 'pickup', side: chef.side, x: st.x + 0.5, y: st.y + 0.5 });
      }
      return;
    }

    // Crate (infinite raw ingredient; also supports direct crate-to-plate assembly!)
    if (st.type === 'crate' && st.ingredientId) {
      const rawCrateItem: HeldItem = {
        id: this.genId('item'),
        itemId: st.ingredientId,
        state: 'raw',
        container: st.ingredientId === 'cup_empty' ? 'cup' : undefined,
        label: getItemLabel(st.ingredientId),
      };
      if (!chef.held) {
        chef.held = rawCrateItem;
        this.events.push({ type: 'pickup', side: chef.side, x: st.x + 0.5, y: st.y + 0.5 });
      } else if (
        chef.held.itemId === 'plate_clean' ||
        chef.held.itemId === 'bowl_clean' ||
        Boolean(chef.held.contents)
      ) {
        const assembled = tryAssembleOnContainer(chef.held, rawCrateItem, this.unlockedMenus);
        if (assembled) {
          chef.held = assembled;
          this.events.push({ type: 'pickup', side: chef.side, x: st.x + 0.5, y: st.y + 0.5 });
        }
      }
      return;
    }

    // Plate rack (shared anti-deadlock dish pool)
    if (st.type === 'plate_rack') {
      if (!chef.held && sideState.cleanDishesInRack > 0) {
        sideState.cleanDishesInRack--;
        st.cleanStack = sideState.cleanDishesInRack;
        chef.held = {
          id: this.genId('item'),
          itemId: 'plate_clean',
          state: 'raw',
          container: 'plate',
          contents: [],
          label: 'Dĩa sạch',
        };
        this.events.push({ type: 'pickup', side: chef.side, x: st.x + 0.5, y: st.y + 0.5 });
      } else if (chef.held && chef.held.itemId === 'plate_dirty') {
        st.dirtyStack++;
        sideState.dirtyDishesWaiting++;
        chef.held = null;
        this.events.push({ type: 'place', side: chef.side, x: st.x + 0.5, y: st.y + 0.5 });
      } else if (chef.held && chef.held.itemId === 'plate_clean' && (!chef.held.contents || chef.held.contents.length === 0)) {
        sideState.cleanDishesInRack++;
        st.cleanStack = sideState.cleanDishesInRack;
        chef.held = null;
        this.events.push({ type: 'place', side: chef.side, x: st.x + 0.5, y: st.y + 0.5 });
      }
      return;
    }

    // Sink (drop dirty plates, refill mug, or take dirty plates)
    if (st.type === 'sink' || st.type === 'sink_pressure') {
      if (chef.held && chef.held.itemId === 'plate_dirty') {
        st.dirtyStack++;
        chef.held = null;
        this.events.push({ type: 'place', side: chef.side, x: st.x + 0.5, y: st.y + 0.5 });
        return;
      }
      if (chef.held && chef.held.itemId === 'water_mug' && !chef.held.hasWater) {
        chef.held.hasWater = true;
        chef.held.label = 'Ca nước';
        this.events.push({ type: 'pickup', side: chef.side, x: st.x + 0.5, y: st.y + 0.5 });
        return;
      }
      if (!chef.held && st.dirtyStack <= 0) {
        chef.held = {
          id: this.genId('item'),
          itemId: 'water_mug',
          state: 'raw',
          container: 'mug',
          hasWater: true,
          label: 'Ca nước',
        };
        this.events.push({ type: 'pickup', side: chef.side, x: st.x + 0.5, y: st.y + 0.5 });
      }
      return;
    }

    // Dining table (serve completed dish OR pick up dirty plate)
    if (st.type === 'dining_table') {
      if (st.item && st.item.itemId === 'plate_dirty' && !chef.held) {
        chef.held = st.item;
        st.item = null;
        this.events.push({ type: 'pickup', side: chef.side, x: st.x + 0.5, y: st.y + 0.5 });
        return;
      }
      if (chef.held && st.seatOccupiedBy) {
        const cust = this.customers.find((c) => c.id === st.seatOccupiedBy);
        if (cust && cust.state === 'seated' && cust.orderDishId === chef.held.itemId && chef.held.state !== 'burnt' && chef.held.state !== 'melted') {
          this.serveCustomer(chef, cust, st);
          return;
        }
      }
      return;
    }

    // Stove (pan / pot / steamer / stove_fast)
    if (isStoveType(st.type)) {
      const app = getStoveAppliance(st);
      // Place cookable item onto empty stove
      if (chef.held && !st.item) {
        const ing = INGREDIENTS[chef.held.itemId];
        if (ing && ing.cookTo && ing.cookAppliance === app && chef.held.state !== 'burnt') {
          st.item = chef.held;
          st.progress = 0;
          st.burnProgress = 0;
          chef.held = null;
          this.events.push({ type: 'place', side: chef.side, x: st.x + 0.5, y: st.y + 0.5 });
          return;
        }
      }
      // Scoop cooked soup pot directly into held plate/bowl (2 servings!)
      if (
        chef.held &&
        (chef.held.itemId === 'plate_clean' || chef.held.itemId === 'bowl_clean') &&
        st.item &&
        (st.item.itemId === 'soup_mushroom_pot' || st.item.itemId === 'broth_pot') &&
        st.item.state === 'cooked'
      ) {
        const assembled = tryAssembleOnContainer(chef.held, st.item, this.unlockedMenus);
        if (assembled) {
          chef.held = assembled;
          st.item.servings = (st.item.servings ?? 2) - 1;
          if (st.item.servings <= 0) {
            st.item = null;
            st.progress = 0;
            st.burnProgress = 0;
          }
          this.events.push({ type: 'pickup', side: chef.side, x: st.x + 0.5, y: st.y + 0.5 });
          return;
        }
      }
      // Pick up cooked or burnt item from stove (with empty hands OR directly onto plate!)
      if (st.item && !chef.held) {
        chef.held = st.item;
        st.item = null;
        st.progress = 0;
        st.burnProgress = 0;
        this.events.push({ type: 'pickup', side: chef.side, x: st.x + 0.5, y: st.y + 0.5 });
        return;
      }
      if (st.item && chef.held && (chef.held.itemId === 'plate_clean' || chef.held.itemId === 'bowl_clean' || chef.held.contents)) {
        const assembled = tryAssembleOnContainer(chef.held, st.item, this.unlockedMenus);
        if (assembled) {
          chef.held = assembled;
          st.item = null;
          st.progress = 0;
          st.burnProgress = 0;
          this.events.push({ type: 'pickup', side: chef.side, x: st.x + 0.5, y: st.y + 0.5 });
          return;
        }
      }
      return;
    }

    // Counter / Cutting board / Conveyor: pick up, place, or assemble
    if (
      st.type === 'counter' ||
      st.type === 'cutting_board' ||
      st.type === 'cutting_pro' ||
      st.type === 'conveyor'
    ) {
      if (!chef.held && st.item) {
        chef.held = st.item;
        st.item = null;
        st.progress = 0;
        this.events.push({ type: 'pickup', side: chef.side, x: st.x + 0.5, y: st.y + 0.5 });
        return;
      }
      if (chef.held && !st.item) {
        st.item = chef.held;
        st.progress = 0;
        chef.held = null;
        this.events.push({ type: 'place', side: chef.side, x: st.x + 0.5, y: st.y + 0.5 });
        return;
      }
      if (chef.held && st.item) {
        // Try assembling either direction (ingredient onto plate OR plate onto ingredient)
        const res1 = tryAssembleOnContainer(st.item, chef.held, this.unlockedMenus);
        if (res1) {
          st.item = res1;
          chef.held = null;
          this.events.push({ type: 'place', side: chef.side, x: st.x + 0.5, y: st.y + 0.5 });
          return;
        }
        const res2 = tryAssembleOnContainer(chef.held, st.item, this.unlockedMenus);
        if (res2) {
          chef.held = res2;
          st.item = null;
          this.events.push({ type: 'pickup', side: chef.side, x: st.x + 0.5, y: st.y + 0.5 });
          return;
        }
        // Forgiving QoL: combining 2 compatible non-container ingredients on a counter auto-pulls 1 clean plate
        const neitherContainer =
          !st.item.container && !chef.held.container && !st.item.contents && !chef.held.contents;
        if (neitherContainer && sideState.cleanDishesInRack > 0) {
          const freshPlate: HeldItem = {
            id: this.genId('plate'),
            itemId: 'plate_clean',
            state: 'raw',
            container: 'plate',
            contents: [],
            label: 'Dĩa sạch',
          };
          const step1 = tryAssembleOnContainer(freshPlate, st.item, this.unlockedMenus);
          const step2 = step1 ? tryAssembleOnContainer(step1, chef.held, this.unlockedMenus) : null;
          if (step2) {
            sideState.cleanDishesInRack--;
            const rack = this.stations.find((s) => s.side === chef.side && s.type === 'plate_rack');
            if (rack) rack.cleanStack = sideState.cleanDishesInRack;
            st.item = step2;
            st.progress = 0;
            chef.held = null;
            this.events.push({ type: 'place', side: chef.side, x: st.x + 0.5, y: st.y + 0.5 });
            return;
          }
        }
        // Swap items cleanly
        const tmp = st.item;
        st.item = chef.held;
        chef.held = tmp;
        st.progress = 0;
        this.events.push({ type: 'place', side: chef.side, x: st.x + 0.5, y: st.y + 0.5 });
      }
    }
  }

  private tryContinuousWork(chef: Chef, st: Station, dt: number, speedMult: number): void {
    // Method 2: Emergency bare-hand fire extinguish (1.2s hold, 2.5s cooldown)
    if (st.onFire && chef.extinguishCooldown <= 0) {
      chef.isWorking = true;
      chef.workType = 'extinguish';
      st.progress += (dt * speedMult) / 1.2;
      if (st.progress >= 1) {
        st.onFire = false;
        st.fireTimer = 0;
        st.spreadTimer = 0;
        st.burnProgress = 0;
        st.progress = 0;
        chef.extinguishCooldown = 2.5;
        chef.stats.firesExtinguished++;
        this.sides[chef.side].firesExtinguished++;
        this.events.push({ type: 'fire_extinguish', side: chef.side, x: st.x + 0.5, y: st.y + 0.5, label: 'hand' });
      }
      return;
    }

    // Chopping on cutting_board / cutting_pro
    if ((st.type === 'cutting_board' || st.type === 'cutting_pro') && st.item) {
      const def = INGREDIENTS[st.item.itemId];
      if (def && def.chopTo && def.chopTime) {
        chef.isWorking = true;
        chef.workType = 'chop';
        const boardMult = st.type === 'cutting_pro' ? 1.45 : 1.0;
        st.progress += (dt * speedMult * boardMult) / def.chopTime;
        if (this.tick % 4 === 0) {
          this.events.push({ type: 'chop', side: chef.side, x: st.x + 0.5, y: st.y + 0.5 });
        }
        if (st.progress >= 1) {
          st.item.itemId = def.chopTo;
          st.item.state = 'chopped';
          st.item.label = getItemLabel(def.chopTo);
          st.progress = 0;
          chef.stats.itemsChopped++;
        }
        return;
      }
    }

    // Washing dirty plates at sink / sink_pressure
    if ((st.type === 'sink' || st.type === 'sink_pressure') && st.dirtyStack > 0) {
      chef.isWorking = true;
      chef.workType = 'wash';
      const washTime = st.type === 'sink_pressure' ? 0.7 : 1.4;
      st.progress += (dt * speedMult) / washTime;
      if (st.progress >= 1) {
        st.progress = 0;
        st.dirtyStack--;
        const sideState = this.sides[chef.side];
        if (sideState.dirtyDishesWaiting > 0) sideState.dirtyDishesWaiting--;
        sideState.cleanDishesInRack = Math.min(sideState.dishPoolTotal, sideState.cleanDishesInRack + 1);
        const rack = this.stations.find((s) => s.side === chef.side && s.type === 'plate_rack');
        if (rack) rack.cleanStack = sideState.cleanDishesInRack;
        chef.stats.dishesWashed++;
        this.events.push({ type: 'wash_done', side: chef.side, x: st.x + 0.5, y: st.y + 0.5 });
      }
    }
  }

  private updateStations(dt: number): void {
    const turboHeat = this.hasModifier('turbo_heat');

    for (const st of this.stations) {
      const sideState = this.sides[st.side];
      if (!sideState) continue;

      if (st.type === 'water_dispenser' && st.waterRefillTimer > 0) {
        st.waterRefillTimer = Math.max(0, st.waterRefillTimer - dt);
      }

      // Active fire timer & spread
      if (st.onFire) {
        st.fireTimer += dt;
        st.spreadTimer += dt;
        if (st.spreadTimer >= 10.0) {
          st.spreadTimer = 0;
          this.spreadFireFrom(st);
        }
        // Check emergency sprinkler threshold (single fire >= 22s)
        if (st.fireTimer >= 22.0) {
          this.triggerEmergencySprinkler(st.side);
          break;
        }
        continue;
      }

      if (!st.item || !isStoveType(st.type)) {
        st.overheatAlert = false;
        continue;
      }

      const def = INGREDIENTS[st.item.itemId];
      const app = getStoveAppliance(st);
      const speedMult =
        (st.type === 'stove_fast' ? 1.3 : 1.0) * (turboHeat ? 1.35 : 1.0);

      // Cooking phase
      if (st.item.state !== 'cooked' && st.item.state !== 'burnt' && def && def.cookTo && def.cookAppliance === app) {
        const cookTime = def.cookTime ?? 4.0;
        st.progress += (dt * speedMult) / cookTime;
        if (st.progress >= 1) {
          st.progress = 1;
          st.item.itemId = def.cookTo;
          st.item.state = 'cooked';
          st.item.label = getItemLabel(def.cookTo);
          if (def.cookTo === 'soup_mushroom_pot' || def.cookTo === 'broth_pot') {
            st.item.servings = 2;
          }
          st.burnProgress = 0;
          const chef = this.chefs.find((c) => c.side === st.side);
          if (chef) chef.stats.itemsCooked++;
          this.events.push({ type: 'cook_done', side: st.side, x: st.x + 0.5, y: st.y + 0.5 });
        }
      } else if (st.item.state === 'cooked') {
        // Burn grace phase
        const baseGrace = def?.burnGrace ?? DISHES[st.item.itemId]?.burnGrace ?? 7.0;
        if (baseGrace >= 900) continue; // cup_coffee never burns
        const grace = baseGrace * (turboHeat ? 0.7 : 1.0);
        const sabotageMult = sideState.sabotage.overheatTimer > 0 ? 1.35 : 1.0;
        st.burnProgress += (dt * sabotageMult) / grace;
        st.overheatAlert = st.burnProgress >= 0.6 || sideState.sabotage.overheatTimer > 0;
        if (st.burnProgress >= 1) {
          st.item.state = 'burnt';
          st.item.label = 'Món cháy';
          st.onFire = true;
          st.fireTimer = 0;
          st.spreadTimer = 0;
          st.progress = 0;
          sideState.dishesBurnt++;
          const chef = this.chefs.find((c) => c.side === st.side);
          if (chef) chef.stats.dishesBurnt++;
          this.events.push({ type: 'fire_start', side: st.side, x: st.x + 0.5, y: st.y + 0.5 });
        }
      }
    }

    // Check total simultaneous fires >= 3 on any side
    for (const sideState of this.sides) {
      const fireCount = this.stations.filter((st) => st.side === sideState.side && st.onFire).length;
      if (fireCount >= 3) {
        this.triggerEmergencySprinkler(sideState.side);
      }
    }
  }

  private spreadFireFrom(origin: Station): void {
    const dirs: Direction[] = ['N', 'E', 'S', 'W'];
    for (const d of dirs) {
      const target = this.stationMap.get(tileKey(origin.x + DIR_DELTA[d].dx, origin.y + DIR_DELTA[d].dy));
      if (!target || target.side !== origin.side || target.onFire) continue;
      if (
        isStoveType(target.type) ||
        target.type === 'counter' ||
        target.type === 'cutting_board' ||
        target.type === 'cutting_pro' ||
        target.type === 'conveyor'
      ) {
        target.onFire = true;
        target.fireTimer = 0;
        target.spreadTimer = 0;
        this.events.push({ type: 'fire_spread', side: origin.side, x: target.x + 0.5, y: target.y + 0.5 });
        return;
      }
    }
  }

  private triggerEmergencySprinkler(side: SideId): void {
    const sideState = this.sides[side];
    for (const st of this.stations) {
      if (st.side === side && st.onFire) {
        st.onFire = false;
        st.fireTimer = 0;
        st.spreadTimer = 0;
        st.burnProgress = 0;
        st.progress = 0;
      }
    }
    sideState.hearts = Math.max(0, sideState.hearts - 1);
    sideState.combo = 0;
    this.events.push({
      type: 'emergency_sprinkler',
      side,
      x: side === 0 ? 5 : 16,
      y: 3.5,
      value: sideState.hearts,
    });
  }

  private getSpawnInterval(side: SideId): number {
    const dayScale = Math.max(0.45, 1.0 - (this.day - 1) * 0.038);
    let base = 12.0 * dayScale;
    if (this.mode === 'solo') base *= 1.45;
    if (this.sides[side]?.rushHourTimer > 0) base /= 1.3;
    return Math.max(4.6, base);
  }

  private updateCustomers(dt: number): void {
    const dishes = getDishesForMenus(this.unlockedMenus);
    const vipUnlocked = this.hasModifier('vip_royals') || this.day >= 6;

    for (const sideState of this.sides) {
      const side = sideState.side;
      // Stop new spawns in final 10s
      if (this.dayTimeRemaining > 10) {
        this.spawnTimers[side] -= dt;
        if (this.spawnTimers[side] <= 0) {
          this.spawnTimers[side] = this.getSpawnInterval(side);
          this.trySpawnCustomer(side, dishes, vipUnlocked, false);
        }
      }
    }

    for (let i = this.customers.length - 1; i >= 0; i--) {
      const c = this.customers[i];
      const sideState = this.sides[c.side];

      if (c.state === 'entering') {
        const dx = c.targetX - c.x;
        const dy = c.targetY - c.y;
        const dist = Math.hypot(dx, dy);
        const speed = 2.6;
        if (dist <= speed * dt) {
          c.x = c.targetX;
          c.y = c.targetY;
          c.state = 'seated';
        } else {
          c.x += (dx / dist) * speed * dt;
          c.y += (dy / dist) * speed * dt;
        }
      } else if (c.state === 'seated') {
        const prevPatience = c.patience;
        const chefAttending = this.chefs.some(
          (chef) =>
            chef.side === c.side &&
            (Math.hypot(chef.x - c.x, chef.y - c.y) <= SERVICE_CALM_RADIUS ||
              (chef.held !== null &&
                chef.held.itemId === c.orderDishId &&
                chef.held.state !== 'burnt' &&
                chef.held.state !== 'melted'))
        );
        const drainMult = chefAttending ? SERVICE_CALM_DRAIN_MULT : 1.0;
        c.patience = Math.max(0, c.patience - dt * drainMult);
        if (prevPatience >= CUSTOMER_URGENT_SECONDS && c.patience < CUSTOMER_URGENT_SECONDS && c.patience > 0) {
          this.events.push({ type: 'customer_angry', side: c.side, x: c.x, y: c.y });
        }
        if (c.patience <= 0) {
          c.state = 'leaving_angry';
          const door = getCustomerDoor(this.stations, c.side);
          c.targetX = door.x;
          c.targetY = door.y;
          const tbl = this.stations.find((s) => s.id === c.tableId);
          if (tbl) tbl.seatOccupiedBy = null;
          sideState.hearts = Math.max(0, sideState.hearts - 1);
          sideState.customersLost++;
          sideState.combo = 0;
          this.events.push({ type: 'customer_leave', side: c.side, x: c.x, y: c.y, value: sideState.hearts });
        }
      } else if (c.state === 'eating') {
        c.eatTimer -= dt;
        if (c.eatTimer <= 0) {
          c.state = 'leaving_happy';
          const door = getCustomerDoor(this.stations, c.side);
          c.targetX = door.x;
          c.targetY = door.y;
          const tbl = this.stations.find((s) => s.id === c.tableId);
          if (tbl) {
            tbl.seatOccupiedBy = null;
            const dish = DISHES[c.orderDishId];
            if (!dish || dish.leavesDirtyPlate) {
              tbl.item = {
                id: this.genId('plate'),
                itemId: 'plate_dirty',
                state: 'dirty',
                container: 'plate',
                label: 'Dĩa bẩn',
              };
            }
          }
        }
      } else if (c.state === 'leaving_happy' || c.state === 'leaving_angry') {
        const dx = c.targetX - c.x;
        const dy = c.targetY - c.y;
        const dist = Math.hypot(dx, dy);
        const speed = 3.0;
        if (dist <= speed * dt) {
          this.customers.splice(i, 1);
        } else {
          c.x += (dx / dist) * speed * dt;
          c.y += (dy / dist) * speed * dt;
        }
      }
    }
  }

  private trySpawnCustomer(
    side: SideId,
    dishes: ReturnType<typeof getDishesForMenus>,
    vipUnlocked: boolean,
    forceVip: boolean
  ): boolean {
    const tables = this.stations.filter(
      (s) => s.side === side && s.type === 'dining_table' && !s.seatOccupiedBy && !s.item
    );
    const activeCount = this.customers.filter((c) => c.side === side && (c.state === 'entering' || c.state === 'seated' || c.state === 'eating')).length;
    const baseMax = this.mode === 'solo' ? Math.max(1, this.stations.filter((s) => s.side === side && s.type === 'dining_table').length - 1) : 6;
    const maxTables = this.day === 1 ? Math.min(2, baseMax) : baseMax;
    if (tables.length === 0 || activeCount >= maxTables) return false;

    const tbl = tables[Math.floor(this.rng() * tables.length)];
    const door = getCustomerDoor(this.stations, side);
    const dishPool =
      this.day === 1 ? dishes.filter((d) => d.id !== 'burger_cheese_double') : dishes;
    const selectableDishes = dishPool.length > 0 ? dishPool : dishes;
    const dish = selectableDishes[Math.floor(this.rng() * selectableDishes.length)];
    const isVip = forceVip || (vipUnlocked && this.rng() < Math.min(0.42, 0.14 + this.day * 0.02));
    const petModel = isVip
      ? PET_MODELS_VIP[Math.floor(this.rng() * PET_MODELS_VIP.length)]
      : PET_MODELS_NORMAL[Math.floor(this.rng() * PET_MODELS_NORMAL.length)];

    const maxPatience = computeCustomerMaxPatience(
      this.day,
      this.mode,
      this.difficulty,
      isVip,
      forceVip
    );

    const cust: Customer = {
      id: this.genId('cust'),
      side,
      petModel,
      isVip,
      sabotageVip: forceVip,
      tableId: tbl.id,
      x: door.x,
      y: door.y,
      targetX: tbl.x + 0.5,
      targetY: tbl.y + 0.5,
      state: 'entering',
      orderDishId: dish.id,
      patience: maxPatience,
      maxPatience,
      eatTimer: 5.0,
    };

    tbl.seatOccupiedBy = cust.id;
    this.customers.push(cust);
    return true;
  }

  private serveCustomer(chef: Chef, cust: Customer, tbl: Station): void {
    const sideState = this.sides[chef.side];
    const dish = DISHES[cust.orderDishId];
    const baseTip = dish?.baseTip ?? 25;

    sideState.combo++;
    if (sideState.combo > sideState.maxCombo) sideState.maxCombo = sideState.combo;

    const comboMult = getComboMultiplier(sideState.combo);
    const freshBonus = cust.patience / cust.maxPatience >= 0.6 ? 1.2 : 1.0;
    const vipMult = cust.isVip ? 2.0 : 1.0;
    const rushMult = sideState.rushHourTimer > 0 ? 1.4 : 1.0;
    const modMult = this.getTipBonusMultiplier();

    const tip = Math.round(baseTip * comboMult * freshBonus * vipMult * rushMult * modMult);
    sideState.coins += tip;
    sideState.totalTips += tip;
    sideState.dishesServed++;

    chef.stats.dishesServed++;
    chef.stats.tipsEarned += tip;
    chef.held = null;

    cust.state = 'eating';
    cust.eatTimer = 5.0;

    this.events.push({
      type: 'serve',
      side: chef.side,
      x: tbl.x + 0.5,
      y: tbl.y + 0.5,
      value: tip,
      label: dish?.label,
    });

    if (sideState.combo >= 3 && sideState.combo % 3 === 0) {
      this.events.push({
        type: 'combo',
        side: chef.side,
        x: tbl.x + 0.5,
        y: tbl.y + 0.5,
        value: sideState.combo,
      });
    }

    // 1v1 Versus Sabotage trigger: Combo multiple of 3 OR VIP served
    if (this.mode === 'versus' && ((sideState.combo > 0 && sideState.combo % 3 === 0) || cust.isVip)) {
      this.triggerSabotage(chef.side);
    }
  }

  public triggerSabotage(fromSide: SideId, forcedType?: SabotageType): SabotageType {
    const targetSide: SideId = fromSide === 0 ? 1 : 0;
    const srcState = this.sides[fromSide];
    const dstState = this.sides[targetSide];
    if (!srcState || !dstState) return 'dirty_plates';

    const pool: SabotageType[] = ['dirty_plates', 'overheat_stoves', 'angry_vip'].filter(
      (t) => t !== srcState.sabotage.lastSentType
    ) as SabotageType[];
    const chosen = forcedType ?? pool[Math.floor(this.rng() * pool.length)];

    srcState.sabotage.lastSentType = chosen;
    srcState.sabotage.countSent++;
    dstState.sabotage.countReceived++;

    if (chosen === 'dirty_plates') {
      const rack = this.stations.find((s) => s.side === targetSide && s.type === 'plate_rack');
      const sink = this.stations.find(
        (s) => s.side === targetSide && (s.type === 'sink' || s.type === 'sink_pressure')
      );
      if (rack) rack.dirtyStack += 2;
      else if (sink) sink.dirtyStack += 2;
      dstState.dirtyDishesWaiting += 2;
    } else if (chosen === 'overheat_stoves') {
      dstState.sabotage.overheatTimer = 12.0;
      dstState.overheatTimer = 12.0;
    } else if (chosen === 'angry_vip') {
      const dishes = getDishesForMenus(this.unlockedMenus);
      this.trySpawnCustomer(targetSide, dishes, true, true);
    }

    this.events.push({
      type: 'sabotage',
      side: fromSide,
      targetSide,
      x: targetSide === 0 ? 5 : 16,
      y: 3.5,
      sabotage: chosen,
      label: chosen,
    });
    return chosen;
  }

  private checkEndConditions(): void {
    if (this.mode === 'versus') {
      const h0 = this.sides[0].hearts;
      const h1 = this.sides[1].hearts;
      if (h0 <= 0 && h1 <= 0) {
        this.phase = 'gameover';
        this.winnerSide = 'tie';
        this.events.push({ type: 'gameover', side: 0, x: this.width / 2, y: this.height / 2, label: 'tie' });
        return;
      }
      if (h0 <= 0 || h1 <= 0) {
        this.phase = 'gameover';
        this.winnerSide = h0 <= 0 ? 1 : 0;
        this.events.push({
          type: 'gameover',
          side: this.winnerSide,
          x: this.width / 2,
          y: this.height / 2,
          label: `side_${this.winnerSide}`,
        });
        return;
      }
    } else if (this.sides[0].hearts <= 0) {
      this.phase = 'gameover';
      this.winnerSide = null;
      this.events.push({ type: 'gameover', side: 0, x: this.width / 2, y: this.height / 2 });
      return;
    }

    // End day when clock is 0 and no customers remain (or +25s overtime safety cap)
    const activeCustomers = this.customers.filter((c) => c.state !== 'leaving_happy' && c.state !== 'leaving_angry').length;
    if (this.dayTimeRemaining <= 0 && (activeCustomers === 0 || this.overtimeTimer >= 25.0)) {
      this.finishDay();
    }
  }

  public finishDay(): void {
    const bonusCoins = 25 + (this.hasModifier('ice_slick') ? 30 : 0);
    for (const s of this.sides) {
      s.coins += bonusCoins;
      if (s.customersLost === 0 && s.hearts < s.maxHearts) {
        s.hearts = Math.min(s.maxHearts, s.hearts + 1);
      }
      const stars =
        s.customersLost === 0 && s.hearts === s.maxHearts
          ? 5
          : s.customersLost <= 1
          ? 4
          : s.hearts >= 2
          ? 3
          : 2;
      s.summary = {
        day: this.day,
        side: s.side,
        dishesServed: s.dishesServed,
        tipsEarned: s.totalTips,
        maxCombo: s.maxCombo,
        customersLost: s.customersLost,
        firesExtinguished: s.firesExtinguished,
        dishesBurnt: s.dishesBurnt,
        bonusCoins,
        starsEarned: stars,
      };
    }

    this.events.push({ type: 'day_end', side: 0, x: this.width / 2, y: this.height / 2, value: this.day });

    // Victory milestone at Day 15 (before entering Endless)
    if (this.day === 15 && !this.endless) {
      this.phase = 'victory';
      this.events.push({ type: 'victory', side: 0, x: this.width / 2, y: this.height / 2 });
      return;
    }

    this.phase = 'summary';
  }

  public proceedFromSummary(): void {
    if (this.phase !== 'summary') return;
    if (ROGUELIKE_CARD_DAYS.includes(this.day) && !this.cardPickDone) {
      this.pendingCardChoices = pickTwoRoguelikeCards(
        this.day,
        this.activeModifiers,
        this.unlockedMenus,
        this.rng
      );
      if (this.pendingCardChoices.length > 0) {
        this.phase = 'card_pick';
        return;
      }
    }
    this.enterNightPhase();
  }

  public continueEndless(): void {
    if (this.phase !== 'victory') return;
    this.endless = true;
    this.enterNightPhase();
  }

  public pickModifierCard(cardId: string): boolean {
    if (this.phase !== 'card_pick' || !this.pendingCardChoices.includes(cardId)) return false;
    const card = MODIFIER_CARDS[cardId];
    if (!card) return false;

    this.activeModifiers.push(cardId);
    this.pendingCardChoices = [];
    this.cardPickDone = true;

    if (card.unlocksMenu && !this.unlockedMenus.includes(card.unlocksMenu)) {
      this.unlockedMenus.push(card.unlocksMenu);
      this.grantMenuCratesAndAppliances(card.unlocksMenu);
    }
    if (card.extraHeart) {
      for (const s of this.sides) s.hearts = Math.min(s.maxHearts + 1, s.hearts + 1);
    }
    if (card.turboConveyor) {
      this.placeFreeStation(0, 'conveyor', { dir: 'E' });
    }

    this.events.push({ type: 'card_picked', side: 0, x: this.width / 2, y: this.height / 2, label: cardId });
    this.enterNightPhase();
    return true;
  }

  private grantMenuCratesAndAppliances(menu: MenuId): void {
    const crates = MENU_REQUIRED_CRATES[menu] ?? [];
    for (const sideState of this.sides) {
      for (const ingId of crates) {
        const exists = this.stations.some(
          (st) => st.side === sideState.side && st.type === 'crate' && st.ingredientId === ingId
        );
        if (!exists) {
          this.placeFreeStation(sideState.side, 'crate', { ingredientId: ingId });
        }
      }
      if (menu === 'sushi' || menu === 'dessert') {
        const hasSteamer = this.stations.some(
          (st) => st.side === sideState.side && isStoveType(st.type) && getStoveAppliance(st) === 'steamer'
        );
        if (!hasSteamer) {
          this.placeFreeStation(sideState.side, 'stove_steamer', { appliance: 'steamer' });
        }
      }
      if (menu === 'soup') {
        const hasPot = this.stations.some(
          (st) => st.side === sideState.side && isStoveType(st.type) && getStoveAppliance(st) === 'pot'
        );
        if (!hasPot) {
          this.placeFreeStation(sideState.side, 'stove_pot', { appliance: 'pot' });
        }
      }
    }
  }

  private placeFreeStation(side: SideId, type: StationType, extra: Partial<Station> = {}): boolean {
    const candidates = this.stations.filter(
      (st) =>
        st.side === side &&
        st.type === 'floor' &&
        st.isChefSpawn === undefined &&
        !st.isCustomerDoor
    );
    // Prefer open floor tiles away from top crate row (y >= 4) and check BFS reachability before committing
    candidates.sort((a, b) => b.y - a.y || a.x - b.x);
    for (const spot of candidates) {
      const prevType = spot.type;
      const prevDir = spot.dir;
      const prevIng = spot.ingredientId;
      const prevApp = spot.appliance;
      spot.type = type;
      spot.dir = extra.dir ?? 'S';
      spot.ingredientId = extra.ingredientId;
      spot.appliance = extra.appliance;
      spot.locked = false;
      const check = validateKitchenLayout(this.stations, this.unlockedMenus, this.sides.length);
      if (check.valid) return true;
      // Revert if this spot would block any chef or customer path
      spot.type = prevType;
      spot.dir = prevDir;
      spot.ingredientId = prevIng;
      spot.appliance = prevApp;
    }
    return false;
  }

  public enterNightPhase(): void {
    this.day++;
    this.cardPickDone = false;
    this.phase = 'night';
    const mult = this.getShopPriceMultiplier();
    for (const s of this.sides) {
      s.shopOffers = rollShopOffers(mult, this.rng);
      s.readyForDay = false;
    }
  }

  public rerollShop(side: SideId): boolean {
    if (this.phase !== 'night') return false;
    const s = this.sides[side];
    if (!s || s.coins < SHOP_REROLL_COST) return false;
    s.coins -= SHOP_REROLL_COST;
    s.shopOffers = rollShopOffers(this.getShopPriceMultiplier(), this.rng);
    return true;
  }

  public buyAndPlaceBlueprint(
    side: SideId,
    offerId: string,
    x: number,
    y: number,
    dir: Direction = 'S'
  ): boolean {
    if (this.phase !== 'night') return false;
    const sideState = this.sides[side];
    if (!sideState) return false;
    const offer = sideState.shopOffers.find((o) => o.offerId === offerId && !o.purchased);
    if (!offer || sideState.coins < offer.price) return false;
    const bp = SHOP_BLUEPRINTS[offer.blueprintId];
    if (!bp) return false;

    const target = this.stationMap.get(tileKey(x, y));
    if (!target || target.side !== side || target.type !== 'floor' || target.isChefSpawn !== undefined) {
      return false;
    }

    if (bp.stationType === 'dining_table') {
      const count = this.stations.filter((st) => st.side === side && st.type === 'dining_table').length;
      const cap = this.mode === 'versus' ? (bp.maxCountVersus ?? 4) : (bp.maxCountCoop ?? 6);
      if (count >= cap) return false;
    }

    sideState.coins -= offer.price;
    offer.purchased = true;
    target.type = bp.stationType;
    target.dir = dir;
    target.appliance = bp.appliance;
    target.locked = false;
    target.item = null;
    if (bp.addsDishes) {
      sideState.dishPoolTotal += bp.addsDishes;
      sideState.cleanDishesInRack += bp.addsDishes;
    }
    this.events.push({ type: 'place_station', side, x: x + 0.5, y: y + 0.5, label: bp.id });
    return true;
  }

  public moveStation(side: SideId, fromX: number, fromY: number, toX: number, toY: number): boolean {
    if (this.phase !== 'night') return false;
    const src = this.stationMap.get(tileKey(fromX, fromY));
    const dst = this.stationMap.get(tileKey(toX, toY));
    if (!src || !dst || src.side !== side || dst.side !== side) return false;
    if (isWalkableType(src.type) || src.type === 'wall' || dst.type !== 'floor' || dst.isChefSpawn !== undefined) {
      return false;
    }
    // Swap properties while preserving coordinates/id
    const keepType = src.type;
    dst.type = keepType;
    dst.dir = src.dir;
    dst.locked = src.locked;
    dst.ingredientId = src.ingredientId;
    dst.appliance = src.appliance;
    dst.cleanStack = src.cleanStack;
    dst.dirtyStack = src.dirtyStack;

    src.type = 'floor';
    src.dir = 'S';
    src.locked = false;
    src.ingredientId = undefined;
    src.appliance = undefined;
    src.cleanStack = 0;
    src.dirtyStack = 0;
    this.events.push({ type: 'place_station', side, x: toX + 0.5, y: toY + 0.5 });
    return true;
  }

  public rotateStationAt(side: SideId, x: number, y: number): boolean {
    if (this.phase !== 'night') return false;
    const st = this.stationMap.get(tileKey(x, y));
    if (!st || st.side !== side || isWalkableType(st.type) || st.type === 'wall') return false;
    st.dir = rotateDir(st.dir);
    return true;
  }

  public sellStation(side: SideId, x: number, y: number): boolean {
    if (this.phase !== 'night') return false;
    const st = this.stationMap.get(tileKey(x, y));
    if (!st || st.side !== side || st.locked || isWalkableType(st.type) || st.type === 'wall') return false;

    const refund = getSellValue(st.type);
    st.type = 'floor';
    st.dir = 'S';
    st.ingredientId = undefined;
    st.appliance = undefined;
    st.item = null;
    this.sides[side].coins += refund;
    return true;
  }

  public getSnapshot(): SimSnapshot {
    return {
      tick: this.tick,
      mode: this.mode,
      difficulty: this.difficulty,
      phase: this.phase,
      day: this.day,
      endless: this.endless,
      dayTimeRemaining: this.dayTimeRemaining,
      dayDuration: this.dayDuration,
      overtimeTimer: this.overtimeTimer,
      width: this.width,
      height: this.height,
      unlockedMenus: [...this.unlockedMenus],
      activeModifiers: [...this.activeModifiers],
      pendingCardChoices: [...this.pendingCardChoices],
      activeSoloChefIndex: this.activeSoloChefIndex,
      sides: this.sides.map((s) => ({ ...s, sabotage: { ...s.sabotage }, shopOffers: s.shopOffers.map((o) => ({ ...o })), summary: s.summary ? { ...s.summary } : null })),
      stations: this.stations.map((st) => ({ ...st, item: st.item ? { ...st.item } : null })),
      chefs: this.chefs.map((c) => ({ ...c, held: c.held ? { ...c.held } : null, stats: { ...c.stats } })),
      customers: this.customers.map((c) => ({ ...c })),
      thrownItems: this.thrownItems.map((t) => ({ ...t, item: { ...t.item } })),
      floorItems: this.floorItems.map((f) => ({ ...f, item: { ...f.item } })),
      winnerSide: this.winnerSide,
      validationError: this.validationError,
      events: [...this.events],
    };
  }
}
