import { useState } from 'react'
import { getThresholds } from '../../engine/movementAnalyzer.js'
import { MIN_CORRECTIONS } from '../../engine/personalize.js'
import { usePeople, useSessions } from '../../hooks/useStore.js'
import { addPerson, selectPerson, updatePerson } from '../../utils/storage.js'

const LEARNED_LABELS = {
  maxLean: ['Forward lean allowed', (v) => `${Math.round(v)}°`],
  maxHeelRise: ['Heel lift allowed', (v) => `${Math.round(v * 100)}% of thigh length`],
  minKneeGap: ['Knee spacing needed', (v) => `${Math.round(v * 100)}% of foot spacing`],
  maxTilt: ['Shoulder tilt allowed', (v) => `${Math.round(v)}°`],
  maxHipShift: ['Sideways shift allowed', (v) => `${Math.round(v * 100)}% of thigh length`],
  minStance: ['Foot spacing needed', (v) => `${Math.round(v * 100)}% of shoulder width`],
  goodDepth: ['Depth to aim for', (v) => `${Math.round(v * 100)}%`],
  minDownMs: ['Fastest way down', (v) => `${(v / 1000).toFixed(1)} sec`],
}

function NumberField({ label, unit, value, min, max, onSave }) {
  const [text, setText] = useState(value ?? '')
  const number = Number(text)
  const valid = text === '' || (number >= min && number <= max)
  return (
    <label className="block">
      <span className="mb-1.5 block text-mute">{label} ({unit})</span>
      <input
        className="field w-full" type="number" inputMode="decimal" min={min} max={max} step="any" value={text} aria-invalid={!valid}
        onChange={(e) => {
          setText(e.target.value)
          const next = Number(e.target.value)
          if (e.target.value === '') onSave(null)
          else if (next >= min && next <= max) onSave(next)
        }}
      />
      {!valid && <span className="mt-1 block text-sm text-warn">Enter {min} to {max}. Not saved yet.</span>}
    </label>
  )
}

/** Details of whoever is training, and what their corrections have changed. */
export function PersonSettings() {
  const { list, person } = usePeople()
  const sessions = useSessions()
  const [newName, setNewName] = useState('')
  const save = (patch) => updatePerson(person.id, patch)

  const reps = sessions.filter((s) => s.exerciseId === 'squat').flatMap((s) => s.repLog ?? [])
  const { learned, base } = getThresholds('squat', { level: person.level, reps })

  return (
    <div className="space-y-6 py-4">
      {list.length > 1 && (
        <label className="block">
          <span className="mb-1.5 block text-mute">Person</span>
          <select className="field w-full" value={person.id} onChange={(e) => selectPerson(e.target.value)}>
            {list.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-mute">Name</span>
          <input className="field w-full" defaultValue={person.name} maxLength={30} onChange={(e) => e.target.value.trim() && save({ name: e.target.value.trim() })} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-mute">Training experience</span>
          <select className="field w-full" value={person.level} onChange={(e) => save({ level: e.target.value })}>
            <option value="beginner">New to training</option>
            <option value="intermediate">Some experience</option>
            <option value="advanced">Experienced</option>
          </select>
        </label>
        <NumberField label="Body weight" unit="kg" value={person.weightKg} min={20} max={300} onSave={(weightKg) => save({ weightKg })} />
        <NumberField label="Height" unit="cm" value={person.heightCm} min={100} max={230} onSave={(heightCm) => save({ heightCm })} />
      </div>
      <p className="text-sm text-mute">
        Experience sets how deep your squats should go. Weight is used to estimate calories. Height is only stored
        with your exported data for now.
      </p>

      <section>
        <h3 className="font-semibold">What MotionForge has learned about {person.name}</h3>
        {Object.keys(learned).length === 0 ? (
          <p className="mt-1 text-mute">
            Nothing yet. After a squat workout, correct any rep it judged wrongly. After {MIN_CORRECTIONS} corrections of
            the same kind, it adjusts that limit for this person.
          </p>
        ) : (
          <ul className="mt-2 space-y-1">
            {Object.entries(learned).map(([key, value]) => {
              const [label, format] = LEARNED_LABELS[key]
              return <li key={key} className="text-mute"><span className="text-white">{label}:</span> {format(value)} instead of {format(base[key])}</li>
            })}
          </ul>
        )}
      </section>

      <form
        className="flex gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (newName.trim()) addPerson(newName.trim())
        }}
      >
        <input className="field min-w-0 flex-1" aria-label="Name of the new person" placeholder="Name" maxLength={30} value={newName} onChange={(e) => setNewName(e.target.value)} />
        <button type="submit" className="btn btn-quiet" disabled={!newName.trim()}>Add person</button>
      </form>
    </div>
  )
}
