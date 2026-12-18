import { useState } from 'react'
import { reviewSample } from '../../data/review.js'
import { messageOf } from '../../lib/supabase.js'
import { ErrorText, Field } from '../ui/Form.jsx'
import { useAction } from '../../hooks/useAction.js'

const VERDICTS = { correct: 'Correct', incorrect: 'Incorrect', uncertain: 'Uncertain' }
// Errors raised by review_sample, in the database's own words.
const explain = (error) => (['P0002', '55000', '22023'].includes(error?.code) ? `${error.message}.` : messageOf(error))

/** The reviewer's judgment. Approved samples join the open dataset; rejected ones are never used. */
export function ReviewForm({ sample, faults, onDone }) {
  const latest = sample.labels[0]
  const [verdict, setVerdict] = useState(latest?.verdict ?? null)
  const [errors, setErrors] = useState(latest?.errors ?? [])
  const [note, setNote] = useState(latest?.note ?? '')
  const [submit, { busy, error }] = useAction(async (decision) => {
    await reviewSample(sample.id, { verdict, errors: verdict === 'incorrect' ? errors : [], decision, note })
    onDone(decision)
  }, explain)

  const canApprove = verdict === 'correct' || (verdict === 'incorrect' && errors.length > 0)
  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="mb-2 font-medium">How was the movement done?</legend>
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-raised p-1">
          {Object.entries(VERDICTS).map(([value, label]) => (
            <label key={value} className={`cursor-pointer rounded-md px-2 py-2.5 text-center font-medium has-focus-visible:outline-2 has-focus-visible:outline-lime ${verdict === value ? 'bg-white text-black' : 'text-mute hover:text-white'}`}>
              <input type="radio" name="verdict" className="sr-only" checked={verdict === value} onChange={() => setVerdict(value)} />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      {verdict === 'incorrect' && (
        <fieldset>
          <legend className="mb-1 font-medium">What was wrong?</legend>
          {Object.entries(faults).filter(([id]) => id !== 'personal').map(([id, fault]) => (
            <label key={id} className="flex min-h-11 cursor-pointer items-center gap-3">
              <input type="checkbox" className="size-5 shrink-0 accent-lime" checked={errors.includes(id)}
                onChange={(e) => setErrors(e.target.checked ? [...errors, id] : errors.filter((x) => x !== id))} />
              {fault.summary}
            </label>
          ))}
        </fieldset>
      )}

      <Field label="Note (optional)" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      <ErrorText>{error}</ErrorText>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn btn-primary" disabled={!canApprove || busy} onClick={() => submit('approved')}>Approve</button>
        <button type="button" className="btn btn-quiet" disabled={!verdict || busy} onClick={() => submit('rejected')}>Reject</button>
        <button type="button" className="btn btn-quiet" disabled={!verdict || busy} onClick={() => submit('uncertain')}>Set aside</button>
      </div>
      <p className="text-sm text-mute">
        {verdict === 'uncertain' ? 'An uncertain movement can be rejected or set aside, not approved.'
          : verdict === 'incorrect' && !errors.length ? 'Choose at least one error to approve it.'
            : 'Approve only what you would show as an example. Reject bad tracking.'}
      </p>
    </div>
  )
}
