import { createValue, readLocal, writeLocal } from '../lib/store.js'
import { must, supabase } from '../lib/supabase.js'
import { clearPersonal, dropLocalPersonal, loadPersonal } from './personal.js'
import { clearWorkouts, forgetWorkouts, loadWorkouts } from './workouts.js'

/**
 * Who is logged in. status: 'loading' | 'signedOut' | 'ready' | 'error'.
 * profile: { name, age, heightCm, weightKg, level, trainingType }, null until entered.
 * consent: the active research consent, or null.
 */
const SIGNED_OUT = { status: 'signedOut', user: null, profile: null, isAdmin: false, consent: null, error: null }
export const account = createValue({ ...SIGNED_OUT, status: supabase ? 'loading' : 'signedOut' })

const cacheKey = (userId) => `motionforge.account.v1.${userId}`
const fromRow = (p) => ({
  name: p.display_name, age: p.age, heightCm: p.height_cm === null ? null : Number(p.height_cm),
  weightKg: p.weight_kg === null ? null : Number(p.weight_kg), level: p.experience, trainingType: p.training_type,
})

async function load(user) {
  account.set({ ...SIGNED_OUT, status: 'loading', user })
  const isCurrent = () => account.get().user?.id === user.id
  loadWorkouts(user.id)
  loadPersonal(user.id)
  try {
    const [profile, isAdmin, consent] = await Promise.all([
      must(supabase.from('profiles').select('*').eq('id', user.id).single()),
      must(supabase.rpc('am_i_admin')),
      must(supabase.from('data_consent').select('*').is('withdrawn_at', null).maybeSingle()),
    ])
    const loaded = { profile: fromRow(profile), consent }
    writeLocal(cacheKey(user.id), loaded)
    if (isCurrent()) account.patch({ ...loaded, isAdmin: isAdmin === true, status: 'ready' })
  } catch (error) {
    if (!isCurrent()) return
    // No signal in the gym: carry on with what this device knows. The server still checks every request.
    const known = readLocal(cacheKey(user.id), null)
    account.patch(known?.profile ? { ...known, status: 'ready' } : { status: 'error', error })
  }
}

supabase?.auth.onAuthStateChange((event, session) => {
  const current = account.get()
  if (!session) {
    clearWorkouts()
    clearPersonal()
    account.set(SIGNED_OUT)
  } else if (session.user.id !== current.user?.id) {
    setTimeout(() => load(session.user)) // Supabase calls made inside this callback would wait for themselves
  }
})

export const retryAccount = () => load(account.get().user)
export const logOut = () => supabase.auth.signOut({ scope: 'local' })

export async function updateProfile({ name, age, heightCm, weightKg, level, trainingType }) {
  const { user, consent } = account.get()
  const row = await must(supabase.from('profiles').update({
    display_name: name, age, height_cm: heightCm, weight_kg: weightKg, experience: level, training_type: trainingType,
  }).eq('id', user.id).select().single())
  const profile = fromRow(row)
  writeLocal(cacheKey(user.id), { profile, consent })
  account.patch({ profile })
}

function setConsent(consent) {
  const { user, profile } = account.get()
  writeLocal(cacheKey(user.id), { profile, consent })
  account.patch({ consent })
}
export async function giveConsent(version) {
  setConsent(await must(supabase.rpc('grant_data_consent', { version })))
}
export async function withdrawConsent() {
  await must(supabase.rpc('withdraw_data_consent'))
  setConsent(null)
}

/** Deletes the account and everything stored for it. */
export async function deleteAccount() {
  const { user } = account.get()
  await must(supabase.rpc('delete_my_account'))
  writeLocal(cacheKey(user.id), null)
  forgetWorkouts(user.id)
  dropLocalPersonal(user.id)
  await logOut()
}
