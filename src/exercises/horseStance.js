import { all, gap, leanOf, mean, shoulderTilt } from '../engine/bodyMeasures.js'
import { LEGS, SHOULDERS, TORSO } from './parts.js'

/** Horse stance, front view (experimental). Approximate alignment only, not expert martial arts coaching. */
export default {
  kind: 'hold',
  regions: ['shoulders', 'hips', 'knees', 'feet'],
  // maxHeight: hip height above the knees / knee height above the ankles. 0 = thighs level.
  thresholds: { minWidth: 1.3, maxHeight: 0.7, minKneeGap: 0.75, maxTilt: 8, maxLean: 10 },
  levels: { beginner: { maxHeight: 0.8 }, advanced: { maxHeight: 0.5 } },
  faults: {
    knees: { under: 'minKneeGap', text: 'Push your knees out over your feet.', summary: 'Knees caving in', joints: LEGS },
    lean: { over: 'maxLean', text: 'Keep your torso upright.', summary: 'Torso leaning to one side', joints: TORSO },
    tilt: { over: 'maxTilt', text: 'Keep your shoulders level.', summary: 'Shoulders tilting', joints: SHOULDERS },
    high: { over: 'maxHeight', text: 'Sink a little lower.', summary: 'Standing too high', joints: LEGS },
  },
  texts: { start: 'Step your feet wide and sink your hips.', ready: 'Good stance. Hold it.' },
  measure({ left: l, right: r, aspect }) {
    if (!all(l.shoulder, l.hip, l.knee, l.ankle, r.shoulder, r.hip, r.knee, r.ankle)) return null
    const mid = (name) => ({ x: mean(l[name].x, r[name].x), y: mean(l[name].y, r[name].y) })
    const shank = mid('ankle').y - mid('knee').y
    if (shank <= 0) return null
    const feet = gap(l.ankle, r.ankle, aspect)
    return {
      width: feet / gap(l.shoulder, r.shoulder, aspect),
      height: (mid('knee').y - mid('hip').y) / shank,
      knees: gap(l.knee, r.knee, aspect) / feet,
      tilt: Math.abs(shoulderTilt(l, r, aspect)),
      lean: leanOf(mid('hip'), mid('shoulder'), aspect),
    }
  },
  inPosture: (m, cfg) => m.width > cfg.minWidth && m.height < 0.95,
  compare: (m) => ({ knees: m.knees, lean: m.lean, tilt: m.tilt, high: m.height }),
}
