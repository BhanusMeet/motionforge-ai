import { useState } from 'react'
import { updateProfile } from '../../data/account.js'
import { useAccount } from '../../hooks/useStore.js'
import { messageOf } from '../../lib/supabase.js'
import { ErrorText, Field } from './Form.jsx'
import { useAction } from '../../hooks/useAction.js'

const LEVELS = { beginner: 'New to training', intermediate: 'Some experience', advanced: 'Experienced' }
const TRAINING_TYPES = { strength: 'Getting stronger', muscle: 'Building muscle', fitness: 'General fitness', martial: 'Martial arts' }

const text = (v) => (v === null ? '' : String(v))
const number = (v) => (v === '' ? null : Number(v))

export function ProfileForm({ button, onSaved }) {
  const { profile } = useAccount()
  const [form, setForm] = useState({
    name: profile.name, age: text(profile.age), heightCm: text(profile.heightCm), weightKg: text(profile.weightKg),
    level: profile.level ?? '', trainingType: profile.trainingType ?? '',
  })
  const [save, { busy, error }] = useAction(async () => {
    await updateProfile({ ...form, name: form.name.trim(), age: number(form.age), heightCm: number(form.heightCm), weightKg: number(form.weightKg) })
    onSaved()
  }, messageOf)
  const bind = (key) => ({ value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }) })
  const select = (key, options) => (props) => (
    <select {...props} {...bind(key)} required>
      <option value="" disabled>Choose one</option>
      {Object.entries(options).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select>
  )

  return (
    <form className="max-w-xl space-y-6" onSubmit={(e) => { e.preventDefault(); save() }}>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Display name" required maxLength={40} pattern=".*\S.*" title="Enter a name" autoComplete="nickname" {...bind('name')} />
        <Field label="Age" type="number" inputMode="numeric" required min={13} max={100} step={1} {...bind('age')} />
        <Field label="Height in cm (optional)" type="number" inputMode="decimal" min={100} max={230} step="0.1" {...bind('heightCm')} />
        <Field label="Weight in kg (optional)" help="Used to estimate calories" type="number" inputMode="decimal" min={20} max={300} step="0.1" {...bind('weightKg')} />
        <Field label="Fitness experience" help="Sets how far each movement should go">{select('level', LEVELS)}</Field>
        <Field label="What you train for">{select('trainingType', TRAINING_TYPES)}</Field>
      </div>
      <ErrorText>{error}</ErrorText>
      <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving' : button}</button>
    </form>
  )
}
