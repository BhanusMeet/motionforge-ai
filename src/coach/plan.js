import { getExercise } from '../exercises/catalog.js'

/**
 * What someone new should do today, and how heavy to start. Pure: built from the profile and saved workouts.
 *
 * Starting weights are deliberately light guesses from body weight, meant for learning the movement. After the
 * first workout they follow what the person really lifted and how well.
 */
const WEIGHT = { sets: 2, reps: 8 }
const HOLD = { sets: 2, seconds: 20 }
export const TARGETS = {
  squat: { sets: 2, reps: 10 }, pushup: { sets: 2, reps: 6 }, lunge: { sets: 2, reps: 8 }, 'glute-bridge': { sets: 2, reps: 10 },
  'jumping-jack': { sets: 2, reps: 15 }, 'front-kick': { sets: 2, reps: 8 }, plank: HOLD, 'horse-stance': HOLD,
  'goblet-squat': WEIGHT, 'bicep-curl': WEIGHT, 'shoulder-press': WEIGHT, 'lateral-raise': WEIGHT, 'romanian-deadlift': WEIGHT,
}
const DAYS = {
  gym: [
    { name: 'Learn the basics', ids: ['squat', 'pushup', 'glute-bridge', 'plank'] },
    { name: 'First weights', ids: ['goblet-squat', 'shoulder-press', 'romanian-deadlift', 'bicep-curl'] },
  ],
  martial: [
    { name: 'Stance and legs', ids: ['jumping-jack', 'squat', 'horse-stance', 'plank'] },
    { name: 'Balance and kicks', ids: ['glute-bridge', 'lunge', 'front-kick', 'pushup'] },
  ],
}

// Share of body weight for a first try, in kg lifted per hand or in total (see `each` in the catalog).
const START = { 'goblet-squat': 0.1, 'romanian-deadlift': 0.2, 'bicep-curl': 0.05, 'shoulder-press': 0.05, 'lateral-raise': 0.025 }
const LEVEL = { beginner: 1, intermediate: 1.5, advanced: 2 }

const dayOf = (time) => new Date(time).setHours(0, 0, 0, 0)

/** "2 sets of 8" or "2 holds of 20 seconds". */
export function describeTarget(id) {
  const { sets, reps, seconds } = TARGETS[id]
  return seconds ? `${sets} holds of ${seconds} seconds` : `${sets} sets of ${reps}`
}

/** Sets finished in one saved workout. Holds have no sets, so count how many times the target time fits. */
const setsIn = (s) => (TARGETS[s.exerciseId].seconds ? Math.round((s.holdMs ?? 0) / 1000 / TARGETS[s.exerciseId].seconds) : s.sets.filter((set) => set.reps > 0).length)

/** Today's plan for a beginner, or null for everyone else. */
export function getPlan(profile, sessions, now = Date.now()) {
  if (profile.level !== 'beginner') return null
  const days = DAYS[profile.trainingType === 'martial' ? 'martial' : 'gym']
  const planned = new Set(days.flatMap((d) => d.ids))
  const today = dayOf(now)
  const trained = new Set(sessions.filter((s) => planned.has(s.exerciseId)).map((s) => dayOf(s.startedAt)))
  const earlier = [...trained].filter((d) => d < today)
  const day = days[earlier.length % days.length]
  const items = day.ids.map((id) => {
    const done = sessions.filter((s) => s.exerciseId === id && dayOf(s.startedAt) === today).reduce((sum, s) => sum + setsIn(s), 0)
    return { id, setsDone: Math.min(done, TARGETS[id].sets), done: done >= TARGETS[id].sets }
  })
  const yesterday = new Date(today)
  yesterday.setDate(yesterday.getDate() - 1)
  return {
    name: day.name,
    items,
    next: items.find((i) => !i.done)?.id ?? null,
    rest: trained.has(yesterday.getTime()) && !trained.has(today),
  }
}

/** A weight to use now: { kg, why }, or null for exercises without one. `sessions` newest first. */
export function suggestLoad(id, profile, sessions) {
  const exercise = getExercise(id)
  if (!exercise.weighted) return null
  const last = sessions.find((s) => s.exerciseId === id && s.loadKg > 0)
  if (last) {
    const { sets, reps } = TARGETS[id]
    const step = Math.max(exercise.each ? 1 : 2, Math.round(last.loadKg * 0.05))
    if (last.formScore !== null && last.formScore < 60) {
      const kg = Math.max(1, last.loadKg - step)
      return { kg, why: kg < last.loadKg ? 'Lighter than last time, to get your form right first.' : 'Keep it light until your form is right.' }
    }
    if (last.formScore >= 80 && last.sets.filter((s) => s.reps >= reps).length >= sets) return { kg: last.loadKg + step, why: `You did ${sets} sets of ${reps} in good form last time, so go up a little.` }
    return { kg: last.loadKg, why: `Same as last time. Go up after ${sets} sets of ${reps} in good form.` }
  }
  const careful = profile.age < 16 || profile.age >= 65 ? 0.5 : 1
  const kg = Math.max(1, Math.round((profile.weightKg || 50) * START[id] * (LEVEL[profile.level] ?? 1) * careful))
  return { kg, why: 'A light start. At the end of a set you should feel you could do 3 more. If not, go lighter.' }
}

export const describeLoad = (id, kg) => `${kg} kg${getExercise(id).each ? ' in each hand' : ''}`
