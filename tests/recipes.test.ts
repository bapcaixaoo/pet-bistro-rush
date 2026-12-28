import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  DISH_LIST,
  DISHES,
  INGREDIENTS,
  KitchenSim,
  trashHeldItem,
  tryAssembleOnContainer,
  validateRecipeDAG,
} from '@pet-bistro/shared';

const ASSETS_DIR = path.resolve(process.cwd(), 'client/public/assets');

describe('Recipes & DAG Integrity (5 Menus, 18 Dishes)', () => {
  it('validates the full recipe DAG with no cycles and reachable ingredients', () => {
    const res = validateRecipeDAG();
    expect(res.valid).toBe(true);
    expect(res.errors).toEqual([]);
    expect(DISH_LIST.length).toBe(18);
  });

  it('references existing GLB files for every dish and ingredient', () => {
    for (const d of DISH_LIST) {
      const p = path.join(ASSETS_DIR, d.glb);
      expect(fs.existsSync(p), `Missing dish GLB: ${d.glb}`).toBe(true);
      expect(fs.statSync(p).size).toBeGreaterThan(0);
    }
    for (const ing of Object.values(INGREDIENTS)) {
      const p = path.join(ASSETS_DIR, ing.glb);
      expect(fs.existsSync(p), `Missing ingredient GLB: ${ing.glb}`).toBe(true);
    }
  });

  it('keeps reusable containers intact when trashing food', () => {
    const plate = trashHeldItem({ id: '1', itemId: 'burger', state: 'burnt', container: 'plate', contents: ['bread'] });
    expect(plate?.itemId).toBe('plate_clean');
    expect(plate?.container).toBe('plate');

    const bowl = trashHeldItem({ id: '2', itemId: 'bowl_soup', state: 'burnt', container: 'bowl', contents: ['mushroom_half'] });
    expect(bowl?.itemId).toBe('bowl_clean');
    expect(bowl?.container).toBe('bowl');

    const pan = trashHeldItem({ id: '3', itemId: 'meat_cooked', state: 'burnt', container: 'pan' });
    expect(pan?.itemId).toBe('frying_pan');
    expect(pan?.container).toBe('pan');

    const pot = trashHeldItem({ id: '4', itemId: 'soup_mushroom_pot', state: 'burnt', container: 'pot' });
    expect(pot?.itemId).toBe('pot_stew');
    expect(pot?.container).toBe('pot');

    const steamer = trashHeldItem({ id: '5', itemId: 'rice_ball', state: 'burnt', container: 'steamer' });
    expect(steamer?.itemId).toBe('steamer');
    expect(steamer?.container).toBe('steamer');

    const raw = trashHeldItem({ id: '6', itemId: 'tomato', state: 'raw' });
    expect(raw).toBeNull();
  });

  it('assembles a burger order-independently and supports pizza_box with no dirty plate', () => {
    let plate = { id: 'p1', itemId: 'plate_clean', state: 'raw' as const, container: 'plate' as const, contents: [] as string[] };
    plate = tryAssembleOnContainer(plate, { id: 'i1', itemId: 'tomato_slice', state: 'chopped' }, ['burger']) as typeof plate;
    expect(plate).not.toBeNull();
    plate = tryAssembleOnContainer(plate, { id: 'i2', itemId: 'meat_cooked', state: 'cooked' }, ['burger']) as typeof plate;
    expect(plate).not.toBeNull();
    const done = tryAssembleOnContainer(plate, { id: 'i3', itemId: 'bread', state: 'raw' }, ['burger']);
    expect(done?.itemId).toBe('burger');
    expect(DISHES.pizza_box.leavesDirtyPlate).toBe(false);
    expect(DISHES.bowl_soup.potServings).toBe(2);
    expect(DISHES.bowl_broth.potServings).toBe(2);
  });

  it('allows trashing burnt food directly inside KitchenSim', () => {
    const sim = new KitchenSim('coop', 'normal');
    sim.startDay();
    const trash = sim.stations.find((s) => s.type === 'trash')!;
    const chef = sim.chefs[0];
    chef.held = { id: 'b1', itemId: 'burger', state: 'burnt', container: 'plate', contents: [] };
    sim.handleInteractPress(chef, trash);
    expect(chef.held?.itemId).toBe('plate_clean');
  });
});
