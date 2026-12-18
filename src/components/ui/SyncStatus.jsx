import { useState } from 'react'
import { addWorkout, retryWorkouts } from '../../data/workouts.js'
import { useWorkouts } from '../../hooks/useStore.js'
import { plural } from '../../utils/format.js'
import { getOldWorkouts, newId, removeOldWorkouts } from '../../utils/storage.js'

/** Says so when the list of workouts is incomplete or something isn't uploaded yet. */
export function SyncStatus() {
  const { status, pending } = useWorkouts()
  if (status !== 'error' && (pending === 0 || status === 'loading')) return null
  return (
    <div role="status" className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-panel px-4 py-3">
      <p className="flex-1 basis-64">
        {status === 'error' ? "Your saved workouts didn't load." : `${plural(pending, 'workout')} not uploaded yet.`}
        {pending > 0 && <span className="text-mute"> Kept safely on this device until then.</span>}
      </p>
      <button type="button" className="btn btn-quiet" onClick={retryWorkouts}>Try again</button>
    </div>
  )
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

/** Offers workouts saved on this device before accounts existed. They may be someone else's, so it asks. */
export function OldWorkouts() {
  const [groups, setGroups] = useState(getOldWorkouts)
  if (!groups.length) return null
  function move({ personId, sessions }) {
    const moved = [...sessions].reverse().every((s) => addWorkout({ ...s, id: UUID.test(s.id) ? s.id : newId(), repLog: s.repLog ?? [] }))
    if (moved) removeOldWorkouts(personId)
    setGroups(getOldWorkouts())
  }
  return (
    <section className="mt-5 rounded-lg bg-panel px-4 py-3">
      <h2 className="font-semibold">Workouts from before you had an account</h2>
      <ul>
        {groups.map((g) => (
          <li key={g.personId} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2">
            <p className="flex-1 basis-56 text-mute">{plural(g.sessions.length, 'workout')} saved on this device as "{g.name}"</p>
            <button type="button" className="btn btn-quiet" onClick={() => move(g)}>Add to my account</button>
          </li>
        ))}
      </ul>
    </section>
  )
}
