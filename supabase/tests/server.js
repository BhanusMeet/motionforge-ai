import { createHmac, randomUUID, scryptSync } from 'node:crypto'
import { createServer } from 'node:http'
import { createDatabase, queryAs } from './database.js'

/**
 * TEST ONLY. A stand-in for a Supabase project on this computer, for trying the app without Docker.
 * The database, migrations and access rules are the real ones. Sign-in and the REST layer are small
 * imitations covering just what the app uses. Emails aren't sent: read them at /test/mail.
 *
 * Run: node supabase/tests/server.js
 */
const PORT = 54321
const SECRET = randomUUID()
const db = await createDatabase()
const users = new Map() // email -> { id, email, salt, hash, confirmed }
const refreshTokens = new Map()
const linkTokens = new Map()
const mail = []

const hash = (password, salt) => scryptSync(password, salt, 32).toString('hex')
const base64 = (v) => Buffer.from(JSON.stringify(v)).toString('base64url')
const sign = (body) => createHmac('sha256', SECRET).update(body).digest('base64url')
const byId = (id) => [...users.values()].find((u) => u.id === id)
const publicUser = (u) => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, email_confirmed_at: u.confirmed, app_metadata: {}, user_metadata: {}, created_at: u.createdAt, identities: [] })

function newSession(user) {
  const exp = Math.floor(Date.now() / 1000) + 3600
  const body = `${base64({ alg: 'HS256', typ: 'JWT' })}.${base64({ sub: user.id, role: 'authenticated', aud: 'authenticated', email: user.email, exp })}`
  const refresh = randomUUID()
  refreshTokens.set(refresh, user.id)
  return { access_token: `${body}.${sign(body)}`, refresh_token: refresh, token_type: 'bearer', expires_in: 3600, expires_at: exp, user: publicUser(user) }
}
function userIdOf(req) {
  const [head, body, signature] = (req.headers.authorization ?? '').replace('Bearer ', '').split('.')
  if (!signature || sign(`${head}.${body}`) !== signature) return null
  const { sub, exp } = JSON.parse(Buffer.from(body, 'base64url'))
  return exp * 1000 > Date.now() ? sub : null
}
function sendLink(user, type, redirectTo) {
  const token = randomUUID()
  linkTokens.set(token, { id: user.id, type })
  mail.unshift({ to: user.email, type, link: `http://localhost:${PORT}/auth/v1/verify?token=${token}&redirect_to=${encodeURIComponent(redirectTo)}` })
}
const fail = (status, code, message = code) => ({ status, body: { code, error_code: code, msg: message, message } })

async function auth(path, req, url, body) {
  const redirectTo = url.searchParams.get('redirect_to')
  if (path === 'signup') {
    if (body.password.length < 8) return fail(422, 'weak_password')
    const known = users.get(body.email)
    if (known?.confirmed) return { body: { ...publicUser(known), id: randomUUID() } } // like Supabase, doesn't give away who has an account
    if (known) return { body: publicUser(known) }
    const salt = randomUUID()
    const user = { id: randomUUID(), email: body.email, salt, hash: hash(body.password, salt), confirmed: null, createdAt: new Date().toISOString() }
    await db.query('insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)', [user.id, user.email, body.data ?? {}])
    users.set(user.email, user)
    sendLink(user, 'signup', redirectTo)
    return { body: publicUser(user) }
  }
  if (path === 'resend' || path === 'recover') {
    const user = users.get(body.email)
    if (user) sendLink(user, path === 'recover' ? 'recovery' : 'signup', redirectTo)
    return { body: {} }
  }
  if (path === 'verify') {
    const found = linkTokens.get(url.searchParams.get('token'))
    linkTokens.delete(url.searchParams.get('token'))
    const hashPart = found ? null : 'error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'
    if (hashPart) return { status: 303, location: `${redirectTo}#${hashPart}` }
    const user = byId(found.id)
    user.confirmed ??= new Date().toISOString()
    const { user: _, ...session } = newSession(user)
    return { status: 303, location: `${redirectTo}#${new URLSearchParams({ ...session, type: found.type })}` }
  }
  if (path === 'token') {
    if (url.searchParams.get('grant_type') === 'refresh_token') {
      const user = byId(refreshTokens.get(body.refresh_token))
      return user ? { body: newSession(user) } : fail(400, 'refresh_token_not_found')
    }
    const user = users.get(body.email)
    if (!user || hash(body.password, user.salt) !== user.hash) return fail(400, 'invalid_credentials')
    return user.confirmed ? { body: newSession(user) } : fail(400, 'email_not_confirmed')
  }
  const user = byId(userIdOf(req))
  if (!user) return fail(401, 'bad_jwt')
  if (path === 'logout') return { status: 204 }
  if (path === 'user' && req.method === 'GET') return { body: publicUser(user) }
  if (path === 'user' && req.method === 'PUT') {
    if (hash(body.password, user.salt) === user.hash) return fail(422, 'same_password')
    user.hash = hash(body.password, user.salt)
    return { body: publicUser(user) }
  }
  return fail(404, 'not_found')
}

// PostgREST embeds related rows by name; here only the one shape the app asks for.
const WORKOUTS = `(select w.*, (select coalesce(json_agg(json_build_object('position', e.position, 'exercise_id', e.exercise_id,
  'camera_angle', e.camera_angle, 'load_kg', e.load_kg, 'hold_ms', e.hold_ms, 'form_score', e.form_score, 'rep_source', e.rep_source, 'rep_log', e.rep_log,
  'workout_sets', (select coalesce(json_agg(json_build_object('set_number', s.set_number, 'reps', s.reps)), '[]') from public.workout_sets s where s.workout_exercise_id = e.id))), '[]')
  from public.workout_exercises e where e.workout_id = w.id) as workout_exercises from public.workouts w) t`
const name = (v) => {
  if (!/^[a-z_]+$/.test(v)) throw Object.assign(new Error(`Unsupported name ${v}`), { code: 'PGRST100' })
  return `"${v}"`
}

async function rest(path, req, url, body) {
  const userId = userIdOf(req)
  const run = (sql, params) => queryAs(db, userId, sql, params)
  const json = (v) => (v !== null && typeof v === 'object' && !Array.isArray(v) ? JSON.stringify(v) : v)
  if (path.startsWith('rpc/')) {
    const keys = Object.keys(body ?? {})
    const call = `public.${name(path.slice(4))}(${keys.map((k, i) => `${name(k)} => $${i + 1}`).join(', ')})`
    const rows = await run(`select to_json(x) as result from (select ${call} as x) q`, keys.map((k) => json(body[k])))
    return { body: rows[0].result === '' ? null : rows[0].result }
  }
  const params = []
  const param = (v) => `$${params.push(v)}`
  const where = []
  for (const [key, value] of url.searchParams) {
    if (['select', 'order', 'offset', 'limit', 'columns', 'on_conflict'].includes(key)) continue
    const [, op, operand] = value.match(/^(\w+)\.(.*)$/)
    if (op === 'eq') where.push(`${name(key)}::text = ${param(operand)}`)
    else if (op === 'is') where.push(`${name(key)} is null`)
    else if (op === 'in') where.push(`${name(key)}::text = any(${param(operand.slice(1, -1).split(',').map((v) => v.replaceAll('"', '')))})`)
    else throw new Error(`Unsupported filter ${op}`)
  }
  const filter = where.length ? `where ${where.join(' and ')}` : ''
  const one = req.headers.accept?.includes('vnd.pgrst.object')
  const answer = (rows) => {
    if (one && rows.length !== 1) return { status: 406, body: { code: 'PGRST116', message: 'Not one row', details: `The result contains ${rows.length} rows` } }
    return { body: one ? rows[0] : rows }
  }
  if (req.method === 'POST') {
    const keys = Object.keys(body)
    const conflict = url.searchParams.get('on_conflict')?.split(',').map(name).join(', ')
    await run(`insert into public.${name(path)} (${keys.map(name).join(', ')}) values (${keys.map((k) => param(k === 'frames' ? JSON.stringify(body[k]) : json(body[k]))).join(', ')}) ${conflict ? `on conflict (${conflict}) do update set ${keys.map((k) => `${name(k)} = excluded.${name(k)}`).join(', ')}` : ''}`, params)
    return { status: 201 }
  }
  if (req.method === 'PATCH') {
    const set = Object.keys(body).map((k) => `${name(k)} = ${param(body[k])}`).join(', ')
    return answer(await run(`update public.${name(path)} set ${set} ${filter} returning *`, params))
  }
  if (req.method === 'DELETE') {
    await run(`delete from public.${name(path)} ${filter}`, params)
    return { status: 204 }
  }
  const from = path === 'workouts' ? WORKOUTS : `public.${name(path)} t`
  const order = url.searchParams.get('order')?.split(',').map((o) => `${name(o.split('.')[0])} ${o.endsWith('.desc') ? 'desc' : 'asc'}`).join(', ')
  const offset = Number(url.searchParams.get('offset') ?? 0)
  const rows = await run(`select * from ${from} ${filter} ${order ? `order by ${order}` : ''} limit ${Number(url.searchParams.get('limit') ?? 1000)} offset ${offset}`, params)
  const [{ count }] = await run(`select count(*)::int as count from ${from} ${filter}`, params)
  return { ...answer(rows), headers: { 'content-range': `${rows.length ? `${offset}-${offset + rows.length - 1}` : '*'}/${count}` } }
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`)
  const send = ({ status = 200, body, location, headers }) => {
    res.writeHead(status, {
      'access-control-allow-origin': '*', 'access-control-allow-headers': req.headers['access-control-request-headers'] ?? '*', 'access-control-allow-methods': '*',
      'access-control-expose-headers': '*', 'content-type': 'application/json', ...headers, ...(location && { location }),
    })
    res.end(body === undefined || req.method === 'HEAD' ? undefined : JSON.stringify(body))
  }
  if (req.method === 'OPTIONS') return send({})
  try {
    let text = ''
    for await (const chunk of req) text += chunk
    const body = text ? JSON.parse(text) : null
    const [, part, , ...rest_] = url.pathname.split('/')
    const path = rest_.join('/')
    if (url.pathname === '/test/mail') return send({ body: mail })
    if (url.pathname === '/test/make-admin') {
      await db.query('insert into private.admins (user_id) select id from auth.users where email = $1', [body.email])
      return send({ body: {} })
    }
    if (url.pathname === '/test/samples') { // reviewed (or waiting) samples from people who agreed: [{ person, exercise, angle, aspect, frames, faults, verdict, errors }]
      const consents = new Map()
      for (const r of body) {
        if (!consents.has(r.person)) {
          const { rows: [u] } = await db.query('insert into auth.users (email) values ($1) returning id', [`${randomUUID()}@example.test`])
          const { rows: [c] } = await db.query("insert into data_consent (user_id, participant_id, consent_version) values ($1, gen_random_uuid(), 'test') returning id", [u.id])
          consents.set(r.person, { user: u.id, consent: c.id })
        }
        const { user, consent } = consents.get(r.person)
        await queryAs(db, user, 'insert into movement_samples (consent_id, exercise_id, camera_angle, captured_at, aspect, frames, mean_visibility, app_verdict) values ($1, $2, $3, now(), $4, $5, 0.9, $6)',
          [consent, r.exercise, r.angle, r.aspect, JSON.stringify(r.frames), JSON.stringify({ faults: r.faults })])
        if (!r.verdict) continue
        const { rows: [s] } = await db.query("update movement_samples set label_status = 'approved', dataset_version_id = (select id from dataset_versions where status = 'open') where consent_id = $1 and label_status = 'unreviewed' returning id", [consent])
        await db.query("insert into movement_labels (sample_id, verdict, errors, decision) values ($1, $2, $3, 'approved')", [s.id, r.verdict, r.errors])
      }
      return send({ body: {} })
    }
    send(part === 'auth' ? await auth(path, req, url, body) : await rest(path, req, url, body))
  } catch (error) {
    send({ status: error.code === '42501' ? 403 : 400, body: { code: error.code ?? 'XX000', message: error.message } })
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Test project at http://localhost:${PORT}`))
