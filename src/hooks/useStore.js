import { useSyncExternalStore } from 'react'
import { account } from '../data/account.js'
import { training } from '../data/models.js'
import { personal } from '../data/personal.js'
import { sharing } from '../data/samples.js'
import { workouts } from '../data/workouts.js'
import { settings } from '../utils/storage.js'

const useValue = (value) => useSyncExternalStore(value.subscribe, value.get)

export const useSettings = () => useValue(settings)
export const useAccount = () => useValue(account)
/** { status, list, pending } */
export const useWorkouts = () => useValue(workouts)
export const useSessions = () => useWorkouts().list
export const useTraining = () => useValue(training)
export const usePersonal = () => useValue(personal)
export const useSharing = () => useValue(sharing)
