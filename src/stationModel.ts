import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { combinePaintedParts } from './coloredMesh'

export async function loadStationModel() {
  const { scene } = await new GLTFLoader().loadAsync(
    import.meta.env.BASE_URL + 'assets/motorville-soda-station.glb',
  )
  combinePaintedParts(scene)
  scene.name = 'Motorville Soda Station'
  return scene
}
