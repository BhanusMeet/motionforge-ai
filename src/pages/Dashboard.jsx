import { Link } from 'react-router'
import { WeeklyChart } from '../components/Charts/Charts.jsx'
import { ExerciseFigure } from '../components/ExerciseCard/ExerciseFigure.jsx'
import { BeginnerPlan } from '../components/ui/BeginnerPlan.jsx'
import { OldWorkouts, SyncStatus } from '../components/ui/SyncStatus.jsx'
import { getFaults } from '../engine/movementAnalyzer.js'
import { EXERCISES, exercisePath, getExercise } from '../exercises/catalog.js'
import { useAccount, useWorkouts } from '../hooks/useStore.js'
import { formatDate, formatDuration, plural } from '../utils/format.js'
import { getFeedbackHistory, getPerformance, getTotals, getWeeklyActivity, sessionPoints, sessionReps } from '../utils/stats.js'

const nameOf = (id) => getExercise(id)?.name ?? id

/** Every movement, standing on one floor line. Pick one to start. */
function Lineup() {
  return (
    <div className="relative -mx-5 overflow-x-auto px-5 pb-3 sm:mx-0 sm:px-0">
      <ul className="flex w-max">
        {EXERCISES.map((e) => (
          <li key={e.id}>
            <Link to={exercisePath(e)} className="group block w-32 pt-2 text-center">
              <span className="block border-b-2 border-line transition-colors group-hover:border-lime">
                <ExerciseFigure id={e.id} className="mx-auto -mb-2 size-28 transition-transform duration-200 group-hover:-translate-y-1 motion-reduce:transition-none" />
              </span>
              <span className="mt-3 block px-1 font-medium group-hover:text-lime">{e.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

const Empty = ({ children }) => <p className="mt-1 max-w-sm text-mute">{children}</p>

export default function Dashboard() {
  const { profile, consent } = useAccount()
  const { status, list: sessions } = useWorkouts()
  const totals = getTotals(sessions)
  const week = getWeeklyActivity(sessions)
  const weekMs = week.reduce((sum, d) => sum + d.minutes * 60000, 0)
  const performance = getPerformance(sessions)
  const feedback = getFeedbackHistory(sessions).slice(0, 5)
  // Zeros are only true once the server has answered.
  const unknown = status !== 'ready' && sessions.length === 0

  return (
    <>
      <h1 className="display text-4xl sm:text-5xl">Welcome, {profile.name}</h1>
      <p className="mt-3 text-lg text-mute">
        {unknown ? 'Getting your workouts' : totals.workouts ? `Your last workout was ${nameOf(sessions[0].exerciseId).toLowerCase()}, ${formatDate(sessions[0].startedAt)}.` : profile.level === 'beginner' ? 'Your first workout is ready below.' : 'Pick a movement below for your first workout.'}
      </p>
      <SyncStatus />
      <OldWorkouts />

      <dl className="mt-8 grid grid-cols-2 gap-x-4 gap-y-6 border-y border-line py-6 sm:grid-cols-4">
        {[['Workouts', totals.workouts.toLocaleString('en')], ['Reps', totals.reps.toLocaleString('en')], ['Training time', formatDuration(totals.durationMs)], ['Points', sessions.reduce((sum, s) => sum + sessionPoints(s), 0).toLocaleString('en')]].map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse justify-end">
            <dt className="mt-1 text-mute">{label}</dt>
            <dd className="numeral text-4xl sm:text-6xl">{unknown ? <span className="text-mute" aria-label="Not loaded yet">-</span> : value}</dd>
          </div>
        ))}
      </dl>

      {!unknown && <BeginnerPlan />}

      <section className="mt-10">
        <h2 className="mb-2 text-xl font-semibold">{profile.level === 'beginner' ? 'Or pick any movement' : 'Start a workout'}</h2>
        <Lineup />
      </section>

      <div className="mt-12 grid gap-12 lg:grid-cols-2">
        <section>
          <h2 className="text-xl font-semibold">Minutes trained, last 7 days</h2>
          <p className="mb-5 mt-1 text-mute">{weekMs ? `${formatDuration(weekMs)} of training` : unknown ? 'Not loaded yet' : 'No training recorded this week'}</p>
          <WeeklyChart data={week} />
        </section>

        <section>
          <h2 className="text-xl font-semibold">Recent workouts</h2>
          {sessions.length === 0 ? <Empty>{unknown ? 'Not loaded yet' : 'Nothing here yet. Finish a workout and save it, and it appears here.'}</Empty> : (
            <>
              <ul className="mt-3 divide-y divide-line">
                {sessions.slice(0, 4).map((s) => (
                  <li key={s.id} className="flex items-baseline justify-between gap-4 py-3">
                    <span>
                      <span className="block font-medium">{nameOf(s.exerciseId)}</span>
                      <span className="text-sm text-mute">{formatDate(s.startedAt)}</span>
                    </span>
                    <span className="text-right">
                      <span className="block font-medium">{s.holdMs ? `${formatDuration(s.holdMs)} held` : plural(sessionReps(s), 'rep')}</span>
                      <span className="text-sm text-mute">{Number.isFinite(s.formScore) ? `${Math.round(s.formScore)}% form` : formatDuration(s.durationMs)}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <Link to="/progress" className="btn btn-quiet mt-4">See all workouts</Link>
            </>
          )}
        </section>

        <section>
          <h2 className="text-xl font-semibold">How each exercise is going</h2>
          {performance.length === 0 ? <Empty>Your form score for each exercise shows here, compared with your earlier workouts.</Empty> : (
            <ul className="mt-3 divide-y divide-line">
              {performance.slice(0, 6).map((p) => (
                <li key={p.exerciseId} className="flex items-center gap-4 py-2.5">
                  <ExerciseFigure id={p.exerciseId} className="size-14 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{nameOf(p.exerciseId)}</span>
                    <span className="text-sm text-mute">{p.heldMs ? `${formatDuration(p.heldMs)} held` : plural(p.reps, 'rep')} in {plural(p.workouts, 'workout')}</span>
                  </span>
                  <span className="text-right">
                    <span className="numeral block text-3xl">{p.lastForm === null ? <span className="text-mute">No score</span> : `${Math.round(p.lastForm)}%`}</span>
                    {p.change !== null && (
                      <span className="text-sm text-mute">{Math.abs(p.change) < 1 ? 'Same as before' : `${Math.abs(Math.round(p.change))} points ${p.change > 0 ? 'up' : 'down'}`}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2 className="text-xl font-semibold">Form feedback</h2>
          {feedback.length === 0 ? <Empty>{sessions.length ? 'No form errors so far.' : 'What to work on shows here once you have trained.'}</Empty> : (
            <ul className="mt-3 divide-y divide-line">
              {feedback.map((f) => (
                <li key={f.exerciseId + f.fault} className="flex items-baseline justify-between gap-4 py-3">
                  <span>
                    <span className="block font-medium">{getFaults(f.exerciseId)[f.fault]?.summary ?? f.fault}</span>
                    <span className="text-sm text-mute">{nameOf(f.exerciseId)}, last seen {formatDate(f.lastAt)}</span>
                  </span>
                  <span className="shrink-0 text-mute">{getExercise(f.exerciseId)?.type === 'hold' ? plural(f.count, 'hold') : plural(f.count, 'rep')}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {!consent && profile.age >= 18 && (
        <p className="mt-14 max-w-xl border-t border-line pt-6 text-mute">
          MotionForge can learn from how real people move, if they choose to share it.{' '}
          <Link to="/settings#research" className="font-medium text-lime underline underline-offset-4">See what sharing involves</Link>
        </p>
      )}
    </>
  )
}
