import { useMemo, useSyncExternalStore } from 'react'
import { activePerson, belongsTo, getSettings, peopleStore, sessionStore, subscribeSettings } from '../utils/storage.js'

export const useSettings = () => useSyncExternalStore(subscribeSettings, getSettings)

export function usePeople() {
  const people = useSyncExternalStore(peopleStore.subscribe, peopleStore.get)
  return { list: people.list, person: activePerson(people) }
}

/** Workouts of the person who is training now. */
export function useSessions() {
  const all = useSyncExternalStore(sessionStore.subscribe, sessionStore.get)
  const { person } = usePeople()
  return useMemo(() => all.filter((s) => belongsTo(s, person.id)), [all, person.id])
}
