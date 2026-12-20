import { describe, expect, it } from 'vitest'
import { getFaults } from '../engine/movementAnalyzer.js'
import { EXERCISES } from '../exercises/catalog.js'
import { guideBox, guidePose } from './figure.js'
import { STEPS, describeFault, partOf } from './steps.js'

const CASES = EXERCISES.flatMap((e) => e.views.map((view) => [e.id, view]))
const length = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

describe('guide', () => {
  it.each(CASES)('%s from the %s stays inside its box and moves without jumps', (id, view) => {
    const [x, y, w, h] = guideBox(id, view)
    let before
    for (let p = 0; p <= 1.0001; p += 0.02) {
      const pose = guidePose(id, Math.min(1, p), view)
      const points = [pose.head, ...pose.torso, ...pose.arms.flat(), ...pose.legs.flat()]
      expect(points.every((q) => q.x >= x && q.x <= x + w && q.y >= y && q.y <= y + h)).toBe(true)
      if (before) points.forEach((q, i) => expect(length(q, before[i])).toBeLessThan(0.12))
      before = points
    }
  })
  it('has steps for every exercise', () => {
    for (const { id } of EXERCISES) expect(STEPS[id].length).toBeGreaterThan(2)
  })
  it('names the body part that was wrong', () => {
    expect(describeFault(getFaults('squat').heels)).toBe('Footwork wrong. Keep your heels on the floor.')
    expect(partOf(getFaults('pushup').sag)).toBe('hips')
    expect(partOf(getFaults('bicep-curl').elbow)).toBe('arms')
    expect(partOf(getFaults('squat').lean)).toBe('torso')
    expect(partOf(getFaults('squat').tempo)).toBeNull()
  })
})
