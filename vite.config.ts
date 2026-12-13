import { defineConfig } from 'vite'
// The Pixel Environment Lab (lab.html), the Environment Quality Lab
// (envlab.html), the Vehicle Quality Lab (dev/vehicle-lab/, served at
// /dev/vehicle-lab/) and the Racing VFX Lab (vfxlab.html; its Blender previews
// load from art-source in dev only) are development pages: they ship in the
// static build but not in the CrazyGames platform package.
export default defineConfig(({ mode }) => ({
  base: './',
  build: {
    rollupOptions: {
      input:
        mode === 'crazygames'
          ? { game: 'index.html', inspect: 'inspect.html' }
          : { game: 'index.html', inspect: 'inspect.html', lab: 'lab.html', envlab: 'envlab.html', vfxlab: 'vfxlab.html', vehiclelab: 'dev/vehicle-lab/index.html' },
      output: {
        manualChunks(id) {
          if (id.includes('/@dimforge/')) return 'rapier'
          if (id.includes('/three/')) return 'three'
        },
      },
    },
  },
}))
