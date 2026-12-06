import type { Camera } from 'three'
// Per-frame hook for the 3D courses that main.ts can import statically
// without pulling the world modules into the main chunk: the scenery module
// registers its updater here when it builds.
let updater: ((camera: Camera, seconds: number) => void) | undefined
export function setWorldFrame(update: typeof updater) {
  updater = update
}
export function worldFrame(camera: Camera, seconds: number) {
  updater?.(camera, seconds)
}
