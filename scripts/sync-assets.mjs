import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const SHARED_ASSETS = path.resolve(ROOT, '../../shared_assets');
const OUT_DIR = path.resolve(ROOT, 'client/public/assets');

let sharp;
try {
  sharp = (await import('sharp')).default;
} catch (err) {
  console.error('Failed to load sharp. Run: npm --prefix scripts install');
  throw err;
}

// Resolve ffmpeg binary (system first, then ffmpeg-static)
function resolveFfmpeg() {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return 'ffmpeg';
  } catch {
    try {
      const staticPath = require('ffmpeg-static');
      if (staticPath && fs.existsSync(staticPath)) return staticPath;
    } catch {
      // ignore
    }
  }
  return null;
}

function resolveGltfTransform() {
  const winBin = path.resolve(__dirname, 'node_modules/.bin/gltf-transform.cmd');
  const unixBin = path.resolve(__dirname, 'node_modules/.bin/gltf-transform');
  if (process.platform === 'win32' && fs.existsSync(winBin)) return winBin;
  if (fs.existsSync(unixBin)) return unixBin;
  return null;
}

const slugify = (name) => {
  const ext = path.extname(name);
  const base = path.basename(name, ext);
  return (
    base
      .toLowerCase()
      .replace(/['’`]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') + ext.toLowerCase()
  );
};

const ensureDir = (dir) => fs.mkdirSync(dir, { recursive: true });
const fileSize = (p) => (fs.existsSync(p) ? fs.statSync(p).size : 0);
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

const fmtSize = (bytes) => {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / 1024).toFixed(1)} KB`;
};

const MODEL_PACKS = [
  {
    pack: 'food',
    srcDir: 'kenney_raw/kenney_food-kit/Models/GLB format',
    files: [
      // Utensils / Stations (12)
      'cutting-board.glb', 'cutting-board-japanese.glb', 'cooking-knife-chopping.glb',
      'frying-pan.glb', 'pot-stew.glb', 'steamer.glb',
      'plate.glb', 'plate-broken.glb', 'barrel.glb', 'mug.glb', 'cup.glb', 'bowl.glb',
      // Menu 1: Burger (11)
      'bread.glb', 'meat-raw.glb', 'meat-patty.glb', 'meat-cooked.glb',
      'cheese.glb', 'cheese-cut.glb', 'tomato.glb', 'tomato-slice.glb',
      'burger.glb', 'burger-cheese.glb', 'burger-cheese-double.glb',
      // Menu 2: Sushi & Maki (11)
      'bag.glb', 'rice-ball.glb', 'fish.glb', 'egg.glb', 'egg-cooked.glb',
      'avocado.glb', 'advocado-half.glb',
      'sushi-salmon.glb', 'sushi-egg.glb', 'maki-salmon.glb', 'maki-vegetable.glb',
      // Menu 3: Fastfood & Pizza (10)
      'sausage.glb', 'hot-dog-raw.glb', 'hot-dog.glb',
      'bag-flat.glb', 'fries-empty.glb', 'fries.glb',
      'loaf-round.glb', 'pizza.glb', 'pizza-box.glb', 'corn-dog.glb',
      // Menu 4: Soup (8)
      'mushroom.glb', 'mushroom-half.glb', 'onion.glb', 'onion-half.glb',
      'carrot.glb', 'cabbage.glb', 'bowl-soup.glb', 'bowl-broth.glb',
      // Menu 5: Dessert & Coffee (10)
      'carton.glb', 'honey.glb', 'pancakes.glb', 'strawberry.glb',
      'waffle.glb', 'chocolate.glb', 'cupcake.glb', 'cup-coffee.glb',
      'ice-cream-cne.glb', 'ice-cream.glb',
    ],
  },
  {
    pack: 'platformer',
    srcDir: 'kenney_raw/kenney_platformer-kit/Models/GLB format',
    files: [
      'conveyor-belt.glb', 'crate.glb', 'crate-item.glb', 'crate-strong.glb',
      'button-round.glb', 'lever.glb', 'coin-gold.glb', 'star.glb', 'heart.glb', 'arrow.glb',
    ],
  },
  {
    pack: 'characters',
    srcDir: 'kenney_raw/kenney_mini-characters/Models/GLB format',
    files: [
      'character-worker.glb',
      'character-female-a.glb', 'character-female-b.glb', 'character-female-c.glb',
      'character-female-d.glb', 'character-female-e.glb', 'character-female-f.glb',
      'character-male-a.glb', 'character-male-b.glb', 'character-male-c.glb',
      'character-male-d.glb', 'character-male-e.glb', 'character-male-f.glb', 'character-male-g.glb',
      'character-robot.glb', 'character-alien.glb',
    ],
  },
  {
    pack: 'pets',
    srcDir: 'kenney_raw/kenney_cube-pets_3.0/Models/GLB format',
    files: [
      'animal-cat.glb', 'animal-dog.glb', 'animal-bunny.glb', 'animal-fox.glb',
      'animal-penguin.glb', 'animal-axolotl.glb', 'animal-crab.glb', 'animal-hamster.glb',
      'animal-mallard.glb',
      'animal-panda.glb', 'animal-dragon.glb', 'animal-unicorn.glb', 'animal-yeti.glb',
    ],
  },
  {
    pack: 'dungeon',
    srcDir: 'kenney_raw/kenney_mini-dungeon/Models/GLB format',
    files: [
      'table.glb', 'chair.glb', 'floor.glb', 'floor-detail.glb', 'wall.glb', 'wall-half.glb', 'chest.glb',
    ],
  },
  {
    pack: 'commercial',
    srcDir: 'kenney_raw/kenney_city-kit-commercial_2.1/Models/GLB format',
    files: ['detail-awning-wide.glb', 'detail-parasol-a.glb', 'detail-parasol-b.glb'],
  },
  {
    pack: 'suburban',
    srcDir: 'kenney_raw/kenney_city-kit-suburban_20/Models/GLB format',
    files: ['fence.glb', 'planter.glb', 'tree-small.glb'],
  },
];

const UI_ICONS = [
  // Emotes (14) - 96px
  ...['emote_heart.png', 'emote_heartBroken.png', 'emote_cash.png', 'emote_star.png', 'emote_stars.png',
    'emote_faceHappy.png', 'emote_faceAngry.png', 'emote_faceSad.png', 'emote_alert.png', 'emote_anger.png',
    'emote_exclamation.png', 'emote_drop.png', 'emote_idea.png', 'emote_cross.png'].map((f) => ({
    src: `kenney_2D_raw/kenney_emotes-pack/PNG/Vector/Style 2/${f}`,
    size: 96,
  })),
  // Board game icons (17) - 96px
  ...['fire.png', 'hourglass.png', 'dollar.png', 'crown_a.png', 'book_open.png', 'arrow_rotate.png',
    'hand.png', 'skull.png', 'shield.png', 'card_add.png', 'cards_shuffle.png',
    'direction_n.png', 'direction_e.png', 'direction_s.png', 'direction_w.png',
    'award.png', 'timer_CW_75.png'].map((f) => ({
    src: `kenney_2D_raw/kenney_board-game-icons/PNG/Double (128px)/${f}`,
    size: 64,
  })),
  // Game icons base (21) - 64px (trophy 96px)
  ...['audioOn.png', 'audioOff.png', 'musicOn.png', 'musicOff.png', 'singleplayer.png', 'multiplayer.png',
    'massiveMultiplayer.png', 'shoppingCart.png', 'trashcan.png', 'wrench.png', 'pause.png', 'home.png',
    'return.png', 'larger.png', 'smaller.png', 'checkmark.png', 'cross.png', 'warning.png', 'trophy.png',
    'fastForward.png', 'information.png'].map((f) => ({
    src: `kenney_2D_raw/kenney_game-icons-expansion/Game icons (base)/PNG/White/2x/${f}`,
    size: f === 'trophy.png' ? 96 : 64,
  })),
  // Extra game icons (2) - 64px
  ...['coin.png', 'key.png'].map((f) => ({
    src: `kenney_2D_raw/kenney_game-icons-expansion/PNG/White/2x/${f}`,
    size: 64,
  })),
];

const VFX_SHEETS = [
  { id: 'chop_chips', src: 'px_vfx2/effects/crafting/tree-chop-chips/lit/grid/sprite-sheet.png', cols: 8, rows: 3, frameCount: 18, frameMs: 60, loop: false, preload: true, blendMode: 'normal' },
  { id: 'cook_simmer', src: 'px_vfx2/effects/crafting/cooking-simmer/lit/grid/sprite-sheet.png', cols: 8, rows: 3, frameCount: 20, frameMs: 80, loop: true, preload: true, blendMode: 'normal' },
  { id: 'quench_steam', src: 'px_vfx2/effects/crafting/quench-steam/lit/grid/sprite-sheet.png', cols: 8, rows: 2, frameCount: 16, frameMs: 70, loop: false, preload: true, blendMode: 'normal' },
  { id: 'craft_complete', src: 'px_vfx2/effects/crafting/craft-complete/lit/grid/sprite-sheet.png', cols: 8, rows: 3, frameCount: 18, frameMs: 70, loop: false, preload: true, blendMode: 'additive' },
  { id: 'craft_fail', src: 'px_vfx2/effects/crafting/craft-fail-puff/lit/grid/sprite-sheet.png', cols: 8, rows: 2, frameCount: 16, frameMs: 75, loop: false, preload: true, blendMode: 'normal' },
  { id: 'water_splash', src: 'px_vfx2/effects/crafting/watering-splash/lit/grid/sprite-sheet.png', cols: 8, rows: 3, frameCount: 18, frameMs: 60, loop: true, preload: true, blendMode: 'normal' },
  { id: 'ground_flames', src: 'px_vfx2/effects/fire/ground-flames/lit/grid/sprite-sheet.png', cols: 8, rows: 2, frameCount: 16, frameMs: 75, loop: true, preload: true, blendMode: 'additive' },
  { id: 'alarm_beacon', src: 'px_vfx2/effects/hazards/alarm-beacon/lit/grid/sprite-sheet.png', cols: 8, rows: 2, frameCount: 12, frameMs: 65, loop: true, preload: true, blendMode: 'additive' },
  { id: 'emote_anger', src: 'px_vfx2/effects/emotes/anger-vein/lit/grid/sprite-sheet.png', cols: 8, rows: 2, frameCount: 12, frameMs: 70, loop: true, preload: true, blendMode: 'normal' },
  { id: 'emote_happy', src: 'px_vfx2/effects/emotes/happy-sparkles/lit/grid/sprite-sheet.png', cols: 8, rows: 3, frameCount: 20, frameMs: 75, loop: true, preload: true, blendMode: 'additive' },
  { id: 'emote_heart', src: 'px_vfx2/effects/emotes/heart-pop/lit/grid/sprite-sheet.png', cols: 8, rows: 2, frameCount: 10, frameMs: 70, loop: false, preload: true, blendMode: 'normal' },
  { id: 'emote_sweat', src: 'px_vfx2/effects/emotes/sweat-drop/lit/grid/sprite-sheet.png', cols: 8, rows: 2, frameCount: 13, frameMs: 70, loop: false, preload: true, blendMode: 'normal' },
  { id: 'emote_alert', src: 'px_vfx2/effects/emotes/alert-exclaim/lit/grid/sprite-sheet.png', cols: 8, rows: 2, frameCount: 13, frameMs: 70, loop: false, preload: true, blendMode: 'normal' },
  { id: 'dash_dust', src: 'px_vfx2/effects/smoke/dash-dust/lit/grid/sprite-sheet.png', cols: 8, rows: 2, frameCount: 13, frameMs: 60, loop: false, preload: true, blendMode: 'normal' },
  { id: 'coin_pickup', src: 'px_vfx2/effects/ui/coin-pickup/lit/grid/sprite-sheet.png', cols: 8, rows: 2, frameCount: 10, frameMs: 60, loop: false, preload: false, blendMode: 'additive' },
  { id: 'ice_slick', src: 'px_vfx2/effects/hazards/ice-slick-shimmer/lit/grid/sprite-sheet.png', cols: 8, rows: 2, frameCount: 12, frameMs: 75, loop: true, preload: false, blendMode: 'additive' },
  { id: 'firework_burst', src: 'px_vfx2/effects/explosions/firework-burst/lit/grid/sprite-sheet.png', cols: 8, rows: 3, frameCount: 23, frameMs: 65, loop: false, preload: false, blendMode: 'additive' },
  { id: 'fire_nova', src: 'px_vfx1/sheets/fire/fire_nova.png', cols: 10, rows: 1, frameCount: 10, frameMs: 65, loop: false, preload: false, blendMode: 'additive' },
  { id: 'holy_nova', src: 'px_vfx1/sheets/holy/holy_nova.png', cols: 10, rows: 1, frameCount: 10, frameMs: 65, loop: false, preload: false, blendMode: 'additive' },
];

const AUDIO_FILES = [
  // SFX (25)
  ...[
    'kenney_raw/kenney_impact-sounds/Audio/impactSoft_medium_000.ogg',
    'kenney_raw/kenney_impact-sounds/Audio/impactPlate_light_000.ogg',
    'kenney_raw/kenney_impact-sounds/Audio/impactPlate_medium_001.ogg',
    'kenney_raw/kenney_impact-sounds/Audio/impactBell_heavy_000.ogg',
    'kenney_raw/kenney_impact-sounds/Audio/impactGlass_heavy_000.ogg',
    'kenney_raw/kenney_rpg-audio/Audio/chop.ogg',
    'kenney_raw/kenney_rpg-audio/Audio/knifeSlice.ogg',
    'kenney_raw/kenney_rpg-audio/Audio/knifeSlice2.ogg',
    'kenney_raw/kenney_rpg-audio/Audio/metalPot1.ogg',
    'kenney_raw/kenney_rpg-audio/Audio/metalPot2.ogg',
    'kenney_raw/kenney_rpg-audio/Audio/handleCoins.ogg',
    'kenney_raw/kenney_rpg-audio/Audio/handleCoins2.ogg',
    'kenney_raw/kenney_rpg-audio/Audio/cloth1.ogg',
    'kenney_raw/kenney_rpg-audio/Audio/bookOpen.ogg',
    'kenney_raw/kenney_rpg-audio/Audio/bookFlip1.ogg',
    'kenney_raw/kenney_interface-sounds/Audio/click_002.ogg',
    'kenney_raw/kenney_interface-sounds/Audio/confirmation_002.ogg',
    'kenney_raw/kenney_interface-sounds/Audio/error_004.ogg',
    'kenney_raw/kenney_interface-sounds/Audio/glitch_001.ogg',
    'SFX_raw/zd_atk_chef_splash.wav',
    'SFX_raw/zd_boss_warning.wav',
    'SFX_raw/move.wav',
    'SFX_raw/zd_build_place.wav',
    'SFX_raw/zd_wave_horn.wav',
    'SFX_raw/zd_victory_fanfare.wav',
  ].map((src) => ({ src, group: 'sfx' })),
  // VO (17)
  ...[
    'kenney_raw/kenney_voiceover-pack/Female/ready.ogg',
    'kenney_raw/kenney_voiceover-pack/Female/set.ogg',
    'kenney_raw/kenney_voiceover-pack/Female/go.ogg',
    'kenney_raw/kenney_voiceover-pack/Female/3.ogg',
    'kenney_raw/kenney_voiceover-pack/Female/2.ogg',
    'kenney_raw/kenney_voiceover-pack/Female/1.ogg',
    'kenney_raw/kenney_voiceover-pack/Female/hurry_up.ogg',
    'kenney_raw/kenney_voiceover-pack/Female/time_over.ogg',
    'kenney_raw/kenney_voiceover-pack/Female/congratulations.ogg',
    'kenney_raw/kenney_voiceover-pack/Female/new_highscore.ogg',
    'kenney_raw/kenney_voiceover-pack/Female/game_over.ogg',
    'kenney_raw/kenney_voiceover-pack/Female/you_win.ogg',
    'kenney_raw/kenney_voiceover-pack/Female/you_lose.ogg',
    'kenney_raw/kenney_voiceover-pack-fighter/Audio/combo.ogg',
    'kenney_raw/kenney_voiceover-pack-fighter/Audio/combo_breaker.ogg',
    'kenney_raw/kenney_voiceover-pack-fighter/Audio/final_round.ogg',
    "kenney_raw/kenney_voiceover-pack-fighter/Audio/it's_a_tie.ogg",
  ].map((src) => ({ src, group: 'vo' })),
  // BGM (2)
  { src: 'SFX_raw/background_music/bgm_loop_Arcade_Synth-Pop_1.wav', group: 'bgm', outName: 'bgm_bistro_day.ogg' },
  { src: 'SFX_raw/background_music/bgm_loop_Upbeat_Action_Rock_1.wav', group: 'bgm', outName: 'bgm_rush_hour.ogg' },
];

async function run() {
  if (!fs.existsSync(SHARED_ASSETS)) {
    throw new Error(`shared_assets not found at: ${SHARED_ASSETS}`);
  }

  const ffmpegBin = resolveFfmpeg();
  const gltfBin = resolveGltfTransform();
  console.log('=== Pet Bistro Rush Asset Pipeline ===');
  console.log('sharp: ok | gltf-transform:', gltfBin ? 'ok' : 'MISSING', '| ffmpeg:', ffmpegBin || 'MISSING (fallback copy)');

  // Clean output directory for deterministic rebuild
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  ensureDir(OUT_DIR);

  const stats = {
    models: { raw: 0, out: 0, count: 0 },
    colormaps: { raw: 0, out: 0, count: 0 },
    ui: { raw: 0, out: 0, count: 0 },
    vfx: { raw: 0, out: 0, count: 0 },
    audio: { raw: 0, out: 0, count: 0 },
  };

  const manifest = {
    generatedAt: new Date().toISOString(),
    models: {},
    colormaps: {},
    ui: {},
    vfx: {},
    audio: { sfx: {}, vo: {}, bgm: {} },
    sizes: {},
  };

  // 1. 3D Models (7 isolated packs + 7 unique Textures/colormap.png)
  const colormapHashes = new Set();
  const glbJobs = [];
  const packWebpFiles = {};
  const tmpWebpDir = path.join(__dirname, '.tmp-pack-webp');
  ensureDir(tmpWebpDir);

  for (const { pack, srcDir, files } of MODEL_PACKS) {
    const outPackDir = path.join(OUT_DIR, 'models', pack);
    const outTexDir = path.join(outPackDir, 'Textures');
    ensureDir(outTexDir);

    // Copy & optimize pack's own colormap.png (keep whichever PNG is smaller)
    const srcCm = path.join(SHARED_ASSETS, srcDir, 'Textures/colormap.png');
    const dstCm = path.join(outTexDir, 'colormap.png');
    const cmBuf = fs.readFileSync(srcCm);
    const hash = sha256(cmBuf);
    if (colormapHashes.has(hash)) {
      throw new Error(`Duplicate colormap hash detected for pack ${pack}!`);
    }
    colormapHashes.add(hash);
    const cmOpt = await sharp(cmBuf).png({ compressionLevel: 9 }).toBuffer();
    fs.writeFileSync(dstCm, cmOpt.length < cmBuf.length ? cmOpt : cmBuf);

    // Also pre-encode this pack's colormap as WebP for embedding inside its GLBs
    const tmpWebp = path.join(tmpWebpDir, `${pack}.webp`);
    await sharp(cmBuf).webp({ quality: 92 }).toFile(tmpWebp);
    packWebpFiles[pack] = tmpWebp;

    stats.colormaps.raw += cmBuf.length;
    stats.colormaps.out += fileSize(dstCm);
    stats.colormaps.count++;
    manifest.colormaps[pack] = {
      file: `models/${pack}/Textures/colormap.png`,
      sha256: hash.slice(0, 16),
    };

    manifest.models[pack] = [];
    for (const f of files) {
      const srcGlb = path.join(SHARED_ASSETS, srcDir, f);
      const outName = slugify(f);
      const dstGlb = path.join(outPackDir, outName);
      if (!fs.existsSync(srcGlb)) throw new Error(`Missing GLB: ${srcGlb}`);
      glbJobs.push({ pack, src: srcGlb, dst: dstGlb, rel: `models/${pack}/${outName}` });
    }
    console.log(`  [3D] pack=${pack.padEnd(11)} files=${String(files.length).padStart(2)} colormapHash=${hash.slice(0, 12)}`);
  }

  // Run all 114 GLB optimizations in 1 single isolated Node process (no sharp/meshopt GLib conflict)
  const jobPath = path.join(__dirname, '.glb-jobs.tmp.json');
  fs.writeFileSync(jobPath, JSON.stringify({ jobs: glbJobs, packWebpFiles }));
  try {
    const out = execFileSync(process.execPath, [path.join(__dirname, 'compress-glbs.mjs'), jobPath], {
      encoding: 'utf8',
    });
    console.log(`  [3D] glTF-Transform batch: ${out.trim()}`);
  } finally {
    fs.rmSync(jobPath, { force: true });
    fs.rmSync(tmpWebpDir, { recursive: true, force: true });
  }

  for (const job of glbJobs) {
    const header = Buffer.alloc(4);
    const fd = fs.openSync(job.dst, 'r');
    fs.readSync(fd, header, 0, 4, 0);
    fs.closeSync(fd);
    if (header.toString('ascii') !== 'glTF') {
      throw new Error(`Invalid GLB header in ${job.dst}`);
    }
    stats.models.raw += fileSize(job.src);
    stats.models.out += fileSize(job.dst);
    stats.models.count++;
    manifest.models[job.pack].push(job.rel);
  }

  // 2. UI 2D Icons (54 WebP)
  const outUiDir = path.join(OUT_DIR, 'ui');
  ensureDir(outUiDir);
  for (const item of UI_ICONS) {
    const src = path.join(SHARED_ASSETS, item.src);
    if (!fs.existsSync(src)) throw new Error(`Missing UI icon: ${src}`);
    const outName = slugify(path.basename(item.src)).replace(/\.png$/, '.webp');
    const dst = path.join(outUiDir, outName);
    const key = path.basename(outName, '.webp');
    stats.ui.raw += fileSize(src);
    await sharp(src)
      .resize(item.size, item.size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp({ quality: 92, alphaQuality: 100 })
      .toFile(dst);
    stats.ui.out += fileSize(dst);
    stats.ui.count++;
    manifest.ui[key] = `ui/${outName}`;
  }
  console.log(`  [UI] icons=${stats.ui.count} (${fmtSize(stats.ui.raw)} -> ${fmtSize(stats.ui.out)})`);

  // 3. VFX Sprite-Sheets (19 WebP + vfx-manifest.json)
  const outVfxDir = path.join(OUT_DIR, 'vfx');
  ensureDir(outVfxDir);
  const vfxManifest = {};
  for (const v of VFX_SHEETS) {
    const src = path.join(SHARED_ASSETS, v.src);
    if (!fs.existsSync(src)) throw new Error(`Missing VFX: ${src}`);
    const meta = await sharp(src).metadata();
    const width = meta.width;
    const height = meta.height;
    if (!width || !height) throw new Error(`Unreadable VFX dims: ${src}`);
    if (width % v.cols !== 0 || height % v.rows !== 0) {
      throw new Error(`VFX ${v.id} dims ${width}x${height} not divisible by ${v.cols}x${v.rows}`);
    }
    const frameW = width / v.cols;
    const frameH = height / v.rows;
    const outName = `${v.id}.webp`;
    const dst = path.join(outVfxDir, outName);
    stats.vfx.raw += fileSize(src);
    await sharp(src).webp({ nearLossless: true, quality: 90, alphaQuality: 100 }).toFile(dst);
    stats.vfx.out += fileSize(dst);
    stats.vfx.count++;

    const entry = {
      file: `vfx/${outName}`,
      width,
      height,
      cols: v.cols,
      rows: v.rows,
      frameCount: v.frameCount,
      frameW,
      frameH,
      fps: Math.round((1000 / v.frameMs) * 10) / 10,
      loop: v.loop,
      preload: v.preload,
      blendMode: v.blendMode,
    };
    vfxManifest[v.id] = entry;
    manifest.vfx[v.id] = entry;
  }
  fs.writeFileSync(path.join(outVfxDir, 'vfx-manifest.json'), JSON.stringify(vfxManifest, null, 2));
  console.log(`  [VFX] sheets=${stats.vfx.count} (${fmtSize(stats.vfx.raw)} -> ${fmtSize(stats.vfx.out)})`);

  // 4. Audio (44 files: 25 SFX, 17 VO, 2 BGM)
  for (const group of ['sfx', 'vo', 'bgm']) {
    ensureDir(path.join(OUT_DIR, 'audio', group));
  }
  let audioFallbackCount = 0;
  for (const a of AUDIO_FILES) {
    const src = path.join(SHARED_ASSETS, a.src);
    if (!fs.existsSync(src)) throw new Error(`Missing audio: ${src}`);
    const baseOut = a.outName ? a.outName : slugify(path.basename(a.src)).replace(/\.wav$/, '.ogg');
    const dst = path.join(OUT_DIR, 'audio', a.group, baseOut);
    const key = path.basename(baseOut, path.extname(baseOut));
    stats.audio.raw += fileSize(src);

    let finalDst = dst;
    if (ffmpegBin) {
      const args = ['-y', '-i', src, '-vn', '-ac', '1'];
      if (a.group === 'sfx') {
        args.push('-ar', '24000', '-af', 'silenceremove=start_periods=1:start_threshold=-50dB:stop_periods=1:stop_threshold=-50dB', '-c:a', 'libvorbis', '-b:a', '64k');
      } else if (a.group === 'vo') {
        args.push('-ar', '22050', '-c:a', 'libvorbis', '-b:a', '48k');
      } else {
        // BGM: keep seamless loop without trimming
        args.push('-ar', '32000', '-c:a', 'libvorbis', '-b:a', '64k');
      }
      args.push(dst);
      try {
        execFileSync(ffmpegBin, args, { stdio: 'ignore' });
      } catch {
        // Retry without silence filter if filter emptied short clip
        const fallbackArgs = ['-y', '-i', src, '-vn', '-ac', '1', '-ar', '24000', '-c:a', 'libvorbis', '-b:a', '64k', dst];
        execFileSync(ffmpegBin, fallbackArgs, { stdio: 'ignore' });
      }
      // If silence trim accidentally made an empty file (< 600 bytes), re-encode without silenceremove
      if (fileSize(dst) < 600 && a.group === 'sfx') {
        execFileSync(ffmpegBin, ['-y', '-i', src, '-vn', '-ac', '1', '-ar', '24000', '-c:a', 'libvorbis', '-b:a', '64k', dst], { stdio: 'ignore' });
      }
    } else {
      const ext = path.extname(src).toLowerCase();
      finalDst = path.join(OUT_DIR, 'audio', a.group, path.basename(baseOut, '.ogg') + ext);
      fs.copyFileSync(src, finalDst);
      audioFallbackCount++;
    }
    stats.audio.out += fileSize(finalDst);
    stats.audio.count++;
    manifest.audio[a.group][key] = `audio/${a.group}/${path.basename(finalDst)}`;
  }
  console.log(`  [AUD] files=${stats.audio.count} (${fmtSize(stats.audio.raw)} -> ${fmtSize(stats.audio.out)}) fallback=${audioFallbackCount}`);

  // Compute totals
  const totalRaw = Object.values(stats).reduce((s, x) => s + x.raw, 0);
  const totalOut = Object.values(stats).reduce((s, x) => s + x.out, 0);
  manifest.sizes = {
    ...stats,
    total: { raw: totalRaw, out: totalOut },
  };
  fs.writeFileSync(path.join(OUT_DIR, 'assets-manifest.json'), JSON.stringify(manifest, null, 2));

  console.log('\n=== Asset Size Summary (Raw -> Compressed) ===');
  console.log(`Models (114 GLB) : ${fmtSize(stats.models.raw).padStart(9)} -> ${fmtSize(stats.models.out).padStart(9)}`);
  console.log(`Colormaps (7 PNG): ${fmtSize(stats.colormaps.raw).padStart(9)} -> ${fmtSize(stats.colormaps.out).padStart(9)}`);
  console.log(`UI Icons (54)    : ${fmtSize(stats.ui.raw).padStart(9)} -> ${fmtSize(stats.ui.out).padStart(9)}`);
  console.log(`VFX Sheets (19)  : ${fmtSize(stats.vfx.raw).padStart(9)} -> ${fmtSize(stats.vfx.out).padStart(9)}`);
  console.log(`Audio (44)       : ${fmtSize(stats.audio.raw).padStart(9)} -> ${fmtSize(stats.audio.out).padStart(9)}`);
  console.log(`----------------------------------------------`);
  console.log(`TOTAL            : ${fmtSize(totalRaw).padStart(9)} -> ${fmtSize(totalOut).padStart(9)} (${((1 - totalOut / totalRaw) * 100).toFixed(1)}% saved)`);

  if (totalOut > 6.0 * 1024 * 1024) {
    console.warn(`WARNING: Total asset size ${fmtSize(totalOut)} exceeds 6.00 MB budget!`);
  } else {
    console.log(`OK: Within 6.00 MB budget!`);
  }
}

run().catch((err) => {
  console.error('sync-assets failed:', err);
  process.exit(1);
});
