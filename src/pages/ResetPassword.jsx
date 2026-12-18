import { useState } from 'react'
import { useNavigate } from 'react-router'
import { AuthLayout, TextLink } from '../components/Auth/AuthLayout.jsx'
import { ErrorText, Field } from '../components/ui/Form.jsx'
import { useAction } from '../hooks/useAction.js'
import { useAccount } from '../hooks/useStore.js'
import { linkError, messageOf, must, supabase } from '../lib/supabase.js'

/** Opened from the emailed link, which logs the person in just to choose a new password. */
export default function ResetPassword() {
  const { status } = useAccount()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [save, { busy, error }] = useAction(async () => {
    await must(supabase.auth.updateUser({ password }))
    navigate('/', { replace: true })
  }, messageOf)

  if (status === 'signedOut') {
    return (
      <AuthLayout title="This link doesn't work" footer={<TextLink to="/login">Back to log in</TextLink>}>
        <p>{linkError ?? 'Open this page from the link in your email.'}</p>
        <p className="mt-6"><TextLink to="/forgot-password">Send a new link</TextLink></p>
      </AuthLayout>
    )
  }
  return (
    <AuthLayout title="Choose a new password">
      <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); save() }}>
        <ErrorText>{error}</ErrorText>
        <Field label="New password" help="At least 8 characters" type="password" autoComplete="new-password" required minLength={8} maxLength={72} value={password} onChange={(e) => setPassword(e.target.value)} />
        <button type="submit" className="btn btn-primary w-full" disabled={busy || status === 'loading'}>{busy ? 'Saving' : 'Save new password'}</button>
      </form>
    </AuthLayout>
  )
}
