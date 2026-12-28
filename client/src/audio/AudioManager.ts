import type { SimEvent } from '@pet-bistro/shared';

interface AudioManifest {
  audio: {
    sfx: Record<string, string>;
    vo: Record<string, string>;
    bgm: Record<string, string>;
  };
}

export class AudioManager {
  private ctx: AudioContext | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private loading = new Map<string, Promise<AudioBuffer | null>>();
  private activeNodes = new Set<AudioBufferSourceNode>();
  private lastPlayed = new Map<string, number>();
  private bgmNode: AudioBufferSourceNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmKey: string | null = null;
  private manifest: AudioManifest['audio'] = { sfx: {}, vo: {}, bgm: {} };
  private muted = false;

  public async init(): Promise<void> {
    try {
      const res = await fetch('/assets/assets-manifest.json');
      if (res.ok) {
        const data = (await res.json()) as AudioManifest;
        this.manifest = data.audio;
      }
    } catch {
      // ignore fetch error in offline fallback
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.bgmGain && this.ctx) {
      this.bgmGain.gain.setValueAtTime(muted ? 0 : 0.22, this.ctx.currentTime);
    }
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private async loadBuffer(group: 'sfx' | 'vo' | 'bgm', key: string): Promise<AudioBuffer | null> {
    const fullKey = `${group}:${key}`;
    if (this.buffers.has(fullKey)) return this.buffers.get(fullKey)!;
    if (this.loading.has(fullKey)) return this.loading.get(fullKey)!;
    const rel = this.manifest[group][key];
    if (!rel || !this.ctx) return null;

    const promise = (async () => {
      try {
        const res = await fetch(`/assets/${rel}`);
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        if (!this.ctx) return null;
        const buf = await this.ctx.decodeAudioData(arr);
        this.buffers.set(fullKey, buf);
        return buf;
      } catch {
        return null;
      } finally {
        this.loading.delete(fullKey);
      }
    })();

    this.loading.set(fullKey, promise);
    return promise;
  }

  public play(group: 'sfx' | 'vo', key: string, volume = 0.55, pitchJitter = 0.06): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = performance.now();
    const fullKey = `${group}:${key}`;
    const last = this.lastPlayed.get(fullKey) ?? 0;
    if (now - last < 50) return; // 50ms throttle
    this.lastPlayed.set(fullKey, now);

    const cached = this.buffers.get(fullKey);
    if (!cached) {
      void this.loadBuffer(group, key);
      return;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = cached;
    src.playbackRate.value = 1 + (Math.random() * 2 - 1) * pitchJitter;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    src.connect(gain);
    gain.connect(this.ctx.destination);
    this.activeNodes.add(src);
    src.onended = () => {
      this.activeNodes.delete(src);
      src.disconnect();
      gain.disconnect();
    };
    src.start();
  }

  public async playBgm(key: 'bgm_bistro_day' | 'bgm_rush_hour'): Promise<void> {
    if (this.bgmKey === key && this.bgmNode) return;
    this.stopBgm();
    this.bgmKey = key;
    if (!this.ctx) return;
    const buf = await this.loadBuffer('bgm', key);
    if (!buf || !this.ctx || this.bgmKey !== key) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const gain = this.ctx.createGain();
    gain.gain.value = this.muted ? 0 : 0.2;
    src.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
    this.bgmNode = src;
    this.bgmGain = gain;
  }

  public stopBgm(): void {
    if (this.bgmNode) {
      try {
        this.bgmNode.stop();
        this.bgmNode.disconnect();
      } catch {
        // ignore
      }
      this.bgmNode = null;
    }
    if (this.bgmGain) {
      try {
        this.bgmGain.disconnect();
      } catch {
        // ignore
      }
      this.bgmGain = null;
    }
    this.bgmKey = null;
  }

  public handleSimEvents(events: SimEvent[]): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'chop': this.play('sfx', 'chop', 0.4, 0.12); break;
        case 'pickup': this.play('sfx', 'impactsoft_medium_000', 0.35, 0.08); break;
        case 'place': this.play('sfx', 'impactplate_light_000', 0.35, 0.08); break;
        case 'serve':
          this.play('sfx', 'impactbell_heavy_000', 0.5, 0.04);
          this.play('sfx', 'handlecoins', 0.45, 0.08);
          break;
        case 'combo':
          this.play('vo', 'combo', 0.65, 0);
          break;
        case 'fire_start':
        case 'fire_spread':
          this.play('sfx', 'zd_boss_warning', 0.5, 0.02);
          break;
        case 'fire_extinguish':
        case 'wash_done':
          this.play('sfx', 'zd_atk_chef_splash', 0.5, 0.06);
          break;
        case 'customer_leave':
          this.play('sfx', 'impactglass_heavy_000', 0.55, 0.03);
          break;
        case 'dash':
          this.play('sfx', 'move', 0.4, 0.1);
          break;
        case 'throw':
          this.play('sfx', 'cloth1', 0.45, 0.08);
          break;
        case 'sabotage':
          this.play('sfx', 'glitch_001', 0.55, 0.04);
          break;
        case 'place_station':
          this.play('sfx', 'zd_build_place', 0.5, 0.04);
          break;
        case 'bfs_error':
          this.play('sfx', 'error_004', 0.55, 0);
          break;
        case 'day_start':
          this.play('sfx', 'zd_wave_horn', 0.5, 0);
          this.play('vo', 'go', 0.55, 0);
          break;
        case 'day_end':
          this.play('vo', 'time_over', 0.6, 0);
          break;
        case 'tutorial_step_done':
        case 'early_finish_ready':
          this.play('sfx', 'confirmation_002', 0.55, 0);
          break;
        case 'tutorial_complete':
          this.play('sfx', 'zd_victory_fanfare', 0.65, 0);
          this.play('vo', 'congratulations', 0.6, 0);
          break;
        case 'victory':
          this.play('sfx', 'zd_victory_fanfare', 0.65, 0);
          this.play('vo', 'congratulations', 0.65, 0);
          break;
        case 'gameover':
          this.play('vo', 'game_over', 0.65, 0);
          break;
        default:
          break;
      }
    }
  }

  public disposeMatch(): void {
    this.stopBgm();
    for (const node of this.activeNodes) {
      try {
        node.stop();
        node.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeNodes.clear();
  }
}
