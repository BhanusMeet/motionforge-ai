import { useState } from 'react'
import { freezeDataset } from '../../data/review.js'
import { messageOf } from '../../lib/supabase.js'
import { formatDate, plural } from '../../utils/format.js'
import { ErrorText, Field } from '../ui/Form.jsx'
import { useAction } from '../../hooks/useAction.js'

const explain = (error) => (error?.code === '23505' ? 'That name is already used.' : error?.code === '22023' ? `${error.message}.` : messageOf(error))

export function Datasets({ datasets, onChange }) {
  const [name, setName] = useState('')
  const open = datasets.find((d) => d.status === 'open')
  const [freeze, { busy, error }] = useAction(async () => {
    if (!window.confirm(`Freeze ${open.name} with ${plural(open.count, 'sample')}? Its samples can't be reviewed again after that.`)) return
    await freezeDataset(name)
    setName('')
    onChange()
  }, explain)

  return (
    <section className="mt-14 max-w-xl border-t border-line pt-8">
      <h2 className="text-xl font-semibold">Dataset versions</h2>
      <p className="mt-1 text-mute">Approved samples go into the open version. Freeze it before training, so the result can be repeated.</p>
      <ul className="mt-4 divide-y divide-line">
        {datasets.map((d) => (
          <li key={d.id} className="flex items-baseline justify-between gap-4 py-3">
            <span className="min-w-0 break-words font-medium">{d.name}</span>
            <span className="shrink-0 text-mute">{plural(d.count, 'sample')}, {d.status === 'open' ? 'open' : `frozen ${formatDate(d.frozen_at)}`}</span>
          </li>
        ))}
      </ul>
      {open?.count > 0 && (
        <form className="mt-5 space-y-4" onSubmit={(e) => { e.preventDefault(); freeze() }}>
          <Field label="Name of the next version" required maxLength={60} pattern=".*\S.*" title="Enter a name" value={name} onChange={(e) => setName(e.target.value)} />
          <ErrorText>{error}</ErrorText>
          <button type="submit" className="btn btn-quiet" disabled={busy}>Freeze {open.name} and open the next</button>
        </form>
      )}
    </section>
  )
}
