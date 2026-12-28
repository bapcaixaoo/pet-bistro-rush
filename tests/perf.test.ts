import { describe, it, expect } from 'vitest';
import { KitchenSim } from '@pet-bistro/shared';

describe('Render Free 0.1 CPU Performance Stress Benchmark', () => {
  it('runs 1,000 ticks of Day 15 1v1 with full customers + 12 conveyors under 8ms/tick', () => {
    const sim = new KitchenSim('versus', 'normal', () => 0.4);
    sim.day = 15;
    sim.unlockedMenus = ['burger', 'sushi', 'fastfood', 'soup', 'dessert'];

    // Add 6 conveyors per side (12 total)
    const addConveyors = (side: 0 | 1) => {
      const floors = sim.stations.filter((s) => s.side === side && s.type === 'floor' && s.isChefSpawn === undefined);
      for (let i = 0; i < 6 && i < floors.length; i++) {
        floors[i].type = 'conveyor';
        floors[i].dir = 'E';
        floors[i].item = { id: `cv_${side}_${i}`, itemId: 'tomato', state: 'raw' };
      }
    };
    addConveyors(0);
    addConveyors(1);

    // Start directly in day phase (skip strict layout check for stress layout)
    sim.phase = 'day';
    sim.dayDuration = 90;
    sim.dayTimeRemaining = 90;

    const start = performance.now();
    for (let i = 0; i < 1000; i++) {
      sim.setChefInput(0, { mx: Math.sin(i * 0.1), my: Math.cos(i * 0.1) });
      sim.setChefInput(1, { mx: Math.cos(i * 0.1), my: Math.sin(i * 0.1) });
      sim.step(1 / 15);
      if (sim.phase !== 'day') {
        sim.phase = 'day';
        sim.dayTimeRemaining = 90;
      }
    }
    const elapsed = performance.now() - start;
    const avgMs = elapsed / 1000;
    expect(avgMs).toBeLessThan(8.0);
  });
});
