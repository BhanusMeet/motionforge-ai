import { calculateDistance, calculateMidpoint, validateLandmarkVisibility } from '../utils/calculations.js'
import { LM, REGIONS } from './landmarks.js'

/** Defaults; an exercise can override any of them through its `positioning` field. */
export const POSITION_DEFAULTS = {
  minVisibility: 0.5,
  // Largest side of the body's bounding box, as a fraction of the frame.
  minBodySize: 0.45,
  maxBodySize: 0.96,
  // Allowed horizontal position of the middle of the body.
  centerRange: [0.28, 0.72],
  // Shoulder width / torso length: wide when facing the camera, narrow from the side.
  // The ranges overlap so a slight turn is accepted in either view.
  frontMinRatio: 0.45,
  sideMaxRatio: 0.55,
}

const listWords = (words) =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`

/** Required body regions the camera can't see. */
export function findMissingRegions(landmarks, { regions, view, minVisibility = POSITION_DEFAULTS.minVisibility }) {
  return regions.filter((key) => {
    const { left, right } = REGIONS[key]
    const l = validateLandmarkVisibility(landmarks, left, { minVisibility }).ok
    const r = validateLandmarkVisibility(landmarks, right, { minVisibility }).ok
    return view === 'side' ? !(l || r) : !(l && r)
  })
}

/** Sentence for missing regions, or null when nothing is missing. */
export function describeMissing(missing) {
  if (!missing.length) return null
  if (missing.length > 2) return 'Camera cannot detect your full body. Step back.'
  return `Camera can't see your ${listWords(missing.map((k) => REGIONS[k].name))}. Step back or adjust the camera.`
}

function boundingBox(landmarks, regions, view, minVisibility) {
  const points = regions
    .flatMap((key) => [...REGIONS[key].left, ...REGIONS[key].right])
    .map((i) => landmarks[i])
    .filter((p) => view !== 'side' || (p.visibility ?? 0) >= minVisibility)
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }
}

/**
 * Checks whether the person is placed well enough for an exercise.
 * Each check is true, false, or null when it can't be judged yet; null is never reported as a pass.
 * @returns {{ ready: boolean, message: string, checks: {id: string, label: string, ok: boolean|null}[] }}
 */
export function checkPosition(landmarks, { aspect = 1, view = 'front', regions, positioning } = {}) {
  const cfg = { ...POSITION_DEFAULTS, ...positioning }
  const result = { person: false, body: null, distance: null, center: null, angle: null }
  const wholeBody = regions.length === Object.keys(REGIONS).length
  const finish = (message, ready = false) => ({
    ready,
    message,
    checks: [
      { id: 'person', label: 'Person found', ok: result.person },
      { id: 'body', label: wholeBody ? 'Whole body in frame' : 'Upper body in frame', ok: result.body },
      { id: 'distance', label: 'Right distance', ok: result.distance },
      { id: 'center', label: 'Centered', ok: result.center },
      { id: 'angle', label: view === 'side' ? 'Side to camera' : 'Facing camera', ok: result.angle },
    ],
  })

  if (!landmarks?.length) return finish('Step into view of the camera.')
  result.person = true

  const missing = findMissingRegions(landmarks, { regions, view, minVisibility: cfg.minVisibility })
  result.body = missing.length === 0
  if (!result.body) return finish(describeMissing(missing))

  const box = boundingBox(landmarks, regions, view, cfg.minVisibility)
  const size = Math.max(box.maxX - box.minX, box.maxY - box.minY)
  const centerX = (box.minX + box.maxX) / 2
  result.distance = size >= cfg.minBodySize && size <= cfg.maxBodySize
  result.center = centerX >= cfg.centerRange[0] && centerX <= cfg.centerRange[1]

  const shoulders = [landmarks[LM.LEFT_SHOULDER], landmarks[LM.RIGHT_SHOULDER]]
  const torso = calculateDistance(
    calculateMidpoint(...shoulders),
    calculateMidpoint(landmarks[LM.LEFT_HIP], landmarks[LM.RIGHT_HIP]),
    aspect,
  )
  const ratio = torso ? calculateDistance(...shoulders, aspect) / torso : null
  if (ratio !== null) result.angle = view === 'side' ? ratio <= cfg.sideMaxRatio : ratio >= cfg.frontMinRatio

  if (size < cfg.minBodySize) return finish('Move closer to the camera.')
  if (size > cfg.maxBodySize) return finish('Step back a little.')
  if (!result.center) return finish('Move toward the middle of the frame.')
  if (!result.angle) return finish(view === 'side' ? 'Turn side-on to the camera.' : 'Turn to face the camera.')
  return finish('You are in position.', true)
}

/**
 * Steadies a flickering yes/no signal: it must hold for `onMs` to switch on and fail for `offMs` to switch off.
 */
export function createSteadyFlag({ onMs = 800, offMs = 600 } = {}) {
  let value = false
  let changedAt = null
  return (raw, now) => {
    if (raw === value) {
      changedAt = null
      return value
    }
    changedAt ??= now
    if (now - changedAt >= (raw ? onMs : offMs)) {
      value = raw
      changedAt = null
    }
    return value
  }
}
