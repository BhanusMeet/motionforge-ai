import { all, angle, heelHeight, leanOf, since } from '../engine/bodyMeasures.js'
import { ARMS, LEGS, TORSO, heel, range, tempo } from './parts.js'

/** Romanian deadlift, side view. Range from how far the torso tips forward. A rounded back can't be seen. */
export default {
  kind: 'reps',
  regions: ['shoulders', 'hips', 'knees', 'feet'],
  stillWithin: 6,
  thresholds: { goodDepth: 0.8, fullHinge: 70, minKnee: 130, maxArm: 28, maxHeelRise: 0.2, minDownMs: 430 },
  levels: { beginner: { goodDepth: 0.65 } },
  faults: {
    squatting: { penalty: 30, under: 'minKnee', bound: 115, text: "Push your hips back. Don't squat.", summary: 'Bending the knees too much', joints: LEGS },
    away: { penalty: 25, over: 'maxArm', bound: 38, text: 'Keep the weight close to your legs.', summary: 'Weight too far from the legs', joints: ARMS },
    heels: heel('Keep your heels on the floor.'),
    depth: range('Push your hips back further.', TORSO, 0.6),
    tempo,
  },
  texts: { start: 'Stand tall and still for a moment.', ready: 'Ready for your next deadlift', good: 'Good range', partial: 'Hinge further for the rep to count.' },
  measure({ near: n, aspect }) {
    if (!all(n.shoulder, n.hip, n.knee, n.ankle)) return null
    return { signal: leanOf(n.hip, n.shoulder, aspect), knee: angle(n.hip, n.knee, n.ankle, aspect), arm: leanOf(n.wrist, n.shoulder, aspect), heel: heelHeight(n, aspect) }
  },
  isStart: (m) => m.signal < 22 && m.knee > 150,
  progress: (m, start, cfg) => (m.signal - start.signal) / (cfg.fullHinge - start.signal),
  compare: (m, start, depth) => ({ squatting: m.knee, away: depth > 0.4 ? m.arm : null, heels: since(m.heel, start.heel) }),
}
