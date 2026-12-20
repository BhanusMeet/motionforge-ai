import { LANDMARK_COUNT, LM } from '../engine/landmarks.js'

/**
 * A jointed figure doing squats, projected to landmarks. The moving guide is drawn from it, and tests check
 * analysis against it, because its depth and faults are known exactly. Never used as camera input in the app.
 * Units are frame heights; `down` runs from 0 (standing) to 1 (thighs level).
 */
export function squatLandmarks(down, { view = 'side', aspect = 16 / 9, lean = 40, heelRise = 0, kneeIn = 0, tiltBy = 0, feet = 1, shoulderLean = null, shift = 0, scale = 1, noise = 0, random = Math.random } = {}) {
  const rad = Math.PI / 180
  const thigh = 0.2 * scale
  const shank = 0.2 * scale
  const torso = 0.25 * scale
  const floor = 0.9
  const shankTilt = 25 * down * rad
  const thighUp = Math.asin(1 - down) // above level
  const tilt = (shoulderLean ?? lean * down) * rad

  // Forward/back position (f) and height (y) in the side plane.
  const ankle = { f: 0, y: floor - 0.02 }
  const knee = { f: shank * Math.sin(shankTilt), y: ankle.y - shank * Math.cos(shankTilt) }
  const hip = { f: knee.f - thigh * Math.cos(thighUp), y: knee.y - thigh * Math.sin(thighUp) }
  const shoulder = { f: hip.f + torso * Math.sin(tilt), y: hip.y - torso * Math.cos(tilt) }
  const nose = { f: shoulder.f + 0.02, y: shoulder.y - 0.09 * scale }
  const wrist = { f: shoulder.f + 0.2 * scale * down, y: shoulder.y + 0.2 * scale * (1 - down) }
  const heel = { f: -0.03, y: floor - heelRise * down * thigh }
  const toe = { f: 0.06, y: floor }

  const lm = Array.from({ length: LANDMARK_COUNT }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.95 }))
  const jitter = () => (random() - 0.5) * 2 * noise
  // Half-widths across the body, for the front view.
  const put = (left, right, p, half, offset = 0) => {
    for (const [i, sign] of [[left, 1], [right, -1]]) {
      const across = view === 'side' ? p.f + sign * 0.008 : sign * half + offset
      lm[i] = { x: 0.5 + across / aspect + jitter() / aspect, y: p.y + jitter(), z: 0, visibility: view === 'side' && sign < 0 ? 0.3 : 0.95 }
    }
  }
  const sway = shift * down * thigh
  put(LM.NOSE, LM.NOSE, nose, 0, sway)
  put(LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, shoulder, 0.09 * scale, sway)
  if (view === 'front') lm[LM.LEFT_SHOULDER].y += Math.tan(tiltBy * down * rad) * 0.18 * scale
  put(LM.LEFT_ELBOW, LM.RIGHT_ELBOW, wrist, 0.1 * scale, sway)
  put(LM.LEFT_WRIST, LM.RIGHT_WRIST, wrist, 0.1 * scale, sway)
  put(LM.LEFT_HIP, LM.RIGHT_HIP, hip, 0.05 * scale, sway)
  put(LM.LEFT_KNEE, LM.RIGHT_KNEE, knee, 0.08 * scale * (1 + 0.3 * down - kneeIn * down))
  put(LM.LEFT_ANKLE, LM.RIGHT_ANKLE, ankle, 0.08 * scale * feet)
  put(LM.LEFT_HEEL, LM.RIGHT_HEEL, heel, 0.08 * scale * feet)
  put(LM.LEFT_FOOT_INDEX, LM.RIGHT_FOOT_INDEX, toe, 0.09 * scale)
  lm[LM.NOSE].visibility = 0.95
  return lm
}

/** Depth at time t (ms) for repeated squats: stand, lower, hold, rise. */
export function squatDepthAt(t, { depth = 1, stand = 1000, lower = 1200, hold = 300, rise = 900 } = {}) {
  const smooth = (x) => x * x * (3 - 2 * x)
  let p = t % (stand + lower + hold + rise)
  if (p < stand) return 0
  p -= stand
  if (p < lower) return depth * smooth(p / lower)
  p -= lower
  if (p < hold) return depth
  return depth * (1 - smooth((p - hold) / rise))
}
