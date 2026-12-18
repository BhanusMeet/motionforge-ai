import { getThresholds } from '../../engine/movementAnalyzer.js'
import { MIN_CORRECTIONS } from '../../engine/personalize.js'
import { EXERCISES, getExercise } from '../../exercises/catalog.js'
import { useAccount, usePersonal, useSessions } from '../../hooks/useStore.js'
import { isTrusted } from '../../training/personalModel.js'
import { plural } from '../../utils/format.js'

const ANGLES = { side: 'side view', front: 'front view' }
const degrees = (v) => `${Math.round(v)}°`
const percentOf = (what) => (v) => `${Math.round(Math.abs(v) * 100)}% of ${what}`
const LEARNED_LABELS = {
  maxLean: ['Body lean allowed', degrees],
  maxHeelRise: ['Heel lift allowed', percentOf('thigh length')],
  minKneeGap: ['Knee spacing needed', percentOf('foot spacing')],
  maxTilt: ['Shoulder tilt allowed', degrees],
  maxHipShift: ['Sideways shift allowed', percentOf('thigh length')],
  minStance: ['Foot spacing needed', percentOf('shoulder width')],
  goodDepth: ['Range to aim for', percentOf('full range')],
  minDownMs: ['Fastest first half', (v) => `${(v / 1000).toFixed(2)} sec`],
  maxSag: ['Hip sag allowed', percentOf('body length')],
  maxPike: ['Hip rise allowed', percentOf('body length')],
  minStep: ['Step length needed', percentOf('hip height')],
  maxElbowDrift: ['Elbow drift allowed', degrees],
  maxSwing: ['Body swing allowed', degrees],
  maxUneven: ['Difference between arms allowed', (v) => (v < 1 ? percentOf('torso length')(v) : degrees(v))],
  minElbow: ['Elbow angle needed', degrees],
  maxRaise: ['Highest arm angle', degrees],
  minKnee: ['Knee angle needed', degrees],
  maxArm: ['Arm reach allowed', degrees],
  maxKnee: ['Widest knee angle', degrees],
  minFeet: ['Foot spacing needed', percentOf('shoulder width')],
  maxChamber: ['Knee bend before the kick', degrees],
  minExtend: ['Leg extension needed', degrees],
}

/** Limits that moved because of this person's corrections. */
export function WhatItLearned() {
  const { profile } = useAccount()
  const sessions = useSessions()
  const models = Object.entries(usePersonal()).sort((a, b) => b[1].reps - a[1].reps)
  const lessons = EXERCISES.flatMap((exercise) => {
    const reps = sessions.filter((s) => s.exerciseId === exercise.id).flatMap((s) => s.repLog)
    const { learned, base } = getThresholds(exercise.id, { level: profile.level, reps })
    return Object.entries(learned).map(([key, value]) => ({ exercise, key, value, usual: base[key] }))
  })
  return (
    <section className="mt-12 max-w-xl">
      <h2 className="text-xl font-semibold">What MotionForge has learned about you</h2>
      {models.length > 0 && (
        <ul className="mt-2 space-y-3">
          {models.map(([key, model]) => {
            const [exercise, angle] = key.split(' ')
            return (
              <li key={key}>
                <p className="font-medium">{getExercise(exercise)?.name ?? exercise}, {ANGLES[angle]}</p>
                <p className="text-mute">
                  Learned from {plural(model.reps, 'rep')}. {isTrusted(model)
                    ? 'It now helps judge your reps, because it agrees with you more often than the standard checks.'
                    : 'Your workouts use the standard checks until it agrees with you more often than they do.'}
                </p>
              </li>
            )
          })}
        </ul>
      )}
      {lessons.length === 0 ? (
        <p className="mt-1 text-mute">
          {models.length === 0 && 'Nothing yet. '}After a workout, correct any rep it judged wrongly. After {MIN_CORRECTIONS} corrections of the
          same kind, it adjusts that limit for you.
        </p>
      ) : (
        <ul className="mt-2 space-y-1">
          {lessons.map(({ exercise, key, value, usual }) => {
            const [label, format] = LEARNED_LABELS[key]
            return <li key={exercise.id + key} className="text-mute"><span className="text-white">{exercise.name}, {label.toLowerCase()}:</span> {format(value)} instead of {format(usual)}</li>
          })}
        </ul>
      )}
    </section>
  )
}
