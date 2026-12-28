import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export interface ModelBounds {
  minY: number;
  sizeX: number;
  sizeY: number;
  sizeZ: number;
}

interface CacheEntry {
  gltf: GLTF;
  hasSkinnedMesh: boolean;
  bounds: ModelBounds;
  lastUsed: number;
}

const MAX_CACHE_ENTRIES = 130;

function normalizeRelPath(relPath: string): string {
  return relPath.replace(/^\/+/, '').replace(/^assets\//, '');
}

function normalizeObjectAndMaterials(root: THREE.Object3D): boolean {
  let hasSkinnedMesh = false;
  root.traverse((obj) => {
    obj.visible = true;
    obj.matrixAutoUpdate = true;

    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      hasSkinnedMesh = true;
    }
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.frustumCulled = false;
      mesh.visible = true;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = true;

      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        if (!mat) continue;
        mat.transparent = false;
        mat.opacity = 1;
        mat.depthWrite = true;
        mat.colorWrite = true;
        mat.side = THREE.DoubleSide;

        if ((mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
          const std = mat as THREE.MeshStandardMaterial;
          // Warm sunlit look: prevent dark metal or blown-out white pets
          std.metalness = Math.min(std.metalness ?? 0, 0.25);
          std.roughness = Math.max(std.roughness ?? 0.65, 0.55);
          std.envMapIntensity = 0.85;
          if (std.map) {
            std.map.colorSpace = THREE.SRGBColorSpace;
            std.map.needsUpdate = true;
          }
        }
        mat.needsUpdate = true;
      }
    }
  });
  return hasSkinnedMesh;
}

function computeModelBounds(root: THREE.Object3D): ModelBounds {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);

  const isValid = (b: THREE.Box3) =>
    !b.isEmpty() &&
    Number.isFinite(b.min.x) &&
    Number.isFinite(b.min.y) &&
    Number.isFinite(b.min.z) &&
    Number.isFinite(b.max.x) &&
    Number.isFinite(b.max.y) &&
    Number.isFinite(b.max.z);

  if (!isValid(box)) {
    box.makeEmpty();
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (!mesh.geometry.boundingBox) {
          mesh.geometry.computeBoundingBox();
        }
        if (mesh.geometry.boundingBox) {
          const mBox = mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
          box.union(mBox);
        }
      }
    });
  }

  if (!isValid(box)) {
    return { minY: 0, sizeX: 1, sizeY: 1, sizeZ: 1 };
  }

  const size = new THREE.Vector3();
  box.getSize(size);
  return {
    minY: box.min.y,
    sizeX: Math.max(0.01, size.x),
    sizeY: Math.max(0.01, size.y),
    sizeZ: Math.max(0.01, size.z),
  };
}

export class AssetLoader {
  private loader: GLTFLoader;
  private decoderReady: Promise<void>;
  private cache = new Map<string, CacheEntry>();
  private loading = new Map<string, Promise<GLTF | null>>();
  private tick = 0;

  constructor() {
    this.loader = new GLTFLoader();
    this.decoderReady = MeshoptDecoder.ready;
    this.loader.setMeshoptDecoder(MeshoptDecoder);
  }

  public hasCached(relPath: string): boolean {
    return this.cache.has(normalizeRelPath(relPath));
  }

  public async load(relPath: string): Promise<GLTF | null> {
    this.tick++;
    const clean = normalizeRelPath(relPath);
    const hit = this.cache.get(clean);
    if (hit) {
      hit.lastUsed = this.tick;
      return hit.gltf;
    }
    const inflight = this.loading.get(clean);
    if (inflight) return inflight;

    const url = `/assets/${clean}`;
    const promise = (async () => {
      try {
        await this.decoderReady;
      } catch (err) {
        console.error('[AssetLoader] MeshoptDecoder.ready failed:', err);
      }

      return new Promise<GLTF | null>((resolve) => {
        this.loader.load(
          url,
          (gltf) => {
            const hasSkinnedMesh = normalizeObjectAndMaterials(gltf.scene);
            const bounds = computeModelBounds(gltf.scene);

            this.evictIfNeeded();
            this.cache.set(clean, { gltf, hasSkinnedMesh, bounds, lastUsed: this.tick });
            this.loading.delete(clean);
            resolve(gltf);
          },
          undefined,
          (err) => {
            console.error('[AssetLoader] Failed to load GLB:', url, err);
            this.loading.delete(clean);
            resolve(null);
          }
        );
      });
    })();

    this.loading.set(clean, promise);
    return promise;
  }

  public getCachedClone(
    relPath: string
  ): { root: THREE.Object3D; animations: THREE.AnimationClip[]; bounds: ModelBounds } | null {
    const clean = normalizeRelPath(relPath);
    const entry = this.cache.get(clean);
    if (!entry) return null;
    entry.lastUsed = ++this.tick;
    const root = entry.hasSkinnedMesh
      ? SkeletonUtils.clone(entry.gltf.scene)
      : entry.gltf.scene.clone(true);
    normalizeObjectAndMaterials(root);
    return { root, animations: entry.gltf.animations, bounds: entry.bounds };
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
