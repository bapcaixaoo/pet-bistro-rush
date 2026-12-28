import {
  KitchenSim,
  type ClientMsg,
  type Difficulty,
  type Direction,
  type GameMode,
  type ServerMsg,
  type SideId,
  type SimEvent,
  type SimOptions,
  type SimSnapshot,
} from '@pet-bistro/shared';
import { useGameStore } from '../store/gameStore';

export class GameClient {
  private ws: WebSocket | null = null;
  private localSim: KitchenSim | null = null;
  private localInterval: ReturnType<typeof setInterval> | null = null;
  private localPaused = false;
  private onEvents: (events: SimEvent[]) => void;

  constructor(onEvents: (events: SimEvent[]) => void) {
    this.onEvents = onEvents;
  }

  public isLocal(): boolean {
    return this.localSim !== null;
  }

  public setLocalPaused(paused: boolean): void {
    this.localPaused = paused;
  }

  public startLocal(mode: GameMode, difficulty: Difficulty, options?: SimOptions): void {
    this.disconnect();
    this.localPaused = false;
    const sim = new KitchenSim(mode, difficulty, Math.random, options);
    this.localSim = sim;
    useGameStore.getState().setConnection('local', '');
    useGameStore.getState().setRoomInfo('LOCAL', null, 0, 0);
    useGameStore.getState().setSnapshot(sim.getSnapshot());
    this.syncLocalTimer();
  }

  private syncLocalTimer(): void {
    if (!this.localSim) return;
    if (this.localSim.phase === 'day' && !this.localInterval) {
      const dt = 1 / 15;
      this.localInterval = setInterval(() => {
        if (!this.localSim || this.localSim.phase !== 'day') {
          this.stopLocalTimer();
          return;
        }
        if (this.localPaused) return;
        const evs = this.localSim.step(dt);
        if (evs.length > 0) this.onEvents(evs);
        useGameStore.getState().setSnapshot(this.localSim.getSnapshot());
        if (this.localSim.phase !== 'day') {
          this.stopLocalTimer();
        }
      }, 1000 / 15);
    } else if (this.localSim.phase !== 'day') {
      this.stopLocalTimer();
    }
  }

  private stopLocalTimer(): void {
    if (this.localInterval) {
      clearInterval(this.localInterval);
      this.localInterval = null;
    }
  }

  public async connectOnline(
    roomId: string,
    mode: GameMode,
    difficulty: Difficulty,
    options?: SimOptions
  ): Promise<void> {
    this.disconnect();
    const store = useGameStore.getState();
    store.setConnection('waking', 'Đang đánh thức máy chủ...');

    // Cold-start friendly /healthz poll before WS connect
    try {
      const res = await fetch('/healthz', { cache: 'no-store' });
      if (!res.ok) throw new Error('healthz not ok');
    } catch {
      store.setConnection('waking', 'Đang kết nối lại máy chủ Render...');
    }

    store.setConnection('connecting', 'Đang vào phòng bếp...');
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;

    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      const msg: ClientMsg = {
        type: 'join_room',
        roomId: roomId.toUpperCase() || 'BISTRO1',
        sessionToken: useGameStore.getState().sessionToken ?? undefined,
        mode,
        difficulty,
        noFailMode: options?.noFailMode,
        lightSabotage: options?.lightSabotage,
        tutorialCoop: options?.tutorialCoop,
      };
      ws.send(JSON.stringify(msg));
    };

    ws.onmessage = (ev) => {
      let msg: ServerMsg;
      try {
        msg = JSON.parse(String(ev.data)) as ServerMsg;
      } catch {
        return;
      }
      if (msg.type === 'joined') {
        useGameStore.getState().setRoomInfo(msg.roomId, msg.sessionToken, msg.chefIndex, msg.side);
        useGameStore.getState().setConnection('connected', '');
        useGameStore.getState().setSnapshot(msg.snapshot);
      } else if (msg.type === 'snapshot') {
        if (msg.snapshot.events.length > 0) this.onEvents(msg.snapshot.events);
        useGameStore.getState().setSnapshot(msg.snapshot);
      } else if (msg.type === 'error') {
        useGameStore.getState().setConnection('error', msg.message);
      }
    };

    ws.onerror = () => {
      useGameStore.getState().setConnection('error', 'Không thể kết nối máy chủ.');
    };

    ws.onclose = () => {
      if (this.ws === ws) {
        this.ws = null;
        if (useGameStore.getState().connectionStatus === 'connected') {
          useGameStore.getState().setConnection('error', 'Mất kết nối phòng chơi.');
        }
      }
    };
  }

  public sendInput(inp: {
    mx: number;
    my: number;
    interactPressed: boolean;
    interactHeld: boolean;
    throwPressed: boolean;
    dashPressed: boolean;
  }): void {
    if (this.localSim) {
      const chefIdx =
        this.localSim.mode === 'solo' || this.localSim.mode === 'tutorial'
          ? this.localSim.activeSoloChefIndex
          : useGameStore.getState().chefIndex;
      this.localSim.setChefInput(chefIdx, inp);
      return;
    }
    this.sendWs({ type: 'input', ...inp });
  }

  public finishEarly(): void {
    if (this.localSim) {
      this.localSim.finishDayEarly();
      if (this.localSim.events.length > 0) this.onEvents(this.localSim.events);
      useGameStore.getState().setSnapshot(this.localSim.getSnapshot());
      this.syncLocalTimer();
      return;
    }
    this.sendWs({ type: 'finish_early' });
  }

  public setOptions(opts: Pick<SimOptions, 'noFailMode' | 'lightSabotage'>): void {
    if (this.localSim) {
      this.localSim.setOptions(opts);
      useGameStore.getState().setSnapshot(this.localSim.getSnapshot());
      return;
    }
    this.sendWs({ type: 'set_options', ...opts });
  }

  public tutorialSkipStep(): void {
    if (this.localSim) {
      this.localSim.tutorialSkipStep();
      if (this.localSim.events.length > 0) this.onEvents(this.localSim.events);
      useGameStore.getState().setSnapshot(this.localSim.getSnapshot());
      this.syncLocalTimer();
      return;
    }
    this.sendWs({ type: 'tutorial_skip_step' });
  }

  public tutorialResetStep(): void {
    if (this.localSim) {
      this.localSim.tutorialResetCurrentStep();
      if (this.localSim.events.length > 0) this.onEvents(this.localSim.events);
      useGameStore.getState().setSnapshot(this.localSim.getSnapshot());
      this.syncLocalTimer();
      return;
    }
    this.sendWs({ type: 'tutorial_reset_step' });
  }

  public tutorialSkipAll(nextMode: GameMode, nextDifficulty: Difficulty): void {
    if (this.localSim) {
      this.localSim.tutorialSkipAll(nextMode, nextDifficulty);
      const res = this.localSim.startDay();
      if (this.localSim.events.length > 0) this.onEvents(this.localSim.events);
      useGameStore.getState().setSnapshot(this.localSim.getSnapshot());
      if (res.valid) this.syncLocalTimer();
      return;
    }
    this.sendWs({ type: 'tutorial_skip_all', nextMode, nextDifficulty });
  }

  public startDay(): void {
    if (this.localSim) {
      const res = this.localSim.startDay();
      if (this.localSim.events.length > 0) this.onEvents(this.localSim.events);
      useGameStore.getState().setSnapshot(this.localSim.getSnapshot());
      if (res.valid) this.syncLocalTimer();
      return;
    }
    this.sendWs({ type: 'start_day' });
  }

  public swapSolo(): void {
    if (this.localSim) {
      this.localSim.swapSoloChef();
      if (this.localSim.events.length > 0) this.onEvents(this.localSim.events);
      useGameStore.getState().setSnapshot(this.localSim.getSnapshot());
      return;
    }
    this.sendWs({ type: 'swap_solo' });
  }

  public proceedSummary(): void {
    if (this.localSim) {
      this.localSim.proceedFromSummary();
      useGameStore.getState().setSnapshot(this.localSim.getSnapshot());
      this.syncLocalTimer();
      return;
    }
    this.sendWs({ type: 'proceed_summary' });
  }

  public pickCard(cardId: string): void {
    if (this.localSim) {
      this.localSim.pickModifierCard(cardId);
      if (this.localSim.events.length > 0) this.onEvents(this.localSim.events);
      useGameStore.getState().setSnapshot(this.localSim.getSnapshot());
      this.syncLocalTimer();
      return;
    }
    this.sendWs({ type: 'pick_card', cardId });
  }

  public continueEndless(): void {
    if (this.localSim) {
      this.localSim.continueEndless();
      useGameStore.getState().setSnapshot(this.localSim.getSnapshot());
      return;
    }
    this.sendWs({ type: 'continue_endless' });
  }

  public nightReroll(side: SideId): void {
    if (this.localSim) {
      this.localSim.rerollShop(side);
      useGameStore.getState().setSnapshot(this.localSim.getSnapshot());
      return;
    }
    this.sendWs({ type: 'night_reroll', side });
  }

  public nightBuy(side: SideId, offerId: string, x: number, y: number, dir: Direction): void {
    if (this.localSim) {
      this.localSim.buyAndPlaceBlueprint(side, offerId, x, y, dir);
      if (this.localSim.events.length > 0) this.onEvents(this.localSim.events);
      useGameStore.getState().setSnapshot(this.localSim.getSnapshot());
      this.syncLocalTimer();
      return;
    }
    this.sendWs({ type: 'night_buy', side, offerId, x, y, dir });
  }

  public nightRotate(side: SideId, x: number, y: number): void {
    if (this.localSim) {
      this.localSim.rotateStationAt(side, x, y);
      if (this.localSim.events.length > 0) this.onEvents(this.localSim.events);
      useGameStore.getState().setSnapshot(this.localSim.getSnapshot());
      this.syncLocalTimer();
      return;
    }
    this.sendWs({ type: 'night_rotate', side, x, y });
  }

  public nightSell(side: SideId, x: number, y: number): void {
    if (this.localSim) {
      this.localSim.sellStation(side, x, y);
      useGameStore.getState().setSnapshot(this.localSim.getSnapshot());
      return;
    }
    this.sendWs({ type: 'night_sell', side, x, y });
  }

  public nightMove(side: SideId, fromX: number, fromY: number, toX: number, toY: number): void {
    if (this.localSim) {
      this.localSim.moveStation(side, fromX, fromY, toX, toY);
      useGameStore.getState().setSnapshot(this.localSim.getSnapshot());
      return;
    }
    this.sendWs({ type: 'night_move', side, fromX, fromY, toX, toY });
  }

  public nightReady(side: SideId): void {
    if (this.localSim) {
      this.startDay();
      return;
    }
    this.sendWs({ type: 'night_ready', side });
  }

  public rematch(): void {
    if (this.localSim) {
      this.localSim.initMatch(this.localSim.mode, this.localSim.difficulty);
      this.localSim.startDay();
      useGameStore.getState().setSnapshot(this.localSim.getSnapshot());
      this.syncLocalTimer();
      return;
    }
    this.sendWs({ type: 'rematch' });
  }

  public getSnapshot(): SimSnapshot | null {
    return useGameStore.getState().snapshot;
  }

  private sendWs(msg: ClientMsg): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public disconnect(): void {
    this.stopLocalTimer();
    this.localPaused = false;
    this.localSim = null;
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}
