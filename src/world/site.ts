import type { Vector3 } from 'three'
// Geography of one 3D course (M11–M13). The world system in src/world/
// (terrain, road, water, scatter, bake) is shared; each site only describes
// its land, water, landmarks and terrain tiles. Pure data plus height
// functions: no three.js scene objects, so Node tools and tests can use it.

/** A river or lava flow: polyline [x, z, surface level]. */
export interface RiverDef {
  kind: 'water' | 'lava'
  points: [number, number, number][]
  /** Index of a waterfall lip; the next point is the plunge pool. */
  lip?: number
  /** Ribbon half width above the lip, and below it (start, end). */
  half: [number, number, number]
  /** Canyon: bed half width, wall slope, bed depth (above / below the lip). */
  canyon: { half: [number, number]; wall: [number, number]; depth: [number, number]; reach: number }
  /** Flow speed in tiles per second (above / below). */
  speed: [number, number]
  /**
   * Raise a high shelf round the stream above the lip (M11's waterfall
   * leaves a plateau). Off for a spring that rises on lower ground.
   */
  shelf?: boolean
}
export interface LakeDef {
  kind: 'water' | 'lava'
  x: number
  z: number
  rx: number
  rz: number
  level: number
  /** Basin depth at the centre and the rim slope (m per unit radius). */
  depth: number
  rim: number
}
/** Inputs to the per-vertex material weights. */
export interface WeightInput {
  x: number
  z: number
  y: number
  /** Normal y (1 flat, 0 vertical). */
  ny: number
  /** Distance to the road centreline, m. */
  road: number
  /** Nearest river: distance, surface level, below its waterfall. */
  river: { distance: number; level: number; below: boolean; kind: 'water' | 'lava' }
  /** Smallest normalised lake radius (< 1 inside). */
  lake: number
}
/**
 * Terrain tile slots, in shader order: grass (two variants), dirt, rock
 * (steep side, flat top), alt (snow / paving / lava crust), sand, gravel.
 */
export interface TerrainTiles {
  grass: [string, string]
  dirt: string
  rock: [string, string]
  alt: string
  sand: string
  gravel: string
}
export interface Look {
  sky: string
  fog: string
  fogDensity: number
  skyTop: string
  skyHorizon: string
}

export interface SiteDef {
  /** Playable terrain grid (5 m). */
  grid: { x0: number; x1: number; z0: number; z1: number; step: number }
  /** Area where terrain gets a collider (the rest is scenery). */
  collide: { x0: number; x1: number; z0: number; z1: number }
  /**
   * Detailed terrain only within this distance of the road (m); the far
   * field covers the rest. Long point-to-point courses (M14) set it.
   */
  corridor?: number
  /** Flat shoulder beyond the asphalt, including clearance for roadside lamps. */
  shoulder?: number
  /** Far-field terrain half size, m. */
  farRadius: number
  /** Sea level when the course is on the coast (an ocean plane is drawn). */
  sea?: number
  sections: { id: number; name: string; at: [number, number] }[]
  /**
   * Centreline points on the bridge deck / inside the tunnel bore; `starts`
   * holds the section start indices.
   */
  bridge: (p: Vector3, i: number, starts: number[]) => boolean
  tunnel: (p: Vector3, i: number, starts: number[]) => boolean
  rivers: RiverDef[]
  lakes: LakeDef[]
  /** Kit buildings on flat pads: [asset, x, z, yaw, pad radius]. */
  buildings: [string, number, number, number, number][]
  /** Extra flat pads (lookouts, plazas): [x, z, radius]. */
  pads: [number, number, number][]
  /** Height before rivers, lakes, pads and the road shape it. */
  natural(x: number, z: number, c: SiteContext): number
  /** Extra far-field relief (outside the playable grid). */
  far?(x: number, z: number, h: number): number
  /** Site carving after rivers and lakes (quays, craters), before pads. */
  shape?(x: number, z: number, h: number): number
  weights(v: WeightInput): [number, number, number, number, number, number]
  /** Road surface tile on the bridge (default asphalt; M13's rope bridge is planked). */
  bridgeDeck?: string
  tiles: TerrainTiles
  look: Look
  /**
   * Night course: self-lit atlas tiles and their glow (windows, lamps), and
   * the light rig main.ts uses instead of the day sun.
   */
  night?: {
    sky?: 'dawn' | 'sunset' | 'aurora'
    direction?: [number, number, number]
    glow: [string, number][]
    /** Hemisphere sky and ground colours and intensity. */
    hemisphere: [string, string, number]
    /** Moonlight colour and intensity (casts the shadows). */
    moon: [string, number]
    /** Car headlight beam strength (0 off). */
    headlights: number
  }
}
/** Values derived from the centreline that the height functions may use. */
export interface SiteContext {
  tunnelMid: Vector3
  bridgeMid: Vector3
  /** Road elevation extended over the land, and distance to the road. */
  field(x: number, z: number): { y: number; d: number }
}
