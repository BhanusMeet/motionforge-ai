import { SQUAT_THRESHOLDS } from '../../exercises/squat.js'

const FULL = 1.1 // a little room beyond thighs level

/** How low the hips are, filling downward like the movement itself. The line marks good depth. */
export function DepthGauge({ depth }) {
  const { goodDepth } = SQUAT_THRESHOLDS
  const percent = (value) => `${Math.min(100, (value / FULL) * 100)}%`
  return (
    <div aria-hidden="true" className="absolute bottom-28 left-4 top-4 w-4 rounded-full bg-black/60 sm:left-8 sm:top-8 sm:w-6">
      <div className="size-full overflow-hidden rounded-full border-2 border-white/70">
        <div
          className={`w-full transition-[height] duration-100 ease-linear ${depth >= goodDepth ? 'bg-lime' : 'bg-white'}`}
          style={{ height: percent(depth) }}
        />
      </div>
      <div className="absolute -inset-x-2 h-1 rounded bg-lime" style={{ top: percent(goodDepth) }} />
    </div>
  )
}
