import { createRepCounter } from '../engine/repCounter.js'
import { JOINTS, LM } from '../engine/landmarks.js'
import { calculateAngle, calculateBodyAlignment, calculateDistance, calculateMidpoint, validateLandmarkVisibility } from '../utils/calculations.js'

/**
 * Bodyweight squat analysis.
 *
 * Depth is how far the hips have dropped toward knee height: 0 = standing, 1 = thighs level with the
 * floor. It is measured against this person's own standing thigh length, so it needs no fixed body
 * proportions and works from the side and from the front, where a knee angle can't be read.
 *
 * Side view judges depth, forward lean, heels, hips rising first, bending instead of squatting, tempo.
 * Front view judges depth, knees caving in, shoulder tilt, sideways shift, foot spacing, tempo.
 *
 * Not judged: whether the spine is rounded. MediaPipe has no landmarks between shoulders and hips.
 */
export const SQUAT_THRESHOLDS = {
  minVisibility: 0.5,
  goodDepth: 0.8,
  countDepth: 0.5,
  maxLean: 55, // degrees between torso and vertical
  maxHeelRise: 0.12, // as a fraction of thigh length
  minKneeGap: 0.75, // gap between knees / gap between ankles
  maxHipShift: 0.25, // sideways, as a fraction of thigh length
  maxTilt: 10, // degrees the shoulder line may tip compared with standing
  minStance: 0.5, // gap between ankles / shoulder width
  maxLeanGain: 15, // degrees the torso may tip further forward on the way up
  bendLean: 45, // leaning this far with hardly any knee bend is not a squat
  bendDepth: 0.3,
  minDownMs: 430,
  faultHoldMs: 150, // a fault must last this long, so one bad frame never counts
  standStillMs: 600,
  lostAfterMs: 400,
  recalibrateAfterMs: 2000,
  stuckAfterMs: 10000,
}

const { LEFT_SHOULDER, RIGHT_SHOULDER, LEFT_HIP, RIGHT_HIP, LEFT_KNEE, RIGHT_KNEE, LEFT_ANKLE, RIGHT_ANKLE, LEFT_HEEL, RIGHT_HEEL, LEFT_FOOT_INDEX, RIGHT_FOOT_INDEX } = LM
const TORSO = [LEFT_SHOULDER, RIGHT_SHOULDER, LEFT_HIP, RIGHT_HIP]
const LEGS = [LEFT_HIP, RIGHT_HIP, LEFT_KNEE, RIGHT_KNEE, LEFT_ANKLE, RIGHT_ANKLE]
const FEET = [LEFT_ANKLE, RIGHT_ANKLE, LEFT_HEEL, RIGHT_HEEL, LEFT_FOOT_INDEX, RIGHT_FOOT_INDEX]

/** penalty: points off a 100-point rep. joints: what to mark red. Order is priority when several apply. */
export const SQUAT_FAULTS = {
  bend: { penalty: 30, text: 'Bend your knees, not just your back.', summary: 'Bending over instead of squatting', joints: TORSO },
  knees: { penalty: 30, text: 'Push your knees out over your toes.', summary: 'Knees caving in', joints: LEGS },
  heels: { penalty: 25, text: 'Keep your heels on the floor.', summary: 'Heels lifting', joints: FEET },
  lean: { penalty: 25, text: 'Keep your chest up.', summary: 'Leaning too far forward', joints: TORSO },
  hipsFirst: { penalty: 20, text: 'Raise your chest and hips together.', summary: 'Hips rising before the chest', joints: TORSO },
  tilt: { penalty: 20, text: 'Keep your shoulders level.', summary: 'Shoulders tilting', joints: [LEFT_SHOULDER, RIGHT_SHOULDER] },
  shift: { penalty: 15, text: 'Keep your weight even on both feet.', summary: 'Shifting to one side', joints: LEGS },
  stance: { penalty: 15, text: 'Place your feet wider apart.', summary: 'Feet too close together', joints: FEET },
  depth: { penalty: 25, text: 'Go slightly lower.', summary: 'Not deep enough', joints: LEGS },
  tempo: { penalty: 15, text: 'Move slowly and control the movement.', summary: 'Lowering too fast', joints: [] },
}

/** Limits that may adapt to a person through their corrections, and how far. See personalize.js. */
export const SQUAT_LEARNABLE = {
  lean: { threshold: 'maxLean', metric: 'lean', bound: 68 },
  heels: { threshold: 'maxHeelRise', metric: 'heels', bound: 0.2 },
  knees: { threshold: 'minKneeGap', metric: 'knees', bound: 0.6 },
  tilt: { threshold: 'maxTilt', metric: 'tilt', bound: 16 },
  shift: { threshold: 'maxHipShift', metric: 'shift', bound: 0.4 },
  stance: { threshold: 'minStance', metric: 'stance', bound: 0.35 },
  depth: { threshold: 'goodDepth', metric: 'depth', bound: 0.6 },
  tempo: { threshold: 'minDownMs', metric: 'downMs', bound: 300 },
}

/** Depth to aim for, by training experience. */
export const SQUAT_LEVELS = { beginner: { goodDepth: 0.7 }, intermediate: {}, advanced: { goodDepth: 0.9 } }

const PRIORITY = Object.keys(SQUAT_FAULTS)

const SIDES = {
  left: [LM.LEFT_SHOULDER, LM.LEFT_HIP, LM.LEFT_KNEE, LM.LEFT_ANKLE, LM.LEFT_HEEL, LM.LEFT_FOOT_INDEX],
  right: [LM.RIGHT_SHOULDER, LM.RIGHT_HIP, LM.RIGHT_KNEE, LM.RIGHT_ANKLE, LM.RIGHT_HEEL, LM.RIGHT_FOOT_INDEX],
}
const FRONT_POINTS = [LM.LEFT_HIP, LM.RIGHT_HIP, LM.LEFT_KNEE, LM.RIGHT_KNEE, LM.LEFT_ANKLE, LM.RIGHT_ANKLE]

/** Body regions the analysis relies on once the workout is running. */
export const regions = ['hips', 'knees', 'feet']

/** Raw measurements from one frame, or null when a needed landmark isn't really visible. */
function measure(lm, { view, side, aspect, minVisibility }) {
  const visible = (points) => validateLandmarkVisibility(lm, points, { minVisibility }).ok

  if (view === 'side') {
    const [shoulder, hip, knee, ankle, heel, toe] = SIDES[side]
    if (!visible([shoulder, hip, knee, ankle])) return null
    return {
      thigh: lm[knee].y - lm[hip].y,
      shank: lm[ankle].y - lm[knee].y,
      straight: calculateAngle(...JOINTS.knee[side].map((i) => lm[i]), aspect) > 150,
      lean: calculateBodyAlignment(lm[shoulder], calculateMidpoint(lm[shoulder], lm[hip]), lm[hip], aspect)?.lean ?? null,
      heel: visible([heel, toe]) ? lm[toe].y - lm[heel].y : null,
    }
  }

  if (!visible(FRONT_POINTS)) return null
  const hip = calculateMidpoint(lm[LM.LEFT_HIP], lm[LM.RIGHT_HIP])
  const knee = calculateMidpoint(lm[LM.LEFT_KNEE], lm[LM.RIGHT_KNEE])
  const ankle = calculateMidpoint(lm[LM.LEFT_ANKLE], lm[LM.RIGHT_ANKLE])
  const thigh = knee.y - hip.y
  const shank = ankle.y - knee.y
  return {
    thigh,
    shank,
    straight: thigh > 0.75 * shank,
    ankleGap: calculateDistance(lm[LM.LEFT_ANKLE], lm[LM.RIGHT_ANKLE], aspect),
    kneeGap: Math.abs(lm[LM.LEFT_KNEE].x - lm[LM.RIGHT_KNEE].x) * aspect,
    hipOffset: (hip.x - ankle.x) * aspect,
    ...shoulderLine(lm, aspect, visible),
  }
}

function shoulderLine(lm, aspect, visible) {
  if (!visible([LEFT_SHOULDER, RIGHT_SHOULDER])) return { tilt: null, shoulderWidth: null }
  const dx = Math.abs(lm[LEFT_SHOULDER].x - lm[RIGHT_SHOULDER].x) * aspect
  const dy = lm[LEFT_SHOULDER].y - lm[RIGHT_SHOULDER].y
  return { tilt: Math.atan2(dy, dx) * (180 / Math.PI), shoulderWidth: dx }
}

const nearerSide = (lm) => {
  const total = (side) => SIDES[side].reduce((sum, i) => sum + (lm[i].visibility ?? 0), 0)
  return total('left') >= total('right') ? 'left' : 'right'
}

export function createAnalyzer({ view, thresholds } = {}) {
  const cfg = { ...SQUAT_THRESHOLDS, ...thresholds }
  const counter = createRepCounter({ countAt: cfg.countDepth })
  let side = null
  let standing = null // measurements while upright: { thigh, ratio, heel, hipOffset }
  let still = null // running totals while waiting for a steady stance
  let lastSeenAt = null
  let restAt = 0 // last time upright
  let depth = 0
  let depthAt = null
  let since = {} // fault -> time it appeared, for faults present right now
  let repFaults = new Set()
  let metrics = {} // most extreme value of each measurement during this rep
  let smooth = {}
  let bottomLean = null

  function resetRep() {
    since = {}
    repFaults = new Set()
    metrics = {}
    smooth = {}
    bottomLean = null
  }

  /** Learns, and keeps refreshing, the standing measurements whenever the person stands still. */
  function calibrate(m, now) {
    const ratio = m.thigh / m.shank
    const upright = m.thigh > 0 && m.shank > 0 && m.straight && (!standing || ratio > 0.9 * standing.ratio)
    if (!upright) {
      // One odd frame is jitter. A real move away from standing lasts longer.
      if (still && now - still.lastAt > 150) still = null
      return
    }
    if (still) {
      // Compare a smoothed value, not single frames, or jitter would keep restarting the wait.
      still.smooth += (m.thigh - still.smooth) * (1 - Math.exp(-(now - still.lastAt) / 200))
      still.lastAt = now
    }
    if (!still || Math.abs(still.smooth - still.thigh / still.n) > 0.06 * still.smooth) {
      still = { since: now, lastAt: now, smooth: m.thigh, n: 0, thigh: 0, ratio: 0, hipOffset: 0, tilt: 0, tiltN: 0, heel: 0, heelN: 0 }
    }
    still.n += 1
    still.thigh += m.thigh
    still.ratio += ratio
    still.hipOffset += m.hipOffset ?? 0
    if (m.tilt != null) {
      still.tilt += m.tilt
      still.tiltN += 1
    }
    if (m.heel != null) {
      still.heel += m.heel
      still.heelN += 1
    }
    if (now - still.since >= cfg.standStillMs) {
      const { n } = still
      standing = {
        thigh: still.thigh / n,
        ratio: still.ratio / n,
        hipOffset: still.hipOffset / n,
        tilt: still.tiltN ? still.tilt / still.tiltN : standing?.tilt ?? null,
        heel: still.heelN ? still.heel / still.heelN : standing?.heel ?? null,
      }
      still = null // start a fresh average, so it follows a change of distance
    }
  }

  /** Measurements compared with this person's own standing position. Null = not visible. */
  function compare(m, phase) {
    if (view === 'side') {
      if (phase === 'down' || phase === 'bottom') bottomLean = m.lean
      return {
        lean: m.lean,
        heels: m.heel !== null && standing.heel !== null ? (m.heel - standing.heel) / standing.thigh : null,
        hipsFirst: phase === 'up' && depth > 0.35 && m.lean !== null && bottomLean !== null ? m.lean - bottomLean : null,
      }
    }
    const spaced = m.ankleGap > 0.25 * standing.thigh // feet together leave no gap to compare
    return {
      knees: depth > 0.35 && spaced ? m.kneeGap / m.ankleGap : null,
      shift: Math.abs(m.hipOffset - standing.hipOffset) / standing.thigh,
      tilt: m.tilt !== null && standing.tilt !== null ? Math.abs(m.tilt - standing.tilt) : null,
      stance: m.shoulderWidth ? m.ankleGap / m.shoulderWidth : null,
    }
  }

  const over = (value, limit) => value != null && value > limit
  const under = (value, limit) => value != null && value < limit

  function findFaults(c) {
    if (view === 'side') {
      return {
        bend: over(c.lean, cfg.bendLean) && depth < cfg.bendDepth,
        lean: over(c.lean, cfg.maxLean),
        heels: over(c.heels, cfg.maxHeelRise),
        hipsFirst: over(c.hipsFirst, cfg.maxLeanGain),
      }
    }
    return {
      knees: under(c.knees, cfg.minKneeGap),
      shift: over(c.shift, cfg.maxHipShift),
      tilt: over(c.tilt, cfg.maxTilt),
      stance: under(c.stance, cfg.minStance),
    }
  }

  /** Remembers the worst value of each measurement, smoothed so one odd frame can't set it. */
  function record(c, blend) {
    for (const [name, value] of Object.entries(c)) {
      if (value == null) continue
      smooth[name] = name in smooth ? smooth[name] + (value - smooth[name]) * blend : value
      const worst = name === 'knees' || name === 'stance' ? Math.min : Math.max
      metrics[name] = name in metrics ? worst(metrics[name], smooth[name]) : smooth[name]
    }
  }

  /** Faults that have lasted long enough to mention, most important first. */
  function currentFaults(c, now, only = PRIORITY) {
    const found = findFaults(c)
    for (const id of Object.keys(found)) {
      if (!found[id]) delete since[id]
      else since[id] ??= now
    }
    const current = only.filter((id) => id in since && now - since[id] >= cfg.faultHoldMs)
    current.forEach((id) => repFaults.add(id))
    return current
  }

  return {
    regions,
    goodDepth: cfg.goodDepth,
    /** Drops the rep in progress, for example on pause. */
    interrupt() {
      counter.abort()
      resetRep()
      still = null
    },
    /**
     * @returns {{ status: 'lost'|'calibrating'|'tracking', phase: string, depth: number,
     *   faults: string[], event: null | { type: 'rep'|'partial', faults: string[], score?: number, metrics?: object } }}
     */
    update(landmarks, now, aspect) {
      if (landmarks && view === 'side' && !side) side = nearerSide(landmarks)
      const m = landmarks && measure(landmarks, { view, side, aspect, minVisibility: cfg.minVisibility })

      if (!m) {
        const gone = lastSeenAt === null ? Infinity : now - lastSeenAt
        if (gone > cfg.lostAfterMs) this.interrupt()
        if (gone > cfg.recalibrateAfterMs) {
          // They may come back at another distance or facing the other way.
          standing = null
          side = null
        }
        return { status: 'lost', phase: counter.phase, depth, faults: [], event: null }
      }
      lastSeenAt = now

      if (counter.phase === 'rest') calibrate(m, now)
      if (!standing) return { status: 'calibrating', phase: 'rest', depth: 0, faults: [], event: null }

      // Light smoothing over time, so it behaves the same at any frame rate.
      const raw = Math.max(0, 1 - m.thigh / standing.thigh)
      const blend = depthAt === null ? 1 : 1 - Math.exp(-(now - depthAt) / 50)
      depth += (raw - depth) * blend
      depthAt = now

      const { phase, event } = counter.update(depth, now)
      if (phase === 'rest') restAt = now
      else if (now - restAt > cfg.stuckAfterMs) {
        // They moved closer or further away, so the old standing position no longer fits.
        this.interrupt()
        standing = null
        return { status: 'calibrating', phase: 'rest', depth: 0, faults: [], event: null }
      }
      if (!event) {
        if (phase === 'rest') {
          // Between reps only one thing is worth saying: that this bend is not a squat.
          const bending = currentFaults(compare(m, phase), now, ['bend'])
          repFaults = new Set()
          return { status: 'tracking', phase, depth, faults: bending, event: null }
        }
        const c = compare(m, phase)
        record(c, blend)
        return { status: 'tracking', phase, depth, faults: currentFaults(c, now), event: null }
      }

      const all = new Set(repFaults)
      if (event.peak < cfg.goodDepth) all.add('depth')
      if (event.downMs < cfg.minDownMs) all.add('tempo')
      const faults = PRIORITY.filter((id) => all.has(id))
      const measured = { ...metrics, depth: event.peak, downMs: event.downMs }
      resetRep()
      if (event.type === 'partial') return { status: 'tracking', phase, depth, faults: [], event: { type: 'partial', faults: ['depth'] } }
      const score = Math.max(0, 100 - faults.reduce((sum, id) => sum + SQUAT_FAULTS[id].penalty, 0))
      return { status: 'tracking', phase, depth, faults: [], event: { type: 'rep', durationMs: event.durationMs, faults, score, metrics: measured } }
    },
  }
}
