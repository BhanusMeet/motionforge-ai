import { all, leanOf } from '../engine/bodyMeasures.js'
import { ARMS, TORSO, range, tempo } from './parts.js'

/**
 * Bicep curl, front or side. From the front the forearm points at the camera, so the elbow angle can't
 * be read; how high the wrist rises past the elbow can. Arms may work together or take turns.
 * Body swing can only be seen from the side.
 */
export default {
  kind: 'reps',
  direction: 'up',
  regions: ['shoulders', 'arms', 'hips'],
  stillWithin: 0.02,
  thresholds: { goodDepth: 0.8, fullLift: 1.6, maxElbowDrift: 28, maxSwing: 12, minDownMs: 350 },
  levels: { beginner: { goodDepth: 0.7 } },
  faults: {
    swing: { penalty: 30, over: 'maxSwing', bound: 18, text: "Don't swing your body. Keep your torso still.", summary: 'Swinging the body', joints: TORSO },
    elbow: { penalty: 25, over: 'maxElbowDrift', bound: 40, text: 'Keep your elbows beside your ribs.', summary: 'Elbows drifting', joints: ARMS },
    depth: range('Curl all the way up.', ARMS),
    tempo,
  },
  texts: { start: 'Let your arms hang straight and stand still.', ready: 'Ready for your next curl', good: 'Good height', partial: 'Curl higher for the rep to count.' },
  measure({ near, left, right, view, aspect }) {
    const arms = view === 'side' ? [near] : [left, right]
    if (!arms.every((a) => all(a.shoulder, a.elbow, a.wrist, a.hip))) return null
    const drops = arms.map((a) => a.wrist.y - a.elbow.y)
    const upper = arms.map((a) => leanOf(a.elbow, a.shoulder, aspect))
    return {
      signal: Math.min(...drops), // the arm that is further up
      first: drops[0],
      second: drops.at(-1),
      upperFirst: upper[0],
      upperSecond: upper.at(-1),
      length: arms[0].elbow.y - arms[0].shoulder.y,
      lean: view === 'side' ? leanOf(near.hip, near.shoulder, aspect) : null,
    }
  },
  isStart: (m) => m.length > 0 && m.signal > 0.6 * m.length,
  progress: (m, start, cfg) => Math.max(1 - m.first / start.first, 1 - m.second / start.second) / cfg.fullLift,
  compare: (m, start) => ({
    elbow: Math.max(Math.abs(m.upperFirst - start.upperFirst), Math.abs(m.upperSecond - start.upperSecond)),
    swing: m.lean !== null ? Math.abs(m.lean - start.lean) : null,
  }),
}
