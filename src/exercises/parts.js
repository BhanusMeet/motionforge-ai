import { LM as L } from '../engine/landmarks.js'

/** Landmark groups to mark red, and faults that several exercises share. */
export const SHOULDERS = [L.LEFT_SHOULDER, L.RIGHT_SHOULDER]
export const ARMS = [...SHOULDERS, L.LEFT_ELBOW, L.RIGHT_ELBOW, L.LEFT_WRIST, L.RIGHT_WRIST]
export const TORSO = [...SHOULDERS, L.LEFT_HIP, L.RIGHT_HIP]
export const LEGS = [L.LEFT_HIP, L.RIGHT_HIP, L.LEFT_KNEE, L.RIGHT_KNEE, L.LEFT_ANKLE, L.RIGHT_ANKLE]
export const FEET = [L.LEFT_ANKLE, L.RIGHT_ANKLE, L.LEFT_HEEL, L.RIGHT_HEEL, L.LEFT_FOOT_INDEX, L.RIGHT_FOOT_INDEX]
export const CORE = [...TORSO, L.LEFT_KNEE, L.RIGHT_KNEE]

/** A heel coming off the floor. `maxHeelRise` is a fraction of the shin's length. */
export const heel = (text, summary = 'Heel lifting') => ({ penalty: 25, over: 'maxHeelRise', bound: 0.34, text, summary, joints: FEET })
export const tempo = { penalty: 15, text: 'Move slowly and control the movement.', summary: 'Moving too fast', joints: [], bound: 280 }
export const range = (text, joints, bound = 0.65) => ({ penalty: 25, text, summary: 'Not the full range', joints, bound })
