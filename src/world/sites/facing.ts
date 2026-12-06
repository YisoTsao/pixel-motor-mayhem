import { line, nearby } from '../../track'
/** Yaw that turns a kit building's front (+z) toward the nearest road. */
export function facing(x: number, z: number) {
  const p = line[nearby(x, z).index]
  return Math.atan2(p.x - x, p.z - z)
}
