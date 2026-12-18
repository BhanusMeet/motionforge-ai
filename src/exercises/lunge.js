import { all, gap, leanOf } from '../engine/bodyMeasures.js'
import { LEGS, TORSO, range, tempo } from './parts.js'

/** Lunge, side view. Range from how far the hips drop toward the floor, so either leg can lead. */
export default {
  kind: 'reps',
  regions: ['shoulders', 'hips', 'knees', 'feet'],
  stillWithin: 0.02,
  // fullDrop: how far the hips sink, as a fraction of their standing height. minStep uses the same unit.
  thresholds: { goodDepth: 0.8, fullDrop: 0.42, maxLean: 25, minStep: 0.45, minDownMs: 350 },
  levels: { beginner: { goodDepth: 0.65 } },
  faults: {
    lean: { penalty: 25, over: 'maxLean', bound: 36, text: 'Keep your chest up and your torso upright.', summary: 'Leaning forward', joints: TORSO },
    step: { penalty: 20, under: 'minStep', at: 'end', bound: 0.3, text: 'Take a longer step.', summary: 'Step too short', joints: LEGS },
    depth: range('Lower your back knee closer to the floor.', LEGS, 0.6),
    tempo,
  },
  texts: { start: 'Stand tall and still for a moment.', ready: 'Ready for your next lunge', good: 'Good depth', partial: 'Go lower for the rep to count.' },
  measure({ near: n, far: f, aspect }) {
    if (!all(n.shoulder, n.hip, n.knee) || !(n.ankle || f.ankle)) return null
    const floor = Math.max(n.ankle?.y ?? 0, f.ankle?.y ?? 0)
    return { signal: floor - n.hip.y, lean: leanOf(n.hip, n.shoulder, aspect), step: gap(n.ankle, f.ankle, aspect), thigh: n.knee.y - n.hip.y }
  },
  isStart: (m) => m.lean < 25 && m.signal > 0 && m.thigh > 0.36 * m.signal && !(m.step > 0.6 * m.signal),
  progress: (m, start, cfg) => (1 - m.signal / start.signal) / cfg.fullDrop,
  compare: (m, start, depth) => ({ lean: m.lean, step: depth > 0.5 && m.step !== null ? m.step / start.signal : null }),
}
