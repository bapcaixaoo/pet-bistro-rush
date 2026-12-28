import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  DISHES,
  DIR_DELTA,
  findBestInteractStation,
  getItemGlb,
  getStoveAppliance,
  isStoveType,
  tileKey,
  type Chef,
  type Direction,
  type SimEvent,
  type SimSnapshot,
  type Station,
} from '@pet-bistro/shared';
import { AssetLoader } from './AssetLoader';
import { Vfx3DEngine } from './Vfx3DEngine';
import type { ProjectedBubble } from '../store/gameStore';

const DIR_ANGLE: Record<Direction, number> = {
  N: Math.PI,
  E: Math.PI / 2,
  S: 0,
  W: -Math.PI / 2,
};

interface DynamicEntity {
  group: THREE.Group;
  modelKey: string;
  mixer: THREE.AnimationMixer | null;
  heldGroup: THREE.Group;
  heldKey: string;
  targetX: number;
  targetZ: number;
  targetRotY: number;
  walkPhase: number;
}

interface CoinParticle {
  active: boolean;
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

const MAX_BLOB_SHADOWS = 32;
const MAX_COINS = 24;
const ARC_DOTS = 9;

export interface BistroSceneCallbacks {
  onTileClick: (x: number, y: number) => void;
  onBubblesUpdate: (bubbles: ProjectedBubble[]) => void;
}

export class BistroScene {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private assetLoader = new AssetLoader();
  private vfx: Vfx3DEngine;
  private callbacks: BistroSceneCallbacks;

  private floorGroup = new THREE.Group();
  private stationGroup = new THREE.Group();
  private entityGroup = new THREE.Group();
  private fxGroup = new THREE.Group();

  private stationMeshes = new Map<string, { group: THREE.Group; sig: string; itemGroup: THREE.Group; itemKey: string; topBaseY: number }>();
  private chefEntities = new Map<string, DynamicEntity>();
  private customerEntities = new Map<string, DynamicEntity>();
  private floorItemMeshes = new Map<string, THREE.Group>();
  private thrownMeshes = new Map<string, THREE.Group>();

  // Instanced blob shadows (zero GC)
  private shadowMesh: THREE.InstancedMesh;
  private shadowMat = new THREE.Matrix4();
  private shadowPos = new THREE.Vector3();
  private shadowQuat = new THREE.Quaternion();
  private shadowScale = new THREE.Vector3(0.45, 1, 0.45);

  // Diegetic indicators
  private focusRing: THREE.Mesh;
  private catchRing: THREE.Mesh;
  private arcDots: THREE.Mesh[] = [];
  private dayOneArrow: THREE.Mesh;
  private coinPool: CoinParticle[] = [];

  // Shared scratch objects (ZERO allocation in render loop)
  private tmpVec = new THREE.Vector3();
  private tmpVec2 = new THREE.Vector3();
  private tmpColorA = new THREE.Color();
  private tmpColorB = new THREE.Color();
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  // State
  private snapshot: SimSnapshot | null = null;
  private cachedStationMap = new Map<string, Station>();
  private lastLayoutKey = '';
  private rafId: number | null = null;
  private lastFrameTime = performance.now();
  private fpsSamples = 0;
  private fpsTimer = 0;
  private qualityLevel: 'high' | 'low' = 'high';
  private activeChefIndex = 0;
  private animTime = 0;
  private bubbleThrottle = 0;

  private boundResize: () => void;
  private boundPointerDown: (e: PointerEvent) => void;

  // Shared simple geometries/materials for diegetic helpers
  private ringGeo = new THREE.RingGeometry(0.46, 0.57, 28);
  private dotGeo = new THREE.SphereGeometry(0.09, 8, 8);
  private arrowGeo = new THREE.ConeGeometry(0.24, 0.52, 6);
  private coinGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.05, 10);
  private coinMat = new THREE.MeshStandardMaterial({ color: 0xffc933, roughness: 0.3, metalness: 0.25, emissive: 0x6b4500, emissiveIntensity: 0.3 });

  constructor(canvas: HTMLCanvasElement, callbacks: BistroSceneCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.13;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf4e7d2);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;

    this.camera = new THREE.PerspectiveCamera(
      38,
      (canvas.clientWidth || window.innerWidth) / Math.max(1, canvas.clientHeight || window.innerHeight),
      0.5,
      90
    );

    // Sunlit Cozy Bistro Light Rig
    this.hemiLight = new THREE.HemisphereLight(0xfff8ea, 0x8d6e63, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.65);
    this.sunLight.position.set(10, 18, 12);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 48;
    const d = 15;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight(0xd9ecff, 0.45);
    this.fillLight.position.set(-10, 10, -8);
    this.scene.add(this.fillLight);

    this.scene.add(this.floorGroup, this.stationGroup, this.entityGroup, this.fxGroup);

    // Blob shadow InstancedMesh
    const shadowGeo = new THREE.CircleGeometry(1, 14);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMatBasic = new THREE.MeshBasicMaterial({
      color: 0x2c1e12,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.shadowMesh = new THREE.InstancedMesh(shadowGeo, shadowMatBasic, MAX_BLOB_SHADOWS);
    this.shadowMesh.frustumCulled = false;
    this.shadowMesh.count = 0;
    this.fxGroup.add(this.shadowMesh);

    // Nearest-station glow highlight ring
    this.ringGeo.rotateX(-Math.PI / 2);
    this.focusRing = new THREE.Mesh(
      this.ringGeo,
      new THREE.MeshBasicMaterial({ color: 0xffd147, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
    );
    this.focusRing.visible = false;
    this.fxGroup.add(this.focusRing);

    // Parabolic throw catch/landing ring
    this.catchRing = new THREE.Mesh(
      this.ringGeo,
      new THREE.MeshBasicMaterial({ color: 0x4fd18b, transparent: true, opacity: 0.8, side: THREE.DoubleSide })
    );
    this.catchRing.visible = false;
    this.fxGroup.add(this.catchRing);

    // Parabolic dotted arc preview
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0.85 });
    for (let i = 0; i < ARC_DOTS; i++) {
      const m = new THREE.Mesh(this.dotGeo, dotMat);
      m.visible = false;
      this.arcDots.push(m);
      this.fxGroup.add(m);
    }

    // Day-1 animated arrow guide
    this.arrowGeo.rotateX(Math.PI);
    this.dayOneArrow = new THREE.Mesh(
      this.arrowGeo,
      new THREE.MeshStandardMaterial({ color: 0xffb830, emissive: 0x995a00, emissiveIntensity: 0.4, roughness: 0.4 })
    );
    this.dayOneArrow.visible = false;
    this.fxGroup.add(this.dayOneArrow);

    // Golden coin fountain pool
    this.coinGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < MAX_COINS; i++) {
      const mesh = new THREE.Mesh(this.coinGeo, this.coinMat);
      mesh.visible = false;
      this.fxGroup.add(mesh);
      this.coinPool.push({ active: false, mesh, vx: 0, vy: 0, vz: 0, life: 0 });
    }

    this.vfx = new Vfx3DEngine(this.scene);

    this.boundResize = () => this.handleResize();
    this.boundPointerDown = (e) => this.handlePointerDown(e);
    window.addEventListener('resize', this.boundResize);
    this.canvas.addEventListener('pointerdown', this.boundPointerDown);

    void this.initAssets();
    this.startLoop();
  }

  private async initAssets(): Promise<void> {
    await Promise.all([
      this.vfx.init(),
      this.assetLoader.preloadCore([
        'models/dungeon/floor.glb',
        'models/dungeon/floor_detail.glb',
        'models/dungeon/wall.glb',
        'models/dungeon/wall_half.glb',
        'models/dungeon/table.glb',
        'models/dungeon/chair.glb',
        'models/platformer/crate.glb',
        'models/platformer/crate_item.glb',
        'models/platformer/crate_strong.glb',
        'models/platformer/conveyor_belt.glb',
        'models/platformer/arrow.glb',
        'models/food/cutting_board.glb',
        'models/food/cutting_board_japanese.glb',
        'models/food/frying_pan.glb',
        'models/food/pot_stew.glb',
        'models/food/steamer.glb',
        'models/food/barrel.glb',
        'models/food/plate.glb',
        'models/food/plate_broken.glb',
        'models/food/mug.glb',
        'models/characters/character_worker.glb',
        'models/characters/character_female_a.glb',
        'models/pets/animal_cat.glb',
        'models/pets/animal_dog.glb',
        'models/pets/animal_bunny.glb',
      ]),
    ]);
    if (this.snapshot) {
      this.rebuildLayout(this.snapshot);
    }
  }

  public setActiveChefIndex(idx: number): void {
    this.activeChefIndex = idx;
  }

  public setSnapshot(snap: SimSnapshot): void {
    const layoutKey = `${snap.mode}_${snap.width}_${snap.height}`;
    this.snapshot = snap;
    this.cachedStationMap.clear();
    for (const st of snap.stations) {
      this.cachedStationMap.set(tileKey(st.x, st.y), st);
    }
    if (layoutKey !== this.lastLayoutKey) {
      this.lastLayoutKey = layoutKey;
      this.rebuildLayout(snap);
      this.fitCamera(snap.width, snap.height);
    }
    this.syncStations(snap.stations);
    this.syncChefs(snap.chefs);
    this.syncCustomers(snap.customers);
    this.syncFloorAndThrown(snap);
    this.handleEvents(snap.events);
  }

  private fitCamera(width: number, height: number): void {
    const aspect = (this.canvas.clientWidth || window.innerWidth) / Math.max(1, this.canvas.clientHeight || window.innerHeight);
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const pitch = THREE.MathUtils.degToRad(54);
    const padX = width * 1.12;
    const padZ = height * 1.38;
    const distH = (padZ / 2) / Math.tan(fovRad / 2);
    const distW = (padX / 2) / (Math.tan(fovRad / 2) * Math.max(0.9, aspect));
    const dist = Math.max(distH, distW);
    const cx = width / 2;
    const cz = height / 2;
    this.camera.position.set(cx, Math.sin(pitch) * dist, cz + Math.cos(pitch) * dist);
    this.camera.lookAt(cx, 0.25, cz + 0.15);
  }

  private handleResize(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.snapshot) this.fitCamera(this.snapshot.width, this.snapshot.height);
  }

  private handlePointerDown(e: PointerEvent): void {
    if (!this.snapshot) return;
    const rect = this.canvas.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.groundPlane, this.tmpVec);
    if (!hit) return;
    const tx = Math.floor(hit.x);
    const ty = Math.floor(hit.z);
    if (tx >= 0 && tx < this.snapshot.width && ty >= 0 && ty < this.snapshot.height) {
      this.callbacks.onTileClick(tx, ty);
    }
  }

  private rebuildLayout(snap: SimSnapshot): void {
    this.floorGroup.clear();
    // Crisp checkered warm oak / terracotta floor base (1 cheap plane + alternating tiles)
    const geo = new THREE.BoxGeometry(1, 0.12, 1);
    const matA = new THREE.MeshStandardMaterial({ color: 0xd9b38c, roughness: 0.78, metalness: 0.0 });
    const matB = new THREE.MeshStandardMaterial({ color: 0xc99c70, roughness: 0.78, metalness: 0.0 });
    const matDoor = new THREE.MeshStandardMaterial({ color: 0x86c97a, roughness: 0.72, metalness: 0.0 });
    const matGap = new THREE.MeshStandardMaterial({ color: 0x7a5738, roughness: 0.9, metalness: 0.0 });

    const countA = Math.ceil((snap.width * snap.height) / 2);
    const instA = new THREE.InstancedMesh(geo, matA, countA + 2);
    const instB = new THREE.InstancedMesh(geo, matB, countA + 2);
    instA.receiveShadow = true;
    instB.receiveShadow = true;

    let ia = 0;
    let ib = 0;
    const dummy = new THREE.Matrix4();
    for (const st of snap.stations) {
      if (st.type === 'door') {
        const dm = new THREE.Mesh(geo, matDoor);
        dm.position.set(st.x + 0.5, -0.06, st.y + 0.5);
        dm.receiveShadow = true;
        this.floorGroup.add(dm);
        continue;
      }
      if (snap.mode === 'versus' && st.x >= 10 && st.x <= 11) {
        const gm = new THREE.Mesh(geo, matGap);
        gm.position.set(st.x + 0.5, -0.06, st.y + 0.5);
        this.floorGroup.add(gm);
        continue;
      }
      dummy.makeTranslation(st.x + 0.5, -0.06, st.y + 0.5);
      if ((st.x + st.y) % 2 === 0) instA.setMatrixAt(ia++, dummy);
      else instB.setMatrixAt(ib++, dummy);
    }
    instA.count = ia;
    instB.count = ib;
    instA.instanceMatrix.needsUpdate = true;
    instB.instanceMatrix.needsUpdate = true;
    this.floorGroup.add(instA, instB);

    // Clear cached stations so they rebuild cleanly
    for (const entry of this.stationMeshes.values()) {
      this.stationGroup.remove(entry.group);
    }
    this.stationMeshes.clear();
  }

  private syncStations(stations: Station[]): void {
    const alive = new Set<string>();
    for (const st of stations) {
      if (st.type === 'floor' || st.type === 'empty' || st.type === 'door') continue;
      alive.add(st.id);
      const sig = `${st.type}_${st.dir}_${st.ingredientId ?? ''}_${st.appliance ?? ''}_${st.decor ?? ''}`;
      let entry = this.stationMeshes.get(st.id);
      if (!entry || entry.sig !== sig) {
        if (entry) this.stationGroup.remove(entry.group);
        const built = this.createStationMesh(st);
        this.stationGroup.add(built.group);
        entry = { ...built, sig };
        this.stationMeshes.set(st.id, entry);
      }

      entry.group.position.set(st.x + 0.5, 0, st.y + 0.5);
      entry.group.rotation.y = DIR_ANGLE[st.dir];

      // Sync item on top of station
      const itemKey = st.item ? `${st.item.itemId}_${st.item.state}` : '';
      if (itemKey !== entry.itemKey) {
        entry.itemGroup.clear();
        entry.itemKey = itemKey;
        if (st.item) {
          this.attachModelAsync(entry.itemGroup, getItemGlb(st.item), 0.72, entry.topBaseY);
        }
      }

      // Sizzle wobble & pre-burn jitter (Creative Polish #2)
      if (st.item && isStoveType(st.type) && !st.onFire) {
        if (st.burnProgress >= 0.4) {
          entry.itemGroup.position.x = Math.sin(this.animTime * 42) * 0.04;
          entry.itemGroup.rotation.z = Math.sin(this.animTime * 36) * 0.08;
        } else if (st.progress > 0 && st.progress < 1) {
          entry.itemGroup.position.x = Math.sin(this.animTime * 18) * 0.018;
          entry.itemGroup.rotation.z = 0;
        } else {
          entry.itemGroup.position.x = 0;
          entry.itemGroup.rotation.z = 0;
        }
      }

      // Live fire & smoke VFX
      if (st.onFire && Math.random() < 0.08) {
        this.vfx.spawn('ground_flames', st.x + 0.5, 0.95, st.y + 0.5, 1.35, 0.12, 0.65);
      } else if (st.overheatAlert && Math.random() < 0.06) {
        this.vfx.spawn('alarm_beacon', st.x + 0.5, 1.55, st.y + 0.5, 0.7, 0.15, 0.5);
      }
    }

    for (const [id, entry] of this.stationMeshes.entries()) {
      if (!alive.has(id)) {
        this.stationGroup.remove(entry.group);
        this.stationMeshes.delete(id);
      }
    }
  }

  private createStationMesh(st: Station): { group: THREE.Group; itemGroup: THREE.Group; itemKey: string; topBaseY: number } {
    const group = new THREE.Group();
    const itemGroup = new THREE.Group();
    group.add(itemGroup);
    let topBaseY = 0.85;

    const addBox = (w: number, h: number, d: number, color: number, y: number) => {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.08 })
      );
      mesh.position.y = y;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    };

    switch (st.type) {
      case 'wall':
        addBox(0.98, 1.15, 0.98, 0xa8764c, 0.575);
        if (st.decor === 'awning') {
          this.attachModelAsync(group, 'models/commercial/detail_awning_wide.glb', 0.9, 1.15);
        } else if (st.decor === 'planter') {
          this.attachModelAsync(group, 'models/suburban/planter.glb', 0.8, 1.15);
        } else if (st.decor === 'parasol_a') {
          this.attachModelAsync(group, 'models/commercial/detail_parasol_a.glb', 0.7, 1.15);
        }
        break;
      case 'wall_half':
        addBox(0.96, 0.58, 0.96, 0xd4b28c, 0.29);
        topBaseY = 0.6;
        break;
      case 'crate':
        this.attachModelAsync(group, 'models/platformer/crate.glb', 0.92, 0);
        if (st.ingredientId) {
          this.attachModelAsync(group, getItemGlb({ id: 'icon', itemId: st.ingredientId, state: 'raw' }), 0.62, 0.92);
        }
        break;
      case 'cutting_board':
      case 'cutting_pro':
        addBox(0.92, 0.78, 0.92, st.type === 'cutting_pro' ? 0x7b5637 : 0xb5865a, 0.39);
        this.attachModelAsync(
          group,
          st.type === 'cutting_pro' ? 'models/food/cutting_board_japanese.glb' : 'models/food/cutting_board.glb',
          0.85,
          0.78
        );
        topBaseY = 0.86;
        break;
      case 'stove_pan':
      case 'stove_pot':
      case 'stove_steamer':
      case 'stove_fast': {
        addBox(0.94, 0.78, 0.94, st.type === 'stove_fast' ? 0x5c362c : 0x4b4a4a, 0.39);
        const app = getStoveAppliance(st);
        const appGlb =
          app === 'pot' ? 'models/food/pot_stew.glb' : app === 'steamer' ? 'models/food/steamer.glb' : 'models/food/frying_pan.glb';
        this.attachModelAsync(group, appGlb, 0.76, 0.78);
        topBaseY = 0.92;
        break;
      }
      case 'counter':
        addBox(0.94, 0.78, 0.94, 0xc79c71, 0.39);
        topBaseY = 0.8;
        break;
      case 'plate_rack':
        this.attachModelAsync(group, 'models/platformer/crate_item.glb', 0.9, 0);
        this.attachModelAsync(group, 'models/food/plate.glb', 0.7, 0.85);
        topBaseY = 0.95;
        break;
      case 'sink':
      case 'sink_pressure':
        addBox(0.94, 0.76, 0.94, st.type === 'sink_pressure' ? 0x4f7d9c : 0x769fb5, 0.38);
        addBox(0.7, 0.08, 0.62, 0xbfe7f5, 0.77);
        topBaseY = 0.84;
        break;
      case 'trash':
        this.attachModelAsync(group, 'models/food/barrel.glb', 0.88, 0);
        break;
      case 'dining_table':
        this.attachModelAsync(group, 'models/dungeon/table.glb', 0.98, 0);
        this.attachModelAsync(group, 'models/dungeon/chair.glb', 0.75, 0, 0.72, 0);
        topBaseY = 0.82;
        break;
      case 'water_dispenser':
        this.attachModelAsync(group, 'models/platformer/crate_item.glb', 0.88, 0);
        this.attachModelAsync(group, 'models/food/mug.glb', 0.75, 0.86);
        break;
      case 'conveyor': {
        this.attachModelAsync(group, 'models/platformer/conveyor_belt.glb', 0.95, 0);
        // Animated directional arrow indicator (Creative Polish #4)
        const arrowMat = new THREE.MeshBasicMaterial({ color: 0xffd147 });
        const arrowMesh = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.32, 4), arrowMat);
        arrowMesh.rotation.x = Math.PI / 2;
        arrowMesh.position.set(0, 0.64, 0.1);
        arrowMesh.name = 'conveyor_arrow';
        group.add(arrowMesh);
        topBaseY = 0.72;
        break;
      }
      default:
        addBox(0.9, 0.78, 0.9, 0xb58d63, 0.39);
        break;
    }

    return { group, itemGroup, itemKey: '', topBaseY };
  }

  private attachModelAsync(
    parent: THREE.Group,
    relPath: string,
    scale: number,
    yOffset: number,
    xOffset = 0,
    zOffset = 0
  ): void {
    const immediate = this.assetLoader.getCachedClone(relPath);
    if (immediate) {
      immediate.root.scale.setScalar(scale);
      immediate.root.position.set(xOffset, yOffset, zOffset);
      parent.add(immediate.root);
      return;
    }
    void this.assetLoader.load(relPath).then(() => {
      const cloned = this.assetLoader.getCachedClone(relPath);
      if (cloned && parent.parent) {
        cloned.root.scale.setScalar(scale);
        cloned.root.position.set(xOffset, yOffset, zOffset);
        parent.add(cloned.root);
      }
    });
  }

  private syncChefs(chefs: Chef[]): void {
    for (const c of chefs) {
      let ent = this.chefEntities.get(c.id);
      if (!ent || ent.modelKey !== c.skin) {
        if (ent) {
          this.disposeEntity(ent);
          this.entityGroup.remove(ent.group);
        }
        ent = this.createDynamicEntity(c.skin, 0.92, c.x, c.y);
        this.chefEntities.set(c.id, ent);
        this.entityGroup.add(ent.group);
      }
      ent.targetX = c.x;
      ent.targetZ = c.y;
      ent.targetRotY = Math.atan2(Math.cos(c.angle), Math.sin(c.angle));

      const heldKey = c.held ? `${c.held.itemId}_${c.held.state}` : '';
      if (heldKey !== ent.heldKey) {
        ent.heldGroup.clear();
        ent.heldKey = heldKey;
        if (c.held) {
          this.attachModelAsync(ent.heldGroup, getItemGlb(c.held), 0.58, 0.95, 0, 0.36);
        }
      }
    }
  }

  private syncCustomers(customers: SimSnapshot['customers']): void {
    const alive = new Set<string>();
    for (const cu of customers) {
      alive.add(cu.id);
      let ent = this.customerEntities.get(cu.id);
      if (!ent) {
        ent = this.createDynamicEntity(cu.petModel, cu.isVip ? 0.98 : 0.82, cu.x, cu.y);
        this.customerEntities.set(cu.id, ent);
        this.entityGroup.add(ent.group);
      }
      ent.targetX = cu.x;
      ent.targetZ = cu.y;
      const dx = cu.targetX - cu.x;
      const dz = cu.targetY - cu.y;
      if (Math.hypot(dx, dz) > 0.05) {
        ent.targetRotY = Math.atan2(dx, dz);
      }
    }
    for (const [id, ent] of this.customerEntities.entries()) {
      if (!alive.has(id)) {
        this.disposeEntity(ent);
        this.entityGroup.remove(ent.group);
        this.customerEntities.delete(id);
      }
    }
  }

  private syncFloorAndThrown(snap: SimSnapshot): void {
    const floorAlive = new Set<string>();
    for (const fi of snap.floorItems) {
      floorAlive.add(fi.id);
      let g = this.floorItemMeshes.get(fi.id);
      if (!g) {
        g = new THREE.Group();
        this.attachModelAsync(g, getItemGlb(fi.item), 0.56, 0.14);
        this.floorItemMeshes.set(fi.id, g);
        this.entityGroup.add(g);
      }
      g.position.set(fi.x, 0, fi.y);
    }
    for (const [id, g] of this.floorItemMeshes.entries()) {
      if (!floorAlive.has(id)) {
        this.entityGroup.remove(g);
        this.floorItemMeshes.delete(id);
      }
    }

    const thrownAlive = new Set<string>();
    for (const th of snap.thrownItems) {
      thrownAlive.add(th.id);
      let g = this.thrownMeshes.get(th.id);
      if (!g) {
        g = new THREE.Group();
        this.attachModelAsync(g, getItemGlb(th.item), 0.58, 0);
        this.thrownMeshes.set(th.id, g);
        this.entityGroup.add(g);
      }
      const x = th.startX + (th.targetX - th.startX) * th.t;
      const z = th.startY + (th.targetY - th.startY) * th.t;
      const y = 0.9 + Math.sin(th.t * Math.PI) * th.height;
      g.position.set(x, y, z);
    }
    for (const [id, g] of this.thrownMeshes.entries()) {
      if (!thrownAlive.has(id)) {
        this.entityGroup.remove(g);
        this.thrownMeshes.delete(id);
      }
    }
  }

  private createDynamicEntity(modelKey: string, scale: number, x: number, z: number): DynamicEntity {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    const heldGroup = new THREE.Group();
    group.add(heldGroup);
    const ent: DynamicEntity = {
      group,
      modelKey,
      mixer: null,
      heldGroup,
      heldKey: '',
      targetX: x,
      targetZ: z,
      targetRotY: 0,
      walkPhase: 0,
    };

    const apply = () => {
      const cloned = this.assetLoader.getCachedClone(modelKey);
      if (!cloned || !group.parent) return;
      cloned.root.scale.setScalar(scale);
      group.add(cloned.root);
      if (cloned.animations.length > 0) {
        const mixer = new THREE.AnimationMixer(cloned.root);
        const idle = cloned.animations.find((a) => a.name.toLowerCase().includes('idle')) ?? cloned.animations[0];
        if (idle) mixer.clipAction(idle).play();
        ent.mixer = mixer;
      }
    };
    if (this.assetLoader.getCachedClone(modelKey)) {
      apply();
    } else {
      void this.assetLoader.load(modelKey).then(apply);
    }
    return ent;
  }

  private handleEvents(events: SimEvent[]): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'chop': this.vfx.spawn('chop_chips', ev.x, 1.05, ev.y, 0.9, 0.3); break;
        case 'cook_done': this.vfx.spawn('craft_complete', ev.x, 1.15, ev.y, 1.05, 0.35); break;
        case 'burn': this.vfx.spawn('craft_fail', ev.x, 1.15, ev.y, 1.0, 0.4); break;
        case 'fire_start':
        case 'fire_spread': this.vfx.spawn('ground_flames', ev.x, 1.0, ev.y, 1.5, 0.15, 0.9); break;
        case 'fire_extinguish':
          this.vfx.spawn('water_splash', ev.x, 1.0, ev.y, 1.15, 0.25);
          this.vfx.spawn('quench_steam', ev.x, 1.2, ev.y, 1.25, 0.4);
          break;
        case 'serve':
          this.vfx.spawn('emote_happy', ev.x, 1.55, ev.y, 0.95, 0.45);
          this.vfx.spawn('coin_pickup', ev.x, 1.4, ev.y, 0.85, 0.6);
          break;
        case 'combo':
          this.spawnCoinFountain(ev.x, 1.2, ev.y, 10);
          this.vfx.spawn('firework_burst', ev.x, 1.8, ev.y, 1.5, 0.2);
          break;
        case 'dash': this.vfx.spawn('dash_dust', ev.x, 0.25, ev.y, 0.85, 0.1); break;
        case 'sabotage': this.vfx.spawn('fire_nova', ev.x, 1.1, ev.y, 2.2, 0.1); break;
        case 'customer_angry': this.vfx.spawn('emote_anger', ev.x, 1.55, ev.y, 0.9, 0.2); break;
        case 'customer_leave': this.vfx.spawn('emote_alert', ev.x, 1.55, ev.y, 1.0, 0.35); break;
        case 'victory':
          this.vfx.spawn('holy_nova', ev.x, 1.5, ev.y, 3.0, 0.1);
          this.spawnCoinFountain(ev.x, 1.8, ev.y, 18);
          break;
        default: break;
      }
    }
  }

  private spawnCoinFountain(x: number, y: number, z: number, count: number): void {
    let spawned = 0;
    for (let i = 0; i < MAX_COINS && spawned < count; i++) {
      const p = this.coinPool[i];
      if (p.active) continue;
      p.active = true;
      p.life = 0.95;
      p.mesh.position.set(x, y, z);
      p.mesh.visible = true;
      const angle = (spawned / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 1.4 + Math.random() * 1.8;
      p.vx = Math.cos(angle) * spd;
      p.vz = Math.sin(angle) * spd;
      p.vy = 3.8 + Math.random() * 1.6;
      spawned++;
    }
  }

  private startLoop(): void {
    const loop = (now: number) => {
      this.rafId = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
      this.lastFrameTime = now;
      this.animTime += dt;

      // Adaptive Quality monitor (Creative Polish + 60 FPS laptop protection)
      this.fpsSamples++;
      this.fpsTimer += dt;
      if (this.fpsTimer >= 2.0) {
        const fps = this.fpsSamples / this.fpsTimer;
        if (fps < 42 && this.qualityLevel === 'high') {
          this.qualityLevel = 'low';
          this.renderer.setPixelRatio(1);
          this.renderer.shadowMap.enabled = false;
        }
        this.fpsSamples = 0;
        this.fpsTimer = 0;
      }

      // Dynamic Sunlit Day Lighting shift (Creative Polish #1)
      if (this.snapshot && this.snapshot.phase === 'day') {
        const progress = 1 - this.snapshot.dayTimeRemaining / Math.max(1, this.snapshot.dayDuration);
        if (progress < 0.6) {
          this.tmpColorA.setHex(0xfff1d6);
          this.tmpColorB.setHex(0xffe1ad);
          this.sunLight.color.lerpColors(this.tmpColorA, this.tmpColorB, progress / 0.6);
          this.sunLight.intensity = 1.65;
        } else {
          this.tmpColorA.setHex(0xffe1ad);
          this.tmpColorB.setHex(0xffb570);
          this.sunLight.color.lerpColors(this.tmpColorA, this.tmpColorB, (progress - 0.6) / 0.4);
          this.sunLight.intensity = 1.5;
        }
      } else if (this.snapshot && this.snapshot.phase === 'night') {
        this.sunLight.color.setHex(0xd4e2ff);
        this.sunLight.intensity = 1.05;
      }

      // Smoothly interpolate chefs & customers + squash-and-stretch (Creative Polish #2)
      let shadowIdx = 0;
      const lerpFactor = Math.min(1, dt * 14);

      if (this.snapshot) {
        for (const c of this.snapshot.chefs) {
          const ent = this.chefEntities.get(c.id);
          if (!ent) continue;
          ent.group.position.x += (ent.targetX - ent.group.position.x) * lerpFactor;
          ent.group.position.z += (ent.targetZ - ent.group.position.z) * lerpFactor;
          ent.group.rotation.y = ent.targetRotY;
          if (ent.mixer) ent.mixer.update(dt);

          const speed = Math.hypot(c.vx, c.vy);
          if (c.isWorking) {
            ent.group.scale.set(1.06, 0.9 + Math.abs(Math.sin(this.animTime * 18)) * 0.14, 1.06);
          } else if (speed > 0.2) {
            ent.walkPhase += dt * (c.dashTimer > 0 ? 18 : 11);
            const bounce = Math.abs(Math.sin(ent.walkPhase));
            ent.group.scale.set(1 - bounce * 0.06, 1 + bounce * 0.1, 1 - bounce * 0.06);
          } else {
            ent.group.scale.set(1, 1, 1);
          }

          if (shadowIdx < MAX_BLOB_SHADOWS) {
            this.shadowPos.set(ent.group.position.x, 0.02, ent.group.position.z);
            this.shadowScale.set(0.42, 1, 0.42);
            this.shadowMat.compose(this.shadowPos, this.shadowQuat, this.shadowScale);
            this.shadowMesh.setMatrixAt(shadowIdx++, this.shadowMat);
          }
        }

        for (const cu of this.snapshot.customers) {
          const ent = this.customerEntities.get(cu.id);
          if (!ent) continue;
          ent.group.position.x += (ent.targetX - ent.group.position.x) * lerpFactor;
          ent.group.position.z += (ent.targetZ - ent.group.position.z) * lerpFactor;
          ent.group.rotation.y = ent.targetRotY;
          if (ent.mixer) ent.mixer.update(dt);
          if (shadowIdx < MAX_BLOB_SHADOWS) {
            this.shadowPos.set(ent.group.position.x, 0.02, ent.group.position.z);
            this.shadowScale.set(cu.isVip ? 0.5 : 0.38, 1, cu.isVip ? 0.5 : 0.38);
            this.shadowMat.compose(this.shadowPos, this.shadowQuat, this.shadowScale);
            this.shadowMesh.setMatrixAt(shadowIdx++, this.shadowMat);
          }
        }

        // Diegetic nearest-station glow ring + parabolic throw arc (Creative Polish #3)
        const activeChef = this.snapshot.chefs[this.activeChefIndex];
        if (this.snapshot.phase === 'day' && activeChef) {
          const near = findBestInteractStation(activeChef, this.cachedStationMap, 1.5);
          if (near) {
            this.focusRing.visible = true;
            this.focusRing.position.set(near.x + 0.5, 0.05, near.y + 0.5);
            const s = 1 + Math.sin(this.animTime * 8) * 0.05;
            this.focusRing.scale.set(s, s, 1);
          } else {
            this.focusRing.visible = false;
          }

          // Parabolic throw preview when holding throwable item
          const canThrow =
            activeChef.held &&
            !['plate', 'bowl', 'pot', 'pan', 'steamer'].includes(activeChef.held.container ?? '');
          if (canThrow) {
            const d = DIR_DELTA[activeChef.dir];
            const tx = Math.max(0.5, Math.min(this.snapshot.width - 0.5, activeChef.x + d.dx * 3.0));
            const tz = Math.max(0.5, Math.min(this.snapshot.height - 0.5, activeChef.y + d.dy * 3.0));
            this.catchRing.visible = true;
            this.catchRing.position.set(tx, 0.06, tz);
            for (let i = 0; i < ARC_DOTS; i++) {
              const t = (i + 1) / (ARC_DOTS + 1);
              const dot = this.arcDots[i];
              dot.visible = true;
              dot.position.set(
                activeChef.x + (tx - activeChef.x) * t,
                0.85 + Math.sin(t * Math.PI) * 1.25,
                activeChef.y + (tz - activeChef.y) * t
              );
            }
          } else {
            this.catchRing.visible = false;
            for (let i = 0; i < ARC_DOTS; i++) this.arcDots[i].visible = false;
          }

          // Day-1 10-second animated visual arrow guide (Creative Polish #4)
          const elapsedDay = this.snapshot.dayDuration - this.snapshot.dayTimeRemaining;
          if (this.snapshot.day === 1 && elapsedDay < 10 && !activeChef.held) {
            this.dayOneArrow.visible = true;
            this.dayOneArrow.position.set(2.5, 1.9 + Math.sin(this.animTime * 6) * 0.2, 1.5);
          } else {
            this.dayOneArrow.visible = false;
          }
        } else {
          this.focusRing.visible = false;
          this.catchRing.visible = false;
          this.dayOneArrow.visible = false;
          for (let i = 0; i < ARC_DOTS; i++) this.arcDots[i].visible = false;
        }
      }

      this.shadowMesh.count = shadowIdx;
      this.shadowMesh.instanceMatrix.needsUpdate = true;

      // Coin fountain update
      for (let i = 0; i < MAX_COINS; i++) {
        const p = this.coinPool[i];
        if (!p.active) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          p.mesh.visible = false;
          continue;
        }
        p.vy -= 9.8 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.mesh.rotation.z += dt * 10;
      }

      // Conveyor chevrons animation
      const pulse = ((this.animTime * 1.4) % 1) - 0.5;
      for (const entry of this.stationMeshes.values()) {
        const arrow = entry.group.getObjectByName('conveyor_arrow');
        if (arrow) arrow.position.z = pulse * 0.45;
      }

      this.vfx.update(dt);
      this.renderer.render(this.scene, this.camera);

      // Project customer order bubbles (throttled ~20 Hz to save React re-renders)
      this.bubbleThrottle += dt;
      if (this.bubbleThrottle >= 0.05 && this.snapshot) {
        this.bubbleThrottle = 0;
        const w = this.canvas.clientWidth || window.innerWidth;
        const h = this.canvas.clientHeight || window.innerHeight;
        const out: ProjectedBubble[] = [];
        for (const cu of this.snapshot.customers) {
          if (cu.state !== 'seated') continue;
          this.tmpVec2.set(cu.x, 1.9, cu.y).project(this.camera);
          const sx = (this.tmpVec2.x * 0.5 + 0.5) * w;
          const sy = (-this.tmpVec2.y * 0.5 + 0.5) * h;
          out.push({
            id: cu.id,
            screenX: sx,
            screenY: sy,
            dishId: cu.orderDishId,
            label: DISHES[cu.orderDishId]?.label ?? cu.orderDishId,
            patienceRatio: Math.max(0, Math.min(1, cu.patience / Math.max(1, cu.maxPatience))),
            isVip: cu.isVip,
          });
        }
        this.callbacks.onBubblesUpdate(out);
      }
    };
    this.rafId = requestAnimationFrame(loop);
  }

  private disposeEntity(ent: DynamicEntity): void {
    if (ent.mixer) {
      ent.mixer.stopAllAction();
      ent.mixer.uncacheRoot(ent.group);
      ent.mixer = null;
    }
  }

  public disposeMatch(): void {
    for (const ent of this.chefEntities.values()) {
      this.disposeEntity(ent);
      this.entityGroup.remove(ent.group);
    }
    this.chefEntities.clear();
    for (const ent of this.customerEntities.values()) {
      this.disposeEntity(ent);
      this.entityGroup.remove(ent.group);
    }
    this.customerEntities.clear();
    this.vfx.clearAll();
  }

  public dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this.boundResize);
    this.canvas.removeEventListener('pointerdown', this.boundPointerDown);
    this.disposeMatch();
    this.vfx.dispose();
    this.assetLoader.disposeAll();
    this.ringGeo.dispose();
    this.dotGeo.dispose();
    this.arrowGeo.dispose();
    this.coinGeo.dispose();
    this.coinMat.dispose();
    this.envRT.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
  }
}
