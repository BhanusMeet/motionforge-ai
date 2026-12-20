import { describe, expect, it } from 'vitest'
import { EXERCISES } from '../exercises/catalog.js'
import { TARGETS, getPlan, suggestLoad } from './plan.js'

const NOW = new Date(2026, 11, 20, 12).getTime()
const DAY = 86400000
const me = { level: 'beginner', trainingType: 'strength', age: 30, weightKg: 60 }
const did = (exerciseId, daysAgo, extra = {}) => ({ exerciseId, startedAt: NOW - daysAgo * DAY, sets: [{ reps: 10 }, { reps: 10 }], formScore: 90, loadKg: null, ...extra })

describe('beginner plan', () => {
  it('is only for beginners', () => expect(getPlan({ ...me, level: 'advanced' }, [], NOW)).toBeNull())
  it('starts with a squat', () => expect(getPlan(me, [], NOW)).toMatchObject({ next: 'squat', rest: false }))
  it('ticks off finished sets and moves on', () => {
    const plan = getPlan(me, [did('squat', 0), did('pushup', 0, { sets: [{ reps: 6 }] })], NOW)
    expect(plan.items[0].done).toBe(true)
    expect(plan.items[1]).toMatchObject({ done: false, setsDone: 1 })
    expect(plan.next).toBe('pushup')
  })
  it('counts holds by time', () => {
    const plan = getPlan(me, [did('plank', 0, { sets: [], holdMs: 41000 })], NOW)
    expect(plan.items.find((i) => i.id === 'plank').done).toBe(true)
  })
  it('advises rest the day after, then the other workout', () => {
    expect(getPlan(me, [did('squat', 1)], NOW).rest).toBe(true)
    expect(getPlan(me, [did('squat', 2)], NOW)).toMatchObject({ rest: false, next: 'goblet-squat' })
  })
  it('has kicks for martial arts', () => {
    expect(getPlan({ ...me, trainingType: 'martial' }, [did('squat', 2)], NOW).items.map((i) => i.id)).toContain('front-kick')
  })
  it('knows a target for every exercise', () => EXERCISES.forEach((e) => expect(TARGETS[e.id]).toBeTruthy()))
})

describe('suggested weight', () => {
  it('starts light, from body weight', () => {
    expect(suggestLoad('bicep-curl', me, []).kg).toBe(3)
    expect(suggestLoad('goblet-squat', me, []).kg).toBe(6)
    expect(suggestLoad('goblet-squat', { ...me, age: 14 }, []).kg).toBe(3)
    expect(suggestLoad('bicep-curl', { ...me, weightKg: null }, []).kg).toBeGreaterThan(0)
    expect(suggestLoad('squat', me, [])).toBeNull()
  })
  it('follows the last workout', () => {
    expect(suggestLoad('bicep-curl', me, [did('bicep-curl', 2, { loadKg: 4 })]).kg).toBe(5)
    expect(suggestLoad('bicep-curl', me, [did('bicep-curl', 2, { loadKg: 4, formScore: 50 })]).kg).toBe(3)
    expect(suggestLoad('bicep-curl', me, [did('bicep-curl', 2, { loadKg: 4, sets: [{ reps: 8 }] })]).kg).toBe(4)
    expect(suggestLoad('bicep-curl', me, [did('bicep-curl', 2, { loadKg: 4, formScore: null })]).kg).toBe(4)
  })
})
