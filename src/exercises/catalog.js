/**
 * What the app knows about each exercise before any movement analysis.
 *
 * views    camera angles that work, recommended first
 * guideView  angle the moving guide is drawn from, when that shows the movement better than the camera's
 * floor    done on the floor, so the whole body must fit lengthways
 * regions  body regions the camera must see (keys of REGIONS)
 * joints   angles drawn on the overlay (keys of JOINTS)
 * frontJoints  replaces `joints` in front view, for limbs that bend toward the camera and can't be measured there
 * type     'reps' or 'hold'
 * weighted  done with a weight, so ask how heavy
 * each     the weight is per hand, not in total
 * positioning  overrides for POSITION_DEFAULTS
 *
 * Movement analysis lives beside this file, one module per exercise, listed in engine/movementAnalyzer.js.
 */

const FULL_BODY = ['head', 'shoulders', 'arms', 'hips', 'knees', 'feet']
const UPPER_BODY = ['head', 'shoulders', 'arms', 'hips']
// Head to hips spans less than half of what head to feet does at the same distance.
const UPPER_BODY_SIZE = { minBodySize: 0.28 }

export const EXERCISES = [
  {
    id: 'squat', mode: 'gym', name: 'Bodyweight squat', type: 'reps',
    views: ['side', 'front'], regions: FULL_BODY, joints: ['knee', 'hip'], frontJoints: [],
    cues: ['Feet about shoulder width apart', 'Keep your heels on the floor', 'Let your knees follow the line of your toes'],
  },
  {
    id: 'goblet-squat', mode: 'gym', name: 'Goblet squat', type: 'reps', weighted: true,
    views: ['front', 'side'], regions: FULL_BODY, joints: ['knee', 'hip'], frontJoints: [],
    cues: ['Hold the weight close to your chest', 'Keep your chest up as you lower', 'Push through your whole foot to stand'],
  },
  {
    id: 'pushup', mode: 'gym', name: 'Push-up', type: 'reps', floor: true,
    positioning: { minBodySize: 0.35 }, // lying down uses the picture's width
    views: ['side'], regions: FULL_BODY, joints: ['elbow', 'hip'],
    cues: ['Hands slightly wider than your shoulders', 'Keep a straight line from head to heels', 'Lower with control'],
    cameraTip: 'Put the camera low, close to floor height.',
  },
  {
    id: 'lunge', mode: 'gym', name: 'Lunge', type: 'reps',
    views: ['side'], regions: FULL_BODY, joints: ['knee', 'hip'],
    cues: ['Take a long enough step to stay stable', 'Lower your back knee toward the floor', 'Keep your torso upright'],
  },
  {
    id: 'glute-bridge', mode: 'gym', name: 'Glute bridge', type: 'reps', floor: true,
    positioning: { minBodySize: 0.35 }, // lying down uses the picture's width
    views: ['side'], regions: FULL_BODY, joints: ['hip', 'knee'],
    cues: ['Lie on your back with your knees bent', 'Keep your feet close to your hips', 'Lift until shoulders, hips and knees line up'],
    cameraTip: 'Put the camera low, close to floor height.',
  },
  {
    id: 'jumping-jack', mode: 'gym', name: 'Jumping jack', type: 'reps',
    views: ['front'], regions: FULL_BODY, joints: ['shoulder'],
    cues: ['Bring your arms all the way up', 'Jump your feet wider than your shoulders', 'Land softly'],
    cameraTip: 'Leave space above your head and on both sides.',
    positioning: { maxBodySize: 0.8 },
  },
  {
    id: 'bicep-curl', mode: 'gym', name: 'Bicep curl', type: 'reps', weighted: true, each: true,
    views: ['front', 'side'], regions: UPPER_BODY, joints: ['elbow', 'shoulder'], frontJoints: [],
    cues: ['Keep your elbows beside your ribs', 'Avoid swinging your body', 'Lower the weight slowly'],
    positioning: UPPER_BODY_SIZE,
  },
  {
    id: 'shoulder-press', mode: 'gym', name: 'Shoulder press', type: 'reps', weighted: true, each: true,
    views: ['front'], regions: UPPER_BODY, joints: ['elbow', 'shoulder'],
    cues: ['Start with the weights at shoulder height', 'Press up without arching your lower back', 'Move both arms together'],
    cameraTip: 'Leave space above your head for your arms.',
    positioning: { ...UPPER_BODY_SIZE, maxBodySize: 0.8 },
  },
  {
    id: 'lateral-raise', mode: 'gym', name: 'Lateral raise', type: 'reps', weighted: true, each: true,
    views: ['front'], regions: UPPER_BODY, joints: ['shoulder', 'elbow'],
    cues: ['Keep a soft bend in your elbows', 'Raise to about shoulder height', 'Avoid shrugging'],
    cameraTip: 'Leave space on both sides for your arms.',
    positioning: UPPER_BODY_SIZE,
  },
  {
    id: 'romanian-deadlift', mode: 'gym', name: 'Romanian deadlift', type: 'reps', weighted: true,
    views: ['side'], regions: FULL_BODY, joints: ['hip', 'knee'],
    cues: ['Push your hips back', 'Keep the weight close to your legs', 'Keep your back neutral'],
  },
  {
    id: 'plank', mode: 'gym', name: 'Plank', type: 'hold', floor: true,
    positioning: { minBodySize: 0.35 }, // lying down uses the picture's width
    views: ['side'], regions: FULL_BODY, joints: ['hip', 'elbow'],
    cues: ['Elbows under your shoulders', 'Keep your hips level with your body', 'Keep breathing'],
    cameraTip: 'Put the camera low, close to floor height.',
  },
  {
    id: 'horse-stance', mode: 'martial', name: 'Horse stance', type: 'hold',
    views: ['front'], regions: FULL_BODY, joints: ['knee', 'hip'],
    cues: ['Stand wide with your weight even on both feet', 'Sink your hips while your torso stays upright', 'Keep your knees over your feet'],
  },
  {
    id: 'front-kick', mode: 'martial', name: 'Front kick', type: 'reps',
    views: ['front', 'side'], guideView: 'side', regions: FULL_BODY, joints: ['knee', 'hip'], frontJoints: [],
    cues: ['Lift your knee before you extend', 'Keep your standing knee slightly bent', 'Pull the foot back before you set it down'],
    cameraTip: 'Put the camera at hip height and stay far enough back that your foot can never reach it.',
  },
]

/** Martial arts modules that don't exist yet. Shown as planned, never as working. */
export const PLANNED_MARTIAL_ARTS = [
  'Side kick', 'Straight punch', 'Fighting stance', 'Shadow boxing', 'Footwork', 'Balance analysis', 'Flexibility tracking',
]

export const getExercise = (id) => EXERCISES.find((e) => e.id === id)
export const exercisePath = (e) => `/${e.mode === 'gym' ? 'gym' : 'martial-arts'}/${e.id}`
