import * as THREE from 'three';
import { getStoveAppliance, isStoveType, type Station } from '@pet-bistro/shared';

export const TILE_SIZE = 1.0;

export function getSurfaceHeights(tileSize = TILE_SIZE) {
  const FLOOR_Y = 0;
  const COUNTER_TOP_Y = 0.88 * tileSize;
  const WALL_HALF_TOP_Y = 0.6 * tileSize;
  const WALL_HEIGHT = 1.2 * tileSize;
  const CONVEYOR_TOP_Y = 0.86 * tileSize;
  const TABLE_TOP_Y = 0.8 * tileSize;
  const BOARD_TOP_Y = COUNTER_TOP_Y + 0.065 * tileSize;
  const PAN_INNER_Y = COUNTER_TOP_Y + 0.045 * tileSize;
  const POT_INNER_Y = COUNTER_TOP_Y + 0.26 * tileSize;
  const PLATE_THICKNESS = 0.065 * tileSize;
  const PLATE_TOP_Y = COUNTER_TOP_Y + PLATE_THICKNESS;
  const TABLE_PLATE_TOP_Y = TABLE_TOP_Y + PLATE_THICKNESS;
  const HAND_OFFSET = {
    x: 0,
    y: 0.66 * tileSize,
    z: 0.44 * tileSize,
  };
  return {
    FLOOR_Y,
    COUNTER_TOP_Y,
    WALL_HALF_TOP_Y,
    WALL_HEIGHT,
    CONVEYOR_TOP_Y,
    TABLE_TOP_Y,
    BOARD_TOP_Y,
    PAN_INNER_Y,
    POT_INNER_Y,
    PLATE_THICKNESS,
    PLATE_TOP_Y,
    TABLE_PLATE_TOP_Y,
    HAND_OFFSET,
  };
}

export const SURFACE_Y = getSurfaceHeights(TILE_SIZE);
export const {
  FLOOR_Y,
  COUNTER_TOP_Y,
  WALL_HALF_TOP_Y,
  WALL_HEIGHT,
  CONVEYOR_TOP_Y,
  TABLE_TOP_Y,
  BOARD_TOP_Y,
  PAN_INNER_Y,
  POT_INNER_Y,
  PLATE_THICKNESS,
  PLATE_TOP_Y,
  TABLE_PLATE_TOP_Y,
  HAND_OFFSET,
} = SURFACE_Y;

export type FitMode = 'height' | 'footprint' | 'maxDim' | 'box';

export type AssetScaleGroup =
  | 'floor'
  | 'structure'
  | 'conveyor'
  | 'trash'
  | 'table'
  | 'chair'
  | 'chef'
  | 'pet_normal'
  | 'pet_vip'
  | 'utensil_board'
  | 'utensil_knife'
  | 'utensil_cookware'
  | 'utensil_plate'
  | 'utensil_drinkware'
  | 'ingredient'
  | 'dish'
  | 'decor'
  | 'prop';

export interface AssetScaleRule {
  id: string;
  group: AssetScaleGroup;
  fitMode: FitMode;
  targetHeight?: number;
  targetFootprint?: number;
  targetMaxDim?: number;
  maxWidth?: number;
  clampDepth?: boolean;
  maxHeight?: number;
  alignBottom?: boolean;
  centerXZ?: boolean;
  facingOffsetY?: number;
  yEpsilon?: number;
  scaleMultiplier?: number;
}

export interface RawBounds {
  min: [number, number, number];
  max: [number, number, number];
}

export interface NormalizedTransformResult {
  ruleId: string;
  group: AssetScaleGroup;
  scale: number;
  size: [number, number, number];
  footprint: number;
  minY: number;
  maxY: number;
  center: [number, number, number];
}

const DEFAULT_CHEF_RULE: AssetScaleRule = {
  id: 'chef_default',
  group: 'chef',
  fitMode: 'height',
  targetHeight: 1.14,
  maxWidth: 0.64,
  alignBottom: true,
  centerXZ: true,
};

const DEFAULT_PET_NORMAL_RULE: AssetScaleRule = {
  id: 'pet_normal_default',
  group: 'pet_normal',
  fitMode: 'height',
  targetHeight: 0.85,
  maxWidth: 0.72,
  clampDepth: false,
  alignBottom: true,
  centerXZ: true,
};

const DEFAULT_INGREDIENT_RULE: AssetScaleRule = {
  id: 'ingredient_default',
  group: 'ingredient',
  fitMode: 'box',
  targetFootprint: 0.44,
  maxHeight: 0.42,
  alignBottom: true,
  centerXZ: true,
};

const DEFAULT_INGREDIENT_SLICE_RULE: AssetScaleRule = {
  id: 'ingredient_slice',
  group: 'ingredient',
  fitMode: 'footprint',
  targetFootprint: 0.46,
  maxHeight: 0.24,
  yEpsilon: 0.008,
  alignBottom: true,
  centerXZ: true,
};

const DEFAULT_DISH_RULE: AssetScaleRule = {
  id: 'dish_default',
  group: 'dish',
  fitMode: 'box',
  targetFootprint: 0.52,
  maxHeight: 0.46,
  alignBottom: true,
  centerXZ: true,
};

const DEFAULT_PROP_RULE: AssetScaleRule = {
  id: 'prop_default',
  group: 'prop',
  fitMode: 'maxDim',
  targetMaxDim: 0.45,
  alignBottom: true,
  centerXZ: true,
};

function normalizeRelAssetPath(relPath: string): string {
  return relPath.replace(/\\/g, '/').replace(/^\/+/, '').replace(/^assets\//, '');
}

/**
 * Single Source of Truth for every 3D asset's scale & alignment rule (in units of TILE_SIZE).
 * Exact file paths take precedence over group rules.
 */
export const ASSET_SCALE_RULES: Record<string, AssetScaleRule> = {
  // Floors
  'models/dungeon/floor.glb': {
    id: 'floor',
    group: 'floor',
    fitMode: 'footprint',
    targetFootprint: 1.0,
    alignBottom: false,
    centerXZ: true,
  },
  'models/dungeon/floor_detail.glb': {
    id: 'floor_detail',
    group: 'floor',
    fitMode: 'footprint',
    targetFootprint: 1.0,
    alignBottom: false,
    centerXZ: true,
  },

  // Walls, crates, chest
  'models/dungeon/wall.glb': {
    id: 'wall',
    group: 'structure',
    fitMode: 'box',
    targetFootprint: 0.98,
    targetHeight: 1.2,
    alignBottom: true,
    centerXZ: true,
  },
  'models/dungeon/wall_half.glb': {
    id: 'wall_half',
    group: 'structure',
    fitMode: 'box',
    targetFootprint: 0.96,
    targetHeight: 0.6,
    alignBottom: true,
    centerXZ: true,
  },
  'models/platformer/crate.glb': {
    id: 'crate',
    group: 'structure',
    fitMode: 'box',
    targetFootprint: 0.94,
    targetHeight: 0.88,
    alignBottom: true,
    centerXZ: true,
  },
  'models/platformer/crate_item.glb': {
    id: 'crate_item',
    group: 'structure',
    fitMode: 'box',
    targetFootprint: 0.94,
    targetHeight: 0.88,
    alignBottom: true,
    centerXZ: true,
  },
  'models/platformer/crate_strong.glb': {
    id: 'crate_strong',
    group: 'structure',
    fitMode: 'box',
    targetFootprint: 0.94,
    targetHeight: 0.88,
    alignBottom: true,
    centerXZ: true,
  },
  'models/dungeon/chest.glb': {
    id: 'chest',
    group: 'structure',
    fitMode: 'box',
    targetFootprint: 0.84,
    targetHeight: 0.78,
    alignBottom: true,
    centerXZ: true,
  },

  // Conveyor & trash
  'models/platformer/conveyor_belt.glb': {
    id: 'conveyor_belt',
    group: 'conveyor',
    fitMode: 'footprint',
    targetFootprint: 0.98,
    alignBottom: true,
    centerXZ: true,
  },
  'models/food/barrel.glb': {
    id: 'barrel',
    group: 'trash',
    fitMode: 'box',
    targetFootprint: 0.76,
    targetHeight: 0.84,
    alignBottom: true,
    centerXZ: true,
  },

  // Table & chair
  'models/dungeon/table.glb': {
    id: 'table',
    group: 'table',
    fitMode: 'footprint',
    targetFootprint: 0.9,
    alignBottom: true,
    centerXZ: true,
  },
  'models/dungeon/chair.glb': {
    id: 'chair',
    group: 'chair',
    fitMode: 'height',
    targetHeight: 0.6,
    maxWidth: 0.48,
    alignBottom: true,
    centerXZ: true,
  },

  // Chefs (16 mini-characters)
  'models/characters/character_worker.glb': DEFAULT_CHEF_RULE,
  'models/characters/character_female_a.glb': DEFAULT_CHEF_RULE,
  'models/characters/character_female_b.glb': DEFAULT_CHEF_RULE,
  'models/characters/character_female_c.glb': DEFAULT_CHEF_RULE,
  'models/characters/character_female_d.glb': DEFAULT_CHEF_RULE,
  'models/characters/character_female_e.glb': DEFAULT_CHEF_RULE,
  'models/characters/character_female_f.glb': DEFAULT_CHEF_RULE,
  'models/characters/character_male_a.glb': DEFAULT_CHEF_RULE,
  'models/characters/character_male_b.glb': DEFAULT_CHEF_RULE,
  'models/characters/character_male_c.glb': DEFAULT_CHEF_RULE,
  'models/characters/character_male_d.glb': DEFAULT_CHEF_RULE,
  'models/characters/character_male_e.glb': DEFAULT_CHEF_RULE,
  'models/characters/character_male_f.glb': DEFAULT_CHEF_RULE,
  'models/characters/character_male_g.glb': DEFAULT_CHEF_RULE,
  'models/characters/character_robot.glb': DEFAULT_CHEF_RULE,
  'models/characters/character_alien.glb': DEFAULT_CHEF_RULE,

  // Normal pets (9 cube-pets) with wide-limbed overrides
  'models/pets/animal_cat.glb': DEFAULT_PET_NORMAL_RULE,
  'models/pets/animal_bunny.glb': DEFAULT_PET_NORMAL_RULE,
  'models/pets/animal_hamster.glb': DEFAULT_PET_NORMAL_RULE,
  'models/pets/animal_fox.glb': {
    id: 'pet_fox',
    group: 'pet_normal',
    fitMode: 'height',
    targetHeight: 0.82,
    maxWidth: 0.72,
    clampDepth: false,
    alignBottom: true,
    centerXZ: true,
  },
  'models/pets/animal_dog.glb': {
    id: 'pet_dog',
    group: 'pet_normal',
    fitMode: 'height',
    targetHeight: 0.8,
    maxWidth: 1.04,
    clampDepth: false,
    alignBottom: true,
    centerXZ: true,
  },
  'models/pets/animal_penguin.glb': {
    id: 'pet_penguin',
    group: 'pet_normal',
    fitMode: 'height',
    targetHeight: 0.82,
    maxWidth: 1.14,
    clampDepth: false,
    alignBottom: true,
    centerXZ: true,
  },
  'models/pets/animal_axolotl.glb': {
    id: 'pet_axolotl',
    group: 'pet_normal',
    fitMode: 'height',
    targetHeight: 0.8,
    maxWidth: 1.15,
    clampDepth: false,
    alignBottom: true,
    centerXZ: true,
  },
  'models/pets/animal_crab.glb': {
    id: 'pet_crab',
    group: 'pet_normal',
    fitMode: 'height',
    targetHeight: 0.8,
    maxWidth: 1.32,
    clampDepth: false,
    alignBottom: true,
    centerXZ: true,
  },
  'models/pets/animal_mallard.glb': {
    id: 'pet_mallard',
    group: 'pet_normal',
    fitMode: 'height',
    targetHeight: 0.82,
    maxWidth: 1.18,
    clampDepth: false,
    alignBottom: true,
    centerXZ: true,
  },

  // VIP pets (4 cube-pets)
  'models/pets/animal_unicorn.glb': {
    id: 'pet_vip_unicorn',
    group: 'pet_vip',
    fitMode: 'height',
    targetHeight: 1.1,
    maxWidth: 0.82,
    clampDepth: false,
    alignBottom: true,
    centerXZ: true,
  },
  'models/pets/animal_panda.glb': {
    id: 'pet_vip_panda',
    group: 'pet_vip',
    fitMode: 'height',
    targetHeight: 1.04,
    maxWidth: 0.94,
    clampDepth: false,
    alignBottom: true,
    centerXZ: true,
  },
  'models/pets/animal_yeti.glb': {
    id: 'pet_vip_yeti',
    group: 'pet_vip',
    fitMode: 'height',
    targetHeight: 1.06,
    maxWidth: 1.18,
    clampDepth: false,
    alignBottom: true,
    centerXZ: true,
  },
  'models/pets/animal_dragon.glb': {
    id: 'pet_vip_dragon',
    group: 'pet_vip',
    fitMode: 'height',
    targetHeight: 1.08,
    maxWidth: 1.58,
    clampDepth: false,
    alignBottom: true,
    centerXZ: true,
  },

  // Cutting boards & knife
  'models/food/cutting_board.glb': {
    id: 'cutting_board',
    group: 'utensil_board',
    fitMode: 'footprint',
    targetFootprint: 0.78,
    alignBottom: true,
    centerXZ: true,
  },
  'models/food/cutting_board_japanese.glb': {
    id: 'cutting_board_japanese',
    group: 'utensil_board',
    fitMode: 'footprint',
    targetFootprint: 0.78,
    alignBottom: true,
    centerXZ: true,
  },
  'models/food/cooking_knife_chopping.glb': {
    id: 'cooking_knife_chopping',
    group: 'utensil_knife',
    fitMode: 'footprint',
    targetFootprint: 0.48,
    yEpsilon: 0.004,
    alignBottom: true,
    centerXZ: true,
  },

  // Cookware
  'models/food/frying_pan.glb': {
    id: 'frying_pan',
    group: 'utensil_cookware',
    fitMode: 'footprint',
    targetFootprint: 0.74,
    alignBottom: true,
    centerXZ: true,
  },
  'models/food/pot_stew.glb': {
    id: 'pot_stew',
    group: 'utensil_cookware',
    fitMode: 'footprint',
    targetFootprint: 0.72,
    maxHeight: 0.42,
    alignBottom: true,
    centerXZ: true,
  },
  'models/food/steamer.glb': {
    id: 'steamer',
    group: 'utensil_cookware',
    fitMode: 'box',
    targetFootprint: 0.66,
    maxHeight: 0.45,
    alignBottom: true,
    centerXZ: true,
  },

  // Plates, bowls & drinkware
  'models/food/plate.glb': {
    id: 'plate',
    group: 'utensil_plate',
    fitMode: 'footprint',
    targetFootprint: 0.64,
    alignBottom: true,
    centerXZ: true,
  },
  'models/food/plate_broken.glb': {
    id: 'plate_broken',
    group: 'utensil_plate',
    fitMode: 'footprint',
    targetFootprint: 0.64,
    alignBottom: true,
    centerXZ: true,
  },
  'models/food/bowl.glb': {
    id: 'bowl',
    group: 'utensil_plate',
    fitMode: 'footprint',
    targetFootprint: 0.56,
    maxHeight: 0.3,
    alignBottom: true,
    centerXZ: true,
  },
  'models/food/mug.glb': {
    id: 'mug',
    group: 'utensil_drinkware',
    fitMode: 'height',
    targetHeight: 0.36,
    maxWidth: 0.46,
    alignBottom: true,
    centerXZ: true,
  },
  'models/food/cup.glb': {
    id: 'cup',
    group: 'utensil_drinkware',
    fitMode: 'height',
    targetHeight: 0.34,
    maxWidth: 0.46,
    alignBottom: true,
    centerXZ: true,
  },

  // Thin / flat ingredients (anti-z-fighting yEpsilon lift)
  'models/food/bread.glb': DEFAULT_INGREDIENT_SLICE_RULE,
  'models/food/cheese_cut.glb': DEFAULT_INGREDIENT_SLICE_RULE,
  'models/food/tomato_slice.glb': DEFAULT_INGREDIENT_SLICE_RULE,
  'models/food/egg_cooked.glb': DEFAULT_INGREDIENT_SLICE_RULE,
  'models/food/pizza.glb': DEFAULT_INGREDIENT_SLICE_RULE,
  'models/food/chocolate.glb': DEFAULT_INGREDIENT_SLICE_RULE,
  'models/food/meat_raw.glb': DEFAULT_INGREDIENT_SLICE_RULE,
  'models/food/meat_patty.glb': DEFAULT_INGREDIENT_SLICE_RULE,
  'models/food/meat_cooked.glb': DEFAULT_INGREDIENT_SLICE_RULE,

  // Tall / general raw & chopped ingredients
  'models/food/bag.glb': DEFAULT_INGREDIENT_RULE,
  'models/food/carton.glb': DEFAULT_INGREDIENT_RULE,
  'models/food/carrot.glb': DEFAULT_INGREDIENT_RULE,
  'models/food/fish.glb': DEFAULT_INGREDIENT_RULE,
  'models/food/rice_ball.glb': DEFAULT_INGREDIENT_RULE,
  'models/food/egg.glb': DEFAULT_INGREDIENT_RULE,
  'models/food/avocado.glb': DEFAULT_INGREDIENT_RULE,
  'models/food/advocado_half.glb': DEFAULT_INGREDIENT_RULE,
  'models/food/mushroom.glb': DEFAULT_INGREDIENT_RULE,
  'models/food/mushroom_half.glb': DEFAULT_INGREDIENT_RULE,
  'models/food/onion.glb': DEFAULT_INGREDIENT_RULE,
  'models/food/onion_half.glb': DEFAULT_INGREDIENT_RULE,
  'models/food/strawberry.glb': DEFAULT_INGREDIENT_RULE,
  'models/food/ice_cream_cne.glb': DEFAULT_INGREDIENT_RULE,
  'models/food/fries_empty.glb': DEFAULT_INGREDIENT_RULE,
  'models/food/tomato.glb': DEFAULT_INGREDIENT_RULE,
  'models/food/cheese.glb': DEFAULT_INGREDIENT_RULE,
  'models/food/cabbage.glb': DEFAULT_INGREDIENT_RULE,
  'models/food/honey.glb': DEFAULT_INGREDIENT_RULE,
  'models/food/sausage.glb': DEFAULT_INGREDIENT_RULE,
  'models/food/hot_dog_raw.glb': DEFAULT_INGREDIENT_RULE,
  'models/food/bag_flat.glb': DEFAULT_INGREDIENT_RULE,
  'models/food/loaf_round.glb': DEFAULT_INGREDIENT_RULE,

  // Finished dishes
  'models/food/waffle.glb': {
    id: 'dish_waffle',
    group: 'dish',
    fitMode: 'footprint',
    targetFootprint: 0.52,
    yEpsilon: 0.008,
    alignBottom: true,
    centerXZ: true,
  },
  'models/food/pancakes.glb': {
    id: 'dish_pancakes',
    group: 'dish',
    fitMode: 'box',
    targetFootprint: 0.52,
    maxHeight: 0.4,
    yEpsilon: 0.005,
    alignBottom: true,
    centerXZ: true,
  },
  'models/food/pizza_box.glb': {
    id: 'dish_pizza_box',
    group: 'dish',
    fitMode: 'box',
    targetFootprint: 0.54,
    maxHeight: 0.48,
    alignBottom: true,
    centerXZ: true,
  },
  'models/food/bowl_soup.glb': {
    id: 'dish_bowl_soup',
    group: 'dish',
    fitMode: 'box',
    targetFootprint: 0.56,
    maxHeight: 0.34,
    alignBottom: true,
    centerXZ: true,
  },
  'models/food/bowl_broth.glb': {
    id: 'dish_bowl_broth',
    group: 'dish',
    fitMode: 'box',
    targetFootprint: 0.56,
    maxHeight: 0.34,
    alignBottom: true,
    centerXZ: true,
  },
  'models/food/cup_coffee.glb': {
    id: 'dish_cup_coffee',
    group: 'dish',
    fitMode: 'height',
    targetHeight: 0.36,
    maxWidth: 0.48,
    alignBottom: true,
    centerXZ: true,
  },
  'models/food/ice_cream.glb': {
    id: 'dish_ice_cream',
    group: 'dish',
    fitMode: 'box',
    targetFootprint: 0.46,
    maxHeight: 0.48,
    alignBottom: true,
    centerXZ: true,
  },
  'models/food/burger.glb': DEFAULT_DISH_RULE,
  'models/food/burger_cheese.glb': DEFAULT_DISH_RULE,
  'models/food/burger_cheese_double.glb': DEFAULT_DISH_RULE,
  'models/food/sushi_salmon.glb': DEFAULT_DISH_RULE,
  'models/food/sushi_egg.glb': DEFAULT_DISH_RULE,
  'models/food/maki_salmon.glb': DEFAULT_DISH_RULE,
  'models/food/maki_vegetable.glb': DEFAULT_DISH_RULE,
  'models/food/hot_dog.glb': DEFAULT_DISH_RULE,
  'models/food/fries.glb': DEFAULT_DISH_RULE,
  'models/food/corn_dog.glb': DEFAULT_DISH_RULE,
  'models/food/cupcake.glb': DEFAULT_DISH_RULE,

  // Decor
  'models/commercial/detail_awning_wide.glb': {
    id: 'decor_awning',
    group: 'decor',
    fitMode: 'footprint',
    targetFootprint: 0.96,
    maxHeight: 0.52,
    alignBottom: true,
    centerXZ: true,
  },
  'models/commercial/detail_parasol_a.glb': {
    id: 'decor_parasol_a',
    group: 'decor',
    fitMode: 'height',
    targetHeight: 1.05,
    maxWidth: 0.88,
    alignBottom: true,
    centerXZ: true,
  },
  'models/commercial/detail_parasol_b.glb': {
    id: 'decor_parasol_b',
    group: 'decor',
    fitMode: 'height',
    targetHeight: 1.05,
    maxWidth: 0.88,
    alignBottom: true,
    centerXZ: true,
  },
  'models/suburban/fence.glb': {
    id: 'decor_fence',
    group: 'decor',
    fitMode: 'box',
    targetHeight: 0.65,
    targetFootprint: 0.96,
    alignBottom: true,
    centerXZ: true,
  },
  'models/suburban/planter.glb': {
    id: 'decor_planter',
    group: 'decor',
    fitMode: 'box',
    targetFootprint: 0.68,
    maxHeight: 0.42,
    alignBottom: true,
    centerXZ: true,
  },
  'models/suburban/tree_small.glb': {
    id: 'decor_tree',
    group: 'decor',
    fitMode: 'height',
    targetHeight: 1.5,
    maxWidth: 0.85,
    alignBottom: true,
    centerXZ: true,
  },

  // Misc platformer props
  'models/platformer/button_round.glb': DEFAULT_PROP_RULE,
  'models/platformer/lever.glb': DEFAULT_PROP_RULE,
  'models/platformer/coin_gold.glb': DEFAULT_PROP_RULE,
  'models/platformer/star.glb': DEFAULT_PROP_RULE,
  'models/platformer/heart.glb': DEFAULT_PROP_RULE,
  'models/platformer/arrow.glb': DEFAULT_PROP_RULE,
};

export function hasExplicitAssetScaleRule(relPath: string): boolean {
  const clean = normalizeRelAssetPath(relPath);
  return Object.prototype.hasOwnProperty.call(ASSET_SCALE_RULES, clean);
}

export function resolveAssetScaleRule(relPath: string): AssetScaleRule {
  const clean = normalizeRelAssetPath(relPath);
  const exact = ASSET_SCALE_RULES[clean];
  if (exact) return exact;
  if (clean.startsWith('models/characters/')) return DEFAULT_CHEF_RULE;
  if (clean.startsWith('models/pets/')) return DEFAULT_PET_NORMAL_RULE;
  if (clean.startsWith('models/food/')) return DEFAULT_INGREDIENT_RULE;
  return DEFAULT_PROP_RULE;
}

function isBoxValid(box: THREE.Box3): boolean {
  if (box.isEmpty()) return false;
  const vals = [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z];
  if (!vals.every((v) => Number.isFinite(v))) return false;
  const sx = box.max.x - box.min.x;
  const sy = box.max.y - box.min.y;
  const sz = box.max.z - box.min.z;
  const maxDim = Math.max(sx, sy, sz);
  return maxDim > 1e-5 && maxDim < 1e4;
}

/**
 * Computes a finite, reliable world-space Box3 for any Object3D (including SkinnedMesh fallback).
 */
export function computeSafeBox3(object: THREE.Object3D): THREE.Box3 {
  object.updateMatrixWorld(true);
  object.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      (obj as THREE.SkinnedMesh).skeleton?.update();
    }
  });

  const box = new THREE.Box3().setFromObject(object);
  if (isBoxValid(box)) {
    return box;
  }

  // Fallback for SkinnedMesh or bone-inflated / NaN bounds: union geometry boundingBoxes
  box.makeEmpty();
  object.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      if (!mesh.geometry) return;
      if (!mesh.geometry.boundingBox) {
        mesh.geometry.computeBoundingBox();
      }
      const gb = mesh.geometry.boundingBox;
      if (!gb) return;
      const mBox = gb.clone().applyMatrix4(mesh.matrixWorld);
      if (isBoxValid(mBox)) {
        box.union(mBox);
      }
    }
  });

  if (isBoxValid(box)) {
    return box;
  }

  return new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1, 0.5));
}

/**
 * Pure scale calculation from raw bounding box extents and an AssetScaleRule.
 * Guarantees a finite, strictly positive uniform scale.
 */
export function computeScaleForBounds(
  bounds: RawBounds,
  rule: AssetScaleRule,
  tileSize = TILE_SIZE
): number {
  const safeT = Number.isFinite(tileSize) && tileSize > 0 ? tileSize : TILE_SIZE;
  const rawX = bounds.max[0] - bounds.min[0];
  const rawY = bounds.max[1] - bounds.min[1];
  const rawZ = bounds.max[2] - bounds.min[2];

  const validX = Number.isFinite(rawX) && rawX > 1e-5 ? rawX : 1;
  const validY = Number.isFinite(rawY) && rawY > 1e-5 ? rawY : 0;
  const validZ = Number.isFinite(rawZ) && rawZ > 1e-5 ? rawZ : 1;
  const footprint = Math.max(validX, validZ, 1e-5);
  const maxDim = Math.max(validX, validY, validZ, 1e-5);

  let scale = 1;
  switch (rule.fitMode) {
    case 'height': {
      const targetH = (rule.targetHeight ?? 1.0) * safeT;
      scale = validY > 1e-5 ? targetH / validY : targetH / maxDim;
      break;
    }
    case 'footprint': {
      const targetF = (rule.targetFootprint ?? 0.8) * safeT;
      scale = targetF / footprint;
      break;
    }
    case 'maxDim': {
      const targetM = (rule.targetMaxDim ?? 0.5) * safeT;
      scale = targetM / maxDim;
      break;
    }
    case 'box': {
      const candidates: number[] = [];
      if (rule.targetFootprint !== undefined) {
        candidates.push((rule.targetFootprint * safeT) / footprint);
      }
      if (rule.targetHeight !== undefined && validY > 1e-5) {
        candidates.push((rule.targetHeight * safeT) / validY);
      }
      if (rule.targetMaxDim !== undefined) {
        candidates.push((rule.targetMaxDim * safeT) / maxDim);
      }
      scale = candidates.length > 0 ? Math.min(...candidates) : safeT / maxDim;
      break;
    }
  }

  if (rule.maxHeight !== undefined && validY > 1e-5) {
    scale = Math.min(scale, (rule.maxHeight * safeT) / validY);
  }
  if (rule.maxWidth !== undefined) {
    const capDim = rule.clampDepth === false ? validX : footprint;
    if (capDim > 1e-5) {
      scale = Math.min(scale, (rule.maxWidth * safeT) / capDim);
    }
  }
  if (rule.scaleMultiplier !== undefined && Number.isFinite(rule.scaleMultiplier) && rule.scaleMultiplier > 0) {
    scale *= rule.scaleMultiplier;
  }

  if (!Number.isFinite(scale) || scale <= 0) {
    scale = 1;
  }
  return THREE.MathUtils.clamp(scale, 0.01, 100);
}

/**
 * Normalizes any Object3D to its rule relative to TILE_SIZE:
 * - applies uniform scale from real Box3
 * - aligns bottom (min.y) to targetY + yEpsilon * TILE_SIZE when alignBottom !== false
 * - centers X/Z around 0 when centerXZ !== false
 */
export function normalizeAssetTransform(
  object: THREE.Object3D,
  rule: AssetScaleRule,
  tileSize = TILE_SIZE,
  targetY = 0
): NormalizedTransformResult {
  const safeT = Number.isFinite(tileSize) && tileSize > 0 ? tileSize : TILE_SIZE;
  object.scale.setScalar(1);
  object.position.set(0, 0, 0);
  object.rotation.y = rule.facingOffsetY ?? 0;

  const rawBox = computeSafeBox3(object);
  const scale = computeScaleForBounds(
    {
      min: [rawBox.min.x, rawBox.min.y, rawBox.min.z],
      max: [rawBox.max.x, rawBox.max.y, rawBox.max.z],
    },
    rule,
    safeT
  );

  object.scale.setScalar(scale);
  object.updateMatrixWorld(true);

  const scaledBox = computeSafeBox3(object);
  const center = new THREE.Vector3();
  scaledBox.getCenter(center);

  const liftY = (rule.yEpsilon ?? 0) * safeT;
  const dx = rule.centerXZ === false ? 0 : -center.x;
  const dz = rule.centerXZ === false ? 0 : -center.z;
  const dy = rule.alignBottom === false ? targetY - scaledBox.max.y + liftY : targetY - scaledBox.min.y + liftY;

  object.position.set(dx, dy, dz);
  object.updateMatrixWorld(true);

  const finalBox = computeSafeBox3(object);
  const size = new THREE.Vector3();
  finalBox.getSize(size);
  finalBox.getCenter(center);

  return {
    ruleId: rule.id,
    group: rule.group,
    scale,
    size: [size.x, size.y, size.z],
    footprint: Math.max(size.x, size.z),
    minY: finalBox.min.y,
    maxY: finalBox.max.y,
    center: [center.x, center.y, center.z],
  };
}

/**
 * Fallback chef mesh matched to real GLB height (1.14T) and width (~0.56T) with bottom at y=0.
 */
export function buildFallbackChefMesh(altColor: boolean, tileSize = TILE_SIZE): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: altColor ? 0xa78bfa : 0x38bdf8,
    roughness: 0.7,
    metalness: 0.05,
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xffd7b5, roughness: 0.75, metalness: 0.0 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.0 });

  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.21 * tileSize, 0.28 * tileSize, 0.62 * tileSize, 10),
    bodyMat
  );
  body.position.y = 0.31 * tileSize;
  body.castShadow = true;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21 * tileSize, 10, 10), skinMat);
  head.position.y = 0.78 * tileSize;
  head.castShadow = true;

  const hat = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2 * tileSize, 0.17 * tileSize, 0.24 * tileSize, 10),
    hatMat
  );
  hat.position.y = 1.02 * tileSize;
  hat.castShadow = true;

  g.add(body, head, hat);
  return g;
}

/**
 * Fallback pet mesh matched to real GLB heights (normal: 0.85T, VIP: 1.06T) with bottom at y=0.
 */
export function buildFallbackPetMesh(isVip: boolean, tileSize = TILE_SIZE): THREE.Group {
  const g = new THREE.Group();
  const h = (isVip ? 1.06 : 0.85) * tileSize;
  const w = (isVip ? 0.68 : 0.56) * tileSize;
  const bodyH = h * 0.74;
  const earH = h * 0.26;
  const mat = new THREE.MeshStandardMaterial({
    color: isVip ? 0xfbbf24 : 0xf4c7a1,
    roughness: 0.7,
    metalness: 0.05,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(w, bodyH, w), mat);
  body.position.y = bodyH / 2;
  body.castShadow = true;

  const earW = w * 0.26;
  const earL = new THREE.Mesh(new THREE.BoxGeometry(earW, earH, earW * 0.75), mat);
  earL.position.set(-w * 0.28, bodyH + earH / 2, 0);
  earL.castShadow = true;

  const earR = new THREE.Mesh(new THREE.BoxGeometry(earW, earH, earW * 0.75), mat);
  earR.position.set(w * 0.28, bodyH + earH / 2, 0);
  earR.castShadow = true;

  g.add(body, earL, earR);

  if (isVip) {
    const crownMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      roughness: 0.45,
      metalness: 0.2,
    });
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(w * 0.22, w * 0.16, h * 0.14, 6),
      crownMat
    );
    crown.position.y = bodyH + h * 0.07;
    g.add(crown);
  }
  return g;
}

/**
 * Exact surface landing height for thrown items and preview landing ring.
 */
export function getStationLandingY(station: Station | undefined, tileSize = TILE_SIZE): number {
  const s = getSurfaceHeights(tileSize);
  if (!station) return s.FLOOR_Y + 0.03 * tileSize;
  switch (station.type) {
    case 'floor':
    case 'empty':
    case 'door':
      return s.FLOOR_Y + 0.03 * tileSize;
    case 'wall_half':
      return s.WALL_HALF_TOP_Y;
    case 'cutting_board':
    case 'cutting_pro':
      return s.BOARD_TOP_Y;
    case 'conveyor':
      return s.CONVEYOR_TOP_Y;
    case 'dining_table':
      return s.TABLE_TOP_Y;
    case 'plate_rack':
      return s.PLATE_TOP_Y;
    case 'counter':
    case 'sink':
    case 'sink_pressure':
    case 'crate':
    case 'water_dispenser':
    case 'trash':
      return s.COUNTER_TOP_Y;
    default:
      if (isStoveType(station.type)) {
        const app = getStoveAppliance(station);
        return app === 'pan' ? s.PAN_INNER_Y : s.POT_INNER_Y;
      }
      return s.COUNTER_TOP_Y;
  }
}

export const VFX_SCALES: Record<string, number> = {
  chop_chips: 0.65,
  craft_complete: 0.8,
  craft_fail: 0.78,
  ground_flames: 0.92,
  alarm_beacon: 0.52,
  water_splash: 0.88,
  quench_steam: 0.95,
  emote_happy: 0.72,
  coin_pickup: 0.62,
  firework_burst: 1.15,
  dash_dust: 0.62,
  fire_nova: 1.45,
  emote_anger: 0.68,
  emote_alert: 0.75,
  holy_nova: 2.0,
};

export function getVfxScale(vfxId: string, tileSize = TILE_SIZE): number {
  return (VFX_SCALES[vfxId] ?? 0.8) * tileSize;
}
