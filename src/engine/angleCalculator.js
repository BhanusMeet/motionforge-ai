import { calculateAngle, validateLandmarkVisibility } from '../utils/calculations.js'
import { JOINTS } from './landmarks.js'

/**
 * Current angle of each requested joint on both sides.
 * A side whose three landmarks are not all visible is null, never an estimate.
 */
export function measureJointAngles(landmarks, jointNames, { aspect = 1, minVisibility = 0.5 } = {}) {
  const result = {}
  for (const name of jointNames) {
    result[name] = {}
    for (const side of ['left', 'right']) {
      const [a, b, c] = JOINTS[name][side]
      const seen = validateLandmarkVisibility(landmarks, [a, b, c], { minVisibility }).ok
      result[name][side] = seen
        ? calculateAngle(landmarks[a], landmarks[b], landmarks[c], aspect)
        : null
    }
  }
  return result
}
