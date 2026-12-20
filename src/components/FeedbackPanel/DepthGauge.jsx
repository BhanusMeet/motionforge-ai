const FULL = 1.1 // a little room beyond the full range

/** How far into the movement the body is, filling the way the work goes. The line marks good range. */
export function DepthGauge({ depth, goodDepth, direction }) {
  const percent = (value) => `${Math.min(100, (value / FULL) * 100)}%`
  const up = direction === 'up'
  return (
    <div aria-hidden="true" className="absolute bottom-40 left-4 top-4 w-4 rounded-full bg-black/60 sm:bottom-44 sm:left-8 sm:top-8 sm:w-6">
      <div className={`flex size-full flex-col overflow-hidden rounded-full border-2 border-white/70 ${up ? 'justify-end' : ''}`}>
        <div
          className={`w-full transition-[height] duration-100 ease-linear ${depth >= goodDepth ? 'bg-lime' : 'bg-white'}`}
          style={{ height: percent(depth) }}
        />
      </div>
      <div className="absolute -inset-x-2 h-1 rounded bg-lime" style={{ [up ? 'bottom' : 'top']: percent(goodDepth) }} />
    </div>
  )
}
