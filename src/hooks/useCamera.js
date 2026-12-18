import { useCallback, useEffect, useState } from 'react'

const ERRORS = {
  insecure: {
    title: 'Camera needs a secure address',
    help: 'Browsers only allow the camera on https:// pages or on localhost. Open the app from one of those.',
  },
  denied: {
    title: 'Camera access is blocked',
    help: 'Open the site permissions next to the address bar, allow the camera, then try again.',
  },
  missing: {
    title: 'No camera found',
    help: 'Connect a webcam, or turn on the one built into your device, then try again.',
  },
  busy: {
    title: 'The camera is being used elsewhere',
    help: 'Close other apps or tabs that use the camera, such as video calls, then try again.',
  },
  lost: {
    title: 'The camera disconnected',
    help: 'Check the cable or the camera switch on your device, then try again.',
  },
  unknown: {
    title: 'The camera did not start',
    help: 'Try again. If it keeps failing, choose a different camera in Settings.',
  },
}

const CODES = {
  NotAllowedError: 'denied', SecurityError: 'denied',
  NotFoundError: 'missing', OverconstrainedError: 'missing',
  NotReadableError: 'busy', AbortError: 'busy',
}

async function openStream(deviceId) {
  const size = { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }
  const open = (video) => navigator.mediaDevices.getUserMedia({ video, audio: false })
  if (!deviceId) return open({ ...size, facingMode: 'user' })
  try {
    return await open({ ...size, deviceId: { exact: deviceId } })
  } catch (error) {
    // The saved camera may have been unplugged since; use any other one.
    if (error.name !== 'OverconstrainedError' && error.name !== 'NotFoundError') throw error
    return open({ ...size, facingMode: 'user' })
  }
}

/**
 * Plays the camera in `videoRef` while mounted and enabled, and turns it off afterwards.
 * status: 'off' | 'requesting' | 'live' | 'error'
 */
export function useCamera(videoRef, { deviceId = '', enabled = true } = {}) {
  const [state, setState] = useState({ status: 'requesting', error: null, devices: [], activeId: '', aspect: 16 / 9 })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    let stream = null
    const video = videoRef.current
    const fail = (code) => setState((s) => ({ ...s, status: 'error', error: ERRORS[code] }))

    // Also fires when a phone is rotated and the picture changes shape.
    const onResize = () => {
      if (video.videoWidth) setState((s) => ({ ...s, aspect: video.videoWidth / video.videoHeight }))
    }
    video?.addEventListener('resize', onResize)

    async function start() {
      setState((s) => ({ ...s, status: 'requesting', error: null }))
      if (!navigator.mediaDevices?.getUserMedia) return fail('insecure')
      try {
        const opened = await openStream(deviceId)
        if (cancelled) return opened.getTracks().forEach((t) => t.stop())
        stream = opened
        const [track] = stream.getVideoTracks()
        track.addEventListener('ended', () => !cancelled && fail('lost'))
        video.srcObject = stream
        await video.play()
        // Camera names are only readable once permission is granted.
        const all = await navigator.mediaDevices.enumerateDevices()
        if (cancelled) return
        setState({
          aspect: video.videoWidth / video.videoHeight || 16 / 9,
          status: 'live',
          error: null,
          devices: all.filter((d) => d.kind === 'videoinput'),
          activeId: track.getSettings().deviceId ?? '',
        })
      } catch (error) {
        if (cancelled) return
        console.error('Camera failed to start', error)
        fail(CODES[error.name] ?? 'unknown')
      }
    }
    start()

    return () => {
      cancelled = true
      video?.removeEventListener('resize', onResize)
      stream?.getTracks().forEach((t) => t.stop())
      if (video) video.srcObject = null
    }
  }, [videoRef, deviceId, enabled, attempt])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  return { ...state, status: enabled ? state.status : 'off', retry }
}
