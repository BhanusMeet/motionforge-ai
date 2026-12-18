/**
 * Geometry helpers for pose landmarks. Pure functions, no DOM.
 *
 * Landmarks are normalized: x is a fraction of frame width, y a fraction of frame height.
 * On a 16:9 frame those units differ in size, so any angle or distance taken from them
 * directly is wrong. Pass `aspect` (width / height) to put both axes in the same unit.
 * Every function returns null when its input is unusable.
 */

const usable = (p) => p != null && Number.isFinite(p.x) && Number.isFinite(p.y)

/** Angle at `b`, in degrees (0-180), between the segments b-a and b-c. */
export function calculateAngle(a, b, c, aspect = 1) {
  if (!usable(a) || !usable(b) || !usable(c)) return null
  const v1x = (a.x - b.x) * aspect
  const v1y = a.y - b.y
  const v2x = (c.x - b.x) * aspect
  const v2y = c.y - b.y
  if ((v1x === 0 && v1y === 0) || (v2x === 0 && v2y === 0)) return null
  const cross = v1x * v2y - v1y * v2x
  const dot = v1x * v2x + v1y * v2y
  return Math.abs(Math.atan2(cross, dot)) * (180 / Math.PI)
}

/** Distance between two points, in units of frame height. */
export function calculateDistance(a, b, aspect = 1) {
  if (!usable(a) || !usable(b)) return null
  return Math.hypot((a.x - b.x) * aspect, a.y - b.y)
}

/** Point halfway between two landmarks. Visibility is that of the less visible one. */
export function calculateMidpoint(a, b) {
  if (!usable(a) || !usable(b)) return null
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    z: ((a.z ?? 0) + (b.z ?? 0)) / 2,
    visibility: Math.min(a.visibility ?? 1, b.visibility ?? 1),
  }
}

/**
 * How far a chain such as shoulder-hip-ankle is from straight, and how far it leans.
 * deviation: degrees away from a straight line at the middle point (0 = straight).
 * lean: degrees between the first-to-last line and vertical (0 = upright, 90 = horizontal).
 */
export function calculateBodyAlignment(top, middle, bottom, aspect = 1) {
  const angle = calculateAngle(top, middle, bottom, aspect)
  if (angle === null) return null
  const dx = Math.abs(top.x - bottom.x) * aspect
  const dy = Math.abs(top.y - bottom.y)
  return { deviation: 180 - angle, lean: Math.atan2(dx, dy) * (180 / Math.PI) }
}

/** Similarity of a left and right measurement: 1 = equal, 0 = differs by `tolerance` or more. */
export function calculateSymmetry(left, right, tolerance = 45) {
  if (!Number.isFinite(left) || !Number.isFinite(right) || !(tolerance > 0)) return null
  return Math.max(0, 1 - Math.abs(left - right) / tolerance)
}

/**
 * Checks that the landmarks at `indices` were really seen: confident enough and inside the frame.
 * MediaPipe guesses positions for body parts outside the picture, so both tests are needed.
 */
export function validateLandmarkVisibility(landmarks, indices, { minVisibility = 0.5, margin = 0 } = {}) {
  const missing = indices.filter((i) => {
    const p = landmarks?.[i]
    if (!usable(p) || (p.visibility ?? 0) < minVisibility) return true
    return p.x < -margin || p.x > 1 + margin || p.y < -margin || p.y > 1 + margin
  })
  return { ok: missing.length === 0, missing }
}
