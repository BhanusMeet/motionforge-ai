import { createValue, readLocal, writeLocal } from '../lib/store.js'
import { must, supabase } from '../lib/supabase.js'
import { learnSession } from '../training/personalModel.js'

/** This person's own models, by "exercise angle". Kept on this device and in their account, so a new phone knows them too. */
export const personal = createValue({})
let userId = null
const localKey = (id) => `motionforge.personal.v1.${id}`

export async function loadPersonal(id) {
  userId = id
  const local = readLocal(localKey(id), {})
  personal.set(local)
  try {
    const rows = await must(supabase.from('personal_models').select('exercise_id, camera_angle, model'))
    if (userId !== id) return
    const merged = { ...personal.get() }
    for (const r of rows) {
      const key = `${r.exercise_id} ${r.camera_angle}`
      if (!(merged[key]?.reps > r.model.reps)) merged[key] = r.model // the one that has seen more
    }
    personal.set(merged)
    writeLocal(localKey(id), merged)
    const behind = Object.entries(merged).filter(([key, m]) => m.reps > (rows.find((r) => `${r.exercise_id} ${r.camera_angle}` === key)?.model.reps ?? 0))
    for (const [key] of behind) await upload(key)
  } catch (error) {
    console.error('Personal models could not be synced', error) // this device's copy still works
  }
}

function upload(key) {
  const [exercise_id, camera_angle] = key.split(' ')
  return must(supabase.from('personal_models').upsert({ exercise_id, camera_angle, model: personal.get()[key] }, { onConflict: 'user_id,exercise_id,camera_angle' }))
}

/** Learns from a finished session. The caller drops the recording afterwards. Returns how many reps were learned from. */
export function learnFrom(exercise, angle, reps) {
  const readable = reps.filter((r) => r.x).length
  if (!readable) return 0
  const key = `${exercise} ${angle}`
  personal.patch({ [key]: learnSession(personal.get()[key], reps) })
  writeLocal(localKey(userId), personal.get())
  upload(key).catch((error) => console.error('Personal model not uploaded yet', error)) // sent at the next start
  return readable
}

export async function forgetPersonal() {
  await must(supabase.from('personal_models').delete().eq('user_id', userId))
  personal.set({})
  writeLocal(localKey(userId), null)
}
export function clearPersonal() {
  userId = null
  personal.set({})
}
export const dropLocalPersonal = (id) => writeLocal(localKey(id), null)
