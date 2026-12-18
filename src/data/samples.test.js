import { describe, expect, it } from 'vitest'
import { squatLandmarks } from '../testing/squatModel.js'
import { toSession, toWorkout } from './convert.js'
import { STORED_LANDMARKS, createRecorder, toLandmarks, zoomToBody } from './sampleFormat.js'

describe('movement samples', () => {
  const record = (seconds, recorder = createRecorder()) => {
    for (let t = 0; t <= seconds * 1000; t += 33) recorder.add(squatLandmarks(0.5), t)
    return recorder
  }
  it('cuts out the latest rep at about 15 frames a second', () => {
    const frames = record(10).cut(2000, 9999)
    expect(frames[0][0]).toBe(0)
    expect(frames.at(-1)[0]).toBeGreaterThan(2000)
    expect(frames.at(-1)[0]).toBeLessThan(2400)
    expect(frames.length).toBeGreaterThan(25)
    expect(frames.length).toBeLessThan(40)
  })
  it('stores no face points except the nose', () => {
    expect(STORED_LANDMARKS.filter((i) => i > 0 && i < 11)).toEqual([])
    const [frame] = record(2).cut(1000, 2000)
    expect(frame.length).toBe(1 + 23)
    const pose = toLandmarks(frame)
    expect(pose.slice(1, 11).every((p) => p.visibility === 0)).toBe(true)
    expect(pose[25].x).toBeCloseTo(squatLandmarks(0.5)[25].x, 3)
  })
  it('gives nothing when the body was not tracked long enough', () => {
    expect(createRecorder().cut(2000, 100)).toBeNull()
  })
  it('zooms without changing proportions', () => {
    const frames = record(2).cut(1000, 2000)
    const ratio = (pose, aspect) => ((pose[23].x - pose[25].x) * aspect) / (pose[23].y - pose[25].y)
    const { poses, aspect } = zoomToBody(frames, 0.75)
    expect(ratio(poses[0], aspect)).toBeCloseTo(ratio(toLandmarks(frames[0]), 0.75), 4)
    const ys = poses.flat().filter((p) => p.visibility >= 0.5).map((p) => p.y)
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.75)
  })
})

describe('workouts to and from the database', () => {
  it('keeps everything', () => {
    const session = {
      id: 'a', startedAt: 1765000000000, durationMs: 61000, kcal: 5.5, exerciseId: 'plank', view: 'side', loadKg: null, holdMs: 30000, formScore: 81.5,
      repSource: 'auto', repLog: [{ score: 80, faults: ['sag'], metrics: {}, label: null }], sets: [{ reps: 3 }, { reps: 5 }],
    }
    const { started_at, duration_ms, kcal, id, exercises: [{ sets, ...exercise }] } = toWorkout(session)
    const row = { id, started_at, duration_ms, kcal: String(kcal), workout_exercises: [{ ...exercise, form_score: '81.5', workout_sets: sets.map((s, i) => ({ ...s, set_number: i + 1 })).reverse() }] }
    expect(toSession(row)).toEqual(session)
  })
})
