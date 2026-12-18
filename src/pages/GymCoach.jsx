import { ExerciseCard } from '../components/ExerciseCard/ExerciseCard.jsx'
import { PageHeader } from '../components/ui/PageHeader.jsx'
import { EXERCISES } from '../exercises/catalog.js'

export default function GymCoach() {
  return (
    <>
      <PageHeader title="Gym coach">
        The bodyweight squat has automatic rep counting and form feedback. The other exercises have live body
        tracking and positioning help, and you count the reps yourself.
      </PageHeader>
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {EXERCISES.filter((e) => e.mode === 'gym').map((e) => (
          <li key={e.id} className="grid"><ExerciseCard exercise={e} /></li>
        ))}
      </ul>
    </>
  )
}
