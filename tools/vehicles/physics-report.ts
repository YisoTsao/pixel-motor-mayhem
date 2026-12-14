// Physics report for V2.0 (docs/vehicles/VEHICLE_PHYSICS_SPEC §4): the same
// scripted runs for each car (tools/vehicles/physicsRuns.ts). Prints a table
// and a fingerprint of every per-tick state, so a change that must leave a car
// untouched can be checked bit for bit against another checkout.
// Usage: npx tsx tools/vehicles/physics-report.ts [V01 V02 ...] [--json out.json]
import R from '@dimforge/rapier3d-compat'
import { writeFileSync } from 'node:fs'
import { vehicleIds } from '../../src/vehicles'
import { report } from './physicsRuns'

await R.init()
const args = process.argv.slice(2)
const jsonAt = args.indexOf('--json')
const jsonOut = jsonAt >= 0 ? args[jsonAt + 1] : undefined
const ids = args.filter((a, i) => /^V\d\d$/.test(a) && (jsonAt < 0 || i !== jsonAt + 1)) as typeof vehicleIds
const rows = (ids.length ? ids : vehicleIds).map(report)
console.log('| car | 0-100 s | top km/h (30 s) | 100-0 m | drift slip avg ° | drift >12° s | drift start s | drift peak yaw rad/s | drift turned ° | drift exit km/h | grip yaw rad/s | fingerprint |')
console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |')
for (const r of rows)
  console.log(`| ${r.id} | ${r.to100} | ${r.top} | ${r.brake100} | ${r.driftSlipAvg} | ${r.driftHeldS} | ${r.driftStartS} | ${r.driftPeakYaw} | ${r.driftTurnedDeg} | ${r.driftExitKmh} | ${r.gripYaw} | ${r.fingerprint} |`)
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(rows, null, 1) + '\n')
