import crypto from 'node:crypto';
import type { WebSocket } from 'ws';
import {
  KitchenSim,
  type ClientMsg,
  type Difficulty,
  type GameMode,
  type ServerMsg,
  type SideId,
  type SimOptions,
} from '@pet-bistro/shared';

export interface PlayerSession {
  sessionToken: string;
  chefIndex: number;
  side: SideId;
  name: string;
  ws: WebSocket | null;
  lastSeen: number;
}

const TICK_HZ = 15;
const TICK_MS = 1000 / TICK_HZ; // 66.67ms
const TICK_DT = 1 / TICK_HZ;

export class KitchenRoom {
  public readonly id: string;
  public sim: KitchenSim;
  public sessions = new Map<string, PlayerSession>();
  public createdAt = Date.now();
  public lastActivityAt = Date.now();
  public finishedAt: number | null = null;
  private simInterval: ReturnType<typeof setInterval> | null = null;
  private destroyed = false;

  constructor(
    id: string,
    mode: GameMode = 'coop',
    difficulty: Difficulty = 'easy',
    options?: SimOptions
  ) {
    this.id = id;
    this.sim = new KitchenSim(mode, difficulty, Math.random, options);
  }

  public hasActiveTimer(): boolean {
    return this.simInterval !== null;
  }

  public getConnectedCount(): number {
    let count = 0;
    for (const s of this.sessions.values()) {
      if (s.ws && s.ws.readyState === 1) count++;
    }
    return count;
  }

  public addOrReconnectPlayer(
    ws: WebSocket,
    sessionToken?: string,
    name = 'Chef'
  ): PlayerSession | null {
    if (this.destroyed) return null;
    this.lastActivityAt = Date.now();

    if (sessionToken && this.sessions.has(sessionToken)) {
      const existing = this.sessions.get(sessionToken)!;
      existing.ws = ws;
      existing.lastSeen = Date.now();
      const chef = this.sim.chefs[existing.chefIndex];
      if (chef) chef.connected = true;
      return existing;
    }

    // Assign free slot (0 or 1)
    const taken = new Set<number>();
    for (const s of this.sessions.values()) taken.add(s.chefIndex);
    let chefIndex = -1;
    if (!taken.has(0)) chefIndex = 0;
    else if (!taken.has(1)) chefIndex = 1;
    else return null; // Room full

    const token = crypto.randomBytes(12).toString('hex');
    const side: SideId = this.sim.mode === 'versus' && chefIndex === 1 ? 1 : 0;
    const session: PlayerSession = {
      sessionToken: token,
      chefIndex,
      side,
      name: name.slice(0, 20),
      ws,
      lastSeen: Date.now(),
    };
    this.sessions.set(token, session);
    const chef = this.sim.chefs[chefIndex];
    if (chef) chef.connected = true;
    if (this.sim.mode === 'tutorial' && this.sessions.size >= 2) {
      this.sim.setTutorialCoop(true);
    }
    return session;
  }

  public detachSocket(ws: WebSocket): void {
    for (const s of this.sessions.values()) {
      if (s.ws === ws) {
        s.ws = null;
        s.lastSeen = Date.now();
        const chef = this.sim.chefs[s.chefIndex];
        if (chef) chef.connected = false;
      }
    }
    this.lastActivityAt = Date.now();
  }

  public handleMessage(session: PlayerSession, msg: ClientMsg): void {
    if (this.destroyed) return;
    this.lastActivityAt = Date.now();
    session.lastSeen = Date.now();

    switch (msg.type) {
      case 'ping':
        this.sendTo(session, { type: 'pong', ts: Date.now() });
        break;
      case 'set_mode':
        if (this.sim.phase === 'lobby') {
          this.sim.initMatch(msg.mode, msg.difficulty, {
            noFailMode: msg.noFailMode,
            lightSabotage: msg.lightSabotage,
            tutorialCoop: msg.tutorialCoop,
          });
          // Re-sync side assignments after mode change
          for (const s of this.sessions.values()) {
            s.side = this.sim.mode === 'versus' && s.chefIndex === 1 ? 1 : 0;
          }
          this.broadcastSnapshot();
        }
        break;
      case 'set_options':
        this.sim.setOptions({ noFailMode: msg.noFailMode, lightSabotage: msg.lightSabotage });
        this.broadcastSnapshot();
        break;
      case 'finish_early':
        this.sim.finishDayEarly();
        if (this.sim.phase !== 'day') this.stopSimLoop();
        this.broadcastSnapshot();
        break;
      case 'tutorial_skip_step':
        this.sim.tutorialSkipStep();
        if (this.sim.phase === 'day') this.startSimLoop();
        else this.stopSimLoop();
        this.broadcastSnapshot();
        break;
      case 'tutorial_reset_step':
        this.sim.tutorialResetCurrentStep();
        if (this.sim.phase === 'day') this.startSimLoop();
        else this.stopSimLoop();
        this.broadcastSnapshot();
        break;
      case 'tutorial_skip_all':
        this.cleanupMatch();
        this.sim.tutorialSkipAll(msg.nextMode, msg.nextDifficulty);
        if (this.sim.startDay().valid) this.startSimLoop();
        this.broadcastSnapshot();
        break;
      case 'set_skin':
        this.sim.setChefSkin(session.chefIndex, msg.skin);
        this.broadcastSnapshot();
        break;
      case 'start_day': {
        const res = this.sim.startDay();
        if (res.valid) {
          this.startSimLoop();
        }
        this.broadcastSnapshot();
        break;
      }
      case 'input':
        this.sim.setChefInput(session.chefIndex, {
          mx: Math.max(-1, Math.min(1, Number(msg.mx) || 0)),
          my: Math.max(-1, Math.min(1, Number(msg.my) || 0)),
          interactPressed: Boolean(msg.interactPressed),
          interactHeld: Boolean(msg.interactHeld),
          throwPressed: Boolean(msg.throwPressed),
          dashPressed: Boolean(msg.dashPressed),
        });
        break;
      case 'swap_solo':
        this.sim.swapSoloChef();
        this.broadcastSnapshot();
        break;
      case 'proceed_summary':
        this.sim.proceedFromSummary();
        this.stopSimLoop();
        this.broadcastSnapshot();
        break;
      case 'pick_card':
        this.sim.pickModifierCard(msg.cardId);
        this.stopSimLoop();
        this.broadcastSnapshot();
        break;
      case 'continue_endless':
        this.sim.continueEndless();
        this.stopSimLoop();
        this.broadcastSnapshot();
        break;
      case 'night_reroll':
        this.sim.rerollShop(msg.side);
        this.broadcastSnapshot();
        break;
      case 'night_buy':
        this.sim.buyAndPlaceBlueprint(msg.side, msg.offerId, msg.x, msg.y, msg.dir);
        if (this.sim.mode === 'tutorial' && this.sim.phase === 'day') this.startSimLoop();
        this.broadcastSnapshot();
        break;
      case 'night_move':
        this.sim.moveStation(msg.side, msg.fromX, msg.fromY, msg.toX, msg.toY);
        this.broadcastSnapshot();
        break;
      case 'night_rotate':
        this.sim.rotateStationAt(msg.side, msg.x, msg.y);
        if (this.sim.mode === 'tutorial' && this.sim.phase === 'day') this.startSimLoop();
        this.broadcastSnapshot();
        break;
      case 'night_sell':
        this.sim.sellStation(msg.side, msg.x, msg.y);
        this.broadcastSnapshot();
        break;
      case 'night_ready': {
        const s = this.sim.sides[msg.side];
        if (s) s.readyForDay = true;
        if (this.sim.sides.every((sd) => sd.readyForDay) || this.sim.sides.length === 1) {
          const res = this.sim.startDay();
          if (res.valid) this.startSimLoop();
        }
        this.broadcastSnapshot();
        break;
      }
      case 'rematch':
        this.cleanupMatch();
        this.sim.initMatch(this.sim.mode, this.sim.difficulty);
        this.finishedAt = null;
        this.broadcastSnapshot();
        break;
      default:
        break;
    }
  }

  public startSimLoop(): void {
    if (this.simInterval || this.destroyed) return;
    if (this.sim.phase !== 'day') return;
    this.simInterval = setInterval(() => {
      if (this.destroyed || this.sim.phase !== 'day') {
        this.stopSimLoop();
        return;
      }
      this.sim.step(TICK_DT);
      this.broadcastSnapshot();
      // Stop ticking immediately (0 Hz) as soon as Day transitions to Summary / Victory / GameOver
      if (this.sim.phase !== 'day') {
        this.stopSimLoop();
        if (this.sim.phase === 'gameover' || this.sim.phase === 'victory') {
          this.finishedAt = Date.now();
        }
      }
    }, TICK_MS);
  }

  public stopSimLoop(): void {
    if (this.simInterval) {
      clearInterval(this.simInterval);
      this.simInterval = null;
    }
  }

  public sendTo(session: PlayerSession, msg: ServerMsg): void {
    if (!session.ws || session.ws.readyState !== 1) return;
    try {
      session.ws.send(JSON.stringify(msg));
    } catch {
      // Ignore closed socket errors
    }
  }

  public broadcastSnapshot(): void {
    if (this.destroyed) return;
    const payload = JSON.stringify({
      type: 'snapshot',
      snapshot: this.sim.getSnapshot(),
    } satisfies ServerMsg);
    for (const s of this.sessions.values()) {
      if (s.ws && s.ws.readyState === 1) {
        try {
          s.ws.send(payload);
        } catch {
          // Ignore send errors
        }
      }
    }
  }

  /** Clears match state, timers, and transient arrays without destroying active sockets. */
  public cleanupMatch(): void {
    this.stopSimLoop();
    this.sim.customers = [];
    this.sim.thrownItems = [];
    this.sim.floorItems = [];
    this.sim.events = [];
  }

  /** Permanently tears down the room and releases all references. */
  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.cleanupMatch();
    for (const s of this.sessions.values()) {
      if (s.ws) {
        try {
          s.ws.removeAllListeners();
          s.ws.close();
        } catch {
          // ignore
        }
        s.ws = null;
      }
    }
    this.sessions.clear();
  }
}
