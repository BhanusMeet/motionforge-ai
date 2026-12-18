import { useLocation } from 'react-router'
import { useSharing } from '../../hooks/useStore.js'
import { plural } from '../../utils/format.js'

/** What happened to the recording of the workout that was just saved. */
export function ShareStatus() {
  const { state, count } = useSharing()
  const learned = useLocation().state?.learned
  if (state === 'idle' && !learned) return null
  return (
    <p role="status" className="mb-6 rounded-lg bg-panel px-4 py-3">
      {learned > 0 && `Learned from ${plural(learned, 'rep')} for your next workout. The recording is deleted. `}
      {state === 'sending' && `Sharing ${plural(count, 'movement sample')}. Keep the app open.`}
      {state === 'done' && `${plural(count, 'movement sample')} shared. Thank you.`}
      {state === 'failed' && `Only ${plural(count, 'movement sample')} could be shared. Your workout itself is saved.`}
    </p>
  )
}
