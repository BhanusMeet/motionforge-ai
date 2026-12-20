import { calculateAngle, calculateDistance, validateLandmarkVisibility } from '../utils/calculations.js'
import { LM } from './landmarks.js'

const SIDE_POINTS = {
  left: { shoulder: LM.LEFT_SHOULDER, elbow: LM.LEFT_ELBOW, wrist: LM.LEFT_WRIST, hip: LM.LEFT_HIP, knee: LM.LEFT_KNEE, ankle: LM.LEFT_ANKLE, heel: LM.LEFT_HEEL, toe: LM.LEFT_FOOT_INDEX },
  right: { shoulder: LM.RIGHT_SHOULDER, elbow: LM.RIGHT_ELBOW, wrist: LM.RIGHT_WRIST, hip: LM.RIGHT_HIP, knee: LM.RIGHT_KNEE, ankle: LM.RIGHT_ANKLE, heel: LM.RIGHT_HEEL, toe: LM.RIGHT_FOOT_INDEX },
}

/** The points of one body side by name. A point the camera can't really see is null. */
export function readSide(lm, side, minVisibility) {
  return Object.fromEntries(
    Object.entries(SIDE_POINTS[side]).map(([name, i]) => [name, validateLandmarkVisibility(lm, [i], { minVisibility }).ok ? lm[i] : null]),
  )
}

export function nearerSide(lm) {
  const total = (side) => Object.values(SIDE_POINTS[side]).reduce((sum, i) => sum + (lm[i].visibility ?? 0), 0)
  return total('left') >= total('right') ? 'left' : 'right'
}

export const all = (...points) => points.every(Boolean)
export const angle = calculateAngle
export const distance = calculateDistance
export const mean = (a, b) => (a + b) / 2
export const gap = (a, b, aspect) => (all(a, b) ? Math.abs(a.x - b.x) * aspect : null)

/** Degrees a line leans away from pointing straight up (0) toward level (90) or beyond. */
export function leanOf(lower, upper, aspect) {
  if (!lower || !upper) return null
  return Math.atan2(Math.abs(upper.x - lower.x) * aspect, lower.y - upper.y) * (180 / Math.PI)
}

/** How far the heel is above the toes, as a fraction of the shin's length. Compare with the start position. */
export const heelHeight = ({ knee, ankle, heel, toe }, aspect) => (all(knee, ankle, heel, toe) ? (toe.y - heel.y) / distance(knee, ankle, aspect) : null)
/** Change since the start position, or null when either is unknown. */
export const since = (value, start) => (value == null || start === undefined ? null : value - start)

/**
 * For a body that should be straight and roughly level: how far `middle` hangs below (+) or rises
 * above (-) the line between its neighbors, as a fraction of that line's length.
 */
export function sagOf(a, middle, b, aspect) {
  if (!all(a, middle, b) || Math.abs(b.x - a.x) < 0.02) return null
  const t = (middle.x - a.x) / (b.x - a.x)
  return (middle.y - (a.y + t * (b.y - a.y))) / distance(a, b, aspect)
}

/** Tip of the shoulder line, in degrees. The sign shows which side is lower. */
export function shoulderTilt(left, right, aspect) {
  if (!all(left.shoulder, right.shoulder)) return null
  const dx = Math.abs(left.shoulder.x - right.shoulder.x) * aspect
  return Math.atan2(left.shoulder.y - right.shoulder.y, dx) * (180 / Math.PI)
}
