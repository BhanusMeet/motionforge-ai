import { all, angle, gap, mean } from '../engine/bodyMeasures.js'
import { ARMS, FEET, range } from './parts.js'

/** Jumping jack, front view. Counted by the arms; the feet are checked for each rep. Fast by nature, so no tempo check. */
export default {
  kind: 'reps',
  direction: 'up',
  regions: ['shoulders', 'arms', 'hips', 'feet'],
  stillWithin: 10,
  timing: { minRepMs: 300 },
  thresholds: { goodDepth: 0.8, fullRaise: 150, minFeet: 1.4 },
  levels: { beginner: { goodDepth: 0.65 } },
  faults: {
    feet: { penalty: 25, under: 'minFeet', at: 'end', bound: 1.1, text: 'Jump your feet wider.', summary: 'Feet not wide enough', joints: FEET },
    depth: range('Bring your arms all the way up.', ARMS, 0.6),
  },
  texts: { start: 'Stand with your arms down and stay still.', ready: 'Keep going', good: 'Good height', partial: 'Arms higher for the rep to count.' },
  measure({ left: l, right: r, aspect }) {
    if (!all(l.shoulder, l.elbow, l.hip, l.ankle, r.shoulder, r.elbow, r.hip, r.ankle)) return null
    const raise = (a) => angle(a.hip, a.shoulder, a.elbow, aspect)
    return { signal: mean(raise(l), raise(r)), feet: gap(l.ankle, r.ankle, aspect), shoulders: gap(l.shoulder, r.shoulder, aspect) }
  },
  isStart: (m) => m.signal < 45,
  progress: (m, start, cfg) => (m.signal - start.signal) / (cfg.fullRaise - start.signal),
  compare: (m, start) => ({ feet: m.feet / start.shoulders }),
}
