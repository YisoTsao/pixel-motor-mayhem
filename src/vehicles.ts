// Vehicle definitions: one record per car, read by physics, rendering and the
// cockpit camera. Adding a car means adding a record here plus its model asset;
// the controller in physics.ts is shared by every vehicle (VEHICLE_TUNING).
import type { Slot } from './parts'

/** SI chassis values consumed by the Rapier controller. */
export interface Chassis {
  mass: number
  /** Asphalt top speed, m/s. */
  target: number
  accel: number
  brake: number
  track: number
  base: number
  radius: number
  /** Centre of mass height above ground, m. */
  com: number
  frequency: number
  damping: number
  rest: number
  travel: number
  steering: number
  stiffnessScale: number
  grip: number
  /** Off-road speed multiplier (capped at 1 by the controller). */
  offroad: number
}

export interface CockpitView {
  /** Eye position relative to the body origin: metres forward and up. */
  eyeForward: number
  eyeHeight: number
  /** Downward offset of the aim point 20 m ahead, m. */
  aimDrop: number
  /** Steering wheel placement inside the cabin group. */
  wheel: { y: number; z: number; rake: number; scale: number }
  /** Body triangles kept in first person: z >= minZ and y <= maxY (hood, cowl). */
  hood: { minZ: number; maxY: number }
  /** Solid dash boards (V01 closed cabin); open cars use their sculpted cowl. */
  dash: boolean
}

export interface VehicleDefinition {
  id: VehicleId
  name: string
  role: string
  /** ready: model, cockpit and balance pass. lab: physics only (test lab). */
  status: 'ready' | 'lab'
  chassis: Chassis
  /** Runtime model asset in public/assets. */
  asset: string
  /** Body material names the garage paint replaces: dark, mid, light shade. */
  paintMaterials: readonly [string, string, string]
  /** Tyre width, m. */
  tireWidth: number
  /** Short line shown in the car select. */
  blurb: string
  cockpit: CockpitView
  /** Performance part slots the car accepts. */
  sockets: readonly Slot[]
}

const shared = {
  brake: 14,
  damping: 0.85,
  rest: 0.32,
  travel: 0.22,
  frequency: 3.2,
  stiffnessScale: 4,
}
const allSockets = ['engine', 'tires', 'suspension', 'rear'] as const

const v01Cockpit: CockpitView = {
  eyeForward: -0.05,
  eyeHeight: 1.31,
  aimDrop: 0.42,
  wheel: { y: 0.93, z: 0.47, rake: -0.3, scale: 0.82 },
  hood: { minZ: 0.65, maxY: 1.0 },
  dash: true,
}

export const vehicles = {
  V01: {
    id: 'V01',
    name: 'Cherry Bomb',
    role: 'All-rounder',
    status: 'ready',
    chassis: {
      ...shared,
      mass: 1000,
      target: 28.6,
      accel: 9,
      track: 1.6,
      base: 2.65,
      radius: 0.34,
      com: 0.52,
      steering: 0.9,
      grip: 1,
      offroad: 0.9,
    },
    asset: 'cherry.glb',
    paintMaterials: ['#AC3335', '#C63832', '#E14E3E'],
    tireWidth: 0.31,
    blurb: 'Long-nose muscle car. Top speed and slipstream, weak in mud.',
    cockpit: v01Cockpit,
    sockets: allSockets,
  },
  V02: {
    id: 'V02',
    name: 'Mud Hound',
    role: 'Off-road',
    status: 'ready',
    chassis: {
      ...shared,
      mass: 1100,
      target: 24.7,
      accel: 9.27,
      track: 1.68,
      base: 2.35,
      radius: 0.43,
      com: 0.68,
      steering: 1.05,
      grip: 1.04,
      offroad: 1.22,
      travel: 0.28,
      frequency: 2.8,
    },
    asset: 'mudhound.glb',
    paintMaterials: ['#B07E2A', '#D19D38', '#E8B84D'],
    tireWidth: 0.42,
    blurb: 'Open off-road buggy with a roll cage. Shrugs off dirt and jumps.',
    // Open tub: sit back behind the cowl, windscreen frame in view.
    cockpit: {
      eyeForward: -0.5,
      eyeHeight: 1.5,
      aimDrop: 0.5,
      wheel: { y: 1.0, z: 0.02, rake: -0.55, scale: 0.68 },
      hood: { minZ: 0.3, maxY: 1.35 },
      dash: false,
    },
    sockets: allSockets,
  },
  V03: {
    id: 'V03',
    name: 'Pocket Rocket',
    role: 'Light and quick',
    status: 'ready',
    chassis: {
      ...shared,
      mass: 650,
      target: 26,
      accel: 10.44,
      track: 1.32,
      base: 1.7,
      radius: 0.25,
      com: 0.35,
      steering: 1.18,
      grip: 1.08,
      offroad: 0.92,
      travel: 0.12,
      frequency: 3.8,
    },
    asset: 'pocketrocket.glb',
    paintMaterials: ['#2F7F7C', '#419E9B', '#5CB8B2'],
    tireWidth: 0.26,
    blurb: 'Tiny open kart with a rear air-cooled engine. Quick off the line, fragile in a crash.',
    // Low kart seat: nose and side pods frame the bottom of the view.
    cockpit: {
      eyeForward: -0.42,
      eyeHeight: 0.98,
      aimDrop: 0.35,
      wheel: { y: 0.56, z: -0.08, rake: -0.75, scale: 0.62 },
      hood: { minZ: -0.2, maxY: 0.75 },
      dash: false,
    },
    sockets: allSockets,
  },
} as const satisfies Record<string, Omit<VehicleDefinition, 'id'> & { id: string }>

export type VehicleId = keyof typeof vehicles
export const vehicleIds = Object.keys(vehicles) as VehicleId[]
export const vehicle = (id: VehicleId): VehicleDefinition => vehicles[id]
/** Cars a player can select in races (lab chassis stay in the test lab). */
export const playableVehicles = () => vehicleIds.filter((id) => vehicles[id].status === 'ready')
/** A fresh, mutable copy of a car's chassis (the test-drive tuner edits it). */
export const chassisOf = (id: VehicleId): Chassis => ({ ...vehicles[id].chassis })

/** Grid slot 0 is the player; bots rotate through the other race cars. */
const botRotation: VehicleId[] = ['V02', 'V03', 'V01']
export const gridVehicle = (slot: number, player: VehicleId): VehicleId =>
  slot === 0 ? player : botRotation[(slot - 1) % botRotation.length]
