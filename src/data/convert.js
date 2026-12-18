/** Between a finished session in the app and the database's workout, exercise and set rows. */
export const toWorkout = (s) => ({
  id: s.id,
  started_at: new Date(s.startedAt).toISOString(),
  duration_ms: Math.round(s.durationMs),
  kcal: s.kcal ?? null,
  exercises: [{
    exercise_id: s.exerciseId, camera_angle: s.view ?? null, load_kg: s.loadKg ?? null, hold_ms: s.holdMs ?? null,
    form_score: s.formScore ?? null, rep_source: s.repSource ?? 'auto', rep_log: s.repLog ?? [], sets: s.sets.map(({ reps }) => ({ reps })),
  }],
})

const number = (v) => (v === null || v === undefined ? null : Number(v)) // numeric columns can arrive as text

export function toSession(row) {
  const [e] = row.workout_exercises
  return {
    id: row.id,
    startedAt: new Date(row.started_at).getTime(),
    durationMs: row.duration_ms,
    kcal: number(row.kcal),
    exerciseId: e?.exercise_id ?? 'unknown',
    view: e?.camera_angle ?? null,
    loadKg: number(e?.load_kg),
    holdMs: e?.hold_ms ?? null,
    formScore: number(e?.form_score),
    repSource: e?.rep_source ?? 'auto',
    repLog: e?.rep_log ?? [],
    sets: [...(e?.workout_sets ?? [])].sort((a, b) => a.set_number - b.set_number).map(({ reps }) => ({ reps })),
  }
}
