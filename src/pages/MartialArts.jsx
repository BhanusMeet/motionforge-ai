import { ExerciseCard } from '../components/ExerciseCard/ExerciseCard.jsx'
import { PageHeader } from '../components/ui/PageHeader.jsx'
import { EXERCISES, PLANNED_MARTIAL_ARTS } from '../exercises/catalog.js'

export default function MartialArts() {
  return (
    <>
      <PageHeader title="Martial arts">
        Two experimental movements. The stance is timed and checked for alignment, and kicks are counted and checked for shape.
      </PageHeader>
      <ul className="grid gap-3 md:grid-cols-2">
        {EXERCISES.filter((e) => e.mode === 'martial').map((e) => (
          <li key={e.id} className="grid">
            <ExerciseCard exercise={e}><span className="mt-2 block text-sm text-lime">Experimental</span></ExerciseCard>
          </li>
        ))}
      </ul>
      <div className="mt-12 grid gap-10 md:grid-cols-2">
        <section>
          <h2 className="text-xl font-semibold">What this can and can't tell you</h2>
          <p className="mt-2 text-mute">
            The camera gives approximate joint positions. They help you see your alignment and symmetry, but they can't
            replace a teacher, and they say nothing about whether a technique works in a fight.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-semibold">Planned</h2>
          <ul className="mt-2 columns-2 text-mute">
            {PLANNED_MARTIAL_ARTS.map((name) => <li key={name} className="py-0.5">{name}</li>)}
          </ul>
        </section>
      </div>
    </>
  )
}
