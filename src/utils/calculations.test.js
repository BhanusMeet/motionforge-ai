import { describe, expect, it } from 'vitest'
import {
  calculateAngle, calculateBodyAlignment, calculateDistance, calculateMidpoint, calculateSymmetry,
  validateLandmarkVisibility,
} from './calculations.js'

const p = (x, y, visibility = 1) => ({ x, y, z: 0, visibility })

describe('calculateAngle', () => {
  it('measures right and straight angles', () => {
    expect(calculateAngle(p(0, 0), p(0, 1), p(1, 1))).toBeCloseTo(90)
    expect(calculateAngle(p(0, 0), p(0, 1), p(0, 2))).toBeCloseTo(180)
  })
  it('corrects for frame aspect ratio', () => {
    // A true 45 degree line on a 1600x900 frame: 180px across, 180px down.
    const args = [p(0.5, 0.3), p(0.5, 0.5), p(0.5 + 180 / 1600, 0.3)]
    expect(calculateAngle(...args, 16 / 9)).toBeCloseTo(45)
    expect(calculateAngle(...args)).not.toBeCloseTo(45, 0)
  })
  it('returns null for missing or coincident points', () => {
    expect(calculateAngle(undefined, p(0, 1), p(1, 1))).toBeNull()
    expect(calculateAngle(p(0, 1), p(0, 1), p(1, 1))).toBeNull()
  })
})

describe('other helpers', () => {
  it('measures distance in frame heights', () => {
    expect(calculateDistance(p(0, 0), p(0.5, 0), 2)).toBeCloseTo(1)
    expect(calculateDistance(p(0, 0), null)).toBeNull()
  })
  it('finds midpoints with the lower visibility', () => {
    expect(calculateMidpoint(p(0, 0, 0.9), p(1, 1, 0.2))).toMatchObject({ x: 0.5, y: 0.5, visibility: 0.2 })
  })
  it('describes alignment', () => {
    const upright = calculateBodyAlignment(p(0, 0), p(0, 1), p(0, 2))
    expect(upright.deviation).toBeCloseTo(0)
    expect(upright.lean).toBeCloseTo(0)
    expect(calculateBodyAlignment(p(0, 0), p(1, 0), p(2, 0)).lean).toBeCloseTo(90)
  })
  it('scores symmetry', () => {
    expect(calculateSymmetry(90, 90)).toBe(1)
    expect(calculateSymmetry(90, 180)).toBe(0)
    expect(calculateSymmetry(null, 90)).toBeNull()
  })
  it('rejects landmarks that are faint, off-frame or absent', () => {
    const lm = [p(0.5, 0.5), p(0.5, 0.5, 0.1), p(0.5, 1.2)]
    expect(validateLandmarkVisibility(lm, [0]).ok).toBe(true)
    expect(validateLandmarkVisibility(lm, [0, 1, 2, 3]).missing).toEqual([1, 2, 3])
    expect(validateLandmarkVisibility(null, [0]).ok).toBe(false)
  })
})
