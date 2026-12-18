import { Pause, Play } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { zoomToBody } from '../../data/sampleFormat.js'
import { drawPose } from '../PoseOverlay/drawPose.js'

const REST_MS = 500 // between repeats

/** Plays a movement sample as a stick figure, over and over. Give it a key per sample. */
export function SkeletonPlayer({ frames, aspect, view, joints }) {
  const canvasRef = useRef(null)
  const timeRef = useRef(0)
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [slow, setSlow] = useState(false)
  const body = useMemo(() => zoomToBody(frames, aspect), [frames, aspect])
  const duration = frames.at(-1)[0]
  const index = Math.max(0, frames.findLastIndex(([ms]) => ms <= time))

  useEffect(() => {
    if (!playing) return
    let id = 0
    let last = performance.now()
    const tick = (now) => {
      const next = timeRef.current + (now - last) * (slow ? 0.4 : 1)
      last = now
      timeRef.current = next > duration + REST_MS ? 0 : next
      setTime(timeRef.current)
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [playing, slow, duration])

  useEffect(() => {
    const draw = () => drawPose(canvasRef.current, { videoWidth: 1000 * body.aspect, videoHeight: 1000 }, { landmarks: body.poses[index] }, { mirror: false, view, joints })
    draw()
    const observer = new ResizeObserver(draw)
    observer.observe(canvasRef.current)
    return () => observer.disconnect()
  }, [body, index, view, joints])

  return (
    <div>
      <canvas ref={canvasRef} role="img" aria-label="Stick figure of the movement" className="h-[45dvh] w-full rounded-lg bg-raised object-contain lg:h-[52dvh]" />
      <div className="mt-3 flex items-center gap-3">
        <button type="button" className="btn btn-quiet size-11 shrink-0 p-0" aria-label={playing ? 'Pause' : 'Play'} onClick={() => setPlaying(!playing)}>
          {playing ? <Pause aria-hidden="true" className="size-5" /> : <Play aria-hidden="true" className="size-5" />}
        </button>
        <input
          type="range" aria-label="Position in the movement" className="h-11 min-w-0 flex-1 accent-lime" min={0} max={duration} value={Math.min(time, duration)}
          onChange={(e) => {
            setPlaying(false)
            timeRef.current = Number(e.target.value)
            setTime(timeRef.current)
          }}
        />
        <button type="button" className="btn btn-quiet" aria-pressed={slow} onClick={() => setSlow(!slow)}>{slow ? 'Full speed' : 'Slow motion'}</button>
      </div>
    </div>
  )
}
