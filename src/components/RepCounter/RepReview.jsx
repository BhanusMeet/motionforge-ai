import { Check, X } from 'lucide-react'

/** Each counted rep with the app's verdict. Correcting one is what the app learns from. */
export function RepReview({ results, faults, onLabel }) {
  return (
    <section className="mt-7">
      <h2 className="font-semibold">Check the verdicts</h2>
      <p className="mt-1 text-mute">If one is wrong, correct it. The app adjusts to you from these.</p>
      <ol className="mt-3 max-h-80 divide-y divide-line overflow-y-auto">
        {results.map((r, i) => {
          const judged = r.faults.length ? 'wrong' : 'right'
          const verdict = r.label ?? judged
          const opposite = verdict === 'right' ? 'wrong' : 'right'
          const Icon = verdict === 'right' ? Check : X
          return (
            <li key={i} className="flex items-center gap-3 py-2.5">
              <span className={`grid size-7 shrink-0 place-items-center rounded-full text-black ${verdict === 'right' ? 'bg-lime' : 'bg-bad'}`}>
                <Icon aria-hidden="true" className="size-4" strokeWidth={3.5} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="font-medium">Rep {i + 1}: {verdict}</span>
                <span className="block text-sm text-mute">
                  {r.label && r.label !== judged ? 'Corrected by you' : r.faults.map((id) => faults[id].summary).join(', ') || 'No problems seen'}
                </span>
              </span>
              <button type="button" className="btn btn-quiet min-h-11 px-3 text-sm" onClick={() => onLabel(i, opposite === judged ? null : opposite)}>
                It was {opposite}<span className="sr-only">, rep {i + 1}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
