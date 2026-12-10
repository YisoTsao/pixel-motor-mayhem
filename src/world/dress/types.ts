import type { Placement } from '../kit'
import type { DressContext } from '../setpieces'
import type { Terrain } from '../terrain'
// Site dressing: which guardrail each stretch gets, the landmarks (kit
// buildings, bridge, tunnel, gantry, massifs) and the scatter placements
// (trees, shrubs, rocks). Scatter is pure data so tools/bake-world.ts can
// bake it without the kit loaded.

export interface ScatterContext {
  terrain: Terrain
  ground: (x: number, z: number) => number
}
export interface Dress {
  railKind(i: number): 'steel' | 'wood' | 'concrete'
  /** Places the landmarks; may return a per-frame animator (seconds). */
  landmarks(ctx: DressContext): void | ((seconds: number) => void)
  scatter(ctx: ScatterContext): Placement[]
}
