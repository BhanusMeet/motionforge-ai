/** Statistics derived from saved sessions. Nothing here is estimated or filled in. */

export const sessionReps = (s) => s.sets.reduce((sum, set) => sum + set.reps, 0)

export function getTotals(sessions) {
  return {
    workouts: sessions.length,
    reps: sessions.reduce((sum, s) => sum + sessionReps(s), 0),
    durationMs: sessions.reduce((sum, s) => sum + s.durationMs, 0),
  }
}

const startOfDay = (time) => new Date(time).setHours(0, 0, 0, 0)

/** Minutes trained on each of the last seven days, oldest first, today last. */
export function getWeeklyActivity(sessions, now = Date.now()) {
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(now)
    day.setHours(0, 0, 0, 0)
    day.setDate(day.getDate() - (6 - i)) // calendar days, so clock changes don't shift it
    const ofDay = sessions.filter((s) => startOfDay(s.startedAt) === day.getTime())
    return {
      date: day.getTime(),
      label: day.toLocaleDateString('en', { weekday: 'short' }),
      workouts: ofDay.length,
      minutes: ofDay.reduce((sum, s) => sum + s.durationMs, 0) / 60000,
    }
  })
}

/** Best set and longest session for each exercise trained, most recently trained first. */
export function getPersonalRecords(sessions) {
  const records = new Map()
  for (const s of [...sessions].sort((a, b) => b.startedAt - a.startedAt)) {
    const r = records.get(s.exerciseId) ?? { exerciseId: s.exerciseId, bestSet: 0, longestMs: 0, heaviestKg: 0, bestHoldMs: 0 }
    r.bestSet = Math.max(r.bestSet, ...s.sets.map((set) => set.reps))
    r.longestMs = Math.max(r.longestMs, s.durationMs)
    r.heaviestKg = Math.max(r.heaviestKg, s.loadKg ?? 0)
    r.bestHoldMs = Math.max(r.bestHoldMs, s.holdMs ?? 0)
    records.set(s.exerciseId, r)
  }
  return [...records.values()]
}

/** How each exercise is going, most recently trained first. */
export function getPerformance(sessions) {
  const byExercise = new Map()
  for (const s of [...sessions].sort((a, b) => b.startedAt - a.startedAt)) byExercise.set(s.exerciseId, [...(byExercise.get(s.exerciseId) ?? []), s])
  return [...byExercise].map(([exerciseId, list]) => {
    const scores = list.map((s) => s.formScore).filter(Number.isFinite)
    return {
      exerciseId,
      workouts: list.length,
      reps: list.reduce((sum, s) => sum + sessionReps(s), 0),
      heldMs: list.reduce((sum, s) => sum + (s.holdMs ?? 0), 0),
      lastForm: scores[0] ?? null,
      // Against the average of earlier workouts; null until there are any.
      change: scores.length > 1 ? scores[0] - scores.slice(1).reduce((a, b) => a + b, 0) / (scores.length - 1) : null,
    }
  })
}

/** Form errors the app has pointed out, most recent first: [{ exerciseId, fault, count, lastAt }]. */
export function getFeedbackHistory(sessions) {
  const found = new Map()
  for (const s of sessions) {
    for (const rep of s.repLog ?? []) {
      if (!isWrong(rep)) continue
      for (const fault of rep.faults) {
        const key = `${s.exerciseId} ${fault}`
        const f = found.get(key) ?? { exerciseId: s.exerciseId, fault, count: 0, lastAt: 0 }
        found.set(key, { ...f, count: f.count + 1, lastAt: Math.max(f.lastAt, s.startedAt) })
      }
    }
  }
  return [...found.values()].sort((a, b) => b.lastAt - a.lastAt || b.count - a.count)
}

/** Scored sessions, oldest first. Only exercises with form analysis have scores. */
export const getFormTrend = (sessions) =>
  sessions
    .filter((s) => Number.isFinite(s.formScore))
    .sort((a, b) => a.startedAt - b.startedAt)
    .map((s) => ({ date: s.startedAt, score: s.formScore }))

/** The person's own verdict wins over the app's. */
export const isWrong = (rep) => (rep.label ?? (rep.faults.length ? 'wrong' : 'right')) === 'wrong'

/**
 * Average rep score, or null. A rep the person corrected to right scores 100. One they corrected to
 * wrong is left out, because the app saw nothing it could score.
 */
export function averageScore(reps) {
  const scores = reps
    .filter((r) => !(r.label === 'wrong' && r.faults.length === 0))
    .map((r) => (isWrong(r) ? r.score : 100))
  return scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null
}

/** One point for each right rep, and for every 5 seconds held in good form. */
export const countPoints = (reps, goodHoldMs = 0) => reps.filter((r) => !isWrong(r)).length + Math.floor(goodHoldMs / 5000)
export const sessionPoints = (s) => (s.holdMs ? countPoints([], (s.holdMs * (s.formScore ?? 0)) / 100) : countPoints(s.repLog ?? []))

// Moderate-effort MET values from the Compendium of Physical Activities.
const metOf = (exercise) => (exercise.mode === 'martial' ? 5.3 : exercise.weighted ? 3.5 : 3.8)

/** Rough energy use. Null without a body weight, rather than assuming one. */
export const estimateKcal = (exercise, durationMs, weightKg) =>
  weightKg > 0 ? (metOf(exercise) * 3.5 * weightKg * (durationMs / 60000)) / 200 : null
