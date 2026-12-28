import { describe, it, expect } from 'vitest';
import { DISHES, KitchenSim } from '@pet-bistro/shared';

function runHeadlessBotDay(sim: KitchenSim): void {
  const table = sim.stations.find((s) => s.type === 'dining_table')!;
  let serveTimer = 0;
  while (sim.phase === 'day') {
    sim.step(0.2);
    serveTimer += 0.2;
    // Bot serves seated customers every ~4.5s (faster on higher days with better kitchen upgrades)
    const botPace = Math.max(2.6, 5.2 - sim.day * 0.14);
    if (serveTimer >= botPace) {
      serveTimer = 0;
      const seated = sim.customers.find((c) => c.state === 'seated');
      if (seated) {
        expect(seated.maxPatience).toBeGreaterThan(sim.dayDuration);
        const tbl = sim.stations.find((s) => s.id === seated.tableId) ?? table;
        const chef = sim.chefs[0];
        const dish = DISHES[seated.orderDishId];
        chef.held = {
          id: `bot_dish_${sim.tick}`,
          itemId: seated.orderDishId,
          state: 'cooked',
          container: dish?.serveContainer ?? 'plate',
        };
        sim.handleInteractPress(chef, tbl);
      }
      // Clean dirty plates
      for (const st of sim.stations) {
        if (st.type === 'dining_table' && st.item?.itemId === 'plate_dirty') {
          st.item = null;
        }
      }
    }
  }
}

describe('Bot Balance Simulation (Day 1 -> Day 15+)', () => {
  it('progresses cleanly through Day 1 -> Day 15 Victory with roguelike cards & shop economy', () => {
    let seed = 42;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const sim = new KitchenSim('coop', 'normal', rng);

    for (let day = 1; day <= 15; day++) {
      const res = sim.startDay();
      expect(res.valid, `Coop Day ${day}: ${res.reasons.join('; ')}`).toBe(true);
      runHeadlessBotDay(sim);

      if (day === 15) {
        expect(sim.phase).toBe('victory');
        break;
      }
      expect(sim.phase).toBe('summary');
      sim.proceedFromSummary();
      if (sim.phase === 'card_pick') {
        expect(sim.pendingCardChoices.length).toBeGreaterThan(0);
        sim.pickModifierCard(sim.pendingCardChoices[0]);
      }
      expect(sim.phase).toBe('night');
      expect(sim.sides[0].coins).toBeGreaterThan(0);
    }

    expect(sim.sides[0].dishesServed).toBeGreaterThan(50);
    expect(sim.sides[0].totalTips).toBeGreaterThan(1000);
    expect(sim.unlockedMenus.length).toBeGreaterThanOrEqual(2);
  });

  it('keeps Solo pace comfortable across Days 1-6', () => {
    const sim = new KitchenSim('solo', 'normal', () => 0.3);
    for (let day = 1; day <= 6; day++) {
      const res = sim.startDay();
      expect(res.valid, `Solo Day ${day}: ${res.reasons.join('; ')}`).toBe(true);
      runHeadlessBotDay(sim);
      expect(sim.phase).toBe('summary');
      sim.proceedFromSummary();
      if (sim.phase === 'card_pick') sim.pickModifierCard(sim.pendingCardChoices[0]);
    }
    expect(sim.sides[0].hearts).toBeGreaterThan(0);
  });
});
