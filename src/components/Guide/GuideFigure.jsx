import { useMemo } from 'react'
import { guideBox, guidePose } from '../../guide/figure.js'

const line = (points) => points.map((q) => `${q.x.toFixed(4)},${q.y.toFixed(4)}`).join(' ')

/** The guide's body at moment `p` (0 to 1). `part` is drawn in lime. */
export function GuideFigure({ id, view, p, part, className = '' }) {
  const box = useMemo(() => guideBox(id, view), [id, view])
  const { head, neck, torso, arms, legs, weights } = guidePose(id, p, view)
  const tone = (...names) => (names.includes(part) ? 'var(--color-lime)' : '#fff')
  const width = (...names) => (names.includes(part) ? 0.032 : 0.02)

  return (
    <svg viewBox={box.join(' ')} aria-hidden="true" className={className} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <line x1={box[0]} x2={box[0] + box[2]} y1={box[1] + box[3] - 0.05} y2={box[1] + box[3] - 0.05} stroke="#6b6b6b" strokeWidth="0.006" />
      {[...legs].reverse().map((leg, i) => {
        const far = view === 'side' && legs.length > 1 && i === 0
        return (
          <g key={i} opacity={far ? 0.45 : 1}>
            <polyline points={line(leg.slice(0, 3))} stroke={tone('legs')} strokeWidth={width('legs')} />
            <polyline points={line(view === 'side' ? leg.slice(3) : [leg[2], leg[4]])} stroke={tone('feet')} strokeWidth={width('feet')} />
            <circle cx={leg[2].x} cy={leg[2].y} r={part === 'feet' ? 0.02 : 0.013} fill={tone('feet')} />
          </g>
        )
      })}
      <polyline points={line(torso)} stroke={tone('torso', 'hips')} strokeWidth={width('torso', 'hips')} />
      <polyline points={line([head, neck])} stroke="#fff" strokeWidth="0.02" />
      <circle cx={head.x} cy={head.y} r="0.045" fill="#fff" />
      {arms.map((arm, i) => <polyline key={i} points={line(arm)} stroke={tone('arms')} strokeWidth={width('arms')} />)}
      {part === 'shoulders' && arms.map((arm, i) => <circle key={i} cx={arm[0].x} cy={arm[0].y} r="0.026" fill="var(--color-lime)" />)}
      {part === 'hips' && legs.map((leg, i) => <circle key={i} cx={leg[0].x} cy={leg[0].y} r="0.026" fill="var(--color-lime)" />)}
      {weights.map((w, i) => <circle key={i} cx={w.x} cy={w.y} r="0.03" fill="#000" stroke="#fff" strokeWidth="0.014" />)}
    </svg>
  )
}
