import * as THREE from 'three';

export interface VfxMeta {
  file: string;
  width: number;
  height: number;
  cols: number;
  rows: number;
  frameCount: number;
  frameW: number;
  frameH: number;
  fps: number;
  loop: boolean;
  preload: boolean;
  blendMode: 'normal' | 'additive';
}

interface ActiveVfx {
  active: boolean;
  id: string;
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  texture: THREE.Texture;
  meta: VfxMeta;
  elapsed: number;
  maxAge: number;
  vy: number;
  baseScale: number;
}

const POOL_SIZE = 48;

/**
 * Zero-GC pooled billboard sprite-sheet VFX engine reading vfx-manifest.json.
 */
export class Vfx3DEngine {
  private group = new THREE.Group();
  private manifest: Record<string, VfxMeta> = {};
  private textures = new Map<string, THREE.Texture>();
  private pool: ActiveVfx[] = [];
  private loader = new THREE.TextureLoader();

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    // Pre-allocate sprite pool once (zero allocation during render loop)
    for (let i = 0; i < POOL_SIZE; i++) {
      const mat = new THREE.SpriteMaterial({ transparent: true, depthWrite: false });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.frustumCulled = false;
      this.group.add(sprite);
      this.pool.push({
        active: false,
        id: '',
        sprite,
        material: mat,
        texture: null as unknown as THREE.Texture,
        meta: null as unknown as VfxMeta,
        elapsed: 0,
        maxAge: 0.5,
        vy: 0,
        baseScale: 1,
      });
    }
  }

  public async init(): Promise<void> {
    try {
      const res = await fetch('/assets/vfx/vfx-manifest.json');
      if (!res.ok) return;
      this.manifest = (await res.json()) as Record<string, VfxMeta>;
      const entries = Object.entries(this.manifest).filter(([, m]) => m.preload);
      await Promise.all(entries.map(([id, m]) => this.loadTexture(id, m)));
    } catch {
      // ignore offline
    }
  }

  private loadTexture(id: string, meta: VfxMeta): Promise<THREE.Texture | null> {
    if (this.textures.has(id)) return Promise.resolve(this.textures.get(id)!);
    return new Promise((resolve) => {
      this.loader.load(
        `/assets/${meta.file}`,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.magFilter = THREE.NearestFilter;
          tex.minFilter = THREE.LinearFilter;
          tex.generateMipmaps = false;
          this.textures.set(id, tex);
          resolve(tex);
        },
        undefined,
        () => resolve(null)
      );
    });
  }

  public spawn(id: string, x: number, y: number, z: number, scale = 1.15, vy = 0.25, maxAgeOverride?: number): void {
    const meta = this.manifest[id];
    if (!meta) return;
    const baseTex = this.textures.get(id);
    if (!baseTex) {
      void this.loadTexture(id, meta);
      return;
    }

    const slot = this.pool.find((p) => !p.active);
    if (!slot) return;

    // Clone only texture transform descriptor if needed — keep image source shared
    if (!slot.texture || slot.texture.image !== baseTex.image) {
      if (slot.texture) slot.texture.dispose();
      slot.texture = baseTex.clone();
      slot.texture.needsUpdate = true;
    }

    slot.active = true;
    slot.id = id;
    slot.meta = meta;
    slot.elapsed = 0;
    slot.maxAge = maxAgeOverride ?? (meta.frameCount / meta.fps);
    slot.vy = vy;
    slot.baseScale = scale;

    slot.texture.repeat.set(1 / meta.cols, 1 / meta.rows);
    slot.texture.offset.set(0, (meta.rows - 1) / meta.rows);

    slot.material.map = slot.texture;
    slot.material.blending =
      meta.blendMode === 'additive' ? THREE.AdditiveBlending : THREE.NormalBlending;
    slot.material.opacity = 1;
    slot.material.needsUpdate = true;

    const aspect = meta.frameW / meta.frameH;
    slot.sprite.scale.set(scale * Math.max(0.75, aspect), scale, 1);
    slot.sprite.position.set(x, y, z);
    slot.sprite.visible = true;
  }

  public update(dt: number): void {
    for (let i = 0; i < POOL_SIZE; i++) {
      const slot = this.pool[i];
      if (!slot.active) continue;
      slot.elapsed += dt;
      if (!slot.meta.loop && slot.elapsed >= slot.maxAge) {
        slot.active = false;
        slot.sprite.visible = false;
        continue;
      }
      if (slot.meta.loop && slot.elapsed >= slot.maxAge) {
        slot.active = false;
        slot.sprite.visible = false;
        continue;
      }

      const rawFrame = Math.floor(slot.elapsed * slot.meta.fps);
      const frame = slot.meta.loop ? rawFrame % slot.meta.frameCount : Math.min(slot.meta.frameCount - 1, rawFrame);
      const col = frame % slot.meta.cols;
      const row = Math.floor(frame / slot.meta.cols);
      slot.texture.offset.set(col / slot.meta.cols, (slot.meta.rows - 1 - row) / slot.meta.rows);
      slot.sprite.position.y += slot.vy * dt;
    }
  }

  public clearAll(): void {
    for (const slot of this.pool) {
      slot.active = false;
      slot.sprite.visible = false;
    }
  }

  public dispose(): void {
    this.clearAll();
    for (const slot of this.pool) {
      if (slot.texture) slot.texture.dispose();
      slot.material.dispose();
    }
    for (const tex of this.textures.values()) tex.dispose();
    this.textures.clear();
    this.group.parent?.remove(this.group);
  }
}
