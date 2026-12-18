import { useCallback, useEffect, useEffectEvent, useState } from 'react'
import { getPoseDetector } from '../engine/poseDetector.js'

const MAX_FAILED_FRAMES = 30

/**
 * Runs pose detection on each new video frame while `active`.
 * `onResult(pose | null, now)` is called for every processed frame; null means nobody is in view.
 * It runs outside React's render cycle, so draw in it but don't set state on every call.
 */
export function usePoseDetection(videoRef, { active, variant, onResult }) {
  const [state, setState] = useState({ status: 'loading', fps: 0, delegate: null })
  const [attempt, setAttempt] = useState(0)
  const emit = useEffectEvent(onResult)

  useEffect(() => {
    if (!active) return
    let stopped = false
    let frameId = 0

    async function run() {
      let detector
      setState({ status: 'loading', fps: 0, delegate: null })
      try {
        detector = await getPoseDetector(variant)
      } catch (error) {
        console.error('Pose model failed to load', error)
        if (!stopped) setState({ status: 'error', fps: 0, delegate: null })
        return
      }
      if (stopped) return

      let lastVideoTime = -1
      let failed = 0
      let frames = 0
      let windowStart = performance.now()

      const tick = () => {
        if (stopped) return
        const video = videoRef.current
        if (video && video.readyState >= 2 && video.videoWidth && video.currentTime !== lastVideoTime) {
          lastVideoTime = video.currentTime
          try {
            const pose = detector.detect(video)
            emit(pose, performance.now())
            failed = 0
            frames += 1
          } catch (error) {
            failed += 1
            if (failed === 1) console.error('Pose detection failed on a frame', error)
            if (failed >= MAX_FAILED_FRAMES) {
              setState({ status: 'error', fps: 0, delegate: detector.delegate })
              return
            }
          }
          const now = performance.now()
          if (now - windowStart >= 1000) {
            setState({ status: 'ready', fps: Math.round((frames * 1000) / (now - windowStart)), delegate: detector.delegate })
            frames = 0
            windowStart = now
          }
        }
        frameId = requestAnimationFrame(tick)
      }
      tick()
    }
    run()

    return () => {
      stopped = true
      cancelAnimationFrame(frameId)
    }
  }, [videoRef, active, variant, attempt])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  return { ...state, retry }
}
