/**
 * Counts repetitions from one number: how far into the movement the body is.
 * 0 = starting position, 1 = full range. Works for any exercise that can produce that number.
 *
 * A rep is one trip from rest, past `countAt`, and back to rest. Because it has to return to rest,
 * bouncing at the bottom can't count twice. `startAt` is above `restAt` so jitter near rest is ignored.
 */
export const REP_DEFAULTS = {
  restAt: 0.18,
  startAt: 0.25,
  countAt: 0.5,
  partialAt: 0.32, // attempts that get this far but not to countAt are reported as partial
  reverseBy: 0.08, // change of direction that counts as real
  holdMs: 150, // no new depth for this long = bottom
  minRepMs: 500, // faster than this is a tracking glitch
  maxRepMs: 12000, // slower than this is sitting down, not a rep
}

export function createRepCounter(options) {
  const cfg = { ...REP_DEFAULTS, ...options }
  let phase = 'rest'
  let startedAt = 0
  let peak = 0
  let peakAt = 0
  let reached = [] // [progress, time] at each new depth
  let low = 0
  let needsRest = false // after an abort, the next rep must start from rest

  return {
    get phase() {
      return phase
    },
    /** Forgets the rep in progress, for example when the body is lost from view. */
    abort() {
      phase = 'rest'
      peak = 0
      needsRest = true
    },
    /**
     * Returns { phase, event }. `event` is null, or on the update that ends an attempt
     * { type: 'rep' | 'partial', peak, downMs, durationMs }.
     */
    update(progress, now) {
      if (phase === 'rest') {
        if (progress < cfg.restAt) needsRest = false
        if (progress > cfg.startAt && !needsRest) {
          phase = 'down'
          startedAt = now
          peak = progress
          peakAt = now
          reached = [[progress, now]]
        }
        return { phase, event: null }
      }

      if (progress < cfg.restAt) {
        const durationMs = now - startedAt
        // Time to nearly full depth. Timing the exact peak would let jitter at the bottom make a fast rep look slow.
        const [, deepAt] = reached.find(([depth]) => depth >= 0.95 * peak)
        const attempt = { peak, downMs: deepAt - startedAt, durationMs }
        phase = 'rest'
        if (durationMs < cfg.minRepMs || durationMs > cfg.maxRepMs) return { phase, event: null }
        if (peak >= cfg.countAt) return { phase, event: { type: 'rep', ...attempt } }
        if (peak >= cfg.partialAt) return { phase, event: { type: 'partial', ...attempt } }
        return { phase, event: null }
      }

      if (progress > peak + 0.01) {
        peak = progress
        peakAt = now
        reached.push([progress, now])
      }
      if (phase === 'up') {
        low = Math.min(low, progress)
        if (progress > low + cfg.reverseBy) phase = 'down'
      } else if (progress < peak - cfg.reverseBy) {
        phase = 'up'
        low = progress
      } else {
        phase = progress >= cfg.countAt && now - peakAt >= cfg.holdMs ? 'bottom' : 'down'
      }
      return { phase, event: null }
    },
  }
}
