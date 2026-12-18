import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

/** Email links that failed come back with the reason in the address. Read it before the client clears it. */
const linkParams = new URLSearchParams(window.location.hash.slice(1))
export const linkError = linkParams.get('error_code')
  ? linkParams.get('error_code') === 'otp_expired' ? 'That link has expired or was already used. Ask for a new one.' : "That link didn't work. Ask for a new one."
  : null

/** Null when the project's address and key aren't set. The key is public; Row Level Security does the protecting. */
export const supabase = url && key ? createClient(url, key) : null

const MESSAGES = {
  invalid_credentials: "That email and password don't match.",
  email_not_confirmed: 'Confirm your email first. Open the link we sent you, then log in.',
  user_already_exists: 'There is already an account with that email. Log in instead.',
  email_exists: 'There is already an account with that email. Log in instead.',
  weak_password: 'Choose a stronger password with at least 8 characters.',
  same_password: 'Choose a password you are not already using.',
  over_email_send_rate_limit: 'Too many emails were sent just now. Wait a while, then try again.',
  over_request_rate_limit: 'Too many attempts. Wait a few minutes, then try again.',
  email_address_invalid: "That email address can't be used. Check it for typos.",
  email_address_not_authorized: "This app can't send email to that address yet. Tell the person who invited you.",
  signup_disabled: 'New accounts are closed right now.',
  session_expired: 'You were logged out. Log in again.',
}

/** What went wrong, in words a person can act on. */
export function messageOf(error) {
  if (MESSAGES[error?.code]) return MESSAGES[error.code]
  if (/fetch|network|load failed/i.test(error?.message ?? '')) return "Can't reach the server. Check your connection, then try again."
  console.error(error)
  return 'Something went wrong. Try again.'
}

/** Returns the data of a Supabase call, or throws its error. */
export async function must(call) {
  const { data, error } = await call
  if (error) throw error
  return data
}
