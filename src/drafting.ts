import R from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { Car, dt } from './physics'
export function updateDraft(cars: Car[]) {
  const poses = cars.map((c) => ({
    p: new Vector3().copy(c.body.translation()),
    forward: new Vector3(0, 0, 1).applyQuaternion(new Quaternion().copy(c.body.rotation())),
  }))
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i],
      { p, forward } = poses[i]
    const candidate =
      c.contacts >= 2 &&
      c.speed > 5 &&
      !c.boosting &&
      c.freeze === 0 &&
      c.impactCooldown === 0 &&
      poses.some((other, j) => {
        if (i === j || forward.dot(other.forward) < 0.94) return false
        const offset = other.p.clone().sub(p),
          range = offset.length()
        if (
          range < 3 ||
          range > 10 ||
          forward.dot(offset.multiplyScalar(1 / range)) < Math.cos(Math.PI / 9)
        )
          return false
        return !c.world.castRay(
          new R.Ray(p, offset),
          range,
          true,
          R.QueryFilterFlags.EXCLUDE_DYNAMIC | R.QueryFilterFlags.EXCLUDE_SENSORS,
        )
      })
    c.draftTime = candidate ? c.draftTime + dt : 0
    if (c.draftTime >= 0.8) {
      const remaining = Math.max(0, 16 * dt - c.driftEnergyThisTick)
      c.energy = Math.min(100, c.energy + Math.min(4 * dt, remaining))
    }
  }
}
