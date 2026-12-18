import { FEATURE_VERSION, extractFeatures } from './features.js'
import { trainAndTest } from './formModel.js'

/**
 * Trains away from the page, so it stays responsive. Receives rows of training_samples and also returns the
 * numbers it read from each recording, which replace the recording once training succeeded.
 */
self.onmessage = ({ data: samples }) => {
  try {
    const features = {}
    const examples = samples.map((s) => {
      let x = s.features?.version === FEATURE_VERSION ? s.features.numbers : null
      if (!x && s.frames) {
        x = extractFeatures({ frames: s.frames, aspect: Number(s.aspect), view: s.camera_angle })
        if (x) features[s.id] = { version: FEATURE_VERSION, numbers: x.map((v) => Number(v.toFixed(4))) }
      }
      return { x, wrong: s.verdict === 'incorrect', errors: s.errors, person: s.participant_id, ruleFaults: s.app_verdict.faults ?? [] }
    }).filter((e) => e.x)
    self.postMessage({ ...trainAndTest(examples), features })
  } catch (error) {
    self.postMessage({ error: error.message })
  }
}
