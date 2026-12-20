import { describe, expect, it } from 'vitest'
import { createAnalyzer, getFaults, getThresholds } from '../engine/movementAnalyzer.js'
import { MOVEMENTS } from '../guide/movements.js'
import { squatDepthAt } from '../guide/squatModel.js'
import { EXERCISES, getExercise } from './catalog.js'

const ASPECT = 16 / 9
const random = () => {
  let seed = 7
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

/** Plays three reps, or a hold, and returns what the analyzer reported. */
function play(id, options = {}, { range = 1, pace = {}, seconds = 12, fps = 30, view = options.view ?? getExercise(id).views[0] } = {}) {
  const analyzer = createAnalyzer(id, { view })
  const events = []
  const seen = new Set()
  const noise = { noise: 0.002, random: random() }
  const hold = getExercise(id).type === 'hold'
  let last
  for (let t = 0; t < seconds * 1000; t += 1000 / fps) {
    const p = hold ? 1 : squatDepthAt(t, { depth: range, ...pace })
    last = analyzer.update(MOVEMENTS[id](p, { view, ...noise, ...options }), t, ASPECT)
    last.faults.forEach((f) => seen.add(f))
    if (last.event) events.push(last.event)
  }
  return { reps: events.filter((e) => e.type === 'rep'), partials: events.filter((e) => e.type === 'partial'), seen, last }
}

// How far to move for a rep that is clearly too small. Angles don't grow evenly with the figure's movement.
const SMALL = { 'front-kick': 0.7, 'glute-bridge': 0.5, 'jumping-jack': 0.6 }
const REP_IDS = Object.keys(MOVEMENTS).filter((id) => getExercise(id).type === 'reps')

describe('every rep exercise', () => {
  it.each(REP_IDS)('%s: counts good reps and calls them right', (id) => {
    const { reps } = play(id)
    expect(reps.map((r) => r.faults)).toEqual([[], [], []])
    expect(reps[0].score).toBe(100)
  })
  it.each(REP_IDS)('%s: counts the same at 12 frames per second', (id) => {
    expect(play(id, {}, { fps: 12 }).reps).toHaveLength(3)
  })
  it.each(REP_IDS)('%s: counts nothing while standing in the start position', (id) => {
    const { reps, partials } = play(id, {}, { range: 0 })
    expect(reps.length + partials.length).toBe(0)
  })
  it.each(REP_IDS)('%s: says when the range is too small', (id) => {
    const { reps, partials } = play(id, {}, { range: SMALL[id] ?? 0.68 })
    expect(reps.length + partials.length).toBe(3)
    expect([...reps, ...partials].every((r) => r.faults.includes('depth'))).toBe(true)
  })
  it.each(REP_IDS.filter((id) => getFaults(id).tempo))('%s: says when the movement is too fast', (id) => {
    const { reps } = play(id, {}, { pace: { lower: 250, rise: 500 } })
    expect(reps.length).toBeGreaterThan(0)
    expect(reps.every((r) => r.faults.includes('tempo'))).toBe(true)
  })
  it.each(REP_IDS)('%s: gives up the rep when the body disappears', (id) => {
    const analyzer = createAnalyzer(id, { view: getExercise(id).views[0] })
    for (let t = 0; t < 2000; t += 33) analyzer.update(MOVEMENTS[id](squatDepthAt(t), { view: getExercise(id).views[0] }), t, ASPECT)
    for (let t = 2000; t < 3000; t += 33) expect(analyzer.update(null, t, ASPECT).event).toBe(null)
  })
})

describe('front kick', () => {
  it.each(['side', 'front'])('counts good kicks from the %s', (view) => {
    for (const fps of [12, 30]) expect(play('front-kick', { view }, { fps }).reps.map((r) => r.faults)).toEqual([[], [], []])
  })
})

describe('moving to another spot', () => {
  it('recovers after the start position changed', () => {
    const analyzer = createAnalyzer('glute-bridge', { view: 'side' })
    let reps = 0
    for (let t = 0; t < 30000; t += 33) {
      const feet = t < 4000 ? 0.2 : 0.33
      const result = analyzer.update(MOVEMENTS['glute-bridge'](t < 18000 ? 0 : squatDepthAt(t - 18000), { feet }), t, ASPECT)
      if (result.event?.type === 'rep') reps += 1
    }
    expect(reps).toBe(3)
  })
})

describe('wrong movement is marked wrong', () => {
  it.each([
    ['pushup', { sag: 0.16 }, 'sag'],
    ['pushup', { sag: -0.22 }, 'pike'],
    ['lunge', { lean: 40 }, 'lean'],
    ['lunge', { step: 0.12 }, 'step'],
    ['bicep-curl', { drift: 45 }, 'elbow'],
    ['bicep-curl', { view: 'side', swing: 22 }, 'swing'],
    ['shoulder-press', { uneven: 0.1 }, 'uneven'],
    ['shoulder-press', { tilt: 0.03 }, 'tilt'],
    ['lateral-raise', { bent: 80 }, 'bent'],
    ['lateral-raise', { top: 130 }, 'high'],
    ['lateral-raise', { uneven: 32 }, 'uneven'],
    ['romanian-deadlift', { knees: 75 }, 'squatting'],
    ['romanian-deadlift', { reach: 45 }, 'away'],
    ['glute-bridge', { feet: 0.33 }, 'feet'],
    ['glute-bridge', { heelRise: 0.07 }, 'heels'],
    ['lunge', { heelRise: 0.07 }, 'heels'],
    ['romanian-deadlift', { heelRise: 0.07 }, 'heels'],
    ['front-kick', { view: 'side', heelRise: 0.08 }, 'heels'],
    ['front-kick', { view: 'front', chamber: false }, 'swing'],
    ['front-kick', { view: 'front', sideLean: 28 }, 'sideways'],
    ['jumping-jack', { feet: 0.07 }, 'feet'],
    ['front-kick', { view: 'side', chamber: false }, 'chamber'],
    ['front-kick', { view: 'side', extend: false, height: 1.4 }, 'extend'],
    ['front-kick', { view: 'side', lean: 45 }, 'lean'],
  ])('%s %o: %s', (id, options, fault) => {
    const { reps } = play(id, options)
    expect(reps).toHaveLength(3)
    expect(reps.every((r) => r.faults.includes(fault) && r.score < 100)).toBe(true)
  })
})

describe('holds', () => {
  it.each(['plank', 'horse-stance'])('%s: times a good hold', (id) => {
    const { seen, last } = play(id)
    expect([...seen]).toEqual([])
    expect(last.hold.heldMs).toBeGreaterThan(11000)
    expect(last.hold.goodMs).toBe(last.hold.heldMs)
  })
  it.each([
    ['plank', { sag: 0.14 }, 'sag'],
    ['plank', { sag: -0.2 }, 'pike'],
    ['horse-stance', { knees: 0.12 }, 'knees'],
    ['horse-stance', { lean: 18 }, 'lean'],
    ['horse-stance', { tilt: 0.03 }, 'tilt'],
    ['horse-stance', { sink: 0.15 }, 'high'],
  ])('%s %o: %s, and that time is not good time', (id, options, fault) => {
    const { seen, last } = play(id, options)
    expect(seen.has(fault)).toBe(true)
    expect(last.hold.faultMs[fault]).toBeGreaterThan(9000)
    expect(last.hold.goodMs).toBeLessThan(1000)
  })
  it('does not time a person who is standing', () => {
    const plank = createAnalyzer('plank', { view: 'side' })
    const stance = createAnalyzer('horse-stance', { view: 'front' })
    let a, b
    for (let t = 0; t < 4000; t += 33) {
      a = plank.update(MOVEMENTS.lunge(0), t, ASPECT)
      b = stance.update(MOVEMENTS['lateral-raise'](0), t, ASPECT)
    }
    expect([a.hold.heldMs, b.hold.heldMs]).toEqual([0, 0])
  })
})

describe('exercise definitions', () => {
  it.each(EXERCISES.map((e) => e.id))('%s has analysis and usable limits', (id) => {
    for (const level of ['beginner', 'intermediate', 'advanced']) {
      const { values } = getThresholds(id, { level })
      for (const fault of Object.values(getFaults(id))) {
        for (const limit of [fault.over, fault.under].filter(Boolean)) expect(values[limit]).toBeTypeOf('number')
        expect(fault.text && fault.summary && fault.joints).toBeTruthy()
      }
    }
  })
  it('learns from corrections, but never past the bound', () => {
    const rep = (sag) => ({ label: 'right', faults: ['sag'], metrics: { sag } })
    expect(getThresholds('pushup', { reps: [0.1, 0.1, 0.1].map(rep) }).learned.maxSag).toBeCloseTo(0.105)
    expect(getThresholds('pushup', { reps: [0.5, 0.5, 0.5].map(rep) }).learned.maxSag).toBe(0.14)
  })
})
