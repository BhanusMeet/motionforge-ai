import { createValue, readLocal, writeLocal } from '../lib/store.js'
import { must, supabase } from '../lib/supabase.js'
import { toSession, toWorkout } from './convert.js'

/**
 * The logged-in person's workouts. Saving puts a workout in an outbox on this device first and uploads it
 * from there, so a lost connection in the gym never loses one.
 * status: 'idle' | 'loading' | 'ready' | 'error'. pending: workouts not uploaded yet.
 */
const EMPTY = { status: 'idle', list: [], pending: 0 }
export const workouts = createValue(EMPTY)

const PAGE = 500
const COLUMNS = 'id, started_at, duration_ms, kcal, workout_exercises(position, exercise_id, camera_angle, load_kg, hold_ms, form_score, rep_source, rep_log, workout_sets(set_number, reps))'
let userId = null
let saved = [] // what the server has
let sending = null

const outboxKey = (id) => `motionforge.outbox.v1.${id}`
const outbox = () => readLocal(outboxKey(userId), [])

function publish(patch = {}) {
  const waiting = outbox()
  const uploaded = new Set(saved.map((s) => s.id))
  const list = [...waiting.filter((s) => !uploaded.has(s.id)), ...saved].sort((a, b) => b.startedAt - a.startedAt)
  workouts.set({ ...workouts.get(), ...patch, list, pending: waiting.length })
}

export async function loadWorkouts(id) {
  userId = id
  saved = []
  publish({ status: 'loading' })
  try {
    await sendOutbox()
    const rows = []
    for (let from = 0; ; from += PAGE) {
      const page = await must(supabase.from('workouts').select(COLUMNS).order('started_at', { ascending: false }).range(from, from + PAGE - 1))
      rows.push(...page)
      if (page.length < PAGE) break
    }
    if (userId !== id) return
    saved = rows.map(toSession)
    publish({ status: 'ready' })
  } catch (error) {
    console.error('Workouts could not be loaded', error)
    if (userId === id) publish({ status: 'error' })
  }
}

/** Uploads waiting workouts, oldest first. Repeating one is harmless: the server ignores an id it has. */
function sendOutbox() {
  sending ??= (async () => {
    const id = userId
    for (const session of [...outbox()].reverse()) {
      const { error } = await supabase.rpc('save_workout', { workout: toWorkout(session) })
      if (userId !== id) return
      if (error) {
        console.error('Workout upload failed', error)
        if (error.code) continue // refused: it stays here, and must not hold up the others
        return // no connection
      }
      writeLocal(outboxKey(id), outbox().filter((s) => s.id !== session.id))
      if (!saved.some((s) => s.id === session.id)) saved = [session, ...saved]
    }
  })().finally(() => {
    sending = null
  })
  return sending
}

/** False when this browser refused to keep the workout. */
export function addWorkout(session) {
  if (!writeLocal(outboxKey(userId), [session, ...outbox()])) return false
  publish()
  sendOutbox().then(() => publish())
  return true
}

export async function deleteWorkout(id) {
  await must(supabase.from('workouts').delete().eq('id', id))
  writeLocal(outboxKey(userId), outbox().filter((s) => s.id !== id))
  saved = saved.filter((s) => s.id !== id)
  publish()
}
export async function deleteAllWorkouts() {
  await must(supabase.from('workouts').delete().eq('user_id', userId))
  writeLocal(outboxKey(userId), null)
  saved = []
  publish()
}

export const retryWorkouts = () => loadWorkouts(userId)
export function clearWorkouts() {
  userId = null
  saved = []
  workouts.set(EMPTY)
}
export const forgetWorkouts = (id) => writeLocal(outboxKey(id), null)

window.addEventListener('online', () => {
  if (!userId) return
  if (workouts.get().status === 'error') retryWorkouts()
  else sendOutbox().then(() => userId && publish())
})
