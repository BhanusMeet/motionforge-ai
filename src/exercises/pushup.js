import { all, angle, leanOf, sagOf } from '../engine/bodyMeasures.js'
import { ARMS, CORE, range, tempo } from './parts.js'

/** Push-up, side view. Range from the elbow angle; body line from shoulder, hip and knee, so knee push-ups work too. */
export default {
  kind: 'reps',
  regions: ['shoulders', 'arms', 'hips', 'knees'],
  stillWithin: 10,
  thresholds: { goodDepth: 0.85, fullBend: 90, maxSag: 0.09, maxPike: -0.12, minDownMs: 400 },
  levels: { beginner: { goodDepth: 0.7 } },
  faults: {
    sag: { penalty: 30, over: 'maxSag', bound: 0.14, text: 'Lift your hips. Keep your body straight.', summary: 'Hips sagging', joints: CORE },
    pike: { penalty: 25, under: 'maxPike', bound: -0.18, text: 'Lower your hips. Keep your body straight.', summary: 'Hips too high', joints: CORE },
    depth: range('Bend your elbows more and go lower.', ARMS),
    tempo,
  },
  texts: { start: 'Get into the push-up position with straight arms.', ready: 'Ready for your next push-up', good: 'Good depth', partial: 'Go lower for the rep to count.' },
  measure({ near: n, aspect }) {
    if (!all(n.shoulder, n.elbow, n.wrist, n.hip, n.knee)) return null
    return {
      signal: angle(n.shoulder, n.elbow, n.wrist, aspect),
      lean: leanOf(n.hip, n.shoulder, aspect),
      handsBelow: n.wrist.y - n.shoulder.y,
      sag: sagOf(n.shoulder, n.hip, n.knee, aspect),
    }
  },
  inPosture: (m) => m.lean > 45 && m.handsBelow > 0,
  isStart: (m) => m.signal > 145 && m.lean > 45 && m.handsBelow > 0,
  progress: (m, start, cfg) => (start.signal - m.signal) / (start.signal - cfg.fullBend),
  compare: (m) => ({ sag: m.sag, pike: m.sag }),
}
