import type { ApplianceType, ContainerType, HeldItem, MenuId } from './types.js';

export interface IngredientDef {
  id: string;
  label: string;
  glb: string;
  chopTo?: string;
  chopTime?: number;
  cookTo?: string;
  cookAppliance?: ApplianceType;
  cookTime?: number;
  burnGrace?: number;
  isCrate?: boolean;
}

export interface DishRecipe {
  id: string;
  menu: MenuId;
  label: string;
  glb: string;
  /** Required processed ingredient IDs (e.g., bread, meat_cooked, tomato_slice) */
  ingredients: string[];
  /** Base tip coins */
  baseTip: number;
  /** Container used for serving */
  serveContainer: ContainerType;
  /** Whether customer leaves a dirty plate when finished */
  leavesDirtyPlate: boolean;
  /** Grace period after cooking before burning (s) */
  burnGrace: number;
  /** Melt timer for cold desserts (s) */
  meltTime?: number;
  /** Servings yielded per cooked pot */
  potServings?: number;
  /** Direct craft via cutting board cold assembly (ice cream) */
  coldCraftTime?: number;
  /** Direct appliance brew without ingredients (cup-coffee) */
  directAppliance?: ApplianceType;
  directCookTime?: number;
}

export const UTENSIL_GLB: Record<string, string> = {
  cutting_board: 'models/food/cutting_board.glb',
  cutting_board_japanese: 'models/food/cutting_board_japanese.glb',
  knife: 'models/food/cooking_knife_chopping.glb',
  frying_pan: 'models/food/frying_pan.glb',
  pot_stew: 'models/food/pot_stew.glb',
  steamer: 'models/food/steamer.glb',
  plate: 'models/food/plate.glb',
  plate_dirty: 'models/food/plate_broken.glb',
  barrel: 'models/food/barrel.glb',
  mug: 'models/food/mug.glb',
  cup: 'models/food/cup.glb',
  bowl: 'models/food/bowl.glb',
};

export const INGREDIENTS: Record<string, IngredientDef> = {
  // Menu 1: Burger
  bread: { id: 'bread', label: 'Bánh mì', glb: 'models/food/bread.glb', isCrate: true },
  meat_raw: {
    id: 'meat_raw',
    label: 'Thịt sống',
    glb: 'models/food/meat_raw.glb',
    chopTo: 'meat_patty',
    chopTime: 1.3,
    isCrate: true,
  },
  meat_patty: {
    id: 'meat_patty',
    label: 'Thịt băm',
    glb: 'models/food/meat_patty.glb',
    cookTo: 'meat_cooked',
    cookAppliance: 'pan',
    cookTime: 3.0,
    burnGrace: 11.0,
  },
  meat_cooked: { id: 'meat_cooked', label: 'Thịt chín', glb: 'models/food/meat_cooked.glb' },
  cheese: {
    id: 'cheese',
    label: 'Phô mai',
    glb: 'models/food/cheese.glb',
    chopTo: 'cheese_cut',
    chopTime: 1.0,
    isCrate: true,
  },
  cheese_cut: { id: 'cheese_cut', label: 'Phô mai lát', glb: 'models/food/cheese_cut.glb' },
  tomato: {
    id: 'tomato',
    label: 'Cà chua',
    glb: 'models/food/tomato.glb',
    chopTo: 'tomato_slice',
    chopTime: 1.0,
    isCrate: true,
  },
  tomato_slice: { id: 'tomato_slice', label: 'Cà chua lát', glb: 'models/food/tomato_slice.glb' },

  // Menu 2: Sushi & Maki
  rice_raw: {
    id: 'rice_raw',
    label: 'Gạo Nhật',
    glb: 'models/food/bag.glb',
    cookTo: 'rice_ball',
    cookAppliance: 'steamer',
    cookTime: 2.5,
    burnGrace: 14.0,
    isCrate: true,
  },
  rice_ball: { id: 'rice_ball', label: 'Cơm hấp', glb: 'models/food/rice_ball.glb' },
  fish: {
    id: 'fish',
    label: 'Cá hồi',
    glb: 'models/food/fish.glb',
    chopTo: 'fish_sliced',
    chopTime: 1.3,
    isCrate: true,
  },
  fish_sliced: { id: 'fish_sliced', label: 'Cá hồi lát', glb: 'models/food/fish.glb' },
  egg: {
    id: 'egg',
    label: 'Trứng',
    glb: 'models/food/egg.glb',
    cookTo: 'egg_cooked',
    cookAppliance: 'pan',
    cookTime: 2.2,
    burnGrace: 11.0,
    isCrate: true,
  },
  egg_cooked: { id: 'egg_cooked', label: 'Trứng chín', glb: 'models/food/egg_cooked.glb' },
  avocado: {
    id: 'avocado',
    label: 'Bơ',
    glb: 'models/food/avocado.glb',
    chopTo: 'avocado_half',
    chopTime: 1.0,
    isCrate: true,
  },
  avocado_half: { id: 'avocado_half', label: 'Bơ cắt', glb: 'models/food/advocado_half.glb' },

  // Menu 3: Fastfood & Pizza
  sausage: {
    id: 'sausage',
    label: 'Xúc xích',
    glb: 'models/food/sausage.glb',
    cookTo: 'sausage_cooked',
    cookAppliance: 'pan',
    cookTime: 2.5,
    burnGrace: 11.0,
    isCrate: true,
  },
  sausage_cooked: { id: 'sausage_cooked', label: 'Xúc xích nướng', glb: 'models/food/hot_dog_raw.glb' },
  fries_raw: {
    id: 'fries_raw',
    label: 'Khoai cắt',
    glb: 'models/food/bag_flat.glb',
    cookTo: 'fries_cooked',
    cookAppliance: 'pan',
    cookTime: 2.5,
    burnGrace: 11.0,
    isCrate: true,
  },
  fries_cooked: { id: 'fries_cooked', label: 'Khoai chiên', glb: 'models/food/fries_empty.glb' },
  dough: {
    id: 'dough',
    label: 'Đế bột',
    glb: 'models/food/loaf_round.glb',
    cookTo: 'pizza_baked',
    cookAppliance: 'pan',
    cookTime: 3.8,
    burnGrace: 12.0,
    isCrate: true,
  },
  pizza_baked: { id: 'pizza_baked', label: 'Đế pizza nướng', glb: 'models/food/pizza.glb' },

  // Menu 4: Soup
  mushroom: {
    id: 'mushroom',
    label: 'Nấm',
    glb: 'models/food/mushroom.glb',
    chopTo: 'mushroom_half',
    chopTime: 1.0,
    isCrate: true,
  },
  mushroom_half: {
    id: 'mushroom_half',
    label: 'Nấm cắt',
    glb: 'models/food/mushroom_half.glb',
    cookTo: 'soup_mushroom_pot',
    cookAppliance: 'pot',
    cookTime: 4.2,
    burnGrace: 14.0,
  },
  onion: {
    id: 'onion',
    label: 'Hành tây',
    glb: 'models/food/onion.glb',
    chopTo: 'onion_half',
    chopTime: 1.0,
    isCrate: true,
  },
  onion_half: { id: 'onion_half', label: 'Hành cắt', glb: 'models/food/onion_half.glb' },
  carrot: {
    id: 'carrot',
    label: 'Cà rốt',
    glb: 'models/food/carrot.glb',
    chopTo: 'carrot_cut',
    chopTime: 1.2,
    isCrate: true,
  },
  carrot_cut: {
    id: 'carrot_cut',
    label: 'Cà rốt cắt',
    glb: 'models/food/carrot.glb',
    cookTo: 'broth_pot',
    cookAppliance: 'pot',
    cookTime: 4.0,
    burnGrace: 14.0,
  },
  cabbage: {
    id: 'cabbage',
    label: 'Bắp cải',
    glb: 'models/food/cabbage.glb',
    chopTo: 'cabbage_cut',
    chopTime: 1.2,
    isCrate: true,
  },
  cabbage_cut: { id: 'cabbage_cut', label: 'Bắp cải cắt', glb: 'models/food/cabbage.glb' },
  soup_mushroom_pot: { id: 'soup_mushroom_pot', label: 'Súp nấm (nồi)', glb: 'models/food/bowl_soup.glb' },
  broth_pot: { id: 'broth_pot', label: 'Nước dùng (nồi)', glb: 'models/food/bowl_broth.glb' },

  // Menu 5: Dessert & Coffee
  milk: { id: 'milk', label: 'Sữa', glb: 'models/food/carton.glb', isCrate: true },
  honey: { id: 'honey', label: 'Mật ong', glb: 'models/food/honey.glb', isCrate: true },
  strawberry: { id: 'strawberry', label: 'Dâu tây', glb: 'models/food/strawberry.glb', isCrate: true },
  chocolate: { id: 'chocolate', label: 'Sô-cô-la', glb: 'models/food/chocolate.glb', isCrate: true },
  cup_empty: {
    id: 'cup_empty',
    label: 'Ly trống',
    glb: 'models/food/cup.glb',
    cookTo: 'cup_coffee',
    cookAppliance: 'steamer',
    cookTime: 1.8,
    burnGrace: 999,
    isCrate: true,
  },
  ice_cream_cone: {
    id: 'ice_cream_cone',
    label: 'Ốc quế',
    glb: 'models/food/ice_cream_cne.glb',
    isCrate: true,
  },
  batter_cooked: {
    id: 'batter_cooked',
    label: 'Bánh chín',
    glb: 'models/food/pancakes.glb',
  },
  batter_raw: {
    id: 'batter_raw',
    label: 'Bột bánh',
    glb: 'models/food/egg.glb',
    cookTo: 'batter_cooked',
    cookAppliance: 'pan',
    cookTime: 2.5,
    burnGrace: 11.0,
  },
};

export const DISHES: Record<string, DishRecipe> = {
  // Menu 1: Burger (3)
  burger: {
    id: 'burger',
    menu: 'burger',
    label: 'Burger Cơ Bản',
    glb: 'models/food/burger.glb',
    ingredients: ['bread', 'meat_cooked', 'tomato_slice'],
    baseTip: 32,
    serveContainer: 'plate',
    leavesDirtyPlate: true,
    burnGrace: 11.0,
  },
  burger_cheese: {
    id: 'burger_cheese',
    menu: 'burger',
    label: 'Burger Phô Mai',
    glb: 'models/food/burger_cheese.glb',
    ingredients: ['bread', 'meat_cooked', 'tomato_slice', 'cheese_cut'],
    baseTip: 42,
    serveContainer: 'plate',
    leavesDirtyPlate: true,
    burnGrace: 11.0,
  },
  burger_cheese_double: {
    id: 'burger_cheese_double',
    menu: 'burger',
    label: 'Burger Phô Mai Đôi',
    glb: 'models/food/burger_cheese_double.glb',
    ingredients: ['bread', 'meat_cooked', 'meat_cooked', 'tomato_slice', 'cheese_cut'],
    baseTip: 56,
    serveContainer: 'plate',
    leavesDirtyPlate: true,
    burnGrace: 11.0,
  },

  // Menu 2: Sushi & Maki (4)
  sushi_salmon: {
    id: 'sushi_salmon',
    menu: 'sushi',
    label: 'Sushi Cá Hồi',
    glb: 'models/food/sushi_salmon.glb',
    ingredients: ['rice_ball', 'fish_sliced'],
    baseTip: 44,
    serveContainer: 'plate',
    leavesDirtyPlate: true,
    burnGrace: 14.0,
  },
  sushi_egg: {
    id: 'sushi_egg',
    menu: 'sushi',
    label: 'Sushi Trứng',
    glb: 'models/food/sushi_egg.glb',
    ingredients: ['rice_ball', 'egg_cooked'],
    baseTip: 38,
    serveContainer: 'plate',
    leavesDirtyPlate: true,
    burnGrace: 11.0,
  },
  maki_salmon: {
    id: 'maki_salmon',
    menu: 'sushi',
    label: 'Cuộn Cá Hồi',
    glb: 'models/food/maki_salmon.glb',
    ingredients: ['rice_ball', 'fish_sliced', 'avocado_half'],
    baseTip: 54,
    serveContainer: 'plate',
    leavesDirtyPlate: true,
    burnGrace: 14.0,
  },
  maki_vegetable: {
    id: 'maki_vegetable',
    menu: 'sushi',
    label: 'Cuộn Rau Củ',
    glb: 'models/food/maki_vegetable.glb',
    ingredients: ['rice_ball', 'avocado_half', 'tomato_slice'],
    baseTip: 46,
    serveContainer: 'plate',
    leavesDirtyPlate: true,
    burnGrace: 14.0,
  },

  // Menu 3: Fastfood & Pizza (4)
  hot_dog: {
    id: 'hot_dog',
    menu: 'fastfood',
    label: 'Hot-Dog Nóng',
    glb: 'models/food/hot_dog.glb',
    ingredients: ['bread', 'sausage_cooked'],
    baseTip: 38,
    serveContainer: 'plate',
    leavesDirtyPlate: true,
    burnGrace: 11.0,
  },
  fries: {
    id: 'fries',
    menu: 'fastfood',
    label: 'Khoai Tây Chiên',
    glb: 'models/food/fries.glb',
    ingredients: ['fries_cooked'],
    baseTip: 32,
    serveContainer: 'plate',
    leavesDirtyPlate: true,
    burnGrace: 11.0,
  },
  pizza_box: {
    id: 'pizza_box',
    menu: 'fastfood',
    label: 'Pizza Hộp',
    glb: 'models/food/pizza_box.glb',
    ingredients: ['pizza_baked', 'tomato_slice', 'cheese_cut'],
    baseTip: 60,
    serveContainer: 'box',
    leavesDirtyPlate: false,
    burnGrace: 12.0,
  },
  corn_dog: {
    id: 'corn_dog',
    menu: 'fastfood',
    label: 'Corn-Dog Xù',
    glb: 'models/food/corn_dog.glb',
    ingredients: ['sausage_cooked', 'dough'],
    baseTip: 46,
    serveContainer: 'plate',
    leavesDirtyPlate: true,
    burnGrace: 11.0,
  },

  // Menu 4: Soup (2)
  bowl_soup: {
    id: 'bowl_soup',
    menu: 'soup',
    label: 'Súp Nấm',
    glb: 'models/food/bowl_soup.glb',
    ingredients: ['mushroom_half', 'mushroom_half', 'onion_half'],
    baseTip: 50,
    serveContainer: 'bowl',
    leavesDirtyPlate: true,
    burnGrace: 14.0,
    potServings: 2,
  },
  bowl_broth: {
    id: 'bowl_broth',
    menu: 'soup',
    label: 'Nước Dùng Rau Củ',
    glb: 'models/food/bowl_broth.glb',
    ingredients: ['carrot_cut', 'cabbage_cut', 'onion_half'],
    baseTip: 48,
    serveContainer: 'bowl',
    leavesDirtyPlate: true,
    burnGrace: 14.0,
    potServings: 2,
  },

  // Menu 5: Dessert & Coffee (5)
  pancakes: {
    id: 'pancakes',
    menu: 'dessert',
    label: 'Pancake Mật Ong',
    glb: 'models/food/pancakes.glb',
    ingredients: ['egg_cooked', 'milk', 'honey'],
    baseTip: 46,
    serveContainer: 'plate',
    leavesDirtyPlate: true,
    burnGrace: 11.0,
  },
  waffle: {
    id: 'waffle',
    menu: 'dessert',
    label: 'Waffle Dâu',
    glb: 'models/food/waffle.glb',
    ingredients: ['egg_cooked', 'milk', 'strawberry'],
    baseTip: 50,
    serveContainer: 'plate',
    leavesDirtyPlate: true,
    burnGrace: 11.0,
  },
  cupcake: {
    id: 'cupcake',
    menu: 'dessert',
    label: 'Cupcake Sô-cô-la',
    glb: 'models/food/cupcake.glb',
    ingredients: ['egg_cooked', 'chocolate', 'strawberry'],
    baseTip: 56,
    serveContainer: 'plate',
    leavesDirtyPlate: true,
    burnGrace: 12.0,
  },
  cup_coffee: {
    id: 'cup_coffee',
    menu: 'dessert',
    label: 'Cà Phê Nóng',
    glb: 'models/food/cup_coffee.glb',
    ingredients: ['cup_empty'],
    baseTip: 32,
    serveContainer: 'cup',
    leavesDirtyPlate: true,
    burnGrace: 999,
    directAppliance: 'steamer',
    directCookTime: 1.8,
  },
  ice_cream: {
    id: 'ice_cream',
    menu: 'dessert',
    label: 'Kem Ốc Quế',
    glb: 'models/food/ice_cream.glb',
    ingredients: ['ice_cream_cone', 'milk', 'chocolate'],
    baseTip: 40,
    serveContainer: 'plate',
    leavesDirtyPlate: false,
    burnGrace: 999,
    meltTime: 22.0,
    coldCraftTime: 1.5,
  },
};

export const MENU_LABELS: Record<MenuId, string> = {
  burger: 'Burger',
  sushi: 'Sushi & Maki',
  fastfood: 'Fastfood & Pizza',
  soup: 'Súp Nóng',
  dessert: 'Tráng Miệng & Cà Phê',
};

export const MENU_REQUIRED_CRATES: Record<MenuId, string[]> = {
  burger: ['bread', 'meat_raw', 'tomato', 'cheese'],
  sushi: ['rice_raw', 'fish', 'egg', 'avocado'],
  fastfood: ['bread', 'sausage', 'fries_raw', 'dough', 'tomato', 'cheese'],
  soup: ['mushroom', 'onion', 'carrot', 'cabbage'],
  dessert: ['egg', 'milk', 'honey', 'strawberry', 'chocolate', 'cup_empty', 'ice_cream_cone'],
};

export const MENU_REQUIRED_APPLIANCES: Record<MenuId, ApplianceType[]> = {
  burger: ['pan'],
  sushi: ['steamer', 'pan'],
  fastfood: ['pan'],
  soup: ['pot'],
  dessert: ['pan', 'steamer'],
};

export const DISH_LIST: DishRecipe[] = Object.values(DISHES);

export function getDishesForMenus(menus: MenuId[]): DishRecipe[] {
  return DISH_LIST.filter((d) => menus.includes(d.menu));
}

export function getItemGlb(item: HeldItem | null | undefined): string {
  if (!item) return UTENSIL_GLB.plate;
  if (item.state === 'dirty' && item.container === 'plate') return UTENSIL_GLB.plate_dirty;
  if (item.itemId === 'water_mug') return UTENSIL_GLB.mug;
  if (item.itemId === 'plate_dirty') return UTENSIL_GLB.plate_dirty;
  if (item.itemId === 'plate_clean') return UTENSIL_GLB.plate;
  if (item.itemId === 'bowl_clean') return UTENSIL_GLB.bowl;
  if (item.itemId === 'cup_coffee') return DISHES.cup_coffee.glb;
  if (DISHES[item.itemId]) return DISHES[item.itemId].glb;
  if (INGREDIENTS[item.itemId]) return INGREDIENTS[item.itemId].glb;
  if (UTENSIL_GLB[item.itemId]) return UTENSIL_GLB[item.itemId];
  return UTENSIL_GLB.plate;
}

export function getItemLabel(itemId: string): string {
  if (itemId === 'plate_clean') return 'Dĩa sạch';
  if (itemId === 'plate_dirty') return 'Dĩa bẩn';
  if (itemId === 'bowl_clean') return 'Tô sạch';
  if (itemId === 'water_mug') return 'Ca nước';
  if (itemId === 'cup_coffee') return DISHES.cup_coffee.label;
  if (DISHES[itemId]) return DISHES[itemId].label;
  if (INGREDIENTS[itemId]) return INGREDIENTS[itemId].label;
  return itemId;
}

function multisetMatches(have: string[], need: string[]): boolean {
  if (have.length !== need.length) return false;
  const a = [...have].sort();
  const b = [...need].sort();
  return a.every((v, i) => v === b[i]);
}

function multisetIsSubset(have: string[], need: string[]): boolean {
  const counts = new Map<string, number>();
  for (const x of need) counts.set(x, (counts.get(x) ?? 0) + 1);
  for (const x of have) {
    const c = counts.get(x) ?? 0;
    if (c <= 0) return false;
    counts.set(x, c - 1);
  }
  return true;
}

/**
 * Checks if a list of ingredient IDs on a plate/bowl matches a completed dish.
 */
export function matchCompleteDish(contents: string[], menus?: MenuId[]): DishRecipe | null {
  const candidates = menus ? getDishesForMenus(menus) : DISH_LIST;
  for (const d of candidates) {
    if (multisetMatches(contents, d.ingredients)) {
      return d;
    }
  }
  return null;
}

/**
 * Checks if adding `ingredientId` to `existingContents` can still build some dish.
 */
export function canAddToPlate(existingContents: string[], ingredientId: string, menus?: MenuId[]): boolean {
  const next = [...existingContents, ingredientId];
  const candidates = menus ? getDishesForMenus(menus) : DISH_LIST;
  return candidates.some((d) => multisetIsSubset(next, d.ingredients));
}

/**
 * Order-independent assembly onto a plate/bowl container.
 * Returns a new HeldItem if valid, or null if incompatible.
 */
export function tryAssembleOnContainer(
  containerItem: HeldItem,
  incomingItem: HeldItem,
  menus?: MenuId[]
): HeldItem | null {
  if (containerItem.state === 'dirty' || containerItem.state === 'burnt') return null;
  if (incomingItem.state === 'dirty' || incomingItem.state === 'burnt' || incomingItem.state === 'melted') {
    return null;
  }
  if (containerItem.itemId !== 'plate_clean' && containerItem.itemId !== 'bowl_clean' && !containerItem.contents) {
    return null;
  }

  // Soup pot scooping into clean plate/bowl
  if (incomingItem.itemId === 'soup_mushroom_pot' || incomingItem.itemId === 'broth_pot') {
    const dishId = incomingItem.itemId === 'soup_mushroom_pot' ? 'bowl_soup' : 'bowl_broth';
    const dish = DISHES[dishId];
    return {
      id: containerItem.id,
      itemId: dishId,
      state: 'cooked',
      container: 'bowl',
      contents: [...dish.ingredients],
      label: dish.label,
    };
  }

  // Already a finished dish -> do not accept extra unless it's burger -> burger_cheese -> burger_cheese_double
  const currentContents = containerItem.contents ? [...containerItem.contents] : [];
  if (containerItem.itemId in DISHES && currentContents.length === 0) {
    currentContents.push(...DISHES[containerItem.itemId].ingredients);
  }

  // Cannot add a raw choppable/cookable ingredient directly (except bread, milk, honey, strawberry, chocolate, ice_cream_cone, dough for corn_dog)
  const ingDef = INGREDIENTS[incomingItem.itemId];
  if (!ingDef) return null;

  if (!canAddToPlate(currentContents, incomingItem.itemId, menus)) {
    return null;
  }

  const nextContents = [...currentContents, incomingItem.itemId];
  const matched = matchCompleteDish(nextContents, menus);
  if (matched) {
    return {
      id: containerItem.id,
      itemId: matched.id,
      state: 'cooked',
      container: matched.serveContainer,
      contents: nextContents,
      meltRemaining: matched.meltTime,
      label: matched.label,
    };
  }

  return {
    id: containerItem.id,
    itemId: containerItem.container === 'bowl' ? 'bowl_clean' : 'plate_clean',
    state: 'raw',
    container: containerItem.container ?? 'plate',
    contents: nextContents,
    label: `Đang ghép (${nextContents.length})`,
  };
}

/**
 * Safe trash rule (design.md Section 2.3):
 * Always clears food contents while keeping reusable containers (plate/bowl/pan/pot/steamer/cup/mug).
 */
export function trashHeldItem(item: HeldItem | null): HeldItem | null {
  if (!item) return null;
  if (item.container === 'plate' || item.itemId === 'plate_clean' || item.itemId === 'plate_dirty') {
    return {
      id: item.id,
      itemId: 'plate_clean',
      state: 'raw',
      container: 'plate',
      contents: [],
      label: 'Dĩa sạch',
    };
  }
  if (item.container === 'bowl' || item.itemId === 'bowl_clean') {
    return {
      id: item.id,
      itemId: 'bowl_clean',
      state: 'raw',
      container: 'bowl',
      contents: [],
      label: 'Tô sạch',
    };
  }
  if (item.container === 'mug' || item.itemId === 'water_mug') {
    return {
      id: item.id,
      itemId: 'water_mug',
      state: 'raw',
      container: 'mug',
      hasWater: false,
      label: 'Ca rỗng',
    };
  }
  if (item.container === 'cup' || item.itemId === 'cup_empty' || item.itemId === 'cup_coffee') {
    return {
      id: item.id,
      itemId: 'cup_empty',
      state: 'raw',
      container: 'cup',
      label: 'Ly trống',
    };
  }
  if (item.container === 'pan' || item.container === 'pot' || item.container === 'steamer') {
    return {
      id: item.id,
      itemId: item.container === 'pan' ? 'frying_pan' : item.container === 'pot' ? 'pot_stew' : 'steamer',
      state: 'raw',
      container: item.container,
      contents: [],
    };
  }
  return null;
}

/**
 * Validates that every recipe in all 5 menus has valid ingredients, reachable from raw crates
 * via chop/cook steps, and maps to existing GLB filenames.
 */
export function validateRecipeDAG(): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const producible = new Set<string>();
  for (const ing of Object.values(INGREDIENTS)) {
    if (ing.isCrate) producible.add(ing.id);
  }
  // Propagate chop/cook edges (cycle-safe bounded loop)
  for (let pass = 0; pass < 10; pass++) {
    let changed = false;
    for (const ing of Object.values(INGREDIENTS)) {
      if (!producible.has(ing.id)) continue;
      if (ing.chopTo && !producible.has(ing.chopTo)) {
        producible.add(ing.chopTo);
        changed = true;
      }
      if (ing.cookTo && !producible.has(ing.cookTo)) {
        producible.add(ing.cookTo);
        changed = true;
      }
    }
    if (!changed) break;
  }

  for (const dish of DISH_LIST) {
    if (!dish.glb.endsWith('.glb')) errors.push(`Dish ${dish.id} missing .glb`);
    for (const ingId of dish.ingredients) {
      if (!INGREDIENTS[ingId]) {
        errors.push(`Dish ${dish.id} references unknown ingredient ${ingId}`);
      } else if (!producible.has(ingId)) {
        errors.push(`Dish ${dish.id} ingredient ${ingId} unreachable from raw crates`);
      }
    }
    if (dish.baseTip <= 0) errors.push(`Dish ${dish.id} must have positive baseTip`);
  }

  // Check for cycles in chop/cook chains
  for (const ing of Object.values(INGREDIENTS)) {
    const visited = new Set<string>([ing.id]);
    let cur: IngredientDef | undefined = ing;
    while (cur && (cur.chopTo || cur.cookTo)) {
      const nextId: string = cur.chopTo ?? cur.cookTo!;
      if (visited.has(nextId)) {
        errors.push(`Cycle detected in ingredient chain at ${ing.id} -> ${nextId}`);
        break;
      }
      visited.add(nextId);
      cur = INGREDIENTS[nextId];
    }
  }

  return { valid: errors.length === 0, errors };
}
