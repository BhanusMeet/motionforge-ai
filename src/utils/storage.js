/**
 * Saved workouts and settings. Everything stays in this browser's LocalStorage.
 * Only this file touches LocalStorage, so an Android build can swap it for native storage.
 */

const SESSIONS_KEY = 'motionforge.sessions.v1'
const PEOPLE_KEY = 'motionforge.people.v1'
const SETTINGS_KEY = 'motionforge.settings.v1'

export const DEFAULT_SETTINGS = {
  cameraId: '', // '' = let the browser choose
  mirror: true,
  model: 'full', // 'full' | 'lite'
  showAngles: true,
  voice: true,
  sound: true,
  countdown: 5,
}

function createStore(key, fallback, isValid) {
  let value = fallback
  let loaded = false
  const listeners = new Set()

  const read = () => {
    try {
      const parsed = JSON.parse(localStorage.getItem(key))
      return isValid(parsed) ? parsed : fallback
    } catch {
      return fallback
    }
  }

  return {
    get() {
      if (!loaded) {
        value = read()
        loaded = true
      }
      return value
    },
    /** Returns false when the browser refused to save (storage full or blocked). */
    set(next) {
      value = next
      loaded = true
      let saved = true
      try {
        localStorage.setItem(key, JSON.stringify(next))
      } catch {
        saved = false
      }
      listeners.forEach((fn) => fn())
      return saved
    },
    subscribe(fn) {
      const onStorage = (e) => {
        if (e.key !== key && e.key !== null) return
        value = read()
        fn()
      }
      listeners.add(fn)
      window.addEventListener('storage', onStorage) // changes made in another tab
      return () => {
        listeners.delete(fn)
        window.removeEventListener('storage', onStorage)
      }
    },
  }
}

const isSession = (s) =>
  s != null && typeof s === 'object' && typeof s.id === 'string' && typeof s.exerciseId === 'string' &&
  Number.isFinite(s.startedAt) && Number.isFinite(s.durationMs) &&
  Array.isArray(s.sets) && s.sets.every((set) => Number.isFinite(set?.reps))

/**
 * Session: { id, exerciseId, startedAt, durationMs, sets: [{ reps }], repSource, formScore }
 * repSource: 'auto' when the camera counted, else 'manual'.
 * formScore: average rep score, 0-100, or null when form wasn't analyzed.
 * personId: whose workout it is. loadKg: weight lifted. kcal: estimate. Each may be missing or null.
 * repLog: [{ score, faults, metrics, label }] for reps the camera counted. label is the person's own
 * verdict, 'right' | 'wrong', or null when they didn't correct the app.
 */
export const sessionStore = createStore(SESSIONS_KEY, [], (v) => Array.isArray(v) && v.every(isSession))
export const addSession = (session) => sessionStore.set([session, ...sessionStore.get()])
export const deleteSession = (id) => sessionStore.set(sessionStore.get().filter((s) => s.id !== id))

/** Person: { id, name, weightKg, heightCm, level }. Weight and height are null until entered. */
const FIRST_PERSON = { id: 'default', name: 'Me', weightKg: null, heightCm: null, level: 'intermediate' }
export const peopleStore = createStore(
  PEOPLE_KEY, { activeId: 'default', list: [FIRST_PERSON] },
  (v) => Array.isArray(v?.list) && v.list.length > 0 && v.list.every((p) => typeof p?.id === 'string' && typeof p.name === 'string'),
)
export const activePerson = ({ activeId, list }) => list.find((p) => p.id === activeId) ?? list[0]
export const selectPerson = (activeId) => peopleStore.set({ ...peopleStore.get(), activeId })
export const updatePerson = (id, patch) => {
  const people = peopleStore.get()
  return peopleStore.set({ ...people, list: people.list.map((p) => (p.id === id ? { ...p, ...patch } : p)) })
}
export const addPerson = (name) => {
  const person = { ...FIRST_PERSON, id: newId(), name }
  return peopleStore.set({ activeId: person.id, list: [...peopleStore.get().list, person] })
}
/** Workouts saved before profiles existed belong to the first person. */
export const belongsTo = (session, personId) => (session.personId ?? 'default') === personId
export const deleteWorkoutsOf = (personId) => sessionStore.set(sessionStore.get().filter((s) => !belongsTo(s, personId)))

/** randomUUID is missing on plain http pages. */
export const newId = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`

const settingsStore = createStore(
  SETTINGS_KEY, {}, (v) => v !== null && typeof v === 'object' && !Array.isArray(v),
)
let merged = { from: null, value: DEFAULT_SETTINGS }
export const getSettings = () => {
  const saved = settingsStore.get()
  // Same object back until something changes, as useSyncExternalStore requires.
  if (merged.from !== saved) merged = { from: saved, value: { ...DEFAULT_SETTINGS, ...saved } }
  return merged.value
}
export const updateSettings = (patch) => settingsStore.set({ ...settingsStore.get(), ...patch })
export const subscribeSettings = settingsStore.subscribe
