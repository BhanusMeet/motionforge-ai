import { FIGURES } from '../../exercises/figures.js'

const path = (points) => `M${points.map((p) => p.join(' ')).join('L')}`
const middle = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]

/** Arc across the inside of the angle a-b-c. */
function arcPath(a, b, c, r = 8) {
  const t1 = Math.atan2(a[1] - b[1], a[0] - b[0])
  const t2 = Math.atan2(c[1] - b[1], c[0] - b[0])
  const on = (t) => `${b[0] + r * Math.cos(t)} ${b[1] + r * Math.sin(t)}`
  const turn = (t2 - t1 + 2 * Math.PI) % (2 * Math.PI)
  return `M${on(t1)}A${r} ${r} 0 0 ${turn < Math.PI ? 1 : 0} ${on(t2)}`
}

/** Stick figure in the same visual language as the live skeleton. Decorative. */
export function ExerciseFigure({ id, className = '' }) {
  const { head, arms, legs, weights = [], arc, front } = FIGURES[id]
  const shoulder = front ? middle(arms[0][0], arms[1][0]) : arms[0][0]
  const hip = front ? middle(legs[0][0], legs[1][0]) : legs[0][0]
  const limbs = [...arms, ...legs]

  const arcs = (front ? [0, 1] : [0]).map((i) => {
    const arm = arms[i]
    const leg = legs[i]
    return {
      elbow: arm, shoulder: [leg[0], arm[0], arm[1]], hip: [arm[0], leg[0], leg[1]], knee: leg,
    }[arc]
  })

  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={className} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <g stroke="currentColor" strokeWidth="3">
        {front ? (
          <path d={`${path([arms[0][0], arms[1][0], legs[1][0], legs[0][0]])}Z`} />
        ) : (
          <path d={path([shoulder, hip])} />
        )}
        <path d={path([head, shoulder])} />
        {limbs.map((points, i) => (
          // From the side, the second leg is the far one.
          <path key={i} d={path(points)} opacity={!front && i === limbs.length - 1 && legs.length > 1 ? 0.45 : 1} />
        ))}
      </g>
      <circle cx={head[0]} cy={head[1]} r="6.5" fill="currentColor" />
      {weights.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill="#000" stroke="currentColor" strokeWidth="2.5" />)}
      <g className="stroke-lime" strokeWidth="2.5">
        {arcs.map(([a, b, c], i) => <path key={i} d={arcPath(a, b, c)} />)}
      </g>
      <g className="fill-lime">
        {arcs.map(([, b], i) => <circle key={i} cx={b[0]} cy={b[1]} r="2.6" />)}
      </g>
    </svg>
  )
}
