import { useState } from 'react'
import { AuthLayout, TextLink } from '../components/Auth/AuthLayout.jsx'
import { ErrorText, Field } from '../components/ui/Form.jsx'
import { useAction } from '../hooks/useAction.js'
import { linkError, messageOf, must, supabase } from '../lib/supabase.js'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [logIn, { busy, error }] = useAction(() => must(supabase.auth.signInWithPassword({ email: email.trim(), password })), messageOf)

  return (
    <AuthLayout title="Log in" footer={<>New here? <TextLink to="/register">Create an account</TextLink></>}>
      <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); logIn() }}>
        <ErrorText>{error ?? linkError}</ErrorText>
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <button type="submit" className="btn btn-primary w-full" disabled={busy}>{busy ? 'Logging in' : 'Log in'}</button>
        <p><TextLink to="/forgot-password">Forgot your password?</TextLink></p>
      </form>
    </AuthLayout>
  )
}
