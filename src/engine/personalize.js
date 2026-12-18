/**
 * Learning from one person's own reps. When someone says a rep the app marked wrong was actually
 * right, that rep's measurement becomes evidence that the limit doesn't fit their body.
 *
 * This adjusts limits; it does not retrain the pose model, which can't be done in a browser.
 * `learnable`: fault -> { threshold, metric, bound }. `bound` is as far as a limit may ever move,
 * so no number of corrections can switch a check off.
 */
export const MIN_CORRECTIONS = 3

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

/** Returns only the thresholds that changed: { name: value }. */
export function learnThresholds(reps, base, learnable) {
  const learned = {}
  for (const [fault, { threshold, metric, bound }] of Object.entries(learnable)) {
    const values = reps
      .filter((r) => r.label === 'right' && (r.ruleFaults ?? r.faults).includes(fault) && Number.isFinite(r.metrics?.[metric]))
      .map((r) => r.metrics[metric])
    if (values.length < MIN_CORRECTIONS) continue
    const start = base[threshold]
    const upward = bound > start
    const target = median(values) * (upward ? 1.05 : 0.95) // small margin, so similar reps pass too
    learned[threshold] = upward
      ? Math.min(bound, Math.max(start, target))
      : Math.max(bound, Math.min(start, target))
  }
  return learned
}
