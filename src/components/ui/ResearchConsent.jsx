import { useEffect, useState } from 'react'
import { giveConsent, withdrawConsent } from '../../data/account.js'
import { CONSENT_VERSION, countMySamples, deleteMySamples } from '../../data/samples.js'
import { useAccount } from '../../hooks/useStore.js'
import { messageOf } from '../../lib/supabase.js'
import { formatDate, plural } from '../../utils/format.js'
import { ErrorText } from './Form.jsx'
import { useAction } from '../../hooks/useAction.js'

/** Sharing movement data: off until someone turns it on, and as easy to turn off. Change CONSENT_VERSION with this text. */
export function ResearchConsent() {
  const { profile, consent } = useAccount()
  const [agreed, setAgreed] = useState(false)
  const [count, setCount] = useState(null)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let current = true
    countMySamples().then((n) => current && setCount(n)).catch(() => current && setCount(null))
    return () => {
      current = false
    }
  }, [consent])

  const [start, starting] = useAction(async () => {
    await giveConsent(CONSENT_VERSION)
    setAgreed(false)
    setNotice('')
  }, messageOf)
  const [stop, stopping] = useAction(async () => {
    await withdrawConsent()
    setNotice('Sharing is off. What you shared before is no longer used. You can also delete it.')
  }, messageOf)
  const [remove, removing] = useAction(async () => {
    if (!window.confirm('Delete all the movement data you shared? This cannot be undone.')) return
    const removed = await deleteMySamples()
    setCount(0)
    setNotice(`${plural(removed, 'sample')} deleted.`)
  }, messageOf)

  return (
    <section id="research" className="mb-10 scroll-mt-6">
      <h2 className="text-xl font-semibold">Help improve MotionForge</h2>
      <p className="mt-2 text-mute">
        {consent
          ? `You share movement data since ${formatDate(consent.granted_at)}. Each workout asks before anything is sent.`
          : "Sharing is off. The app works the same either way."}
      </p>

      <details className="mt-4 rounded-lg bg-panel px-4 py-3" open={!consent}>
        <summary className="cursor-pointer font-medium">What is shared, and how it is used</summary>
        <div className="mt-3 grid gap-5 text-mute sm:grid-cols-2">
          <div>
            <h3 className="font-medium text-white">Shared for each rep</h3>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              <li>Positions of 23 body points and how clearly each was seen</li>
              <li>The exercise, camera angle and time</li>
              <li>What the app concluded, and your correction</li>
              <li>A random number that stands for you</li>
            </ul>
          </div>
          <div>
            <h3 className="font-medium text-white">Never shared</h3>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              <li>Video or pictures</li>
              <li>Points on your face, other than the nose</li>
              <li>Your name, email, age, height or weight</li>
            </ul>
          </div>
          <p className="sm:col-span-2">
            MotionForge's reviewers look at the moving stick figure and label it. Approved samples may be used to train and
            test its form checks. After training, the recording is deleted and about a hundred measurements of the rep
            are kept, so it can train again. The random number keeps your samples together without telling reviewers who you are,
            but the way someone moves can be personal, so treat this as private data you are choosing to give.
          </p>
          <p className="sm:col-span-2">
            You can stop at any time, and your samples are then left out. You can delete them too. A model that was
            already trained can't forget them, but they won't be used for the next one.
          </p>
        </div>
      </details>

      <div className="mt-4 space-y-4">
        <ErrorText>{starting.error ?? stopping.error ?? removing.error}</ErrorText>
        {!consent && (profile.age >= 18 ? (
          <>
            <label className="flex cursor-pointer items-start gap-3">
              <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-lime" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
              <span>I have read this and agree to share my movement data for improving MotionForge.</span>
            </label>
            <button type="button" className="btn btn-primary" disabled={!agreed || starting.busy} onClick={start}>Start sharing</button>
          </>
        ) : <p className="text-mute">You need to be 18 or older to share movement data.</p>)}
        <div className="flex flex-wrap gap-3">
          {consent && <button type="button" className="btn btn-quiet" disabled={stopping.busy} onClick={stop}>Stop sharing</button>}
          {count > 0 && <button type="button" className="btn btn-quiet" disabled={removing.busy} onClick={remove}>Delete my {plural(count, 'shared sample')}</button>}
        </div>
        <p role="status" className="text-mute">{notice}</p>
      </div>
    </section>
  )
}
