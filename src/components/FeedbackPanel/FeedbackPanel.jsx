import { Check, X } from 'lucide-react'

const TONES = {
  good: 'bg-lime text-black',
  warn: 'bg-warn text-black',
  bad: 'bg-bad text-black',
  info: 'bg-black/80 text-white',
}
const ICONS = { good: Check, bad: X }

/**
 * One message over the camera, sized to be read from across a room even on a phone.
 * `progress` (0-1) fills the panel while a hand is held up.
 */
export function FeedbackPanel({ tone, message, progress = 0 }) {
  const Icon = ICONS[tone]
  return (
    <div className="pointer-events-none absolute inset-x-3 bottom-3 flex justify-center sm:bottom-6">
      <div className={`relative flex max-w-full items-center gap-3 overflow-hidden rounded-2xl px-5 py-3 sm:px-7 sm:py-4 ${TONES[tone]}`}>
        {progress > 0 && <span aria-hidden="true" className="absolute inset-y-0 left-0 bg-lime/50" style={{ width: `${progress * 100}%` }} />}
        {Icon && <Icon aria-hidden="true" strokeWidth={4} className="relative size-[clamp(2rem,9vmin,4.5rem)] shrink-0" />}
        <p aria-live="polite" className="relative text-[clamp(1.6rem,7vmin,3.75rem)] font-bold leading-tight text-balance">{message}</p>
      </div>
    </div>
  )
}
