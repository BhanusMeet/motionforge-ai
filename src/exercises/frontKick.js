import { all, angle, heelHeight, leanOf, since } from '../engine/bodyMeasures.js'
import { LEGS, TORSO, heel, range } from './parts.js'

/**
 * Front kick, side view (experimental). Range from how high the kicking foot rises, where 1 is hip height.
 * Describes the shape of the kick only, not whether it would be effective.
 */
export default {
  kind: 'reps',
  direction: 'up',
  regions: ['shoulders', 'hips', 'knees', 'feet'],
  stillWithin: 0.02,
  timing: { minRepMs: 250 },
  thresholds: { goodDepth: 0.75, countDepth: 0.45, maxChamber: 115, minExtend: 150, maxLean: 32, maxHeelRise: 0.25 },
  levels: { beginner: { goodDepth: 0.55 }, advanced: { goodDepth: 0.95 } },
  faults: {
    chamber: { penalty: 25, over: 'maxChamber', at: 'end', bound: 130, text: 'Lift your knee first, then kick.', summary: 'Knee not lifted before the kick', joints: LEGS },
    extend: { penalty: 20, under: 'minExtend', at: 'end', bound: 135, text: 'Straighten your leg at the end of the kick.', summary: 'Leg not fully extended', joints: LEGS },
    lean: { penalty: 20, over: 'maxLean', bound: 42, text: "Stay tall. Don't lean back.", summary: 'Leaning too far', joints: TORSO },
    heels: heel('Keep your standing heel on the floor.', 'Standing heel lifting'),
    depth: range('Kick a little higher.', LEGS, 0.5),
  },
  texts: { start: 'Stand side-on with both feet down and stay still.', ready: 'Ready for your next kick', good: 'Good height', partial: 'Kick higher for the rep to count.' },
  measure({ near: n, far: f, aspect }) {
    if (!all(n.shoulder, n.hip)) return null
    const legs = [n, f].filter((s) => all(s.knee, s.ankle))
    if (!legs.length) return null
    const kicking = legs.reduce((a, b) => (b.ankle.y < a.ankle.y ? b : a))
    return {
      signal: n.hip.y - kicking.ankle.y, // negative = foot below the hip
      knee: angle(n.hip, kicking.knee, kicking.ankle, aspect),
      lean: leanOf(n.hip, n.shoulder, aspect),
      nearHeel: heelHeight(n, aspect),
      farHeel: heelHeight(f, aspect),
      kicksNear: kicking === n ? 1 : 0,
    }
  },
  isStart: (m) => m.signal < 0 && m.knee > 150 && m.lean < 20,
  progress: (m, start) => 1 - m.signal / start.signal,
  compare: (m, start, depth) => ({
    chamber: depth > 0.2 ? m.knee : null, extend: depth > 0.45 ? m.knee : null, lean: m.lean,
    heels: depth < 0.4 ? null : m.kicksNear ? since(m.farHeel, start.farHeel) : since(m.nearHeel, start.nearHeel), // the standing foot
  }),
}
