import { useId } from 'react'

/** A labeled field. Pass the input's props; `children` replaces the input, for a select. */
export function Field({ label, help, error, children, ...input }) {
  const id = useId()
  const described = [help && `${id}-help`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-medium">{label}</label>
      {children
        ? children({ id, className: 'field w-full', 'aria-describedby': described })
        : <input id={id} className="field w-full" aria-describedby={described} aria-invalid={Boolean(error)} {...input} />}
      {help && <p id={`${id}-help`} className="mt-1.5 text-sm text-mute">{help}</p>}
      {error && <p id={`${id}-error`} className="mt-1.5 text-sm text-warn">{error}</p>}
    </div>
  )
}

export const ErrorText = ({ children }) => (children ? <p role="alert" className="text-bad">{children}</p> : null)
