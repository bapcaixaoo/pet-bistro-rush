import * as THREE from 'three';
import { tileKey, type SimSnapshot, type Station } from '@pet-bistro/shared';
import { FLOOR_Y, getStationLandingY, TILE_SIZE } from '../engine/assetScale';

const RING_POOL_SIZE = 4;

/**
 * Zero-allocation pooled 3D guide for Day 0 ("Bếp Tập Sự"):
 * - Floor highlight rings (#38BDF8 move/stand, #2DD4BF target, #FDE047 place)
 * - Bouncing downward 3D arrow above the primary objective tile
 * - East-facing chevron during the conveyor placement step
 */
export class TutorialGuide3D {
  private group = new THREE.Group();
  private rings: THREE.Mesh[] = [];
  private ringMats: THREE.MeshBasicMaterial[] = [];
  private ringGeo: THREE.RingGeometry;
  private arrowGroup = new THREE.Group();
  private arrowConeGeo: THREE.ConeGeometry;
  private arrowShaftGeo: THREE.CylinderGeometry;
  private arrowMat: THREE.MeshStandardMaterial;
  private chevronGeo: THREE.ConeGeometry;
  private chevronMat: THREE.MeshBasicMaterial;
  private chevronMesh: THREE.Mesh;

  constructor(scene: THREE.Scene) {
    this.ringGeo = new THREE.RingGeometry(0.42 * TILE_SIZE, 0.56 * TILE_SIZE, 28);
    this.ringGeo.rotateX(-Math.PI / 2);

    for (let i = 0; i < RING_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.ringGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 2;
      this.rings.push(mesh);
      this.ringMats.push(mat);
      this.group.add(mesh);
    }

    this.arrowMat = new THREE.MeshStandardMaterial({
      color: 0x2dd4bf,
      emissive: 0x2dd4bf,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      metalness: 0.1,
    });
    this.arrowConeGeo = new THREE.ConeGeometry(0.22 * TILE_SIZE, 0.42 * TILE_SIZE, 8);
    this.arrowConeGeo.rotateX(Math.PI);
    const cone = new THREE.Mesh(this.arrowConeGeo, this.arrowMat);
    cone.position.y = 0;

    this.arrowShaftGeo = new THREE.CylinderGeometry(0.08 * TILE_SIZE, 0.08 * TILE_SIZE, 0.36 * TILE_SIZE, 8);
    const shaft = new THREE.Mesh(this.arrowShaftGeo, this.arrowMat);
    shaft.position.y = 0.34 * TILE_SIZE;

    this.arrowGroup.add(cone, shaft);
    this.arrowGroup.visible = false;
    this.group.add(this.arrowGroup);

    this.chevronGeo = new THREE.ConeGeometry(0.18 * TILE_SIZE, 0.36 * TILE_SIZE, 4);
    this.chevronGeo.rotateZ(-Math.PI / 2); // points East (+X)
    this.chevronMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.92,
    });
    this.chevronMesh = new THREE.Mesh(this.chevronGeo, this.chevronMat);
    this.chevronMesh.visible = false;
    this.group.add(this.chevronMesh);

    scene.add(this.group);
  }

  public update(snap: SimSnapshot | null, animTime: number, stationMap: Map<string, Station>): void {
    const tut = snap?.tutorial;
    if (!snap || snap.mode !== 'tutorial' || !tut || !tut.active || tut.completed) {
      this.clear();
      return;
    }

    const pulse = 1 + Math.sin(animTime * 5.2) * 0.08;
    const tiles = tut.highlightTiles;

    for (let i = 0; i < RING_POOL_SIZE; i++) {
      const mesh = this.rings[i];
      const mat = this.ringMats[i];
      const t = tiles[i];
      if (!t) {
        mesh.visible = false;
        continue;
      }
      const colorHex =
        t.kind === 'place' ? 0xfde047 : t.kind === 'target' ? 0x2dd4bf : 0x38bdf8;
      mat.color.setHex(colorHex);
      mat.opacity = 0.58 + Math.abs(Math.sin(animTime * 4.5 + i)) * 0.36;
      mesh.position.set(t.x + 0.5, FLOOR_Y + 0.04, t.z + 0.5);
      mesh.scale.set(pulse, 1, pulse);
      mesh.visible = true;
    }

    // Bounce downward arrow over the highest-priority target/place/move tile
    const primary =
      tiles.find((t) => t.kind === 'place') ??
      tiles.find((t) => t.kind === 'target') ??
      tiles[0];
    if (primary) {
      const st = stationMap.get(tileKey(primary.x, primary.z));
      const baseTopY = st && st.type !== 'floor' ? getStationLandingY(st, TILE_SIZE) : FLOOR_Y + 0.45 * TILE_SIZE;
      const colorHex =
        primary.kind === 'place' ? 0xfde047 : primary.kind === 'target' ? 0x2dd4bf : 0x38bdf8;
      this.arrowMat.color.setHex(colorHex);
      this.arrowMat.emissive.setHex(colorHex);
      this.arrowGroup.position.set(
        primary.x + 0.5,
        baseTopY + 0.95 * TILE_SIZE + Math.sin(animTime * 5.5) * 0.16 * TILE_SIZE,
        primary.z + 0.5
      );
      this.arrowGroup.rotation.y = animTime * 1.4;
      this.arrowGroup.visible = true;
    } else {
      this.arrowGroup.visible = false;
    }

    // Show East-pointing chevron over conveyor placement slot (5,4) in Step 11
    if (tut.stepId === 'place_conveyor') {
      const slide = Math.sin(animTime * 4.0) * 0.14;
      this.chevronMesh.position.set(5.5 + slide, FLOOR_Y + 0.42 * TILE_SIZE, 4.5);
      this.chevronMesh.visible = true;
    } else {
      this.chevronMesh.visible = false;
    }
  }

  public clear(): void {
    for (const r of this.rings) r.visible = false;
    this.arrowGroup.visible = false;
    this.chevronMesh.visible = false;
  }

  public dispose(): void {
    this.clear();
    this.ringGeo.dispose();
    for (const m of this.ringMats) m.dispose();
    this.arrowConeGeo.dispose();
    this.arrowShaftGeo.dispose();
    this.arrowMat.dispose();
    this.chevronGeo.dispose();
    this.chevronMat.dispose();
    this.group.parent?.remove(this.group);
  }
}
