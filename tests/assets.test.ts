import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const ASSETS = path.join(ROOT, 'client/public/assets');

function walkFiles(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

describe('Asset Pipeline, Render Free, 0-Emoji & Compliance Audit', () => {
  it('verifies assets-manifest.json, vfx-manifest.json, 7 distinct colormaps, and valid magic headers', () => {
    const manifestPath = path.join(ASSETS, 'assets-manifest.json');
    const vfxPath = path.join(ASSETS, 'vfx/vfx-manifest.json');
    expect(fs.existsSync(manifestPath)).toBe(true);
    expect(fs.existsSync(vfxPath)).toBe(true);

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const vfxManifest = JSON.parse(fs.readFileSync(vfxPath, 'utf8'));

    // 7 distinct pack colormaps
    const packHashes = new Set<string>();
    const packs = Object.keys(manifest.colormaps);
    expect(packs.length).toBe(7);
    for (const pack of packs) {
      const entry = manifest.colormaps[pack];
      expect(packHashes.has(entry.sha256)).toBe(false);
      packHashes.add(entry.sha256);
      const cmFile = path.join(ASSETS, entry.file);
      expect(fs.existsSync(cmFile)).toBe(true);
      const buf = fs.readFileSync(cmFile);
      expect(buf.slice(0, 4).toString('hex')).toBe('89504e47'); // PNG
    }

    // All GLB models exist and have glTF magic header
    let glbCount = 0;
    for (const list of Object.values(manifest.models) as string[][]) {
      for (const rel of list) {
        const p = path.join(ASSETS, rel);
        expect(fs.existsSync(p), `Missing GLB ${rel}`).toBe(true);
        const buf = fs.readFileSync(p);
        expect(buf.length).toBeGreaterThan(0);
        expect(buf.slice(0, 4).toString('ascii')).toBe('glTF');
        glbCount++;
      }
    }
    expect(glbCount).toBe(114);

    // All UI icons exist and are WebP
    for (const rel of Object.values(manifest.ui) as string[]) {
      const p = path.join(ASSETS, rel);
      expect(fs.existsSync(p), `Missing UI ${rel}`).toBe(true);
      const buf = fs.readFileSync(p);
      expect(buf.slice(0, 4).toString('ascii')).toBe('RIFF');
      expect(buf.slice(8, 12).toString('ascii')).toBe('WEBP');
    }

    // All VFX sprite-sheets exist, divisible by cols x rows
    for (const [id, v] of Object.entries(vfxManifest) as Array<[string, { file: string; width: number; height: number; cols: number; rows: number }]>) {
      const p = path.join(ASSETS, v.file);
      expect(fs.existsSync(p), `Missing VFX ${id}`).toBe(true);
      expect(v.width % v.cols).toBe(0);
      expect(v.height % v.rows).toBe(0);
    }

    // All audio files exist with valid OggS header
    for (const group of ['sfx', 'vo', 'bgm']) {
      for (const rel of Object.values(manifest.audio[group]) as string[]) {
        const p = path.join(ASSETS, rel);
        expect(fs.existsSync(p), `Missing audio ${rel}`).toBe(true);
        const buf = fs.readFileSync(p);
        expect(buf.length).toBeGreaterThan(0);
        expect(buf.slice(0, 4).toString('ascii')).toBe('OggS');
      }
    }
  });

  it('keeps total client/public/assets/ size within 6.0 MB budget', () => {
    const files = walkFiles(ASSETS);
    const totalBytes = files.reduce((s, f) => s + fs.statSync(f).size, 0);
    expect(totalBytes).toBeLessThanOrEqual(6.0 * 1024 * 1024);
  });

  it('contains 0 Unicode emojis, 0 pixelfx_raw refs, and 0 external CDN URLs in source code', () => {
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const srcDirs = [
      path.join(ROOT, 'shared/src'),
      path.join(ROOT, 'server/src'),
      path.join(ROOT, 'client/src'),
    ];
    for (const dir of srcDirs) {
      for (const file of walkFiles(dir)) {
        if (!/\.(ts|tsx|css)$/.test(file)) continue;
        const text = fs.readFileSync(file, 'utf8');
        expect(emojiRe.test(text), `Emoji found in ${file}`).toBe(false);
        expect(text.includes('pixelfx_raw'), `pixelfx_raw found in ${file}`).toBe(false);
        expect(/https?:\/\/(cdn\.|fonts\.googleapis|unpkg\.com|jsdelivr)/i.test(text), `External CDN in ${file}`).toBe(false);
      }
    }
  });

  it('keeps root package.json free of native asset tools and has valid render.yaml', () => {
    const rootPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    const allDeps = { ...rootPkg.dependencies, ...rootPkg.devDependencies };
    expect(allDeps.sharp).toBeUndefined();
    expect(allDeps['@gltf-transform/cli']).toBeUndefined();
    expect(allDeps['ffmpeg-static']).toBeUndefined();
    expect(rootPkg.workspaces).not.toContain('scripts');

    const renderYaml = fs.readFileSync(path.join(ROOT, 'render.yaml'), 'utf8');
    expect(renderYaml).toContain('plan: free');
    expect(renderYaml).toContain('healthCheckPath: /healthz');
    expect(renderYaml).toContain('startCommand: npm start');
  });
});
