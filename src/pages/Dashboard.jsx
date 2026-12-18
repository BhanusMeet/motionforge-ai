import { Link } from 'react-router'
import { WeeklyChart } from '../components/Charts/Charts.jsx'
import { ExerciseFigure } from '../components/ExerciseCard/ExerciseFigure.jsx'
import { EXERCISES, exercisePath, getExercise } from '../exercises/catalog.js'
import { usePeople, useSessions } from '../hooks/useStore.js'
import { formatDate, formatDuration, plural } from '../utils/format.js'
import { getTotals, getWeeklyActivity, sessionReps } from '../utils/stats.js'

/** Every trackable movement, standing on one floor line. Pick one to start. */
function Lineup() {
  return (
    <div className="-mx-5 mt-8 overflow-x-auto px-5 pb-3 sm:mx-0 sm:px-0">
      <ul className="flex w-max sm:grid sm:w-auto sm:grid-cols-4 sm:gap-y-6 lg:grid-cols-6">
        {EXERCISES.map((e) => (
          <li key={e.id}>
            <Link to={exercisePath(e)} className="group block w-36 pt-2 text-center sm:w-auto">
              <span className="block border-b-2 border-line transition-colors group-hover:border-lime">
                <ExerciseFigure id={e.id} className="mx-auto -mb-2 size-32 transition-transform duration-200 group-hover:-translate-y-1 motion-reduce:transition-none sm:size-36" />
              </span>
              <span className="mt-3 block px-1 font-medium group-hover:text-lime">{e.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function Dashboard() {
  const sessions = useSessions()
  const { person } = usePeople()
  const week = getWeeklyActivity(sessions)
  const weekMs = week.reduce((sum, d) => sum + d.minutes * 60000, 0)
  const totals = getTotals(sessions)

  return (
    <>
      <h1 className="display max-w-3xl text-4xl sm:text-5xl">Pick a movement and step in front of the camera</h1>
      <p className="mt-4 max-w-2xl text-lg text-mute">
        MotionForge tracks 33 points on your body live. The video is processed on this device and never uploaded.
      </p>
      {!person.weightKg && (
        <p className="mt-4">
          <Link to="/settings" className="font-medium text-lime underline underline-offset-4">Add your weight, height and experience</Link>
          <span className="text-mute"> so MotionForge can fit its advice to you.</span>
        </p>
      )}
      <Lineup />

      <div className="mt-14 grid gap-12 lg:grid-cols-2">
        <section>
          <h2 className="text-xl font-semibold">Minutes trained, last 7 days</h2>
          <p className="mb-5 mt-1 text-mute">
            {weekMs ? `${formatDuration(weekMs)} of training` : 'No training recorded this week'}
          </p>
          <WeeklyChart data={week} />
        </section>

        <section>
          <h2 className="text-xl font-semibold">Recent workouts</h2>
          {sessions.length === 0 ? (
            <p className="mt-1 max-w-sm text-mute">Nothing here yet. Finish a workout and save it, and it appears here.</p>
          ) : (
            <>
              <p className="mt-1 text-mute">
                {plural(totals.workouts, 'workout')} and {plural(totals.reps, 'rep')} so far
              </p>
              <ul className="mt-4 divide-y divide-line">
                {sessions.slice(0, 4).map((s) => (
                  <li key={s.id} className="flex items-baseline justify-between gap-4 py-3">
                    <span>
                      <span className="block font-medium">{getExercise(s.exerciseId)?.name ?? s.exerciseId}</span>
                      <span className="text-sm text-mute">{formatDate(s.startedAt)}</span>
                    </span>
                    <span className="text-right">
                      {s.sets.length > 0 && <span className="block font-medium">{plural(sessionReps(s), 'rep')}</span>}
                      <span className="text-sm text-mute">{formatDuration(s.durationMs)}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <Link to="/progress" className="btn btn-quiet mt-4">See all progress</Link>
            </>
          )}
        </section>
      </div>
    </>
  )
}
