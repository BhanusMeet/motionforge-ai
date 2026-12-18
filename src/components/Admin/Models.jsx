import { useEffect, useState } from 'react'
import { applyModel, listModels, stopModel, train } from '../../data/models.js'
import { getExercise } from '../../exercises/catalog.js'
import { useAction } from '../../hooks/useAction.js'
import { useTraining } from '../../hooks/useStore.js'
import { messageOf } from '../../lib/supabase.js'
import { MIN_TO_TRAIN, MIN_TO_USE } from '../../training/formModel.js'
import { formatDate } from '../../utils/format.js'
import { ErrorText } from '../ui/Form.jsx'

const percent = (v) => `${Math.round(v * 100)}%`
const ANGLES = { side: 'side view', front: 'front view' }

/** What is still missing to reach `limits`, or null: "8 wrong reps and 2 people". */
function missing(metrics, limits) {
  const parts = [['right', 'right reps'], ['wrong', 'wrong reps'], ['people', 'people']]
    .filter(([key]) => metrics[key] < limits[key]).map(([key, label]) => `${limits[key] - metrics[key]} more ${label}`)
  return parts.length ? new Intl.ListFormat('en').format(parts) : null
}

function explain(model) {
  const { metrics } = model
  const needs = missing(metrics, MIN_TO_USE)
  if (model.status === 'validated') return 'Passed. It judges new people better than the fixed rules.'
  if (needs) return `Still learning. Needs ${needs} before it can be used.`
  if (metrics.accuracy < MIN_TO_USE.accuracy) return `Not good enough yet. It needs ${percent(MIN_TO_USE.accuracy)}.`
  return 'Not better than the fixed rules yet, so the rules stay.'
}

export function Models() {
  const training = useTraining()
  const [models, setModels] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [version, setVersion] = useState(0)
  const runs = Object.entries(training)
  const finished = runs.map(([key, r]) => key + r.state).join()

  useEffect(() => {
    let current = true
    listModels().then((list) => current && (setModels(list), setLoadError(null))).catch((error) => current && setLoadError(messageOf(error)))
    return () => {
      current = false
    }
  }, [version, finished])

  const [change, { busy, error }] = useAction(async (action, id) => {
    await action(id)
    setVersion((v) => v + 1)
  }, messageOf)

  const keys = [...new Set([...(models ?? []).map((m) => `${m.exercise_id} ${m.camera_angle}`), ...runs.map(([key]) => key)])]
  return (
    <section className="mt-14 max-w-3xl border-t border-line pt-8">
      <h2 className="text-xl font-semibold">Form models</h2>
      <p className="mt-1 text-mute">
        A model trains again each time you approve a sample, on this device. It is tested on people it hasn't seen.
        Recordings are deleted once it has learned from them. Workouts use the fixed rules until you switch a model on.
      </p>
      <ErrorText>{loadError ?? error}</ErrorText>
      {models && keys.length === 0 && (
        <p className="mt-5 text-mute">No model yet. Approve at least {MIN_TO_TRAIN.right} right and {MIN_TO_TRAIN.wrong} wrong reps of one exercise, from {MIN_TO_TRAIN.people} people.</p>
      )}
      <ul className="mt-5 divide-y divide-line">
        {keys.map((key) => {
          const [exercise, angle] = key.split(' ')
          const own = (models ?? []).filter((m) => m.exercise_id === exercise && m.camera_angle === angle)
          const inUse = own.find((m) => m.status === 'deployed')
          const newest = own.find((m) => m.status !== 'deployed')
          const run = training[key]
          return (
            <li key={key} className="py-5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h3 className="font-semibold">{getExercise(exercise)?.name ?? exercise}, {ANGLES[angle]}</h3>
                <p role="status" className="text-mute">
                  {run?.state === 'training' && 'Training now'}
                  {run?.state === 'failed' && 'Training failed'}
                </p>
              </div>
              {run?.state === 'waiting' && <p className="mt-1 text-mute">Not enough to train on yet. Needs {missing(run.metrics, MIN_TO_TRAIN)}.</p>}
              {inUse && <Result model={inUse} note={`In use in workouts, trained ${formatDate(inUse.created_at)}.`} />}
              {newest && <Result model={newest} note={explain(newest)} />}
              <div className="mt-3 flex flex-wrap gap-3">
                {newest?.status === 'validated' && <button type="button" className="btn btn-primary" disabled={busy} onClick={() => change(applyModel, newest.id)}>Use in workouts</button>}
                {inUse && <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => change(stopModel, inUse.id)}>Go back to the fixed rules</button>}
                <button type="button" className="btn btn-quiet" disabled={run?.state === 'training'} onClick={() => train(exercise, angle)}>Train again</button>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Result({ model: { metrics }, note }) {
  return (
    <div className="mt-2">
      <p>{note}</p>
      <dl className="mt-2 flex flex-wrap gap-x-8 gap-y-2">
        {[['Model', percent(metrics.accuracy)], ['Fixed rules', percent(metrics.rules)], ['Reps', metrics.right + metrics.wrong], ['People', metrics.people]].map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse"><dt className="text-sm text-mute">{label}</dt><dd className="numeral text-3xl">{value}</dd></div>
        ))}
      </dl>
    </div>
  )
}
