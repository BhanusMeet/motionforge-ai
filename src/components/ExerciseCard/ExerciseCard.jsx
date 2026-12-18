import { Link } from 'react-router'
import { exercisePath } from '../../exercises/catalog.js'
import { ExerciseFigure } from './ExerciseFigure.jsx'

export function ExerciseCard({ exercise, children }) {
  return (
    <Link to={exercisePath(exercise)} className="group flex items-center gap-5 rounded-xl bg-panel p-5 transition-colors hover:bg-raised">
      <ExerciseFigure id={exercise.id} className="size-24 shrink-0 sm:size-28" />
      <span>
        <span className="block text-lg font-semibold group-hover:text-lime">{exercise.name}</span>
        <span className="mt-1 block text-mute">Film from the {exercise.views.join(' or ')}</span>
        <span className="block text-mute">{exercise.type === 'hold' ? 'Times your hold' : 'Counts your reps'}</span>
        {children}
      </span>
    </Link>
  )
}
