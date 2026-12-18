import { Minus, Plus } from 'lucide-react'

/** Rep count for the current set. `automatic` when the camera counts; the buttons then correct it. */
export function RepCounter({ reps, set, onChange, disabled, automatic }) {
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <h2 className="text-mute">Reps</h2>
        <p className="text-mute">Set <span className="font-semibold text-white">{set}</span></p>
      </div>
      <div className="mt-1 flex items-center justify-between gap-3">
        <output aria-live="polite" className="numeral text-8xl sm:text-9xl">{reps}</output>
        <div className="flex gap-2">
          <button type="button" className="btn btn-quiet size-14 p-0" aria-label="Remove one rep" disabled={disabled || reps === 0} onClick={() => onChange(reps - 1)}>
            <Minus aria-hidden="true" />
          </button>
          <button type="button" className="btn btn-quiet size-14 p-0" aria-label="Add one rep" disabled={disabled} onClick={() => onChange(reps + 1)}>
            <Plus aria-hidden="true" />
          </button>
        </div>
      </div>
      <p className="mt-2 text-sm text-mute">
        {automatic
          ? 'Counted by the camera. Use the buttons to correct it.'
          : "Count by hand for now. Automatic counting isn't built for this exercise yet."}
      </p>
    </div>
  )
}
