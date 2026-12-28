import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';

const jobFile = process.argv[2];
if (!jobFile) {
  console.error('Usage: node compress-glbs.mjs <jobs.json>');
  process.exit(1);
}
const { jobs, packWebpFiles } = JSON.parse(fs.readFileSync(jobFile, 'utf8'));

// Load the 7 pre-encoded WebP colormaps (encoded by sync-assets.mjs before calling this script)
const packWebpBufs = {};
for (const [pack, filePath] of Object.entries(packWebpFiles)) {
  packWebpBufs[pack] = new Uint8Array(fs.readFileSync(filePath));
}

await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

let optimizedCount = 0;
let fallbackCount = 0;

for (const { pack, src, dst } of jobs) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  try {
    const doc = await io.read(src);
    const webpBuf = packWebpBufs[pack];

    // Embed this pack's own WebP colormap directly inside the GLB (0 cross-pack overwrite!)
    if (webpBuf) {
      for (const tex of doc.getRoot().listTextures()) {
        tex.setImage(webpBuf);
        tex.setMimeType('image/webp');
        tex.setURI('');
      }
    }

    doc.createExtension(EXTMeshoptCompression).setRequired(true);

    await doc.transform(
      dedup(),
      weld({ tolerance: 0.0001 }),
      prune(),
      meshopt({ encoder: MeshoptEncoder, level: 'high' })
    );
    await io.write(dst, doc);
    optimizedCount++;
  } catch (err) {
    console.error(`Fallback for ${path.basename(src)}: ${err.message}`);
    fs.copyFileSync(src, dst);
    fallbackCount++;
  }
}
console.log(JSON.stringify({ optimizedCount, fallbackCount }));
