import { useState } from 'react'
import { AuthLayout, TextLink } from '../components/Auth/AuthLayout.jsx'
import { ErrorText, Field } from '../components/ui/Form.jsx'
import { useAction } from '../hooks/useAction.js'
import { messageOf, must, supabase } from '../lib/supabase.js'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [send, { busy, error }] = useAction(async () => {
    await must(supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` }))
    setSent(true)
  }, messageOf)

  return (
    <AuthLayout title="Reset your password" intro={sent ? null : "Enter your email and we'll send you a link to choose a new one."} footer={<TextLink to="/login">Back to log in</TextLink>}>
      {sent ? (
        <p role="status">If there is an account for <strong className="break-words">{email.trim()}</strong>, a link is on its way. It works once and expires after an hour.</p>
      ) : (
        <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); send() }}>
          <ErrorText>{error}</ErrorText>
          <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <button type="submit" className="btn btn-primary w-full" disabled={busy}>{busy ? 'Sending' : 'Send reset link'}</button>
        </form>
      )}
    </AuthLayout>
  )
}
