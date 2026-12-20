import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { ErrorText } from '../components/ui/Form.jsx'
import { useAction } from '../hooks/useAction.js'
import { PageHeader } from '../components/ui/PageHeader.jsx'
import { ResearchConsent } from '../components/ui/ResearchConsent.jsx'
import { deleteAccount } from '../data/account.js'
import { forgetPersonal } from '../data/personal.js'
import { deleteAllWorkouts } from '../data/workouts.js'
import { speak, speechSupported } from '../engine/speech.js'
import { useAccount, useSessions, useSettings } from '../hooks/useStore.js'
import { messageOf } from '../lib/supabase.js'
import { plural } from '../utils/format.js'
import { updateSettings } from '../utils/storage.js'

function Row({ label, help, children }) {
  return (
    <label className="flex items-center justify-between gap-6 py-4">
      <span>
        <span className="block font-medium">{label}</span>
        {help && <span className="block text-sm text-mute">{help}</span>}
      </span>
      {children}
    </label>
  )
}

function Toggle({ name, label, help, disabled }) {
  const settings = useSettings()
  return (
    <Row label={label} help={help}>
      <input
        type="checkbox" role="switch" checked={settings[name] && !disabled} disabled={disabled}
        onChange={(e) => updateSettings({ [name]: e.target.checked })}
        className="relative h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full bg-[#6b6b6b] transition-colors before:absolute before:left-1 before:top-1 before:size-5 before:rounded-full before:bg-black before:transition-transform checked:bg-lime checked:before:translate-x-5 disabled:cursor-not-allowed disabled:opacity-40"
      />
    </Row>
  )
}

function Group({ title, children }) {
  return (
    <section className="mb-10">
      <h2 className="mb-1 text-xl font-semibold">{title}</h2>
      <div className="divide-y divide-line">{children}</div>
    </section>
  )
}

export default function Settings() {
  const settings = useSettings()
  const sessions = useSessions()
  const { profile } = useAccount()
  const { hash } = useLocation()
  const [notice, setNotice] = useState('')
  const canSpeak = speechSupported()

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
  }, [hash])

  function exportData() {
    const data = { profile, workouts: sessions }
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'motionforge-workouts.json'
    link.click()
    URL.revokeObjectURL(url)
  }
  const [clearData, clearing] = useAction(async () => {
    if (!window.confirm(`Delete ${plural(sessions.length, 'saved workout')}, and what the app learned from them? This cannot be undone.`)) return
    await deleteAllWorkouts()
    await forgetPersonal()
    setNotice('All workouts deleted.')
  }, messageOf)
  const [removeAccount, removing] = useAction(async () => {
    if (!window.confirm('Delete your account, profile, workouts and shared movement data? This cannot be undone.')) return
    await deleteAccount()
  }, messageOf)

  return (
    <div className="max-w-2xl">
      <PageHeader title="Settings" />

      <p className="-mt-4 mb-10 text-mute">
        Your name, measurements and experience are in your <Link to="/profile" className="font-medium text-lime underline underline-offset-4">profile</Link>.
      </p>

      <Group title="Feedback">
        <Row label="Moving guide" help="The figure that shows you how to do the exercise">
          <select className="field" value={settings.guide} onChange={(e) => updateSettings({ guide: e.target.value })}>
            <option value="auto">Automatic</option>
            <option value="always">Always on</option>
            <option value="mistakes">Only after mistakes</option>
          </select>
        </Row>
        <Toggle name="voice" label="Voice feedback" disabled={!canSpeak}
          help={canSpeak ? 'Reads advice and rep counts out loud' : 'This browser has no speech support'} />
        <Toggle name="sound" label="Sounds" help="Beeps for the countdown and when you reach good range" />
        {canSpeak && (
          <div className="py-4">
            <button type="button" className="btn btn-quiet" onClick={() => speak('You are in position.')}>Test voice</button>
          </div>
        )}
      </Group>

      <Group title="Camera and tracking">
        <Toggle name="mirror" label="Mirror the picture" help="Shows you as in a mirror" />
        <Toggle name="showAngles" label="Show joint angles" help="Approximate, measured from the flat camera picture" />
        <Row label="Tracking model" help="Use Light if tracking is slow on your device">
          <select className="field" value={settings.model} onChange={(e) => updateSettings({ model: e.target.value })}>
            <option value="full">Accurate</option>
            <option value="lite">Light</option>
          </select>
        </Row>
        <Row label="Countdown" help="Time to get back into position after pressing Start">
          <select className="field" value={settings.countdown} onChange={(e) => updateSettings({ countdown: Number(e.target.value) })}>
            {[3, 5, 10, 15].map((s) => <option key={s} value={s}>{s} seconds</option>)}
          </select>
        </Row>
        <p className="py-4 text-mute">To switch cameras, open any exercise. The choice is remembered.</p>
      </Group>

      <ResearchConsent />

      <Group title="Your data">
        <p className="py-4 text-mute">
          Camera video is processed on this device and is never recorded or uploaded. During a workout the app keeps
          the positions of your body points. When you save, it learns from them how you move and deletes them. What it
          learned, your profile and your workouts are stored in your account, where only you can open them.
        </p>
        <div className="flex flex-wrap gap-3 py-4">
          <button type="button" className="btn btn-quiet" disabled={!sessions.length} onClick={exportData}>Export my data</button>
          <button type="button" className="btn btn-quiet" disabled={!sessions.length || clearing.busy} onClick={clearData}>Delete all workouts</button>
          <button type="button" className="btn btn-quiet text-bad" disabled={removing.busy} onClick={removeAccount}>Delete my account</button>
        </div>
        <ErrorText>{clearing.error ?? removing.error}</ErrorText>
        <p role="status" className="border-0 text-mute">{notice}</p>
      </Group>
    </div>
  )
}
