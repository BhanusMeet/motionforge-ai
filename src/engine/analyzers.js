import { nearerSide, readSide } from './bodyMeasures.js'
import { createRepCounter } from './repCounter.js'

/**
 * Shared machinery for exercise analysis: finding the start position, smoothing, timing, and turning
 * measurements into faults. What to measure and what counts as wrong lives in each exercise's file.
 *
 * A fault in an exercise's `faults` table:
 *   text, summary, penalty (points off 100), joints (landmarks marked red)
 *   over / under   name of the threshold its measurement must not pass
 *   at: 'end'      judged once per rep on the best value reached, e.g. "never fully extended"
 *   bound          how far that threshold may adapt to a person (see personalize.js)
 * `depth` (range too small) and `tempo` (first half too fast) are judged here for every rep exercise.
 */
const COMMON = { minVisibility: 0.5, stillMs: 600, lostAfterMs: 400, stuckAfterMs: 10000, recalibrateAfterMs: 2000, faultHoldMs: 130 }

const breaks = (fault, value, cfg) => value != null && (fault.over ? value > cfg[fault.over] : value < cfg[fault.under])

function createReader(spec, view, cfg) {
  let side = null
  return {
    forget() {
      side = null
    },
    read(lm, aspect) {
      if (!lm) return null
      if (view === 'side') side ??= nearerSide(lm)
      const left = readSide(lm, 'left', cfg.minVisibility)
      const right = readSide(lm, 'right', cfg.minVisibility)
      const [near, far] = side === 'right' ? [right, left] : [left, right]
      return spec.measure({ near, far, left, right, view, aspect })
    },
  }
}

/** Tracks which faults are present and have lasted long enough to be real. */
function createFaultTimer(faults, cfg) {
  let since = {}
  const live = Object.keys(faults).filter((id) => (faults[id].over || faults[id].under) && faults[id].at !== 'end')
  return {
    clear() {
      since = {}
    },
    update(values, now) {
      for (const id of live) {
        if (breaks(faults[id], values[id], cfg)) since[id] ??= now
        else delete since[id]
      }
      return live.filter((id) => id in since && now - since[id] >= cfg.faultHoldMs)
    },
  }
}

/**
 * Analyzer for exercises done in reps. `spec`:
 *   measure(body)            numbers for one frame with a `signal`, or null if something is hidden
 *   isStart(m)               true in the start position
 *   inPosture(m)             optional; false = not doing this exercise at all, e.g. standing up
 *   progress(m, start, cfg)  0 at the start position, 1 at full range
 *   compare(m, start, depth) { faultId: measurement }
 */
export function createRepAnalyzer(spec, { view, thresholds } = {}) {
  const cfg = { ...COMMON, countDepth: 0.5, ...spec.thresholds, ...thresholds }
  const { faults } = spec
  const order = Object.keys(faults)
  const reader = createReader(spec, view, cfg)
  const timer = createFaultTimer(faults, cfg)
  const counter = createRepCounter({ countAt: cfg.countDepth, ...spec.timing })
  let start = null // averaged measurements in the start position
  let still = null
  let lastSeenAt = null
  let outSince = null
  let restAt = 0 // last time at the start position
  let depth = 0
  let depthAt = null
  let found = new Set()
  let metrics = {}
  let smooth = {}

  function resetRep() {
    timer.clear()
    found = new Set()
    metrics = {}
    smooth = {}
  }

  function calibrate(m, now) {
    if (!spec.isStart(m)) {
      if (still && now - still.lastAt > 150) still = null
      return
    }
    if (still) {
      still.smooth += (m.signal - still.smooth) * (1 - Math.exp(-(now - still.lastAt) / 200))
      still.lastAt = now
    }
    if (!still || Math.abs(still.smooth - still.sums.signal / still.counts.signal) > spec.stillWithin) {
      still = { since: now, lastAt: now, smooth: m.signal, sums: {}, counts: {} }
    }
    for (const [key, value] of Object.entries(m)) {
      if (!Number.isFinite(value)) continue
      still.sums[key] = (still.sums[key] ?? 0) + value
      still.counts[key] = (still.counts[key] ?? 0) + 1
    }
    if (now - still.since >= cfg.stillMs) {
      const average = Object.fromEntries(Object.keys(still.sums).map((k) => [k, still.sums[k] / still.counts[k]]))
      start = { ...start, ...average }
      still = null
    }
  }

  function record(values, blend) {
    for (const id of order) {
      const value = values[id]
      if (value == null) continue
      smooth[id] = id in smooth ? smooth[id] + (value - smooth[id]) * blend : value
      // The worst value for live faults; the best one reached for faults judged at the end.
      const pick = Boolean(faults[id].over) !== (faults[id].at === 'end') ? Math.max : Math.min
      metrics[id] = id in metrics ? pick(metrics[id], smooth[id]) : smooth[id]
    }
  }

  const idle = (status) => ({ status, phase: 'rest', depth: 0, faults: [], event: null })

  return {
    regions: spec.regions,
    goodDepth: cfg.goodDepth,
    interrupt() {
      counter.abort()
      resetRep()
      still = null
    },
    update(landmarks, now, aspect) {
      const m = reader.read(landmarks, aspect)
      if (!m) {
        const gone = lastSeenAt === null ? Infinity : now - lastSeenAt
        if (gone > cfg.lostAfterMs) this.interrupt()
        if (gone > cfg.recalibrateAfterMs) {
          start = null
          reader.forget()
        }
        return { ...idle('lost'), phase: counter.phase, depth }
      }
      lastSeenAt = now

      if (spec.inPosture && !spec.inPosture(m)) {
        outSince ??= now
        if (now - outSince > 300) {
          this.interrupt()
          return idle('calibrating')
        }
      } else outSince = null

      if (counter.phase === 'rest') calibrate(m, now)
      if (!start) return idle('calibrating')

      const raw = Math.max(0, spec.progress(m, start, cfg))
      const blend = depthAt === null ? 1 : 1 - Math.exp(-(now - depthAt) / 50)
      depth += (raw - depth) * blend
      depthAt = now

      const { phase, event } = counter.update(depth, now)
      if (phase === 'rest') restAt = now
      else if (now - restAt > cfg.stuckAfterMs) {
        // They moved, so the old start position no longer fits. Find it again.
        this.interrupt()
        start = null
        return idle('calibrating')
      }
      if (!event) {
        if (phase === 'rest') {
          resetRep()
          return { status: 'tracking', phase, depth, faults: [], event: null }
        }
        const values = spec.compare(m, start, depth)
        record(values, blend)
        const current = timer.update(values, now)
        current.forEach((id) => found.add(id))
        return { status: 'tracking', phase, depth, faults: current, event: null }
      }

      for (const id of order) {
        if (faults[id].at === 'end' && breaks(faults[id], metrics[id], cfg)) found.add(id)
      }
      if (event.peak < cfg.goodDepth) found.add('depth')
      if (faults.tempo && event.downMs < cfg.minDownMs) found.add('tempo')
      const wrong = order.filter((id) => found.has(id))
      const measured = { ...metrics, depth: event.peak, downMs: event.downMs }
      resetRep()
      if (event.type === 'partial') return { status: 'tracking', phase, depth, faults: [], event: { type: 'partial', faults: ['depth'] } }
      const score = Math.max(0, 100 - wrong.reduce((sum, id) => sum + faults[id].penalty, 0))
      return { status: 'tracking', phase, depth, faults: [], event: { type: 'rep', durationMs: event.durationMs, faults: wrong, score, metrics: measured } }
    },
  }
}

/**
 * Analyzer for positions that are held. `spec.inPosture` says when the hold is on.
 * Reports time in position (`heldMs`), the part without faults (`goodMs`), and time per fault.
 */
export function createHoldAnalyzer(spec, { view, thresholds } = {}) {
  const cfg = { ...COMMON, ...spec.thresholds, ...thresholds, faultHoldMs: 400 }
  const reader = createReader(spec, view, cfg)
  const timer = createFaultTimer(spec.faults, cfg)
  let heldMs = 0
  let goodMs = 0
  let faultMs = {}
  let lastAt = null
  let inSince = null
  let outSince = null

  const result = (status, faults = []) => ({ status, phase: 'hold', depth: 0, faults, event: null, hold: { heldMs, goodMs, faultMs } })

  return {
    regions: spec.regions,
    interrupt() {
      lastAt = null
      inSince = null
      timer.clear()
    },
    update(landmarks, now, aspect) {
      const m = reader.read(landmarks, aspect)
      if (!m || !spec.inPosture(m, cfg)) {
        outSince ??= now
        if (now - outSince > 400) this.interrupt()
        return result(m ? 'calibrating' : 'lost')
      }
      outSince = null
      inSince ??= now
      if (now - inSince < 500) return result('calibrating')

      const current = timer.update(spec.compare(m), now)
      // A long gap means frames were missed; don't credit time nobody saw.
      const step = lastAt === null ? 0 : Math.min(now - lastAt, 250)
      lastAt = now
      heldMs += step
      if (current.length) faultMs = { ...faultMs, ...Object.fromEntries(current.map((id) => [id, (faultMs[id] ?? 0) + step])) }
      else goodMs += step
      return result('tracking', current)
    },
  }
}
