import { FEATURE_VERSION } from './features.js'

/**
 * What the app knows about how one person moves, per exercise and camera angle. It learns from every session
 * and keeps only counts, averages and spreads of their right and wrong reps. Those can be updated with new
 * reps alone, so a recording can be deleted as soon as it has been learned from, and nothing is lost.
 *
 * It must earn its say. Each session first tests it: what would it have said about these reps, before
 * learning from them? Only while it agrees with the person more often than the rules do, it is used.
 */
const CORRECTED = 1
const UNCORRECTED = 0.25 // the app's own verdict, left standing by the person: weaker evidence
const MIN_EACH = 2 // evidence needed of both right and wrong reps before it has an opinion
const MIN_TESTED = 15
const FORGET_AFTER = 120 // test results fade, so the score reflects recent sessions
const SURE = 0.7

export const emptyPersonal = () => ({ features: FEATURE_VERSION, reps: 0, right: null, wrong: null, test: { reps: 0, model: 0, rules: 0 } })
const usable = (model, x) => model?.features === FEATURE_VERSION && x && (model.right ?? model.wrong ?? { mean: x }).mean.length === x.length

/** Adds one rep to a running average and spread (Welford's method, with weights). */
function add(stats, x, weight) {
  const n = (stats?.n ?? 0) + weight
  const mean = x.map((v, i) => (stats ? stats.mean[i] + ((v - stats.mean[i]) * weight) / n : v))
  const spread = x.map((v, i) => (stats ? stats.spread[i] + weight * (v - stats.mean[i]) * (v - mean[i]) : 0))
  return { n, mean, spread }
}

/** Chance that a rep is wrong for this person, or null while it knows too little. */
export function personalChance(model, x) {
  if (!usable(model, x) || !model.right || !model.wrong || Math.min(model.right.n, model.wrong.n) < MIN_EACH) return null
  const { right, wrong } = model
  let evidence = 0
  let clearest = 0
  x.forEach((v, i) => {
    const variance = (right.spread[i] + wrong.spread[i]) / (right.n + wrong.n) + 1e-4 + (0.02 * right.mean[i]) ** 2
    const gap = (wrong.mean[i] - right.mean[i]) ** 2 / variance
    const trust = gap / (gap + 1) // numbers that don't separate this person's right and wrong reps count for little
    evidence += (trust * Math.max(-4, Math.min(4, ((v - right.mean[i]) ** 2 - (v - wrong.mean[i]) ** 2) / variance))) / 2
    clearest += trust
  })
  return clearest < 0.5 ? null : 1 / (1 + Math.exp((-evidence / clearest) * 2))
}
export const isTrusted = (model) => model?.test.reps >= MIN_TESTED && model.test.model > model.test.rules

/** The faults to report after this person's own model had its say. `personal` marks a rep only it found wrong. */
export function decidePersonal(faults, model, x) {
  if (!isTrusted(model)) return faults
  return opinion(faults, personalChance(model, x))
}
function opinion(faults, chance) {
  if (chance === null) return faults
  if (chance >= SURE) return faults.length ? faults : ['personal']
  return chance <= 1 - SURE ? [] : faults
}

/**
 * Tests the model on a finished session, then learns from it. `reps`: [{ x, faults, rules, label }], where
 * `faults` is what the app showed, `rules` what it said without this model, and `label` the correction or null.
 */
export function learnSession(model, reps) {
  let next = usable(model, reps.find((r) => r.x)?.x) ? model : emptyPersonal()
  const before = next
  for (const { x, faults, rules, label } of reps) {
    if (!x) continue
    const wrong = (label ?? (faults.length ? 'wrong' : 'right')) === 'wrong'
    const chance = personalChance(before, x)
    let { test } = next
    if (chance !== null) {
      const fade = test.reps >= FORGET_AFTER ? 0.5 : 1
      const hit = (found) => ((found.length > 0) === wrong ? 1 : 0)
      test = { reps: test.reps * fade + 1, model: test.model * fade + hit(opinion(rules, chance)), rules: test.rules * fade + hit(rules) }
    }
    const kind = wrong ? 'wrong' : 'right'
    next = { ...next, reps: next.reps + 1, test, [kind]: add(next[kind], x, label ? CORRECTED : UNCORRECTED) }
  }
  return next
}
