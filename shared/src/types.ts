export type GameMode = 'coop' | 'versus' | 'solo' | 'tutorial';
export type Difficulty = 'easy' | 'normal' | 'challenge';
export type GamePhase =
  | 'lobby'
  | 'day'
  | 'summary'
  | 'card_pick'
  | 'night'
  | 'victory'
  | 'gameover';

export type Direction = 'N' | 'E' | 'S' | 'W';
export type SideId = 0 | 1; // 0 = Main/Left kitchen, 1 = Right kitchen (1v1 only)
export type MenuId = 'burger' | 'sushi' | 'fastfood' | 'soup' | 'dessert';
export type ApplianceType = 'pan' | 'pot' | 'steamer';

export type ItemState = 'raw' | 'chopped' | 'cooked' | 'burnt' | 'melted' | 'dirty';

export type ContainerType = 'plate' | 'bowl' | 'pan' | 'pot' | 'steamer' | 'cup' | 'mug' | 'box';

export interface HeldItem {
  id: string;
  itemId: string;
  state: ItemState;
  container?: ContainerType;
  contents?: string[]; // assembled ingredient/state IDs inside container
  servings?: number; // for soup pots (2 servings)
  hasWater?: boolean; // for mug/cup fire extinguishing
  meltRemaining?: number; // for ice_cream (15s)
  label?: string;
}

export interface TutorialHighlightTile {
  x: number;
  z: number;
  kind: 'move' | 'target' | 'stand' | 'place';
}

export interface TutorialGuideState {
  active: boolean;
  stepIndex: number;
  totalSteps: number;
  stepId: string;
  title: string;
  instruction: string;
  iconKey: string;
  keyHints: string[];
  highlightTiles: TutorialHighlightTile[];
  completed: boolean;
  subProgress?: { current: number; target: number };
}

export interface SimOptions {
  noFailMode?: boolean;
  lightSabotage?: boolean;
  tutorialCoop?: boolean;
}

export type StationType =
  | 'empty'
  | 'floor'
  | 'wall'
  | 'wall_half'
  | 'door'
  | 'crate'
  | 'cutting_board'
  | 'cutting_pro'
  | 'stove_pan'
  | 'stove_pot'
  | 'stove_steamer'
  | 'stove_fast'
  | 'counter'
  | 'plate_rack'
  | 'sink'
  | 'sink_pressure'
  | 'trash'
  | 'dining_table'
  | 'water_dispenser'
  | 'conveyor';

export interface Station {
  id: string;
  x: number;
  y: number;
  side: SideId;
  type: StationType;
  dir: Direction;
  locked?: boolean; // core station cannot be sold
  ingredientId?: string; // for crate
  appliance?: ApplianceType; // for stove_fast / stoves
  item: HeldItem | null;
  progress: number; // 0..1 chop / cook / wash / extinguish
  burnProgress: number; // 0..1 after cooked (1 = burnt + fire!)
  onFire: boolean;
  fireTimer: number; // seconds burning
  spreadTimer: number; // spreads at 6.0s
  waterRefillTimer: number; // water_dispenser auto-refill 3.0s
  conveyorTimer: number; // seconds accumulated on conveyor
  dirtyStack: number; // for plate_rack / sink dirty dishes
  cleanStack: number; // for plate_rack clean dishes (shared dish pool)
  seatOccupiedBy?: string | null; // customer id
  isCustomerDoor?: boolean;
  isChefSpawn?: number; // chef index if spawn anchor
  decor?: 'awning' | 'parasol_a' | 'parasol_b' | 'planter' | 'tree' | 'fence';
  overheatAlert?: boolean;
  autoWork?: boolean;
}

export interface ChefStats {
  dishesServed: number;
  tipsEarned: number;
  itemsChopped: number;
  itemsCooked: number;
  dishesWashed: number;
  firesExtinguished: number;
  dishesBurnt: number;
  throwsCaught: number;
}

export interface Chef {
  id: string;
  index: number; // 0 or 1
  side: SideId;
  skin: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dir: Direction;
  angle: number;
  held: HeldItem | null;
  dashTimer: number;
  dashCooldown: number;
  extinguishCooldown: number;
  isWorking: boolean;
  workType: 'none' | 'chop' | 'wash' | 'extinguish';
  stats: ChefStats;
  connected: boolean;
  isBot?: boolean;
  assistActive?: boolean;
}

export interface Customer {
  id: string;
  side: SideId;
  petModel: string;
  isVip: boolean;
  tableId: string;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  state: 'entering' | 'seated' | 'eating' | 'leaving_happy' | 'leaving_angry';
  orderDishId: string;
  patience: number; // remaining seconds
  maxPatience: number;
  eatTimer: number;
  sabotageVip?: boolean;
}

export interface ThrownItem {
  id: string;
  side: SideId;
  item: HeldItem;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  t: number; // 0..1
  duration: number;
  height: number;
  fromChefId: string;
  targetKind?: 'teammate' | 'station' | 'floor';
  targetId?: string;
  distance?: number;
}

export interface FloorItem {
  id: string;
  side: SideId;
  item: HeldItem;
  x: number;
  y: number;
}

export type SabotageType = 'dirty_plates' | 'overheat_stoves' | 'angry_vip';

export interface SabotageState {
  overheatTimer: number; // >0 means stoves burn 35% faster
  lastSentType: SabotageType | null;
  countSent: number;
  countReceived: number;
}

export interface ShopOffer {
  offerId: string;
  blueprintId: string;
  price: number;
  purchased: boolean;
}

export interface DaySummary {
  day: number;
  side: SideId;
  dishesServed: number;
  tipsEarned: number;
  maxCombo: number;
  customersLost: number;
  firesExtinguished: number;
  dishesBurnt: number;
  bonusCoins: number;
  starsEarned: number;
}

export interface SimEvent {
  type:
    | 'chop'
    | 'cook_tick'
    | 'cook_done'
    | 'burn'
    | 'fire_start'
    | 'fire_spread'
    | 'fire_extinguish'
    | 'emergency_sprinkler'
    | 'serve'
    | 'customer_angry'
    | 'customer_leave'
    | 'combo'
    | 'dash'
    | 'throw'
    | 'catch'
    | 'trash'
    | 'wash_done'
    | 'sabotage'
    | 'place_station'
    | 'bfs_error'
    | 'day_start'
    | 'day_end'
    | 'victory'
    | 'gameover'
    | 'card_picked'
    | 'pickup'
    | 'place'
    | 'tutorial_step_done'
    | 'tutorial_complete'
    | 'early_finish_ready'
    | 'gentle_warn'
    | 'cook_ready_reminder';
  side: SideId;
  x: number;
  y: number;
  value?: number;
  label?: string;
  targetSide?: SideId;
  sabotage?: SabotageType;
}

export interface KitchenSideState {
  side: SideId;
  hearts: number;
  maxHearts: number;
  coins: number;
  totalTips: number;
  combo: number;
  maxCombo: number;
  dishPoolTotal: number;
  cleanDishesInRack: number;
  dirtyDishesWaiting: number;
  dishesServed: number;
  dishesBurnt: number;
  firesExtinguished: number;
  customersLost: number;
  customersSpawnedToday: number;
  customersQuotaToday: number;
  overheatTimer: number;
  rushHourTimer: number;
  readyForDay: boolean;
  sabotage: SabotageState;
  shopOffers: ShopOffer[];
  summary: DaySummary | null;
}

export interface LayoutValidationResult {
  valid: boolean;
  blockedTiles: Array<{ x: number; y: number; side: SideId }>;
  reasons: string[];
}

export interface SimSnapshot {
  tick: number;
  mode: GameMode;
  difficulty: Difficulty;
  phase: GamePhase;
  day: number;
  endless: boolean;
  dayTimeRemaining: number;
  dayDuration: number;
  shiftDurationSec: number;
  overtimeTimer: number;
  noFailMode: boolean;
  lightSabotage: boolean;
  canFinishEarly: boolean;
  earlyFinishTimer: number;
  tutorial: TutorialGuideState | null;
  width: number;
  height: number;
  unlockedMenus: MenuId[];
  activeModifiers: string[];
  pendingCardChoices: string[];
  activeSoloChefIndex: number;
  sides: KitchenSideState[];
  stations: Station[];
  chefs: Chef[];
  customers: Customer[];
  thrownItems: ThrownItem[];
  floorItems: FloorItem[];
  winnerSide: SideId | 'tie' | null;
  validationError: LayoutValidationResult | null;
  events: SimEvent[];
}
