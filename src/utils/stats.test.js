import { describe, expect, it } from 'vitest'
import { formatClock, formatDuration } from './format.js'
import { averageScore, estimateKcal, getFormTrend, getPersonalRecords, getTotals, getWeeklyActivity } from './stats.js'

const now = new Date(2026, 5, 17, 15).getTime()
const session = (daysAgo, exerciseId, reps, minutes) => ({
  id: `${daysAgo}-${exerciseId}`, exerciseId, sets: reps.map((r) => ({ reps: r })),
  startedAt: new Date(2026, 5, 17 - daysAgo, 9).getTime(), durationMs: minutes * 60000, formScore: null,
})
const sessions = [session(0, 'squat', [10, 12], 5), session(2, 'squat', [15], 8), session(9, 'plank', [], 2)]

describe('stats', () => {
  it('is empty for no sessions', () => {
    expect(getTotals([])).toEqual({ workouts: 0, reps: 0, durationMs: 0 })
    expect(getPersonalRecords([])).toEqual([])
    expect(getWeeklyActivity([], now).every((d) => d.minutes === 0)).toBe(true)
  })
  it('adds up totals', () => {
    expect(getTotals(sessions)).toEqual({ workouts: 3, reps: 37, durationMs: 15 * 60000 })
  })
  it('covers the last seven days, ending today', () => {
    expect(getWeeklyActivity(sessions, now).map((d) => d.minutes)).toEqual([0, 0, 0, 0, 8, 0, 5])
  })
  it('finds records', () => {
    expect(getPersonalRecords(sessions)).toEqual([
      { exerciseId: 'squat', bestSet: 15, longestMs: 8 * 60000, heaviestKg: 0, bestHoldMs: 0 },
      { exerciseId: 'plank', bestSet: 0, longestMs: 2 * 60000, heaviestKg: 0, bestHoldMs: 0 },
    ])
  })
  it('has no form trend without scores', () => expect(getFormTrend(sessions)).toEqual([]))
  it('lets corrections change the score', () => {
    const bad = { score: 70, faults: ['lean'], label: null }
    const good = { score: 100, faults: [], label: null }
    expect(averageScore([])).toBeNull()
    expect(averageScore([bad, good])).toBe(85)
    expect(averageScore([{ ...bad, label: 'right' }, good])).toBe(100)
    expect(averageScore([bad, { ...good, label: 'wrong' }])).toBe(70)
  })
  it('estimates energy only when weight is known', () => {
    expect(estimateKcal({ mode: 'gym' }, 600000, 80)).toBeCloseTo(53.2)
    expect(estimateKcal({ mode: 'gym' }, 600000, null)).toBeNull()
  })
  it('formats time', () => {
    expect([formatClock(65000), formatClock(3725000)]).toEqual(['1:05', '1:02:05'])
    expect([45000, 600000, 5400000].map(formatDuration)).toEqual(['45 sec', '10 min', '1 h 30 min'])
  })
})
