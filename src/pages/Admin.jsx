import { useEffect, useState } from 'react'
import { Datasets } from '../components/Admin/Datasets.jsx'
import { Models } from '../components/Admin/Models.jsx'
import { ReviewForm } from '../components/Admin/ReviewForm.jsx'
import { SkeletonPlayer } from '../components/Admin/SkeletonPlayer.jsx'
import { PageHeader } from '../components/ui/PageHeader.jsx'
import { train } from '../data/models.js'
import { PAGE_SIZE, getSample, listDatasets, listSamples } from '../data/review.js'
import { getFaults } from '../engine/movementAnalyzer.js'
import { EXERCISES, getExercise } from '../exercises/catalog.js'
import { messageOf } from '../lib/supabase.js'
import { formatDate, plural } from '../utils/format.js'

const STATUSES = { unreviewed: 'Not reviewed', approved: 'Approved', rejected: 'Rejected', uncertain: 'Set aside' }
const ANGLES = { side: 'Side view', front: 'Front view' }
const nameOf = (id) => getExercise(id)?.name ?? id

export default function Admin() {
  const [filter, setFilter] = useState({ status: 'unreviewed', exercise: '', angle: '', page: 0 })
  const [data, setData] = useState({ status: 'loading', samples: [], total: 0, datasets: [] })
  const [selectedId, setSelectedId] = useState(null)

  const [version, setVersion] = useState(0)
  const reload = () => setVersion((v) => v + 1)

  useEffect(() => {
    let current = true
    Promise.all([listSamples(filter), listDatasets()]).then(([list, datasets]) => {
      if (!current) return
      if (!list.samples.length && filter.page > 0) {
        setFilter({ ...filter, page: filter.page - 1 }) // the last sample of the last page was reviewed
        return
      }
      setData({ status: 'ready', ...list, datasets })
      setSelectedId((id) => (list.samples.some((s) => s.id === id) ? id : list.samples[0]?.id ?? null))
    }).catch((error) => current && setData((d) => ({ ...d, status: 'error', message: messageOf(error) })))
    return () => {
      current = false
    }
  }, [filter, version])

  /** A review changes what there is to learn from, so the model trains again. Holds keep the fixed rules. */
  function next(sample, decision) {
    const changesData = decision === 'approved' || sample.label_status === 'approved'
    if (changesData && getExercise(sample.exercise_id)?.type !== 'hold') train(sample.exercise_id, sample.camera_angle)
    const i = data.samples.findIndex((s) => s.id === selectedId)
    setSelectedId(data.samples[i + 1]?.id ?? data.samples[i - 1]?.id ?? null)
    reload()
  }

  const select = (key, label, options, all) => (
    <label className="min-w-36 flex-1">
      <span className="mb-1.5 block text-mute">{label}</span>
      <select className="field w-full" value={filter[key]} onChange={(e) => setFilter({ ...filter, [key]: e.target.value, page: 0 })}>
        <option value="">{all}</option>
        {Object.entries(options).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </label>
  )
  const first = filter.page * PAGE_SIZE

  return (
    <>
      <PageHeader title="Review samples">
        Movement shared by people who agreed to it. You see a stick figure and a random participant number, never who it is.
      </PageHeader>
      <div className="mb-7 flex flex-wrap gap-3">
        {select('status', 'Status', STATUSES, 'All')}
        {select('exercise', 'Exercise', Object.fromEntries(EXERCISES.map((e) => [e.id, e.name])), 'All exercises')}
        {select('angle', 'Camera angle', ANGLES, 'Both angles')}
      </div>

      {data.status === 'loading' && <p role="status" className="text-mute">Loading samples</p>}
      {data.status === 'error' && (
        <div role="alert">
          <p className="mb-4">{data.message}</p>
          <button type="button" className="btn btn-quiet" onClick={reload}>Try again</button>
        </div>
      )}
      {data.status === 'ready' && (
        <>
          {data.samples.length === 0 ? <p className="text-mute">No samples match these filters.</p> : (
            <div className="grid gap-8 lg:grid-cols-[16rem_1fr]">
              <div>
                <p className="mb-2 text-mute">{data.total > PAGE_SIZE ? `${first + 1} to ${first + data.samples.length} of ${data.total}` : plural(data.total, 'sample')}</p>
                <ul className="flex max-h-56 flex-col gap-1 overflow-y-auto lg:max-h-[70dvh]">
                  {data.samples.map((s) => (
                    <li key={s.id}>
                      <button type="button" aria-current={s.id === selectedId} onClick={() => setSelectedId(s.id)}
                        className={`w-full cursor-pointer rounded-lg px-3 py-2 text-left ${s.id === selectedId ? 'bg-raised' : 'hover:bg-panel'}`}>
                        <span className="block font-medium">{nameOf(s.exercise_id)}</span>
                        <span className="text-sm text-mute">{ANGLES[s.camera_angle]}, {STATUSES[s.label_status].toLowerCase()}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                {data.total > PAGE_SIZE && (
                  <div className="mt-3 flex gap-2">
                    <button type="button" className="btn btn-quiet" disabled={filter.page === 0} onClick={() => setFilter({ ...filter, page: filter.page - 1 })}>Previous</button>
                    <button type="button" className="btn btn-quiet" disabled={first + PAGE_SIZE >= data.total} onClick={() => setFilter({ ...filter, page: filter.page + 1 })}>Next</button>
                  </div>
                )}
              </div>
              {selectedId && <Sample key={selectedId} id={selectedId} onDone={next} />}
            </div>
          )}
          <Models />
          <Datasets datasets={data.datasets} onChange={reload} />
        </>
      )}
    </>
  )
}

function Sample({ id, onDone }) {
  const [state, setState] = useState({ status: 'loading' })
  useEffect(() => {
    let current = true
    getSample(id)
      .then((sample) => current && setState(sample ? { status: 'ready', sample } : { status: 'error', message: 'This sample is no longer available.' }))
      .catch((error) => current && setState({ status: 'error', message: messageOf(error) }))
    return () => {
      current = false
    }
  }, [id])
  if (state.status === 'loading') return <p role="status" className="text-mute">Loading movement</p>
  if (state.status === 'error') return <p role="alert">{state.message}</p>

  const { sample } = state
  const faults = getFaults(sample.exercise_id) ?? {}
  const appFaults = (sample.app_verdict.faults ?? []).map((f) => faults[f]?.summary ?? f)
  const details = [
    ['Participant', sample.participant_id.slice(0, 8)], ['Captured', formatDate(sample.captured_at)], ['Camera', ANGLES[sample.camera_angle]],
    ['Tracking confidence', `${Math.round(sample.mean_visibility * 100)}%`], ['Length', sample.frames ? `${(sample.frames.at(-1)[0] / 1000).toFixed(1)} sec` : 'Deleted'], ['Status', STATUSES[sample.label_status]],
  ]
  return (
    <article className="grid min-w-0 gap-8 xl:grid-cols-[1fr_20rem]">
      <div className="min-w-0">
        <h2 className="mb-4 text-xl font-semibold">{nameOf(sample.exercise_id)}</h2>
        {sample.frames
          ? <SkeletonPlayer frames={sample.frames} aspect={sample.aspect} view={sample.camera_angle} joints={getExercise(sample.exercise_id)?.joints ?? []} />
          : <p className="rounded-lg bg-panel px-4 py-3 text-mute">The model has learned from this rep, so its recording was deleted. Your label still counts each time it trains.</p>}
        <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
          {details.map(([label, value]) => <div key={label}><dt className="text-sm text-mute">{label}</dt><dd>{value}</dd></div>)}
        </dl>
      </div>
      <div>
        <ReviewForm sample={sample} faults={faults} onDone={(decision) => onDone(sample, decision)} />
        {/* Closed by default, so the reviewer judges the movement before seeing what the app thought. */}
        <details className="mt-6 rounded-lg bg-panel px-4 py-3">
          <summary className="cursor-pointer font-medium">What the app and the person said</summary>
          <p className="mt-2 text-mute">App: {appFaults.length ? appFaults.join(', ') : 'good form'}</p>
          <p className="text-mute">Person: {sample.self_label === 'right' ? 'says it was right' : sample.self_label === 'wrong' ? 'says it was wrong' : 'no correction'}</p>
        </details>
      </div>
    </article>
  )
}
