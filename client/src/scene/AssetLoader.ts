import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

interface CacheEntry {
  gltf: GLTF;
  hasSkinnedMesh: boolean;
  lastUsed: number;
}

const MAX_CACHE_ENTRIES = 130;

export class AssetLoader {
  private loader: GLTFLoader;
  private cache = new Map<string, CacheEntry>();
  private loading = new Map<string, Promise<GLTF | null>>();
  private tick = 0;

  constructor() {
    this.loader = new GLTFLoader();
    this.loader.setMeshoptDecoder(MeshoptDecoder);
  }

  public async load(relPath: string): Promise<GLTF | null> {
    this.tick++;
    const hit = this.cache.get(relPath);
    if (hit) {
      hit.lastUsed = this.tick;
      return hit.gltf;
    }
    const inflight = this.loading.get(relPath);
    if (inflight) return inflight;

    const url = `/assets/${relPath}`;
    const promise = new Promise<GLTF | null>((resolve) => {
      this.loader.load(
        url,
        (gltf) => {
          let hasSkinnedMesh = false;
          gltf.scene.traverse((obj) => {
            if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
              hasSkinnedMesh = true;
            }
            if ((obj as THREE.Mesh).isMesh) {
              const mesh = obj as THREE.Mesh;
              mesh.frustumCulled = false;
              const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              for (const mat of mats) {
                if ((mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
                  const std = mat as THREE.MeshStandardMaterial;
                  // Clamp for warm sunlit look: prevent dark metal or blown-out white pets
                  std.metalness = Math.min(std.metalness, 0.25);
                  std.roughness = Math.max(std.roughness, 0.55);
                  std.envMapIntensity = 0.8;
                  if (std.map) {
                    std.map.colorSpace = THREE.SRGBColorSpace;
                  }
                }
              }
            }
          });

          this.evictIfNeeded();
          this.cache.set(relPath, { gltf, hasSkinnedMesh, lastUsed: this.tick });
          this.loading.delete(relPath);
          resolve(gltf);
        },
        undefined,
        () => {
          this.loading.delete(relPath);
          resolve(null);
        }
      );
    });

    this.loading.set(relPath, promise);
    return promise;
  }

  public getCachedClone(relPath: string): { root: THREE.Object3D; animations: THREE.AnimationClip[] } | null {
    const entry = this.cache.get(relPath);
    if (!entry) return null;
    entry.lastUsed = ++this.tick;
    const root = entry.hasSkinnedMesh
      ? SkeletonUtils.clone(entry.gltf.scene)
      : entry.gltf.scene.clone(true);
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.frustumCulled = false;
      }
    });
    return { root, animations: entry.gltf.animations };
  }

  public async preloadCore(paths: string[]): Promise<void> {
    await Promise.all(paths.map((p) => this.load(p)));
  }

  private evictIfNeeded(): void {
    if (this.cache.size < MAX_CACHE_ENTRIES) return;
    let oldestKey: string | null = null;
    let oldestTick = Infinity;
    for (const [k, v] of this.cache.entries()) {
      if (v.lastUsed < oldestTick) {
        oldestTick = v.lastUsed;
        oldestKey = k;
      }
    }
    if (oldestKey) {
      this.cache.delete(oldestKey);
    }
  }

  public disposeAll(): void {
    this.cache.clear();
    this.loading.clear();
  }
}
