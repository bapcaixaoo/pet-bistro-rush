import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import {
  ASSET_SCALE_RULES,
  buildFallbackChefMesh,
  buildFallbackPetMesh,
  computeScaleForBounds,
  hasExplicitAssetScaleRule,
  normalizeAssetTransform,
  resolveAssetScaleRule,
  TILE_SIZE,
  type RawBounds,
} from '../client/src/engine/assetScale.js';
import {
  formatPatienceTime,
  getPatienceBarColor,
} from '../client/src/components/OrderBubbleOverlay.js';

const ROOT = process.cwd();
const ASSETS = path.join(ROOT, 'client/public/assets');

function mulMat4(a: Float64Array, b: Float64Array): Float64Array {
  const out = new Float64Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[0 * 4 + r] * b[c * 4 + 0] +
        a[1 * 4 + r] * b[c * 4 + 1] +
        a[2 * 4 + r] * b[c * 4 + 2] +
        a[3 * 4 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

function nodeMat(n: { matrix?: number[]; translation?: number[]; rotation?: number[]; scale?: number[] }): Float64Array {
  if (n.matrix) return Float64Array.from(n.matrix);
  const t = n.translation ?? [0, 0, 0];
  const r = n.rotation ?? [0, 0, 0, 1];
  const s = n.scale ?? [1, 1, 1];
  const [x, y, z, w] = r;
  const x2 = x + x;
  const y2 = y + y;
  const z2 = z + z;
  const xx = x * x2;
  const xy = x * y2;
  const xz = x * z2;
  const yy = y * y2;
  const yz = y * z2;
  const zz = z * z2;
  const wx = w * x2;
  const wy = w * y2;
  const wz = w * z2;
  return Float64Array.from([
    (1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0,
    (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
    (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ]);
}

function normDiv(acc: { normalized?: boolean; componentType?: number }): number {
  if (!acc.normalized) return 1;
  if (acc.componentType === 5122) return 32767;
  if (acc.componentType === 5123) return 65535;
  if (acc.componentType === 5120) return 127;
  if (acc.componentType === 5121) return 255;
  return 1;
}

function readGlbWorldBounds(relPath: string): RawBounds {
  const buf = fs.readFileSync(path.join(ASSETS, relPath));
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  const identity = Float64Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

  const visit = (ni: number, parentMat: Float64Array) => {
    const n = json.nodes[ni];
    const world = mulMat4(parentMat, nodeMat(n));
    if (n.mesh !== undefined) {
      const mesh = json.meshes[n.mesh];
      for (const prim of mesh.primitives ?? []) {
        const acc = json.accessors?.[prim.attributes?.POSITION];
        if (!acc?.min || !acc?.max) continue;
        const d = normDiv(acc);
        const xs = [acc.min[0] / d, acc.max[0] / d];
        const ys = [acc.min[1] / d, acc.max[1] / d];
        const zs = [acc.min[2] / d, acc.max[2] / d];
        for (const px of xs) {
          for (const py of ys) {
            for (const pz of zs) {
              const wx = world[0] * px + world[4] * py + world[8] * pz + world[12];
              const wy = world[1] * px + world[5] * py + world[9] * pz + world[13];
              const wz = world[2] * px + world[6] * py + world[10] * pz + world[14];
              min[0] = Math.min(min[0], wx);
              min[1] = Math.min(min[1], wy);
              min[2] = Math.min(min[2], wz);
              max[0] = Math.max(max[0], wx);
              max[1] = Math.max(max[1], wy);
              max[2] = Math.max(max[2], wz);
            }
          }
        }
      }
    }
    for (const ch of n.children ?? []) visit(ch, world);
  };

  const scene = json.scenes?.[json.scene ?? 0];
  for (const rootIdx of scene?.nodes ?? []) visit(rootIdx, identity);
  return { min, max };
}

describe('Unified 3D Asset Scaling & Patience Display Helpers', () => {
  it('covers 100% of all 114 GLB files with explicit rules in ASSET_SCALE_RULES', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(ASSETS, 'assets-manifest.json'), 'utf8'));
    const missing: string[] = [];
    let total = 0;
    for (const list of Object.values(manifest.models) as string[][]) {
      for (const rel of list) {
        total++;
        if (!hasExplicitAssetScaleRule(rel)) missing.push(rel);
      }
    }
    expect(total).toBe(114);
    expect(missing).toEqual([]);
    expect(Object.keys(ASSET_SCALE_RULES).length).toBeGreaterThanOrEqual(114);
  });

  it('normalizes tiny, huge, off-center, and NaN/empty synthetic meshes cleanly', () => {
    const rule = resolveAssetScaleRule('models/food/burger.glb');

    // Tiny mesh (0.05)
    const tiny = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05));
    const tinyRes = normalizeAssetTransform(tiny, rule, TILE_SIZE, 0.88);
    expect(Number.isFinite(tinyRes.scale) && tinyRes.scale > 0).toBe(true);
    expect(Math.abs(tinyRes.minY - 0.88)).toBeLessThan(1e-3);
    expect(Math.abs(tinyRes.center[0])).toBeLessThan(1e-3);
    expect(Math.abs(tinyRes.center[2])).toBeLessThan(1e-3);

    // Huge mesh (25.0)
    const huge = new THREE.Mesh(new THREE.BoxGeometry(25, 25, 25));
    const hugeRes = normalizeAssetTransform(huge, rule, TILE_SIZE, 0.5);
    expect(Number.isFinite(hugeRes.scale) && hugeRes.scale > 0).toBe(true);
    expect(Math.abs(hugeRes.minY - 0.5)).toBeLessThan(1e-3);
    expect(hugeRes.footprint).toBeLessThanOrEqual(0.55);

    // Off-center pivot
    const pivotGroup = new THREE.Group();
    const offMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    offMesh.position.set(4.5, 3.0, -2.5);
    pivotGroup.add(offMesh);
    const pivotRes = normalizeAssetTransform(pivotGroup, rule, 2.0, 1.0);
    expect(Math.abs(pivotRes.minY - 1.0)).toBeLessThan(1e-3);
    expect(Math.abs(pivotRes.center[0])).toBeLessThan(1e-3);
    expect(Math.abs(pivotRes.center[2])).toBeLessThan(1e-3);
    expect(pivotRes.footprint).toBeGreaterThan(tinyRes.footprint * 1.8);

    // Empty / NaN geometry
    const emptyGroup = new THREE.Group();
    const emptyRes = normalizeAssetTransform(emptyGroup, rule, TILE_SIZE, 0);
    expect(Number.isFinite(emptyRes.scale) && emptyRes.scale > 0).toBe(true);

    const nanScale = computeScaleForBounds({ min: [NaN, NaN, NaN], max: [NaN, NaN, NaN] }, rule, TILE_SIZE);
    expect(Number.isFinite(nanScale) && nanScale > 0).toBe(true);
  });

  it('maintains proportional invariants across real GLB bounds and fallback meshes', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(ASSETS, 'assets-manifest.json'), 'utf8'));
    const allModels = (Object.values(manifest.models) as string[][]).flat();

    const plateBounds = readGlbWorldBounds('models/food/plate.glb');
    const plateScale = computeScaleForBounds(plateBounds, resolveAssetScaleRule('models/food/plate.glb'), TILE_SIZE);
    const plateDiameter = Math.max(plateBounds.max[0] - plateBounds.min[0], plateBounds.max[2] - plateBounds.min[2]) * plateScale;
    expect(plateDiameter).toBeGreaterThanOrEqual(0.58);
    expect(plateDiameter).toBeLessThanOrEqual(0.68);

    const boardBounds = readGlbWorldBounds('models/food/cutting_board.glb');
    const boardScale = computeScaleForBounds(boardBounds, resolveAssetScaleRule('models/food/cutting_board.glb'), TILE_SIZE);
    const boardFootprint = Math.max(boardBounds.max[0] - boardBounds.min[0], boardBounds.max[2] - boardBounds.min[2]) * boardScale;
    expect(boardFootprint).toBeGreaterThanOrEqual(0.74);
    expect(boardFootprint).toBeLessThanOrEqual(0.82);

    const chairBounds = readGlbWorldBounds('models/dungeon/chair.glb');
    const chairScale = computeScaleForBounds(chairBounds, resolveAssetScaleRule('models/dungeon/chair.glb'), TILE_SIZE);
    const chairH = (chairBounds.max[1] - chairBounds.min[1]) * chairScale;
    const chairW = (chairBounds.max[0] - chairBounds.min[0]) * chairScale;
    expect(chairH).toBeGreaterThanOrEqual(0.56);
    expect(chairH).toBeLessThanOrEqual(0.64);
    expect(chairW).toBeLessThanOrEqual(0.5);

    const counterFootprint = 0.96 * TILE_SIZE;
    expect(plateDiameter).toBeLessThan(counterFootprint);

    let maxNormalPetH = 0;
    let minVipPetH = Infinity;

    for (const rel of allModels) {
      const rule = resolveAssetScaleRule(rel);
      const b = readGlbWorldBounds(rel);
      const s = computeScaleForBounds(b, rule, TILE_SIZE);
      expect(Number.isFinite(s) && s > 0, `Invalid scale for ${rel}`).toBe(true);

      const sx = (b.max[0] - b.min[0]) * s;
      const sy = (b.max[1] - b.min[1]) * s;
      const sz = (b.max[2] - b.min[2]) * s;
      const fp = Math.max(sx, sz);

      if (rule.group === 'dish' || rule.group === 'ingredient') {
        expect(fp, `${rel} too large for plate`).toBeLessThan(plateDiameter);
      }
      if (rule.group === 'chef') {
        expect(sx, `${rel} wider than tile`).toBeLessThan(TILE_SIZE);
      }
      if (rule.group === 'pet_normal') {
        maxNormalPetH = Math.max(maxNormalPetH, sy);
      }
      if (rule.group === 'pet_vip') {
        minVipPetH = Math.min(minVipPetH, sy);
      }
    }

    expect(maxNormalPetH).toBeLessThan(minVipPetH);

    // Fallback meshes match target proportions
    const fbChef = buildFallbackChefMesh(false, TILE_SIZE);
    const fbChefBox = new THREE.Box3().setFromObject(fbChef);
    expect(fbChefBox.max.y - fbChefBox.min.y).toBeCloseTo(1.14, 1);

    const fbNorm = buildFallbackPetMesh(false, TILE_SIZE);
    const fbVip = buildFallbackPetMesh(true, TILE_SIZE);
    const normH = new THREE.Box3().setFromObject(fbNorm).getSize(new THREE.Vector3()).y;
    const vipH = new THREE.Box3().setFromObject(fbVip).getSize(new THREE.Vector3()).y;
    expect(normH).toBeLessThan(vipH);
  });

  it('formats patience time and selects threshold colors accurately', () => {
    expect(formatPatienceTime(272)).toBe('4:32');
    expect(formatPatienceTime(312.8)).toBe('5:13');
    expect(formatPatienceTime(59)).toBe('59s');
    expect(formatPatienceTime(14.2)).toBe('15s');
    expect(formatPatienceTime(0)).toBe('0s');

    expect(getPatienceBarColor(0.8)).toBe('#2dd4bf');
    expect(getPatienceBarColor(0.51)).toBe('#2dd4bf');
    expect(getPatienceBarColor(0.5)).toBe('#fbbf24');
    expect(getPatienceBarColor(0.25)).toBe('#fbbf24');
    expect(getPatienceBarColor(0.24)).toBe('#fb7185');
  });
});
