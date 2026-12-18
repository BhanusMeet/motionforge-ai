import { must, supabase } from '../lib/supabase.js'

/** Admin only. The database enforces that, so for anyone else these return nothing or an error. */
export const PAGE_SIZE = 25

/** One page of samples without their frames: { samples, total }. Oldest first, so nothing waits forever. */
export async function listSamples({ status, exercise, angle, page }) {
  let query = supabase.from('movement_samples')
    .select('id, participant_id, exercise_id, camera_angle, captured_at, mean_visibility, label_status', { count: 'exact' })
    .order('created_at').order('id').range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1)
  if (status) query = query.eq('label_status', status)
  if (exercise) query = query.eq('exercise_id', exercise)
  if (angle) query = query.eq('camera_angle', angle)
  const { data, count, error } = await query
  if (error?.code === 'PGRST103') return { samples: [], total: count ?? 0 } // past the last page
  if (error) throw error
  return { samples: data, total: count }
}

export async function getSample(id) {
  const [sample, labels] = await Promise.all([
    must(supabase.from('movement_samples').select('*').eq('id', id).maybeSingle()),
    must(supabase.from('movement_labels').select('*').eq('sample_id', id).order('created_at', { ascending: false })),
  ])
  return sample && { ...sample, aspect: Number(sample.aspect), labels }
}

export const reviewSample = (id, { verdict, errors, decision, note }) =>
  must(supabase.rpc('review_sample', { sample: id, verdict, errors, decision, note }))

/** Dataset versions with how many approved samples each holds. */
export async function listDatasets() {
  const versions = await must(supabase.from('dataset_versions').select('*').order('created_at', { ascending: false }))
  return Promise.all(versions.map(async (v) => {
    const { count, error } = await supabase.from('movement_samples').select('id', { count: 'exact', head: true }).eq('dataset_version_id', v.id)
    if (error) throw error
    return { ...v, count }
  }))
}
export const freezeDataset = (nextName) => must(supabase.rpc('freeze_dataset', { next_name: nextName }))
