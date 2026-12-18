import { Link } from 'react-router'
import { hasAnalysis } from '../../engine/movementAnalyzer.js'
import { exercisePath } from '../../exercises/catalog.js'
import { ExerciseFigure } from './ExerciseFigure.jsx'

export function ExerciseCard({ exercise, children }) {
  return (
    <Link to={exercisePath(exercise)} className="group flex items-center gap-5 rounded-xl bg-panel p-5 transition-colors hover:bg-raised">
      <ExerciseFigure id={exercise.id} className="size-24 shrink-0 sm:size-28" />
      <span>
        <span className="block text-lg font-semibold group-hover:text-lime">{exercise.name}</span>
        <span className="mt-1 block text-mute">Film from the {exercise.views.join(' or ')}</span>
        {exercise.type === 'hold' && <span className="block text-mute">Timed hold</span>}
        {hasAnalysis(exercise.id) && <span className="mt-2 block text-sm text-lime">Counts reps and checks form</span>}
        {children}
      </span>
    </Link>
  )
}
