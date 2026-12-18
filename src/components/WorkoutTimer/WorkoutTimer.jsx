import { formatClock } from '../../utils/format.js'

export function WorkoutTimer({ elapsed, paused }) {
  return (
    <div>
      <h2 className="text-mute">{paused ? 'Time (paused)' : 'Time'}</h2>
      <p className={`numeral text-5xl ${paused ? 'text-mute' : ''}`}>{formatClock(elapsed)}</p>
    </div>
  )
}
