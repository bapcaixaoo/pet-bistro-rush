import { describe, it, expect } from 'vitest';
import { RoomManager } from '../server/src/RoomManager.js';

describe('Room Lifecycle, 0 Hz Night Sleep & Memory Cleanup', () => {
  it('creates, runs Day/Fire/Night, rematches and destroys 20 rooms with 0 leaks', () => {
    const manager = new RoomManager();

    for (let i = 0; i < 20; i++) {
      const room = manager.getOrCreate(`ROOM_${i}`, i % 2 === 0 ? 'coop' : 'versus', 'normal');
      expect(room).not.toBeNull();
      const res = room!.sim.startDay();
      expect(res.valid, `Room ${i} (${room!.sim.mode}): ${res.reasons.join('; ')}`).toBe(true);
      room!.startSimLoop();
      expect(room!.hasActiveTimer()).toBe(true);

      // Step a few ticks, trigger a fire, finish day -> Night 0 Hz
      for (let t = 0; t < 5; t++) room!.sim.step(1 / 15);
      const stove = room!.sim.stations.find((s) => s.type === 'stove_pan');
      if (stove) stove.onFire = true;
      room!.sim.finishDay();
      room!.stopSimLoop();
      expect(room!.hasActiveTimer()).toBe(false);

      // Rematch cleanup
      room!.cleanupMatch();
      expect(room!.sim.customers.length).toBe(0);
      expect(room!.sim.thrownItems.length).toBe(0);
      expect(room!.sim.floorItems.length).toBe(0);
      expect(room!.sim.events.length).toBe(0);

      manager.destroyRoom(room!.id);
    }

    const stats = manager.getStats();
    expect(stats.rooms).toBe(0);
    expect(stats.activeTimers).toBe(0);
    manager.destroyAll();
  });
});
