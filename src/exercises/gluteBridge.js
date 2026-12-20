import { all, angle, heelHeight, leanOf, since } from '../engine/bodyMeasures.js'
import { CORE, FEET, heel, range, tempo } from './parts.js'

/** Glute bridge, side view, lying on the back. Range from how far the hips open. */
export default {
  kind: 'reps',
  direction: 'up',
  regions: ['shoulders', 'hips', 'knees', 'feet'],
  stillWithin: 6,
  thresholds: { goodDepth: 0.85, fullOpen: 172, maxKnee: 115, maxHeelRise: 0.2, minDownMs: 350 },
  levels: { beginner: { goodDepth: 0.7 } },
  faults: {
    feet: { penalty: 20, over: 'maxKnee', bound: 130, text: 'Bring your feet closer to your hips.', summary: 'Feet too far away', joints: FEET },
    heels: heel('Keep your heels on the floor and push through them.'),
    depth: range('Lift your hips higher.', CORE),
    tempo,
  },
  texts: { start: 'Lie on your back with your feet close to your hips and stay still.', ready: 'Ready for your next bridge', good: 'Good height', partial: 'Lift higher for the rep to count.' },
  measure({ near: n, aspect }) {
    if (!all(n.shoulder, n.hip, n.knee, n.ankle)) return null
    return { signal: angle(n.shoulder, n.hip, n.knee, aspect), knee: angle(n.hip, n.knee, n.ankle, aspect), lean: leanOf(n.hip, n.shoulder, aspect), kneeUp: n.hip.y - n.knee.y, heel: heelHeight(n, aspect) }
  },
  inPosture: (m) => m.lean > 55,
  isStart: (m) => m.kneeUp > 0 && m.signal > 80 && m.signal < 150,
  // With the feet far away the hips barely open. The minimum keeps jitter from looking like a rep.
  progress: (m, start, cfg) => (m.signal - start.signal) / Math.max(35, cfg.fullOpen - start.signal),
  compare: (m, start, depth) => ({ feet: depth > 0.6 ? m.knee : null, heels: since(m.heel, start.heel) }),
}
