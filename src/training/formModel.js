import { FEATURE_VERSION } from './features.js'

/**
 * A small model that learns right from wrong form from reviewed reps, and which error a wrong rep has.
 * One logistic regression per question: it trains in seconds on a phone and needs far fewer examples than
 * a neural network. It works next to the fixed rules: when it isn't sure, the rules decide.
 */
export const MIN_TO_TRAIN = { right: 10, wrong: 10, people: 3 }
// Needed before a model may be used in workouts. save_model in the database enforces the same limits.
export const MIN_TO_USE = { right: 50, wrong: 50, people: 10, accuracy: 0.8, gain: 0.02 }
const MIN_PER_ERROR = 10 // an error seen less often than this isn't learned
const SURE = 0.7
const FOLDS = 5
const STEPS = 250
const RATE = 0.05
const DECAY = 0.01 // keeps the weights small, so the model doesn't memorize

const sigmoid = (z) => 1 / (1 + Math.exp(-z))
const apply = ({ weights, bias }, x) => sigmoid(x.reduce((sum, v, i) => sum + v * weights[i], bias))

/** Logistic regression with Adam. Right and wrong count equally, and nobody dominates by training a lot. */
function fit(xs, targets, people) {
  const perPerson = new Map()
  people.forEach((p) => perPerson.set(p, (perPerson.get(p) ?? 0) + 1))
  const share = people.map((p) => 1 / Math.sqrt(perPerson.get(p)))
  const sum = [0, 0]
  targets.forEach((t, i) => { sum[t] += share[i] })
  const importance = share.map((s, i) => s / (2 * sum[targets[i]]))

  const n = xs[0].length
  const params = new Float64Array(n + 1) // the last one is the bias
  const m = new Float64Array(n + 1)
  const v = new Float64Array(n + 1)
  for (let step = 1; step <= STEPS; step++) {
    const gradient = new Float64Array(n + 1)
    xs.forEach((x, row) => {
      let z = params[n]
      for (let i = 0; i < n; i++) z += params[i] * x[i]
      const error = (sigmoid(z) - targets[row]) * importance[row]
      for (let i = 0; i < n; i++) gradient[i] += error * x[i]
      gradient[n] += error
    })
    for (let i = 0; i <= n; i++) {
      const g = gradient[i] + (i < n ? DECAY * params[i] : 0)
      m[i] = 0.9 * m[i] + 0.1 * g
      v[i] = 0.999 * v[i] + 0.001 * g * g
      params[i] -= (RATE * (m[i] / (1 - 0.9 ** step))) / (Math.sqrt(v[i] / (1 - 0.999 ** step)) + 1e-8)
    }
  }
  return { weights: Array.from(params.subarray(0, n), (w) => Number(w.toFixed(5))), bias: Number(params[n].toFixed(5)) }
}

/** Learns from examples: [{ x, wrong, errors, person }]. Null when there is only one kind. */
export function trainModel(examples) {
  const targets = examples.map((e) => (e.wrong ? 1 : 0))
  if (new Set(targets).size < 2) return null
  const mean = examples[0].x.map((_, i) => examples.reduce((sum, e) => sum + e.x[i], 0) / examples.length)
  const spread = mean.map((m, i) => Math.max(1e-3, Math.sqrt(examples.reduce((sum, e) => sum + (e.x[i] - m) ** 2, 0) / examples.length)))
  const model = { features: FEATURE_VERSION, mean: mean.map((v) => Number(v.toFixed(5))), spread: spread.map((v) => Number(v.toFixed(5))) }
  const xs = examples.map((e) => scale(model, e.x))
  const people = examples.map((e) => e.person)
  const errors = {}
  for (const id of new Set(examples.flatMap((e) => e.errors))) {
    const has = examples.map((e) => (e.errors.includes(id) ? 1 : 0))
    const count = has.reduce((a, b) => a + b, 0)
    if (count >= MIN_PER_ERROR && count < has.length) errors[id] = fit(xs, has, people)
  }
  return { ...model, wrong: fit(xs, targets, people), errors }
}
// Capped, so a movement unlike anything in training can't push the answer to an extreme.
const scale = (model, x) => x.map((v, i) => Math.max(-4, Math.min(4, (v - model.mean[i]) / model.spread[i])))

/** { wrong, errors: { id: chance } }, each from 0 to 1. Null when this model can't read these numbers. */
export function predict(model, x) {
  if (!x || model?.features !== FEATURE_VERSION || model.mean.length !== x.length) return null
  const scaled = scale(model, x)
  return { wrong: apply(model.wrong, scaled), errors: Object.fromEntries(Object.entries(model.errors).map(([id, head]) => [id, apply(head, scaled)])) }
}

/** The errors to report, given what the fixed rules found. The rules stand unless the model is sure. */
export function decide(ruleFaults, prediction) {
  if (!prediction) return ruleFaults
  if (prediction.wrong <= 1 - SURE) return []
  if (prediction.wrong < SURE) return ruleFaults
  const named = Object.entries(prediction.errors).filter(([, chance]) => chance >= 0.5).sort((a, b) => b[1] - a[1]).map(([id]) => id)
  return [...new Set([...ruleFaults, ...named])] // nothing to name: no verdict the person couldn't act on
}

const balanced = (pairs) => {
  const rate = (wrong) => {
    const group = pairs.filter((p) => p.wrong === wrong)
    return group.filter((p) => p.said === wrong).length / group.length
  }
  return (rate(true) + rate(false)) / 2
}

/** Spreads people, never single reps, over the folds: the largest contributors first, into the emptiest fold. */
function foldsByPerson(examples) {
  const counts = new Map()
  examples.forEach((e) => counts.set(e.person, (counts.get(e.person) ?? 0) + 1))
  const sizes = Array(Math.min(FOLDS, counts.size)).fill(0)
  const fold = new Map()
  for (const [person, count] of [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
    const i = sizes.indexOf(Math.min(...sizes))
    fold.set(person, i)
    sizes[i] += count
  }
  return { fold, count: sizes.length }
}

/**
 * Trains on all examples and measures honestly: every rep is judged by a model that never saw that person.
 * Accuracy is the average of "right reps called right" and "wrong reps called wrong", next to the same for
 * the fixed rules alone. Returns { model, metrics, enough }; model is null while there is too little data.
 */
export function trainAndTest(examples) {
  const wrong = examples.filter((e) => e.wrong).length
  const metrics = { right: examples.length - wrong, wrong, people: new Set(examples.map((e) => e.person)).size }
  const enough = ['right', 'wrong', 'people'].every((k) => metrics[k] >= MIN_TO_TRAIN[k])
  if (!enough) return { model: null, metrics }

  const { fold, count } = foldsByPerson(examples)
  const judged = []
  for (let i = 0; i < count; i++) {
    const model = trainModel(examples.filter((e) => fold.get(e.person) !== i))
    for (const e of examples.filter((x) => fold.get(x.person) === i)) {
      judged.push({ wrong: e.wrong, rules: e.ruleFaults.length > 0, model: decide(e.ruleFaults, predict(model, e.x)).length > 0 })
    }
  }
  const score = (key) => Number(balanced(judged.map((j) => ({ wrong: j.wrong, said: j[key] }))).toFixed(4))
  const model = trainModel(examples)
  return { model, metrics: { ...metrics, accuracy: score('model'), rules: score('rules'), errors: Object.keys(model.errors) } }
}
