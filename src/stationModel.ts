import { loadGlb } from './assetFile'
import { combinePaintedParts } from './coloredMesh'

export async function loadStationModel() {
  const { scene } = await loadGlb('motorville-soda-station.glb')
  combinePaintedParts(scene)
  scene.name = 'Motorville Soda Station'
  return scene
}
