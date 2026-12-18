import * as squat from '../exercises/squat.js'
import { SQUAT_FAULTS, SQUAT_LEARNABLE, SQUAT_LEVELS, SQUAT_THRESHOLDS } from '../exercises/squat.js'
import { learnThresholds } from './personalize.js'

/**
 * Exercises that have movement analysis. Each module has its own logic and provides
 * createAnalyzer({ view, thresholds }) plus a table of the faults it can report.
 */
const ANALYZERS = {
  squat: { create: squat.createAnalyzer, faults: SQUAT_FAULTS, base: SQUAT_THRESHOLDS, learnable: SQUAT_LEARNABLE, levels: SQUAT_LEVELS },
}

export const hasAnalysis = (exerciseId) => exerciseId in ANALYZERS
export const getFaults = (exerciseId) => ANALYZERS[exerciseId]?.faults ?? {}
/** This person's limits: defaults, then their level, then what their corrections taught. */
export function getThresholds(exerciseId, { level, reps = [] } = {}) {
  const entry = ANALYZERS[exerciseId]
  if (!entry) return null
  const base = { ...entry.base, ...entry.levels[level] }
  const learned = learnThresholds(reps, base, entry.learnable)
  return { values: { ...base, ...learned }, base, learned }
}
/** A fresh analyzer, or null when this exercise has none. */
export const createAnalyzer = (exerciseId, options) => ANALYZERS[exerciseId]?.create(options) ?? null
