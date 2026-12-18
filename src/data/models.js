import { createValue, readLocal, writeLocal } from '../lib/store.js'
import { must, supabase } from '../lib/supabase.js'

/** Form models: training them (admins) and using them in workouts (everyone). */

const PAGE = 100 // samples carry their frames, so pages are small
const cache = new Map() // sample id -> frames; they never change

/** Every approved sample of one exercise and angle. Frames already fetched on this page aren't fetched again. */
async function fetchTrainingSamples(exercise, angle) {
  const rows = []
  for (let from = 0; ; from += 1000) {
    const page = await must(supabase.from('training_samples').select('id, participant_id, camera_angle, aspect, verdict, errors, app_verdict, features')
      .eq('exercise_id', exercise).eq('camera_angle', angle).order('id').range(from, from + 999))
    rows.push(...page)
    if (page.length < 1000) break
  }
  const missing = rows.filter((r) => !r.features && !cache.has(r.id)).map((r) => r.id)
  for (let i = 0; i < missing.length; i += PAGE) {
    for (const s of await must(supabase.from('movement_samples').select('id, frames').in('id', missing.slice(i, i + PAGE)))) cache.set(s.id, s.frames)
  }
  return rows.map((r) => ({ ...r, frames: cache.get(r.id) ?? null }))
}

const runWorker = (samples) => new Promise((resolve, reject) => {
  const worker = new Worker(new URL('../training/worker.js', import.meta.url), { type: 'module' })
  const finish = (settle, value) => {
    worker.terminate()
    settle(value)
  }
  worker.onmessage = ({ data }) => (data.error ? finish(reject, new Error(data.error)) : finish(resolve, data))
  worker.onerror = (event) => finish(reject, new Error(event.message || 'Training stopped'))
  worker.postMessage(samples)
})

/**
 * Training on this page, per "exercise angle": { state: 'training' | 'done' | 'waiting' | 'failed', metrics }.
 * 'waiting' means there aren't enough approved samples yet.
 */
export const training = createValue({})
const queued = new Set()

/** Trains again with everything approved so far. Approving during a run adds one more run after it. */
export async function train(exercise, angle) {
  const key = `${exercise} ${angle}`
  if (training.get()[key]?.state === 'training') {
    queued.add(key)
    return
  }
  const set = (value) => training.patch({ [key]: value })
  set({ ...training.get()[key], state: 'training' })
  try {
    do {
      queued.delete(key)
      const { model, metrics, features } = await runWorker(await fetchTrainingSamples(exercise, angle))
      if (model) {
        await must(supabase.rpc('save_model', { exercise, angle, weights: model, metrics }))
        const ids = Object.keys(features)
        for (let i = 0; i < ids.length; i += PAGE) { // learned from, so the recordings can go
          const part = ids.slice(i, i + PAGE)
          await must(supabase.rpc('delete_trained_recordings', { features: Object.fromEntries(part.map((id) => [id, features[id]])) }))
          part.forEach((id) => cache.delete(id))
        }
      }
      if (!queued.has(key)) set({ state: model ? 'done' : 'waiting', metrics })
    } while (queued.has(key))
  } catch (error) {
    console.error('Training failed', error)
    queued.delete(key)
    set({ state: 'failed', metrics: training.get()[key]?.metrics })
  }
}

export const listModels = () => must(supabase.from('model_versions')
  .select('id, exercise_id, camera_angle, version, metrics, status, created_at').in('status', ['candidate', 'validated', 'deployed']).order('created_at', { ascending: false }))
export const applyModel = (id) => must(supabase.rpc('use_model', { model: id }))
export const stopModel = (id) => must(supabase.rpc('stop_model', { model: id }))

const usedKey = (exercise) => `motionforge.model.v1.${exercise}`
/** The models in use for an exercise, by camera angle. Offline, the last known ones. */
export async function loadModels(exercise) {
  try {
    const rows = await must(supabase.from('model_versions').select('camera_angle, weights').eq('exercise_id', exercise).eq('status', 'deployed'))
    const models = Object.fromEntries(rows.map((r) => [r.camera_angle, r.weights]))
    writeLocal(usedKey(exercise), models)
    return models
  } catch {
    return readLocal(usedKey(exercise), {})
  }
}
