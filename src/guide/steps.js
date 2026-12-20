import { LM } from '../engine/landmarks.js'

/**
 * What the moving guide shows and says before a workout, one step at a time.
 * [text, body part to point out, where the movement goes (0 = start, 1 = full range)]
 */
export const STEPS = {
  squat: [
    ['Feet shoulder width apart, flat on the floor.', 'feet', 0],
    ['Push your hips back and bend your knees. Keep your heels down.', 'feet', 1],
    ['Push through your whole foot and stand tall.', 'legs', 0],
  ],
  'goblet-squat': [
    ['Hold the weight at your chest. Feet shoulder width apart.', 'arms', 0],
    ['Sit down between your knees. Keep your heels down.', 'feet', 1],
    ['Push through your whole foot and stand tall.', 'legs', 0],
  ],
  pushup: [
    ['Hands under your shoulders, body in one straight line.', 'hips', 0],
    ['Bend your elbows and lower your chest.', 'arms', 1],
    ['Push the floor away. Keep your hips level.', 'hips', 0],
  ],
  lunge: [
    ['Stand tall with your feet under your hips.', 'feet', 0],
    ['Take a long step and lower your back knee. Keep your front foot flat.', 'feet', 1],
    ['Push through your front heel and come back up.', 'legs', 0],
  ],
  'glute-bridge': [
    ['Lie on your back with your feet flat, close to your hips.', 'feet', 0],
    ['Push through your heels and lift your hips.', 'hips', 1],
    ['Lower your hips slowly.', 'hips', 0],
  ],
  'jumping-jack': [
    ['Stand with your feet together and arms down.', 'feet', 0],
    ['Jump your feet wide and swing your arms up.', 'arms', 1],
    ['Jump back. Land softly on the front of your feet.', 'feet', 0],
  ],
  'bicep-curl': [
    ['Stand tall with your elbows beside your ribs.', 'arms', 0],
    ['Curl the weight up. Only your forearms move.', 'arms', 1],
    ['Lower it slowly, all the way down.', 'arms', 0],
  ],
  'shoulder-press': [
    ['Hold the weights at shoulder height.', 'arms', 0],
    ['Press both arms up together.', 'arms', 1],
    ['Lower them slowly back to your shoulders.', 'arms', 0],
  ],
  'lateral-raise': [
    ['Stand tall with the weights at your sides.', 'arms', 0],
    ['Raise your arms out to shoulder height, almost straight.', 'arms', 1],
    ['Lower them slowly.', 'arms', 0],
  ],
  'romanian-deadlift': [
    ['Stand tall with the weight against your legs. Feet flat.', 'feet', 0],
    ['Push your hips back and slide the weight down your legs.', 'torso', 1],
    ['Keep your heels down and drive your hips forward to stand.', 'feet', 0],
  ],
  plank: [
    ['Put your elbows under your shoulders.', 'arms', 1],
    ['Make one straight line from head to heels.', 'hips', 1],
    ['Hold it and keep breathing.', null, 1],
  ],
  'horse-stance': [
    ['Step your feet wide, with your weight even on both.', 'feet', 0],
    ['Sink your hips. Keep your knees out over your feet.', 'legs', 1],
    ['Keep your back upright and hold.', 'torso', 1],
  ],
  'front-kick': [
    ['Stand tall with your weight on your standing foot.', 'feet', 0],
    ['Lift your knee first.', 'legs', 0.55],
    ['Push your foot out. Keep your standing heel down.', 'feet', 1],
    ['Pull your foot back and set it down.', 'legs', 0],
  ],
}

/** Which part of the body a fault is about, from the landmarks it marks red. Null when it isn't about a part. */
export function partOf(fault) {
  const has = (...points) => points.some((i) => fault.joints.includes(i))
  if (has(LM.LEFT_HEEL)) return 'feet'
  if (has(LM.LEFT_WRIST)) return 'arms'
  if (has(LM.LEFT_ANKLE)) return 'legs'
  if (has(LM.LEFT_KNEE)) return 'hips'
  if (has(LM.LEFT_HIP)) return 'torso'
  return has(LM.LEFT_SHOULDER) ? 'shoulders' : null
}
const PART_NAMES = { feet: 'Footwork', arms: 'Arms', legs: 'Legs', hips: 'Hips', torso: 'Upper body', shoulders: 'Shoulders' }

/** "Footwork wrong. Keep your heels on the floor." Shown and spoken. */
export const describeFault = (fault) => `${PART_NAMES[partOf(fault)] ?? 'That was'} wrong. ${fault.text}`
