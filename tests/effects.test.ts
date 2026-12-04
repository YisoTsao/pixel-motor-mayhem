import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { SkidMarks, tireScrub } from '../src/effects'
import type { Car } from '../src/physics'

function fakeCar(slip: number) {
  const pose = { x: 0, y: 0.5, z: 0 }
  return {
    pose,
    car: {
      config: { track: 1.6, base: 2.6, com: 0.5 },
      contacts: 4,
      speed: 20,
      slip,
      braking: 0,
      drift: 0,
      wheelLoad: [1, 1, 1, 1],
      compression: [0.1, 0.1, 0.1, 0.1],
      surfaceFactor: 1,
      body: { translation: () => ({ ...pose }), rotation: () => ({ x: 0, y: 0, z: 0, w: 1 }) },
    } as unknown as Car,
  }
}

test('rear tires leave marks only while they scrub', () => {
  const marks = new SkidMarks(new T.Scene(), 16)
  const grip = fakeCar(0.02),
    slide = fakeCar(0.5)
  assert.equal(tireScrub(grip.car), 0)
  assert.ok(tireScrub(slide.car) > 0.5)
  for (let i = 0; i < 20; i++) {
    grip.pose.z = slide.pose.z = i * 0.4
    marks.update([grip.car, slide.car], i / 60, true)
  }
  // Two rear wheels on the sliding car, 19 steps each; the ring keeps 16.
  assert.equal(marks.written, 38)
  const y = (marks.mesh.geometry.getAttribute('position').array as Float32Array)[1]
  assert.ok(Math.abs(y - 0.136) < 1e-6, 'marks sit on the ground under the rear tires')
})

test('marks stop when effects are off and a big jump does not draw a streak', () => {
  const marks = new SkidMarks(new T.Scene(), 16),
    slide = fakeCar(0.5)
  marks.update([slide.car], 0, false)
  slide.pose.z = 1
  marks.update([slide.car], 0.1, false)
  assert.equal(marks.written, 0)
  marks.update([slide.car], 0.2, true)
  slide.pose.z = 40
  marks.update([slide.car], 0.3, true)
  assert.equal(marks.written, 0)
})
