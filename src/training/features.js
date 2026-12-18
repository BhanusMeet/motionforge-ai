import { toLandmarks } from '../data/sampleFormat.js'
import { JOINTS, LM } from '../engine/landmarks.js'
import { calculateAngle } from '../utils/calculations.js'

/**
 * Turns one recorded rep into a fixed list of numbers for the form model. Training and live use both come
 * through here. Everything is an angle or a ratio to the person's own torso, so body size, distance from the
 * camera and the side they face don't matter. Change FEATURE_VERSION with anything here: older models then stop.
 */
export const FEATURE_VERSION = 1
const MOMENTS = 7 // the rep is read at this many evenly spaced points

const NAMES = ['knee', 'hip', 'elbow', 'shoulder']
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

/** Signals of one frame, or null when the body isn't usable. `side` is the limb nearer the camera. */
function readFrame(landmarks, aspect, view, side) {
  const p = landmarks.map(({ x, y, visibility }) => ({ x: x * aspect, y, visibility }))
  const pick = (name, s = side) => p[LM[`${s.toUpperCase()}_${name}`]]
  const pair = (name) => [pick(name, 'left'), pick(name, 'right')]
  const [shoulder, hip, knee, ankle, heel, toe] = ['SHOULDER', 'HIP', 'KNEE', 'ANKLE', 'HEEL', 'FOOT_INDEX']
    .map((name) => (view === 'side' ? pick(name) : mid(...pair(name))))
  const torso = Math.hypot(shoulder.x - hip.x, shoulder.y - hip.y)
  if (!(torso > 0.02)) return null
  const tilt = (a, b) => (Math.atan2(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) * 180) / Math.PI
  const angle = (name, s) => calculateAngle(...JOINTS[name][s].map((i) => p[i]))
  const shared = {
    torsoTilt: tilt(shoulder, hip),
    hipHeight: (ankle.y - hip.y) / torso,
    heel: (toe.y - heel.y) / torso,
  }
  if (view === 'side') {
    return {
      ...shared, ...Object.fromEntries(NAMES.map((n) => [n, angle(n, side)])),
      shinTilt: tilt(knee, ankle),
      kneeOverAnkle: Math.abs(knee.x - ankle.x) / torso,
      wristFromShoulder: Math.hypot(pick('WRIST').x - shoulder.x, pick('WRIST').y - shoulder.y) / torso,
    }
  }
  const both = NAMES.flatMap((n) => {
    const [l, r] = [angle(n, 'left'), angle(n, 'right')]
    return [[n, (l + r) / 2], [`${n}Uneven`, Math.abs(l - r)]]
  })
  const width = (name) => Math.abs(pair(name)[0].x - pair(name)[1].x) / torso
  const uneven = (name) => Math.abs(pair(name)[0].y - pair(name)[1].y) / torso
  return {
    ...shared, ...Object.fromEntries(both), kneeWidth: width('KNEE'), ankleWidth: width('ANKLE'), wristWidth: width('WRIST'),
    shouldersUneven: uneven('SHOULDER'), hipsUneven: uneven('HIP'), wristsUneven: uneven('WRIST'), shift: Math.abs(hip.x - ankle.x) / torso,
  }
}

/** The numbers for one rep, or null when it can't be read. `frames` as stored in movement_samples. */
export function extractFeatures({ frames, aspect, view }) {
  const poses = frames.map(toLandmarks)
  const seen = (side) => poses.reduce((sum, p) => sum + JOINTS.knee[side].concat(JOINTS.elbow[side]).reduce((s, i) => s + p[i].visibility, 0), 0)
  const side = seen('left') >= seen('right') ? 'left' : 'right'
  const read = poses.map((p, i) => ({ ms: frames[i][0], signals: readFrame(p, aspect, view, side) })).filter((r) => r.signals)
  if (read.length < 5) return null

  const last = read.at(-1).ms
  const numbers = [last / 1000]
  for (const name of Object.keys(read[0].signals)) {
    const values = read.map((r) => r.signals[name])
    const at = (ms) => {
      const next = read.findIndex((r) => r.ms >= ms)
      if (next <= 0) return values[Math.max(0, next)]
      const share = (ms - read[next - 1].ms) / (read[next].ms - read[next - 1].ms || 1)
      return values[next - 1] + (values[next] - values[next - 1]) * share
    }
    for (let i = 0; i < MOMENTS; i++) numbers.push(at((last * i) / (MOMENTS - 1)))
    numbers.push(Math.min(...values), Math.max(...values))
  }
  return numbers.every(Number.isFinite) ? numbers : null
}
