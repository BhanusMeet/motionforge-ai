import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision'

// Served from this app's own origin (see scripts/setup-mediapipe.mjs), never a CDN.
const ASSETS = `${import.meta.env.BASE_URL}mediapipe`

let cached = null // { variant, promise }

async function create(variant) {
  const fileset = await FilesetResolver.forVisionTasks(`${ASSETS}/wasm`)
  const build = (delegate) =>
    PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: `${ASSETS}/models/pose_landmarker_${variant}.task`, delegate },
      runningMode: 'VIDEO',
      numPoses: 1,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    })

  let landmarker
  let delegate = 'GPU'
  try {
    landmarker = await build('GPU')
  } catch (error) {
    console.warn('GPU pose detection unavailable, using CPU', error)
    delegate = 'CPU'
    landmarker = await build('CPU')
  }

  let lastTimestamp = 0
  return {
    delegate,
    /** Runs on one video frame. Returns null when nobody is in view. */
    detect(video) {
      // MediaPipe rejects timestamps that don't increase.
      lastTimestamp = Math.max(performance.now(), lastTimestamp + 1)
      const result = landmarker.detectForVideo(video, lastTimestamp)
      if (!result.landmarks.length) return null
      return { landmarks: result.landmarks[0], worldLandmarks: result.worldLandmarks[0] }
    },
    close: () => landmarker.close(),
  }
}

/** Loads the detector once and reuses it between sessions; loading takes seconds. */
export function getPoseDetector(variant) {
  if (cached?.variant === variant) return cached.promise
  cached?.promise.then((d) => d.close(), () => {})
  const entry = { variant, promise: create(variant) }
  cached = entry
  entry.promise.catch(() => {
    if (cached === entry) cached = null // let the user retry
  })
  return entry.promise
}
