import { beforeAll, describe, expect, it } from 'vitest'
import { createDatabase, queryAs } from './database.js'

let db
const id = {}
const as = (who, sql, params) => queryAs(db, who && id[who], sql, params)
const DENIED = /permission denied|row-level security/

const workoutOf = (workoutId) => JSON.stringify({
  id: workoutId, started_at: '2026-12-18T10:00:00Z', duration_ms: 60000, kcal: 5,
  exercises: [{ exercise_id: 'squat', camera_angle: 'side', form_score: 90, rep_log: [{ score: 90, faults: [] }], sets: [{ reps: 10 }, { reps: 8 }] }],
})
const frames = (seed) => JSON.stringify(Array.from({ length: 10 }, (_, i) => [i * 66, [seed, 0.5, 0, 0.9]]))
const contribute = (who, consentId, seed = Math.random()) => as(who,
  `insert into movement_samples (consent_id, exercise_id, camera_angle, captured_at, aspect, frames, mean_visibility) values ($1, 'squat', 'side', now(), 1.7, $2, 0.9)`,
  [consentId, frames(seed)])
const consent = async (who) => (await as(who, "select * from grant_data_consent('2026-12')"))[0]
const review = (who, sample, verdict, errors, decision) => as(who, 'select review_sample($1, $2, $3, $4)', [sample, verdict, errors, decision])

beforeAll(async () => {
  db = await createDatabase()
  for (const who of ['ana', 'ben', 'admin']) {
    const { rows } = await db.query(`insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`, [`${who}@test.local`, JSON.stringify({ display_name: ` ${who} ` })])
    id[who] = rows[0].id
    await as(who, 'update profiles set age = 30')
  }
  await db.query('insert into private.admins (user_id) values ($1)', [id.admin])
})

describe('signed out', () => {
  it.each(['profiles', 'workouts', 'workout_exercises', 'workout_sets', 'data_consent', 'movement_samples', 'movement_labels', 'dataset_versions', 'model_versions', 'training_samples', 'personal_models'])(
    'cannot read %s', async (table) => {
      await expect(as(null, `select * from ${table}`)).rejects.toThrow(DENIED)
    })
  it.each(["grant_data_consent('x')", 'withdraw_data_consent()', 'delete_contributed_data()', 'delete_my_account()', 'am_i_admin()', "save_workout('{}')", "freeze_dataset('x')"])(
    'cannot call %s', async (call) => {
      await expect(as(null, `select ${call}`)).rejects.toThrow(DENIED)
    })
})

describe('profiles', () => {
  it('are created at sign-up, from the display name', async () => {
    expect(await as('ana', 'select display_name from profiles')).toEqual([{ display_name: 'ana' }])
  })
  it('can only be changed by their owner', async () => {
    await as('ben', "update profiles set display_name = 'hacked'")
    expect(await as('ana', 'select display_name from profiles')).toEqual([{ display_name: 'ana' }])
    await as('ben', "update profiles set display_name = 'ben'")
  })
  it.each(['age = 5', 'height_cm = 20', 'weight_kg = 900', "experience = 'god'", "display_name = '  '"])('reject %s', async (change) => {
    await expect(as('ana', `update profiles set ${change}`)).rejects.toThrow(/check constraint/)
  })
  it('do not let anyone take over another id', async () => {
    await expect(as('ana', 'update profiles set id = $1', [id.ben])).rejects.toThrow(DENIED)
  })
})

describe('workouts', () => {
  const mine = '11111111-1111-4111-8111-111111111111'
  it('are saved whole, and only once', async () => {
    await as('ana', 'select save_workout($1)', [workoutOf(mine)])
    await as('ana', 'select save_workout($1)', [workoutOf(mine)])
    expect(await as('ana', 'select reps from workout_sets order by set_number')).toEqual([{ reps: 10 }, { reps: 8 }])
  })
  it('are invisible to others, admins included', async () => {
    for (const who of ['ben', 'admin']) {
      for (const table of ['workouts', 'workout_exercises', 'workout_sets']) expect(await as(who, `select * from ${table}`)).toEqual([])
    }
  })
  it('cannot be saved for, added to, or deleted by someone else', async () => {
    await expect(as('ben', 'insert into workouts (id, user_id, started_at, duration_ms) values (gen_random_uuid(), $1, now(), 1)', [id.ana])).rejects.toThrow(DENIED)
    await expect(as('ben', "insert into workout_exercises (workout_id, exercise_id, position) values ($1, 'squat', 2)", [mine])).rejects.toThrow(DENIED)
    await as('ben', 'delete from workouts')
    expect(await as('ana', 'select id from workouts')).toHaveLength(1)
  })
  it('leave nothing behind when part of one is invalid', async () => {
    const bad = JSON.parse(workoutOf('22222222-2222-4222-8222-222222222222'))
    bad.exercises[0].sets = [{ reps: -4 }]
    await expect(as('ana', 'select save_workout($1)', [JSON.stringify(bad)])).rejects.toThrow()
    expect(await as('ana', 'select id from workouts')).toHaveLength(1)
  })
})

describe('consent and contributions', () => {
  it('is off until given', async () => {
    expect(await as('ana', 'select * from data_consent')).toEqual([])
  })
  it('is refused to minors', async () => {
    await as('ben', 'update profiles set age = 17')
    await expect(consent('ben')).rejects.toThrow(/Only adults/)
    await as('ben', 'update profiles set age = 30')
  })
  it('cannot be written directly or borrowed from someone else', async () => {
    await expect(as('ana', "insert into data_consent (user_id, participant_id, consent_version) values (auth.uid(), gen_random_uuid(), 'x')")).rejects.toThrow(DENIED)
    const { id: anas } = await consent('ana')
    await expect(contribute('ben', anas)).rejects.toThrow(/No active consent/)
  })
  it('lets people contribute, but not label, approve, or pick an identity', async () => {
    const { id: mine, participant_id } = await consent('ana')
    await contribute('ana', mine, 0.1)
    expect(await as('ana', 'select participant_id, label_status from movement_samples')).toEqual([{ participant_id, label_status: 'unreviewed' }])
    await expect(as('ana', "update movement_samples set label_status = 'approved'")).rejects.toThrow(DENIED)
    await expect(as('ana', `insert into movement_samples (consent_id, exercise_id, camera_angle, captured_at, aspect, frames, mean_visibility, label_status) values ($1, 'squat', 'side', now(), 1.7, $2, 0.9, 'approved')`, [mine, frames(5)])).rejects.toThrow(DENIED)
  })
  it('rejects an exact duplicate', async () => {
    await expect(contribute('ana', (await consent('ana')).id, 0.1)).rejects.toThrow(/duplicate key/)
  })
  it("hides samples from other users, and the person's identity from admins", async () => {
    expect(await as('ben', 'select * from movement_samples')).toEqual([])
    expect(await as('admin', 'select * from movement_samples')).toHaveLength(1)
    expect(await as('admin', 'select * from data_consent')).toEqual([])
    expect(await as('admin', 'select id from profiles')).toEqual([{ id: id.admin }])
  })
})

describe('review', () => {
  const sampleOf = async () => (await as('admin', 'select id from movement_samples order by created_at'))[0].id
  it('is for admins only', async () => {
    expect((await as('ana', 'select am_i_admin() as yes'))[0].yes).toBe(false)
    expect((await as('admin', 'select am_i_admin() as yes'))[0].yes).toBe(true)
    await expect(review('ana', await sampleOf(), 'correct', [], 'approved')).rejects.toThrow(/Administrators only/)
    await expect(as('ana', "select freeze_dataset('v9')")).rejects.toThrow(/Administrators only/)
    await expect(as('ana', 'insert into private.admins (user_id) values (auth.uid())')).rejects.toThrow(DENIED)
    for (const table of ['movement_labels', 'dataset_versions', 'model_versions', 'training_samples']) expect(await as('ana', `select * from ${table}`)).toEqual([])
  })
  it('keeps unreviewed samples out of training data', async () => {
    expect(await as('admin', 'select * from training_samples')).toEqual([])
  })
  it('only approves clear verdicts', async () => {
    const sample = await sampleOf()
    await expect(review('admin', sample, 'uncertain', [], 'approved')).rejects.toThrow(/cannot be approved/)
    await expect(review('admin', sample, 'incorrect', [], 'approved')).rejects.toThrow(/at least one form error/)
    await review('admin', sample, 'uncertain', [], 'uncertain')
    expect(await as('admin', 'select * from training_samples')).toEqual([])
    await review('admin', sample, 'incorrect', ['lean'], 'approved')
    const [row] = await as('admin', 'select dataset, verdict, errors, split from training_samples')
    expect(row).toMatchObject({ dataset: 'v1', verdict: 'incorrect', errors: ['lean'] })
    expect(['train', 'validation', 'test']).toContain(row.split)
  })
  it('puts every sample of one person in the same split', async () => {
    const { id: mine } = await consent('ana')
    for (const seed of [1, 2, 3]) await contribute('ana', mine, seed)
    for (const { id: sample } of await as('admin', "select id from movement_samples where label_status = 'unreviewed'")) await review('admin', sample, 'correct', [], 'approved')
    const rows = await as('admin', 'select split from training_samples')
    expect(rows).toHaveLength(4)
    expect(new Set(rows.map((r) => r.split)).size).toBe(1)
  })
  it('locks samples in a frozen dataset', async () => {
    await as('admin', "select freeze_dataset('v2')")
    await expect(review('admin', await sampleOf(), 'correct', [], 'approved')).rejects.toThrow(/frozen/)
    expect(await as('admin', 'select name, status from dataset_versions order by name')).toEqual([{ name: 'v1', status: 'frozen' }, { name: 'v2', status: 'open' }])
    await expect(as('admin', "select freeze_dataset('v3')")).rejects.toThrow(/no approved samples/)
  })
  it('cannot deploy a model that was never validated', async () => {
    await expect(db.query("insert into model_versions (exercise_id, camera_angle, weights, version, dataset_version_id, status) select 'squat', 'side', '{}', '1', id, 'deployed' from dataset_versions limit 1")).rejects.toThrow(/check constraint/)
  })
})

describe('form models', () => {
  const save = (who, metrics) => as(who, "select * from save_model('squat', 'side', '{}', $1)", [JSON.stringify(metrics)])
  const good = { accuracy: 0.95, rules: 0.7 }
  it('are for admins only', async () => {
    await expect(save('ana', good)).rejects.toThrow(/Administrators only/)
    await expect(as('ana', 'select use_model($1)', [id.ana])).rejects.toThrow(/Administrators only/)
    await expect(as('ana', 'select stop_model($1)', [id.ana])).rejects.toThrow(/Administrators only/)
    await expect(save(null, good)).rejects.toThrow(DENIED)
  })
  it('cannot be used with too little data, whatever the browser claims', async () => {
    const [model] = await save('admin', { ...good, people: 999, right: 999, wrong: 999 })
    expect(model.status).toBe('candidate')
    await expect(as('admin', 'select use_model($1)', [model.id])).rejects.toThrow(/passed its test/)
    expect(await as('ana', 'select id from model_versions')).toEqual([])
  })
  it('reach everyone once they passed and were switched on', async () => {
    // 10 people with 5 right and 5 wrong reps each.
    await db.query(`insert into auth.users (email) select 'p' || i || '@test.local' from generate_series(1, 10) i`)
    await db.query(`insert into data_consent (user_id, participant_id, consent_version) select id, gen_random_uuid(), 'x' from auth.users where email like 'p%@test.local'`)
    await db.query('alter table movement_samples disable trigger prepare_sample')
    await db.query(`insert into movement_samples (consent_id, participant_id, exercise_id, camera_angle, captured_at, aspect, frames, frames_hash, mean_visibility, label_status, dataset_version_id)
      select c.id, c.participant_id, 'squat', 'side', now(), 1, '[0,0,0,0,0]', i::text, 0.9, 'approved', (select id from dataset_versions where status = 'open')
      from data_consent c join auth.users u on u.id = c.user_id and u.email like 'p%@test.local', generate_series(1, 10) i`)
    await db.query('alter table movement_samples enable trigger prepare_sample')
    await db.query(`insert into movement_labels (sample_id, verdict, errors, decision)
      select id, case when frames_hash::int % 2 = 0 then 'correct' else 'incorrect' end, '{}', 'approved' from movement_samples where frames = '[0,0,0,0,0]'`)

    expect((await save('admin', { accuracy: 0.79, rules: 0.5 }))[0].status).toBe('candidate')
    expect((await save('admin', { accuracy: 0.9, rules: 0.89 }))[0].status).toBe('candidate')
    expect((await save('admin', {}))[0].status).toBe('candidate')
    const [first] = await save('admin', good)
    expect(first.status).toBe('validated')
    await as('admin', 'select use_model($1)', [first.id])
    expect(await as('ana', 'select id from model_versions')).toEqual([{ id: first.id }])

    const [second] = await save('admin', good) // training again leaves the one in use alone
    expect(second.compared_with).toBe(first.id)
    expect(await as('ana', 'select id from model_versions')).toEqual([{ id: first.id }])
    await as('admin', 'select use_model($1)', [second.id])
    expect(await as('ana', 'select id from model_versions')).toEqual([{ id: second.id }])
    await as('admin', 'select stop_model($1)', [second.id])
    expect(await as('ana', 'select id from model_versions')).toEqual([])
    await db.query(`delete from auth.users where email like 'p%@test.local'`)
  })
  it('cannot be written directly', async () => {
    await expect(as('admin', "update model_versions set status = 'deployed'")).rejects.toThrow(DENIED)
  })
})

describe('learning, then deleting', () => {
  const insert = (who, owner) => as(who, "insert into personal_models (user_id, exercise_id, camera_angle, model) values ($1, 'squat', 'side', '{}')", [id[owner]])
  it('keeps personal models private, also from admins', async () => {
    await insert('ana', 'ana')
    await expect(insert('ben', 'ana')).rejects.toThrow(DENIED)
    for (const who of ['ben', 'admin']) {
      expect(await as(who, 'select * from personal_models')).toEqual([])
      await as(who, 'delete from personal_models')
    }
    expect(await as('ana', 'select exercise_id from personal_models')).toEqual([{ exercise_id: 'squat' }])
  })
  it('deletes recordings of approved samples only, and keeps what training needs', async () => {
    const numbers = JSON.stringify({ version: 1, numbers: Array(20).fill(0.5) })
    const { id: mine } = await consent('ana')
    await contribute('ana', mine)
    const all = await as('admin', 'select id, label_status from movement_samples where frames is not null')
    const payload = JSON.stringify(Object.fromEntries(all.map((r) => [r.id, JSON.parse(numbers)])))
    await expect(as('ana', 'select delete_trained_recordings($1)', [payload])).rejects.toThrow(/Administrators only/)
    const approved = all.filter((r) => r.label_status === 'approved').length
    expect(approved).toBeGreaterThan(0)
    expect(await as('admin', 'select delete_trained_recordings($1) as n', [payload])).toEqual([{ n: approved }])
    const after = await as('admin', 'select label_status, frames is null as gone, features is not null as kept from movement_samples')
    expect(after.every((r) => r.gone === (r.label_status === 'approved') && r.kept === r.gone)).toBe(true)
    expect(await as('admin', 'select id from training_samples where features is null')).toEqual([])
  })
})

describe('leaving', () => {
  it('withdrawing hides samples from admins and training, and stops new ones', async () => {
    const before = await consent('ana')
    await as('ana', 'select withdraw_data_consent()')
    expect(await as('admin', 'select * from movement_samples')).toEqual([])
    expect(await as('admin', 'select * from training_samples')).toEqual([])
    await expect(contribute('ana', before.id)).rejects.toThrow(/No active consent/)
    const again = await consent('ana')
    expect(again.id).not.toBe(before.id)
    expect(again.participant_id).toBe(before.participant_id)
  })
  it("deletes only the person's own samples", async () => {
    await contribute('ben', (await consent('ben')).id, 9)
    expect((await as('ana', 'select delete_contributed_data() as n'))[0].n).toBe(5)
    expect((await db.query('select * from movement_samples')).rows).toHaveLength(1)
    expect((await db.query('select * from movement_labels')).rows).toHaveLength(0)
  })
  it('deleting an account removes everything of that person and nothing else', async () => {
    await as('ben', 'select delete_my_account()')
    expect((await db.query('select id from auth.users')).rows).toHaveLength(2)
    expect((await db.query('select * from movement_samples')).rows).toHaveLength(0)
    expect((await db.query('select * from data_consent where user_id = $1', [id.ben])).rows).toHaveLength(0)
    expect(await as('ana', 'select id from workouts')).toHaveLength(1)
  })
})
