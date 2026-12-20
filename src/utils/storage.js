import { createValue, readLocal, writeLocal } from '../lib/store.js'

/** Settings of this device, and workouts saved here before accounts existed. */
const SETTINGS_KEY = 'motionforge.settings.v1'
const OLD_SESSIONS_KEY = 'motionforge.sessions.v1'
const OLD_PEOPLE_KEY = 'motionforge.people.v1'

export const DEFAULT_SETTINGS = {
  cameraId: '', // '' = let the browser choose
  mirror: true,
  model: 'full', // 'full' | 'lite'
  showAngles: true,
  guide: 'auto', // 'auto' = beginners always, others after mistakes | 'always' | 'mistakes'
  voice: true,
  sound: true,
  countdown: 5,
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const readSettings = () => {
  const saved = readLocal(SETTINGS_KEY, {})
  return { ...DEFAULT_SETTINGS, ...(isObject(saved) && saved) }
}
export const settings = createValue(readSettings())
export function updateSettings(patch) {
  settings.patch(patch)
  writeLocal(SETTINGS_KEY, settings.get())
}
window.addEventListener('storage', (e) => e.key === SETTINGS_KEY && settings.set(readSettings())) // another tab

/** A random UUID. crypto.randomUUID is missing on plain http pages, such as a phone on the dev server. */
export function newId() {
  if (crypto.randomUUID) return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
}

const isSession = (s) =>
  isObject(s) && typeof s.id === 'string' && typeof s.exerciseId === 'string' &&
  Number.isFinite(s.startedAt) && Number.isFinite(s.durationMs) &&
  Array.isArray(s.sets) && s.sets.every((set) => Number.isFinite(set?.reps))
const readOld = () => {
  const list = readLocal(OLD_SESSIONS_KEY, [])
  return Array.isArray(list) ? list.filter(isSession) : []
}
const ownerOf = (s) => s.personId ?? 'default'

/** Workouts from before accounts, per person who trained on this device: [{ personId, name, sessions }]. */
export function getOldWorkouts() {
  const people = readLocal(OLD_PEOPLE_KEY, null)?.list ?? []
  const groups = new Map()
  for (const s of readOld()) groups.set(ownerOf(s), [...(groups.get(ownerOf(s)) ?? []), s])
  return [...groups].map(([personId, sessions]) => ({ personId, name: people.find((p) => p.id === personId)?.name ?? 'Me', sessions }))
}
export const removeOldWorkouts = (personId) => writeLocal(OLD_SESSIONS_KEY, readOld().filter((s) => ownerOf(s) !== personId))
