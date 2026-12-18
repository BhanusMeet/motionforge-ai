import { formatClock } from '../../utils/format.js'

export function WorkoutTimer({ elapsed, paused, large }) {
  return (
    <div>
      <h2 className="text-mute">{paused ? 'Time (paused)' : 'Time'}</h2>
      <p className={`numeral ${large ? 'text-8xl sm:text-9xl' : 'text-5xl'} ${paused ? 'text-mute' : ''}`}>{formatClock(elapsed)}</p>
    </div>
  )
}
