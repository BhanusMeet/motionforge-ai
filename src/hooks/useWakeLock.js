import { useEffect } from 'react'

/** Keeps the screen on while `active`, where the browser supports it. */
export function useWakeLock(active) {
  useEffect(() => {
    if (!active || !navigator.wakeLock) return
    let lock = null
    let done = false
    const acquire = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const next = await navigator.wakeLock.request('screen')
        if (done) next.release()
        else lock = next
      } catch {
        // Refused, for example on low battery. The workout still works.
      }
    }
    acquire()
    document.addEventListener('visibilitychange', acquire) // the browser drops the lock when hidden
    return () => {
      done = true
      document.removeEventListener('visibilitychange', acquire)
      lock?.release()
    }
  }, [active])
}
