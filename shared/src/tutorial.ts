import type {
  Chef,
  Customer,
  HeldItem,
  SimEvent,
  Station,
  TutorialGuideState,
  TutorialHighlightTile,
} from './types.js';
import { getItemLabel } from './recipes.js';

export type TutorialStepId =
  | 'move_and_dash'
  | 'pickup_raw'
  | 'chop_board'
  | 'aim_throw'
  | 'cook_pan'
  | 'assemble_plate'
  | 'serve_customer'
  | 'wash_dish'
  | 'extinguish_and_trash'
  | 'switch_chef'
  | 'place_conveyor';

export interface TutorialStepDef {
  id: TutorialStepId;
  title: string;
  instruction: string;
  iconKey: string;
  keyHints: string[];
}

export const TUTORIAL_STEPS: TutorialStepDef[] = [
  {
    id: 'move_and_dash',
    title: 'Di chuyển & Lướt',
    instruction: 'Đi tới vòng sáng xanh trên sàn bằng WASD (bấm Shift để lướt nhanh).',
    iconKey: 'fastforward',
    keyHints: ['WASD', 'SHIFT'],
  },
  {
    id: 'pickup_raw',
    title: 'Lấy nguyên liệu',
    instruction: 'Tới thùng Thịt sống đang sáng và bấm E / Space để nhặt.',
    iconKey: 'hand',
    keyHints: ['E', 'SPACE'],
  },
  {
    id: 'chop_board',
    title: 'Thái trên Thớt',
    instruction: 'Đặt Thịt sống lên Thớt bằng E / Space và chờ thái thành Thịt băm.',
    iconKey: 'wrench',
    keyHints: ['E', 'SPACE'],
  },
  {
    id: 'aim_throw',
    title: 'Ném thông minh (Q)',
    instruction: 'Đứng vạch sáng cách đồng đội hoặc quầy 2 ô rồi bấm Q ném trúng đích.',
    iconKey: 'arrow_rotate',
    keyHints: ['Q'],
  },
  {
    id: 'cook_pan',
    title: 'Nấu trên Chảo',
    instruction: 'Bỏ Thịt băm lên Chảo và chờ vòng xanh chín đầy (ở Thường để lâu sẽ cháy).',
    iconKey: 'fire',
    keyHints: ['E', 'SPACE'],
  },
  {
    id: 'assemble_plate',
    title: 'Ghép Burger Cơ Bản',
    instruction: 'Lấy Dĩa sạch rồi ghép đủ Bánh mì + Thịt chín + Cà chua lát.',
    iconKey: 'card_add',
    keyHints: ['E', 'SPACE'],
  },
  {
    id: 'serve_customer',
    title: 'Phục vụ khách thú cưng',
    instruction: 'Bưng Burger Cơ Bản tới Bàn Khách đang gọi và bấm E / Space để giao.',
    iconKey: 'emote_star',
    keyHints: ['E', 'SPACE'],
  },
  {
    id: 'wash_dish',
    title: 'Dọn & Rửa dĩa bẩn',
    instruction: 'Nhặt Dĩa bẩn trên bàn ăn, mang tới Bồn Rửa và bấm E / Space để rửa sạch.',
    iconKey: 'emote_drop',
    keyHints: ['E', 'SPACE'],
  },
  {
    id: 'extinguish_and_trash',
    title: 'Dập lửa & Hủy món hỏng',
    instruction: 'Bấm E / Space cạnh Chảo cháy để dập lửa, rồi bỏ món cháy vào Thùng Rác.',
    iconKey: 'trashcan',
    keyHints: ['E', 'SPACE'],
  },
  {
    id: 'switch_chef',
    title: 'Đổi đầu bếp (Tab)',
    instruction: 'Bấm Tab để chuyển sang điều khiển Đầu bếp #2 đứng cạnh khu Băng Chuyền.',
    iconKey: 'singleplayer',
    keyHints: ['TAB'],
  },
  {
    id: 'place_conveyor',
    title: 'Ban Đêm: Đặt Băng Chuyền',
    instruction: 'Mua Băng Chuyền, xoay hướng Đông [R] và đặt vào ô vàng để xem tự động đẩy món.',
    iconKey: 'shoppingcart',
    keyHints: ['CLICK', 'R'],
  },
];

export const TUTORIAL_STEP_IDS: TutorialStepId[] = TUTORIAL_STEPS.map((s) => s.id);

export interface TutorialSimHost {
  phase: string;
  width: number;
  height: number;
  activeSoloChefIndex: number;
  stations: Station[];
  chefs: Chef[];
  customers: Customer[];
  floorItems: Array<{ id: string; side: 0 | 1; item: HeldItem; x: number; y: number }>;
  thrownItems: Array<{ id: string; side: 0 | 1; item: HeldItem; startX: number; startY: number; targetX: number; targetY: number; t: number; duration: number; height: number; fromChefId: string; targetKind?: 'teammate' | 'station' | 'floor'; targetId?: string; distance?: number }>;
  sides: Array<{ side: 0 | 1; coins: number; hearts: number; maxHearts: number; shopOffers: Array<{ offerId: string; blueprintId: string; price: number; purchased: boolean }>; cleanDishesInRack: number; dirtyDishesWaiting: number }>;
  events: SimEvent[];
}

export class TutorialController {
  public isCoop: boolean;
  public activeSteps: TutorialStepDef[] = [];
  public stepIndex = 0;
  public completed = false;
  public conveyorDemoActive = false;
  public conveyorDemoElapsed = 0;

  // Authoritative milestone flags (allows clean early-step completion without softlock)
  private reachedMoveTile = false;
  private hasPickedRaw = false;
  private hasChopped = false;
  private hasLandedSmartThrow = false;
  private hasCookedPatty = false;
  private hasAssembledBurger = false;
  private hasServedCustomer = false;
  private hasWashedDish = false;
  private extinguishedInStep = false;
  private trashedInStep = false;
  private hasSwitchedChef = false;
  private conveyorMovedItem = false;

  constructor(isCoop = false) {
    this.isCoop = isCoop;
    this.rebuildActiveSteps();
  }

  private rebuildActiveSteps(): void {
    this.activeSteps = this.isCoop
      ? TUTORIAL_STEPS.filter((s) => s.id !== 'switch_chef')
      : [...TUTORIAL_STEPS];
  }

  public setCoop(isCoop: boolean, sim?: TutorialSimHost): void {
    if (this.isCoop === isCoop) return;
    const prevId = this.getCurrentStep()?.id;
    this.isCoop = isCoop;
    this.rebuildActiveSteps();
    if (prevId === 'switch_chef' && isCoop) {
      const nextIdx = this.activeSteps.findIndex((s) => s.id === 'place_conveyor');
      this.stepIndex = nextIdx !== -1 ? nextIdx : Math.min(this.stepIndex, this.activeSteps.length - 1);
      if (sim) this.onStepEnter(sim);
    } else if (prevId) {
      const idx = this.activeSteps.findIndex((s) => s.id === prevId);
      if (idx !== -1) this.stepIndex = idx;
    }
  }

  public getCurrentStep(): TutorialStepDef | null {
    if (this.completed) return null;
    return this.activeSteps[this.stepIndex] ?? null;
  }

  public isFireStepActive(): boolean {
    return !this.completed && this.getCurrentStep()?.id === 'extinguish_and_trash';
  }

  private findStation(sim: TutorialSimHost, type: Station['type'], x?: number, y?: number): Station | undefined {
    if (x !== undefined && y !== undefined) {
      return sim.stations.find((s) => s.x === x && s.y === y);
    }
    return sim.stations.find((s) => s.type === type);
  }

  private hasItemAnywhere(sim: TutorialSimHost, predicate: (it: HeldItem) => boolean): boolean {
    for (const c of sim.chefs) if (c.held && predicate(c.held)) return true;
    for (const s of sim.stations) if (s.item && predicate(s.item)) return true;
    for (const f of sim.floorItems) if (predicate(f.item)) return true;
    return false;
  }

  private ensureSeatedCustomer(sim: TutorialSimHost): void {
    const tbl = this.findStation(sim, 'dining_table', 7, 3) ?? this.findStation(sim, 'dining_table');
    if (!tbl) return;
    const existing = sim.customers.find((c) => c.state === 'seated' || c.state === 'entering');
    if (existing) {
      existing.state = 'seated';
      existing.x = tbl.x + 0.5;
      existing.y = tbl.y + 0.5;
      existing.targetX = tbl.x + 0.5;
      existing.targetY = tbl.y + 0.5;
      tbl.seatOccupiedBy = existing.id;
      return;
    }
    const cust: Customer = {
      id: 'tut_cust_1',
      side: 0,
      petModel: 'models/pets/animal_cat.glb',
      isVip: false,
      tableId: tbl.id,
      x: tbl.x + 0.5,
      y: tbl.y + 0.5,
      targetX: tbl.x + 0.5,
      targetY: tbl.y + 0.5,
      state: 'seated',
      orderDishId: 'burger',
      patience: 272,
      maxPatience: 272,
      eatTimer: 3.0,
    };
    tbl.seatOccupiedBy = cust.id;
    sim.customers.push(cust);
  }

  public onStepEnter(sim: TutorialSimHost): void {
    const step = this.getCurrentStep();
    if (!step) return;

    switch (step.id) {
      case 'move_and_dash': {
        this.reachedMoveTile = false;
        break;
      }
      case 'aim_throw': {
        // Ensure Chef 1 has empty hands to catch cleanly
        const c1 = sim.chefs[1];
        if (c1) {
          c1.x = 6.5;
          c1.y = 3.5;
          c1.held = null;
        }
        const board = this.findStation(sim, 'cutting_board', 4, 1);
        if (board && !this.hasItemAnywhere(sim, (it) => it.itemId === 'meat_patty' || it.itemId === 'meat_raw')) {
          board.item = { id: 'tut_patty_throw', itemId: 'meat_patty', state: 'chopped', label: getItemLabel('meat_patty') };
        }
        break;
      }
      case 'cook_pan': {
        if (!this.hasItemAnywhere(sim, (it) => it.itemId === 'meat_patty' || it.itemId === 'meat_cooked')) {
          const board = this.findStation(sim, 'cutting_board', 4, 1);
          if (board && !board.item) {
            board.item = { id: 'tut_patty_cook', itemId: 'meat_patty', state: 'chopped', label: getItemLabel('meat_patty') };
          }
        }
        break;
      }
      case 'assemble_plate': {
        this.ensureSeatedCustomer(sim);
        break;
      }
      case 'serve_customer': {
        this.ensureSeatedCustomer(sim);
        if (!this.hasItemAnywhere(sim, (it) => it.itemId === 'burger' && it.state !== 'burnt')) {
          const counter = this.findStation(sim, 'counter', 6, 1);
          if (counter && !counter.item) {
            counter.item = {
              id: 'tut_burger_ready',
              itemId: 'burger',
              state: 'cooked',
              container: 'plate',
              contents: ['bread', 'meat_cooked', 'tomato_slice'],
              label: 'Burger Cơ Bản',
            };
          }
        }
        break;
      }
      case 'wash_dish': {
        // Finish eating immediately and ensure dirty plate is available
        for (const c of sim.customers) {
          if (c.state === 'eating' || c.state === 'seated') {
            c.state = 'leaving_happy';
          }
        }
        const tbl = this.findStation(sim, 'dining_table', 7, 3) ?? this.findStation(sim, 'dining_table');
        const sink = this.findStation(sim, 'sink', 1, 4) ?? this.findStation(sim, 'sink');
        if (tbl) {
          tbl.seatOccupiedBy = null;
          const alreadyHasDirty =
            this.hasItemAnywhere(sim, (it) => it.itemId === 'plate_dirty') || (sink && sink.dirtyStack > 0);
          if (!alreadyHasDirty) {
            tbl.item = {
              id: 'tut_dirty_plate',
              itemId: 'plate_dirty',
              state: 'dirty',
              container: 'plate',
              label: 'Dĩa bẩn',
            };
          }
        }
        break;
      }
      case 'extinguish_and_trash': {
        this.extinguishedInStep = false;
        this.trashedInStep = false;
        const stove = this.findStation(sim, 'stove_pan', 5, 1) ?? this.findStation(sim, 'stove_pan');
        if (stove) {
          stove.onFire = true;
          stove.fireTimer = 0;
          stove.spreadTimer = 0;
          stove.progress = 0;
          stove.burnProgress = 1;
          stove.autoWork = false;
          stove.item = {
            id: 'tut_burnt_item',
            itemId: 'meat_cooked',
            state: 'burnt',
            label: 'Món cháy',
          };
        }
        break;
      }
      case 'switch_chef': {
        this.hasSwitchedChef = false;
        break;
      }
      case 'place_conveyor': {
        this.conveyorDemoActive = false;
        this.conveyorDemoElapsed = 0;
        this.conveyorMovedItem = false;
        const side0 = sim.sides[0];
        if (side0) {
          side0.coins = Math.max(side0.coins, 80);
          side0.shopOffers = [
            {
              offerId: 'tut_conveyor',
              blueprintId: 'conveyor',
              price: 40,
              purchased: false,
            },
          ];
        }
        const slot = this.findStation(sim, 'floor', 5, 4);
        if (slot) {
          slot.type = 'floor';
          slot.dir = 'E';
          slot.item = null;
          slot.onFire = false;
          slot.progress = 0;
          slot.conveyorTimer = 0;
          slot.locked = false;
        }
        const receiver = this.findStation(sim, 'counter', 6, 4);
        if (receiver) {
          receiver.item = null;
        }
        sim.phase = 'night';
        break;
      }
    }
  }

  public evaluate(sim: TutorialSimHost, events: SimEvent[], dt = 0): void {
    if (this.completed) return;

    // 1. Update global milestones from real simulation events (supports early completion!)
    for (const ev of events) {
      if (ev.type === 'pickup' && ev.side === 0) {
        if (this.hasItemAnywhere(sim, (it) => it.itemId === 'meat_raw' || it.itemId === 'tomato' || it.itemId === 'bread')) {
          this.hasPickedRaw = true;
        }
      }
      if (ev.type === 'cook_done') {
        this.hasCookedPatty = true;
      }
      if (ev.type === 'serve') {
        this.hasServedCustomer = true;
      }
      if (ev.type === 'wash_done') {
        this.hasWashedDish = true;
      }
      if (ev.type === 'fire_extinguish' && this.getCurrentStep()?.id === 'extinguish_and_trash') {
        this.extinguishedInStep = true;
      }
      if (ev.type === 'trash' && this.getCurrentStep()?.id === 'extinguish_and_trash') {
        this.trashedInStep = true;
      }
      if (ev.type === 'catch' && ev.side === 0) {
        const dist = ev.value ?? 2.0;
        if (dist >= 1.0 && dist <= 3.0) {
          this.hasLandedSmartThrow = true;
        }
      }
      if (ev.type === 'place' && ev.label === 'station') {
        const dist = ev.value ?? 2.0;
        if (dist >= 1.0 && dist <= 3.0) {
          this.hasLandedSmartThrow = true;
        }
      }
    }

    // State-based milestone checks
    const c0 = sim.chefs[0];
    const c1 = sim.chefs[1];
    if (c0 && Math.hypot(c0.x - 4.5, c0.y - 2.5) <= 0.95) this.reachedMoveTile = true;
    if (c1 && Math.hypot(c1.x - 4.5, c1.y - 2.5) <= 0.95) this.reachedMoveTile = true;

    if (this.hasItemAnywhere(sim, (it) => it.itemId === 'meat_patty')) {
      this.hasPickedRaw = true;
      this.hasChopped = true;
    }
    if (this.hasItemAnywhere(sim, (it) => it.itemId === 'meat_cooked' && it.state === 'cooked')) {
      this.hasCookedPatty = true;
    }
    if (this.hasItemAnywhere(sim, (it) => it.itemId === 'burger' && it.state !== 'burnt')) {
      this.hasAssembledBurger = true;
    }
    if (!this.isCoop && sim.activeSoloChefIndex === 1 && this.getCurrentStep()?.id === 'switch_chef') {
      this.hasSwitchedChef = true;
    }

    // Conveyor demo evaluation in Step 11
    const cur = this.getCurrentStep();
    if (cur?.id === 'place_conveyor') {
      const belt = sim.stations.find((s) => s.x === 5 && s.y === 4);
      const receiver = sim.stations.find((s) => s.x === 6 && s.y === 4);
      if (!this.conveyorDemoActive && belt && belt.type === 'conveyor' && belt.dir === 'E') {
        this.conveyorDemoActive = true;
        this.conveyorDemoElapsed = 0;
        belt.conveyorTimer = 0;
        belt.item = {
          id: 'tut_belt_item',
          itemId: 'bread',
          state: 'raw',
          label: getItemLabel('bread'),
        };
        if (receiver) receiver.item = null;
        sim.phase = 'day';
      } else if (this.conveyorDemoActive) {
        if (receiver?.item?.id === 'tut_belt_item') {
          this.conveyorMovedItem = true;
        }
        if (this.conveyorMovedItem) {
          this.conveyorDemoElapsed += dt;
          if (this.conveyorDemoElapsed >= 0.3) {
            this.completed = true;
            sim.events.push({
              type: 'tutorial_complete',
              side: 0,
              x: sim.width / 2,
              y: sim.height / 2,
            });
          }
        }
      }
      return;
    }

    // Advance through completed steps (supports early completion of upcoming steps too!)
    let advanced = 0;
    while (!this.completed && advanced < 5) {
      const step = this.getCurrentStep();
      if (!step) break;
      if (!this.isStepSatisfied(step.id)) break;

      advanced++;
      sim.events.push({
        type: 'tutorial_step_done',
        side: 0,
        x: sim.chefs[sim.activeSoloChefIndex]?.x ?? sim.width / 2,
        y: sim.chefs[sim.activeSoloChefIndex]?.y ?? sim.height / 2,
        label: step.id,
        value: this.stepIndex,
      });

      if (this.stepIndex >= this.activeSteps.length - 1) {
        this.completed = true;
        sim.events.push({
          type: 'tutorial_complete',
          side: 0,
          x: sim.width / 2,
          y: sim.height / 2,
        });
        break;
      }
      this.stepIndex++;
      this.onStepEnter(sim);
    }
  }

  private isStepSatisfied(stepId: TutorialStepId): boolean {
    switch (stepId) {
      case 'move_and_dash': return this.reachedMoveTile;
      case 'pickup_raw': return this.hasPickedRaw;
      case 'chop_board': return this.hasChopped;
      case 'aim_throw': return this.hasLandedSmartThrow;
      case 'cook_pan': return this.hasCookedPatty;
      case 'assemble_plate': return this.hasAssembledBurger || this.hasServedCustomer;
      case 'serve_customer': return this.hasServedCustomer;
      case 'wash_dish': return this.hasWashedDish;
      case 'extinguish_and_trash': return this.extinguishedInStep && this.trashedInStep;
      case 'switch_chef': return this.hasSwitchedChef;
      case 'place_conveyor': return this.conveyorMovedItem && this.conveyorDemoElapsed >= 0.3;
    }
  }

  public skipStep(sim: TutorialSimHost): void {
    if (this.completed) return;
    if (this.stepIndex >= this.activeSteps.length - 1) {
      this.completed = true;
      sim.events.push({
        type: 'tutorial_complete',
        side: 0,
        x: sim.width / 2,
        y: sim.height / 2,
      });
      return;
    }
    this.stepIndex++;
    sim.phase = 'day';
    this.onStepEnter(sim);
  }

  public resetCurrentStep(sim: TutorialSimHost): void {
    const step = this.getCurrentStep();
    if (!step) return;
    switch (step.id) {
      case 'move_and_dash':
        this.reachedMoveTile = false;
        if (sim.chefs[0]) {
          sim.chefs[0].x = 2.5;
          sim.chefs[0].y = 3.5;
        }
        break;
      case 'pickup_raw':
        this.hasPickedRaw = false;
        if (sim.chefs[0]) sim.chefs[0].held = null;
        break;
      case 'chop_board':
        this.hasChopped = false;
        if (sim.chefs[0]) {
          sim.chefs[0].held = { id: 'tut_reset_raw', itemId: 'meat_raw', state: 'raw', label: getItemLabel('meat_raw') };
        }
        break;
      case 'aim_throw':
        this.hasLandedSmartThrow = false;
        if (sim.chefs[0]) {
          sim.chefs[0].x = 4.5;
          sim.chefs[0].y = 3.5;
          sim.chefs[0].dir = 'E';
          sim.chefs[0].held = { id: 'tut_reset_patty', itemId: 'meat_patty', state: 'chopped', label: getItemLabel('meat_patty') };
        }
        if (sim.chefs[1]) {
          sim.chefs[1].x = 6.5;
          sim.chefs[1].y = 3.5;
          sim.chefs[1].held = null;
        }
        break;
      case 'cook_pan': {
        this.hasCookedPatty = false;
        const stove = this.findStation(sim, 'stove_pan', 5, 1);
        if (stove) {
          stove.item = null;
          stove.onFire = false;
          stove.progress = 0;
          stove.burnProgress = 0;
        }
        if (sim.chefs[0]) {
          sim.chefs[0].held = { id: 'tut_reset_cook', itemId: 'meat_patty', state: 'chopped', label: getItemLabel('meat_patty') };
        }
        break;
      }
      case 'assemble_plate':
        this.hasAssembledBurger = false;
        break;
      case 'serve_customer':
        this.hasServedCustomer = false;
        break;
      case 'wash_dish':
        this.hasWashedDish = false;
        break;
      case 'extinguish_and_trash':
        this.extinguishedInStep = false;
        this.trashedInStep = false;
        break;
      case 'switch_chef':
        this.hasSwitchedChef = false;
        sim.activeSoloChefIndex = 0;
        break;
      case 'place_conveyor':
        break;
    }
    this.onStepEnter(sim);
  }

  public getState(sim: TutorialSimHost): TutorialGuideState {
    const step = this.getCurrentStep();
    if (!step || this.completed) {
      return {
        active: false,
        stepIndex: this.activeSteps.length - 1,
        totalSteps: this.activeSteps.length,
        stepId: 'completed',
        title: 'Hoàn Thành Bếp Tập Sự',
        instruction: 'Bạn đã sẵn sàng mở quán thật ở Ngày 1!',
        iconKey: 'trophy',
        keyHints: [],
        highlightTiles: [],
        completed: true,
      };
    }

    const highlightTiles: TutorialHighlightTile[] = [];
    let subProgress: { current: number; target: number } | undefined;

    switch (step.id) {
      case 'move_and_dash':
        highlightTiles.push({ x: 4, z: 2, kind: 'move' });
        break;
      case 'pickup_raw':
        highlightTiles.push({ x: 2, z: 1, kind: 'target' });
        break;
      case 'chop_board':
        highlightTiles.push({ x: 4, z: 1, kind: 'target' });
        break;
      case 'aim_throw':
        highlightTiles.push({ x: 4, z: 3, kind: 'stand' });
        highlightTiles.push({ x: 6, z: 3, kind: 'target' });
        break;
      case 'cook_pan':
        highlightTiles.push({ x: 5, z: 1, kind: 'target' });
        break;
      case 'assemble_plate': {
        const plateItem = sim.chefs
          .map((c) => c.held)
          .find((it) => it && (it.itemId === 'plate_clean' || it.contents))
          ?? sim.stations.map((s) => s.item).find((it) => it && (it.itemId === 'plate_clean' || it.contents));
        const contents = plateItem?.contents ?? [];
        const haveCount =
          (contents.includes('bread') ? 1 : 0) +
          (contents.includes('meat_cooked') ? 1 : 0) +
          (contents.includes('tomato_slice') ? 1 : 0);
        subProgress = { current: haveCount, target: 3 };
        if (!plateItem) {
          highlightTiles.push({ x: 1, z: 3, kind: 'target' });
        } else if (!contents.includes('bread')) {
          highlightTiles.push({ x: 1, z: 1, kind: 'target' });
        } else if (!contents.includes('meat_cooked')) {
          highlightTiles.push({ x: 5, z: 1, kind: 'target' });
        } else if (!contents.includes('tomato_slice')) {
          highlightTiles.push({ x: 3, z: 1, kind: 'target' });
          highlightTiles.push({ x: 4, z: 1, kind: 'stand' });
        }
        break;
      }
      case 'serve_customer':
        highlightTiles.push({ x: 7, z: 3, kind: 'target' });
        break;
      case 'wash_dish': {
        const holdingDirty = sim.chefs.some((c) => c.held?.itemId === 'plate_dirty');
        const sink = this.findStation(sim, 'sink', 1, 4);
        if (holdingDirty || (sink && sink.dirtyStack > 0)) {
          highlightTiles.push({ x: 1, z: 4, kind: 'target' });
        } else {
          highlightTiles.push({ x: 7, z: 3, kind: 'target' });
        }
        break;
      }
      case 'extinguish_and_trash': {
        const doneCount = (this.extinguishedInStep ? 1 : 0) + (this.trashedInStep ? 1 : 0);
        subProgress = { current: doneCount, target: 2 };
        if (!this.extinguishedInStep) {
          highlightTiles.push({ x: 5, z: 1, kind: 'target' });
        } else {
          highlightTiles.push({ x: 7, z: 1, kind: 'target' });
        }
        break;
      }
      case 'switch_chef':
        highlightTiles.push({ x: 6, z: 3, kind: 'stand' });
        break;
      case 'place_conveyor':
        highlightTiles.push({ x: 5, z: 4, kind: 'place' });
        if (this.conveyorDemoActive) {
          highlightTiles.push({ x: 6, z: 4, kind: 'target' });
        }
        break;
    }

    return {
      active: true,
      stepIndex: this.stepIndex,
      totalSteps: this.activeSteps.length,
      stepId: step.id,
      title: step.title,
      instruction: step.instruction,
      iconKey: step.iconKey,
      keyHints: [...step.keyHints],
      highlightTiles,
      completed: false,
      subProgress,
    };
  }
}
