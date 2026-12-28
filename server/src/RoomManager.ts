import type { Difficulty, GameMode, SimOptions } from '@pet-bistro/shared';
import { KitchenRoom } from './KitchenRoom.js';

export const MAX_ROOMS = 50;
const EMPTY_ROOM_TTL_MS = 60_000; // 60s
const FINISHED_ROOM_TTL_MS = 5 * 60_000; // 5 min
const IDLE_ROOM_TTL_MS = 20 * 60_000; // 20 min
const GC_INTERVAL_MS = 30_000;

export class RoomManager {
  public rooms = new Map<string, KitchenRoom>();
  private gcInterval: ReturnType<typeof setInterval> | null = null;

  public getOrCreate(
    roomId: string,
    mode: GameMode = 'coop',
    difficulty: Difficulty = 'easy',
    options?: SimOptions
  ): KitchenRoom | null {
    const cleanId = roomId.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16) || 'BISTRO1';
    const existing = this.rooms.get(cleanId);
    if (existing) return existing;
    if (this.rooms.size >= MAX_ROOMS) return null;

    const room = new KitchenRoom(cleanId, mode, difficulty, options);
    this.rooms.set(cleanId, room);
    this.ensureGcRunning();
    return room;
  }

  public get(roomId: string): KitchenRoom | undefined {
    return this.rooms.get(roomId.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16));
  }

  public destroyRoom(roomId: string): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    room.destroy();
    this.rooms.delete(roomId);
    if (this.rooms.size === 0) {
      this.stopGc();
    }
  }

  public runGc(now = Date.now()): number {
    let removed = 0;
    for (const [id, room] of this.rooms.entries()) {
      const connected = room.getConnectedCount();
      const emptyExpired = connected === 0 && now - room.lastActivityAt > EMPTY_ROOM_TTL_MS;
      const finishedExpired = room.finishedAt !== null && now - room.finishedAt > FINISHED_ROOM_TTL_MS;
      const idleExpired = now - room.lastActivityAt > IDLE_ROOM_TTL_MS;
      if (emptyExpired || finishedExpired || idleExpired) {
        room.destroy();
        this.rooms.delete(id);
        removed++;
      }
    }
    if (this.rooms.size === 0) {
      this.stopGc();
    }
    return removed;
  }

  private ensureGcRunning(): void {
    if (this.gcInterval) return;
    this.gcInterval = setInterval(() => {
      this.runGc();
    }, GC_INTERVAL_MS);
    if (typeof this.gcInterval.unref === 'function') {
      this.gcInterval.unref();
    }
  }

  private stopGc(): void {
    if (this.gcInterval) {
      clearInterval(this.gcInterval);
      this.gcInterval = null;
    }
  }

  public destroyAll(): void {
    for (const room of this.rooms.values()) {
      room.destroy();
    }
    this.rooms.clear();
    this.stopGc();
  }

  public getStats(): { rooms: number; activeTimers: number; memMB: number } {
    let activeTimers = this.gcInterval ? 1 : 0;
    for (const room of this.rooms.values()) {
      if (room.hasActiveTimer()) activeTimers++;
    }
    const memMB = Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10;
    return {
      rooms: this.rooms.size,
      activeTimers,
      memMB,
    };
  }
}
