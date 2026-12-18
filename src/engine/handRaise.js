import { LM } from './landmarks.js'

const MIN_VISIBILITY = 0.5
const GAP_MS = 250 // dropouts shorter than this don't restart the hold

/** True when exactly one hand is above the head. Two hands up is an exercise, such as a shoulder press. */
export function isOneHandRaised(lm) {
  if (!lm) return false
  const seen = (p) => (p.visibility ?? 0) >= MIN_VISIBILITY && p.y >= 0 && p.x >= 0 && p.x <= 1
  const nose = lm[LM.NOSE]
  const shoulderY = (lm[LM.LEFT_SHOULDER].y + lm[LM.RIGHT_SHOULDER].y) / 2
  const hipY = (lm[LM.LEFT_HIP].y + lm[LM.RIGHT_HIP].y) / 2
  const neck = shoulderY - nose.y
  // Standing or sitting upright; lying down puts hands level with the head all the time.
  if (!seen(nose) || neck <= 0 || hipY - shoulderY < neck * 0.8) return false

  const isUp = (wrist) => seen(wrist) && wrist.y < nose.y - neck * 0.3
  const left = lm[LM.LEFT_WRIST]
  const right = lm[LM.RIGHT_WRIST]
  if (isUp(left) === isUp(right)) return false
  const other = isUp(left) ? right : left
  return !seen(other) || other.y > shoulderY
}

/** Hands-free button: fires once when one hand stays up for `holdMs`, then waits for it to come down. */
export function createHandRaise({ holdMs = 1800 } = {}) {
  let since = null
  let lastUp = 0
  let fired = false
  return (landmarks, now) => {
    if (isOneHandRaised(landmarks)) {
      since ??= now
      lastUp = now
    } else if (since !== null && now - lastUp > GAP_MS) {
      since = null
      fired = false
    }
    if (since === null || fired) return { progress: 0, fired: false }
    const progress = Math.min(1, (lastUp - since) / holdMs)
    if (progress < 1) return { progress, fired: false }
    fired = true
    return { progress: 1, fired: true }
  }
}
