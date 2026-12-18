import { describe, expect, it } from 'vitest'
import { EXERCISES } from '../exercises/catalog.js'
import { measureJointAngles } from './angleCalculator.js'
import { createFeedbackEngine } from './feedbackEngine.js'
import { JOINTS, LANDMARK_COUNT, LM, REGIONS } from './landmarks.js'
import { checkPosition, createSteadyFlag } from './positionCheck.js'

const ASPECT = 16 / 9
const regions = Object.keys(REGIONS)

/** A standing person. `width` is shoulder width relative to height; `scale` is height in the frame. */
function person({ cx = 0.5, scale = 0.8, width = 0.2 } = {}) {
  const lm = Array.from({ length: LANDMARK_COUNT }, () => ({ x: cx, y: 0.5, z: 0, visibility: 1 }))
  const top = 0.5 - scale / 2
  const row = (l, r, y, w = width) => {
    lm[l] = { x: cx + (w * scale) / 2 / ASPECT, y: top + y * scale, z: 0, visibility: 1 }
    lm[r] = { ...lm[l], x: cx - (w * scale) / 2 / ASPECT }
  }
  lm[LM.NOSE] = { x: cx, y: top, z: 0, visibility: 1 }
  row(LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, 0.15)
  row(LM.LEFT_ELBOW, LM.RIGHT_ELBOW, 0.32)
  row(LM.LEFT_WRIST, LM.RIGHT_WRIST, 0.48)
  row(LM.LEFT_HIP, LM.RIGHT_HIP, 0.48, width * 0.6)
  row(LM.LEFT_KNEE, LM.RIGHT_KNEE, 0.72, width * 0.6)
  row(LM.LEFT_ANKLE, LM.RIGHT_ANKLE, 0.95, width * 0.6)
  row(LM.LEFT_FOOT_INDEX, LM.RIGHT_FOOT_INDEX, 1, width * 0.6)
  return lm
}
const check = (lm, view = 'front') => checkPosition(lm, { aspect: ASPECT, view, regions })
const okOf = (result, id) => result.checks.find((c) => c.id === id).ok

describe('checkPosition', () => {
  it('accepts a well placed person', () => {
    expect(check(person())).toMatchObject({ ready: true, message: 'You are in position.' })
  })
  it('never claims a pass it could not judge', () => {
    const result = check(null)
    expect(result.ready).toBe(false)
    expect(result.checks.map((c) => c.ok)).toEqual([false, null, null, null, null])
  })
  it('names the missing body part', () => {
    const lm = person()
    lm[LM.LEFT_FOOT_INDEX].y = 1.1 // guessed outside the frame
    expect(check(lm).message).toContain("can't see your feet")
  })
  it('detects distance and centering', () => {
    expect(check(person({ scale: 0.3 })).message).toBe('Move closer to the camera.')
    expect(check(person({ scale: 0.98 })).message).toBe('Step back a little.')
    expect(check(person({ cx: 0.2 })).message).toBe('Move toward the middle of the frame.')
  })
  it('accepts full-body distance for upper-body exercises', () => {
    const curl = EXERCISES.find((e) => e.id === 'bicep-curl')
    const result = checkPosition(person({ scale: 0.85 }), { aspect: ASPECT, view: 'front', ...curl })
    expect(result.ready).toBe(true)
  })
  it('tells front from side', () => {
    expect(check(person({ width: 0.04 })).message).toBe('Turn to face the camera.')
    expect(check(person({ width: 0.25 }), 'side').message).toBe('Turn side-on to the camera.')
    expect(check(person({ width: 0.04 }), 'side').ready).toBe(true)
  })
  it('allows a hidden far side only in side view', () => {
    const lm = person({ width: 0.04 })
    for (const i of [LM.RIGHT_ELBOW, LM.RIGHT_WRIST, LM.RIGHT_KNEE]) lm[i].visibility = 0.1
    expect(okOf(check(lm, 'side'), 'body')).toBe(true)
    expect(okOf(check(lm, 'front'), 'body')).toBe(false)
  })
})

describe('createSteadyFlag', () => {
  it('ignores flicker and switches after the hold time', () => {
    const flag = createSteadyFlag({ onMs: 500, offMs: 300 })
    expect(flag(true, 0)).toBe(false)
    expect(flag(false, 400)).toBe(false)
    expect(flag(true, 450)).toBe(false)
    expect(flag(true, 960)).toBe(true)
    expect(flag(false, 1000)).toBe(true)
    expect(flag(false, 1300)).toBe(false)
  })
})

describe('createFeedbackEngine', () => {
  it('settles, cools down and does not repeat itself', () => {
    const said = []
    const engine = createFeedbackEngine({ speak: (m) => said.push(m), settleMs: 500, cooldownMs: 3000, repeatMs: 10000 })
    engine.update('A', 0)
    expect(said).toEqual([])
    engine.update('A', 500)
    engine.update('A', 600)
    expect(said).toEqual(['A'])
    engine.update('B', 700)
    engine.update('B', 1300) // cooling down
    expect(said).toEqual(['A'])
    engine.update('B', 3600)
    expect(said).toEqual(['A', 'B'])
    engine.update('A', 7000)
    engine.update('A', 8000) // same message too soon
    engine.update(null, 9000)
    expect(said).toEqual(['A', 'B'])
    engine.update('A', 10400)
    engine.update('A', 11000)
    expect(said).toEqual(['A', 'B', 'A'])
  })
})

describe('announce', () => {
  it('always says the number and only sometimes the advice', () => {
    const said = []
    const engine = createFeedbackEngine({ speak: () => {}, queue: (m) => said.push(m), repeatMs: 10000 })
    engine.announce('1', 'Go slightly lower.', 0)
    engine.announce('2', 'Go slightly lower.', 3000)
    engine.announce('3', null, 6000)
    engine.announce(null, 'Go slightly lower.', 7000)
    engine.announce('4', 'Go slightly lower.', 11000)
    expect(said).toEqual(['1. Go slightly lower.', '2', '3', '4. Go slightly lower.'])
  })
})

describe('measureJointAngles', () => {
  it('measures visible joints and leaves hidden ones null', () => {
    const lm = person()
    lm[LM.RIGHT_KNEE].visibility = 0.1
    const { knee } = measureJointAngles(lm, ['knee'], { aspect: ASPECT })
    expect(knee.left).toBeGreaterThan(170)
    expect(knee.right).toBeNull()
  })
})

describe('exercise catalog', () => {
  it('only refers to regions, joints and views that exist', () => {
    expect(new Set(EXERCISES.map((e) => e.id)).size).toBe(EXERCISES.length)
    for (const e of EXERCISES) {
      expect(e.regions.every((r) => r in REGIONS)).toBe(true)
      expect(e.joints.every((j) => j in JOINTS)).toBe(true)
      expect(e.views.every((v) => v === 'side' || v === 'front')).toBe(true)
    }
  })
})
