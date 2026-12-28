import { describe, it, expect } from 'vitest';
import {
  computeCustomerMaxPatience,
  CUSTOMER_URGENT_SECONDS,
  KitchenSim,
  MAX_SIM_DT,
  PATIENCE_SCALE,
  validateKitchenLayout,
} from '@pet-bistro/shared';

describe('Kitchen Logic, Fire, Solo Tab, 1v1 Sabotage & BFS', () => {
  it('runs chop -> cook -> burn -> fire -> mug extinguish AND bare-hand extinguish', () => {
    const sim = new KitchenSim('coop', 'normal', () => 0.1);
    expect(sim.startDay().valid).toBe(true);
    const chef = sim.chefs[0];
    const board = sim.stations.find((s) => s.type === 'cutting_board')!;
    const stove = sim.stations.find((s) => s.type === 'stove_pan')!;
    const water = sim.stations.find((s) => s.type === 'water_dispenser')!;

    // Place meat_raw on board & chop
    board.item = { id: 'm1', itemId: 'meat_raw', state: 'raw' };
    chef.x = board.x + 0.5;
    chef.y = board.y + 1.3;
    chef.dir = 'N';
    sim.setChefInput(0, { interactHeld: true });
    for (let i = 0; i < 40; i++) sim.step(0.1);
    expect(board.item?.itemId).toBe('meat_patty');

    // Move to stove and cook to cooked then burnt+fire
    stove.item = board.item;
    board.item = null;
    stove.progress = 0;
    for (let i = 0; i < 150; i++) sim.step(0.1);
    expect(stove.onFire).toBe(true);

    // Method 1: extinguish immediately with mug.glb
    chef.held = null;
    sim.handleInteractPress(chef, water);
    expect(chef.held?.itemId).toBe('water_mug');
    expect(chef.held?.hasWater).toBe(true);
    sim.handleInteractPress(chef, stove);
    expect(stove.onFire).toBe(false);
    expect(chef.held?.hasWater).toBe(false);

    // Method 2: emergency bare-hand extinguish (1.8s hold)
    stove.onFire = true;
    stove.progress = 0;
    chef.held = null;
    chef.extinguishCooldown = 0;
    chef.x = stove.x + 0.5;
    chef.y = stove.y + 1.3;
    chef.dir = 'N';
    sim.setChefInput(0, { interactHeld: true });
    for (let i = 0; i < 25; i++) sim.step(0.1);
    expect(stove.onFire).toBe(false);
    expect(sim.sides[0].firesExtinguished).toBe(2);
  });

  it('serves a customer, builds combo tip, and washes dirty plate back into shared dish pool', () => {
    const sim = new KitchenSim('coop', 'normal', () => 0.1);
    sim.startDay();
    const chef = sim.chefs[0];
    const table = sim.stations.find((s) => s.type === 'dining_table')!;
    const sink = sim.stations.find((s) => s.type === 'sink')!;
    const rack = sim.stations.find((s) => s.type === 'plate_rack')!;

    // Pick clean plate from pool
    sim.handleInteractPress(chef, rack);
    expect(sim.sides[0].cleanDishesInRack).toBe(5);
    chef.held = null;

    // Seed seated customer ordering burger
    const cust = {
      id: 'cust_test',
      side: 0 as const,
      petModel: 'models/pets/animal_cat.glb',
      isVip: false,
      tableId: table.id,
      x: table.x + 0.5,
      y: table.y + 0.5,
      targetX: table.x + 0.5,
      targetY: table.y + 0.5,
      state: 'seated' as const,
      orderDishId: 'burger',
      patience: 35,
      maxPatience: 40,
      eatTimer: 5.0,
    };
    sim.customers.push(cust);
    table.seatOccupiedBy = cust.id;

    chef.held = { id: 'b1', itemId: 'burger', state: 'cooked', container: 'plate' };
    const coinsBefore = sim.sides[0].coins;
    sim.handleInteractPress(chef, table);
    expect(sim.sides[0].coins).toBeGreaterThan(coinsBefore);
    expect(sim.sides[0].combo).toBe(1);

    // Wait for customer to finish eating and leave dirty plate
    for (let i = 0; i < 60; i++) sim.step(0.1);
    expect(table.item?.itemId).toBe('plate_dirty');

    // Move dirty plate to sink and wash it
    sim.handleInteractPress(chef, table);
    expect(chef.held?.itemId).toBe('plate_dirty');
    sim.handleInteractPress(chef, sink);
    expect(sink.dirtyStack).toBe(1);
    chef.x = sink.x + 0.5;
    chef.y = sink.y + 1.3;
    chef.dir = 'W';
    chef.x = sink.x + 1.2;
    chef.y = sink.y + 0.5;
    sim.setChefInput(0, { interactHeld: true });
    for (let i = 0; i < 30; i++) sim.step(0.1);
    expect(sink.dirtyStack).toBe(0);
    expect(sim.sides[0].cleanDishesInRack).toBe(6);
  });

  it('supports Solo instant Tab swap and 75% auto-assist for inactive chef', () => {
    const sim = new KitchenSim('solo', 'normal');
    sim.startDay();
    expect(sim.activeSoloChefIndex).toBe(0);
    sim.swapSoloChef();
    expect(sim.activeSoloChefIndex).toBe(1);

    // Place chef 0 in front of cutting board with tomato; should auto-chop while chef 1 is active
    const board = sim.stations.find((s) => s.type === 'cutting_board')!;
    board.item = { id: 't1', itemId: 'tomato', state: 'raw' };
    const chef0 = sim.chefs[0];
    chef0.x = board.x + 0.5;
    chef0.y = board.y + 1.3;
    chef0.dir = 'N';
    for (let i = 0; i < 25; i++) sim.step(0.1);
    expect(board.item?.itemId).toBe('tomato_slice');
  });

  it('triggers 1v1 Versus Sabotage on Combo 3 and VIP serve', () => {
    const sim = new KitchenSim('versus', 'normal', () => 0.2);
    sim.startDay();
    expect(sim.sides.length).toBe(2);

    const t0 = sim.stations.find((s) => s.side === 0 && s.type === 'dining_table')!;
    const chef0 = sim.chefs[0];
    sim.sides[0].combo = 2;
    const cust = {
      id: 'cv1',
      side: 0 as const,
      petModel: 'models/pets/animal_panda.glb',
      isVip: true,
      tableId: t0.id,
      x: t0.x + 0.5,
      y: t0.y + 0.5,
      targetX: t0.x + 0.5,
      targetY: t0.y + 0.5,
      state: 'seated' as const,
      orderDishId: 'burger',
      patience: 25,
      maxPatience: 30,
      eatTimer: 5.0,
    };
    sim.customers.push(cust);
    t0.seatOccupiedBy = cust.id;
    chef0.held = { id: 'd1', itemId: 'burger', state: 'cooked', container: 'plate' };
    sim.handleInteractPress(chef0, t0);

    expect(sim.sides[0].sabotage.countSent).toBe(1);
    expect(sim.sides[1].sabotage.countReceived).toBe(1);
  });

  it('blocks night opening when BFS Reachability Check finds a blocked dining table', () => {
    const sim = new KitchenSim('coop', 'normal');
    expect(validateKitchenLayout(sim.stations, sim.unlockedMenus, 1).valid).toBe(true);

    // Block table (9,2) completely from door and chefs
    const blockCoords: Array<[number, number]> = [
      [8, 2], [10, 2], [9, 3],
    ];
    for (const [bx, by] of blockCoords) {
      const st = sim.stations.find((s) => s.x === bx && s.y === by);
      if (st) st.type = 'counter';
    }
    const res = validateKitchenLayout(sim.stations, sim.unlockedMenus, 1);
    expect(res.valid).toBe(false);
    expect(res.blockedTiles.length).toBeGreaterThan(0);
  });

  it('starts normal difficulty with 5 hearts and 80 coins', () => {
    const sim = new KitchenSim('coop', 'normal');
    expect(sim.sides[0].hearts).toBe(5);
    expect(sim.sides[0].maxHearts).toBe(5);
    expect(sim.sides[0].coins).toBe(80);
  });

  it('supports direct crate-to-plate assembly for bread', () => {
    const sim = new KitchenSim('coop', 'normal');
    sim.startDay();
    const chef = sim.chefs[0];
    const breadCrate = sim.stations.find((s) => s.type === 'crate' && s.ingredientId === 'bread')!;
    chef.held = {
      id: 'p_clean',
      itemId: 'plate_clean',
      state: 'raw',
      container: 'plate',
      contents: [],
    };
    sim.handleInteractPress(chef, breadCrate);
    expect(chef.held?.container).toBe('plate');
    expect(chef.held?.contents).toContain('bread');
  });

  it('auto-pulls a clean plate when combining two compatible ingredients on a counter', () => {
    const sim = new KitchenSim('coop', 'normal');
    sim.startDay();
    const chef = sim.chefs[0];
    const counter = sim.stations.find((s) => s.type === 'counter')!;
    counter.item = { id: 'b1', itemId: 'bread', state: 'raw' };
    chef.held = { id: 'm1', itemId: 'meat_cooked', state: 'cooked' };
    const cleanBefore = sim.sides[0].cleanDishesInRack;

    sim.handleInteractPress(chef, counter);

    expect(chef.held).toBeNull();
    expect(counter.item?.container).toBe('plate');
    expect(counter.item?.contents).toEqual(expect.arrayContaining(['bread', 'meat_cooked']));
    expect(sim.sides[0].cleanDishesInRack).toBe(cleanBefore - 1);
  });
});

describe('Customer Patience x4 & Drain-Rate Audit', () => {
  it('quadruples maxPatience across coop/versus/solo and normal/vip without clamping to dayDuration', () => {
    expect(PATIENCE_SCALE).toBe(4);
    expect(computeCustomerMaxPatience(1, 'coop', 'normal', false)).toBe(272);
    expect(computeCustomerMaxPatience(1, 'coop', 'challenge', false)).toBe(272);
    expect(computeCustomerMaxPatience(1, 'coop', 'normal', true)).toBe(217.6);
    expect(computeCustomerMaxPatience(1, 'versus', 'normal', true, true)).toBe(184.96);
    expect(computeCustomerMaxPatience(1, 'solo', 'normal', false)).toBe(312.8);
    expect(computeCustomerMaxPatience(1, 'solo', 'normal', true)).toBe(250.24);
    // Floor at Day 20+
    expect(computeCustomerMaxPatience(20, 'coop', 'normal', false)).toBe(168);
    expect(computeCustomerMaxPatience(20, 'coop', 'normal', true)).toBe(134.4);
    expect(computeCustomerMaxPatience(20, 'solo', 'normal', false)).toBe(193.2);

    const sim = new KitchenSim('coop', 'normal', () => 0.1);
    sim.startDay();
    for (let i = 0; i < 40; i++) sim.step(0.1);
    expect(sim.customers.length).toBeGreaterThan(0);
    const spawned = sim.customers[0];
    expect(spawned.maxPatience).toBe(272);
    expect(spawned.maxPatience).toBeGreaterThan(sim.dayDuration);
  });

  it('slows patience drain to x0.5 when a chef is nearby or holding the ordered dish', () => {
    const sim = new KitchenSim('coop', 'normal', () => 0.1);
    sim.startDay();
    const table = sim.stations.find((s) => s.type === 'dining_table')!;
    const cust = {
      id: 'cust_calm',
      side: 0 as const,
      petModel: 'models/pets/animal_cat.glb',
      isVip: false,
      tableId: table.id,
      x: table.x + 0.5,
      y: table.y + 0.5,
      targetX: table.x + 0.5,
      targetY: table.y + 0.5,
      state: 'seated' as const,
      orderDishId: 'burger',
      patience: 272,
      maxPatience: 272,
      eatTimer: 5.0,
    };
    sim.customers.push(cust);
    table.seatOccupiedBy = cust.id;

    // Far & empty-handed: drains at x1.0
    sim.chefs[0].x = 2.5;
    sim.chefs[0].y = 2.5;
    sim.chefs[0].held = null;
    sim.chefs[1].x = 2.5;
    sim.chefs[1].y = 2.5;
    sim.chefs[1].held = null;
    sim.step(0.2);
    expect(cust.patience).toBeCloseTo(271.8, 3);

    // Nearby (<= 1.8 tiles): drains at x0.5
    sim.chefs[0].x = cust.x - 1.0;
    sim.chefs[0].y = cust.y;
    sim.step(0.2);
    expect(cust.patience).toBeCloseTo(271.7, 3);

    // Far, holding exact ordered dish: drains at x0.5
    sim.chefs[0].x = 2.5;
    sim.chefs[0].y = 2.5;
    sim.chefs[0].held = { id: 'h1', itemId: 'burger', state: 'cooked', container: 'plate' };
    sim.step(0.2);
    expect(cust.patience).toBeCloseTo(271.6, 3);
  });

  it('clamps dt spikes and invalid dt values and triggers urgent/leave accurately', () => {
    const sim = new KitchenSim('coop', 'normal', () => 0.1);
    sim.startDay();
    const table = sim.stations.find((s) => s.type === 'dining_table')!;
    const cust = {
      id: 'cust_spike',
      side: 0 as const,
      petModel: 'models/pets/animal_cat.glb',
      isVip: false,
      tableId: table.id,
      x: table.x + 0.5,
      y: table.y + 0.5,
      targetX: table.x + 0.5,
      targetY: table.y + 0.5,
      state: 'seated' as const,
      orderDishId: 'burger',
      patience: 272,
      maxPatience: 272,
      eatTimer: 5.0,
    };
    sim.customers.push(cust);
    table.seatOccupiedBy = cust.id;
    sim.chefs[0].x = 2.5;
    sim.chefs[0].y = 2.5;
    sim.chefs[1].x = 2.5;
    sim.chefs[1].y = 2.5;

    // Invalid dt does not drain
    sim.step(Number.NaN);
    sim.step(-5);
    expect(cust.patience).toBe(272);

    // Huge spike drains at most MAX_SIM_DT
    sim.step(15.0);
    expect(cust.patience).toBeCloseTo(272 - MAX_SIM_DT, 4);

    // Crossing CUSTOMER_URGENT_SECONDS (15s) emits customer_angry
    cust.patience = CUSTOMER_URGENT_SECONDS + 0.05;
    const evsUrgent = sim.step(0.1);
    expect(evsUrgent.some((e) => e.type === 'customer_angry')).toBe(true);

    // Full depletion leaves angry and costs 1 heart
    const heartsBefore = sim.sides[0].hearts;
    cust.patience = 0.05;
    const evsLeave = sim.step(0.1);
    expect(evsLeave.some((e) => e.type === 'customer_leave')).toBe(true);
    expect(cust.state).toBe('leaving_angry');
    expect(sim.sides[0].hearts).toBe(heartsBefore - 1);
  });
});
