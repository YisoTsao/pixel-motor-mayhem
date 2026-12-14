import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

/**
 * Driftfizz V4 garage (docs/redesign-v4/GARAGE_ENVIRONMENT_SPEC.md).
 *
 * The room is a Blender kit (tools/garage_v4/build.py → public/assets/
 * garage-v4.glb): every prop shares one 512² pixel atlas and is joined by
 * material, so the whole garage draws in six calls. The glTF materials are
 * swapped for the game's own: Lambert (picks up the comic / soft-band
 * shading like the rest of the game), a lightly glossy floor, unlit glow for
 * the skylight, windows, neon and lamps, and an additive floor bounce under
 * the turntable lamps. The turntable nodes turn with the showroom car.
 */
export interface GarageKit {
  root: T.Group
  /** Turntable deck and lamp ring; rotate with the car. */
  turntable: T.Object3D[]
  /** Glossy floor reflections (only the floor takes the environment map). */
  setEnvironment(texture: T.Texture): void
  dispose(): void
}

export async function loadGarageV4(anisotropy = 4): Promise<GarageKit> {
  const { scene } = await new GLTFLoader().loadAsync(import.meta.env.BASE_URL + 'assets/garage-v4.glb')
  let atlas: T.Texture | undefined
  scene.traverse((o) => {
    if (!atlas && o instanceof T.Mesh && (o.material as T.MeshStandardMaterial).map)
      atlas = (o.material as T.MeshStandardMaterial).map!
  })
  if (!atlas) throw new Error('garage-v4.glb: atlas missing')
  // Pixel art: crisp texels up close, mipmapped far away.
  atlas.magFilter = T.NearestFilter
  atlas.minFilter = T.LinearMipmapLinearFilter
  atlas.anisotropy = anisotropy
  atlas.colorSpace = T.SRGBColorSpace
  atlas.needsUpdate = true
  const map = atlas
  const lit = new T.MeshLambertMaterial({ map, alphaTest: 0.5 })
  const materials: Record<string, T.Material> = {
    GarageLit: lit,
    TurntableLit: lit,
    // Floor: roughness 0.5 (spec 0.45–0.65) under the garage environment map
    // gives a soft sheen without a mirror.
    GarageFloor: new T.MeshStandardMaterial({ map, color: '#d2c9ba', roughness: 0.5, metalness: 0, envMapIntensity: 0.32 }),
    GarageGlow: new T.MeshBasicMaterial({ map, alphaTest: 0.5, fog: false }),
    TurntableGlow: new T.MeshBasicMaterial({ map, fog: false }),
    GarageGlowAdd: new T.MeshBasicMaterial({
      map,
      transparent: true,
      opacity: 0.42,
      blending: T.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  }
  const root = new T.Group()
  root.name = 'garage-v4'
  const turntable: T.Object3D[] = []
  const meshes: T.Mesh[] = []
  scene.traverse((o) => {
    if (o instanceof T.Mesh) meshes.push(o)
  })
  for (const mesh of meshes) {
    const name = mesh.name || (mesh.material as T.Material).name
    const key = Object.keys(materials).find((k) => name === k || (mesh.material as T.Material).name === k)
    const old = mesh.material as T.Material
    if (key) mesh.material = materials[key]
    old.dispose()
    mesh.castShadow = key === 'GarageLit' || key === 'TurntableLit'
    mesh.receiveShadow = key === 'GarageLit' || key === 'GarageFloor' || key === 'TurntableLit'
    if (key === 'GarageGlowAdd') mesh.renderOrder = 2
    mesh.updateMatrixWorld(true)
    const placed = new T.Mesh(mesh.geometry, mesh.material)
    placed.name = key ?? name
    placed.applyMatrix4(mesh.matrixWorld)
    placed.castShadow = mesh.castShadow
    placed.receiveShadow = mesh.receiveShadow
    placed.renderOrder = mesh.renderOrder
    // main.ts shadowFlags(): glow never takes part, the floor only receives.
    if (key?.includes('Glow')) placed.userData.noShadow = true
    if (key === 'GarageFloor') placed.userData.receiveOnly = true
    if (key?.startsWith('Turntable')) {
      // Re-centre on the turntable axis (0, 0.35) so it can spin in place.
      const pivot = new T.Group()
      pivot.position.set(0, 0, 0.35)
      placed.position.z -= 0.35
      pivot.add(placed)
      root.add(pivot)
      turntable.push(pivot)
    } else root.add(placed)
  }
  return {
    root,
    turntable,
    setEnvironment(texture) {
      const floor = materials.GarageFloor as T.MeshStandardMaterial
      floor.envMap = texture
      floor.needsUpdate = true
    },
    dispose() {
      root.traverse((o) => {
        if (o instanceof T.Mesh) o.geometry.dispose()
      })
      for (const m of new Set(Object.values(materials))) m.dispose()
      map.dispose()
    },
  }
}

/** Light rig for the V4 garage: skylight key, warm pendant fill, cool bounce. */
export function garageLights(scene: T.Scene) {
  scene.background = new T.Color('#f6ead6')
  const hemi = new T.HemisphereLight('#fff3df', '#a89377', 1.5)
  scene.add(hemi)
  const make = (color: string, intensity: number, x: number, y: number, z: number) => {
    const light = new T.DirectionalLight(color, intensity)
    light.position.set(x, y, z)
    scene.add(light, light.target)
    return light
  }
  // Key: daylight through the left skylight, slanting down to the right.
  const key = make('#ffe9c4', 1.8, -5, 8, 4)
  make('#e6f3ff', 0.55, 4, 5, 6)
  // Warm pendant / jukebox bounce from the back right (UI_ART_001 warmth).
  make('#ffc98a', 0.6, 6, 4, -6)
  return key
}
