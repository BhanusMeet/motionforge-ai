import { useState } from 'react'
import { AuthLayout, TextLink } from '../components/Auth/AuthLayout.jsx'
import { ErrorText, Field } from '../components/ui/Form.jsx'
import { useAction } from '../hooks/useAction.js'
import { messageOf, must, supabase } from '../lib/supabase.js'

export default function Register() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [sentTo, setSentTo] = useState(null)
  const emailRedirectTo = `${window.location.origin}/welcome`

  const [register, { busy, error }] = useAction(async () => {
    const { session } = await must(supabase.auth.signUp({ email: email.trim(), password, options: { data: { display_name: name.trim() }, emailRedirectTo } }))
    if (!session) setSentTo(email.trim())
  }, messageOf)
  const [resend, again] = useAction(() => must(supabase.auth.resend({ type: 'signup', email: sentTo, options: { emailRedirectTo } })), messageOf)

  if (sentTo) {
    return (
      <AuthLayout title="Check your email" footer={<TextLink to="/login">Back to log in</TextLink>}>
        <p>We sent a link to <strong className="break-words">{sentTo}</strong>. Open it to finish creating your account.</p>
        <p className="mt-3 text-mute">Nothing there after a few minutes? Look in your spam folder. If you already have an account, log in instead.</p>
        <div className="mt-6 space-y-4">
          <ErrorText>{again.error}</ErrorText>
          <button type="button" className="btn btn-quiet" disabled={again.busy} onClick={resend}>{again.busy ? 'Sending' : 'Send the link again'}</button>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Create an account" intro="Free to use. Your camera picture never leaves your device." footer={<>Already have an account? <TextLink to="/login">Log in</TextLink></>}>
      <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); register() }}>
        <ErrorText>{error}</ErrorText>
        <Field label="Display name" autoComplete="nickname" required maxLength={40} pattern=".*\S.*" title="Enter a name" value={name} onChange={(e) => setName(e.target.value)} />
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field label="Password" help="At least 8 characters" type="password" autoComplete="new-password" required minLength={8} maxLength={72} value={password} onChange={(e) => setPassword(e.target.value)} />
        <button type="submit" className="btn btn-primary w-full" disabled={busy}>{busy ? 'Creating account' : 'Create account'}</button>
      </form>
    </AuthLayout>
  )
}
