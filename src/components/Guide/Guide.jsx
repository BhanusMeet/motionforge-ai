import { useEffect, useRef, useState } from 'react'
import { STEPS, partOf } from '../../guide/steps.js'
import { getPlacement } from '../../guide/placement.js'
import { GuideFigure } from './GuideFigure.jsx'

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Re-renders every frame with `next(previous, msSinceLastFrame, time)`. */
function useMotion(first, next) {
  const [p, setP] = useState(first)
  const latest = useRef(next)
  useEffect(() => { latest.current = next })
  useEffect(() => {
    let id
    let before = performance.now()
    const frame = (now) => {
      const passed = now - before
      before = now
      setP((was) => latest.current(was, passed, now))
      id = requestAnimationFrame(frame)
    }
    id = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(id)
  }, [])
  return p
}
const toward = (target, speed) => (was, passed) => (Math.abs(target - was) < 0.002 ? target : was + (target - was) * (1 - Math.exp(-passed / speed)))

/** One step of the introduction, filling the picture. */
export function GuideIntro({ exercise, view, step }) {
  const [text, part, target] = STEPS[exercise.id][step]
  const p = useMotion(STEPS[exercise.id][0][2], toward(target, still() ? 1 : 420))
  return (
    <div className="absolute inset-0 flex flex-col bg-black">
      <GuideFigure id={exercise.id} view={exercise.guideView ?? view} p={p} part={part} className="min-h-0 w-full flex-1 p-4" />
      <p aria-live="polite" className="px-5 pb-6 text-center text-[clamp(1.4rem,5.5vmin,3rem)] font-bold leading-tight text-balance">{text}</p>
    </div>
  )
}

/**
 * The guide beside the person's picture.
 *   loop    shows the movement again and again
 *   follow  moves as far as the person does (`depth`), so someone new can copy it
 *   fix     shows the right movement after a mistake, with the body part that was wrong in lime
 */
export function GuidePanel({ exercise, view, mode, depth = 0, phase, fault }) {
  const steps = STEPS[exercise.id]
  const follow = mode === 'follow'
  const turning = useRef(0)
  const p = useMotion(0, (was, passed, now) => {
    if (follow) return toward(exercise.type === 'hold' ? 1 : Math.min(1, depth), 90)(was, passed)
    if (exercise.type === 'hold' || still()) return 1
    turning.current ||= now
    return (1 - Math.cos((now - turning.current) / 620)) / 2
  })
  const step = phase === 'rest' ? steps[0] : steps[phase === 'up' ? steps.length - 1 : p < 0.5 && steps.length > 3 ? 1 : steps.length > 3 ? 2 : 1]
  const part = mode === 'fix' ? partOf(fault) : follow ? step[1] : null

  return (
    <div
      className={`pointer-events-none absolute left-11 top-3 overflow-hidden rounded-2xl bg-black/80 sm:left-20 sm:top-6 ${
        mode === 'fix' ? 'w-[min(42vw,17rem)] outline-4 outline-bad' : 'w-[min(34vw,14rem)]'}`}
    >
      <GuideFigure id={exercise.id} view={exercise.guideView ?? view} p={p} part={part} className="aspect-square w-full p-2" />
      <p className={`px-3 pb-3 font-bold leading-tight ${mode === 'fix' ? 'text-[clamp(1.1rem,4vmin,1.9rem)]' : 'text-[clamp(0.9rem,2.8vmin,1.25rem)]'}`}>
        {mode === 'fix' ? 'Do it like this' : mode === 'loop' ? getPlacement(exercise, view).short : step[0]}
      </p>
    </div>
  )
}
