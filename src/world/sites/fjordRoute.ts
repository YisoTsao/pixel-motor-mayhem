import { CatmullRomCurve3, Vector3 } from 'three'

// Original switchbacks inspired by the views along Norway's Ørnevegen.
// East-facing tangents at both ends leave room for the sprint's hidden return.
const controls = [
  [-405, -340],
  [-240, -340],
  [-120, -303],
  [3, -323],
  [175, -306],
  [216, -287],
  [226, -254],
  [209, -225],
  [165, -213],
  [38, -225],
  [-110, -206],
  [-176, -205],
  [-210, -187],
  [-220, -154],
  [-197, -122],
  [-138, -118],
  [10, -146],
  [130, -120],
  [255, -115],
  [293, -91],
  [293, -53],
  [261, -31],
  [130, -29],
  [0, -12],
  [-130, -40],
  [-254, -23],
  [-286, 6],
  [-280, 43],
  [-239, 62],
  [-85, 58],
  [71, 83],
  [160, 64],
  [201, 83],
  [207, 116],
  [185, 144],
  [84, 154],
  [-55, 134],
  [-184, 160],
  [-219, 190],
  [-210, 225],
  [-171, 244],
  [-54, 240],
  [80, 285],
  [222, 282],
  [387, 282],
]
const spine = new CatmullRomCurve3(controls.map(([x, z]) => new Vector3(x, 0, z)))
spine.arcLengthDivisions = 1800
export const fjordLength = spine.getLength()
// Gentle landing at the quayside. Heights are a function of road distance.
const steps = 240
export const fjordPoints = spine
  .getSpacedPoints(steps)
  .map(({ x, z }, i): [number, number, number, number] => {
    const t = i / steps
    return [x, z, 9 + 230 * (1 - t) ** 1.18, 13.5]
  })
