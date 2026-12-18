import { all, mean, shoulderTilt } from '../engine/bodyMeasures.js'
import { ARMS, SHOULDERS, range, tempo } from './parts.js'

/** Shoulder press, front view. Range from how high the wrists rise above the shoulders, in torso lengths. */
export default {
  kind: 'reps',
  direction: 'up',
  regions: ['shoulders', 'arms', 'hips'],
  stillWithin: 0.08,
  thresholds: { goodDepth: 0.85, fullReach: 1.05, maxUneven: 0.22, maxTilt: 10, minDownMs: 350 },
  levels: { beginner: { goodDepth: 0.75 } },
  faults: {
    uneven: { penalty: 25, over: 'maxUneven', bound: 0.32, text: 'Press both arms evenly.', summary: 'One arm higher than the other', joints: ARMS },
    tilt: { penalty: 20, over: 'maxTilt', bound: 16, text: 'Keep your shoulders level.', summary: 'Leaning to one side', joints: SHOULDERS },
    depth: range('Press all the way up.', ARMS),
    tempo,
  },
  texts: { start: 'Hold the weights at shoulder height and stay still.', ready: 'Ready for your next press', good: 'Full reach', partial: 'Press higher for the rep to count.' },
  measure({ left: l, right: r, aspect }) {
    if (!all(l.shoulder, l.elbow, l.wrist, l.hip, r.shoulder, r.elbow, r.wrist, r.hip)) return null
    const torso = mean(l.hip.y, r.hip.y) - mean(l.shoulder.y, r.shoulder.y)
    if (torso <= 0) return null
    const reach = (a) => (a.shoulder.y - a.wrist.y) / torso
    return {
      signal: mean(reach(l), reach(r)),
      uneven: Math.abs(reach(l) - reach(r)),
      tilt: shoulderTilt(l, r, aspect),
      forearmsUp: l.wrist.y < l.elbow.y && r.wrist.y < r.elbow.y,
    }
  },
  isStart: (m) => m.forearmsUp && m.signal > -0.2 && m.signal < 0.55,
  progress: (m, start, cfg) => (m.signal - start.signal) / (cfg.fullReach - start.signal),
  compare: (m, start) => ({ uneven: m.uneven, tilt: Math.abs(m.tilt - start.tilt) }),
}
