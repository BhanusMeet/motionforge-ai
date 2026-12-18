import { describe, expect, it } from 'vitest'
import { createRecorder } from '../data/sampleFormat.js'
import { squatDepthAt, squatLandmarks } from '../testing/squatModel.js'
import { extractFeatures } from './features.js'
import { decidePersonal, emptyPersonal, isTrusted, learnSession, personalChance } from './personalModel.js'

let s = 11
const random = () => (s = (s * 16807) % 2147483647) / 2147483647
const between = (a, b) => a + random() * (b - a)
function features(lean) {
  const recorder = createRecorder()
  for (let t = 700; t <= 3600; t += 33) recorder.add(squatLandmarks(squatDepthAt(t, { depth: between(0.9, 1) }), { lean, noise: 0.003, random }), t)
  return extractFeatures({ frames: recorder.cut(2600, 3600), aspect: 16 / 9, view: 'side' })
}
/** Someone built to lean: up to 50 degrees is fine for them, and past 60 is not. The rules call anything over 45 wrong. */
function session(size, { correct = true } = {}) {
  return Array.from({ length: size }, (_, i) => {
    const bad = i % 3 === 2
    const lean = bad ? between(60, 66) : between(40, 50)
    const rules = lean > 45 ? ['lean'] : []
    const label = correct && !bad && rules.length ? 'right' : null
    return { x: features(lean), faults: rules, rules, label }
  })
}

describe('personal model', () => {
  it('stays quiet until it agrees with the person more often than the rules', () => {
    let model = learnSession(undefined, session(6))
    expect(isTrusted(model)).toBe(false)
    expect(decidePersonal(['lean'], model, features(48))).toEqual(['lean'])
    for (let i = 0; i < 5; i++) model = learnSession(model, session(9))
    expect(model.test.model).toBeGreaterThan(model.test.rules)
    expect(isTrusted(model)).toBe(true)
    expect(decidePersonal(['lean'], model, features(46))).toEqual([]) // fine for this person
    expect(decidePersonal(['lean'], model, features(64))).toEqual(['lean']) // still wrong
    expect(decidePersonal([], model, features(64))).toEqual(['personal']) // even when the rules miss it
  })
  it('never takes over when nobody corrects anything: it would only repeat the app', () => {
    let model
    for (let i = 0; i < 8; i++) model = learnSession(model, session(9, { correct: false }))
    expect(isTrusted(model)).toBe(false)
  })
  it('loses nothing by deleting recordings: two sessions equal one long one', () => {
    const a = session(6), b = session(6)
    const steps = learnSession(learnSession(undefined, a), b)
    const once = learnSession(undefined, [...a, ...b])
    expect(steps.reps).toBe(12)
    steps.right.mean.forEach((v, i) => expect(v).toBeCloseTo(once.right.mean[i], 6))
    steps.wrong.spread.forEach((v, i) => expect(v).toBeCloseTo(once.wrong.spread[i], 6))
  })
  it('has no opinion from one kind of rep only, and skips unreadable ones', () => {
    const model = learnSession(undefined, session(9).filter((r) => r.faults.length === 0))
    expect(personalChance(model, features(40))).toBeNull()
    expect(learnSession(emptyPersonal(), [{ x: null, faults: [], rules: [], label: null }]).reps).toBe(0)
    expect(JSON.stringify(learnSession(undefined, session(9))).length).toBeLessThan(20000)
  })
})
