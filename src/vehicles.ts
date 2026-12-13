// Vehicle definitions: one record per car, read by physics, rendering and the
// cockpit camera. Adding a car means adding a record here plus its model asset;
// the controller in physics.ts is shared by every vehicle (VEHICLE_TUNING).
import type { Slot } from './parts'
import { catalog } from './vehicleCatalog'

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
  /**
   * Per-car drift character (V2.0, VEHICLE_PHYSICS_SPEC §3). Scales the rear
   * axle's grip release while drifting and the drift carry; 1 = the shared
   * tuning every car had before (V01-V03 omit them).
   */
  driftRearRelease?: number
  driftCarve?: number
  /** Front wheel radius and track when they differ from the rear (V2.0 cars). */
  radiusFront?: number
  trackFront?: number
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
  /**
   * V2.0 factory cars (GLB contract v3, tools/vehicles/factory): asset slug,
   * art status and stock colours for paint, second paint and decals.
   */
  art?: { contract: 3; slug: string; status: string; master: string; paint: string; paint2: string; decal: string }
  /** Stock exhaust tips (one entry per tip) of a v3 car, model space. */
  exhaust?: readonly { x: number; y: number; z: number; dx: number; dz: number; r: number }[]
  /** Body frame for the shop parts in src/kitModel.ts (anchors of V01-V03 live there). */
  kit?: {
    engine: readonly [number, number]
    rear: readonly [number, number]
    fin: readonly [number, number, number]
    body: { half: number; hood: number; hoodFront: number; hoodBack: number; deck: number; deckZ: number; roof: number; nose: number; tail: number; sill: number }
    /** Stock engine fills the bay (hood looks hidden); engine sits behind the cabin. */
    flags: { exposedEngine: boolean; engineDeck: boolean }
  }
  /** Driver seat for src/model.ts (V01-V03 keep theirs there). */
  seat?: { x: number; hip: readonly [number, number]; head: readonly [number, number]; hands: readonly [number, number] }
  /** Shop mount points (V2.0 shared parts, src/partsV2.ts). */
  mounts?: {
    spoiler: { pos: readonly number[]; span: number; maxHeight: number } | null
    hood: { pos: readonly number[]; maxHeight: number; requires?: string } | null
    roof: { pos: readonly number[]; maxHeight: number } | null
  }
  /** Garage price in tokens (V2.0 cars; V01-V03 are priced in profile.ts). */
  price?: number
}

const shared = {
  brake: 16,
  damping: 0.85,
  rest: 0.32,
  travel: 0.22,
  frequency: 3.2,
  stiffnessScale: 4,
}
const allSockets = ['engine', 'tires', 'suspension', 'rear'] as const

const v01Cockpit: CockpitView = {
  eyeForward: -0.1,
  eyeHeight: 1.62,
  aimDrop: 3,
  wheel: { y: 1.15, z: 0.52, rake: -0.42, scale: 0.72 },
  hood: { minZ: 0.65, maxY: 1.1 },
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
      target: 42,
      accel: 8.1,
      track: 1.6,
      base: 2.65,
      radius: 0.34,
      com: 0.52,
      steering: 0.9,
      grip: 1,
      offroad: 0.9,
    },
    // Hybrid smooth bodies come from tools/blender_smooth_cars.py; src/model.ts
    // keeps the voxel assets behind ?vehicleArt=voxel.
    asset: 'cherry-smooth.glb',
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
      target: 37,
      accel: 8.3,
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
    asset: 'mudhound-smooth.glb',
    paintMaterials: ['#B07E2A', '#D19D38', '#E8B84D'],
    tireWidth: 0.42,
    blurb: 'Open off-road buggy with a roll cage. Shrugs off dirt and jumps.',
    // Open tub: sit back behind the cowl, windscreen frame in view.
    cockpit: {
      eyeForward: -0.5,
      eyeHeight: 1.72,
      aimDrop: 2.8,
      wheel: { y: 1.24, z: 0.12, rake: -0.5, scale: 0.7 },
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
      target: 40,
      accel: 9.25,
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
    asset: 'pocketrocket-smooth.glb',
    paintMaterials: ['#2F7F7C', '#419E9B', '#5CB8B2'],
    tireWidth: 0.26,
    blurb: 'Tiny open kart with a rear air-cooled engine. Quick off the line, fragile in a crash.',
    // Low kart seat: nose and side pods frame the bottom of the view.
    cockpit: {
      eyeForward: -0.42,
      eyeHeight: 1.2,
      aimDrop: 2.4,
      wheel: { y: 0.78, z: 0.14, rake: -0.5, scale: 0.62 },
      hood: { minZ: -0.2, maxY: 0.75 },
      dash: false,
    },
    sockets: allSockets,
  },
  // V2.0 cars (V04-V07, V11, V12): generated from the blueprints
  // (tools/vehicles/catalog.ts); 'ready' once their art passed visual QA.
  ...catalog,
} as const satisfies Record<string, Omit<VehicleDefinition, 'id'> & { id: string }>

export type VehicleId = keyof typeof vehicles
export const vehicleIds = Object.keys(vehicles) as VehicleId[]
export const vehicle = (id: VehicleId): VehicleDefinition => vehicles[id]
/** Cars a player can select in races (lab chassis stay in the test lab). */
export const playableVehicles = () => vehicleIds.filter((id) => vehicles[id].status === 'ready')
/** A fresh, mutable copy of a car's chassis (the test-drive tuner edits it). */
export const chassisOf = (id: VehicleId): Chassis => ({ ...vehicles[id].chassis })

/**
 * Grid slot 0 is the player; bots rotate through the race cars. V2.0 cars
 * join the rotation (spec §17 AI cars); the order mixes old and new so every
 * grid of seven bots shows the whole roster's range.
 */
const botRotation: VehicleId[] = ['V02', 'V05', 'V03', 'V04', 'V06', 'V01', 'V07', 'V11', 'V12']
export function gridVehicle(slot: number, player: VehicleId): VehicleId {
  if (slot === 0) return player
  // The player's own car stays out of the bot list, so a grid shows eight cars.
  const bots = botRotation.filter((id) => id !== player && vehicles[id].status === 'ready')
  return bots[(slot - 1) % bots.length]
}
