import { Check, Minus, X } from 'lucide-react'

const STATES = {
  true: { Icon: Check, text: 'Done', box: 'bg-lime text-black' },
  false: { Icon: X, text: 'Not yet', box: 'bg-warn text-black' },
  null: { Icon: Minus, text: 'Waiting', box: 'bg-raised text-mute' },
}

export function PositionChecklist({ checks }) {
  return (
    <ul className="space-y-2.5">
      {checks.map(({ id, label, ok }) => {
        const { Icon, text, box } = STATES[ok]
        return (
          <li key={id} className="flex items-center gap-3">
            <span className={`grid size-6 shrink-0 place-items-center rounded-full ${box}`}>
              <Icon aria-hidden="true" className="size-4" strokeWidth={3} />
            </span>
            <span className={ok === null ? 'text-mute' : ''}>{label}</span>
            <span className="sr-only">{text}</span>
          </li>
        )
      })}
    </ul>
  )
}
