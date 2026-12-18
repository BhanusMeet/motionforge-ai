import { Navigate, Outlet, useLocation } from 'react-router'
import { logOut, retryAccount } from '../../data/account.js'
import { useAccount } from '../../hooks/useStore.js'
import { messageOf, supabase } from '../../lib/supabase.js'
import { Logo } from '../Layout/Logo.jsx'

const Center = ({ children }) => <main className="grid min-h-dvh place-items-center p-6"><div className="max-w-md">{children}</div></main>

export function Loading() {
  return <Center><div role="status" className="animate-pulse motion-reduce:animate-none"><Logo /><span className="sr-only">Loading</span></div></Center>
}

/** Pages for logged-in people. Someone new is sent to fill in their profile first. */
export function RequireAccount({ allowNew = false }) {
  const { status, profile, error } = useAccount()
  const { pathname } = useLocation()
  if (!supabase) return <NotConfigured />
  if (status === 'loading') return <Loading />
  if (status === 'signedOut') return <Navigate to="/login" replace state={{ from: pathname }} />
  if (status === 'error') {
    return (
      <Center>
        <h1 className="display text-3xl">Your account didn't load</h1>
        <p className="mt-3 text-mute">{messageOf(error)}</p>
        <div className="mt-6 flex gap-3">
          <button type="button" className="btn btn-primary" onClick={retryAccount}>Try again</button>
          <button type="button" className="btn btn-quiet" onClick={logOut}>Log out</button>
        </div>
      </Center>
    )
  }
  const isNew = profile.age === null || !profile.level
  if (isNew && !allowNew) return <Navigate to="/welcome" replace />
  return <Outlet />
}

/** Login and registration: pointless once logged in, so go where the person was heading. */
export function SignedOutOnly() {
  const { status } = useAccount()
  const { state } = useLocation()
  if (!supabase) return <NotConfigured />
  if (status === 'loading') return <Loading />
  return status === 'signedOut' ? <Outlet /> : <Navigate to={state?.from ?? '/'} replace />
}

function NotConfigured() {
  return (
    <Center>
      <h1 className="display text-3xl">Accounts aren't set up</h1>
      <p className="mt-3 text-mute">Copy .env.example to .env.local, fill in your Supabase project's address and publishable key, then restart the app.</p>
    </Center>
  )
}
