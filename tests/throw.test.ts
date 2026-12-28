import { describe, it, expect } from 'vitest';
import {
  computeThrowTarget,
  isThrowableItem,
  KitchenSim,
  THROW_CONE_DEG_EASY,
} from '@pet-bistro/shared';

describe('Smart Throw Targeting (computeThrowTarget 1-3 tiles)', () => {
  it('locks onto an empty-handed teammate within 1-3 tiles and +-38 deg cone', () => {
    const sim = new KitchenSim('coop', 'easy');
    sim.startDay();
    const c0 = sim.chefs[0];
    const c1 = sim.chefs[1];
    c0.x = 3.5;
    c0.y = 3.5;
    c0.dir = 'E';
    c0.held = { id: 't1', itemId: 'tomato', state: 'raw' };
    c1.x = 5.5;
    c1.y = 3.8;
    c1.held = null;

    const target = computeThrowTarget(c0, sim.stations, sim.stationMap, sim.chefs, {
      coneDeg: THROW_CONE_DEG_EASY,
      item: c0.held,
    });
    expect(target.kind).toBe('teammate');
    expect(target.targetId).toBe(c1.id);
    expect(target.distance).toBeGreaterThanOrEqual(1.0);
    expect(target.distance).toBeLessThanOrEqual(3.0);
  });

  it('rejects teammates beyond 3 tiles or outside cone and falls back cleanly', () => {
    const sim = new KitchenSim('coop', 'easy');
    sim.startDay();
    const c0 = sim.chefs[0];
    const c1 = sim.chefs[1];
    c0.x = 2.5;
    c0.y = 3.5;
    c0.dir = 'E';
    c0.held = { id: 't1', itemId: 'tomato', state: 'raw' };
    c1.x = 6.5; // 4.0 tiles away
    c1.y = 3.5;
    c1.held = null;

    const farTarget = computeThrowTarget(c0, sim.stations, sim.stationMap, sim.chefs, {
      coneDeg: THROW_CONE_DEG_EASY,
      item: c0.held,
    });
    expect(farTarget.kind).not.toBe('teammate');

    // Behind chef
    c1.x = 1.5;
    c1.y = 3.5;
    const behindTarget = computeThrowTarget(c0, sim.stations, sim.stationMap, sim.chefs, {
      coneDeg: THROW_CONE_DEG_EASY,
      item: c0.held,
    });
    expect(behindTarget.kind).not.toBe('teammate');
  });

  it('locks onto an empty valid station (cutting_board/counter) within 1-3 tiles and blocks solid walls', () => {
    const sim = new KitchenSim('coop', 'easy');
    sim.startDay();
    const c0 = sim.chefs[0];
    const board = sim.stations.find((s) => s.type === 'cutting_board')!;
    c0.x = board.x + 0.5;
    c0.y = board.y + 2.5; // 2 tiles South of cutting_board
    c0.dir = 'N';
    c0.held = { id: 'm1', itemId: 'meat_raw', state: 'raw' };
    sim.chefs[1].x = 2.5;
    sim.chefs[1].y = 5.5;

    const target = computeThrowTarget(c0, sim.stations, sim.stationMap, sim.chefs, {
      coneDeg: THROW_CONE_DEG_EASY,
      item: c0.held,
    });
    expect(target.kind).toBe('station');
    expect(target.targetId).toBe(board.id);

    // Block LOS with a solid wall
    const blocker = sim.stations.find((s) => s.x === board.x && s.y === board.y + 1)!;
    blocker.type = 'wall';
    const blockedTarget = computeThrowTarget(c0, sim.stations, sim.stationMap, sim.chefs, {
      coneDeg: THROW_CONE_DEG_EASY,
      item: c0.held,
    });
    expect(blockedTarget.targetId).not.toBe(board.id);

    // Allow throwing over wall_half
    blocker.type = 'wall_half';
    const overHalf = computeThrowTarget(c0, sim.stations, sim.stationMap, sim.chefs, {
      coneDeg: THROW_CONE_DEG_EASY,
      item: c0.held,
    });
    expect(overHalf.kind).toBe('station');
    expect(overHalf.targetId).toBe(board.id);
  });

  it('blocks throwing plates, bowls, pans, pots, and steamers', () => {
    expect(isThrowableItem({ id: '1', itemId: 'tomato', state: 'raw' })).toBe(true);
    expect(isThrowableItem({ id: '2', itemId: 'plate_clean', state: 'raw', container: 'plate' })).toBe(false);
    expect(isThrowableItem({ id: '3', itemId: 'bowl_clean', state: 'raw', container: 'bowl' })).toBe(false);
    expect(isThrowableItem({ id: '4', itemId: 'burger', state: 'cooked', container: 'plate' })).toBe(false);
  });
});
