import { useState } from 'react'
import { PageHeader } from '../components/ui/PageHeader.jsx'
import { ProfileForm } from '../components/ui/ProfileForm.jsx'
import { WhatItLearned } from '../components/ui/WhatItLearned.jsx'
import { logOut } from '../data/account.js'
import { useAccount } from '../hooks/useStore.js'

export default function Profile() {
  const { user } = useAccount()
  const [saved, setSaved] = useState(false)
  return (
    <>
      <PageHeader title="Profile" />
      <ProfileForm button="Save changes" onSaved={() => setSaved(true)} />
      <p role="status" className="mt-3 text-mute">{saved && 'Profile saved.'}</p>
      <WhatItLearned />
      <section className="mt-12">
        <h2 className="text-xl font-semibold">Account</h2>
        <p className="mb-4 mt-1 break-words text-mute">Logged in as {user.email}</p>
        <button type="button" className="btn btn-quiet" onClick={logOut}>Log out</button>
      </section>
    </>
  )
}
