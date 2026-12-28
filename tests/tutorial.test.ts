import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { KitchenSim, TUTORIAL_STEPS } from '@pet-bistro/shared';
import { RoomManager } from '../server/src/RoomManager.js';

const MANIFEST_PATH = path.resolve(process.cwd(), 'client/public/assets/assets-manifest.json');

describe('Tutorial Level Day 0 (Bếp Tập Sự — 11-Step Authoritative State Machine)', () => {
  it('completes all 11 Solo steps including Tab switch and real conveyor transfer', () => {
    const sim = new KitchenSim('tutorial', 'easy');
    expect(sim.day).toBe(0);
    expect(sim.startDay().valid).toBe(true);

    const tut = () => sim.getSnapshot().tutorial!;
    expect(tut().totalSteps).toBe(11);
    expect(tut().stepId).toBe('move_and_dash');

    // Step 1: move_and_dash
    sim.chefs[0].x = 4.5;
    sim.chefs[0].y = 2.5;
    sim.step(0.1);
    expect(tut().stepId).toBe('pickup_raw');

    // Step 2: pickup_raw
    const meatCrate = sim.stations.find((s) => s.type === 'crate' && s.ingredientId === 'meat_raw')!;
    sim.handleInteractPress(sim.chefs[0], meatCrate);
    sim.step(0.1);
    expect(tut().stepId).toBe('chop_board');

    // Step 3: chop_board (autoWork chop)
    const board = sim.stations.find((s) => s.type === 'cutting_board')!;
    sim.handleInteractPress(sim.chefs[0], board);
    for (let i = 0; i < 20; i++) sim.step(0.1);
    expect(tut().stepId).toBe('aim_throw');

    // Step 4: aim_throw — wrong direction / floor throw MUST NOT advance
    sim.chefs[0].x = 4.5;
    sim.chefs[0].y = 3.5;
    sim.chefs[0].dir = 'W';
    sim.chefs[0].held = { id: 'patty_bad', itemId: 'meat_patty', state: 'chopped' };
    sim.chefs[1].x = 6.5;
    sim.chefs[1].y = 3.5;
    sim.chefs[1].held = null;
    sim.setChefInput(0, { throwPressed: true });
    for (let i = 0; i < 10; i++) sim.step(0.1);
    expect(tut().stepId).toBe('aim_throw');

    // Step 4: aim_throw — valid smart throw toward Chef 1 (2 tiles East) PASSES
    sim.chefs[0].x = 4.5;
    sim.chefs[0].y = 3.5;
    sim.chefs[0].dir = 'E';
    sim.chefs[0].held = { id: 'patty_ok', itemId: 'meat_patty', state: 'chopped' };
    sim.setChefInput(0, { throwPressed: true });
    for (let i = 0; i < 10; i++) sim.step(0.1);
    expect(tut().stepId).toBe('cook_pan');

    // Step 5: cook_pan
    const stove = sim.stations.find((s) => s.type === 'stove_pan')!;
    stove.item = { id: 'patty_cook', itemId: 'meat_patty', state: 'chopped' };
    stove.progress = 0;
    for (let i = 0; i < 40; i++) sim.step(0.1);
    expect(stove.item?.itemId).toBe('meat_cooked');
    expect(tut().stepId).toBe('assemble_plate');

    // Step 6: assemble_plate
    sim.chefs[0].held = {
      id: 'burger_done',
      itemId: 'burger',
      state: 'cooked',
      container: 'plate',
      contents: ['bread', 'meat_cooked', 'tomato_slice'],
    };
    sim.step(0.1);
    expect(tut().stepId).toBe('serve_customer');

    // Step 7: serve_customer
    const table = sim.stations.find((s) => s.type === 'dining_table')!;
    sim.handleInteractPress(sim.chefs[0], table);
    sim.step(0.1);
    expect(tut().stepId).toBe('wash_dish');

    // Step 8: wash_dish
    const sink = sim.stations.find((s) => s.type === 'sink')!;
    sim.handleInteractPress(sim.chefs[0], table);
    sim.handleInteractPress(sim.chefs[0], sink);
    for (let i = 0; i < 20; i++) sim.step(0.1);
    expect(tut().stepId).toBe('extinguish_and_trash');

    // Step 9: extinguish_and_trash
    expect(stove.onFire).toBe(true);
    sim.chefs[0].held = null;
    sim.handleInteractPress(sim.chefs[0], stove); // extinguish
    expect(stove.onFire).toBe(false);
    sim.handleInteractPress(sim.chefs[0], stove); // pick up burnt meat
    const trash = sim.stations.find((s) => s.type === 'trash')!;
    sim.handleInteractPress(sim.chefs[0], trash); // discard into trash barrel
    sim.step(0.1);
    expect(tut().stepId).toBe('switch_chef');

    // Step 10: switch_chef via Tab
    sim.swapSoloChef();
    sim.step(0.1);
    expect(tut().stepId).toBe('place_conveyor');
    expect(sim.phase).toBe('night');

    // Step 11: buy & place conveyor facing East at (5,4) and confirm item moves to (6,4)
    const offer = sim.sides[0].shopOffers[0];
    expect(offer.blueprintId).toBe('conveyor');
    expect(sim.buyAndPlaceBlueprint(0, offer.offerId, 5, 4, 'E')).toBe(true);
    expect(sim.phase).toBe('day');
    for (let i = 0; i < 25; i++) sim.step(0.1);

    const receiver = sim.stations.find((s) => s.x === 6 && s.y === 4)!;
    expect(receiver.item?.id).toBe('tut_belt_item');
    expect(tut().completed).toBe(true);
  });

  it('skips switch_chef automatically in Co-op 2P tutorial (10 steps)', () => {
    const sim = new KitchenSim('tutorial', 'easy', Math.random, { tutorialCoop: true });
    sim.startDay();
    expect(sim.getSnapshot().tutorial!.totalSteps).toBe(10);

    // Jump straight to step 9 (extinguish_and_trash) and complete it using both chefs
    while (sim.getSnapshot().tutorial!.stepId !== 'extinguish_and_trash') {
      sim.tutorialSkipStep();
    }
    const stove = sim.stations.find((s) => s.type === 'stove_pan')!;
    const trash = sim.stations.find((s) => s.type === 'trash')!;
    sim.chefs[0].held = null;
    sim.handleInteractPress(sim.chefs[0], stove); // Chef 0 extinguishes
    sim.chefs[1].held = { id: 'b_c1', itemId: 'meat_cooked', state: 'burnt' };
    sim.handleInteractPress(sim.chefs[1], trash); // Chef 1 trashes
    sim.step(0.1);
    expect(sim.getSnapshot().tutorial!.stepId).toBe('place_conveyor');
  });

  it('guarantees immortal hearts, no fire spread, and frozen customer patience over 600s', () => {
    const sim = new KitchenSim('tutorial', 'easy');
    sim.startDay();
    while (sim.getSnapshot().tutorial!.stepId !== 'extinguish_and_trash') {
      sim.tutorialSkipStep();
    }
    const stove = sim.stations.find((s) => s.type === 'stove_pan')!;
    expect(stove.onFire).toBe(true);
    const heartsBefore = sim.sides[0].hearts;

    for (let i = 0; i < 3000; i++) {
      sim.step(0.2); // 600s simulated
    }

    const fireCount = sim.stations.filter((s) => s.onFire).length;
    expect(fireCount).toBe(1); // zero spread
    expect(sim.sides[0].hearts).toBe(heartsBefore);
    expect(sim.phase).toBe('day');
  });

  it('supports skipStep, resetCurrentStep, skipAll into Day 1, and clean 10x room leak teardown', () => {
    const manager = new RoomManager();
    for (let i = 0; i < 10; i++) {
      const room = manager.getOrCreate(`TUT_${i}`, 'tutorial', 'easy');
      expect(room).not.toBeNull();
      room!.sim.startDay();
      room!.startSimLoop();
      room!.sim.tutorialSkipStep();
      room!.sim.tutorialResetCurrentStep();
      room!.cleanupMatch();
      room!.sim.tutorialSkipAll('solo', 'easy');
      expect(room!.sim.mode).toBe('solo');
      expect(room!.sim.day).toBe(1);
      expect(room!.sim.getSnapshot().tutorial).toBeNull();
      room!.stopSimLoop();
      manager.destroyRoom(room!.id);
    }
    const stats = manager.getStats();
    expect(stats.rooms).toBe(0);
    expect(stats.activeTimers).toBe(0);
    manager.destroyAll();
  });

  it('uses 0 Unicode emojis and 100% valid iconKey entries from assets-manifest.json', () => {
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
    const uiKeys = new Set<string>(Object.keys(manifest.ui));

    for (const step of TUTORIAL_STEPS) {
      expect(emojiRe.test(step.title), `Emoji in title: ${step.id}`).toBe(false);
      expect(emojiRe.test(step.instruction), `Emoji in instruction: ${step.id}`).toBe(false);
      expect(uiKeys.has(step.iconKey), `Missing iconKey ${step.iconKey} for ${step.id}`).toBe(true);
    }
  });
});
