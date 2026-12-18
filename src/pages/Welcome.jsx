import { useNavigate } from 'react-router'
import { Logo } from '../components/Layout/Logo.jsx'
import { ProfileForm } from '../components/ui/ProfileForm.jsx'
import { logOut } from '../data/account.js'
import { useAccount } from '../hooks/useStore.js'

/** Right after signing up: the few details the coaching needs. */
export default function Welcome() {
  const navigate = useNavigate()
  const { profile } = useAccount()
  return (
    <main className="mx-auto max-w-2xl px-5 py-8">
      <div className="flex items-center justify-between gap-4">
        <Logo />
        <button type="button" className="btn btn-quiet" onClick={logOut}>Log out</button>
      </div>
      <h1 className="display mt-12 text-4xl">Welcome, {profile.name}</h1>
      <p className="mb-8 mt-3 max-w-xl text-mute">MotionForge fits its advice to you with these. Only you can see them, and you can change them later.</p>
      <ProfileForm button="Save and continue" onSaved={() => navigate('/', { replace: true })} />
    </main>
  )
}
