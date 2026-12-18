import { useState } from 'react'
import { getThresholds } from '../../engine/movementAnalyzer.js'
import { MIN_CORRECTIONS } from '../../engine/personalize.js'
import { EXERCISES } from '../../exercises/catalog.js'
import { usePeople, useSessions } from '../../hooks/useStore.js'
import { addPerson, selectPerson, updatePerson } from '../../utils/storage.js'

const degrees = (v) => `${Math.round(v)}°`
const percentOf = (what) => (v) => `${Math.round(Math.abs(v) * 100)}% of ${what}`
const LEARNED_LABELS = {
  maxLean: ['Body lean allowed', degrees],
  maxHeelRise: ['Heel lift allowed', percentOf('thigh length')],
  minKneeGap: ['Knee spacing needed', percentOf('foot spacing')],
  maxTilt: ['Shoulder tilt allowed', degrees],
  maxHipShift: ['Sideways shift allowed', percentOf('thigh length')],
  minStance: ['Foot spacing needed', percentOf('shoulder width')],
  goodDepth: ['Range to aim for', percentOf('full range')],
  minDownMs: ['Fastest first half', (v) => `${(v / 1000).toFixed(2)} sec`],
  maxSag: ['Hip sag allowed', percentOf('body length')],
  maxPike: ['Hip rise allowed', percentOf('body length')],
  minStep: ['Step length needed', percentOf('hip height')],
  maxElbowDrift: ['Elbow drift allowed', degrees],
  maxSwing: ['Body swing allowed', degrees],
  maxUneven: ['Difference between arms allowed', (v) => (v < 1 ? percentOf('torso length')(v) : degrees(v))],
  minElbow: ['Elbow angle needed', degrees],
  maxRaise: ['Highest arm angle', degrees],
  minKnee: ['Knee angle needed', degrees],
  maxArm: ['Arm reach allowed', degrees],
  maxKnee: ['Widest knee angle', degrees],
  minFeet: ['Foot spacing needed', percentOf('shoulder width')],
  maxChamber: ['Knee bend before the kick', degrees],
  minExtend: ['Leg extension needed', degrees],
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

  const lessons = EXERCISES.flatMap((exercise) => {
    const reps = sessions.filter((s) => s.exerciseId === exercise.id).flatMap((s) => s.repLog ?? [])
    const { learned, base } = getThresholds(exercise.id, { level: person.level, reps })
    return Object.entries(learned).map(([key, value]) => ({ exercise, key, value, usual: base[key] }))
  })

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
        Experience sets how far each movement should go. Weight is used to estimate calories. Height is only stored
        with your exported data for now.
      </p>

      <section>
        <h3 className="font-semibold">What MotionForge has learned about {person.name}</h3>
        {lessons.length === 0 ? (
          <p className="mt-1 text-mute">
            Nothing yet. After a workout, correct any rep it judged wrongly. After {MIN_CORRECTIONS} corrections of
            the same kind, it adjusts that limit for this person.
          </p>
        ) : (
          <ul className="mt-2 space-y-1">
            {lessons.map(({ exercise, key, value, usual }) => {
              const [label, format] = LEARNED_LABELS[key]
              return <li key={exercise.id + key} className="text-mute"><span className="text-white">{exercise.name}, {label.toLowerCase()}:</span> {format(value)} instead of {format(usual)}</li>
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
