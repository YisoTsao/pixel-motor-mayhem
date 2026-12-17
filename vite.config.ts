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
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'crazygames' ? [withoutMoonlit, {
    name: 'compress-vehicle-assets',
    apply: 'build',
    async writeBundle({ dir }) {
      if (!dir) throw new Error('CrazyGames build requires an output directory')
      const vehicles = join(dir, 'assets', 'vehicles')
      for (const file of await readdir(vehicles)) {
        if (!file.endsWith('.glb')) continue
        const path = join(vehicles, file)
        await writeFile(path + '.gz', gzipSync(await readFile(path), { level: 9 }))
        await unlink(path)
      }
    },
  }] : [],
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
