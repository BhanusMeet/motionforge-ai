import { describe, expect, it } from 'vitest'
import { squatLandmarks } from '../testing/squatModel.js'
import { createHandRaise, isOneHandRaised } from './handRaise.js'
import { LM } from './landmarks.js'
import { getThresholds } from './movementAnalyzer.js'

const pose = ({ left, right, view = 'front' } = {}) => {
  const lm = squatLandmarks(0, { view })
  if (left) lm[LM.LEFT_WRIST] = { x: 0.55, y: 0.05, visibility: 0.9 }
  if (right) lm[LM.RIGHT_WRIST] = { x: 0.45, y: 0.05, visibility: 0.9 }
  return lm
}

describe('raising a hand', () => {
  it('needs exactly one hand above the head', () => {
    expect(isOneHandRaised(pose())).toBe(false)
    expect(isOneHandRaised(pose({ left: true }))).toBe(true)
    expect(isOneHandRaised(pose({ left: true, view: 'side' }))).toBe(true)
    expect(isOneHandRaised(pose({ left: true, right: true }))).toBe(false)
    expect(isOneHandRaised(null)).toBe(false)
  })
  it('is never triggered by squatting', () => {
    for (let d = 0; d <= 1; d += 0.05) for (const view of ['side', 'front']) expect(isOneHandRaised(squatLandmarks(d, { view }))).toBe(false)
  })
  it('fires once per hold and again after lowering', () => {
    const button = createHandRaise({ holdMs: 1000 })
    const up = pose({ left: true })
    const fires = []
    for (let t = 0; t < 8000; t += 50) {
      const raised = t < 3000 || t > 5000
      const glitch = t === 500
      if (button(raised && !glitch ? up : pose(), t).fired) fires.push(t)
    }
    expect(fires).toHaveLength(2)
    expect(fires[0]).toBeLessThan(1100)
  })
  it('ignores a short wave', () => {
    const button = createHandRaise({ holdMs: 1000 })
    for (let t = 0; t < 3000; t += 50) expect(button(t < 600 ? pose({ left: true }) : pose(), t).fired).toBe(false)
  })
})

describe('learning from corrections', () => {
  const rep = (lean, label = 'right') => ({ faults: ['lean'], metrics: { lean }, label })

  it('needs several corrections before it changes anything', () => {
    expect(getThresholds('squat', { reps: [rep(58), rep(58)] }).learned).toEqual({})
    expect(getThresholds('squat', { reps: [rep(58, null), rep(58, null), rep(58, 'wrong')] }).learned).toEqual({})
  })
  it('moves the limit to fit the person, within bounds', () => {
    expect(getThresholds('squat', { reps: [58, 59, 60].map((v) => rep(v)) }).values.maxLean).toBeCloseTo(61.95)
    expect(getThresholds('squat', { reps: [89, 89, 89].map((v) => rep(v)) }).values.maxLean).toBe(68)
  })
  it('starts from the training level', () => {
    expect(getThresholds('squat', { level: 'beginner' }).values.goodDepth).toBe(0.7)
    expect(getThresholds('squat', { level: 'intermediate' }).values.goodDepth).toBe(0.8)
  })
})
