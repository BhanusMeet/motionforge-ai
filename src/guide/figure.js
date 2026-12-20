import { LM } from '../engine/landmarks.js'
import { MOVEMENTS } from './movements.js'
import { squatLandmarks } from './squatModel.js'

/**
 * The guide's body at any moment of an exercise, done right. It comes from the same jointed model the form
 * checks are tested with, so what it shows is movement those checks call correct. A drawing, not a detection.
 */
const ASPECT = 16 / 9
const HEAD = 0.085
const FOOT = 0.065
const HOLDS_WEIGHT = new Set(['bicep-curl', 'shoulder-press', 'lateral-raise', 'romanian-deadlift'])
const ON_TOES = new Set(['pushup', 'plank'])

const landmarksOf = (id, p, view) => (id === 'squat' || id === 'goblet-squat' ? squatLandmarks(p, { view }) : MOVEMENTS[id](p, { view }))
const add = (a, b, length) => {
  const d = Math.hypot(b.x, b.y) || 1
  return { x: a.x + (b.x / d) * length, y: a.y + (b.y / d) * length }
}
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const away = (from, to) => ({ x: to.x - from.x, y: to.y - from.y })

/** { head, neck, torso, arms, legs, weights }: points in frame heights. Legs run hip, knee, ankle, heel, toe. */
export function guidePose(id, p, view) {
  const lm = landmarksOf(id, p, view)
  const point = (side, name) => {
    const { x, y } = lm[LM[`${side}_${name}`]]
    return { x: x * ASPECT, y }
  }
  const front = view === 'front'
  const limbs = ['LEFT', 'RIGHT'].map((side, i) => {
    const outward = i === 0 ? 1 : -1
    const [shoulder, elbowAt, wristAt, hip, knee, ankle] = ['SHOULDER', 'ELBOW', 'WRIST', 'HIP', 'KNEE', 'ANKLE'].map((n) => point(side, n))
    let arm = [shoulder, elbowAt, wristAt]
    if (id === 'goblet-squat') {
      arm = front
        ? [shoulder, { x: shoulder.x + outward * 0.03, y: shoulder.y + 0.13 }, { x: shoulder.x - outward * 0.06, y: shoulder.y + 0.07 }]
        : [shoulder, { x: shoulder.x + 0.02, y: shoulder.y + 0.13 }, { x: shoulder.x + 0.1, y: shoulder.y + 0.06 }]
    }
    if (id === 'plank') arm = [shoulder, { x: shoulder.x, y: 0.98 }, { x: shoulder.x + 0.13, y: 0.98 }]
    // The back foot of a lunge rolls up onto its toes.
    const backFoot = id === 'lunge' && i === 1 ? 0.05 * Math.min(1, p * 2) : 0
    let foot
    if (front) foot = [ankle, { x: ankle.x + outward * 0.035, y: ankle.y + 0.025 }]
    else {
      const shank = away(knee, ankle)
      const standing = ankle.y > 0.8 && !ON_TOES.has(id)
      // A foot in the air stays at a right angle to the shin; on the toes, it points down.
      const toward = standing ? { x: 1, y: 0.05 } : ON_TOES.has(id) ? { x: 0.25, y: 1 } : { x: shank.y, y: -shank.x }
      foot = [add(ankle, toward, -0.02), add(ankle, toward, ON_TOES.has(id) ? 0.045 : FOOT)]
    }
    if (backFoot) {
      foot[1] = { x: ankle.x + 0.045, y: ankle.y + 0.003 }
      ankle.y -= backFoot
      foot[0] = { x: ankle.x - 0.015, y: ankle.y + 0.01 }
    }
    return { arm, leg: [hip, knee, ankle, ...foot] }
  })
  const [near, far] = limbs
  const neck = front ? mid(near.arm[0], far.arm[0]) : near.arm[0]
  const hips = front ? mid(near.leg[0], far.leg[0]) : near.leg[0]
  const separate = id === 'lunge' || id === 'front-kick' // from the side, other exercises move both legs as one
  const hands = limbs.map((l) => l.arm[2])
  return {
    head: id === 'glute-bridge' ? { x: neck.x - HEAD, y: neck.y } : add(neck, away(hips, neck), HEAD),
    neck,
    torso: front ? [near.arm[0], far.arm[0], far.leg[0], near.leg[0], near.arm[0]] : [neck, hips],
    arms: front ? limbs.map((l) => l.arm) : [near.arm],
    legs: front || separate ? limbs.map((l) => l.leg) : [near.leg],
    weights: id === 'goblet-squat' ? [front ? mid(...hands) : hands[0]] : HOLDS_WEIGHT.has(id) ? (front ? hands : [hands[0]]) : [],
  }
}

/** A box around the whole movement, so the figure keeps its size while it moves: [x, y, width, height]. */
export function guideBox(id, view) {
  const points = [0, 0.2, 0.4, 0.55, 0.7, 0.85, 1].flatMap((p) => {
    const pose = guidePose(id, p, view)
    return [pose.head, ...pose.torso, ...pose.arms.flat(), ...pose.legs.flat()]
  })
  const xs = points.map((q) => q.x)
  const ys = points.map((q) => q.y)
  const pad = 0.07
  const size = [Math.max(...xs) - Math.min(...xs) + 2 * pad, Math.max(...ys) - Math.min(...ys) + 2 * pad]
  return [Math.min(...xs) - pad, Math.min(...ys) - pad, ...size]
}
