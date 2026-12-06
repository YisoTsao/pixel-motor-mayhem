import { defineConfig } from 'vite'
// The Pixel Environment Lab (lab.html) is a development page: it ships in the
// static build but not in the CrazyGames platform package.
export default defineConfig(({ mode }) => ({
  base: './',
  build: {
    rollupOptions: {
      input:
        mode === 'crazygames'
          ? { game: 'index.html', inspect: 'inspect.html' }
          : { game: 'index.html', inspect: 'inspect.html', lab: 'lab.html' },
      output: {
        manualChunks(id) {
          if (id.includes('/@dimforge/')) return 'rapier'
          if (id.includes('/three/')) return 'three'
        },
      },
    },
  },
}))
