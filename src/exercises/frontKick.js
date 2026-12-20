import { all, angle, heelHeight, leanOf, mean, since } from '../engine/bodyMeasures.js'
import { LEGS, TORSO, heel, range } from './parts.js'

/**
 * Front kick (experimental). Range from how high the kicking foot rises, where 1 is hip height.
 * Facing the camera, the leg points at the lens, so how straight it gets and the standing heel can't be judged.
 * What can: kick height, whether the knee leads, and leaning sideways. Side view judges the rest.
 * Describes the shape of the kick only, not whether it would be effective.
 */
export default {
  kind: 'reps',
  direction: 'up',
  regions: ['shoulders', 'hips', 'knees', 'feet'],
  stillWithin: 0.02,
  timing: { minRepMs: 250 },
  thresholds: { goodDepth: 0.75, countDepth: 0.45, maxChamber: 115, minExtend: 150, maxLean: 32, maxHeelRise: 0.25, maxSwing: 0.19, maxSideLean: 20 },
  levels: { beginner: { goodDepth: 0.55 }, advanced: { goodDepth: 0.95 } },
  faults: {
    chamber: { penalty: 25, over: 'maxChamber', at: 'end', bound: 130, text: 'Lift your knee first, then kick.', summary: 'Knee not lifted before the kick', joints: LEGS },
    extend: { penalty: 20, under: 'minExtend', at: 'end', bound: 135, text: 'Straighten your leg at the end of the kick.', summary: 'Leg not fully extended', joints: LEGS },
    swing: { penalty: 25, over: 'maxSwing', at: 'end', bound: 0.24, text: 'Lift your knee first, then kick.', summary: 'Knee not lifted before the kick', joints: LEGS },
    lean: { penalty: 20, over: 'maxLean', bound: 42, text: "Stay tall. Don't lean back.", summary: 'Leaning too far', joints: TORSO },
    sideways: { penalty: 20, over: 'maxSideLean', bound: 28, text: "Stay tall. Don't lean to the side.", summary: 'Leaning to the side', joints: TORSO },
    heels: heel('Keep your standing heel on the floor.', 'Standing heel lifting'),
    depth: range('Kick a little higher.', LEGS, 0.5),
  },
  texts: { start: 'Stand with both feet down and stay still.', ready: 'Ready for your next kick', good: 'Good height', partial: 'Kick higher for the rep to count.' },
  measure({ near: n, far: f, view, aspect }) {
    if (view === 'front') {
      if (!all(n.shoulder, n.hip, n.ankle, f.shoulder, f.hip, f.ankle)) return null
      const middle = (name) => ({ x: mean(n[name].x, f[name].x), y: mean(n[name].y, f[name].y) })
      const [hip, kicking] = [middle('hip'), n.ankle.y < f.ankle.y ? n : f]
      return {
        signal: hip.y - kicking.ankle.y,
        sideLean: leanOf(hip, middle('shoulder'), aspect),
        kneeDrop: kicking.knee ? kicking.knee.y - hip.y : null,
      }
    }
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
  isStart: (m) => m.signal < 0 && (m.sideLean !== undefined ? m.sideLean < 12 : m.knee > 150 && m.lean < 20),
  progress: (m, start) => 1 - m.signal / start.signal,
  compare: (m, start, depth) => (m.sideLean !== undefined ? {
    sideways: m.sideLean,
    // Halfway up, a lifted knee is already near hip height. In a straight swing it still hangs well below.
    swing: depth > 0.35 && depth < 0.55 && m.kneeDrop !== null ? m.kneeDrop / -start.signal : null,
  } : {
    chamber: depth > 0.2 ? m.knee : null, extend: depth > 0.45 ? m.knee : null, lean: m.lean,
    heels: depth < 0.4 ? null : m.kicksNear ? since(m.farHeel, start.farHeel) : since(m.nearHeel, start.nearHeel), // the standing foot
  }),
}
