import bicepCurl from '../exercises/bicepCurl.js'
import frontKick from '../exercises/frontKick.js'
import gluteBridge from '../exercises/gluteBridge.js'
import horseStance from '../exercises/horseStance.js'
import jumpingJack from '../exercises/jumpingJack.js'
import lateralRaise from '../exercises/lateralRaise.js'
import lunge from '../exercises/lunge.js'
import plank from '../exercises/plank.js'
import pushup from '../exercises/pushup.js'
import romanianDeadlift from '../exercises/romanianDeadlift.js'
import shoulderPress from '../exercises/shoulderPress.js'
import * as squat from '../exercises/squat.js'
import { createHoldAnalyzer, createRepAnalyzer } from './analyzers.js'
import { learnThresholds } from './personalize.js'

/** Which limit each fault may adapt, taken from the `bound` in the exercise's own fault table. */
function learnableOf({ faults }) {
  const limitOf = (id, fault) => fault.over ?? fault.under ?? (id === 'depth' ? 'goodDepth' : 'minDownMs')
  return Object.fromEntries(
    Object.entries(faults)
      .filter(([, fault]) => fault.bound !== undefined)
      .map(([id, fault]) => [id, { threshold: limitOf(id, fault), metric: id === 'tempo' ? 'downMs' : id, bound: fault.bound }]),
  )
}

const fromSpec = (spec) => ({
  create: (options) => (spec.kind === 'hold' ? createHoldAnalyzer : createRepAnalyzer)(spec, options),
  faults: spec.faults, base: spec.thresholds, learnable: learnableOf(spec), levels: spec.levels, texts: spec.texts, direction: spec.direction ?? 'down',
})

const SQUAT = {
  create: squat.createAnalyzer, faults: squat.SQUAT_FAULTS, base: squat.SQUAT_THRESHOLDS, learnable: squat.SQUAT_LEARNABLE, levels: squat.SQUAT_LEVELS, direction: 'down',
  texts: { start: 'Stand tall and still for a moment.', ready: 'Ready for your next squat', good: 'Good depth', partial: 'Go lower for the rep to count.' },
}

/** Movement analysis for each exercise. Each has its own logic in exercises/. */
const ANALYZERS = {
  squat: SQUAT,
  'goblet-squat': SQUAT, // the same movement, holding a weight
  pushup: fromSpec(pushup),
  lunge: fromSpec(lunge),
  'glute-bridge': fromSpec(gluteBridge),
  'jumping-jack': fromSpec(jumpingJack),
  'bicep-curl': fromSpec(bicepCurl),
  'shoulder-press': fromSpec(shoulderPress),
  'lateral-raise': fromSpec(lateralRaise),
  'romanian-deadlift': fromSpec(romanianDeadlift),
  plank: fromSpec(plank),
  'horse-stance': fromSpec(horseStance),
  'front-kick': fromSpec(frontKick),
}

/** Not from a rule: this person's own model found the rep wrong. See training/personalModel.js. */
export const PERSONAL_FAULT = { personal: { penalty: 20, text: 'That looked like the reps you marked wrong.', summary: 'Like the reps you marked wrong', joints: [] } }
export const getFaults = (exerciseId) => ({ ...ANALYZERS[exerciseId].faults, ...PERSONAL_FAULT })
/** What to say at each moment: start, ready, good, partial. */
export const getTexts = (exerciseId) => ANALYZERS[exerciseId].texts
/** 'up' when the work is lifting, 'down' when it is lowering. */
export const getDirection = (exerciseId) => ANALYZERS[exerciseId].direction
/** This person's limits: defaults, then their level, then what their corrections taught. */
export function getThresholds(exerciseId, { level, reps = [] } = {}) {
  const entry = ANALYZERS[exerciseId]
  const base = { ...entry.base, ...entry.levels[level] }
  const learned = learnThresholds(reps, base, entry.learnable)
  return { values: { ...base, ...learned }, base, learned }
}
export const createAnalyzer = (exerciseId, options) => ANALYZERS[exerciseId].create(options)
