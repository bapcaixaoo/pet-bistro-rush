import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  computeThrowTarget,
  DISHES,
  findBestInteractStation,
  getInteractRange,
  getItemGlb,
  getItemLabel,
  getStoveAppliance,
  INGREDIENTS,
  isStoveType,
  isThrowableItem,
  THROW_CONE_DEG_EASY,
  THROW_CONE_DEG_NORMAL,
  tileKey,
  type Chef,
  type Direction,
  type SimEvent,
  type SimSnapshot,
  type Station,
} from '@pet-bistro/shared';
import { AssetLoader } from './AssetLoader';
import { TutorialGuide3D } from './TutorialGuide3D';
import { Vfx3DEngine } from './Vfx3DEngine';
import {
  BOARD_TOP_Y,
  buildFallbackChefMesh,
  buildFallbackPetMesh,
  CONVEYOR_TOP_Y,
  COUNTER_TOP_Y,
  FLOOR_Y,
  getStationLandingY,
  getVfxScale,
  HAND_OFFSET,
  normalizeAssetTransform,
  PAN_INNER_Y,
  PLATE_TOP_Y,
  POT_INNER_Y,
  resolveAssetScaleRule,
  TABLE_TOP_Y,
  TILE_SIZE,
  WALL_HALF_TOP_Y,
  WALL_HEIGHT,
  type AssetScaleRule,
  type NormalizedTransformResult,
} from '../engine/assetScale';
import type { ContextPrompt, ProjectedBubble, RecipeStepHint, StationOverlay } from '../store/gameStore';

const DIR_ANGLE: Record<Direction, number> = {
  N: Math.PI,
  E: Math.PI / 2,
  S: 0,
  W: -Math.PI / 2,
};

interface DynamicEntity {
  group: THREE.Group;
  modelKey: string;
  modelRoot: THREE.Object3D | null;
  placeholder: THREE.Object3D | null;
  mixer: THREE.AnimationMixer | null;
  actions: {
    idle?: THREE.AnimationAction;
    walk?: THREE.AnimationAction;
    eat?: THREE.AnimationAction;
  };
  activeAnim: string;
  isChef: boolean;
  heldGroup: THREE.Group;
  heldKey: string;
  targetX: number;
  targetZ: number;
  targetRotY: number;
  walkPhase: number;
  entityTopY: number;
  footprintWidth: number;
  disposed: boolean;
}

interface StationMeshEntry {
  group: THREE.Group;
  sig: string;
  itemGroup: THREE.Group;
  itemKey: string;
  itemGen: number;
  topBaseY: number;
  disposed: boolean;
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
  onStationOverlaysUpdate?: (overlays: StationOverlay[]) => void;
  onContextPromptUpdate?: (prompt: ContextPrompt | null) => void;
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
  private tutorialGuide: TutorialGuide3D;
  private callbacks: BistroSceneCallbacks;

  private floorGroup = new THREE.Group();
  private stationGroup = new THREE.Group();
  private entityGroup = new THREE.Group();
  private fxGroup = new THREE.Group();

  private stationMeshes = new Map<string, StationMeshEntry>();
  private chefEntities = new Map<string, DynamicEntity>();
  private customerEntities = new Map<string, DynamicEntity>();
  private floorItemMeshes = new Map<string, { group: THREE.Group; disposed: boolean }>();
  private thrownMeshes = new Map<string, { group: THREE.Group; disposed: boolean }>();

  // Instanced blob shadows (zero GC)
  private shadowMesh: THREE.InstancedMesh;
  private shadowMat = new THREE.Matrix4();
  private shadowPos = new THREE.Vector3();
  private shadowQuat = new THREE.Quaternion();
  private shadowScale = new THREE.Vector3(0.45, 1, 0.45);

  // Diegetic indicators
  private focusRing: THREE.Mesh;
  private catchRing: THREE.Mesh;
  private catchRingMat: THREE.MeshBasicMaterial;
  private arcDotMat: THREE.MeshBasicMaterial;
  private arcDots: THREE.Mesh[] = [];
  private dayOneArrow: THREE.Mesh;
  private coinPool: CoinParticle[] = [];
  private stationMatCache = new Map<string, THREE.MeshStandardMaterial>();
  private chefFootRingGeo = new THREE.RingGeometry(0.32, 0.4, 20);
  private chefFootRingMatP1 = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65, side: THREE.DoubleSide });
  private chefFootRingMatP2 = new THREE.MeshBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.65, side: THREE.DoubleSide });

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
  private currentFps = 60;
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
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1a2232);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;

    this.camera = new THREE.PerspectiveCamera(
      38,
      (canvas.clientWidth || window.innerWidth) / Math.max(1, canvas.clientHeight || window.innerHeight),
      0.5,
      90
    );

    // Bright even Light Rig for high-contrast food & crisp characters on cool dark surfaces
    this.hemiLight = new THREE.HemisphereLight(0xeef6ff, 0x5b687a, 1.2);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff8ee, 1.45);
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

    this.fillLight = new THREE.DirectionalLight(0xd9ecff, 0.5);
    this.fillLight.position.set(-10, 10, -8);
    this.scene.add(this.fillLight);

    this.scene.add(this.floorGroup, this.stationGroup, this.entityGroup, this.fxGroup);

    // Blob shadow InstancedMesh
    const shadowGeo = new THREE.CircleGeometry(1, 14);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMatBasic = new THREE.MeshBasicMaterial({
      color: 0x090d16,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });
    this.shadowMesh = new THREE.InstancedMesh(shadowGeo, shadowMatBasic, MAX_BLOB_SHADOWS);
    this.shadowMesh.frustumCulled = false;
    this.shadowMesh.renderOrder = 0;
    this.shadowMesh.count = 0;
    this.fxGroup.add(this.shadowMesh);

    // Nearest-station glow highlight ring
    this.ringGeo.rotateX(-Math.PI / 2);
    this.chefFootRingGeo.rotateX(-Math.PI / 2);
    this.focusRing = new THREE.Mesh(
      this.ringGeo,
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
    );
    this.focusRing.visible = false;
    this.fxGroup.add(this.focusRing);

    // Parabolic throw catch/landing ring
    this.catchRingMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.88, side: THREE.DoubleSide });
    this.catchRing = new THREE.Mesh(this.ringGeo, this.catchRingMat);
    this.catchRing.visible = false;
    this.fxGroup.add(this.catchRing);

    // Parabolic dotted arc preview
    this.arcDotMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 });
    for (let i = 0; i < ARC_DOTS; i++) {
      const m = new THREE.Mesh(this.dotGeo, this.arcDotMat);
      m.visible = false;
      this.arcDots.push(m);
      this.fxGroup.add(m);
    }

    // Day-1 animated arrow guide
    this.arrowGeo.rotateX(Math.PI);
    this.dayOneArrow = new THREE.Mesh(
      this.arrowGeo,
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.45, roughness: 0.35 })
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
    this.tutorialGuide = new TutorialGuide3D(this.scene);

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
        'models/food/cooking_knife_chopping.glb',
        'models/food/frying_pan.glb',
        'models/food/pot_stew.glb',
        'models/food/steamer.glb',
        'models/food/barrel.glb',
        'models/food/plate.glb',
        'models/food/plate_broken.glb',
        'models/food/mug.glb',
        'models/characters/character_worker.glb',
        'models/characters/character_female_a.glb',
        'models/characters/character_male_a.glb',
        'models/pets/animal_cat.glb',
        'models/pets/animal_dog.glb',
        'models/pets/animal_bunny.glb',
        'models/pets/animal_fox.glb',
        'models/pets/animal_panda.glb',
      ]),
    ]);
    if (this.snapshot) {
      this.syncStations(this.snapshot.stations);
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
    // Crisp matte cool-slate checkered floor for high food & pet contrast
    const geo = new THREE.BoxGeometry(1, 0.12, 1);
    const matA = new THREE.MeshStandardMaterial({ color: 0x253042, roughness: 0.9, metalness: 0.0 });
    const matB = new THREE.MeshStandardMaterial({ color: 0x2e3b50, roughness: 0.9, metalness: 0.0 });
    const matDoor = new THREE.MeshStandardMaterial({ color: 0x1f4e52, roughness: 0.88, metalness: 0.0 });
    const matGap = new THREE.MeshStandardMaterial({ color: 0x171f2e, roughness: 0.92, metalness: 0.0 });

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
      entry.disposed = true;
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
        if (entry) {
          entry.disposed = true;
          this.stationGroup.remove(entry.group);
        }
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
        entry.itemGen++;
        const gen = entry.itemGen;
        const targetEntry = entry;
        if (st.item) {
          this.attachModelAsync(
            entry.itemGroup,
            getItemGlb(st.item),
            entry.topBaseY,
            0,
            0,
            () => targetEntry.disposed || targetEntry.itemGen !== gen
          );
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

      // Live fire & smoke VFX (gentle simmering steam instead of red alarm in Easy mode)
      const isEasyMode = this.snapshot?.difficulty === 'easy';
      if (st.onFire && Math.random() < 0.08) {
        this.vfx.spawn(
          'ground_flames',
          st.x + 0.5,
          COUNTER_TOP_Y + 0.08 * TILE_SIZE,
          st.y + 0.5,
          getVfxScale('ground_flames', TILE_SIZE),
          0.12,
          0.65
        );
      } else if (st.overheatAlert && Math.random() < 0.06) {
        const fxId = isEasyMode ? 'quench_steam' : 'alarm_beacon';
        this.vfx.spawn(
          fxId,
          st.x + 0.5,
          COUNTER_TOP_Y + (isEasyMode ? 0.35 : 0.65) * TILE_SIZE,
          st.y + 0.5,
          getVfxScale(fxId, TILE_SIZE),
          isEasyMode ? 0.25 : 0.15,
          0.55
        );
      }
    }

    for (const [id, entry] of this.stationMeshes.entries()) {
      if (!alive.has(id)) {
        entry.disposed = true;
        this.stationGroup.remove(entry.group);
        this.stationMeshes.delete(id);
      }
    }
  }

  private getStationMat(color: number, roughness = 0.78, metalness = 0.04): THREE.MeshStandardMaterial {
    const key = `${color}_${roughness}_${metalness}`;
    let mat = this.stationMatCache.get(key);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
      this.stationMatCache.set(key, mat);
    }
    return mat;
  }

  private createStationMesh(st: Station): Omit<StationMeshEntry, 'sig'> {
    const group = new THREE.Group();
    const itemGroup = new THREE.Group();
    group.add(itemGroup);
    const entryRef = { disposed: false };
    let topBaseY = COUNTER_TOP_Y;

    const addBox = (w: number, h: number, d: number, color: number, y: number, roughness = 0.78, metalness = 0.04) => {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        this.getStationMat(color, roughness, metalness)
      );
      mesh.position.y = y;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    };

    const addRim = (topY: number, topColor = 0x475569, rimColor = 0x64748b, accentColor?: number) => {
      addBox(0.98 * TILE_SIZE, 0.04 * TILE_SIZE, 0.98 * TILE_SIZE, rimColor, topY - 0.02 * TILE_SIZE, 0.72, 0.05);
      addBox(0.9 * TILE_SIZE, 0.04 * TILE_SIZE, 0.9 * TILE_SIZE, topColor, topY - 0.012 * TILE_SIZE, 0.78, 0.02);
      if (accentColor !== undefined) {
        addBox(0.98 * TILE_SIZE, 0.035 * TILE_SIZE, 0.08 * TILE_SIZE, accentColor, topY - 0.065 * TILE_SIZE, 0.55, 0.08);
      }
    };

    const addCounterBase = (bodyColor: number, accentColor?: number, roughness = 0.78, metalness = 0.04) => {
      const bodyH = COUNTER_TOP_Y - 0.04 * TILE_SIZE;
      addBox(0.94 * TILE_SIZE, bodyH, 0.94 * TILE_SIZE, bodyColor, bodyH / 2, roughness, metalness);
      addRim(COUNTER_TOP_Y, 0x475569, 0x64748b, accentColor);
    };

    const versusAccent =
      this.snapshot?.mode === 'versus' ? (st.side === 0 ? 0x38bdf8 : 0xa78bfa) : undefined;

    const attach = (relPath: string, yOffset: number, xOffset = 0, zOffset = 0) => {
      this.attachModelAsync(group, relPath, yOffset, xOffset, zOffset, () => entryRef.disposed);
    };

    switch (st.type) {
      case 'wall':
        addBox(0.98 * TILE_SIZE, WALL_HEIGHT - 0.05 * TILE_SIZE, 0.98 * TILE_SIZE, 0x222c40, (WALL_HEIGHT - 0.05 * TILE_SIZE) / 2, 0.85, 0.05);
        addBox(1.0 * TILE_SIZE, 0.05 * TILE_SIZE, 1.0 * TILE_SIZE, 0x334155, WALL_HEIGHT - 0.025 * TILE_SIZE, 0.8, 0.05);
        if (versusAccent !== undefined) {
          addBox(0.99 * TILE_SIZE, 0.04 * TILE_SIZE, 0.08 * TILE_SIZE, versusAccent, WALL_HEIGHT - 0.07 * TILE_SIZE, 0.55, 0.08);
        }
        if (st.decor === 'awning') {
          attach('models/commercial/detail_awning_wide.glb', WALL_HEIGHT);
        } else if (st.decor === 'planter') {
          attach('models/suburban/planter.glb', WALL_HEIGHT);
        } else if (st.decor === 'parasol_a') {
          attach('models/commercial/detail_parasol_a.glb', WALL_HEIGHT);
        }
        break;
      case 'wall_half':
        addBox(0.96 * TILE_SIZE, WALL_HALF_TOP_Y - 0.04 * TILE_SIZE, 0.96 * TILE_SIZE, 0x334155, (WALL_HALF_TOP_Y - 0.04 * TILE_SIZE) / 2);
        addRim(WALL_HALF_TOP_Y, 0x475569, 0x64748b, versusAccent);
        topBaseY = WALL_HALF_TOP_Y;
        break;
      case 'crate':
        attach('models/platformer/crate.glb', FLOOR_Y);
        if (st.ingredientId) {
          attach(getItemGlb({ id: 'icon', itemId: st.ingredientId, state: 'raw' }), COUNTER_TOP_Y);
        }
        break;
      case 'cutting_board':
      case 'cutting_pro':
        addCounterBase(st.type === 'cutting_pro' ? 0x334155 : 0x3b475c, st.type === 'cutting_pro' ? 0x38bdf8 : versusAccent);
        attach(
          st.type === 'cutting_pro' ? 'models/food/cutting_board_japanese.glb' : 'models/food/cutting_board.glb',
          COUNTER_TOP_Y
        );
        attach('models/food/cooking_knife_chopping.glb', BOARD_TOP_Y, 0.22 * TILE_SIZE, -0.18 * TILE_SIZE);
        topBaseY = BOARD_TOP_Y;
        break;
      case 'stove_pan':
      case 'stove_pot':
      case 'stove_steamer':
      case 'stove_fast': {
        addCounterBase(st.type === 'stove_fast' ? 0x3b475c : 0x334155, st.type === 'stove_fast' ? 0x38bdf8 : versusAccent, 0.72, 0.12);
        const app = getStoveAppliance(st);
        const appGlb =
          app === 'pot' ? 'models/food/pot_stew.glb' : app === 'steamer' ? 'models/food/steamer.glb' : 'models/food/frying_pan.glb';
        attach(appGlb, COUNTER_TOP_Y);
        topBaseY = app === 'pan' ? PAN_INNER_Y : POT_INNER_Y;
        break;
      }
      case 'counter':
        addCounterBase(0x3b475c, versusAccent);
        topBaseY = COUNTER_TOP_Y;
        break;
      case 'plate_rack':
        attach('models/platformer/crate_item.glb', FLOOR_Y);
        attach('models/food/plate.glb', COUNTER_TOP_Y);
        topBaseY = PLATE_TOP_Y;
        break;
      case 'sink':
      case 'sink_pressure': {
        const bodyH = COUNTER_TOP_Y - 0.04 * TILE_SIZE;
        addBox(0.94 * TILE_SIZE, bodyH, 0.94 * TILE_SIZE, st.type === 'sink_pressure' ? 0x334e68 : 0x3b475c, bodyH / 2);
        addBox(0.96 * TILE_SIZE, 0.04 * TILE_SIZE, 0.96 * TILE_SIZE, 0x64748b, COUNTER_TOP_Y - 0.02 * TILE_SIZE, 0.7, 0.08);
        addBox(0.7 * TILE_SIZE, 0.05 * TILE_SIZE, 0.62 * TILE_SIZE, 0x38bdf8, COUNTER_TOP_Y - 0.015 * TILE_SIZE, 0.25, 0.1);
        topBaseY = COUNTER_TOP_Y;
        break;
      }
      case 'trash':
        addBox(0.78 * TILE_SIZE, 0.14 * TILE_SIZE, 0.78 * TILE_SIZE, 0x222c40, 0.07 * TILE_SIZE, 0.85, 0.05);
        attach('models/food/barrel.glb', 0.14 * TILE_SIZE);
        topBaseY = COUNTER_TOP_Y;
        break;
      case 'dining_table': {
        const pedH = 0.476 * TILE_SIZE;
        addBox(0.72 * TILE_SIZE, pedH, 0.5 * TILE_SIZE, 0x283548, pedH / 2, 0.82, 0.05);
        attach('models/dungeon/table.glb', pedH);
        attach('models/dungeon/chair.glb', FLOOR_Y, 0, 0.56 * TILE_SIZE);
        topBaseY = TABLE_TOP_Y;
        break;
      }
      case 'water_dispenser':
        attach('models/platformer/crate_item.glb', FLOOR_Y);
        attach('models/food/mug.glb', COUNTER_TOP_Y);
        topBaseY = COUNTER_TOP_Y;
        break;
      case 'conveyor': {
        const pedH = 0.517 * TILE_SIZE;
        addBox(0.94 * TILE_SIZE, pedH, 0.94 * TILE_SIZE, 0x253042, pedH / 2, 0.82, 0.08);
        attach('models/platformer/conveyor_belt.glb', pedH);
        // Animated directional arrow indicator
        const arrowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
        const arrowMesh = new THREE.Mesh(new THREE.ConeGeometry(0.14 * TILE_SIZE, 0.28 * TILE_SIZE, 4), arrowMat);
        arrowMesh.rotation.x = Math.PI / 2;
        arrowMesh.position.set(0, CONVEYOR_TOP_Y + 0.02 * TILE_SIZE, 0.1 * TILE_SIZE);
        arrowMesh.name = 'conveyor_arrow';
        group.add(arrowMesh);
        topBaseY = CONVEYOR_TOP_Y;
        break;
      }
      default:
        addCounterBase(0x3b475c);
        topBaseY = COUNTER_TOP_Y;
        break;
    }

    const result: Omit<StationMeshEntry, 'sig'> = {
      group,
      itemGroup,
      itemKey: '',
      itemGen: 0,
      topBaseY,
      disposed: false,
    };
    Object.defineProperty(entryRef, 'disposed', { get: () => result.disposed });
    return result;
  }

  private attachModelAsync(
    parent: THREE.Group,
    relPath: string,
    yOffset: number,
    xOffset = 0,
    zOffset = 0,
    isCancelled?: () => boolean,
    ruleOverride?: AssetScaleRule,
    onApplied?: (result: NormalizedTransformResult) => void
  ): void {
    const applyClone = () => {
      if (isCancelled?.()) return;
      const cloned = this.assetLoader.getCachedClone(relPath);
      if (!cloned) return;
      const rule = ruleOverride ?? resolveAssetScaleRule(relPath);
      const norm = normalizeAssetTransform(cloned.root, rule, TILE_SIZE, yOffset);
      cloned.root.position.x += xOffset;
      cloned.root.position.z += zOffset;
      parent.add(cloned.root);
      onApplied?.(norm);
    };

    if (this.assetLoader.hasCached(relPath)) {
      applyClone();
      return;
    }
    void this.assetLoader.load(relPath).then(applyClone);
  }

  private syncChefs(chefs: Chef[]): void {
    const alive = new Set<string>();
    for (const c of chefs) {
      alive.add(c.id);
      let ent = this.chefEntities.get(c.id);
      if (!ent || ent.modelKey !== c.skin) {
        if (ent) {
          this.disposeEntity(ent);
          this.entityGroup.remove(ent.group);
        }
        ent = this.createDynamicEntity(c.skin, c.x, c.y, true, false, c.index === 1);
        this.chefEntities.set(c.id, ent);
      }
      ent.targetX = c.x;
      ent.targetZ = c.y;
      ent.targetRotY = Math.atan2(Math.cos(c.angle), Math.sin(c.angle));

      const heldKey = c.held ? `${c.held.itemId}_${c.held.state}` : '';
      if (heldKey !== ent.heldKey) {
        ent.heldGroup.clear();
        ent.heldKey = heldKey;
        const targetEnt = ent;
        const expectedKey = heldKey;
        if (c.held) {
          this.attachModelAsync(
            ent.heldGroup,
            getItemGlb(c.held),
            HAND_OFFSET.y,
            HAND_OFFSET.x,
            HAND_OFFSET.z,
            () => targetEnt.disposed || targetEnt.heldKey !== expectedKey
          );
        }
      }
    }
    for (const [id, ent] of this.chefEntities.entries()) {
      if (!alive.has(id)) {
        this.disposeEntity(ent);
        this.entityGroup.remove(ent.group);
        this.chefEntities.delete(id);
      }
    }
  }

  private syncCustomers(customers: SimSnapshot['customers']): void {
    const alive = new Set<string>();
    for (const cu of customers) {
      alive.add(cu.id);
      let ent = this.customerEntities.get(cu.id);
      if (!ent) {
        ent = this.createDynamicEntity(cu.petModel, cu.x, cu.y, false, cu.isVip, false);
        this.customerEntities.set(cu.id, ent);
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
      let entry = this.floorItemMeshes.get(fi.id);
      if (!entry) {
        const g = new THREE.Group();
        entry = { group: g, disposed: false };
        const ref = entry;
        this.attachModelAsync(g, getItemGlb(fi.item), FLOOR_Y + 0.03 * TILE_SIZE, 0, 0, () => ref.disposed);
        this.floorItemMeshes.set(fi.id, entry);
        this.entityGroup.add(g);
      }
      entry.group.position.set(fi.x, 0, fi.y);
    }
    for (const [id, entry] of this.floorItemMeshes.entries()) {
      if (!floorAlive.has(id)) {
        entry.disposed = true;
        this.entityGroup.remove(entry.group);
        this.floorItemMeshes.delete(id);
      }
    }

    const thrownAlive = new Set<string>();
    for (const th of snap.thrownItems) {
      thrownAlive.add(th.id);
      let entry = this.thrownMeshes.get(th.id);
      if (!entry) {
        const g = new THREE.Group();
        entry = { group: g, disposed: false };
        const ref = entry;
        this.attachModelAsync(g, getItemGlb(th.item), 0, 0, 0, () => ref.disposed);
        this.thrownMeshes.set(th.id, entry);
        this.entityGroup.add(g);
      }
      const x = th.startX + (th.targetX - th.startX) * th.t;
      const z = th.startY + (th.targetY - th.startY) * th.t;
      const landStation = this.cachedStationMap.get(tileKey(Math.floor(th.targetX), Math.floor(th.targetY)));
      const endY = getStationLandingY(landStation, TILE_SIZE);
      const startY = HAND_OFFSET.y;
      const y = startY + (endY - startY) * th.t + Math.sin(th.t * Math.PI) * th.height;
      entry.group.position.set(x, y, z);
    }
    for (const [id, entry] of this.thrownMeshes.entries()) {
      if (!thrownAlive.has(id)) {
        entry.disposed = true;
        this.entityGroup.remove(entry.group);
        this.thrownMeshes.delete(id);
      }
    }
  }

  private createDynamicEntity(
    modelKey: string,
    x: number,
    z: number,
    isChef: boolean,
    isVip: boolean,
    altColor: boolean
  ): DynamicEntity {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    const heldGroup = new THREE.Group();
    group.add(heldGroup);
    // Always add to entityGroup immediately BEFORE checking/attaching GLB
    this.entityGroup.add(group);

    if (isChef) {
      const footRing = new THREE.Mesh(
        this.chefFootRingGeo,
        altColor ? this.chefFootRingMatP2 : this.chefFootRingMatP1
      );
      footRing.position.y = 0.025;
      group.add(footRing);
    }

    const placeholder = isChef
      ? buildFallbackChefMesh(altColor, TILE_SIZE)
      : buildFallbackPetMesh(isVip, TILE_SIZE);
    group.add(placeholder);

    const ent: DynamicEntity = {
      group,
      modelKey,
      modelRoot: null,
      placeholder,
      mixer: null,
      actions: {},
      activeAnim: '',
      isChef,
      heldGroup,
      heldKey: '',
      targetX: x,
      targetZ: z,
      targetRotY: 0,
      walkPhase: 0,
      entityTopY: (isChef ? 1.14 : isVip ? 1.06 : 0.85) * TILE_SIZE,
      footprintWidth: (isChef ? 0.56 : isVip ? 0.72 : 0.58) * TILE_SIZE,
      disposed: false,
    };

    const apply = () => {
      if (ent.disposed) return;
      const cloned = this.assetLoader.getCachedClone(modelKey);
      if (!cloned) return;
      if (ent.placeholder) {
        group.remove(ent.placeholder);
        ent.placeholder = null;
      }
      if (ent.modelRoot) {
        group.remove(ent.modelRoot);
        ent.modelRoot = null;
      }
      const norm = normalizeAssetTransform(
        cloned.root,
        resolveAssetScaleRule(modelKey),
        TILE_SIZE,
        FLOOR_Y
      );
      ent.entityTopY = norm.maxY;
      ent.footprintWidth = norm.footprint;
      group.add(cloned.root);
      ent.modelRoot = cloned.root;

      if (cloned.animations.length > 0) {
        const mixer = new THREE.AnimationMixer(cloned.root);
        const findClip = (name: string) =>
          cloned.animations.find((a) => a.name.toLowerCase().includes(name));
        const idleClip = findClip('idle') ?? findClip('static') ?? cloned.animations[0];
        const walkClip = findClip('walk') ?? findClip('run') ?? findClip('sprint');
        const eatClip = findClip('eat');
        if (idleClip) ent.actions.idle = mixer.clipAction(idleClip);
        if (walkClip) ent.actions.walk = mixer.clipAction(walkClip);
        if (eatClip) ent.actions.eat = mixer.clipAction(eatClip);
        if (ent.actions.idle) {
          ent.actions.idle.play();
          ent.activeAnim = 'idle';
        }
        ent.mixer = mixer;
      }
    };

    if (this.assetLoader.hasCached(modelKey)) {
      apply();
    } else {
      void this.assetLoader.load(modelKey).then(apply);
    }
    return ent;
  }

  private setEntityAnim(ent: DynamicEntity, desired: 'idle' | 'walk' | 'eat'): void {
    if (!ent.mixer || ent.activeAnim === desired) return;
    const nextAction = ent.actions[desired] ?? ent.actions.idle;
    if (!nextAction) return;
    const prevAction = ent.actions[ent.activeAnim as 'idle' | 'walk' | 'eat'];
    nextAction.reset().fadeIn(0.14).play();
    if (prevAction && prevAction !== nextAction) {
      prevAction.fadeOut(0.14);
    }
    ent.activeAnim = desired;
  }

  private lerpAngle(current: number, target: number, t: number): number {
    let diff = (target - current) % (Math.PI * 2);
    if (diff > Math.PI) diff -= Math.PI * 2;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * t;
  }

  private handleEvents(events: SimEvent[]): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'chop':
          this.vfx.spawn('chop_chips', ev.x, BOARD_TOP_Y + 0.1 * TILE_SIZE, ev.y, getVfxScale('chop_chips', TILE_SIZE), 0.3);
          break;
        case 'cook_done':
          this.vfx.spawn('craft_complete', ev.x, COUNTER_TOP_Y + 0.25 * TILE_SIZE, ev.y, getVfxScale('craft_complete', TILE_SIZE), 0.35);
          break;
        case 'burn':
          this.vfx.spawn('craft_fail', ev.x, COUNTER_TOP_Y + 0.25 * TILE_SIZE, ev.y, getVfxScale('craft_fail', TILE_SIZE), 0.4);
          break;
        case 'fire_start':
        case 'fire_spread':
          this.vfx.spawn('ground_flames', ev.x, COUNTER_TOP_Y + 0.1 * TILE_SIZE, ev.y, getVfxScale('ground_flames', TILE_SIZE), 0.15, 0.9);
          break;
        case 'fire_extinguish':
          this.vfx.spawn('water_splash', ev.x, COUNTER_TOP_Y + 0.1 * TILE_SIZE, ev.y, getVfxScale('water_splash', TILE_SIZE), 0.25);
          this.vfx.spawn('quench_steam', ev.x, COUNTER_TOP_Y + 0.3 * TILE_SIZE, ev.y, getVfxScale('quench_steam', TILE_SIZE), 0.4);
          break;
        case 'serve':
          this.vfx.spawn('emote_happy', ev.x, TABLE_TOP_Y + 0.72 * TILE_SIZE, ev.y, getVfxScale('emote_happy', TILE_SIZE), 0.45);
          this.vfx.spawn('coin_pickup', ev.x, TABLE_TOP_Y + 0.56 * TILE_SIZE, ev.y, getVfxScale('coin_pickup', TILE_SIZE), 0.6);
          break;
        case 'combo':
          this.spawnCoinFountain(ev.x, 1.2 * TILE_SIZE, ev.y, 10);
          this.vfx.spawn('firework_burst', ev.x, 1.8 * TILE_SIZE, ev.y, getVfxScale('firework_burst', TILE_SIZE), 0.2);
          break;
        case 'dash':
          this.vfx.spawn('dash_dust', ev.x, 0.22 * TILE_SIZE, ev.y, getVfxScale('dash_dust', TILE_SIZE), 0.1);
          break;
        case 'sabotage':
          this.vfx.spawn('fire_nova', ev.x, COUNTER_TOP_Y + 0.2 * TILE_SIZE, ev.y, getVfxScale('fire_nova', TILE_SIZE), 0.1);
          break;
        case 'customer_angry':
          this.vfx.spawn('emote_anger', ev.x, 1.4 * TILE_SIZE, ev.y, getVfxScale('emote_anger', TILE_SIZE), 0.2);
          break;
        case 'customer_leave':
          this.vfx.spawn('emote_alert', ev.x, 1.4 * TILE_SIZE, ev.y, getVfxScale('emote_alert', TILE_SIZE), 0.35);
          break;
        case 'tutorial_step_done':
          this.vfx.spawn('craft_complete', ev.x, 1.3 * TILE_SIZE, ev.y, getVfxScale('craft_complete', TILE_SIZE), 0.35);
          break;
        case 'tutorial_complete':
          this.vfx.spawn('holy_nova', ev.x, 1.5 * TILE_SIZE, ev.y, getVfxScale('holy_nova', TILE_SIZE), 0.1);
          this.vfx.spawn('firework_burst', ev.x, 1.9 * TILE_SIZE, ev.y, getVfxScale('firework_burst', TILE_SIZE), 0.2);
          this.spawnCoinFountain(ev.x, 1.8 * TILE_SIZE, ev.y, 18);
          break;
        case 'victory':
          this.vfx.spawn('holy_nova', ev.x, 1.5 * TILE_SIZE, ev.y, getVfxScale('holy_nova', TILE_SIZE), 0.1);
          this.spawnCoinFountain(ev.x, 1.8 * TILE_SIZE, ev.y, 18);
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
        this.currentFps = Math.round(fps);
        if (fps < 42 && this.qualityLevel === 'high') {
          this.qualityLevel = 'low';
          this.renderer.setPixelRatio(1);
          this.renderer.shadowMap.enabled = false;
        }
        this.fpsSamples = 0;
        this.fpsTimer = 0;
      }

      // Dynamic Day Lighting shift (gentle warmth only so cool slate floor never turns muddy)
      if (this.snapshot && this.snapshot.phase === 'day') {
        const progress = 1 - this.snapshot.dayTimeRemaining / Math.max(1, this.snapshot.dayDuration);
        if (progress < 0.6) {
          this.tmpColorA.setHex(0xfff8ee);
          this.tmpColorB.setHex(0xfdf4e7);
          this.sunLight.color.lerpColors(this.tmpColorA, this.tmpColorB, progress / 0.6);
          this.sunLight.intensity = 1.45;
        } else {
          this.tmpColorA.setHex(0xfdf4e7);
          this.tmpColorB.setHex(0xfae6cf);
          this.sunLight.color.lerpColors(this.tmpColorA, this.tmpColorB, (progress - 0.6) / 0.4);
          this.sunLight.intensity = 1.38;
        }
      } else if (this.snapshot && this.snapshot.phase === 'night') {
        this.sunLight.color.setHex(0xdcebff);
        this.sunLight.intensity = 1.3;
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
          ent.group.rotation.y = this.lerpAngle(ent.group.rotation.y, ent.targetRotY, lerpFactor);
          if (ent.mixer) ent.mixer.update(dt);

          const speed = Math.hypot(c.vx, c.vy);
          this.setEntityAnim(ent, speed > 0.2 ? 'walk' : 'idle');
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
            const r = THREE.MathUtils.clamp(ent.footprintWidth * 0.42, 0.28 * TILE_SIZE, 0.52 * TILE_SIZE);
            this.shadowPos.set(ent.group.position.x, 0.015, ent.group.position.z);
            this.shadowScale.set(r, 1, r);
            this.shadowMat.compose(this.shadowPos, this.shadowQuat, this.shadowScale);
            this.shadowMesh.setMatrixAt(shadowIdx++, this.shadowMat);
          }
        }

        for (const cu of this.snapshot.customers) {
          const ent = this.customerEntities.get(cu.id);
          if (!ent) continue;
          const urgentShake =
            cu.state === 'seated' &&
            cu.patience < 15 &&
            this.snapshot.difficulty !== 'easy' &&
            this.snapshot.mode !== 'tutorial'
              ? Math.sin(this.animTime * 28) * 0.025
              : 0;
          ent.group.position.x += (ent.targetX + urgentShake - ent.group.position.x) * lerpFactor;
          ent.group.position.z += (ent.targetZ - ent.group.position.z) * lerpFactor;
          ent.group.rotation.y = this.lerpAngle(ent.group.rotation.y, ent.targetRotY, lerpFactor);
          if (ent.mixer) ent.mixer.update(dt);
          if (cu.state === 'eating') this.setEntityAnim(ent, 'eat');
          else if (cu.state === 'entering' || cu.state === 'leaving_happy' || cu.state === 'leaving_angry') {
            this.setEntityAnim(ent, 'walk');
          } else {
            this.setEntityAnim(ent, 'idle');
          }
          if (shadowIdx < MAX_BLOB_SHADOWS) {
            const r = THREE.MathUtils.clamp(ent.footprintWidth * 0.42, 0.28 * TILE_SIZE, 0.52 * TILE_SIZE);
            this.shadowPos.set(ent.group.position.x, 0.015, ent.group.position.z);
            this.shadowScale.set(r, 1, r);
            this.shadowMat.compose(this.shadowPos, this.shadowQuat, this.shadowScale);
            this.shadowMesh.setMatrixAt(shadowIdx++, this.shadowMat);
          }
        }

        // Diegetic nearest-station glow ring + smart throw lock arc (computeThrowTarget)
        const activeChef = this.snapshot.chefs[this.activeChefIndex];
        const interactRange = getInteractRange(this.snapshot.difficulty, this.snapshot.mode);
        let nearStation: Station | null = null;
        if (this.snapshot.phase === 'day' && activeChef) {
          nearStation = findBestInteractStation(activeChef, this.cachedStationMap, interactRange);
          if (nearStation) {
            this.focusRing.visible = true;
            this.focusRing.position.set(nearStation.x + 0.5, 0.05, nearStation.y + 0.5);
            const s = 1 + Math.sin(this.animTime * 8) * 0.05;
            this.focusRing.scale.set(s, s, 1);
          } else {
            this.focusRing.visible = false;
          }

          // Smart parabolic throw preview when holding throwable item
          const canThrow = isThrowableItem(activeChef.held);
          if (canThrow) {
            const coneDeg =
              this.snapshot.difficulty === 'easy' || this.snapshot.mode === 'tutorial'
                ? THROW_CONE_DEG_EASY
                : THROW_CONE_DEG_NORMAL;
            const targetRes = computeThrowTarget(
              activeChef,
              this.snapshot.stations,
              this.cachedStationMap,
              this.snapshot.chefs,
              { coneDeg, item: activeChef.held }
            );
            const tx = targetRes.targetX;
            const tz = targetRes.targetY;
            const landStation =
              (targetRes.targetId
                ? this.snapshot.stations.find((s) => s.id === targetRes.targetId)
                : undefined) ?? this.cachedStationMap.get(tileKey(Math.floor(tx), Math.floor(tz)));
            const previewColor =
              targetRes.kind === 'teammate'
                ? 0xfde047
                : targetRes.kind === 'station'
                ? 0x2dd4bf
                : 0x38bdf8;
            const startY = HAND_OFFSET.y;
            const endY = targetRes.kind === 'teammate' ? HAND_OFFSET.y : getStationLandingY(landStation, TILE_SIZE);
            this.catchRingMat.color.setHex(previewColor);
            this.arcDotMat.color.setHex(previewColor);
            this.catchRing.visible = targetRes.valid;
            this.catchRing.position.set(tx, endY + 0.03 * TILE_SIZE, tz);
            const isAimStep = this.snapshot.tutorial?.stepId === 'aim_throw';
            const ringScale = isAimStep ? 1.12 + Math.sin(this.animTime * 10) * 0.14 : 1.0;
            this.catchRing.scale.set(ringScale, ringScale, 1);
            for (let i = 0; i < ARC_DOTS; i++) {
              const t = (i + 1) / (ARC_DOTS + 1);
              const dot = this.arcDots[i];
              dot.visible = targetRes.valid;
              dot.position.set(
                activeChef.x + (tx - activeChef.x) * t,
                startY + (endY - startY) * t + Math.sin(t * Math.PI) * 1.25 * TILE_SIZE,
                activeChef.y + (tz - activeChef.y) * t
              );
            }
          } else {
            this.catchRing.visible = false;
            for (let i = 0; i < ARC_DOTS; i++) this.arcDots[i].visible = false;
          }

          // Day-1 10-second animated visual arrow guide (skipped in Day 0 tutorial which has TutorialGuide3D)
          const elapsedDay = this.snapshot.dayDuration - this.snapshot.dayTimeRemaining;
          if (this.snapshot.mode !== 'tutorial' && this.snapshot.day === 1 && elapsedDay < 10 && !activeChef.held) {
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

        // Tutorial 3D guide update (zero allocation)
        this.tutorialGuide.update(this.snapshot, this.animTime, this.cachedStationMap);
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

      // Project customer order bubbles & station overlays (throttled ~20 Hz to save React re-renders)
      this.bubbleThrottle += dt;
      if (this.bubbleThrottle >= 0.05 && this.snapshot) {
        this.bubbleThrottle = 0;
        const w = this.canvas.clientWidth || window.innerWidth;
        const h = this.canvas.clientHeight || window.innerHeight;
        const out: ProjectedBubble[] = [];
        for (const cu of this.snapshot.customers) {
          if (cu.state !== 'seated') continue;
          const ent = this.customerEntities.get(cu.id);
          const bubbleY = (ent?.entityTopY ?? (cu.isVip ? 1.06 : 0.85) * TILE_SIZE) + 0.34 * TILE_SIZE;
          this.tmpVec2.set(cu.x, bubbleY, cu.y).project(this.camera);
          const sx = (this.tmpVec2.x * 0.5 + 0.5) * w;
          const sy = (-this.tmpVec2.y * 0.5 + 0.5) * h;
          const dish = DISHES[cu.orderDishId];
          const maxPatience = Math.max(1, cu.maxPatience);
          const patienceRemaining = Math.max(0, cu.patience);
          const recipeSteps: RecipeStepHint[] = (dish?.ingredients ?? []).map((id) => {
            const def = INGREDIENTS[id];
            let icon = 'card_add';
            if (def?.cookTo || id.endsWith('_cooked') || id.includes('baked') || id === 'rice_ball') icon = 'fire';
            else if (def?.chopTo || id.includes('slice') || id.includes('cut') || id.includes('half') || id === 'meat_patty') icon = 'wrench';
            return { icon, label: getItemLabel(id) };
          });
          out.push({
            id: cu.id,
            screenX: sx,
            screenY: sy,
            dishId: cu.orderDishId,
            label: dish?.label ?? cu.orderDishId,
            ingredients: (dish?.ingredients ?? []).map((id) => getItemLabel(id)),
            recipeSteps,
            patienceRatio: Math.max(0, Math.min(1, patienceRemaining / maxPatience)),
            patienceRemaining,
            maxPatience,
            isVip: cu.isVip,
            frozenPatience: this.snapshot.mode === 'tutorial',
          });
        }
        this.callbacks.onBubblesUpdate(out);

        if (this.callbacks.onContextPromptUpdate) {
          const activeChef = this.snapshot.chefs[this.activeChefIndex];
          const near =
            this.snapshot.phase === 'day' && activeChef
              ? findBestInteractStation(activeChef, this.cachedStationMap, getInteractRange(this.snapshot.difficulty, this.snapshot.mode))
              : null;
          let prompt: ContextPrompt | null = null;
          if (this.snapshot.phase === 'day' && activeChef && this.snapshot.tutorial?.stepId === 'aim_throw' && isThrowableItem(activeChef.held)) {
            this.tmpVec2.set(activeChef.x, 1.55 * TILE_SIZE, activeChef.y).project(this.camera);
            prompt = {
              screenX: (this.tmpVec2.x * 0.5 + 0.5) * w,
              screenY: (-this.tmpVec2.y * 0.5 + 0.5) * h,
              keyCap: 'Q',
              label: 'Ném',
            };
          } else if (near && activeChef) {
            const label = this.getStationContextLabel(activeChef, near);
            if (label) {
              const entry = this.stationMeshes.get(near.id);
              const py = (entry?.topBaseY ?? COUNTER_TOP_Y) + 0.62 * TILE_SIZE;
              this.tmpVec2.set(near.x + 0.5, py, near.y + 0.5).project(this.camera);
              prompt = {
                screenX: (this.tmpVec2.x * 0.5 + 0.5) * w,
                screenY: (-this.tmpVec2.y * 0.5 + 0.5) * h,
                keyCap: 'E',
                label,
              };
            }
          }
          this.callbacks.onContextPromptUpdate(prompt);
        }

        if (this.callbacks.onStationOverlaysUpdate) {
          const overlays: StationOverlay[] = [];
          const isEasyMode = this.snapshot.difficulty === 'easy' || this.snapshot.mode === 'tutorial';
          for (const st of this.snapshot.stations) {
            let kind: StationOverlay['kind'] | null = null;
            let progress = 0;
            let label: string | undefined;

            if (st.onFire) {
              kind = st.progress > 0.01 ? 'extinguish' : 'fire';
              progress = st.progress > 0.01 ? Math.min(1, st.progress) : 1;
              label = st.progress > 0.01 ? 'Dập lửa' : 'CHÁY!';
            } else if (isStoveType(st.type) && st.item) {
              if (isEasyMode && st.item.state === 'cooked' && st.overheatAlert) {
                kind = 'ready';
                progress = 1;
                label = 'Chín rồi!';
              } else if (!isEasyMode && st.burnProgress > 0.15) {
                kind = 'burn';
                progress = Math.min(1, st.burnProgress);
                label = 'Sắp cháy';
              } else if (st.progress > 0.01 && st.progress < 1) {
                kind = 'cook';
                progress = Math.min(1, st.progress);
                label = 'Nấu';
              }
            } else if ((st.type === 'cutting_board' || st.type === 'cutting_pro') && st.item && st.progress > 0.01) {
              kind = 'chop';
              progress = Math.min(1, st.progress);
              label = 'Thái';
            } else if ((st.type === 'sink' || st.type === 'sink_pressure') && st.progress > 0.01) {
              kind = 'wash';
              progress = Math.min(1, st.progress);
              label = 'Rửa';
            } else if ((st.type === 'sink' || st.type === 'sink_pressure' || st.type === 'plate_rack') && st.dirtyStack > 0) {
              kind = 'dirty';
              progress = 1;
              label = `Bẩn x${st.dirtyStack}`;
            }

            if (!kind) continue;
            const entry = this.stationMeshes.get(st.id);
            const overlayY = (entry?.topBaseY ?? COUNTER_TOP_Y) + 0.48 * TILE_SIZE;
            this.tmpVec2.set(st.x + 0.5, overlayY, st.y + 0.5).project(this.camera);
            overlays.push({
              id: st.id,
              screenX: (this.tmpVec2.x * 0.5 + 0.5) * w,
              screenY: (-this.tmpVec2.y * 0.5 + 0.5) * h,
              progress,
              kind,
              label,
            });
          }
          this.callbacks.onStationOverlaysUpdate(overlays);
        }
      }
    };
    this.rafId = requestAnimationFrame(loop);
  }

  private disposeEntity(ent: DynamicEntity): void {
    ent.disposed = true;
    if (ent.mixer) {
      ent.mixer.stopAllAction();
      ent.mixer.uncacheRoot(ent.group);
      ent.mixer = null;
    }
    ent.actions = {};
    ent.modelRoot = null;
    ent.placeholder = null;
  }

  private getStationContextLabel(chef: Chef, st: Station): string | null {
    if (st.onFire) return 'Dập lửa';
    if (st.type === 'trash' && chef.held) return 'Bỏ rác';
    if (st.type === 'crate') return chef.held?.container === 'plate' ? 'Ghép dĩa' : 'Lấy';
    if (st.type === 'plate_rack') {
      if (chef.held && !chef.held.container) return 'Ghép dĩa';
      return !chef.held ? 'Lấy dĩa' : null;
    }
    if (st.type === 'sink' || st.type === 'sink_pressure') {
      if (chef.held?.itemId === 'plate_dirty') return 'Rửa';
      if (st.dirtyStack > 0) return 'Rửa';
      return 'Lấy nước';
    }
    if (st.type === 'dining_table') {
      if (st.item?.itemId === 'plate_dirty' && !chef.held) return 'Dọn dĩa';
      if (chef.held && st.seatOccupiedBy && DISHES[chef.held.itemId]) return 'Giao';
      return null;
    }
    if (st.type === 'cutting_board' || st.type === 'cutting_pro') {
      if (chef.held && !st.item && INGREDIENTS[chef.held.itemId]?.chopTo) return 'Thái';
      if (chef.held && st.item && (chef.held.container === 'plate' || st.item.container === 'plate')) return 'Ghép dĩa';
      if (!chef.held && st.item) return 'Lấy';
      return null;
    }
    if (isStoveType(st.type)) {
      if (chef.held && !st.item && INGREDIENTS[chef.held.itemId]?.cookTo) return 'Nấu';
      if (chef.held?.container === 'plate' && st.item?.state === 'cooked') return 'Ghép dĩa';
      if (!chef.held && st.item) return 'Lấy';
      return null;
    }
    if (st.type === 'counter' || st.type === 'conveyor') {
      if (chef.held && st.item && (chef.held.container === 'plate' || st.item.container === 'plate')) return 'Ghép dĩa';
      if (!chef.held && st.item) return 'Lấy';
      if (chef.held && !st.item) return 'Đặt';
    }
    return null;
  }

  public disposeMatch(): void {
    this.tutorialGuide.clear();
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
    for (const entry of this.floorItemMeshes.values()) {
      entry.disposed = true;
      this.entityGroup.remove(entry.group);
    }
    this.floorItemMeshes.clear();
    for (const entry of this.thrownMeshes.values()) {
      entry.disposed = true;
      this.entityGroup.remove(entry.group);
    }
    this.thrownMeshes.clear();
    this.vfx.clearAll();
  }

  public getDebugStats(): {
    fps: number;
    qualityLevel: 'high' | 'low';
    tileSize: number;
    heights: Record<string, number>;
  } {
    const heights = this.assetLoader.getLoadedScaleSummary();
    return {
      fps: this.currentFps,
      qualityLevel: this.qualityLevel,
      tileSize: TILE_SIZE,
      heights,
    };
  }

  public dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this.boundResize);
    this.canvas.removeEventListener('pointerdown', this.boundPointerDown);
    for (const entry of this.stationMeshes.values()) {
      entry.disposed = true;
    }
    this.stationMeshes.clear();
    this.disposeMatch();
    this.tutorialGuide.dispose();
    this.vfx.dispose();
    this.assetLoader.disposeAll();
    this.ringGeo.dispose();
    this.chefFootRingGeo.dispose();
    this.chefFootRingMatP1.dispose();
    this.chefFootRingMatP2.dispose();
    this.catchRingMat.dispose();
    this.arcDotMat.dispose();
    for (const mat of this.stationMatCache.values()) {
      mat.dispose();
    }
    this.stationMatCache.clear();
    this.dotGeo.dispose();
    this.arrowGeo.dispose();
    this.coinGeo.dispose();
    this.coinMat.dispose();
    this.envRT.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
  }
}
