import { all, leanOf, sagOf } from '../engine/bodyMeasures.js'
import { CORE } from './parts.js'

/** Plank, side view, on forearms or hands. */
export default {
  kind: 'hold',
  regions: ['shoulders', 'hips', 'knees', 'feet'],
  thresholds: { maxSag: 0.07, maxPike: -0.1 },
  levels: {},
  faults: {
    sag: { over: 'maxSag', text: 'Lift your hips. Keep your body straight.', summary: 'Hips sagging', joints: CORE },
    pike: { under: 'maxPike', text: 'Lower your hips. Keep your body straight.', summary: 'Hips too high', joints: CORE },
  },
  texts: { start: 'Get into the plank position.', ready: 'Good. Hold it.' },
  measure({ near: n, aspect }) {
    if (!all(n.shoulder, n.elbow, n.hip, n.knee, n.ankle)) return null
    return {
      lean: leanOf(n.hip, n.shoulder, aspect),
      armBelow: n.elbow.y - n.shoulder.y,
      sag: sagOf(n.shoulder, n.hip, n.ankle, aspect),
      kneeDrop: sagOf(n.hip, n.knee, n.ankle, aspect),
    }
  },
  // Arms under the shoulders and knees off the floor: lying flat doesn't count as a plank.
  inPosture: (m) => m.lean > 50 && m.lean < 125 && m.armBelow > 0.04 && m.kneeDrop !== null && m.kneeDrop < 0.25,
  compare: (m) => ({ sag: m.sag, pike: m.sag }),
}
