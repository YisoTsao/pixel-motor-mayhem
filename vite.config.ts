import { defineConfig } from 'vite'
import { readFile, readdir, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
// The Pixel Environment Lab (lab.html), the Environment Quality Lab
// (envlab.html), the Driftfizz V4 UI kit (uikit.html), the Vehicle Quality Lab (dev/vehicle-lab/, served at
// /dev/vehicle-lab/) and the Racing VFX Lab (vfxlab.html; its Blender previews
// load from art-source in dev only) are development pages: they ship in the
// static build but not in the CrazyGames platform package.
/**
 * M14 Moonlit Pass is not in the first release (2026-12-17, user). Its route
 * is OpenStreetMap / GSI data, so the platform package carries neither the
 * data nor the kit: the modules become stubs (the course is unreachable in
 * production builds, src/track.ts) and the public files are deleted.
 */
const withoutMoonlit = {
  name: 'without-moonlit',
  enforce: 'pre' as const,
  load(id: string) {
    const file = id.split('?')[0].replaceAll('\\', '/')
    if (file.endsWith('/world/sites/moonlitRoute.json'))
      return JSON.stringify({ length: 0, points: Array.from({ length: 8 }, (_, i) => [0, i * 10, 0, 13.5]) })
    if (file.endsWith('/world/sites/moonlit.ts')) return 'export const moonlitSite = undefined'
    if (file.endsWith('/world/dress/moonlit.ts')) return 'export const moonlitDress = undefined'
  },
  async writeBundle({ dir }: { dir?: string }) {
    if (!dir) throw new Error('CrazyGames build requires an output directory')
    for (const file of ['assets/moonlit-kit.glb', 'assets/moonlit-kit.json', 'assets/moonlit-world.bin', 'assets/courses/moonlit.webp', 'licenses/map-data.txt'])
      await unlink(join(dir, file))
  },
}
/**
 * rapier3d-compat carries its WebAssembly as base64 inside the script (4.3 MB,
 * parsed on every start). The package ships it as one gzipped file instead.
 */
const rapierFile = {
  name: 'rapier-file',
  enforce: 'pre' as const,
  apply: 'build' as const,
  transform(this: { emitFile(file: { type: 'asset'; name: string; source: Uint8Array }): string }, code: string, id: string) {
    if (!/rapier3d-compat\/dist\/rapier\.mjs/.test(id.replaceAll('\\', '/'))) return
    const inline = /\w+\.toByteArray\("(AGFzbQ[\w+/=]+)"\)\.buffer/.exec(code)
    if (!inline) throw new Error('rapier3d-compat: inlined WebAssembly not found')
    const file = this.emitFile({ type: 'asset', name: 'rapier.wasm.gz', source: gzipSync(Buffer.from(inline[1], 'base64'), { level: 9 }) })
    const load = `(async () => {
      const res = await fetch(import.meta.ROLLUP_FILE_URL_${file})
      if (!res.ok) throw new Error('Physics engine unavailable')
      const data = await res.arrayBuffer(), head = new Uint8Array(data, 0, 2)
      return head[0] === 0x1f && head[1] === 0x8b ? new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : data
    })()`
    return { code: code.replace(inline[0], () => load), map: null }
  },
}
/** Only for the art comparisons and the labs, which the package does not have. */
const unused = [
  'cherry.glb', 'cherry.json', 'cherry-stack.png', 'cherry-hd.glb', 'cherry-hd.json', 'cherry-hd-stack.png',
  'mudhound.glb', 'mudhound.json', 'mudhound-stack.png', 'pocketrocket.glb', 'pocketrocket.json', 'pocketrocket-stack.png',
  'nature-kit.glb', 'pixel-atlas.png', 'pixel-atlas.json',
]
/** Gzips the models and the nature kit (src/assetFile.ts unpacks them) and drops the unused files. */
const packAssets = {
  name: 'pack-assets',
  apply: 'build' as const,
  async writeBundle({ dir }: { dir?: string }) {
    if (!dir) throw new Error('CrazyGames build requires an output directory')
    const assets = join(dir, 'assets')
    for (const file of unused) await unlink(join(assets, file))
    for (const folder of [assets, join(assets, 'vehicles')])
      for (const file of await readdir(folder)) {
        if (!file.endsWith('.glb') && file !== 'nature-kit.json') continue
        const path = join(folder, file)
        await writeFile(path + '.gz', gzipSync(await readFile(path), { level: 9 }))
        await unlink(path)
      }
  },
}
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'crazygames' ? [withoutMoonlit, rapierFile, packAssets] : [],
  build: {
    rollupOptions: {
      input:
        mode === 'crazygames'
          ? { game: 'index.html' }
          : { game: 'index.html', inspect: 'inspect.html', lab: 'lab.html', envlab: 'envlab.html', vfxlab: 'vfxlab.html', uikit: 'uikit.html', vehiclelab: 'dev/vehicle-lab/index.html' },
      output: {
        manualChunks(id) {
          if (id.includes('/@dimforge/')) return 'rapier'
          if (id.includes('/three/')) return 'three'
        },
      },
    },
  },
}))
