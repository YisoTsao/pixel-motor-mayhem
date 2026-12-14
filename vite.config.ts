import { defineConfig } from 'vite'
import { readFile, readdir, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
// The Pixel Environment Lab (lab.html), the Environment Quality Lab
// (envlab.html), the Driftfizz V4 UI kit (uikit.html), the Vehicle Quality Lab (dev/vehicle-lab/, served at
// /dev/vehicle-lab/) and the Racing VFX Lab (vfxlab.html; its Blender previews
// load from art-source in dev only) are development pages: they ship in the
// static build but not in the CrazyGames platform package.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'crazygames' ? [{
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
