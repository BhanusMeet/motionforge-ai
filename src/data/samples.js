import { createValue } from '../lib/store.js'
import { must, supabase } from '../lib/supabase.js'
import { SAMPLE_FORMAT, meanVisibility, round } from './sampleFormat.js'

export const CONSENT_VERSION = '2026-12-18'
const MAX_PER_WORKOUT = 60

/** { state: 'idle' | 'sending' | 'done' | 'failed', count } for the latest workout. */
export const sharing = createValue({ state: 'idle', count: 0 })

/** Sends samples in the background: [{ frames, capturedAt, aspect, verdict, selfLabel }]. */
export async function shareSamples(consent, { exerciseId, view }, samples) {
  const chosen = samples.slice(0, MAX_PER_WORKOUT)
  sharing.set({ state: 'sending', count: chosen.length })
  let count = 0
  try {
    for (const s of chosen) {
      const { error } = await supabase.from('movement_samples').insert({
        consent_id: consent.id, exercise_id: exerciseId, camera_angle: view, captured_at: new Date(s.capturedAt).toISOString(),
        format_version: SAMPLE_FORMAT, aspect: round(s.aspect), frames: s.frames, mean_visibility: meanVisibility(s.frames),
        app_verdict: s.verdict, self_label: s.selfLabel,
      })
      if (error && error.code !== '23505') throw error // 23505: this exact sample is already there
      count += 1
    }
    sharing.set({ state: 'done', count })
  } catch (error) {
    console.error('Samples could not be shared', error)
    sharing.set({ state: 'failed', count })
  }
}

export async function countMySamples() {
  const consents = await must(supabase.from('data_consent').select('id'))
  if (!consents.length) return 0
  const { count, error } = await supabase.from('movement_samples').select('id', { count: 'exact', head: true }).in('consent_id', consents.map((c) => c.id))
  if (error) throw error
  return count
}
export const deleteMySamples = () => must(supabase.rpc('delete_contributed_data'))
