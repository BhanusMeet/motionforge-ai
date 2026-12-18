import { useCallback, useEffect, useRef, useState } from 'react'

/** Stopwatch that measures from the clock, so a throttled tab doesn't lose time. */
export function useWorkoutTimer() {
  const [elapsed, setElapsed] = useState(0)
  const [running, setRunning] = useState(false)
  const banked = useRef(0)
  const startedAt = useRef(0)

  const start = useCallback(() => {
    startedAt.current = performance.now()
    setRunning(true)
  }, [])

  /** Stops the clock and returns the total in ms. */
  const pause = useCallback(() => {
    if (startedAt.current) banked.current += performance.now() - startedAt.current
    startedAt.current = 0
    setRunning(false)
    setElapsed(banked.current)
    return banked.current
  }, [])

  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setElapsed(banked.current + performance.now() - startedAt.current), 200)
    return () => clearInterval(id)
  }, [running])

  return { elapsed, start, pause }
}
