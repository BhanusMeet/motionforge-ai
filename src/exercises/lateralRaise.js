import { all, angle, mean, shoulderTilt } from '../engine/bodyMeasures.js'
import { ARMS, SHOULDERS, range, tempo } from './parts.js'

/** Lateral raise, front view. Range from the angle between upper arm and torso. */
export default {
  kind: 'reps',
  direction: 'up',
  regions: ['shoulders', 'arms', 'hips'],
  stillWithin: 8,
  thresholds: { goodDepth: 0.85, fullRaise: 85, maxRaise: 112, maxUneven: 20, minElbow: 125, maxTilt: 10, minDownMs: 350 },
  levels: { beginner: { goodDepth: 0.75 } },
  faults: {
    bent: { penalty: 25, under: 'minElbow', bound: 105, text: 'Keep your arms almost straight.', summary: 'Elbows bending too much', joints: ARMS },
    high: { penalty: 20, over: 'maxRaise', bound: 125, text: 'Stop at shoulder height.', summary: 'Raising too high', joints: ARMS },
    uneven: { penalty: 20, over: 'maxUneven', bound: 30, text: 'Raise both arms evenly.', summary: 'One arm higher than the other', joints: ARMS },
    tilt: { penalty: 20, over: 'maxTilt', bound: 16, text: 'Keep your shoulders level.', summary: 'Leaning to one side', joints: SHOULDERS },
    depth: range('Raise your arms to shoulder height.', ARMS),
    tempo,
  },
  texts: { start: 'Let your arms hang at your sides and stand still.', ready: 'Ready for your next raise', good: 'Good height', partial: 'Raise higher for the rep to count.' },
  measure({ left: l, right: r, aspect }) {
    if (!all(l.shoulder, l.elbow, l.wrist, l.hip, r.shoulder, r.elbow, r.wrist, r.hip)) return null
    const raise = [l, r].map((a) => angle(a.hip, a.shoulder, a.elbow, aspect))
    const elbow = [l, r].map((a) => angle(a.shoulder, a.elbow, a.wrist, aspect))
    return { signal: mean(...raise), high: Math.max(...raise), uneven: Math.abs(raise[0] - raise[1]), bent: Math.min(...elbow), tilt: shoulderTilt(l, r, aspect) }
  },
  isStart: (m) => m.signal < 40,
  progress: (m, start, cfg) => (m.signal - start.signal) / (cfg.fullRaise - start.signal),
  compare: (m, start, depth) => ({ high: m.high, uneven: m.uneven, bent: depth > 0.4 ? m.bent : null, tilt: Math.abs(m.tilt - start.tilt) }),
}
