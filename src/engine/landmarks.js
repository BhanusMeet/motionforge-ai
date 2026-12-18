/** Indices of the 33 landmarks returned by MediaPipe Pose Landmarker. */
export const LM = {
  NOSE: 0,
  LEFT_EYE_INNER: 1, LEFT_EYE: 2, LEFT_EYE_OUTER: 3,
  RIGHT_EYE_INNER: 4, RIGHT_EYE: 5, RIGHT_EYE_OUTER: 6,
  LEFT_EAR: 7, RIGHT_EAR: 8,
  MOUTH_LEFT: 9, MOUTH_RIGHT: 10,
  LEFT_SHOULDER: 11, RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13, RIGHT_ELBOW: 14,
  LEFT_WRIST: 15, RIGHT_WRIST: 16,
  LEFT_PINKY: 17, RIGHT_PINKY: 18,
  LEFT_INDEX: 19, RIGHT_INDEX: 20,
  LEFT_THUMB: 21, RIGHT_THUMB: 22,
  LEFT_HIP: 23, RIGHT_HIP: 24,
  LEFT_KNEE: 25, RIGHT_KNEE: 26,
  LEFT_ANKLE: 27, RIGHT_ANKLE: 28,
  LEFT_HEEL: 29, RIGHT_HEEL: 30,
  LEFT_FOOT_INDEX: 31, RIGHT_FOOT_INDEX: 32,
}

export const LANDMARK_COUNT = 33

const L = LM

/** Pairs of landmarks joined by a line in the skeleton overlay. */
export const SKELETON = [
  [L.LEFT_EAR, L.LEFT_EYE], [L.LEFT_EYE, L.NOSE], [L.NOSE, L.RIGHT_EYE], [L.RIGHT_EYE, L.RIGHT_EAR],
  [L.MOUTH_LEFT, L.MOUTH_RIGHT],
  [L.LEFT_SHOULDER, L.RIGHT_SHOULDER], [L.LEFT_HIP, L.RIGHT_HIP],
  [L.LEFT_SHOULDER, L.LEFT_HIP], [L.RIGHT_SHOULDER, L.RIGHT_HIP],
  [L.LEFT_SHOULDER, L.LEFT_ELBOW], [L.LEFT_ELBOW, L.LEFT_WRIST],
  [L.RIGHT_SHOULDER, L.RIGHT_ELBOW], [L.RIGHT_ELBOW, L.RIGHT_WRIST],
  [L.LEFT_WRIST, L.LEFT_INDEX], [L.LEFT_WRIST, L.LEFT_PINKY], [L.LEFT_WRIST, L.LEFT_THUMB],
  [L.RIGHT_WRIST, L.RIGHT_INDEX], [L.RIGHT_WRIST, L.RIGHT_PINKY], [L.RIGHT_WRIST, L.RIGHT_THUMB],
  [L.LEFT_HIP, L.LEFT_KNEE], [L.LEFT_KNEE, L.LEFT_ANKLE],
  [L.RIGHT_HIP, L.RIGHT_KNEE], [L.RIGHT_KNEE, L.RIGHT_ANKLE],
  [L.LEFT_ANKLE, L.LEFT_HEEL], [L.LEFT_HEEL, L.LEFT_FOOT_INDEX], [L.LEFT_ANKLE, L.LEFT_FOOT_INDEX],
  [L.RIGHT_ANKLE, L.RIGHT_HEEL], [L.RIGHT_HEEL, L.RIGHT_FOOT_INDEX], [L.RIGHT_ANKLE, L.RIGHT_FOOT_INDEX],
]

/**
 * Body regions, split by side. From the side the far limb is hidden behind the near one,
 * so a region counts as seen when either side is seen; from the front both are needed.
 */
export const REGIONS = {
  head: { name: 'head', left: [L.NOSE], right: [L.NOSE] },
  shoulders: { name: 'shoulders', left: [L.LEFT_SHOULDER], right: [L.RIGHT_SHOULDER] },
  arms: { name: 'arms', left: [L.LEFT_ELBOW, L.LEFT_WRIST], right: [L.RIGHT_ELBOW, L.RIGHT_WRIST] },
  hips: { name: 'hips', left: [L.LEFT_HIP], right: [L.RIGHT_HIP] },
  knees: { name: 'knees', left: [L.LEFT_KNEE], right: [L.RIGHT_KNEE] },
  feet: { name: 'feet', left: [L.LEFT_ANKLE, L.LEFT_FOOT_INDEX], right: [L.RIGHT_ANKLE, L.RIGHT_FOOT_INDEX] },
}

/** Joints whose angle can be drawn on the overlay: [first, vertex, last]. */
export const JOINTS = {
  elbow: {
    left: [L.LEFT_SHOULDER, L.LEFT_ELBOW, L.LEFT_WRIST],
    right: [L.RIGHT_SHOULDER, L.RIGHT_ELBOW, L.RIGHT_WRIST],
  },
  shoulder: {
    left: [L.LEFT_HIP, L.LEFT_SHOULDER, L.LEFT_ELBOW],
    right: [L.RIGHT_HIP, L.RIGHT_SHOULDER, L.RIGHT_ELBOW],
  },
  hip: {
    left: [L.LEFT_SHOULDER, L.LEFT_HIP, L.LEFT_KNEE],
    right: [L.RIGHT_SHOULDER, L.RIGHT_HIP, L.RIGHT_KNEE],
  },
  knee: {
    left: [L.LEFT_HIP, L.LEFT_KNEE, L.LEFT_ANKLE],
    right: [L.RIGHT_HIP, L.RIGHT_KNEE, L.RIGHT_ANKLE],
  },
}
