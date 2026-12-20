import { LANDMARK_COUNT, LM } from '../engine/landmarks.js'

/**
 * A jointed figure for each exercise. The moving guide is drawn from it, and tests check analysis against it,
 * because its movement is known exactly. Never used as camera input in the app.
 * Units are frame heights. `p` runs from 0 (start) to 1 (full range). Options, for tests, add one mistake at a time.
 */
const ASPECT = 16 / 9
const RAD = Math.PI / 180
const FLOOR = 0.98
const TORSO = 0.25
const LEG = 0.2 // thigh, and shank
const ARM = 0.14 // upper arm, and forearm

/** Point at `length` from `from`. 0 degrees = straight down, 90 = forward (+x), 180 = up. */
const out = (from, length, degrees) => ({ x: from.x + length * Math.sin(degrees * RAD), y: from.y + length * Math.cos(degrees * RAD) })
const mix = (a, b, p) => a + (b - a) * p
/** The joint between two equal segments that connect a and c. */
function bend(a, c, length, side) {
  const dx = c.x - a.x
  const dy = c.y - a.y
  const d = Math.hypot(dx, dy)
  const h = Math.sqrt(Math.max(0, length ** 2 - (d / 2) ** 2)) * side
  return { x: (a.x + c.x) / 2 - (dy / d) * h, y: (a.y + c.y) / 2 + (dx / d) * h }
}

function toLandmarks(left, right, { noise = 0, random = Math.random } = {}) {
  const lm = Array.from({ length: LANDMARK_COUNT }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0 }))
  for (const [side, body] of [['LEFT', left], ['RIGHT', right]]) {
    for (const name of ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle']) {
      const j = () => (random() - 0.5) * 2 * noise
      lm[LM[`${side}_${name.toUpperCase()}`]] = { x: 0.5 + (body[name].x + j()) / ASPECT, y: body[name].y + j(), z: 0, visibility: 0.95 }
    }
    const place = (name, from, dx, dy) => {
      lm[LM[name]] = { x: 0.5 + (body[from].x + dx) / ASPECT, y: body[from].y + dy, z: 0, visibility: 0.95 }
    }
    place('NOSE', 'shoulder', side === 'LEFT' ? 0 : -(right.shoulder.x - left.shoulder.x) / 2, -0.07)
    place(`${side}_EAR`, 'shoulder', 0, -0.07)
    place(`${side}_HEEL`, 'ankle', -0.02, 0.01 - (body.heelUp ?? 0))
    place(`${side}_FOOT_INDEX`, 'ankle', 0.03, 0.01)
  }
  return lm
}
const fromSide = (near, options, far = near) => toLandmarks(near, far, options)
const facing = (make, options) => {
  const flip = (body) => Object.fromEntries(Object.entries(body).map(([k, v]) => [k, { x: -v.x, y: v.y }]))
  return toLandmarks(make(1), flip(make(-1)), options)
}

const standing = { hip: { x: 0.05, y: FLOOR - 2 * LEG }, knee: { x: 0.05, y: FLOOR - LEG }, ankle: { x: 0.05, y: FLOOR } }
const shoulderAt = { x: 0.09, y: standing.hip.y - TORSO }

/** A body held level between hands and toes. `sag` moves the hips down, as a share of body length. */
function level(reach, sag, options, elbow) {
  const shoulder = { x: 0.3, y: FLOOR - reach }
  const ankle = { x: -0.35, y: FLOOR - 0.04 }
  const at = (t, drop) => ({ x: mix(shoulder.x, ankle.x, t), y: mix(shoulder.y, ankle.y, t) + drop })
  const wrist = { x: 0.3, y: FLOOR }
  return fromSide({ shoulder, wrist, elbow: elbow ?? bend(shoulder, wrist, ARM, 1), hip: at(0.385, sag * 0.65), knee: at(0.69, sag * 0.3), ankle }, options)
}

export const MOVEMENTS = {
  pushup: (p, o = {}) => level(2 * ARM * Math.sin((mix(172, 85, p) / 2) * RAD), o.sag ?? 0, o),
  plank: (p, o = {}) => level(0.14, o.sag ?? 0, o, { x: 0.3, y: FLOOR }),
  lunge(p, { lean = 5, step = 0.4, heelRise = 0, ...o } = {}) {
    const hip = { x: 0, y: FLOOR - 2 * LEG * (1 - 0.47 * p) }
    const shoulder = out(hip, TORSO, 180 - lean * p)
    const leg = (sign) => {
      const ankle = { x: sign * (step / 2) * Math.min(1, p * 2), y: FLOOR }
      return { shoulder, hip, knee: bend(hip, ankle, LEG, -1), ankle, heelUp: (sign > 0 ? heelRise : 0.06) * p, elbow: out(shoulder, ARM, 0), wrist: out(shoulder, 2 * ARM, 0) }
    }
    return fromSide(leg(1), o, leg(-1))
  },
  'bicep-curl'(p, { drift = 0, swing = 0, view = 'front', ...o } = {}) {
    const arm = (shoulder) => {
      const elbow = out(shoulder, ARM, drift * p)
      // From the front only the height of the wrist changes.
      const wrist = view === 'front' ? { x: elbow.x, y: elbow.y + ARM * Math.cos(mix(5, 145, p) * RAD) } : out(elbow, ARM, mix(5, 145, p))
      return { shoulder, elbow, wrist }
    }
    if (view === 'side') return fromSide({ ...standing, ...arm(out(standing.hip, TORSO, 180 + swing * p)) }, o)
    return facing(() => ({ ...standing, ...arm(shoulderAt) }), o)
  },
  'shoulder-press'(p, { uneven = 0, tilt = 0, ...o } = {}) {
    return facing((sign) => {
      const shoulder = { x: shoulderAt.x, y: shoulderAt.y + sign * tilt * p }
      const wrist = { x: 0.12, y: shoulder.y - mix(0.04, 0.275, p) + (sign > 0 ? uneven * p : 0) }
      return { ...standing, shoulder, elbow: bend(shoulder, wrist, ARM, 1), wrist }
    }, o)
  },
  'lateral-raise'(p, { top = 88, bent = 10, uneven = 0, ...o } = {}) {
    return facing((sign) => {
      const raise = mix(8, sign > 0 ? top - uneven : top, p)
      const elbow = out(shoulderAt, ARM, raise)
      return { ...standing, shoulder: shoulderAt, elbow, wrist: out(elbow, ARM, raise + bent) }
    }, o)
  },
  'romanian-deadlift'(p, { knees = 25, reach = 0, heelRise = 0, ...o } = {}) {
    const ankle = { x: 0, y: FLOOR }
    const knee = out(ankle, LEG, 180 - (knees * p) / 3)
    const hip = out(knee, LEG, 180 + ((knees * 2) / 3) * p)
    const shoulder = out(hip, TORSO, 180 - mix(3, 72, p))
    return fromSide({ ankle, knee, hip, shoulder, heelUp: heelRise * p, elbow: out(shoulder, ARM, reach * p), wrist: out(shoulder, 2 * ARM, reach * p) }, o)
  },
  'glute-bridge'(p, { feet = 0.2, heelRise = 0, ...o } = {}) {
    const shoulder = { x: -0.25, y: FLOOR }
    const hip = { x: mix(0, -0.01, p), y: FLOOR - 0.115 * p }
    const ankle = { x: feet, y: FLOOR }
    return fromSide({ shoulder, hip, ankle, heelUp: heelRise * p, knee: bend(hip, ankle, LEG, -1), elbow: { x: -0.12, y: FLOOR }, wrist: { x: 0, y: FLOOR } }, o)
  },
  'jumping-jack'(p, { feet = 0.18, ...o } = {}) {
    const raise = mix(10, 165, p)
    const ankle = { x: mix(0.05, feet, p), y: FLOOR }
    return facing(() => ({ ...standing, ankle, knee: { x: (0.05 + ankle.x) / 2, y: FLOOR - LEG }, shoulder: shoulderAt, elbow: out(shoulderAt, ARM, raise), wrist: out(shoulderAt, 2 * ARM, raise) }), o)
  },
  'front-kick'(p, { chamber = true, extend = true, lean = 8, height = 1, heelRise = 0, view = 'side', sideLean = 0, ...o } = {}) {
    const hip = { x: 0, y: FLOOR - 2 * LEG }
    const shoulder = out(hip, TORSO, 180 + lean * p)
    const thigh = chamber ? Math.min(1, p * 1.8) * 80 * height : p * 85 * height
    const fold = chamber ? (p < 0.55 ? (p / 0.55) * 100 : extend ? 100 * (1 - (p - 0.55) / 0.45) : mix(100, 60, (p - 0.55) / 0.45)) : 5
    const knee = out(hip, LEG, thigh)
    if (view === 'front') {
      // The same kick seen head-on: heights stay, forward movement disappears.
      const ankle = out(knee, LEG, thigh - fold)
      const tip = TORSO * Math.sin(sideLean * p * RAD)
      return facing((sign) => {
        const top = { x: 0.09 + sign * tip, y: shoulder.y }
        const leg = sign > 0 ? [knee.y, ankle.y] : [FLOOR - LEG, FLOOR]
        return { hip: { x: 0.05, y: hip.y }, knee: { x: 0.06, y: leg[0] }, ankle: { x: 0.05, y: leg[1] }, shoulder: top, elbow: out(top, ARM, 25), wrist: out(top, ARM * 1.3, 5) }
      }, o)
    }
    const arms = { shoulder, elbow: out(shoulder, ARM, 20), wrist: out(shoulder, 2 * ARM, 20) }
    const support = { ...arms, hip, knee: { x: 0, y: FLOOR - LEG }, ankle: { x: 0, y: FLOOR }, heelUp: heelRise * p }
    return fromSide({ ...arms, hip, knee, ankle: out(knee, LEG, thigh - fold) }, o, support)
  },
  'horse-stance'(p, { knees = 0.2, sink = 0.7, lean = 0, feet = 0.2, tilt = 0, ...o } = {}) {
    const knee = { x: knees, y: FLOOR - 0.19 }
    const hipY = knee.y - 0.19 * (1 - sink * p)
    const shoulders = (sign) => ({ x: 0.09 + sign * TORSO * Math.sin(lean * RAD), y: hipY - TORSO + sign * tilt })
    return facing((sign) => ({ hip: { x: 0.05, y: hipY }, knee, ankle: { x: feet, y: FLOOR }, shoulder: shoulders(sign), elbow: out(shoulders(sign), ARM, 30), wrist: out(shoulders(sign), ARM * 1.6, 5) }), o)
  },
}
