import { Trash2 } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import { FormTrendChart, WeeklyChart } from '../components/Charts/Charts.jsx'
import { PageHeader } from '../components/ui/PageHeader.jsx'
import { BeginnerPlan } from '../components/ui/BeginnerPlan.jsx'
import { ShareStatus } from '../components/ui/ShareStatus.jsx'
import { SyncStatus } from '../components/ui/SyncStatus.jsx'
import { deleteWorkout } from '../data/workouts.js'
import { getExercise } from '../exercises/catalog.js'
import { useWorkouts } from '../hooks/useStore.js'
import { formatDate, formatDuration } from '../utils/format.js'
import { getFormTrend, getPersonalRecords, getTotals, getWeeklyActivity, sessionReps } from '../utils/stats.js'
import { messageOf } from '../lib/supabase.js'

const nameOf = (id) => getExercise(id)?.name ?? id

export default function Progress() {
  const { status, list: sessions } = useWorkouts()
  const justTrained = useLocation().state?.learned !== undefined
  async function remove(id) {
    if (!window.confirm('Delete this workout? This cannot be undone.')) return
    try {
      await deleteWorkout(id)
    } catch (error) {
      window.alert(messageOf(error))
    }
  }

  if (sessions.length === 0) {
    return (
      <>
        <PageHeader title="Progress">
          {status === 'ready' ? 'Your totals, records and history build up here from the workouts you save. There are none yet.' : status === 'error' ? null : 'Getting your workouts'}
        </PageHeader>
        <SyncStatus />
        <Link to="/gym" className="btn btn-primary mt-6">Choose an exercise</Link>
      </>
    )
  }

  const totals = getTotals(sessions)
  const trend = getFormTrend(sessions)
  const stats = [
    ['Workouts', totals.workouts.toLocaleString('en')],
    ['Reps', totals.reps.toLocaleString('en')],
    ['Training time', formatDuration(totals.durationMs)],
  ]

  return (
    <>
      <PageHeader title="Progress" />
      <SyncStatus />
      <ShareStatus />
      {justTrained && <div className="mb-12"><BeginnerPlan /></div>}
      <dl className="grid grid-cols-3 gap-4 border-y border-line py-6">
        {stats.map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse justify-end">
            <dt className="mt-1 text-mute">{label}</dt>
            <dd className="numeral text-4xl sm:text-6xl">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-12 grid gap-12 lg:grid-cols-2">
        <section>
          <h2 className="mb-5 text-xl font-semibold">Minutes trained, last 7 days</h2>
          <WeeklyChart data={getWeeklyActivity(sessions)} />
        </section>
        <section>
          <h2 className="mb-5 text-xl font-semibold">Form accuracy</h2>
          {trend.length ? (
            <>
              <FormTrendChart data={trend} />
              <p className="mt-3 text-sm text-mute">Form score of each workout. An estimate from the camera, not a coach's assessment.</p>
            </>
          ) : (
            <p className="max-w-sm text-mute">
              No scores yet. The trend starts with the next workout you save.
            </p>
          )}
        </section>
      </div>

      <section className="mt-12">
        <h2 className="mb-3 text-xl font-semibold">Personal records</h2>
        <Table head={['Exercise', 'Best set', 'Heaviest', 'Longest workout']}>
          {getPersonalRecords(sessions).map((r) => (
            <tr key={r.exerciseId}>
              <td className="py-3 pr-4 font-medium">{nameOf(r.exerciseId)}</td>
              <td className="py-3 pr-4">{r.bestHoldMs ? `${formatDuration(r.bestHoldMs)} held` : r.bestSet ? `${r.bestSet} reps` : 'No reps'}</td>
              <td className="py-3 pr-4">{r.heaviestKg ? `${r.heaviestKg} kg` : <span className="text-mute">None</span>}</td>
              <td className="py-3 pr-4">{formatDuration(r.longestMs)}</td>
            </tr>
          ))}
        </Table>
      </section>

      <section className="mt-12">
        <h2 className="mb-3 text-xl font-semibold">History</h2>
        <Table head={['Exercise', 'Date', 'Sets', 'Reps', 'Form', 'Time', '']}>
          {sessions.map((s) => (
            <tr key={s.id}>
              <td className="py-2 pr-4 font-medium">{nameOf(s.exerciseId)}{s.loadKg ? `, ${s.loadKg} kg` : ''}</td>
              <td className="whitespace-nowrap py-2 pr-4">{formatDate(s.startedAt)}</td>
              <td className="py-2 pr-4">{s.sets.length}</td>
              <td className="whitespace-nowrap py-2 pr-4">{s.holdMs ? `${formatDuration(s.holdMs)} held` : s.repSource === 'auto' ? sessionReps(s) : s.sets.length ? `${sessionReps(s)} by hand` : 0}</td>
              <td className="py-2 pr-4">{Number.isFinite(s.formScore) ? `${Math.round(s.formScore)}%` : <span className="text-mute">Not measured</span>}</td>
              <td className="whitespace-nowrap py-2 pr-4">{formatDuration(s.durationMs)}</td>
              <td className="py-2 text-right">
                <button
                  type="button" className="cursor-pointer rounded-md p-2.5 text-mute hover:bg-raised hover:text-white"
                  aria-label={`Delete ${nameOf(s.exerciseId)} from ${formatDate(s.startedAt)}`}
                  onClick={() => remove(s.id)}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                </button>
              </td>
            </tr>
          ))}
        </Table>
      </section>
    </>
  )
}

function Table({ head, children }) {
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-xl text-left tabular-nums">
        <thead className="border-b border-line text-mute">
          <tr>{head.map((h, i) => <th key={i} scope="col" className="py-2 pr-4 font-normal">{h || <span className="sr-only">Actions</span>}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  )
}
