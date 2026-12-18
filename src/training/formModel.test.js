import { describe, expect, it } from 'vitest'
import { createRecorder } from '../data/sampleFormat.js'
import { squatDepthAt, squatLandmarks } from '../testing/squatModel.js'
import { extractFeatures } from './features.js'
import { decide, predict, trainAndTest, trainModel } from './formModel.js'

// Repeatable random numbers, so the test can't pass or fail by luck.
function seeded(seed) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}
const random = seeded(7)
const between = (a, b) => a + random() * (b - a)

function rep({ lean, scale = 1, depth = 1 }) {
  const recorder = createRecorder()
  for (let t = 700; t <= 3600; t += 33) recorder.add(squatLandmarks(squatDepthAt(t, { depth }), { lean, scale, noise: 0.004, random }), t)
  return { frames: recorder.cut(2600, 3600), aspect: 16 / 9, view: 'side' }
}
/** People differ in size and natural lean. The pretend rules miss half of the wrong reps. */
function examples({ people, reps, shuffled = false }) {
  return Array.from({ length: people }, (_, person) => {
    const own = between(-4, 4), scale = between(0.75, 1)
    return Array.from({ length: reps }, (_, i) => {
      const wrong = i % 2 === 1
      const x = extractFeatures(rep({ lean: (wrong ? between(56, 66) : between(32, 44)) + own, scale, depth: between(0.9, 1) }))
      const label = shuffled ? random() < 0.5 : wrong
      return { x, wrong: label, errors: label ? ['lean'] : [], person: `p${person}`, ruleFaults: wrong && i % 4 === 1 ? ['lean'] : [] }
    })
  }).flat()
}

describe('form model', () => {
  it('reads a rep the same at any size', () => {
    const a = extractFeatures(rep({ lean: 40 })), b = extractFeatures(rep({ lean: 40, scale: 0.7 }))
    expect(a.length).toBe(b.length)
    const far = a.filter((v, i) => Math.abs(v - b[i]) > Math.max(6, Math.abs(v) * 0.12))
    expect(far.length).toBeLessThan(a.length * 0.1)
  })
  it('learns from reviewed reps and beats rules that miss half the mistakes', () => {
    const { model, metrics } = trainAndTest(examples({ people: 10, reps: 12 }))
    expect(metrics).toMatchObject({ right: 60, wrong: 60, people: 10, errors: ['lean'] })
    expect(metrics.rules).toBeCloseTo(0.75, 1)
    expect(metrics.accuracy).toBeGreaterThan(0.9)
    const bad = predict(model, extractFeatures(rep({ lean: 64 })))
    expect(decide([], bad)).toEqual(['lean'])
    expect(decide(['lean'], predict(model, extractFeatures(rep({ lean: 36 }))))).toEqual([])
  }, 30000)
  it('does not claim skill it lacks: random labels score like a coin flip', () => {
    const { metrics } = trainAndTest(examples({ people: 8, reps: 14, shuffled: true }))
    expect(metrics.accuracy).toBeLessThan(0.7)
  }, 30000)
  it('waits for enough reps and people', () => {
    expect(trainAndTest(examples({ people: 2, reps: 30 })).model).toBeNull()
    expect(trainAndTest(examples({ people: 4, reps: 4 })).model).toBeNull()
    expect(trainModel(examples({ people: 1, reps: 1 }))).toBeNull()
  })
  it('leaves the rules in charge when unsure, unreadable or out of date', () => {
    expect(decide(['lean'], { wrong: 0.5, errors: {} })).toEqual(['lean'])
    expect(decide(['lean'], null)).toEqual(['lean'])
    expect(decide([], { wrong: 0.9, errors: { lean: 0.2 } })).toEqual([])
    expect(predict({ features: 0, mean: [1] }, [1])).toBeNull()
    expect(predict(null, [1])).toBeNull()
  })
})
