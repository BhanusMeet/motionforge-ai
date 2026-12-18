/**
 * Movement samples for research: body landmarks of one rep, never video. Only sent while consent is active.
 * Format 1 keeps the nose and everything from the shoulders down, in this order. Eyes, ears and mouth are
 * left out because no exercise needs them.
 */
export const SAMPLE_FORMAT = 1
export const STORED_LANDMARKS = [0, ...Array.from({ length: 22 }, (_, i) => i + 11)]

const FRAME_MS = 1000 / 15
const KEEP_MS = 13000
const LEAD_MS = 300 // a little of the start position before the rep

export const round = (v, digits = 4) => Number((v ?? 0).toFixed(digits))

/** Remembers the last seconds of movement, so a rep can be cut out once it is finished. */
export function createRecorder() {
  let frames = []
  return {
    add(landmarks, now) {
      if (!landmarks || (frames.length && now - frames.at(-1).now < FRAME_MS * 0.9)) return
      frames.push({ now, points: STORED_LANDMARKS.map((i) => landmarks[i]).map((p) => [round(p.x), round(p.y), round(p.z), round(p.visibility, 2)]) })
      while (now - frames[0].now > KEEP_MS) frames.shift()
    },
    /** Frames of the last `durationMs`, or null when there are too few to be useful. */
    cut(durationMs, now) {
      const part = frames.filter((f) => f.now >= now - durationMs - LEAD_MS)
      if (part.length < 5) return null
      return part.map((f) => [Math.round(f.now - part[0].now), ...f.points])
    },
    clear() {
      frames = []
    },
  }
}

/** One frame back to a 33-landmark array for drawing. Landmarks that weren't stored are invisible. */
export function toLandmarks([, ...points]) {
  const landmarks = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0 }))
  STORED_LANDMARKS.forEach((index, i) => {
    const [x, y, z, visibility] = points[i]
    landmarks[index] = { x, y, z, visibility }
  })
  return landmarks
}

/** Zooms in on the body: the part of the picture it ever covers, with a margin. Proportions stay as filmed. */
export function zoomToBody(frames, aspect) {
  const poses = frames.map(toLandmarks)
  const seen = poses.flat().filter((p) => p.visibility >= 0.5)
  if (!seen.length) return { poses, aspect }
  const xs = seen.map((p) => p.x * aspect) // same unit as y: the height of the picture
  const ys = seen.map((p) => p.y)
  const left = Math.min(...xs), top = Math.min(...ys)
  const margin = Math.max(Math.max(...xs) - left, Math.max(...ys) - top) * 0.1 + 0.01
  const width = Math.max(...xs) - left + 2 * margin
  const height = Math.max(...ys) - top + 2 * margin
  return {
    aspect: width / height,
    poses: poses.map((pose) => pose.map((p) => ({ ...p, x: (p.x * aspect - left + margin) / width, y: (p.y - top + margin) / height }))),
  }
}

export function meanVisibility(frames) {
  const values = frames.flatMap(([, ...points]) => points.map((p) => p[3]))
  return round(values.reduce((a, b) => a + b, 0) / values.length, 3)
}
