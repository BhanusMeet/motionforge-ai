import { Check } from 'lucide-react'
import { Link } from 'react-router'
import { describeLoad, describeTarget, getPlan, suggestLoad, TARGETS } from '../../coach/plan.js'
import { exercisePath, getExercise } from '../../exercises/catalog.js'
import { useAccount, useSessions } from '../../hooks/useStore.js'
import { ExerciseFigure } from '../ExerciseCard/ExerciseFigure.jsx'

/** What to do today, in order, for someone new to training. Nothing for anyone else. */
export function BeginnerPlan() {
  const { profile } = useAccount()
  const sessions = useSessions()
  const plan = getPlan(profile, sessions)
  if (!plan) return null

  return (
    <section className="mt-10">
      <h2 className="text-xl font-semibold">{plan.next ? `Your plan for today: ${plan.name.toLowerCase()}` : 'Plan done for today'}</h2>
      <p className="mt-1 max-w-2xl text-mute">
        {plan.next === null ? 'Well done. Rest tomorrow, then come back for the next workout.'
          : plan.rest ? 'You trained yesterday, so today is for rest. This is your next workout.'
            : 'Go from top to bottom and rest a minute or two between sets. Three days a week is plenty, with a rest day between.'}
      </p>
      <ol className="mt-4 divide-y divide-line border-y border-line">
        {plan.items.map(({ id, done, setsDone }) => {
          const exercise = getExercise(id)
          const load = suggestLoad(id, profile, sessions)
          return (
            <li key={id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <ExerciseFigure id={id} className={`size-16 shrink-0 ${done ? 'opacity-50' : ''}`} />
              <span className="min-w-40 flex-1">
                <span className="block font-medium">{exercise.name}</span>
                <span className="block text-mute">{describeTarget(id)}{load && `, ${describeLoad(id, load.kg)}`}</span>
                {!done && setsDone > 0 && <span className="block text-lime">{setsDone} of {TARGETS[id].sets} done</span>}
              </span>
              {done ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-lime"><Check aria-hidden="true" className="size-5" /> Done</span>
              ) : (
                <>
                  <Link to={exercisePath(exercise)} className={`btn ${id === plan.next && !plan.rest ? 'btn-primary' : 'btn-quiet'}`}>Start<span className="sr-only"> {exercise.name}</span></Link>
                </>
              )}
            </li>
          )
        })}
      </ol>
      <p className="mt-3 max-w-2xl text-sm text-mute">
        Weights are a light starting guess, not medical advice. Stop if something hurts. If you have an injury or a health condition, ask a doctor first.
      </p>
    </section>
  )
}
